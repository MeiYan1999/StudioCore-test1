import { createHash, randomBytes, randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { and, count, eq } from "drizzle-orm";
import { initialActionState } from "@/lib/actions/action-state";
import {
  registerAction,
  requestPasswordResetAction,
} from "@/lib/actions/marketing-actions";
import { authenticate } from "@/lib/auth/login-service";
import { createSession, getActorFromToken } from "@/lib/auth/session-core";
import type { ActorContext } from "@/lib/auth/types";
import type { AppDb } from "@/lib/db/client";
import * as dbClient from "@/lib/db/client";
import {
  branches,
  contactRequests,
  passwordResetTokens,
  rolePermissions,
  settings,
  staff,
  tenants,
} from "@/lib/db/schema";
import {
  findTenantDemoOwner,
  registerTenant,
  slugifyStudioName,
} from "@/lib/services/onboarding-service";
import {
  hashPasswordResetToken,
  resetPasswordWithToken,
} from "@/lib/services/password-reset-service";
import { createContactRequest } from "@/lib/services/contact-service";
import { createOrder } from "@/lib/services/order-service";
import { isPlanLapsed, trialExpiryFrom } from "@/lib/services/plan-limits";
import { BUSINESS_TRIAL_PLAN } from "@/lib/subscription-plans";
import { createTestDb } from "../helpers/test-db";

const testMocks = vi.hoisted(() => ({
  headers: vi.fn(),
  setSessionCookie: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(),
  headers: testMocks.headers,
}));

vi.mock("@/lib/auth/session", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@/lib/auth/session")>();
  return { ...original, setSessionCookie: testMocks.setSessionCookie };
});

let db: AppDb;

beforeAll(() => {
  db = createTestDb();
});

function insertResetToken(
  account: { staffId: string; tenantId: string },
  expiresAt: Date,
  hashToken = hashPasswordResetToken,
) {
  const token = randomBytes(32).toString("base64url");
  db.insert(passwordResetTokens)
    .values({
      ...account,
      id: randomUUID(),
      tokenHash: hashToken(token),
      expiresAt,
    })
    .run();
  return token;
}

describe("onboarding và pháp lý", () => {
  it("slug tiếng Việt và đăng ký tenant trial thật", () => {
    expect(slugifyStudioName("Studio Ánh Dương")).toBe("studio-anh-duong");
    const beforeRegistration = new Date();
    const result = registerTenant(db, {
      studioName: "Studio Kiểm Thử",
      ownerName: "Nguyễn Kiểm Thử",
      email: "qa-owner@studiocore.test",
      phone: "0900000099",
      password: "DemoTest@123",
      branchName: "Chi nhánh Kiểm Thử",
      branchAddress: "1 Đường Test, Quận 1",
      branchPhone: "0900000098",
    });
    const tenant = db.select().from(tenants).where(eq(tenants.id, result.tenantId)).get();
    expect(tenant?.plan).toBe(BUSINESS_TRIAL_PLAN);
    const expiry = tenant!.planExpiresAt!;
    expect(expiry.getTime()).toBeGreaterThanOrEqual(trialExpiryFrom(beforeRegistration).getTime());
    expect(expiry.getTime()).toBeLessThanOrEqual(trialExpiryFrom(new Date()).getTime());
    expect(trialExpiryFrom(new Date("2026-08-31T12:00:00Z")).toISOString()).toBe("2027-02-28T12:00:00.000Z");
    expect(trialExpiryFrom(new Date("2026-08-30T18:00:00Z")).toISOString()).toBe("2027-02-27T18:00:00.000Z");
    expect(isPlanLapsed(expiry, new Date(expiry.getTime() - 1), BUSINESS_TRIAL_PLAN)).toBe(false);
    expect(isPlanLapsed(expiry, expiry, BUSINESS_TRIAL_PLAN)).toBe(true);
    expect(tenant?.slug).toBe("studio-kiem-thu");
    const branch = db.select().from(branches).where(eq(branches.id, result.branchId)).get();
    expect(branch?.name).toBe("Chi nhánh Kiểm Thử");
    const owner = db.select().from(staff).where(eq(staff.id, result.staffId)).get();
    expect(owner?.role).toBe("owner");
    const permissions =
      db
        .select({ value: count() })
        .from(rolePermissions)
        .where(eq(rolePermissions.tenantId, result.tenantId))
        .get()?.value ?? 0;
    expect(permissions).toBeGreaterThan(0);
    const studioSettings = db
      .select({ value: settings.value })
      .from(settings)
      .where(
        and(
          eq(settings.tenantId, result.tenantId),
          eq(settings.key, "studio.name"),
        ),
      )
      .get();
    expect(studioSettings?.value).toBe("Studio Kiểm Thử");

    const second = registerTenant(db, {
      studioName: "Studio Kiểm Thử",
      ownerName: "Nguyễn Kiểm Thử 2",
      email: "qa-owner2@studiocore.test",
      phone: "",
      password: "DemoTest@123",
      branchName: "",
      branchAddress: "",
      branchPhone: "",
    });
    expect(second.tenantSlug).toBe("studio-kiem-thu-2");
  });

  it("đưa studio mới đến trang chọn mô hình vận hành", async () => {
    testMocks.headers.mockReset().mockResolvedValue(
      new Headers({ "user-agent": "vitest-register" }),
    );
    testMocks.setSessionCookie.mockReset().mockResolvedValue(undefined);
    using dbSpy = vi.spyOn(dbClient, "getDb").mockReturnValue(db);
    const form = new FormData();
    form.set("studioName", "Studio Chọn Mô Hình");
    form.set("ownerName", "Nguyễn Chủ Studio");
    form.set("email", "qa-mode-owner@studiocore.test");
    form.set("phone", "0900000097");
    form.set("password", "DemoTest@123");
    form.set("confirmPassword", "DemoTest@123");
    form.set("branchName", "Chi nhánh chính");
    form.set("branchAddress", "1 Đường Test");
    form.set("branchPhone", "0900000096");
    form.set("terms", "on");

    let redirectError: unknown;
    try {
      await registerAction(initialActionState, form);
    } catch (error) {
      redirectError = error;
    }
    expect(redirectError).toMatchObject({
      digest: expect.stringContaining("/manage/settings/mode?welcome=1"),
    });
    expect(testMocks.headers).toHaveBeenCalledOnce();
    expect(testMocks.setSessionCookie).toHaveBeenCalledOnce();
    expect(dbSpy).toHaveBeenCalled();
  });

  it("trả cùng hướng dẫn cho email có và không có tài khoản, không cấp token", async () => {
    using getDb = vi.spyOn(dbClient, "getDb").mockReturnValue(db);
    const request = (email: string) => {
      const form = new FormData();
      form.set("email", email);
      return requestPasswordResetAction(initialActionState, form);
    };
    const existing = await request("owner@studiocore.demo");
    const unknown = await request("unknown@studiocore.test");
    expect(existing).toEqual(unknown);
    expect(getDb).not.toHaveBeenCalled();
    expect(existing).toEqual({
      status: "success",
      message:
        "Hiện chưa hỗ trợ đặt lại mật khẩu qua email. Vui lòng liên hệ bộ phận hỗ trợ để được hướng dẫn xác minh tài khoản.",
    });
  });

  it("reset token thật, dùng một lần và thu hồi session cũ", async () => {
    const login = await authenticate(
      db,
      { mode: "password", identifier: "qa-owner@studiocore.test", secret: "DemoTest@123" },
      { ip: "192.0.2.150", userAgent: "vitest-reset" },
    );
    if (!login.ok) throw new Error(login.error);
    const oldActor = await getActorFromToken(db, login.token);
    expect(oldActor).not.toBeNull();
    if (!oldActor) throw new Error("Không tìm thấy session cũ.");
    const account = { staffId: oldActor.staffId, tenantId: oldActor.tenantId };
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
    const token = insertResetToken(account, expiresAt);
    const siblingToken = insertResetToken(account, expiresAt);
    resetPasswordWithToken(db, token, "NewDemo@123");
    expect(await getActorFromToken(db, login.token)).toBeNull();
    const oldLogin = await authenticate(
      db,
      { mode: "password", identifier: "qa-owner@studiocore.test", secret: "DemoTest@123" },
      { ip: "192.0.2.151", userAgent: "vitest-reset" },
    );
    expect(oldLogin.ok).toBe(false);
    const newLogin = await authenticate(
      db,
      { mode: "password", identifier: "qa-owner@studiocore.test", secret: "NewDemo@123" },
      { ip: "192.0.2.152", userAgent: "vitest-reset" },
    );
    expect(newLogin.ok).toBe(true);
    expect(() =>
      resetPasswordWithToken(db, token, "Another@123"),
    ).toThrow(/không hợp lệ|hết hạn/);
    expect(() =>
      resetPasswordWithToken(db, siblingToken, "Another@123"),
    ).toThrow(/không hợp lệ|hết hạn/);
  });

  it("từ chối token đã hết hạn và token từng phát qua form công khai", () => {
    const owner = db.select().from(staff).where(eq(staff.email, "qa-owner2@studiocore.test")).get();
    if (!owner) throw new Error("Không tìm thấy tài khoản thử nghiệm.");
    const account = { staffId: owner.id, tenantId: owner.tenantId };
    const expired = insertResetToken(account, new Date(Date.now() - 1000));
    const legacy = insertResetToken(account, new Date(Date.now() + 60_000), (token) =>
      createHash("sha256").update(token).digest("hex"),
    );
    for (const token of [expired, legacy]) {
      expect(() => resetPasswordWithToken(db, token, "Another@123")).toThrow(
        /không hợp lệ|hết hạn/,
      );
    }
    const unchanged = db.select().from(staff).where(eq(staff.id, owner.id)).get();
    expect(unchanged?.passwordHash).toBe(owner.passwordHash);
  });

  it("contact request validate, lưu DB và rate limit theo IP", () => {
    const id = createContactRequest(
      db,
      {
        name: "Khách Test",
        email: "contact@example.demo",
        phone: "0900000077",
        studioName: "Studio Test",
        message: "Tôi cần tư vấn quy trình vận hành studio.",
        source: "vitest",
      },
      "192.0.2.200",
    );
    const row = db
      .select()
      .from(contactRequests)
      .where(eq(contactRequests.id, id))
      .get();
    expect(row?.phone).toBe("0900000077");
    expect(row?.status).toBe("new");
    for (let index = 0; index < 4; index += 1) {
      createContactRequest(
        db,
        {
          name: `Khách ${index}`,
          email: `contact${index}@example.demo`,
          phone: "",
          studioName: "",
          message: "Nội dung yêu cầu tư vấn đủ dài cho kiểm thử.",
          source: "vitest",
        },
        "192.0.2.200",
      );
    }
    expect(() =>
      createContactRequest(
        db,
        {
          name: "Khách 6",
          email: "contact6@example.demo",
          phone: "",
          studioName: "",
          message: "Nội dung yêu cầu tư vấn đủ dài cho kiểm thử.",
          source: "vitest",
        },
        "192.0.2.200",
      ),
    ).toThrow(/quá nhiều/);
  });

  it("demo session read-only không có quyền mutation", async () => {
    const demoOwner = findTenantDemoOwner(db);
    expect(demoOwner).not.toBeNull();
    if (!demoOwner) return;
    const session = await createSession(db, {
      tenantId: demoOwner.tenantId,
      staffId: demoOwner.staffId,
      activeBranchId: null,
      ip: "192.0.2.210",
      userAgent: "vitest-demo",
      readOnly: true,
      ttlMinutes: 30,
    });
    const demo = await getActorFromToken(db, session.token);
    expect(demo?.readOnly).toBe(true);
    expect(demo?.permissions).not.toContain("orders.manage");
    expect(() =>
      createOrder(db, demo as ActorContext, {
        customerMode: "existing",
        customerId: "customer-demo-01",
        customerName: "",
        customerPhone: "",
        branchId: "branch-demo-q1",
        scheduledAt: "",
        location: "",
        photographerId: null,
        editorId: null,
        makeupId: null,
        items: [
          {
            itemType: "custom",
            refId: null,
            name: "Demo",
            quantity: 1,
            unitPrice: 1000,
          },
        ],
        surcharge: 0,
        discount: 0,
        voucherCode: "",
        deposit: 0,
        depositMethod: "cash",
        notes: "",
      }),
    ).toThrow(/quyền/);
  });
});
