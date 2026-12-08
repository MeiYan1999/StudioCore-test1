import { hasAnyPermission, hasPermission } from "@/lib/auth/permissions";
import { BUSINESS_MODE_NAV_RULES, normalizeBusinessMode } from "@/lib/business-modes";

export type SectionTab = {
  label: string;
  href: string;
  /** Extra path prefixes that also mark this tab active. */
  match?: string[];
  /** Paths that mark this tab active only on an exact match. */
  exact?: string[];
};

export type SectionDef = {
  id: string;
  prefixes: string[];
  exactPaths?: string[];
  tabs: SectionTab[];
};

type Actor = { permissions: readonly string[] };

type GatedTab = SectionTab & { show: boolean };

/**
 * Tabs shown under the page title. A tab is included only under the same
 * permission / business-mode conditions that the sidebar used for the same page.
 */
export function buildSections(actor: Actor, businessMode: string | null | undefined): SectionDef[] {
  const can = (permission: string) => hasPermission(actor.permissions as never, permission as never);
  const canAny = (permissions: string[]) => hasAnyPermission(actor.permissions as never, permissions as never);
  const hidden = BUSINESS_MODE_NAV_RULES[normalizeBusinessMode(businessMode)].hiddenHrefs;
  const mode = normalizeBusinessMode(businessMode);
  const finish = (id: string, prefixes: string[], tabs: GatedTab[], exactPaths?: string[]): SectionDef | null => {
    const visible = tabs.filter((tab) => tab.show && !hidden.has(tab.href)).map(({ show: _show, ...tab }) => tab);
    return visible.length > 0 ? { id, prefixes, exactPaths, tabs: visible } : null;
  };

  const sections = [
    finish("schedule", ["/manage/calendar", "/manage/settings/rooms"], [
      { label: "Lịch", href: "/manage/calendar", show: can("lichchup.xem") },
      { label: "Phòng chụp", href: "/manage/settings/rooms", show: can("lichchup.sua") },
    ]),
    finish("campaigns", ["/manage/campaigns"], [
      { label: "Chiến dịch", href: "/manage/campaigns", exact: ["/manage/campaigns"], show: can("khachhang.xem") },
      { label: "Fanpage", href: "/manage/campaigns/fanpage", show: can("khachhang.sua") },
    ]),
    finish("photos", ["/manage/photos"], [
      { label: "Album", href: "/manage/photos", exact: ["/manage/photos", "/manage/photos/albums"], show: can("album.xem") },
      { label: "Lọc ảnh khách chọn", href: "/manage/photos/filter", show: can("album.xem") },
    ]),
    finish("wardrobe", ["/manage/wardrobe"], [
      { label: "Trang phục", href: "/manage/wardrobe", exact: ["/manage/wardrobe"], match: [], show: can("lichchup.xem") },
      {
        label: "Phiếu thuê",
        href: "/manage/wardrobe/rentals",
        show: can("thietbi.xem") && mode === "rental" && can("lichchup.xem"),
      },
    ]),
    finish("equipment", ["/manage/equipment"], [
      { label: "Thiết bị", href: "/manage/equipment", exact: ["/manage/equipment"], match: ["/manage/equipment/"], show: can("thietbi.xem") },
      { label: "Bộ kit", href: "/manage/equipment/kits", show: can("thietbi.xem") },
      { label: "Lịch thuê", href: "/manage/equipment/calendar", show: can("thietbi.xem") },
      { label: "Bảo trì", href: "/manage/equipment/maintenance", show: can("thietbi.xem") },
      { label: "Đơn thuê", href: "/manage/equipment/rentals", show: can("thietbi.xem") && (mode === "rental" || mode === "studio_rental") },
    ]),
    finish("staff", ["/manage/staff", "/manage/check-in"], [
      { label: "Nhân sự", href: "/manage/staff", exact: ["/manage/staff"], show: can("staff.view") },
      { label: "Chấm công", href: "/manage/staff/attendance", show: can("staff.view") },
      { label: "Nghỉ phép", href: "/manage/staff/leave", show: can("staff.view") },
      { label: "Check-in", href: "/manage/check-in", show: can("staff.view") },
    ]),
    finish(
      "finance",
      ["/crm/so-quy", "/manage/finance", "/manage/payroll"],
      [
        { label: "Sổ quỹ", href: "/crm/so-quy", exact: ["/crm/so-quy", "/manage/finance"], show: can("soquy.xem") },
        { label: "Hoá đơn", href: "/manage/finance/invoices", show: can("taichinh.xem") },
        { label: "Công nợ", href: "/manage/finance/debts", show: can("taichinh.xem") },
        {
          label: "Hoa hồng",
          href: "/manage/finance/commissions",
          show: canAny(["finance.view", "thuong.xem", "luong.caidat"]),
        },
        { label: "Bảng lương", href: "/manage/payroll", show: can("luong.xem") },
      ],
    ),
  ];
  return sections.filter((section): section is SectionDef => section !== null);
}

export type SettingsLink = { label: string; href: string; description: string };
export type SettingsGroup = { label: string; links: SettingsLink[] };

/** Settings area navigation; each link is gated like the page it opens. */
export function buildSettingsGroups(actor: Actor): SettingsGroup[] {
  const can = (permission: string) => hasPermission(actor.permissions as never, permission as never);
  const canAny = (permissions: string[]) => hasAnyPermission(actor.permissions as never, permissions as never);
  const manage = can("settings.manage");
  const view = manage || can("settings.view");
  const dev = process.env.NODE_ENV !== "production";
  const groups: SettingsGroup[] = [
    {
      label: "Studio",
      links: [
        ...(can("caidat.sua") ? [{ label: "Thông tin studio", href: "/manage/settings/studio", description: "Tên, địa chỉ, giờ làm việc, logo và thông tin hiển thị." }] : []),
        ...(manage ? [{ label: "Chi nhánh", href: "/manage/settings/branches", description: "Danh sách chi nhánh và thông tin từng nơi." }] : []),
        ...(manage ? [{ label: "Chế độ kinh doanh", href: "/manage/settings/mode", description: "Chọn mô hình hoạt động để rút gọn menu cho phù hợp." }] : []),
      ],
    },
    {
      label: "Tài khoản & quyền",
      links: [
        ...(can("nhansu.quanly") ? [{ label: "Tài khoản nhân sự", href: "/manage/settings/users", description: "Tạo và quản lý tài khoản đăng nhập của nhân sự." }] : []),
        ...(can("vaitro.quanly") ? [{ label: "Vai trò & quyền", href: "/manage/settings/roles", description: "Phân quyền chi tiết cho từng vai trò." }] : []),
        ...(manage ? [{ label: "Phiên đăng nhập", href: "/manage/settings/sessions", description: "Xem và thu hồi các phiên đăng nhập đang hoạt động." }] : []),
      ],
    },
    {
      label: "Thanh toán",
      links: [
        ...(manage || can("finance.manage") || can("integrations.manage") ? [{ label: "SePay", href: "/manage/settings/sepay", description: "Đối soát chuyển khoản tự động qua SePay." }] : []),
        ...(dev && can("finance.view") ? [{ label: "Sandbox thanh toán", href: "/manage/settings/payments/sandbox", description: "Giả lập giao dịch để kiểm thử (chỉ môi trường dev)." }] : []),
      ],
    },
    {
      label: "Kênh liên lạc",
      links: [
        { label: "Facebook & tin nhắn", href: "/manage/settings/facebook", description: "Kết nối Fanpage và hộp thư Inbox." },
        { label: "Thông báo", href: "/manage/settings/notifications", description: "Chọn thông báo bạn muốn nhận." },
      ],
    },
    {
      label: "AI",
      links: [
        ...(manage || can("integrations.manage") || view ? [{ label: "AI Hub", href: "/manage/settings/ai", description: "Cấu hình nhà cung cấp AI và khoá API." }] : []),
        ...(manage || can("integrations.manage") || view ? [{ label: "Trợ lý AI", href: "/manage/settings/ai-assistant", description: "Trợ lý tự động cho tư vấn và nội dung." }] : []),
      ],
    },
    {
      label: "Tích hợp",
      links: [...(can("integrations.manage") ? [{ label: "Tích hợp", href: "/manage/settings/integrations", description: "Google Drive, lịch và các dịch vụ kết nối khác." }] : [])],
    },
    {
      label: "Gói dịch vụ",
      links: [...(view ? [{ label: "Quản lý gói", href: "/manage/settings/billing", description: "Gói đang dùng, gia hạn và lịch sử thanh toán." }] : [])],
    },
  ];
  void canAny;
  return groups.filter((group) => group.links.length > 0);
}
