import { describe, expect, it } from "vitest";
import { DEFAULT_ROLE_PERMISSIONS, type Role } from "@/lib/auth/roles";
import { BUSINESS_MODES } from "@/lib/business-modes";
import { buildSections } from "@/lib/ui/sections";

const ACTORS: Role[] = ["owner", "receptionist", "photographer", "accountant"];

/** Permission the target page itself requires (view gate), as read from each page. */
const PAGE_GATES: Record<string, string[]> = {
  "/manage/calendar": ["lichchup.xem"],
  "/manage/settings/rooms": ["lichchup.xem"],
  "/manage/campaigns": ["khachhang.xem"],
  "/manage/campaigns/fanpage": ["khachhang.sua"],
  "/manage/photos": ["album.xem"],
  "/manage/photos/filter": ["album.xem"],
  "/manage/wardrobe": ["lichchup.xem"],
  "/manage/wardrobe/rentals": ["lichchup.xem"],
  "/manage/equipment": ["thietbi.xem"],
  "/manage/equipment/kits": ["thietbi.xem"],
  "/manage/equipment/calendar": ["thietbi.xem"],
  "/manage/equipment/maintenance": ["thietbi.xem"],
  "/manage/equipment/rentals": ["thietbi.xem"],
  "/manage/staff": ["staff.view"],
  "/manage/staff/attendance": ["staff.view"],
  "/manage/staff/leave": ["staff.view"],
  "/crm/so-quy": ["soquy.xem"],
  "/manage/finance/invoices": ["taichinh.xem"],
  "/manage/finance/debts": ["taichinh.xem"],
  "/manage/finance/commissions": ["finance.view", "thuong.xem", "luong.caidat"],
  "/manage/payroll": ["luong.xem"],
};

/** Header links that v1 pages had and that now exist as tabs instead. */
const REPLACED_LINKS = [
  "/manage/staff/attendance",
  "/manage/staff/leave",
  "/manage/finance/invoices",
  "/manage/finance/debts",
  "/manage/finance/commissions",
  "/manage/settings/rooms",
  "/manage/photos/filter",
  "/manage/equipment/rentals",
  "/manage/wardrobe/rentals",
];

describe("buildSections", () => {
  for (const mode of BUSINESS_MODES.map((entry) => entry.id)) {
    for (const role of ACTORS) {
      const permissions = [...(DEFAULT_ROLE_PERMISSIONS[role] ?? [])];
      const allowed = (href: string) => (PAGE_GATES[href] ?? []).some((permission) => (permissions as string[]).includes(permission));

      it(`${mode} / ${role}: every tab target is allowed and every replaced link stays reachable`, () => {
        const sections = buildSections({ permissions }, mode);
        const hrefs = sections.flatMap((section) => section.tabs.map((tab) => tab.href));
        for (const href of hrefs) {
          if (href === "/manage/check-in") continue;
          expect(PAGE_GATES[href], `unknown gate for ${href}`).toBeDefined();
          expect(allowed(href), `${href} shown without access`).toBe(true);
        }
        for (const href of REPLACED_LINKS) {
          const sectionHasSiblings = sections.some((section) => section.prefixes.some((prefix) => href.startsWith(prefix)));
          if (allowed(href) && sectionHasSiblings) expect(hrefs, `${href} missing for ${role}/${mode}`).toContain(href);
        }
      });
    }
  }

  it("does not depend on business mode", () => {
    const permissions = [...DEFAULT_ROLE_PERMISSIONS.owner];
    const base = JSON.stringify(buildSections({ permissions }, "studio"));
    for (const mode of BUSINESS_MODES.map((entry) => entry.id)) {
      expect(JSON.stringify(buildSections({ permissions }, mode))).toBe(base);
    }
  });

  it("puts Hoa hồng in the Nhân sự section, not in Tài chính", () => {
    const permissions = [...DEFAULT_ROLE_PERMISSIONS.owner];
    const sections = buildSections({ permissions }, "studio");
    const staff = sections.find((section) => section.id === "staff");
    const finance = sections.find((section) => section.id === "finance");
    expect(staff?.tabs.map((tab) => tab.label)).toEqual(["Nhân sự", "Chấm công", "Nghỉ phép", "Check-in", "Hoa hồng"]);
    expect(finance?.tabs.map((tab) => tab.href)).not.toContain("/manage/finance/commissions");
    expect(staff?.prefixes).toContain("/manage/finance/commissions");
  });
});
