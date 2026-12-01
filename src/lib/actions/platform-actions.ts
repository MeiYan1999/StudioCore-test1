"use server";

import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { requireActor } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { getDb } from "@/lib/db/client";
import { contactRequests, platformSubscriptions, staff, tenants } from "@/lib/db/schema";
import { hashSecret } from "@/lib/auth/password";
import { INTERNAL_PLATFORM_TENANT_ID } from "@/lib/auth/platform-admin";
import { AuthorizationError } from "@/lib/errors";
import { registerTenant } from "@/lib/services/onboarding-service";
import { addBillingMonths, BUSINESS_TRIAL_MONTHS, BUSINESS_TRIAL_PLAN, isPaidPlan, isTrialPlan, planName, resolvePlanKey } from "@/lib/subscription-plans";

const INTERNAL_TENANT_ERROR = "Không thể thay đổi studio nội bộ của nền tảng.";

export async function updateTenantPlanAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "tenants.manage")) {
    throw new AuthorizationError("Chỉ platform admin mới có quyền đổi gói tenant.");
  }
  const tenantId = String(formData.get("tenantId") ?? "");
  const plan = resolvePlanKey(String(formData.get("plan") ?? ""));
  if (!tenantId || !plan) return;
  if (tenantId === INTERNAL_PLATFORM_TENANT_ID) throw new AuthorizationError(INTERNAL_TENANT_ERROR);

  const db = getDb();
  db.update(tenants)
    .set({ plan, updatedAt: new Date() })
    .where(eq(tenants.id, tenantId))
    .run();

  revalidatePath("/platform");
}

export async function updateTenantStatusAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "tenants.manage")) {
    throw new AuthorizationError("Chỉ platform admin mới có quyền đổi trạng thái tenant.");
  }
  const tenantId = String(formData.get("tenantId") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!tenantId || !status) return;
  if (tenantId === INTERNAL_PLATFORM_TENANT_ID) throw new AuthorizationError(INTERNAL_TENANT_ERROR);

  const db = getDb();
  db.update(tenants)
    .set({ status, updatedAt: new Date() })
    .where(eq(tenants.id, tenantId))
    .run();

  revalidatePath("/platform");
}

export async function updateContactRequestStatusAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "tenants.manage")) {
    throw new AuthorizationError("Chỉ platform admin mới có quyền quản lý yêu cầu liên hệ.");
  }
  const requestId = String(formData.get("requestId") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!requestId || !status) return;

  const db = getDb();
  db.update(contactRequests)
    .set({ status, updatedAt: new Date() })
    .where(eq(contactRequests.id, requestId))
    .run();

  revalidatePath("/platform");
}

export async function resetTenantOwnerPasswordAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "tenants.manage")) {
    throw new AuthorizationError("Chỉ platform admin mới có quyền đặt lại mật khẩu owner.");
  }
  const tenantId = String(formData.get("tenantId") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "Studio@123456");
  if (!tenantId) return;
  if (tenantId === INTERNAL_PLATFORM_TENANT_ID) throw new AuthorizationError(INTERNAL_TENANT_ERROR);

  const db = getDb();
  const passwordHash = hashSecret(newPassword);

  db.update(staff)
    .set({ passwordHash, updatedAt: new Date() })
    .where(and(eq(staff.tenantId, tenantId), eq(staff.role, "owner")))
    .run();

  revalidatePath("/platform");
}

export async function createTenantFromPlatformAction(formData: FormData): Promise<{
  success: boolean;
  message?: string;
  error?: string;
}> {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "tenants.manage")) {
    throw new AuthorizationError("Chỉ platform admin mới có quyền tạo studio mới.");
  }

  const studioName = String(formData.get("studioName") ?? "").trim();
  const ownerName = String(formData.get("ownerName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const phone = String(formData.get("phone") ?? "").trim();
  const plan = resolvePlanKey(String(formData.get("plan") ?? BUSINESS_TRIAL_PLAN));
  const password = String(formData.get("password") ?? "Studio@123456").trim();
  const months = plan === BUSINESS_TRIAL_PLAN ? BUSINESS_TRIAL_MONTHS : Number(formData.get("months") ?? 1);

  if (!studioName || !ownerName || !email) {
    return { success: false, error: "Vui lòng điền đầy đủ tên Studio, tên Chủ studio và Email." };
  }
  if (!plan || !Number.isInteger(months) || months < 1 || months > 12) {
    return { success: false, error: "Gói cước hoặc thời hạn không hợp lệ." };
  }

  try {
    const db = getDb();
    const result = registerTenant(db, {
      studioName,
      ownerName,
      email,
      phone,
      password: password || "Studio@123456",
      branchName: `${studioName} — Trụ sở chính`,
      branchAddress: "Hà Nội",
      branchPhone: phone,
    });

    const expiresAt = addBillingMonths(new Date(), months);
    db.update(tenants)
      .set({
        plan,
        status: "active",
        planExpiresAt: expiresAt,
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, result.tenantId))
      .run();

    revalidatePath("/platform");
    return {
      success: true,
      message: `Đã tạo thành công Studio "${studioName}" với email ${email}!`,
    };
  } catch (err) {
    return { success: false, error: (err as Error)?.message || "Lỗi tạo studio." };
  }
}

export async function extendTenantPlanAction(formData: FormData): Promise<{
  success: boolean;
  message?: string;
  error?: string;
}> {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "tenants.manage")) {
    throw new AuthorizationError("Chỉ platform admin mới có quyền gia hạn gói.");
  }

  const tenantId = String(formData.get("tenantId") ?? "").trim();
  const months = Number(formData.get("months") ?? 1);
  const plan = String(formData.get("plan") ?? "").trim();

  if (!tenantId) return { success: false, error: "Thiếu tenantId." };
  if (tenantId === INTERNAL_PLATFORM_TENANT_ID) return { success: false, error: INTERNAL_TENANT_ERROR };

  const db = getDb();
  const tenant = db.select().from(tenants).where(eq(tenants.id, tenantId)).get();
  if (!tenant) return { success: false, error: "Không tìm thấy Studio." };

  const targetPlan = resolvePlanKey(plan || tenant.plan);
  if (!isPaidPlan(targetPlan) || !Number.isInteger(months) || months < 1 || months > 12) {
    return { success: false, error: "Gói cước hoặc thời hạn không hợp lệ." };
  }
  const now = new Date();
  const currentExpiry =
    !isTrialPlan(tenant.plan) && tenant.planExpiresAt && tenant.planExpiresAt > now
      ? tenant.planExpiresAt
      : now;

  const newExpiry = addBillingMonths(currentExpiry, months);

  db.transaction((tx) => {
    tx.update(tenants)
      .set({
        plan: targetPlan,
        status: "active",
        planExpiresAt: newExpiry,
        updatedAt: now,
      })
      .where(eq(tenants.id, tenantId))
      .run();

    // Ghi nhật ký vào platform_subscriptions để thống kê
    const subId = `sub_manual_${crypto.randomUUID().slice(0, 12)}`;
    const code = `SC_MAN_${subId.slice("sub_manual_".length)}`;

    tx.insert(platformSubscriptions)
      .values({
        id: subId,
        tenantId,
        plan: targetPlan,
        billingCycle: months >= 12 ? "yearly" : "monthly",
        amount: 0,
        code,
        status: "completed",
        gateway: "manual_admin",
        content: `SuperAdmin kích hoạt thủ công +${months} tháng`,
        expiresAt: newExpiry,
        paidAt: now,
      })
      .run();
  });

  revalidatePath("/platform");
  return {
    success: true,
    message: `Đã gia hạn thành công gói ${planName(targetPlan)} thêm ${months} tháng cho studio "${tenant.name}"!`,
  };
}

export async function deleteTenantFromPlatformAction(formData: FormData): Promise<{
  success: boolean;
  message?: string;
  error?: string;
}> {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "tenants.manage")) {
    throw new AuthorizationError("Chỉ platform admin mới có quyền xóa tài khoản studio.");
  }

  const tenantId = String(formData.get("tenantId") ?? "").trim();
  if (!tenantId) return { success: false, error: "Thiếu tenantId." };
  if (tenantId === INTERNAL_PLATFORM_TENANT_ID) return { success: false, error: INTERNAL_TENANT_ERROR };

  const db = getDb();
  const tenant = db.select().from(tenants).where(eq(tenants.id, tenantId)).get();
  if (!tenant) return { success: false, error: "Không tìm thấy studio cần xóa." };

  const tables = [
    "activity_logs",
    "branches",
    "customers",
    "notifications",
    "password_reset_tokens",
    "role_permissions",
    "website_events",
    "website_leads",
    "studio_websites",
    "services",
    "sessions",
    "settings",
    "staff",
    "staff_branches",
    "wardrobe_items",
    "customer_interactions",
    "order_items",
    "order_status_history",
    "smart_proposals",
    "orders",
    "payments",
    "products",
    "service_addons",
    "vouchers",
    "appointments",
    "makeup_job_fees",
    "makeup_job_sessions",
    "makeup_jobs",
    "equipment_rental_files",
    "equipment_maintenance",
    "equipment_bundles",
    "equipment_rental_items",
    "equipment_rentals",
    "equipment",
    "equipment_usages",
    "leave_requests",
    "rooms",
    "staff_shifts",
    "wardrobe_rentals",
    "ai_jobs",
    "album_folders",
    "album_sources",
    "albums",
    "drive_connections",
    "drive_video_comments",
    "google_calendar_connections",
    "payment_requests",
    "photo_filter_items",
    "photo_filter_jobs",
    "photo_selections",
    "photos",
    "attendance",
    "budgets",
    "campaigns",
    "commission_rules",
    "commissions",
    "conversations",
    "documents",
    "expenses",
    "invoices",
    "messages",
    "payment_webhook_events",
    "payrolls",
    "task_comments",
    "tasks",
    "transactions",
    "platform_subscriptions",
  ];

  db.run(sql`PRAGMA foreign_keys = OFF`);
  try {
    for (const table of tables) {
      db.run(sql.raw(`DELETE FROM ${table} WHERE tenant_id = '${tenantId}'`));
    }
    db.run(sql.raw(`DELETE FROM tenants WHERE id = '${tenantId}'`));
  } catch (err) {
    return { success: false, error: (err as Error)?.message || "Lỗi xóa studio." };
  } finally {
    db.run(sql`PRAGMA foreign_keys = ON`);
  }

  revalidatePath("/platform");
  return {
    success: true,
    message: `Đã xóa vĩnh viễn Studio "${tenant.name}" và toàn bộ tài khoản liên quan.`,
  };
}
