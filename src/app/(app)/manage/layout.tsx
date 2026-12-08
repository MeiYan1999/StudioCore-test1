import { hasAnyPermission, hasPermission } from "@/lib/auth/permissions";
import { requireActor } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { getDb } from "@/lib/db/client";
import { getNotificationsForActor } from "@/lib/services/notification-service";
import { formatDateTime } from "@/lib/utils";
import {
  AppShell,
  type NavGroup,
  type NavItem,
  type NotificationView,
} from "@/components/layout/app-shell";
import { SectionsProvider } from "@/components/shared/section-tabs";
import { buildSections } from "@/lib/ui/sections";
import { applyBusinessMode } from "@/lib/business-modes";
import { getBusinessMode } from "@/lib/services/settings-service";

export const dynamic = "force-dynamic";

export default async function ManageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const actor = await requireActor();
  const db = getDb();
  const businessMode = getBusinessMode(db, actor.tenantId);
  const notificationSummary = getNotificationsForActor(db, actor);

  const can = (permission: Parameters<typeof hasPermission>[1]) => hasPermission(actor.permissions, permission);
  const groups: NavGroup[] = [];
  const addGroup = (label: string, items: NavItem[]) => {
    if (items.length > 0) groups.push({ label, items });
  };

  addGroup("", can("dashboard.view") ? [{ href: "/manage/dashboard", label: "Tổng quan", icon: "dashboard" }] : []);

  const canSeeOrders = can("orders.view");
  const canSeeQuotes = hasAnyPermission(actor.permissions, ["orders.view", "hopdong.xem"]);
  const canSeeCustomers = can("khachhang.xem");
  addGroup("Kinh doanh", [
    ...(canSeeCustomers ? [{ href: "/manage/customers", label: "Khách hàng", icon: "customers" as const }] : []),
    ...(canSeeOrders ? [{ href: "/manage/orders", label: "Đơn hàng", icon: "orders" as const }] : []),
    ...(canSeeQuotes ? [{ href: "/crm/de-xuat", label: "Đề xuất báo giá", icon: "documents" as const }] : []),
    ...(canSeeCustomers
      ? [
          { href: "/manage/inbox", label: "Inbox", icon: "inbox" as const },
          { href: "/manage/campaigns", label: "Chiến dịch", icon: "campaigns" as const },
        ]
      : []),
  ]);

  addGroup(
    "Bảng giá",
    canSeeOrders
      ? [
          { href: "/manage/services", label: "Dịch vụ", icon: "services" },
          { href: "/manage/products", label: "Sản phẩm", icon: "products" },
          { href: "/manage/vouchers", label: "Voucher", icon: "vouchers" },
        ]
      : [],
  );

  const canSeeSchedule = can("lichchup.xem");
  addGroup("Sản xuất", [
    ...(canSeeSchedule
      ? [
          {
            href: "/manage/calendar",
            label: "Lịch chụp",
            icon: "calendar" as const,
            alsoActive: ["/manage/check-in", "/manage/settings/rooms"],
          },
          ...(businessMode !== "rental" ? [{ href: "/crm/hau-ky", label: "Hậu kỳ", icon: "tasks" as const }] : []),
        ]
      : []),
    ...(businessMode === "makeup" && canSeeSchedule
      ? [{ href: "/manage/makeup-jobs", label: "Job makeup", icon: "tasks" as const }]
      : []),
    ...(can("album.xem")
      ? [
          { href: "/manage/photos", label: "Album ảnh", icon: "photos" as const, alsoActive: ["/manage/albums"] },
          { href: "/manage/drive", label: "StudioCore Drive", icon: "drive" as const },
          { href: "/manage/photos/filter", label: "Lọc ảnh khách chọn", icon: "filter" as const },
        ]
      : []),
  ]);

  addGroup("Kho & cho thuê", [
    ...(canSeeSchedule ? [{ href: "/manage/wardrobe", label: "Kho trang phục", icon: "wardrobe" as const }] : []),
    ...(can("thietbi.xem") ? [{ href: "/manage/equipment", label: "Thiết bị", icon: "equipment" as const }] : []),
  ]);

  addGroup("Nội bộ", [
    ...(can("tasks.view")
      ? [
          { href: "/manage/tasks", label: "Công việc", icon: "tasks" as const },
          { href: "/manage/documents", label: "Tài liệu", icon: "documents" as const },
        ]
      : []),
    ...(can("staff.view")
      ? [{ href: "/manage/staff", label: "Nhân sự", icon: "staff" as const, alsoActive: ["/manage/finance/commissions", "/manage/check-in"] }]
      : hasAnyPermission(actor.permissions, ["finance.view", "thuong.xem", "luong.caidat"])
        ? [{ href: "/manage/finance/commissions", label: "Hoa hồng", icon: "commissions" as const }]
        : []),
  ]);

  const financeItems: NavItem[] = [];
  if (can("soquy.xem")) financeItems.push({ href: "/crm/so-quy", label: "Sổ quỹ", icon: "finance" });
  if (can("taichinh.xem")) {
    financeItems.push(
      { href: "/manage/finance/invoices", label: "Hoá đơn", icon: "invoices" },
      { href: "/manage/finance/debts", label: "Công nợ", icon: "debts" },
    );
  }
  if (can("luong.xem")) financeItems.push({ href: "/manage/payroll", label: "Bảng lương", icon: "payroll" });
  if (can("reports.view") && can("taichinh.xem")) {
    financeItems.push({ href: "/manage/reports", label: "Báo cáo", icon: "reports" });
  }
  addGroup("Tài chính", financeItems);

  addGroup("Website", can("website.sua") ? [{ href: "/website-studio", label: "Website Studio", icon: "website" }] : []);

  const canManageSettings = can("settings.manage") || can("settings.view");
  const canViewAudit = can("nhatky.xem");
  const canManageRoles = can("vaitro.quanly");
  const canManageStaff = can("nhansu.quanly");
  const canEditStudio = can("caidat.sua");
  addGroup("Hệ thống", [
    ...(canViewAudit ? [{ href: "/manage/activity-log", label: "Nhật ký hoạt động", icon: "audit" as const }] : []),
    ...(canManageSettings
      ? [
          { href: "/manage/settings", label: "Cài đặt", icon: "settings" as const },
          { href: "/manage/settings/billing", label: "Quản lý gói", icon: "billing" as const },
        ]
      : [
          ...(canManageRoles ? [{ href: "/manage/settings/roles", label: "Vai trò & quyền", icon: "settings" as const }] : []),
          ...(canManageStaff ? [{ href: "/manage/settings/users", label: "Tài khoản nhân sự", icon: "staff" as const }] : []),
          ...(canEditStudio ? [{ href: "/manage/settings/studio", label: "Thông tin Studio", icon: "settings" as const }] : []),
        ]),
  ]);

  const notifications: NotificationView[] = notificationSummary.items.map((item) => ({
    id: item.id,
    title: item.title,
    content: item.content,
    link: item.link,
    createdAtLabel: formatDateTime(item.createdAt),
    read: item.readAt !== null,
  }));

  return (
    <AppShell
      actor={{
        staffName: actor.staffName,
        staffCode: actor.staffCode,
        staffEmail: actor.staffEmail,
        roleLabel: ROLE_LABELS[actor.role],
        tenantName: actor.tenantName,
        activeBranchId: actor.activeBranchId,
        isOwner: actor.role === "owner",
        readOnly: actor.readOnly,
        planLapsed: actor.planLapsed,
        canRenewPlan: actor.canRenewPlan,
        canChangePassword: actor.canChangePassword,
        branches: actor.branches,
      }}
      nav={applyBusinessMode(groups, businessMode)}
      notifications={notifications}
      unreadCount={notificationSummary.unreadCount}
    >
      <SectionsProvider sections={buildSections(actor, businessMode)}>{children}</SectionsProvider>
    </AppShell>
  );
}
