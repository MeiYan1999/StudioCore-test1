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

  const groups: NavGroup[] = [];

  if (hasPermission(actor.permissions, "dashboard.view")) {
    groups.push({
      label: "Tổng quan",
      items: [
        { href: "/manage/dashboard", label: "Dashboard", icon: "dashboard" },
      ],
    });
  }

  if (hasPermission(actor.permissions, "khachhang.xem")) {
    groups.push({
      label: "Kinh doanh",
      items: [
        { href: "/manage/customers", label: "Khách hàng", icon: "customers" },
        { href: "/manage/campaigns", label: "Chiến dịch", icon: "campaigns" },
        { href: "/manage/inbox", label: "Inbox", icon: "inbox" },
      ],
    });
  }

  if (hasAnyPermission(actor.permissions, ["orders.view", "hopdong.xem"])) {
    const businessItems: NavItem[] = [
      ...(hasPermission(actor.permissions, "orders.view")
        ? [{ href: "/manage/orders", label: "Đơn hàng", icon: "orders" as const }]
        : []),
      { href: "/crm/de-xuat", label: "Đề xuất báo giá", icon: "documents" as const },
      ...(hasPermission(actor.permissions, "orders.view")
        ? [
            { href: "/manage/services", label: "Dịch vụ", icon: "services" as const },
            { href: "/manage/vouchers", label: "Voucher", icon: "vouchers" as const },
            { href: "/manage/products", label: "Sản phẩm", icon: "products" as const },
          ]
        : []),
    ];

    const businessGroup = groups.find((group) => group.label === "Kinh doanh");
    if (businessGroup) {
      businessGroup.items.push(...businessItems);
    } else {
      groups.push({ label: "Kinh doanh", items: businessItems });
    }
  }

  if (hasPermission(actor.permissions, "lichchup.xem")) {
    groups.push({
      label: "Sản xuất",
      items: [
        { href: "/manage/calendar", label: "Lịch chụp", icon: "calendar" },
        ...(businessMode !== "rental"
          ? [{ href: "/crm/hau-ky", label: "Hậu kỳ", icon: "tasks" as const }]
          : []),
        ...(hasPermission(actor.permissions, "lichchup.sua")
          ? [
              {
                href: "/manage/settings/rooms",
                label: "Phòng chụp",
                icon: "rooms" as const,
              },
            ]
          : []),
      ],
    });

    groups.push({
      label: "Vận hành",
      items: [
        { href: "/manage/wardrobe", label: "Kho trang phục", icon: "wardrobe" },
      ],
    });
  }

  if (hasPermission(actor.permissions, "tasks.view")) {
    let operationsGroup = groups.find((group) => group.label === "Vận hành");
    if (!operationsGroup) {
      operationsGroup = { label: "Vận hành", items: [] };
      groups.push(operationsGroup);
    }
    operationsGroup.items.push(
      { href: "/manage/tasks", label: "Công việc", icon: "tasks" },
      { href: "/manage/documents", label: "Tài liệu", icon: "documents" },
    );
  }

  if (hasPermission(actor.permissions, "staff.view")) {
    let operationsGroup = groups.find((group) => group.label === "Vận hành");
    if (!operationsGroup) {
      operationsGroup = { label: "Vận hành", items: [] };
      groups.push(operationsGroup);
    }
    operationsGroup.items.push({
      href: "/manage/staff",
      label: "Nhân sự",
      icon: "staff",
    });
  }

  const financeItems: NavItem[] = [];
  if (hasPermission(actor.permissions, "soquy.xem")) financeItems.push(
    { href: "/crm/so-quy", label: "Sổ quỹ", icon: "finance" },
  );
  if (hasPermission(actor.permissions, "taichinh.xem")) financeItems.push(
    { href: "/manage/finance/invoices", label: "Hóa đơn", icon: "invoices" },
    { href: "/manage/finance/debts", label: "Công nợ", icon: "debts" },
  );
  if (hasAnyPermission(actor.permissions, ["finance.view", "thuong.xem", "luong.caidat"])) financeItems.push(
    { href: "/manage/finance/commissions", label: "Hoa hồng", icon: "commissions" },
  );
  if (hasPermission(actor.permissions, "luong.xem")) financeItems.push(
    { href: "/manage/payroll", label: "Bảng lương", icon: "payroll" },
  );
  if (hasPermission(actor.permissions, "reports.view") && hasPermission(actor.permissions, "taichinh.xem")) financeItems.push(
    { href: "/manage/reports", label: "Báo cáo", icon: "reports" },
  );
  if (financeItems.length) groups.push({ label: "Tài chính", items: financeItems });

  if (hasPermission(actor.permissions, "album.xem")) {
    let productionGroup = groups.find((group) => group.label === "Sản xuất");
    if (!productionGroup) {
      productionGroup = { label: "Sản xuất", items: [] };
      groups.push(productionGroup);
    }
    productionGroup.items.push(
      { href: "/manage/photos", label: "Album ảnh", icon: "photos" },
      { href: "/manage/drive", label: "StudioCore Drive", icon: "drive" as const },
      { href: "/manage/photos/filter", label: "Lọc ảnh khách chọn", icon: "filter" },
    );
  }

  if (hasPermission(actor.permissions, "thietbi.xem")) {
    const rentalItems: NavItem[] = [
      { href: "/manage/equipment", label: "Thiết bị", icon: "equipment" },
    ];
    if (businessMode === "rental" || businessMode === "studio_rental") {
      rentalItems.push({
        href: "/manage/equipment/rentals",
        label: "Đơn thuê thiết bị",
        icon: "rentals",
      });
    }
    if (businessMode === "rental" && hasPermission(actor.permissions, "lichchup.xem")) {
      rentalItems.push({
        href: "/manage/wardrobe/rentals",
        label: "Phiếu thuê trang phục",
        icon: "rentals",
      });
    }
    const group = groups.find((group) => group.label === "Vận hành");
    if (group) group.items.push(...rentalItems);
    else groups.push({ label: "Vận hành", items: rentalItems });
  }

  if (businessMode === "makeup" && hasPermission(actor.permissions, "lichchup.xem")) {
    groups
      .find((group) => group.label === "Sản xuất")
      ?.items.push({ href: "/manage/makeup-jobs", label: "Job makeup", icon: "tasks" });
  }

  if (hasPermission(actor.permissions, "website.sua")) {
    groups.push({
      label: "Website & tăng trưởng",
      items: [
        {
          href: "/website-studio",
          label: "Website Studio",
          icon: "website",
        },
      ],
    });
  }

  const canManageSettings =
    hasPermission(actor.permissions, "settings.manage") ||
    hasPermission(actor.permissions, "settings.view");
  const canViewAudit = hasPermission(actor.permissions, "nhatky.xem");
  const canManageRoles = hasPermission(actor.permissions, "vaitro.quanly");
  const canManageStaff = hasPermission(actor.permissions, "nhansu.quanly");
  const canEditStudio = hasPermission(actor.permissions, "caidat.sua");

  if (canManageSettings || canViewAudit || canManageRoles || canManageStaff || canEditStudio) {
    const systemItems: NavItem[] = [];

    if (canManageRoles) systemItems.push({ href: "/manage/settings/roles", label: "Vai trò & quyền", icon: "settings" });
    if (canManageStaff) systemItems.push({ href: "/manage/settings/users", label: "Tài khoản nhân sự", icon: "staff" });
    if (canEditStudio && !canManageSettings) systemItems.push({ href: "/manage/settings/studio", label: "Thông tin Studio", icon: "settings" });

    if (canViewAudit) {
      systemItems.push({
        href: "/manage/activity-log",
        label: "Nhật ký hoạt động",
        icon: "audit",
      });
    }

    if (canManageSettings) {
      systemItems.push({
        href: "/manage/settings",
        label: "Cài đặt",
        icon: "settings",
      });
      systemItems.push({
        href: "/manage/settings/billing",
        label: "Quản lý gói",
        icon: "billing",
      });
    }

    if (systemItems.length > 0) {
      groups.push({
        label: "Hệ thống",
        items: systemItems,
      });
    }
  }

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
      {children}
    </AppShell>
  );
}
