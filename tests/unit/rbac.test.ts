import { describe, expect, it } from "vitest";
import { passwordChangeReturnTo } from "@/lib/auth/password-change-navigation";
import {
  DEFAULT_ROLE_PERMISSIONS,
  isViewPermission,
  resolveRolePermissions,
  STUDIO_PERMISSION_GROUPS,
  STUDIO_ROLE_VERSION,
} from "@/lib/auth/roles";
import {
  assertBranchAccess,
  canCreateScheduledContract,
  canViewCustomerPhone,
  canViewOrderRevenue,
  getBranchScope,
  hasPermission,
} from "@/lib/auth/permissions";
import type { ActorContext } from "@/lib/auth/types";

function actor(overrides: Partial<ActorContext> = {}): ActorContext {
  return {
    sessionId: "session-1",
    staffId: "staff-1",
    tenantId: "tenant-1",
    tenantName: "Studio Test",
    tenantSlug: "studio-test",
    tenantPlan: "pro",
    staffName: "Người test",
    staffCode: "TEST-1",
    staffEmail: "test@example.demo",
    role: "owner",
    permissions: [...DEFAULT_ROLE_PERMISSIONS.owner],
    branches: [
      { id: "branch-1", name: "Chi nhánh 1" },
      { id: "branch-2", name: "Chi nhánh 2" },
    ],
    activeBranchId: null,
    readOnly: false,
    canChangePassword: false,
    ...overrides,
  };
}

it("chỉ cho hiện biểu mẫu hợp đồng có lịch chụp khi được cấp cả hai quyền", () => {
  expect(canCreateScheduledContract(actor({ permissions: ["hopdong.sua"] }))).toBe(false);
  expect(canCreateScheduledContract(actor({ permissions: ["lichchup.sua"] }))).toBe(false);
  expect(canCreateScheduledContract(actor({ permissions: ["hopdong.sua", "lichchup.sua"] }))).toBe(true);
});

describe("đường dẫn quay lại từ trang đổi mật khẩu", () => {
  const receptionist = actor({ role: "receptionist", permissions: ["khachhang.xem"] });

  it("giữ đường dẫn nội bộ khi mở từ menu tài khoản", () => {
    expect(passwordChangeReturnTo(receptionist, "/manage/customers/123?tab=notes")).toBe("/manage/customers/123?tab=notes");
  });

  it("chọn trang được phép khi mở trực tiếp hoặc đường dẫn quay lại không hợp lệ", () => {
    expect(passwordChangeReturnTo(receptionist)).toBe("/manage/customers");
    expect(passwordChangeReturnTo(receptionist, "//other.example")).toBe("/manage/customers");
    expect(passwordChangeReturnTo(receptionist, "/manage/../login")).toBe("/manage/customers");
    expect(passwordChangeReturnTo(actor({ permissions: [] }))).toBe("/");
  });
});

describe("RBAC", () => {
  it("có 26 quyền riêng biệt trong 8 nhóm", () => {
    expect(STUDIO_PERMISSION_GROUPS).toHaveLength(8);
    expect(new Set(STUDIO_PERMISSION_GROUPS.flatMap(({ items }) => items.map(([key]) => key))).size).toBe(26);
    expect(DEFAULT_ROLE_PERMISSIONS.owner).toEqual(expect.arrayContaining(
      STUDIO_PERMISSION_GROUPS.flatMap(({ items }) => items.map(([key]) => key)),
    ));
  });

  it("quyền cũ được giữ nguyên cho tới khi vai trò được lưu rõ ràng", () => {
    expect(resolveRolePermissions(["albums.manage"])).toContain("album.xoa");
    expect(resolveRolePermissions(["albums.manage", "album.sua", STUDIO_ROLE_VERSION])).toEqual(
      ["albums.manage", "album.sua"],
    );
    expect(resolveRolePermissions([STUDIO_ROLE_VERSION])).toEqual([]);
    expect(isViewPermission("soquy.xem")).toBe(true);
    expect(isViewPermission("soquy.ghi")).toBe(false);
  });

  it("owner có quyền quản trị nhưng không có quyền tenant nền tảng", () => {
    expect(hasPermission(DEFAULT_ROLE_PERMISSIONS.owner, "settings.manage")).toBe(true);
    expect(hasPermission(DEFAULT_ROLE_PERMISSIONS.owner, "customers.manage")).toBe(true);
    expect(hasPermission(DEFAULT_ROLE_PERMISSIONS.owner, "tenants.manage")).toBe(false);
  });

  it("platform admin chỉ có quyền tenant nền tảng", () => {
    expect(DEFAULT_ROLE_PERMISSIONS.platform_admin).toEqual(["tenants.manage"]);
    expect(hasPermission(DEFAULT_ROLE_PERMISSIONS.platform_admin, "dashboard.view")).toBe(false);
  });

  it("kế toán có quyền tài chính nhưng không quản lý người dùng", () => {
    expect(hasPermission(DEFAULT_ROLE_PERMISSIONS.accountant, "finance.manage")).toBe(true);
    expect(hasPermission(DEFAULT_ROLE_PERMISSIONS.accountant, "payroll.manage")).toBe(true);
    expect(hasPermission(DEFAULT_ROLE_PERMISSIONS.accountant, "settings.manage")).toBe(false);
  });

  it("lễ tân không có quyền tài chính", () => {
    expect(hasPermission(DEFAULT_ROLE_PERMISSIONS.receptionist, "finance.view")).toBe(false);
    expect(hasPermission(DEFAULT_ROLE_PERMISSIONS.receptionist, "customers.manage")).toBe(true);
  });

  it("ẩn SĐT và doanh thu đối với photographer nếu chưa được cấp quyền phù hợp", () => {
    const photographer = actor({ role: "photographer", permissions: ["khachhang.xem", "orders.view"] });
    expect(canViewCustomerPhone(photographer)).toBe(false);
    expect(canViewOrderRevenue(photographer)).toBe(false);
    expect(canViewCustomerPhone({ ...photographer, permissions: ["khachhang.sua"] })).toBe(true);
    expect(canViewOrderRevenue({ ...photographer, permissions: ["taichinh.xem"] })).toBe(true);
  });
});

describe("phạm vi chi nhánh", () => {
  it("owner không chọn chi nhánh nghĩa là toàn bộ", () => {
    expect(getBranchScope(actor())).toEqual({ mode: "all" });
  });

  it("owner chọn một chi nhánh thì scope theo chi nhánh", () => {
    expect(getBranchScope(actor({ activeBranchId: "branch-1" }))).toEqual({
      mode: "branch",
      branchId: "branch-1",
    });
  });

  it("manager chỉ có một chi nhánh được giao", () => {
    const manager = actor({
      role: "manager",
      permissions: [...DEFAULT_ROLE_PERMISSIONS.manager],
      branches: [{ id: "branch-1", name: "Chi nhánh 1" }],
      activeBranchId: null,
    });

    expect(getBranchScope(manager)).toEqual({
      mode: "branch",
      branchId: "branch-1",
    });
    expect(() => assertBranchAccess(manager, "branch-2")).toThrow();
  });

  it("không có chi nhánh thì scope none", () => {
    const noBranch = actor({
      role: "manager",
      permissions: [...DEFAULT_ROLE_PERMISSIONS.manager],
      branches: [],
      activeBranchId: null,
    });
    expect(getBranchScope(noBranch)).toEqual({ mode: "none" });
  });
});
