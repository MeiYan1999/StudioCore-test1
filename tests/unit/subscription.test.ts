import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { AppDb } from "@/lib/db/client";
import { platformSubscriptions, tenants } from "@/lib/db/schema";
import { BUSINESS_TRIAL_NAME, BUSINESS_TRIAL_PLAN, SUBSCRIPTION_PLANS } from "@/lib/subscription-plans";
import {
  createSubscriptionInvoice,
  DEFAULT_PLATFORM_SEPAY_API_KEY,
  getPlatformBillingConfig,
  isValidPlatformBillingKey,
  savePlatformBillingConfig,
  getSubscriptionById,
  getTenantCurrentSubscription,
  processPlatformBillingWebhook,
  simulateDevSubscriptionPayment,
} from "@/lib/services/subscription-service";
import { createTestDb } from "../helpers/test-db";

let db: AppDb;
const TEST_TENANT_ID = "tenant-subscription-test";

beforeAll(() => {
  db = createTestDb();
  db.insert(tenants)
    .values({
      id: TEST_TENANT_ID,
      name: "Studio Thanh Toan Test",
      slug: "studio-thanh-toan-test",
      status: "active",
      plan: "trial",
    })
    .run();
});

describe("Subscription & Automated VietQR Billing Service", () => {
  it("nhận diện gói Doanh nghiệp được quản trị kích hoạt bằng mã BUSINESS", () => {
    const fresh = createTestDb();
    fresh.insert(tenants).values({ id: "legacy", name: "Legacy", slug: "legacy-plan", plan: "BUSINESS" }).run();
    expect(getTenantCurrentSubscription(fresh, "legacy")).toMatchObject({
      planName: "Doanh nghiệp",
      isTrial: false,
    });
  });

  it("dùng lại hóa đơn cùng gói và chu kỳ khi còn hạn", () => {
    const first = createSubscriptionInvoice(db, TEST_TENANT_ID, "basic", "monthly");
    expect(createSubscriptionInvoice(db, TEST_TENANT_ID, "basic", "monthly")).toEqual(first);
    expect(createSubscriptionInvoice(db, TEST_TENANT_ID, "basic", "yearly").subscriptionId).not.toBe(first.subscriptionId);
    db.update(platformSubscriptions).set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(platformSubscriptions.id, first.subscriptionId)).run();
    expect(createSubscriptionInvoice(db, TEST_TENANT_ID, "basic", "monthly").subscriptionId).not.toBe(first.subscriptionId);
    expect(() => createSubscriptionInvoice(db, TEST_TENANT_ID, BUSINESS_TRIAL_PLAN)).toThrow(/Gói cước không hợp lệ/);
    expect(() => createSubscriptionInvoice(db, TEST_TENANT_ID, "basic", "other" as never)).toThrow(/Chu kỳ/);
  });

  it("chuyển dùng thử sang gói trả phí, cộng dồn gia hạn sớm và không kích hoạt lại khi webhook lặp", () => {
    const fresh = createTestDb();
    fresh.insert(tenants).values({
      id: "conversion", name: "Conversion", slug: "conversion",
      plan: BUSINESS_TRIAL_PLAN, planExpiresAt: new Date("2027-06-30T09:00:00Z"),
    }).run();
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-31T09:00:00Z"));
      expect(getTenantCurrentSubscription(fresh, "conversion")).toMatchObject({
        planName: BUSINESS_TRIAL_NAME,
        isTrial: true,
        isLapsed: false,
      });
      const trialConversion = createSubscriptionInvoice(fresh, "conversion", "pro");
      const pay = (code: string, amount: number, referenceCode: string) => processPlatformBillingWebhook(
        fresh, { transferType: "in", transferAmount: amount, content: code, referenceCode },
        DEFAULT_PLATFORM_SEPAY_API_KEY,
      );
      expect(pay(trialConversion.code, trialConversion.amount, "transfer-one").success).toBe(true);
      expect(getTenantCurrentSubscription(fresh, "conversion")?.tenant).toMatchObject({
        plan: "pro", planExpiresAt: new Date("2027-01-31T09:00:00Z"),
      });
      const renewal = createSubscriptionInvoice(fresh, "conversion", "basic");
      expect(pay(renewal.code, trialConversion.amount, "transfer-one").success).toBe(false);
      expect(pay(renewal.code, renewal.amount, "transfer-two").success).toBe(true);
      expect(pay(renewal.code, renewal.amount, "transfer-two").success).toBe(false);
      expect(getTenantCurrentSubscription(fresh, "conversion")?.tenant).toMatchObject({
        plan: "basic", planExpiresAt: new Date("2027-02-28T09:00:00Z"),
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("ghi nhận từng chuyển khoản khác mã tham chiếu khi hai người cùng thanh toán một mã nạp", () => {
    const fresh = createTestDb();
    fresh.insert(tenants).values({
      id: "shared-code", name: "Shared code", slug: "shared-code",
      plan: "pro", planExpiresAt: new Date("2027-01-15T09:00:00Z"),
    }).run();
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-15T09:00:00Z"));
      const first = createSubscriptionInvoice(fresh, "shared-code", "pro");
      const second = createSubscriptionInvoice(fresh, "shared-code", "pro");
      expect(second.code).toBe(first.code);
      const pay = (referenceCode?: string) => processPlatformBillingWebhook(
        fresh, { gateway: "MBBank", transferType: "in", transferAmount: first.amount, content: first.code, referenceCode },
        DEFAULT_PLATFORM_SEPAY_API_KEY,
      );
      expect(pay("bank-first")).toMatchObject({ success: true, subscriptionId: first.subscriptionId });
      expect(pay("bank-first").success).toBe(false);
      expect(pay().success).toBe(false);
      const repeat = pay("bank-second");
      expect(repeat.success).toBe(true);
      expect(repeat.subscriptionId).not.toBe(first.subscriptionId);
      expect(pay("bank-second").success).toBe(false);
      expect(getTenantCurrentSubscription(fresh, "shared-code")?.tenant.planExpiresAt)
        .toEqual(new Date("2027-03-15T09:00:00Z"));
      const history = fresh.select().from(platformSubscriptions)
        .where(eq(platformSubscriptions.tenantId, "shared-code")).all();
      expect(history).toHaveLength(2);
      expect(history).toEqual(expect.arrayContaining([
        expect.objectContaining({ status: "completed", transactionRef: "bank-first", amount: first.amount }),
        expect.objectContaining({
          status: "completed", transferCode: first.code, transactionRef: "bank-second", amount: first.amount,
        }),
      ]));
    } finally {
      vi.useRealTimers();
    }
  });

  it("chờ đối soát khi thanh toán lại gói cũ sau khi studio đã nâng cấp", () => {
    const fresh = createTestDb();
    fresh.insert(tenants).values({ id: "upgraded", name: "Upgraded", slug: "upgraded", plan: "trial" }).run();
    const pay = (invoice: ReturnType<typeof createSubscriptionInvoice>, referenceCode: string) =>
      processPlatformBillingWebhook(fresh, {
        transferType: "in", transferAmount: invoice.amount, content: invoice.code, referenceCode,
      }, DEFAULT_PLATFORM_SEPAY_API_KEY);
    const basic = createSubscriptionInvoice(fresh, "upgraded", "basic");
    expect(pay(basic, "basic-first").success).toBe(true);
    const enterprise = createSubscriptionInvoice(fresh, "upgraded", "enterprise");
    expect(pay(enterprise, "enterprise-first").success).toBe(true);
    const upgraded = getTenantCurrentSubscription(fresh, "upgraded")?.tenant;
    const repeat = pay(basic, "basic-repeat");
    expect(repeat.success).toBe(true);
    expect(getTenantCurrentSubscription(fresh, "upgraded")?.tenant).toEqual(upgraded);
    expect(getSubscriptionById(fresh, repeat.subscriptionId!)?.status).toBe("review_required");
    expect(pay(basic, "basic-repeat").success).toBe(false);
  });

  it("lưu số tiền thực nhận mà không đổi giá gốc để đối chiếu các lần chuyển khoản sau", () => {
    const fresh = createTestDb();
    fresh.insert(tenants).values({ id: "overpayment", name: "Overpayment", slug: "overpayment", plan: "trial" }).run();
    const invoice = createSubscriptionInvoice(fresh, "overpayment", "pro");
    const pay = (referenceCode: string, transferAmount: number) => processPlatformBillingWebhook(
      fresh, { transferType: "in", transferAmount, content: invoice.code, referenceCode },
      DEFAULT_PLATFORM_SEPAY_API_KEY,
    );
    expect(pay("higher", invoice.amount + 20_000).success).toBe(true);
    expect(getSubscriptionById(fresh, invoice.subscriptionId)).toMatchObject({
      amount: invoice.amount, receivedAmount: invoice.amount + 20_000,
    });
    expect(pay("short", invoice.amount - 1).success).toBe(false);
    const repeat = pay("lower", invoice.amount + 10_000);
    expect(repeat.success).toBe(true);
    expect(getSubscriptionById(fresh, repeat.subscriptionId!)).toMatchObject({
      amount: invoice.amount, receivedAmount: invoice.amount + 10_000,
    });
  });

  it("khởi tạo đơn thanh toán gói Pro theo tháng với mã nạp SCxxxxx và VietQR hợp lệ", () => {
    const invoice = createSubscriptionInvoice(
      db,
      TEST_TENANT_ID,
      "pro",
      "monthly",
    );

    expect(invoice.subscriptionId).toBeDefined();
    expect(invoice.tenantId).toBe(TEST_TENANT_ID);
    expect(invoice.plan).toBe("pro");
    expect(invoice.billingCycle).toBe("monthly");
    expect(invoice.amount).toBe(499_000);
    expect(invoice.code).toMatch(/^SC[0-9]{5}$/);
    expect(invoice.status).toBe("pending");
    expect(invoice.vietQr.imageUrl).toContain("compact2.png");
    expect(invoice.vietQr.imageUrl).toContain("499000");
    expect(invoice.vietQr.imageUrl).toContain(invoice.code);
  });

  it("khởi tạo đơn thanh toán gói Cơ bản theo năm với chiết khấu tiết kiệm 2 tháng", () => {
    const invoice = createSubscriptionInvoice(
      db,
      TEST_TENANT_ID,
      "basic",
      "yearly",
    );

    expect(invoice.plan).toBe("basic");
    expect(invoice.billingCycle).toBe("yearly");
    expect(invoice.amount).toBe(3_990_000); // 399k * 10 tháng
    expect(SUBSCRIPTION_PLANS.enterprise.yearly).toBe(6_990_000);
    expect(SUBSCRIPTION_PLANS.pro.yearly).toBe(4_990_000);
  });

  it("Webhook từ chối duyệt nếu chuyển thiếu số tiền gói cước", () => {
    const invoice = createSubscriptionInvoice(
      db,
      TEST_TENANT_ID,
      "pro",
      "monthly",
    );

    const result = processPlatformBillingWebhook(db, {
      gateway: "MBBank",
      transactionDate: "2026-11-10 17:00:00",
      accountNumber: "0987654321",
      transferType: "in",
      transferAmount: 200_000, // Chuyển thiếu (cần 499_000)
      content: `${invoice.code} chuyen tien thieu`,
      referenceCode: "FT_TEST_01",
    }, "Apikey studiocore_platform_secret");

    expect(result.success).toBe(false);
    expect(result.message).toContain("chưa đủ giá trị gói cước");

    // Đơn vẫn ở trạng thái pending
    const sub = getSubscriptionById(db, invoice.subscriptionId);
    expect(sub?.status).toBe("pending");
  });

  it("Webhook tự động nhận diện mã nạp SCxxxxx, đối soát tiền và tự động duyệt nâng cấp gói", () => {
    const invoice = createSubscriptionInvoice(
      db,
      TEST_TENANT_ID,
      "pro",
      "monthly",
    );

    const result = processPlatformBillingWebhook(db, {
      gateway: "MBBank",
      transactionDate: "2026-11-10 17:00:00",
      accountNumber: "0987654321",
      transferType: "in",
      transferAmount: 499_000, // Đúng số tiền
      content: `MBVCB.738291.${invoice.code}.THANH TOAN GOI PRO`,
      referenceCode: "FT_SEPAY_SUCCESS_99",
    }, "Apikey studiocore_platform_secret");

    expect(result.success).toBe(true);
    expect(result.plan).toBe("pro");

    // Đơn nạp chuyển thành completed
    const sub = getSubscriptionById(db, invoice.subscriptionId);
    expect(sub?.status).toBe("completed");
    expect(sub?.paidAt).toBeDefined();

    // Studio được nâng cấp lên gói Pro và có hạn dùng
    const current = getTenantCurrentSubscription(db, TEST_TENANT_ID);
    expect(current?.tenant.plan).toBe("pro");
    expect(current?.tenant.planExpiresAt).toBeDefined();
    expect(current?.tenant.planExpiresAt!.getTime()).toBeGreaterThan(Date.now());
  });

  it("thanh toán không tự mở lại studio đang bị khóa", () => {
    const invoice = createSubscriptionInvoice(db, TEST_TENANT_ID, "pro", "monthly");
    db.update(tenants).set({ status: "suspended" }).where(eq(tenants.id, TEST_TENANT_ID)).run();
    const result = processPlatformBillingWebhook(
      db,
      { transferType: "in", transferAmount: 499_000, content: invoice.code },
      "Apikey studiocore_platform_secret",
    );
    expect(result.success).toBe(true);
    const tenant = db.select().from(tenants).where(eq(tenants.id, TEST_TENANT_ID)).get();
    expect(tenant?.status).toBe("suspended");
    expect(tenant?.plan).toBe("pro");
    db.update(tenants).set({ status: "active" }).where(eq(tenants.id, TEST_TENANT_ID)).run();
  });

  it("Webhook xác thực chính xác API Key SePay (Apikey studiocore_platform_secret)", () => {
    const invoice = createSubscriptionInvoice(
      db,
      TEST_TENANT_ID,
      "pro",
      "monthly",
    );

    // 1. Sai API Key -> Bị từ chối
    const failResult = processPlatformBillingWebhook(
      db,
      {
        gateway: "MBBank",
        transferType: "in",
        transferAmount: 499_000,
        content: `TT ${invoice.code}`,
      },
      "Apikey sai_api_key_123",
    );
    expect(failResult.success).toBe(false);
    expect(failResult.message).toContain("API Key xác thực Webhook không hợp lệ");

    // 2. Đúng API Key -> Thành công
    const successResult = processPlatformBillingWebhook(
      db,
      {
        gateway: "MBBank",
        transferType: "in",
        transferAmount: 499_000,
        content: `TT ${invoice.code}`,
      },
      "Apikey studiocore_platform_secret",
    );
    expect(successResult.success).toBe(true);
  });

  it("webhook thiếu API Key không được kích hoạt gói", () => {
    const invoice = createSubscriptionInvoice(db, TEST_TENANT_ID, "enterprise", "yearly");
    for (const header of [undefined, "", "Apikey "]) {
      const result = processPlatformBillingWebhook(
        db,
        { transferType: "in", transferAmount: 999_999_999, content: invoice.code },
        header,
      );
      expect(result.success).toBe(false);
      expect(result.message).toContain("API Key");
    }
    expect(getSubscriptionById(db, invoice.subscriptionId)?.status).toBe("pending");
  });

  it("production từ chối khóa mặc định công khai", () => {
    expect(isValidPlatformBillingKey(DEFAULT_PLATFORM_SEPAY_API_KEY, "Apikey studiocore_platform_secret", true)).toBe(false);
    expect(isValidPlatformBillingKey(DEFAULT_PLATFORM_SEPAY_API_KEY, "Apikey studiocore_platform_secret", false)).toBe(true);
    expect(isValidPlatformBillingKey("real-secret-key", "Bearer real-secret-key", true)).toBe(true);
    expect(isValidPlatformBillingKey("real-secret-key", "Bearer real-secret-keX", true)).toBe(false);
  });

  it("khóa mặc định đã lưu không che khóa cấu hình qua biến môi trường", () => {
    const fresh = createTestDb();
    fresh.insert(tenants).values({ id: "tenant-key", name: "Key", slug: "tenant-key", status: "active", plan: "trial" }).run();
    savePlatformBillingConfig(fresh, "tenant-key", { sepayApiKey: DEFAULT_PLATFORM_SEPAY_API_KEY });
    process.env.PLATFORM_SEPAY_API_KEY = "env-rotated-key";
    try {
      expect(getPlatformBillingConfig(fresh).sepayApiKey).toBe("env-rotated-key");
    } finally {
      delete process.env.PLATFORM_SEPAY_API_KEY;
    }
    expect(getPlatformBillingConfig(fresh).sepayApiKey).toBe(DEFAULT_PLATFORM_SEPAY_API_KEY);
  });

  it("chức năng giả lập thanh toán (Dev / Test Mode) kích hoạt gói thành công ngay lập tức", () => {
    const invoice = createSubscriptionInvoice(
      db,
      TEST_TENANT_ID,
      "enterprise",
      "monthly",
    );

    const result = simulateDevSubscriptionPayment(db, invoice.subscriptionId);
    expect(result.success).toBe(true);
    expect(result.plan).toBe("enterprise");

    const current = getTenantCurrentSubscription(db, TEST_TENANT_ID);
    expect(current?.tenant.plan).toBe("enterprise");
  });
});
