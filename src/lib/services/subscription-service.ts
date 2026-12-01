import crypto from "node:crypto";
import { and, desc, eq, gt, inArray, isNull } from "drizzle-orm";
import type { AppDb } from "../db/client";
import {
  notifications,
  platformSubscriptions,
  settings,
  staff,
  tenants,
} from "../db/schema";
import { buildVietQrPayload } from "../finance/vietqr";
import {
  addBillingMonths,
  isPaidPlan,
  isTrialPlan,
  planName,
  resolvePlanKey,
  SUBSCRIPTION_PLANS,
  type BillingCycle,
  type PaidPlanKey,
} from "../subscription-plans";
import { setTenantSetting } from "./settings-write-service";
import { isPlanLapsed } from "./plan-limits";

export interface PlatformBillingConfig {
  bankBin: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  sepayApiKey: string;
  webhookUrl: string;
}

export const DEFAULT_PLATFORM_SEPAY_API_KEY = "studiocore_platform_secret";

/**
 * The default key is public (it ships in the source), so it only authenticates
 * outside production. Production must configure its own key.
 */
export function isValidPlatformBillingKey(
  expectedKey: string,
  header: string | undefined,
  isProduction = process.env.NODE_ENV === "production",
): boolean {
  const provided = (header ?? "").replace(/^(Apikey|Bearer)\s+/i, "").trim();
  if (!expectedKey || !provided) return false;
  if (isProduction && expectedKey === DEFAULT_PLATFORM_SEPAY_API_KEY) return false;
  const a = crypto.createHash("sha256").update(provided).digest();
  const b = crypto.createHash("sha256").update(expectedKey).digest();
  return crypto.timingSafeEqual(a, b);
}

export function getPlatformBillingConfig(db: AppDb): PlatformBillingConfig {
  // Only a tenant that holds a platform admin account can supply platform settings.
  const platformTenantIds = db
    .selectDistinct({ tenantId: staff.tenantId })
    .from(staff)
    .where(and(eq(staff.role, "platform_admin"), isNull(staff.archivedAt)))
    .all()
    .map((row) => row.tenantId);
  const getSetting = (k: string) => {
    if (platformTenantIds.length === 0) return "";
    const row = db
      .select({ value: settings.value })
      .from(settings)
      .where(and(eq(settings.key, k), inArray(settings.tenantId, platformTenantIds)))
      .orderBy(desc(settings.updatedAt))
      .limit(1)
      .get();
    return row?.value || "";
  };

  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || "https://www.studiocore.io.vn"
  ).replace(/\/$/, "");

  return {
    bankBin: getSetting("platform.bank_bin") || process.env.PLATFORM_BANK_BIN || "970422", // MBBank
    bankName:
      getSetting("platform.bank_name") ||
      process.env.PLATFORM_BANK_NAME ||
      "MBBank (Ngân hàng Quân Đội)",
    accountNumber:
      getSetting("platform.bank_account") ||
      process.env.PLATFORM_BANK_ACCOUNT ||
      (process.env.NODE_ENV === "production" ? "" : "0987654321"),
    accountName:
      getSetting("platform.account_name") ||
      process.env.PLATFORM_ACCOUNT_NAME ||
      "CONG TY STUDIOCORE",
    // A saved copy of the public default counts as unset, so the env key wins.
    sepayApiKey:
      [getSetting("platform.sepay_api_key"), process.env.PLATFORM_SEPAY_API_KEY]
        .map((value) => value?.trim())
        .find((value) => value && value !== DEFAULT_PLATFORM_SEPAY_API_KEY) ||
      DEFAULT_PLATFORM_SEPAY_API_KEY,
    webhookUrl: `${siteUrl}/api/webhooks/platform-billing`,
  };
}

export function savePlatformBillingConfig(
  db: AppDb,
  tenantId: string,
  config: {
    bankBin?: string;
    bankName?: string;
    accountNumber?: string;
    accountName?: string;
    sepayApiKey?: string;
  },
): PlatformBillingConfig {
  if (config.bankBin) setTenantSetting(db, tenantId, "platform.bank_bin", config.bankBin);
  if (config.bankName) setTenantSetting(db, tenantId, "platform.bank_name", config.bankName);
  if (config.accountNumber) setTenantSetting(db, tenantId, "platform.bank_account", config.accountNumber);
  if (config.accountName) setTenantSetting(db, tenantId, "platform.account_name", config.accountName);
  if (config.sepayApiKey) setTenantSetting(db, tenantId, "platform.sepay_api_key", config.sepayApiKey);

  return getPlatformBillingConfig(db);
}

export function generateTransferCode(): string {
  // Sinh mã chuyển khoản duy nhất định dạng SC + 5 số ngẫu nhiên (VD: SC73829)
  const randomNum = Math.floor(10000 + Math.random() * 90000);
  return `SC${randomNum}`;
}

export interface CreateSubscriptionResult {
  subscriptionId: string;
  tenantId: string;
  plan: PaidPlanKey;
  billingCycle: BillingCycle;
  amount: number;
  code: string;
  expiresAt: string;
  status: string;
  vietQr: {
    payload: string;
    content: string;
    imageUrl: string;
  };
  bank: {
    bankBin: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
  };
}

export function createSubscriptionInvoice(
  db: AppDb,
  tenantId: string,
  planKey: string,
  billingCycle: BillingCycle = "monthly",
): CreateSubscriptionResult {
  if (!isPaidPlan(planKey)) {
    throw new Error("Gói cước không hợp lệ để tạo hóa đơn thanh toán.");
  }
  if (billingCycle !== "monthly" && billingCycle !== "yearly") {
    throw new Error("Chu kỳ thanh toán không hợp lệ.");
  }

  const planInfo = SUBSCRIPTION_PLANS[planKey];
  const amount = billingCycle === "yearly" ? planInfo.yearly : planInfo.monthly;
  const config = getPlatformBillingConfig(db);
  if (!config.accountNumber || (process.env.NODE_ENV === "production" &&
      config.sepayApiKey === DEFAULT_PLATFORM_SEPAY_API_KEY)) {
    throw new Error("Thanh toán VietQR chưa được cấu hình. Vui lòng liên hệ hỗ trợ.");
  }

  return db.transaction((tx) => {
    const now = new Date();
    const pending = tx
      .select()
      .from(platformSubscriptions)
      .where(and(
        eq(platformSubscriptions.tenantId, tenantId),
        eq(platformSubscriptions.plan, planKey),
        eq(platformSubscriptions.billingCycle, billingCycle),
        eq(platformSubscriptions.amount, amount),
        eq(platformSubscriptions.status, "pending"),
        gt(platformSubscriptions.expiresAt, now),
      ))
      .orderBy(desc(platformSubscriptions.createdAt))
      .get();

    const id = pending?.id ?? `sub_${crypto.randomUUID().slice(0, 16)}`;
    const expiresAt = pending?.expiresAt ?? new Date(now.getTime() + 30 * 60 * 1000);
    let code = pending?.code;
    for (let attempt = 0; !code && attempt < 5; attempt++) {
      const candidate = generateTransferCode();
      const existing = tx.select({ id: platformSubscriptions.id })
        .from(platformSubscriptions)
        .where(eq(platformSubscriptions.code, candidate))
        .get();
      if (!existing) code = candidate;
    }
    if (!code) throw new Error("Không thể tạo mã thanh toán. Vui lòng thử lại.");

    const vietQr = buildVietQrPayload({
      bankBin: config.bankBin,
      accountNumber: config.accountNumber,
      accountName: config.accountName,
      amount,
      content: code,
    });

    if (!pending) tx.insert(platformSubscriptions)
      .values({
        id,
        tenantId,
        plan: planKey,
        billingCycle,
        amount,
        code,
        status: "pending",
        expiresAt,
      })
      .run();

    return {
      subscriptionId: id,
      tenantId,
      plan: planKey,
      billingCycle,
      amount,
      code,
      expiresAt: expiresAt.toISOString(),
      status: "pending",
      vietQr,
      bank: {
        bankBin: config.bankBin,
        bankName: config.bankName,
        accountNumber: config.accountNumber,
        accountName: config.accountName,
      },
    };
  }, { behavior: "immediate" });
}

export function getSubscriptionById(db: AppDb, subscriptionId: string) {
  const sub = db
    .select()
    .from(platformSubscriptions)
    .where(eq(platformSubscriptions.id, subscriptionId))
    .get();

  if (!sub) return null;

  const tenant = db
    .select({
      id: tenants.id,
      name: tenants.name,
      plan: tenants.plan,
      planExpiresAt: tenants.planExpiresAt,
    })
    .from(tenants)
    .where(eq(tenants.id, sub.tenantId))
    .get();

  return {
    ...sub,
    tenant,
    isExpired: sub.status === "pending" && sub.expiresAt.getTime() <= Date.now(),
  };
}

export function getTenantCurrentSubscription(db: AppDb, tenantId: string) {
  const tenant = db
    .select({
      id: tenants.id,
      name: tenants.name,
      plan: tenants.plan,
      planExpiresAt: tenants.planExpiresAt,
      status: tenants.status,
    })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .get();

  if (!tenant) return null;

  const now = new Date();
  return {
    tenant,
    planName: planName(tenant.plan),
    isTrial: isTrialPlan(tenant.plan),
    isLapsed: isPlanLapsed(tenant.planExpiresAt, now, tenant.plan),
    nowMs: now.getTime(),
  };
}

export interface ProcessWebhookResult {
  success: boolean;
  message: string;
  subscriptionId?: string;
  plan?: string;
  tenantId?: string;
}

function activateSubscription(
  db: AppDb,
  subscriptionId: string,
  paymentDetails: {
    gateway?: string;
    transactionRef?: string;
    accountNumber?: string;
    content?: string;
    receivedAmount?: number;
  },
  allowRepeatPayment = false,
): { newExpiryDate: Date | null; subscriptionId: string } | null {
  return db.transaction((tx) => {
    const subscription = tx.select().from(platformSubscriptions)
      .where(eq(platformSubscriptions.id, subscriptionId)).get();
    if (!subscription) return null;

    const pending = subscription.status === "pending";
    if (!pending && !(subscription.status === "completed" && allowRepeatPayment && paymentDetails.transactionRef)) {
      return null;
    }

    const tenant = tx
      .select()
      .from(tenants)
      .where(eq(tenants.id, subscription.tenantId))
      .get();

    if (!tenant) {
      throw new Error(`Không tìm thấy Studio (tenantId: ${subscription.tenantId})`);
    }

    const now = new Date();
    const targetPlan = resolvePlanKey(subscription.plan);
    if (!isPaidPlan(targetPlan)) return null;
    const needsReview = !pending && resolvePlanKey(tenant.plan) !== targetPlan;
    const gateway = paymentDetails.gateway || "SePay";

    if (paymentDetails.transactionRef && tx.select({ id: platformSubscriptions.id })
      .from(platformSubscriptions)
      .where(and(
        inArray(platformSubscriptions.status, ["completed", "review_required"]),
        eq(platformSubscriptions.gateway, gateway),
        eq(platformSubscriptions.transactionRef, paymentDetails.transactionRef),
      ))
      .get()) return null;

    const recordedPayment = {
      status: needsReview ? "review_required" : "completed",
      paidAt: now,
      gateway,
      transactionRef: paymentDetails.transactionRef,
      accountNumber: paymentDetails.accountNumber,
      content: paymentDetails.content,
      receivedAmount: paymentDetails.receivedAmount,
      updatedAt: now,
    };
    let paymentId = subscription.id;
    if (pending) {
      tx.update(platformSubscriptions).set(recordedPayment)
        .where(eq(platformSubscriptions.id, subscription.id)).run();
    } else {
      const receiptId = crypto.randomUUID();
      paymentId = `sub_${receiptId}`;
      tx.insert(platformSubscriptions).values({
        ...recordedPayment,
        id: paymentId,
        tenantId: subscription.tenantId,
        plan: subscription.plan,
        billingCycle: subscription.billingCycle,
        amount: subscription.amount,
        code: paymentId,
        transferCode: subscription.code,
        expiresAt: subscription.expiresAt,
        createdAt: now,
      }).run();
    }

    if (needsReview) return { newExpiryDate: null, subscriptionId: paymentId };

    const currentExpiry = !isTrialPlan(tenant.plan) &&
      tenant.planExpiresAt && tenant.planExpiresAt > now ? tenant.planExpiresAt : now;
    const newExpiryDate = addBillingMonths(currentExpiry, subscription.billingCycle === "yearly" ? 12 : 1);

    // 2. Cập nhật tenant plan & planExpiresAt. Trạng thái studio do quản trị nền tảng
    // quyết định: thanh toán không tự mở lại studio đang bị khóa.
    tx.update(tenants)
      .set({
        plan: targetPlan,
        planExpiresAt: newExpiryDate,
        updatedAt: now,
      })
      .where(eq(tenants.id, tenant.id))
      .run();

    // 3. Ghi thông báo cho chủ studio
    const ownerStaff = tx
      .select({ id: staff.id })
      .from(staff)
      .where(and(eq(staff.tenantId, tenant.id), eq(staff.role, "owner")))
      .get();

    if (ownerStaff) {
      tx.insert(notifications)
        .values({
          id: `notif_${crypto.randomUUID().slice(0, 16)}`,
          tenantId: tenant.id,
          userId: ownerStaff.id,
          type: "subscription_activated",
          title: "Kích hoạt gói cước thành công! 🎉",
          content: `Gói ${planName(subscription.plan)} của bạn đã được kích hoạt tới ${newExpiryDate.toLocaleDateString("vi-VN")}. Cảm ơn bạn đã đồng hành cùng StudioCore!`,
          link: "/manage/settings/billing",
        })
        .run();
    }

    return { newExpiryDate, subscriptionId: paymentId };
  }, { behavior: "immediate" });
}

export function processPlatformBillingWebhook(
  db: AppDb,
  payload: {
    id?: number | string;
    gateway?: string;
    transactionDate?: string;
    accountNumber?: string;
    content?: string;
    transferType?: "in" | "out";
    transferAmount?: number;
    referenceCode?: string;
  },
  apiKeyHeader?: string,
): ProcessWebhookResult {
  // 1. Bắt buộc xác thực API Key nền tảng: thiếu key hoặc sai key đều bị từ chối.
  const config = getPlatformBillingConfig(db);
  if (!isValidPlatformBillingKey(config.sepayApiKey, apiKeyHeader)) {
    return {
      success: false,
      message: "API Key xác thực Webhook không hợp lệ.",
    };
  }

  // Chỉ xử lý giao dịch tiền vào (tiền nạp mua gói)
  if (payload?.transferType && payload.transferType !== "in") {
    return {
      success: true,
      message: "Bỏ qua giao dịch tiền ra (transferType: out).",
    };
  }

  const rawContent = typeof payload?.content === "string" ? payload.content.toUpperCase() : "";
  const transferAmount = Number(payload.transferAmount || 0);

  // 2. Tìm mã nạp dạng SCxxxxx trong nội dung
  const codeMatch = rawContent.match(/SC[0-9]{4,6}/i) || rawContent.match(/SC[A-Z0-9]{4,8}/i);
  if (!codeMatch) {
    if (!rawContent || rawContent.includes("TEST") || rawContent.includes("THU NGHIEM")) {
      return {
        success: true,
        message: "StudioCore Platform Billing Webhook nhận tín hiệu thử nghiệm SePay thành công! (HTTP 200 OK)",
      };
    }
    return {
      success: false,
      message: "Không tìm thấy mã thanh toán hợp lệ (dạng SCxxxxx) trong nội dung chuyển khoản.",
    };
  }

  const transferCode = codeMatch[0].toUpperCase();

  // 3. Tìm hóa đơn theo mã chuyển khoản
  const subscription = db
    .select()
    .from(platformSubscriptions)
    .where(eq(platformSubscriptions.code, transferCode))
    .get();

  if (!subscription) {
    return {
      success: false,
      message: `Không tìm thấy đơn nạp gói với mã ${transferCode}.`,
    };
  }

  // 4. Kiểm tra số tiền chuyển vào
  if (!Number.isFinite(transferAmount) || transferAmount < subscription.amount) {
    return {
      success: false,
      message: `Số tiền chuyển khoản (${transferAmount.toLocaleString("vi-VN")} đ) chưa đủ giá trị gói cước (${subscription.amount.toLocaleString("vi-VN")} đ).`,
    };
  }

  // 5. Kích hoạt gói cước ngay lập tức
  const result = activateSubscription(db, subscription.id, {
    gateway: payload.gateway,
    transactionRef: payload.referenceCode || String(payload.id || ""),
    accountNumber: payload.accountNumber,
    content: payload.content,
    receivedAmount: transferAmount,
  }, true);
  if (!result) return { success: false, message: "Giao dịch không hợp lệ hoặc đã được xử lý." };

  return {
    success: true,
    message: result.newExpiryDate
      ? `Thanh toán thành công! Đã kích hoạt gói ${subscription.plan} cho studio tới ngày ${result.newExpiryDate.toLocaleDateString("vi-VN")}.`
      : "Đã ghi nhận chuyển khoản để đối soát vì gói hiện tại khác với gói đã thanh toán.",
    subscriptionId: result.subscriptionId,
    plan: subscription.plan,
    tenantId: subscription.tenantId,
  };
}

export function simulateDevSubscriptionPayment(
  db: AppDb,
  subscriptionId: string,
): ProcessWebhookResult {
  const subscription = db
    .select()
    .from(platformSubscriptions)
    .where(eq(platformSubscriptions.id, subscriptionId))
    .get();

  if (!subscription) {
    return { success: false, message: "Không tìm thấy đơn nạp." };
  }

  if (subscription.status === "completed") {
    return { success: true, message: "Đơn nạp này đã được duyệt trước đó." };
  }

  const result = activateSubscription(db, subscription.id, {
    gateway: "MBBank Test",
    transactionRef: `TEST_${subscription.id}`,
    accountNumber: "0987654321",
    content: `${subscription.code} test payment`,
  });
  if (!result?.newExpiryDate) return { success: false, message: "Giao dịch không hợp lệ hoặc đã được xử lý." };

  return {
    success: true,
    message: `[Giả lập thanh toán thành công] Đã kích hoạt gói ${subscription.plan} tới ngày ${result.newExpiryDate.toLocaleDateString("vi-VN")}.`,
    subscriptionId: subscription.id,
    plan: subscription.plan,
    tenantId: subscription.tenantId,
  };
}
