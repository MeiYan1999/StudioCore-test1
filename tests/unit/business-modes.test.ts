import { describe, expect, it } from "vitest";
import {
  applyBusinessMode,
  businessModeSaveRedirectTarget,
  normalizeBusinessMode,
} from "@/lib/business-modes";
import type { NavGroup } from "@/components/layout/app-shell";

const makeGroups = (): NavGroup[] => [
  {
    label: "Tổng quan",
    items: [
      { href: "/manage/dashboard", label: "Dashboard", icon: "dashboard" },
    ],
  },
  {
    label: "Sản xuất",
    items: [
      { href: "/manage/calendar", label: "Lịch chụp", icon: "calendar" },
      { href: "/manage/settings/rooms", label: "Phòng chụp", icon: "rooms" },
      { href: "/manage/photos", label: "Album ảnh", icon: "photos" },
      { href: "/manage/drive", label: "StudioCore Drive", icon: "drive" },
      { href: "/manage/photos/filter", label: "Lọc ảnh", icon: "filter" },
    ],
  },
  {
    label: "Vận hành",
    items: [
      { href: "/manage/equipment", label: "Thiết bị", icon: "equipment" },
      { href: "/manage/wardrobe", label: "Kho trang phục", icon: "wardrobe" },
      { href: "/manage/wardrobe/rentals", label: "Phiếu thuê trang phục", icon: "rentals" },
      { href: "/manage/staff", label: "Nhân sự", icon: "staff" },
      { href: "/manage/tasks", label: "Công việc", icon: "tasks" },
    ],
  },
  {
    label: "Tài chính",
    items: [
      { href: "/manage/finance", label: "Sổ quỹ", icon: "finance" },
      { href: "/manage/finance/commissions", label: "Hoa hồng", icon: "commissions" },
      { href: "/manage/payroll", label: "Bảng lương", icon: "payroll" },
    ],
  },
  {
    label: "Hệ thống",
    items: [
      { href: "/manage/settings", label: "Cài đặt", icon: "settings" },
      { href: "/manage/settings/billing", label: "Quản lý gói", icon: "billing" },
    ],
  },
];

function hrefs(groups: NavGroup[]): string[] {
  return groups.flatMap((group) => group.items.map((item) => item.href));
}

function hiddenHrefs(mode: string): string[] {
  const visible = new Set(hrefs(applyBusinessMode(makeGroups(), mode)));
  return hrefs(makeGroups()).filter((href) => !visible.has(href));
}

describe("business mode navigation", () => {
  it("keeps all navigation items for studio and studio plus rental", () => {
    const allHrefs = hrefs(makeGroups());
    expect(hrefs(applyBusinessMode(makeGroups(), "studio"))).toEqual(allHrefs);
    expect(hrefs(applyBusinessMode(makeGroups(), "studio_rental"))).toEqual(allHrefs);
    expect(hiddenHrefs("studio")).toEqual([]);
    expect(hiddenHrefs("studio_rental")).toEqual([]);
  });

  it("hides freelancer-only navigation items", () => {
    expect(hiddenHrefs("freelancer")).toEqual([
      "/manage/settings/rooms",
      "/manage/equipment",
      "/manage/wardrobe",
      "/manage/staff",
      "/manage/finance/commissions",
      "/manage/payroll",
    ]);
  });

  it("hides photo and room navigation and renames the makeup calendar", () => {
    const groups = applyBusinessMode(makeGroups(), "makeup");
    expect(hiddenHrefs("makeup")).toEqual([
      "/manage/settings/rooms",
      "/manage/photos",
      "/manage/drive",
      "/manage/photos/filter",
      "/manage/equipment",
    ]);
    expect(
      groups.find((group) => group.label === "Sản xuất")?.items.find(
        (item) => item.href === "/manage/calendar",
      )?.label,
    ).toBe("Lịch Job");
  });

  it("prioritizes rental equipment, wardrobe and rental orders", () => {
    const groups = applyBusinessMode(makeGroups(), "rental");
    expect(hiddenHrefs("rental")).toEqual([
      "/manage/calendar",
      "/manage/settings/rooms",
      "/manage/photos",
      "/manage/drive",
      "/manage/photos/filter",
    ]);
    expect(
      groups.find((group) => group.label === "Vận hành")?.items
        .slice(0, 3)
        .map((item) => item.href),
    ).toEqual([
      "/manage/equipment",
      "/manage/wardrobe",
      "/manage/wardrobe/rentals",
    ]);
    expect(
      groups.find((group) => group.label === "Vận hành")?.items.find(
        (item) => item.href === "/manage/wardrobe/rentals",
      )?.label,
    ).toBe("Phiếu thuê trang phục");
  });

  it("drops empty groups but retains Dashboard, settings, system and billing", () => {
    const groups: NavGroup[] = [
      {
        label: "Sản xuất",
        items: [
          { href: "/manage/photos", label: "Album ảnh", icon: "photos" },
        ],
      },
      {
        label: "Hệ thống",
        items: [
          { href: "/manage/settings/rooms", label: "Phòng chụp", icon: "rooms" },
        ],
      },
      {
        label: "Tổng quan",
        items: [
          { href: "/manage/dashboard", label: "Dashboard", icon: "dashboard" },
          { href: "/manage/settings", label: "Cài đặt", icon: "settings" },
          { href: "/manage/settings/billing", label: "Quản lý gói", icon: "billing" },
        ],
      },
    ];
    const result = applyBusinessMode(groups, "makeup");
    expect(result.map((group) => group.label)).toEqual(["Hệ thống", "Tổng quan"]);
    expect(hrefs(result)).toEqual([
      "/manage/settings/rooms",
      "/manage/dashboard",
      "/manage/settings",
      "/manage/settings/billing",
    ]);
  });

  it("defaults an unknown mode to studio", () => {
    expect(normalizeBusinessMode("unknown")).toBe("studio");
    expect(hrefs(applyBusinessMode(makeGroups(), "unknown"))).toEqual(
      hrefs(makeGroups()),
    );
  });

  it("redirects saved modes based on dashboard access", () => {
    expect(businessModeSaveRedirectTarget(["dashboard.view"])).toBe(
      "/manage/dashboard?modeUpdated=1",
    );
    expect(businessModeSaveRedirectTarget(["settings.manage"])).toBe(
      "/manage/settings/mode?saved=1",
    );
  });
});
