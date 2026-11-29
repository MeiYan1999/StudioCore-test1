export const ROLES = [
  "platform_admin",
  "owner",
  "manager",
  "receptionist",
  "photographer",
  "makeup",
  "retoucher",
  "accountant",
] as const;

export type Role = (typeof ROLES)[number];

export const TENANT_ROLES = [
  "owner",
  "manager",
  "receptionist",
  "photographer",
  "makeup",
  "retoucher",
  "accountant",
] as const;

export type TenantRole = (typeof TENANT_ROLES)[number];

export const ASSIGNABLE_ROLES = TENANT_ROLES.filter(
  (role): role is Exclude<TenantRole, "owner"> => role !== "owner",
);

export const STUDIO_PERMISSION_GROUPS = [
  { label: "Album & ảnh", items: [
    ["album.xem", "Xem album và ảnh khách chọn"],
    ["album.tao", "Tạo album mới từ Google Drive"],
    ["album.sua", "Sửa thiết lập album, gửi link cho khách"],
    ["album.dongbo", "Đồng bộ lại ảnh, quét khuôn mặt"],
    ["album.xoa", "Xoá album"],
  ] },
  { label: "Lịch chụp", items: [
    ["lichchup.xem", "Xem lịch chụp và lịch làm việc"],
    ["lichchup.sua", "Thêm, sửa, đổi khâu của buổi chụp"],
    ["lichchup.xoa", "Xoá buổi chụp"],
  ] },
  { label: "Khách hàng & hợp đồng", items: [
    ["khachhang.xem", "Xem danh sách khách và lịch sử chụp"],
    ["khachhang.sua", "Thêm, sửa, xoá khách hàng"],
    ["hopdong.xem", "Xem hợp đồng"],
    ["hopdong.sua", "Soạn, sửa, xoá hợp đồng"],
  ] },
  { label: "Cho thuê thiết bị (Rental)", items: [
    ["thietbi.xem", "Xem kho thiết bị và đơn cho thuê"],
    ["thietbi.sua", "Quản lý kho, tạo đơn thuê, giao nhận và hoàn cọc"],
  ] },
  { label: "Tiền bạc", items: [
    ["soquy.xem", "Xem sổ quỹ thu chi"],
    ["soquy.ghi", "Ghi và xoá khoản thu chi"],
    ["taichinh.xem", "Xem trang Tài chính"],
  ] },
  { label: "Lương", items: [
    ["luong.xem", "Xem kỳ lương của cả studio"],
    ["luong.duyet", "Tính lại kỳ, duyệt và chốt kỳ lương"],
    ["luong.caidat", "Sửa bảng mức khoán"],
  ] },
  { label: "Website & khách mới", items: [
    ["website.sua", "Sửa Website Studio và hồ sơ danh bạ"],
    ["thuong.xem", "Xem trang Nhận thưởng"],
  ] },
  { label: "Hệ thống", items: [
    ["nhansu.quanly", "Mời, sửa, tắt tài khoản thành viên"],
    ["vaitro.quanly", "Tạo và sửa vai trò, phân quyền"],
    ["nhatky.xem", "Xem nhật ký hoạt động"],
    ["caidat.sua", "Sửa cài đặt chung của studio"],
  ] },
] as const;

type StudioPermission = (typeof STUDIO_PERMISSION_GROUPS)[number]["items"][number][0];
const STUDIO_PERMISSIONS = STUDIO_PERMISSION_GROUPS.flatMap(({ items }) =>
  items.map(([key]) => key),
);

const LEGACY_PERMISSIONS = [
  "dashboard.view",
  "orders.view",
  "orders.manage",
  "catalog.manage",
  "schedule.view",
  "schedule.manage",
  "customers.view",
  "customers.manage",
  "albums.view",
  "albums.manage",
  "finance.view",
  "finance.manage",
  "staff.view",
  "staff.manage",
  "tasks.view",
  "tasks.manage",
  "reports.view",
  "settings.view",
  "settings.manage",
  "payroll.view",
  "payroll.manage",
  "audit.view",
  "integrations.manage",
  "tenants.manage",
] as const;

export const PERMISSIONS = [...LEGACY_PERMISSIONS, ...STUDIO_PERMISSIONS] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const PERMISSION_LABELS: Record<(typeof LEGACY_PERMISSIONS)[number], string> = {
  "dashboard.view": "Xem dashboard",
  "orders.view": "Xem đơn hàng",
  "orders.manage": "Quản lý đơn hàng",
  "catalog.manage": "Quản lý dịch vụ, sản phẩm, voucher",
  "schedule.view": "Xem lịch chụp",
  "schedule.manage": "Quản lý lịch chụp",
  "customers.view": "Xem khách hàng",
  "customers.manage": "Quản lý khách hàng",
  "albums.view": "Xem album",
  "albums.manage": "Quản lý album",
  "finance.view": "Xem tài chính",
  "finance.manage": "Quản lý tài chính",
  "staff.view": "Xem nhân sự",
  "staff.manage": "Quản lý nhân sự",
  "tasks.view": "Xem công việc",
  "tasks.manage": "Quản lý công việc",
  "reports.view": "Xem báo cáo",
  "settings.view": "Xem cấu hình",
  "settings.manage": "Quản lý cấu hình",
  "payroll.view": "Xem lương",
  "payroll.manage": "Quản lý lương",
  "audit.view": "Xem nhật ký",
  "integrations.manage": "Quản lý tích hợp",
  "tenants.manage": "Quản lý tenant nền tảng",
};

export const PERMISSION_GROUPS: { label: string; permissions: (typeof LEGACY_PERMISSIONS)[number][] }[] = [
  {
    label: "Tổng quan",
    permissions: ["dashboard.view"],
  },
  {
    label: "Kinh doanh",
    permissions: [
      "orders.view",
      "orders.manage",
      "catalog.manage",
      "tasks.view",
      "tasks.manage",
    ],
  },
  {
    label: "Tài chính",
    permissions: ["finance.view", "finance.manage", "reports.view"],
  },
  {
    label: "Hệ thống",
    permissions: [
      "staff.view",
      "staff.manage",
      "settings.view",
      "settings.manage",
      "integrations.manage",
      "tenants.manage",
    ],
  },
];

export const ROLE_LABELS: Record<Role, string> = {
  platform_admin: "Quản trị nền tảng",
  owner: "Chủ studio",
  manager: "Quản lý chi nhánh",
  receptionist: "Lễ tân / Sale",
  photographer: "Photographer",
  makeup: "Makeup artist",
  retoucher: "Retoucher / Editor",
  accountant: "Kế toán",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  platform_admin: "Quản lý vòng đời tenant và gói dịch vụ ở cấp nền tảng.",
  owner: "Toàn quyền trong tenant, chuyển chi nhánh và cấu hình studio.",
  manager: "Quản lý vận hành chi nhánh được giao, không quản lý lương.",
  receptionist: "Tiếp nhận khách, đơn hàng và lịch chụp tại chi nhánh.",
  photographer: "Xem lịch, đơn hàng, khách hàng và album được phân công.",
  makeup: "Xem lịch và thông tin khách phục vụ makeup.",
  retoucher: "Xem đơn hàng, lịch và quản lý album hậu kỳ.",
  accountant: "Quản lý tài chính, hóa đơn, lương và báo cáo.",
};

const OWNER_PERMISSIONS = PERMISSIONS.filter((permission) => permission !== "tenants.manage");

const LEGACY_STUDIO_GRANTS: Partial<Record<Permission, readonly StudioPermission[]>> = {
  "albums.view": ["album.xem"],
  "albums.manage": ["album.tao", "album.sua", "album.dongbo", "album.xoa"],
  "schedule.view": ["lichchup.xem", "thietbi.xem"],
  "schedule.manage": ["lichchup.sua", "lichchup.xoa", "thietbi.sua"],
  "customers.view": ["khachhang.xem"],
  "customers.manage": ["khachhang.sua"],
  "orders.view": ["hopdong.xem"],
  "orders.manage": ["hopdong.sua"],
  "finance.view": ["soquy.xem", "taichinh.xem"],
  "finance.manage": ["soquy.ghi"],
  "payroll.view": ["luong.xem"],
  "payroll.manage": ["luong.duyet", "luong.caidat"],
  "settings.manage": ["website.sua", "nhansu.quanly", "vaitro.quanly", "caidat.sua"],
  "audit.view": ["nhatky.xem"],
};

type StoredPermission = Permission | "studio.rbac.v2";
export const STUDIO_ROLE_VERSION = "studio.rbac.v2" satisfies StoredPermission;
export type { StoredPermission };

export function resolveRolePermissions(permissions: readonly StoredPermission[]): Permission[] {
  const grants = permissions.filter(isPermission);
  if (permissions.includes(STUDIO_ROLE_VERSION)) return grants;
  return [...new Set(grants.flatMap((permission) => [permission, ...(LEGACY_STUDIO_GRANTS[permission] ?? [])]))];
}

export function isViewPermission(permission: Permission): boolean {
  return permission.endsWith(".view") || permission.endsWith(".xem");
}

const ROLE_DEFAULTS: Record<Role, readonly Permission[]> = {
  platform_admin: ["tenants.manage"],
  owner: OWNER_PERMISSIONS,
  manager: [
    "dashboard.view",
    "orders.view",
    "orders.manage",
    "catalog.manage",
    "schedule.view",
    "schedule.manage",
    "customers.view",
    "customers.manage",
    "albums.view",
    "finance.view",
    "staff.view",
    "tasks.view",
    "tasks.manage",
    "reports.view",
    "settings.view",
  ],
  receptionist: [
    "dashboard.view",
    "orders.view",
    "orders.manage",
    "schedule.view",
    "schedule.manage",
    "customers.view",
    "customers.manage",
    "albums.view",
    "tasks.view",
    "tasks.manage",
  ],
  photographer: [
    "dashboard.view",
    "orders.view",
    "schedule.view",
    "customers.view",
    "albums.view",
    "albums.manage",
    "tasks.view",
    "tasks.manage",
  ],
  makeup: [
    "dashboard.view",
    "orders.view",
    "schedule.view",
    "customers.view",
    "albums.view",
    "tasks.view",
    "tasks.manage",
  ],
  retoucher: [
    "dashboard.view",
    "orders.view",
    "schedule.view",
    "albums.view",
    "albums.manage",
    "tasks.view",
    "tasks.manage",
  ],
  accountant: [
    "dashboard.view",
    "orders.view",
    "customers.view",
    "finance.view",
    "finance.manage",
    "staff.view",
    "tasks.view",
    "tasks.manage",
    "reports.view",
    "settings.view",
    "payroll.view",
    "payroll.manage",
    "audit.view",
  ],
};

export const DEFAULT_ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  platform_admin: ROLE_DEFAULTS.platform_admin,
  owner: ROLE_DEFAULTS.owner,
  manager: resolveRolePermissions(ROLE_DEFAULTS.manager),
  receptionist: resolveRolePermissions(ROLE_DEFAULTS.receptionist),
  photographer: resolveRolePermissions(ROLE_DEFAULTS.photographer),
  makeup: resolveRolePermissions(ROLE_DEFAULTS.makeup),
  retoucher: resolveRolePermissions(ROLE_DEFAULTS.retoucher),
  accountant: resolveRolePermissions(ROLE_DEFAULTS.accountant),
};

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

export function isTenantRole(value: string): value is TenantRole {
  return (TENANT_ROLES as readonly string[]).includes(value);
}

export function isPermission(value: string): value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value);
}
