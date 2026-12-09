import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { permissionsForRole } from "@/lib/auth/permissions";
import type { ActorContext } from "@/lib/auth/types";
import { getActorContext } from "@/lib/auth/session";
import { GET as connect } from "@/app/api/calendar/google/connect/route";
import { GET as callback } from "@/app/api/calendar/google/callback/route";
import { GOOGLE_CALENDAR_STATE_COOKIE } from "@/lib/services/google-calendar-service";

vi.mock("@/lib/auth/session", () => ({ getActorContext: vi.fn(), requireActor: vi.fn() }));
vi.mock("@/lib/db/client", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/db/client")>()), getDb: vi.fn() }));

const owner: ActorContext = {
  sessionId: "sess-1",
  tenantId: "tenant-demo",
  tenantSlug: "demo",
  tenantName: "Demo",
  tenantPlan: "pro",
  staffId: "owner-1",
  staffName: "Owner",
  staffCode: "SC-1",
  staffEmail: null,
  role: "owner",
  permissions: [...permissionsForRole("owner")],
  branches: [{ id: "branch-1", name: "Chi nhánh 1" }],
  activeBranchId: null,
  readOnly: false,
  canChangePassword: true,
};

const request = (path: string, cookie?: string) =>
  new NextRequest(`https://studio.example.com${path}`, { headers: { host: "studio.example.com", ...(cookie ? { cookie } : {}) } });

beforeEach(() => {
  vi.stubEnv("GOOGLE_CLIENT_ID", "id-123");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret-123");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://studio.example.com");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(getActorContext).mockReset();
});

describe("onboarding kết nối Google Lịch", () => {
  it("chủ studio mới được chuyển thẳng tới màn hình đồng ý của Google (scope lịch, state gắn phiên)", async () => {
    vi.mocked(getActorContext).mockResolvedValue(owner);
    const response = await connect(request("/api/calendar/google/connect?onboarding=1"));
    const location = new URL(response.headers.get("location")!);
    expect(location.host).toBe("accounts.google.com");
    expect(location.searchParams.get("scope")).toBe("https://www.googleapis.com/auth/calendar.events");
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");
    expect(response.headers.get("set-cookie")).toContain(GOOGLE_CALENDAR_STATE_COOKIE);
  });

  it("không phải chủ studio thì bỏ qua và vào trang chào mừng", async () => {
    vi.mocked(getActorContext).mockResolvedValue({ ...owner, role: "manager" });
    const response = await connect(request("/api/calendar/google/connect?onboarding=1"));
    expect(response.headers.get("location")).toContain("/manage/settings/mode?welcome=1");
  });

  it("chưa cấu hình OAuth thì bỏ qua êm", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
    vi.mocked(getActorContext).mockResolvedValue(owner);
    const response = await connect(request("/api/calendar/google/connect?onboarding=1"));
    expect(response.headers.get("location")).toContain("/manage/settings/mode?welcome=1");
    expect(response.headers.get("location")).not.toContain("accounts.google.com");
  });

  it("chưa đăng nhập thì về trang đăng nhập", async () => {
    vi.mocked(getActorContext).mockResolvedValue(null);
    const response = await connect(request("/api/calendar/google/connect?onboarding=1"));
    expect(response.headers.get("location")).toContain("/login");
  });

  it("từ chối ở Google vẫn tiếp tục tới trang chào mừng với thông báo trung tính", async () => {
    vi.mocked(getActorContext).mockResolvedValue(owner);
    const started = await connect(request("/api/calendar/google/connect?onboarding=1"));
    const nonce = new URL(started.headers.get("location")!).searchParams.get("state")!;
    const cookie = started.headers.get("set-cookie")!.split(";")[0]!;
    const response = await callback(request(`/api/calendar/google/callback?error=access_denied&state=${nonce}`, cookie));
    expect(response.headers.get("location")).toContain("/manage/settings/mode?welcome=1&googleCalendar=skipped");
  });

  it("state sai phiên thì không tiếp tục luồng onboarding", async () => {
    vi.mocked(getActorContext).mockResolvedValue(owner);
    const started = await connect(request("/api/calendar/google/connect?onboarding=1"));
    const nonce = new URL(started.headers.get("location")!).searchParams.get("state")!;
    const cookie = started.headers.get("set-cookie")!.split(";")[0]!;
    vi.mocked(getActorContext).mockResolvedValue({ ...owner, sessionId: "another-session" });
    const response = await callback(request(`/api/calendar/google/callback?code=abc&state=${nonce}`, cookie));
    expect(response.headers.get("location")).toContain("googleCalendar=invalid");
  });
});
