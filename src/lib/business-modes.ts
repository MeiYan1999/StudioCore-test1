import type { NavGroup } from "@/components/layout/app-shell";
import type { Permission } from "@/lib/auth/roles";

export const BUSINESS_MODES = [
  {
    id: "studio",
    label: "Studio ảnh / Photographer",
    description: "Chuyên chụp ảnh, quay phim & giao ảnh cho khách",
    features: [
      "Quản lý album và gửi link chọn ảnh từ StudioCore Drive",
      "Lịch chụp/quay, phân công ê-kíp và đồng bộ lịch",
      "Hợp đồng, tài chính, chấm công và website portfolio",
    ],
    icon: "Camera",
  },
  {
    id: "freelancer",
    label: "Freelancer / Thợ chụp tự do",
    description:
      "Dành cho người làm nghề độc lập, tự phụ trách toàn bộ công việc",
    features: [
      "Quản lý khách hàng, lịch chụp và công việc cá nhân",
      "Tạo hợp đồng, nhận cọc và theo dõi thu chi",
      "Gửi album chọn ảnh và trưng bày portfolio",
    ],
    icon: "UserRound",
  },
  {
    id: "makeup",
    label: "Makeup & Làm tóc (MUA)",
    description:
      "Chuyên makeup cô dâu, tiệc, sự kiện & làm tóc chuyên nghiệp",
    features: [
      "Lịch job đa buổi cho đám hỏi, rước dâu, tiệc tối và ảnh tham khảo",
      "Quản lý dịch vụ, phụ phí và thông tin công việc của khách",
      "Theo dõi thu chi, đội ngũ và website giới thiệu dịch vụ",
    ],
    icon: "Sparkles",
  },
  {
    id: "rental",
    label: "Rental House",
    description: "Chuyên cho thuê máy ảnh, ống kính, đèn & thiết bị",
    features: [
      "Kho thiết bị theo serial/số lượng và checklist phụ kiện",
      "Tạo đơn thuê, theo dõi lịch và quản lý tiền cọc",
      "Giao/nhận thiết bị, biên bản điện tử và nhắc trả đồ",
    ],
    icon: "PackageOpen",
  },
  {
    id: "studio_rental",
    label: "Cả hai (Studio + Rental)",
    description: "Vừa nhận chụp ảnh vừa cho thuê thiết bị / phim trường",
    features: [
      "Đầy đủ tính năng Studio ảnh và Rental House",
      "Dùng chung khách hàng, lịch và sổ quỹ thu chi",
      "Báo cáo tài chính tổng hợp hoạt động kinh doanh",
    ],
    icon: "Layers3",
  },
] as const;

export type BusinessMode = (typeof BUSINESS_MODES)[number]["id"];

export type BusinessModeIconName = (typeof BUSINESS_MODES)[number]["icon"];

export function isBusinessMode(value: unknown): value is BusinessMode {
  return BUSINESS_MODES.some((mode) => mode.id === value);
}

export function normalizeBusinessMode(value: unknown): BusinessMode {
  return isBusinessMode(value) ? value : "studio";
}

export function businessModeSaveRedirectTarget(
  permissions: readonly Permission[],
): string {
  return permissions.includes("dashboard.view")
    ? "/manage/dashboard?modeUpdated=1"
    : "/manage/settings/mode?saved=1";
}

type BusinessModeNavRules = {
  hiddenHrefs: ReadonlySet<string>;
  labelOverrides: Readonly<Record<string, string>>;
  priorityHrefs: readonly string[];
};

export const BUSINESS_MODE_NAV_RULES: Record<
  BusinessMode,
  BusinessModeNavRules
> = {
  studio: {
    hiddenHrefs: new Set(),
    labelOverrides: {},
    priorityHrefs: [],
  },
  freelancer: {
    hiddenHrefs: new Set([
      "/manage/staff",
      "/manage/payroll",
      "/manage/finance/commissions",
      "/manage/settings/rooms",
      "/manage/wardrobe",
      "/manage/equipment",
    ]),
    labelOverrides: {},
    priorityHrefs: [],
  },
  makeup: {
    hiddenHrefs: new Set([
      "/manage/photos",
      "/manage/drive",
      "/manage/photos/filter",
      "/manage/settings/rooms",
      "/manage/equipment",
    ]),
    labelOverrides: { "/manage/calendar": "Lịch Job" },
    priorityHrefs: ["/manage/makeup-jobs"],
  },
  rental: {
    hiddenHrefs: new Set([
      "/manage/photos",
      "/manage/drive",
      "/manage/photos/filter",
      "/manage/settings/rooms",
      "/manage/calendar",
    ]),
    labelOverrides: {},
    priorityHrefs: [
      "/manage/equipment",
      "/manage/equipment/rentals",
      "/manage/wardrobe",
      "/manage/wardrobe/rentals",
    ],
  },
  studio_rental: {
    hiddenHrefs: new Set(),
    labelOverrides: {},
    priorityHrefs: ["/manage/equipment", "/manage/equipment/rentals"],
  },
};

function isProtectedNavItem(groupLabel: string, href: string): boolean {
  return (
    groupLabel === "Hệ thống" ||
    href === "/manage/dashboard" ||
    href === "/manage/settings" ||
    /(?:^|\/)billing(?:\/|$)/.test(href)
  );
}

export function applyBusinessMode(
  groups: NavGroup[],
  mode: string | null | undefined,
): NavGroup[] {
  const rules = BUSINESS_MODE_NAV_RULES[normalizeBusinessMode(mode)];
  const priority = new Map(
    rules.priorityHrefs.map((href, index) => [href, index]),
  );

  return groups
    .map((group) => {
      const items = group.items
        .filter(
          (item) =>
            isProtectedNavItem(group.label, item.href) ||
            !rules.hiddenHrefs.has(item.href),
        )
        .map((item) => ({
          ...item,
          label: rules.labelOverrides[item.href] ?? item.label,
        }))
        .sort(
          (left, right) =>
            (priority.get(left.href) ?? Number.MAX_SAFE_INTEGER) -
            (priority.get(right.href) ?? Number.MAX_SAFE_INTEGER),
        );

      return { ...group, items };
    })
    .filter((group) => group.items.length > 0);
}
