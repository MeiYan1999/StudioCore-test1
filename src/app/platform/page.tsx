import Link from "next/link";
import { count, desc, eq, inArray, isNull, like, ne, or, and, sql } from "drizzle-orm";
import {
  Building2,
  Clock,
  DollarSign,
  Download,
  KeyRound,
  Mail,
  Phone,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { BrandIcon } from "@/components/brand/brand-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { hasPermission } from "@/lib/auth/permissions";
import { requireActor } from "@/lib/auth/session";
import { logoutAction } from "@/lib/auth/actions";
import { INTERNAL_PLATFORM_TENANT_ID } from "@/lib/auth/platform-admin";
import { getDb } from "@/lib/db/client";
import { branches, contactRequests, platformSubscriptions, staff, tenants } from "@/lib/db/schema";
import { formatDateTime, formatVnd } from "@/lib/utils";
import { getPlatformBillingConfig } from "@/lib/services/subscription-service";
import { BUSINESS_TRIAL_NAME, BUSINESS_TRIAL_PLAN, isTrialPlan, resolvePlanKey, SUBSCRIPTION_PLANS } from "@/lib/subscription-plans";
import {
  TenantPlanSelect,
  TenantStatusSelect,
  ContactRequestStatusSelect,
  ResetOwnerPasswordModal,
  ExtendTenantPlanModal,
  CreateTenantModal,
  DeleteTenantModal,
} from "./tenant-row-controls";
import { PlatformBillingCard } from "./platform-billing-card";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Quản trị nền tảng SaaS — StudioCore Platform",
  robots: { index: false, follow: false },
};

export default async function PlatformPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; plan?: string; status?: string }>;
}) {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "tenants.manage")) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <ForbiddenState description="Chỉ platform admin được truy cập khu vực quản lý tenant." />
      </div>
    );
  }

  const params = await searchParams;
  const query = (params.q ?? "").trim();
  const filterPlan = resolvePlanKey(params.plan ?? "") ?? "";
  const filterStatus = params.status ?? "";

  const db = getDb();

  const customerTenantFilter = ne(tenants.id, INTERNAL_PLATFORM_TENANT_ID);
  const allTenants = db.select().from(tenants).where(customerTenantFilter).all();

  const totalStudios = allTenants.length;
  const activeTenants = allTenants.filter((t) => t.status === "active").length;
  const trialTenants = allTenants.filter((t) => isTrialPlan(t.plan)).length;
  const suspendedTenants = allTenants.filter((t) => t.status === "suspended").length;

  const estimatedMrr = allTenants
    .filter((t) => t.status === "active")
    .reduce((sum, t) => {
      const key = resolvePlanKey(t.plan);
      return sum + (key ? SUBSCRIPTION_PLANS[key].monthly : 0);
    }, 0);

  const collectedPayments = db
    .select({
      amount: platformSubscriptions.amount,
      receivedAmount: platformSubscriptions.receivedAmount,
      status: platformSubscriptions.status,
    })
    .from(platformSubscriptions)
    .where(and(
      inArray(platformSubscriptions.status, ["completed", "review_required"]),
      ne(platformSubscriptions.tenantId, INTERNAL_PLATFORM_TENANT_ID),
      or(isNull(platformSubscriptions.gateway), ne(platformSubscriptions.gateway, "manual_admin")),
    ))
    .all();

  const totalRevenueCollected = collectedPayments.reduce((sum, s) => sum + (s.receivedAmount ?? s.amount), 0);
  const completedPaymentCount = collectedPayments.filter((s) => s.status === "completed").length;
  const reviewPaymentCount = collectedPayments.length - completedPaymentCount;

  // Filtered tenants for display
  const conditions = [customerTenantFilter];
  if (query) {
    const match = or(like(tenants.name, `%${query}%`), like(tenants.slug, `%${query}%`));
    if (match) conditions.push(match);
  }
  if (filterPlan) {
    conditions.push(inArray(sql`lower(trim(${tenants.plan}))`, filterPlan === "enterprise" ? ["enterprise", "business"] : [filterPlan]));
  }
  if (filterStatus) {
    conditions.push(eq(tenants.status, filterStatus));
  }

  const tenantRows = db
    .select()
    .from(tenants)
    .where(and(...conditions))
    .orderBy(desc(tenants.createdAt))
    .all();

  const branchCounts = db
    .select({ tenantId: branches.tenantId, value: count() })
    .from(branches)
    .groupBy(branches.tenantId)
    .all();

  const staffCounts = db
    .select({ tenantId: staff.tenantId, value: count() })
    .from(staff)
    .groupBy(staff.tenantId)
    .all();

  const branchMap = new Map(branchCounts.map((row) => [row.tenantId, row.value]));
  const staffMap = new Map(staffCounts.map((row) => [row.tenantId, row.value]));

  const ownerRows = db
    .select({
      tenantId: staff.tenantId,
      name: staff.name,
      email: staff.email,
      phone: staff.phone,
    })
    .from(staff)
    .where(eq(staff.role, "owner"))
    .all();

  const ownerMap = new Map(ownerRows.map((o) => [o.tenantId, o]));

  const requests = db
    .select()
    .from(contactRequests)
    .orderBy(desc(contactRequests.createdAt))
    .limit(50)
    .all();

  const newRequests =
    db
      .select({ value: count() })
      .from(contactRequests)
      .where(eq(contactRequests.status, "new"))
      .get()?.value ?? 0;

  const platformConfig = getPlatformBillingConfig(db);
  const recentSubs = db
    .select({
      id: platformSubscriptions.id,
      tenantId: platformSubscriptions.tenantId,
      plan: platformSubscriptions.plan,
      billingCycle: platformSubscriptions.billingCycle,
      amount: platformSubscriptions.amount,
      receivedAmount: platformSubscriptions.receivedAmount,
      code: platformSubscriptions.code,
      transferCode: platformSubscriptions.transferCode,
      transactionRef: platformSubscriptions.transactionRef,
      status: platformSubscriptions.status,
      gateway: platformSubscriptions.gateway,
      expiresAt: platformSubscriptions.expiresAt,
      createdAt: platformSubscriptions.createdAt,
      paidAt: platformSubscriptions.paidAt,
    })
    .from(platformSubscriptions)
    .where(ne(platformSubscriptions.tenantId, INTERNAL_PLATFORM_TENANT_ID))
    .orderBy(desc(platformSubscriptions.createdAt))
    .limit(20)
    .all();

  const tenantNameMap = new Map(allTenants.map((t) => [t.id, t.name]));
  const formattedSubs = recentSubs.map((s) => ({
    ...s,
    tenantName: tenantNameMap.get(s.tenantId) || s.tenantId,
  }));

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <BrandIcon />
            <div>
              <p className="text-sm font-semibold">StudioCore SuperAdmin</p>
              <p className="text-[11px] text-muted-foreground">
                Quản lý hệ sinh thái khách hàng B2B · {actor.staffName}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/platform/ban-quyen">
                <KeyRound className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                Bản quyền phần mềm
              </Link>
            </Button>
            <CreateTenantModal />
            <Button asChild variant="outline" size="sm">
              <a href="/api/exports/platform-backup" download>
                <Download className="mr-1.5 h-3.5 w-3.5" />
                Sao lưu hệ thống
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/">Xem website</Link>
            </Button>
            {actor.canChangePassword ? (
              <Button asChild variant="ghost" size="sm">
                <Link href="/change-password">Đổi mật khẩu</Link>
              </Button>
            ) : null}
            <form action={logoutAction}>
              <Button type="submit" variant="ghost" size="sm">
                Đăng xuất
              </Button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1360px] px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Badge tone="info">
              <ShieldCheck className="mr-1 h-3.5 w-3.5" aria-hidden />
              Trung tâm kiểm soát Studio SaaS
            </Badge>
            <h1 className="mt-2 text-2xl font-bold tracking-tight">Quản lý Studio Khách hàng &amp; Gói cước</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Phê duyệt tài khoản, nâng cấp gói dịch vụ, kích hoạt trạng thái và tiếp nhận yêu cầu tư vấn trực tiếp từ web.
            </p>
          </div>
          <div className="rounded-xl border border-primary/20 bg-accent/40 p-3 text-right">
            <span className="text-xs text-muted-foreground">Doanh thu định kỳ (Ước tính MRR)</span>
            <p className="text-xl font-bold text-primary">{formatVnd(estimatedMrr)}/tháng</p>
          </div>
        </div>

        {/* Metric Cards */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <div className="rounded-xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase text-muted-foreground">Tổng Studio</span>
              <Building2 className="h-4 w-4 text-primary" />
            </div>
            <p className="mt-2 text-2xl font-bold">{totalStudios}</p>
            <p className="text-xs text-muted-foreground">Toàn hệ thống</p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase text-muted-foreground">Đang trả phí</span>
              <DollarSign className="h-4 w-4 text-[var(--success)]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[var(--success)]">{activeTenants}</p>
            <p className="text-xs text-muted-foreground">Active studio</p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase text-muted-foreground">Đang dùng thử</span>
              <Users className="h-4 w-4 text-blue-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-blue-500">{trialTenants}</p>
            <p className="text-xs text-muted-foreground">Studio có gói dùng thử</p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase text-muted-foreground">Đã thu qua VietQR</span>
              <Sparkles className="h-4 w-4 text-emerald-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-600">{formatVnd(totalRevenueCollected)}</p>
            <p className="text-xs text-muted-foreground">
              {completedPaymentCount} đơn hoàn tất{reviewPaymentCount > 0 && ` · ${reviewPaymentCount} chờ đối soát`}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase text-muted-foreground">Tạm khóa</span>
              <span className="h-2 w-2 rounded-full bg-amber-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-amber-500">{suspendedTenants}</p>
            <p className="text-xs text-muted-foreground">Hết hạn / Khóa</p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase text-muted-foreground">Yêu cầu tư vấn</span>
              <Mail className="h-4 w-4 text-rose-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-rose-500">{newRequests} mới</p>
            <p className="text-xs text-muted-foreground">{requests.length} tổng lead</p>
          </div>
        </section>

        {/* Platform Billing & SePay Config */}
        <PlatformBillingCard
          platformConfig={platformConfig}
          recentTransactions={formattedSubs}
        />

        {/* Search & Filter Toolbar */}
        <section className="mt-8 rounded-xl border border-border bg-surface p-4">
          <form method="get" className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[240px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                name="q"
                defaultValue={query}
                placeholder="Tìm theo tên studio hoặc slug..."
                className="pl-9"
              />
            </div>
            <select
              name="plan"
              defaultValue={filterPlan}
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground shadow-sm focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">Tất cả gói cước</option>
              <option value="trial">Gói Dùng thử (Trial)</option>
              <option value="basic">Gói Cơ bản (399k)</option>
              <option value="pro">Gói Pro (499k)</option>
              <option value="enterprise">Gói Doanh nghiệp (699k)</option>
              <option value={BUSINESS_TRIAL_PLAN}>{BUSINESS_TRIAL_NAME}</option>
            </select>
            <select
              name="status"
              defaultValue={filterStatus}
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground shadow-sm focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="active">Đang hoạt động (Active)</option>
              <option value="trial">Dùng thử (Trial)</option>
              <option value="suspended">Tạm khóa (Suspended)</option>
            </select>
            <Button type="submit" size="sm">
              Lọc danh sách
            </Button>
            {query || filterPlan || filterStatus ? (
              <Button asChild variant="ghost" size="sm">
                <Link href="/platform">Đặt lại</Link>
              </Button>
            ) : null}
          </form>
        </section>

        {/* Tenant Table */}
        <section className="mt-4 overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Building2 className="h-4 w-4 text-primary" aria-hidden />
              Danh sách Studio đối tác ({tenantRows.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] text-sm">
              <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Studio (Tenant)</th>
                  <th className="px-4 py-3">Chủ Studio (Owner)</th>
                  <th className="px-4 py-3">Gói dịch vụ</th>
                  <th className="px-4 py-3">Hạn gói cước</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Chi nhánh</th>
                  <th className="px-4 py-3 text-right">Nhân sự</th>
                  <th className="px-4 py-3">Ngày tạo</th>
                  <th className="px-4 py-3 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {tenantRows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-muted-foreground">
                      Không tìm thấy studio nào phù hợp với bộ lọc.
                    </td>
                  </tr>
                ) : (
                  tenantRows.map((tenant) => {
                    const owner = ownerMap.get(tenant.id);
                    // eslint-disable-next-line react-hooks/purity -- server component, rendered once per request
                    const nowMs = Date.now();
                    const expiresAt = tenant.planExpiresAt;
                    const daysRemaining = expiresAt
                      ? Math.ceil((expiresAt.getTime() - nowMs) / (1000 * 60 * 60 * 24))
                      : null;

                    return (
                      <tr key={tenant.id} className="transition-colors hover:bg-accent/30">
                        <td className="px-4 py-3 font-medium">
                          <div className="font-semibold text-foreground">{tenant.name}</div>
                          <div className="font-mono text-xs text-muted-foreground">slug: {tenant.slug}</div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {owner ? (
                            <div>
                              <p className="font-medium text-foreground">{owner.name}</p>
                              {owner.email ? (
                                <p className="text-muted-foreground">
                                  <a href={`mailto:${owner.email}`} className="hover:text-primary">
                                    {owner.email}
                                  </a>
                                </p>
                              ) : null}
                              {owner.phone ? (
                                <p className="flex items-center gap-1 text-muted-foreground">
                                  <Phone className="h-3 w-3" />
                                  <a href={`tel:${owner.phone}`} className="hover:text-primary">
                                    {owner.phone}
                                  </a>
                                </p>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <TenantPlanSelect tenantId={tenant.id} currentPlan={tenant.plan} />
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {daysRemaining !== null ? (
                            daysRemaining > 0 ? (
                              <div>
                                <span className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  Còn {daysRemaining} ngày
                                </span>
                                <p className="text-[11px] text-muted-foreground">{formatDateTime(expiresAt!)}</p>
                              </div>
                            ) : (
                              <div>
                                <span className="font-semibold text-rose-600 dark:text-rose-400">Hết hạn</span>
                                <p className="text-[11px] text-muted-foreground">{formatDateTime(expiresAt!)}</p>
                              </div>
                            )
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <TenantStatusSelect tenantId={tenant.id} currentStatus={tenant.status} />
                        </td>
                        <td className="px-4 py-3 text-right font-medium">{branchMap.get(tenant.id) ?? 0}</td>
                        <td className="px-4 py-3 text-right font-medium">{staffMap.get(tenant.id) ?? 0}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {formatDateTime(tenant.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <ExtendTenantPlanModal
                              tenantId={tenant.id}
                              tenantName={tenant.name}
                              currentPlan={tenant.plan}
                            />
                            {owner ? (
                              <ResetOwnerPasswordModal tenantId={tenant.id} ownerName={owner.name} />
                            ) : null}
                            <DeleteTenantModal
                              tenantId={tenant.id}
                              tenantName={tenant.name}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Contact Requests (Inbound CRM Leads) */}
        <section className="mt-8 overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Mail className="h-4 w-4 text-primary" aria-hidden />
              Yêu cầu tư vấn &amp; Khách hàng tiềm năng ({requests.length})
            </h2>
            <Badge tone="warning">{newRequests} yêu cầu mới</Badge>
          </div>
          {requests.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">Chưa có yêu cầu liên hệ nào.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[800px] text-sm">
                <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Khách hàng</th>
                    <th className="px-4 py-3">Tên Studio</th>
                    <th className="px-4 py-3">Liên hệ</th>
                    <th className="px-4 py-3">Nội dung nhu cầu</th>
                    <th className="px-4 py-3">Nguồn</th>
                    <th className="px-4 py-3">Thời gian</th>
                    <th className="px-4 py-3">Trạng thái xử lý</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {requests.map((request) => (
                    <tr key={request.id} className="transition-colors hover:bg-accent/20">
                      <td className="px-4 py-3 font-medium text-foreground">{request.name}</td>
                      <td className="px-4 py-3 text-foreground">{request.studioName || "—"}</td>
                      <td className="px-4 py-3 text-xs">
                        <div>
                          <a href={`mailto:${request.email}`} className="text-primary hover:underline">
                            {request.email}
                          </a>
                        </div>
                        {request.phone ? (
                          <div className="mt-0.5">
                            <a href={`tel:${request.phone}`} className="font-semibold text-foreground hover:underline">
                              {request.phone}
                            </a>
                          </div>
                        ) : null}
                      </td>
                      <td className="max-w-xs px-4 py-3 text-xs leading-5 text-muted-foreground">
                        <p className="line-clamp-2" title={request.message}>
                          {request.message}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <Badge tone="neutral">{request.source}</Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {formatDateTime(request.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <ContactRequestStatusSelect requestId={request.id} currentStatus={request.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
