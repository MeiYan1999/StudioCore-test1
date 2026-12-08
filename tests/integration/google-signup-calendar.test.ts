import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import type { AppDb } from "@/lib/db/client";
import { getDb } from "@/lib/db/client";
import { googleCalendarConnections, staff } from "@/lib/db/schema";
import { buildGoogleLoginUrl, createGoogleLoginStateToken, exchangeGoogleLoginCode, readGoogleLoginState } from "@/lib/auth/google-auth-service";
import { getGoogleCalendarConfig } from "@/lib/services/google-calendar-service";
import { queueGoogleCalendarSync } from "@/lib/services/google-calendar-sync-service";
import { GET as callback } from "@/app/api/auth/google/callback/route";
import { createTestDb } from "../helpers/test-db";

vi.mock("@/lib/db/client", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/db/client")>()), getDb: vi.fn() }));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()), cookies: vi.fn() }));
vi.mock("@/lib/services/google-calendar-sync-service", () => ({ queueGoogleCalendarSync: vi.fn() }));
vi.mock("@/lib/services/google-calendar-service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/services/google-calendar-service")>()),
  getGoogleCalendarConfig: vi.fn(),
}));
vi.mock("@/lib/auth/google-auth-service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/google-auth-service")>()),
  readGoogleLoginState: vi.fn(async () => ({ intent: "register" as const })),
  exchangeGoogleLoginCode: vi.fn(),
  fetchGoogleUserProfile: vi.fn(async () => ({ sub: "sub-1", email: "new.owner@example.test", email_verified: true, name: "Chủ Mới" })),
  getGoogleLoginRedirectUri: vi.fn(() => "https://studio.example.com/api/auth/google/callback"),
}));

const WRITE = "https://www.googleapis.com/auth/calendar.events";
let db: AppDb;

const calendarConfig = (clientId: string) => ({
  clientId,
  clientSecret: "s",
  redirectUri: new URL("https://studio.example.com/api/calendar/google/callback"),
});

const run = () =>
  callback(new Request("https://studio.example.com/api/auth/google/callback?code=abc&state=xyz", { headers: { host: "studio.example.com" } }));

beforeEach(() => {
  db = createTestDb();
  vi.mocked(getDb).mockReturnValue(db);
  vi.stubEnv("GOOGLE_CLIENT_ID", "login-client");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "login-secret");
  vi.mocked(queueGoogleCalendarSync).mockClear();
});
afterEach(() => vi.unstubAllEnvs());

function tokens(scopes: string, withRefresh = true) {
  const refreshToken = withRefresh ? "refresh-1" : undefined;
  vi.mocked(exchangeGoogleLoginCode).mockResolvedValue({ accessToken: "a", refreshToken, scopes: `openid email profile ${scopes}`.trim() });
}

describe("đăng ký Google và Google Lịch", () => {
  it("cùng client và đã cấp quyền lịch: tạo kết nối từ token, bỏ chuyển hướng nối tiếp", async () => {
    vi.mocked(getGoogleCalendarConfig).mockReturnValue(calendarConfig("login-client"));
    tokens(WRITE);
    const response = await run();
    expect(response.headers.get("location")).toContain("/manage/settings/mode?welcome=1&googleCalendar=connected");
    const owner = db.select().from(staff).where(eq(staff.email, "new.owner@example.test")).get()!;
    const connection = db.select().from(googleCalendarConnections).where(eq(googleCalendarConnections.tenantId, owner.tenantId)).get()!;
    expect(connection).toMatchObject({ calendarId: "primary", canWrite: true });
    expect(connection.refreshTokenEncrypted).not.toContain("refresh-1");
    expect(queueGoogleCalendarSync).toHaveBeenCalledWith(owner.tenantId);
  });

  it("cùng client nhưng không cấp quyền lịch (hoặc thiếu refresh token): chuyển hướng nối tiếp", async () => {
    vi.mocked(getGoogleCalendarConfig).mockReturnValue(calendarConfig("login-client"));
    tokens("");
    const denied = await run();
    expect(denied.headers.get("location")).toContain("/api/calendar/google/connect?onboarding=1");
    expect(db.select().from(googleCalendarConnections).all()).toHaveLength(0);
    expect(queueGoogleCalendarSync).not.toHaveBeenCalled();

    db = createTestDb();
    vi.mocked(getDb).mockReturnValue(db);
    tokens(WRITE, false);
    const noRefresh = await run();
    expect(noRefresh.headers.get("location")).toContain("/api/calendar/google/connect?onboarding=1");
    expect(db.select().from(googleCalendarConnections).all()).toHaveLength(0);
  });

  it("đăng ký từ trang đăng nhập (không có intent): không tạo kết nối từ token, dùng chuyển hướng nối tiếp", async () => {
    vi.mocked(getGoogleCalendarConfig).mockReturnValue(calendarConfig("login-client"));
    vi.mocked(readGoogleLoginState).mockResolvedValueOnce({ intent: null });
    tokens(WRITE);
    const response = await run();
    expect(response.headers.get("location")).toContain("/api/calendar/google/connect?onboarding=1");
    expect(db.select().from(googleCalendarConnections).all()).toHaveLength(0);
  });

  it("khác client: không tạo kết nối từ token, dùng chuyển hướng nối tiếp", async () => {
    vi.mocked(getGoogleCalendarConfig).mockReturnValue(calendarConfig("calendar-client"));
    tokens(WRITE);
    const response = await run();
    expect(response.headers.get("location")).toContain("/api/calendar/google/connect?onboarding=1");
    expect(db.select().from(googleCalendarConnections).all()).toHaveLength(0);
  });

  it("intent đăng ký được mang trong state đã ký", async () => {
    const actual = await vi.importActual<typeof import("@/lib/auth/google-auth-service")>("@/lib/auth/google-auth-service");
    vi.stubEnv("AUTH_SECRET", "x".repeat(40));
    const withIntent = await actual.createGoogleLoginStateToken(undefined, { intent: "register" });
    const without = await actual.createGoogleLoginStateToken();
    expect(await actual.readGoogleLoginState(withIntent)).toEqual({ intent: "register" });
    expect(await actual.readGoogleLoginState(without)).toEqual({ intent: null });
    expect(await actual.readGoogleLoginState("garbage")).toBeNull();
    void createGoogleLoginStateToken;
  });

  it("URL đăng nhập chỉ thêm scope lịch khi được yêu cầu", () => {
    const withCalendar = new URL(buildGoogleLoginUrl("https://x/cb", "s", { includeCalendar: true }));
    expect(withCalendar.searchParams.get("scope")).toContain(WRITE);
    expect(withCalendar.searchParams.get("access_type")).toBe("offline");
    const plain = new URL(buildGoogleLoginUrl("https://x/cb", "s"));
    expect(plain.searchParams.get("scope")).not.toContain("calendar");
  });
});
