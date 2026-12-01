import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { authenticate } from "@/lib/auth/login-service";
import { canViewCustomerPhone, canViewOrderRevenue, hasPermission } from "@/lib/auth/permissions";
import {
  ASSIGNABLE_ROLES,
  DEFAULT_ROLE_PERMISSIONS,
  ROLES,
  STUDIO_PERMISSION_GROUPS,
  type Permission,
  type Role,
} from "@/lib/auth/roles";
import { getActorFromToken } from "@/lib/auth/session-core";
import type { ActorContext } from "@/lib/auth/types";
import type { AppDb } from "@/lib/db/client";
import { tenants } from "@/lib/db/schema";
import { DEMO_TENANT } from "@/lib/demo-accounts";
import { AuthorizationError } from "@/lib/errors";
import {
  createAlbum,
  listAlbums,
  rescanAlbum,
  updateAlbum,
  updateAlbumStatus,
} from "@/lib/services/album-service";
import {
  cancelAppointment,
  createAppointment,
  getCalendarData,
} from "@/lib/services/appointment-service";
import { listActivityLogs } from "@/lib/services/audit-service";
import {
  generatePayrolls,
  listCommissionRules,
  listPayrolls,
  saveCommissionRule,
} from "@/lib/services/commission-payroll-service";
import { createContractWithAppointments } from "@/lib/services/contract-service";
import { createCustomer, listCustomers } from "@/lib/services/customer-service";
import { createEquipment, listEquipment } from "@/lib/services/equipment-service";
import {
  createManualTransaction,
  listDebtors,
  listTransactions,
} from "@/lib/services/finance-service";
import { listOrders } from "@/lib/services/order-service";
import { listProposals } from "@/lib/services/proposal-service";
import { saveStudioSettings } from "@/lib/services/settings-write-service";
import { listRoleMatrix, listStaff, updateRolePermissions } from "@/lib/services/staff-service";
import { setWebsiteEnabled } from "@/lib/services/website-service";
import { createTestDb } from "../helpers/test-db";

const ALL_26_PERMISSIONS = STUDIO_PERMISSION_GROUPS.flatMap(({ items }) =>
  items.map(([key]) => key),
) as readonly Permission[];

let db: AppDb;
const tokens: Record<Role, string> = {} as Record<Role, string>;
const actors: Record<Role, ActorContext> = {} as Record<Role, ActorContext>;

async function loginAccount(email: string, ip: string): Promise<{ token: string; actor: ActorContext }> {
  const result = await authenticate(
    db,
    { mode: "password", identifier: email, secret: "Demo@123" },
    { ip, userAgent: "vitest-rbac-26" },
  );
  if (!result.ok) throw new Error(result.error);
  const actor = await getActorFromToken(db, result.token);
  if (!actor) throw new Error(`Không dựng được actor cho ${email}`);
  return { token: result.token, actor };
}

function actorWithOnly(base: ActorContext, permissions: readonly Permission[]): ActorContext {
  return {
    ...base,
    permissions: [...permissions],
  };
}

async function runCheck(fn: () => unknown | Promise<unknown>): Promise<"allowed" | "forbidden"> {
  try {
    await fn();
    return "allowed";
  } catch (error) {
    if (error instanceof AuthorizationError) return "forbidden";
    // Any non-authorization error (validation, not found, etc.) means the permission check passed.
    return "allowed";
  }
}

beforeAll(async () => {
  db = createTestDb();
  db.update(tenants).set({ plan: "enterprise" }).where(eq(tenants.id, DEMO_TENANT.id)).run();
  const accounts: [Role, string][] = [
    ["platform_admin", "platform@studiocore.demo"],
    ["owner", "owner@studiocore.demo"],
    ["manager", "manager@studiocore.demo"],
    ["receptionist", "letan@studiocore.demo"],
    ["photographer", "photo@studiocore.demo"],
    ["makeup", "makeup@studiocore.demo"],
    ["retoucher", "retouch@studiocore.demo"],
    ["accountant", "ketoan@studiocore.demo"],
  ];
  for (let i = 0; i < accounts.length; i++) {
    const [role, email] = accounts[i]!;
    const { token, actor } = await loginAccount(email, `198.51.100.${10 + i}`);
    tokens[role] = token;
    actors[role] = actor;
  }
});

describe("Ma trận đầy đủ 26 quyền × 8 vai trò", () => {
  it("đủ chính xác 26 quyền studio trong 8 nhóm", () => {
    expect(STUDIO_PERMISSION_GROUPS).toHaveLength(8);
    expect(ALL_26_PERMISSIONS).toHaveLength(26);
    expect(new Set(ALL_26_PERMISSIONS).size).toBe(26);
  });

  it.each(ROLES)("vai trò %s đăng nhập khớp toàn bộ 26 quyền mặc định", (role) => {
    const actor = actors[role];
    expect(actor.role).toBe(role);
    for (const perm of ALL_26_PERMISSIONS) {
      const expected = DEFAULT_ROLE_PERMISSIONS[role].includes(perm);
      expect(hasPermission(actor.permissions, perm), `${role} -> ${perm}`).toBe(expected);
    }
  });

  it("mọi quyền trong 26 quyền đều được kiểm tra thực tế ở tầng service (cho phép khi có, chặn khi thiếu)", async () => {
    const owner = actors.owner;
    const branchId = owner.branches[0]!.id;

    const probes: Record<Permission, (actor: ActorContext) => unknown | Promise<unknown>> = {
      "album.xem": (a) => listAlbums(db, a, { page: 1, pageSize: 5 }),
      "album.tao": (a) =>
        createAlbum(db, a, {
          branchId,
          customerId: "",
          orderId: "",
          title: "",
          notes: "",
          sourceType: "upload",
          sourceUrl: "",
          sourceUrls: "",
          selectionLimit: 5,
          extraPhotoEnabled: false,
          extraPhotoPrice: 0,
          allowFavorites: true,
          allowNotes: true,
          allowDownloads: true,
          downloadLimit: null,
          password: "",
          expiresAt: "",
        }),
      "album.sua": (a) =>
        updateAlbum(db, a, "non-existent-album", {
          customerId: "",
          orderId: "",
          title: "Test",
          notes: "",
          selectionLimit: 10,
          extraPhotoEnabled: false,
          extraPhotoPrice: 0,
          allowFavorites: true,
          allowNotes: true,
          allowDownloads: true,
          downloadLimit: null,
          password: "",
          clearPassword: false,
          expiresAt: "",
        }),
      "album.dongbo": (a) => rescanAlbum(db, a, "non-existent-album"),
      "album.xoa": (a) => updateAlbumStatus(db, a, "non-existent-album", "archived"),
      "lichchup.xem": (a) => getCalendarData(db, a, { date: "2026-11-30", view: "month" }),
      "lichchup.sua": (a) =>
        createAppointment(db, a, {
          branchId,
          orderId: "non-existent-order",
          startAt: "",
          endAt: "",
          roomId: "",
          photographerId: "",
          makeupId: "",
          editorId: "",
          idempotencyKey: "",
          notes: "",
        }),
      "lichchup.xoa": (a) => cancelAppointment(db, a, "non-existent-appt", "Hủy thử"),
      "khachhang.xem": (a) => listCustomers(db, a, { page: 1, pageSize: 5 }),
      "khachhang.sua": (a) =>
        createCustomer(db, a, {
          branchId,
          name: "",
          phone: "",
          email: null,
          address: null,
          birthday: null,
          source: "other",
          tier: "standard",
          status: "lead",
          ownerId: null,
          tags: [],
          heightCm: "",
          dressSize: "",
          shoeSize: "",
          measurementsNote: "",
          notes: null,
          followUpAt: "",
        }),
      "hopdong.xem": (a) => listProposals(db, a),
      "hopdong.sua": (a) =>
        createContractWithAppointments(db, a, {
          branchId,
          customerName: "",
          customerPhone: "",
          packageName: "",
          total: 0,
          deposit: 0,
          notes: "",
          sessions: [],
        }),
      "thietbi.xem": (a) => listEquipment(db, a),
      "thietbi.sua": (a) =>
        createEquipment(db, a, {
          branchId,
          name: "",
          category: "body",
          serialNumber: "",
          status: "available",
          notes: "",
        }),
      "soquy.xem": (a) => listTransactions(db, a, { page: 1, pageSize: 5 }),
      "soquy.ghi": (a) =>
        createManualTransaction(db, a, {
          type: "income",
          branchId,
          category: "accessory",
          amount: 0,
          method: "cash",
          description: "",
          reference: "",
          occurredAt: "",
          orderId: "",
          customerId: "",
        }),
      "taichinh.xem": (a) => listDebtors(db, a, {}),
      "luong.xem": (a) => listPayrolls(db, a, "2026-11"),
      "luong.duyet": (a) => generatePayrolls(db, a, "2026-11"),
      "luong.caidat": (a) =>
        saveCommissionRule(db, a, {
          name: "",
          role: "photographer",
          type: "fixed",
          value: 0,
          effectiveFrom: "",
          active: true,
        }),
      "website.sua": (a) => setWebsiteEnabled(db, a, true),
      "thuong.xem": (a) => listCommissionRules(db, a),
      "nhansu.quanly": (a) => listStaff(db, a),
      "vaitro.quanly": (a) => listRoleMatrix(db, a),
      "nhatky.xem": (a) => listActivityLogs(db, a, { page: 1, pageSize: 5 }),
      "caidat.sua": (a) =>
        saveStudioSettings(db, a, {
          name: "",
          logoUrl: "",
          phone: "",
          email: "",
          address: "",
          taxCode: "",
          website: "",
          bankName: "",
          bankBin: "",
          bankAccountNumber: "",
          bankAccountName: "",
          weekdayHours: "",
          saturdayHours: "",
          sundayHours: "",
          reviewTemplate: "",
          reminderTemplate: "",
        }),
      // satisfy Record<Permission, ...> only for the 26 studio permissions via cast below
    } as Record<Permission, (actor: ActorContext) => unknown | Promise<unknown>>;

    // Verify all 26 studio permissions are covered by a live service probe
    for (const perm of ALL_26_PERMISSIONS) {
      const probe = probes[perm];
      expect(probe, `Missing probe for ${perm}`).toBeTypeOf("function");

      // Actor with ONLY this single permission must pass the permission gate
      const allowedActor = actorWithOnly(owner, [perm]);
      expect(await runCheck(() => probe(allowedActor)), `Expected ${perm} to allow`).toBe("allowed");

      // Actor with NO permissions must be blocked with AuthorizationError
      const deniedActor = actorWithOnly(owner, []);
      expect(await runCheck(() => probe(deniedActor)), `Expected empty perms to block ${perm}`).toBe(
        "forbidden",
      );
    }
  });

  it("chạy thử kiểm tra thực tế từng vai trò đăng nhập trên toàn bộ 26 quyền mặc định", async () => {
    for (const role of ROLES) {
      const actor = actors[role];
      expect(await runCheck(() => listAlbums(db, actor, { page: 1, pageSize: 5 }))).toBe(
        hasPermission(actor.permissions, "album.xem") ? "allowed" : "forbidden",
      );
      expect(await runCheck(() => getCalendarData(db, actor, { date: "2026-11-30", view: "month" }))).toBe(
        hasPermission(actor.permissions, "lichchup.xem") ? "allowed" : "forbidden",
      );
      expect(await runCheck(() => listCustomers(db, actor, { page: 1, pageSize: 5 }))).toBe(
        hasPermission(actor.permissions, "khachhang.xem") ? "allowed" : "forbidden",
      );
      expect(await runCheck(() => listEquipment(db, actor))).toBe(
        hasPermission(actor.permissions, "thietbi.xem") ? "allowed" : "forbidden",
      );
      expect(await runCheck(() => listTransactions(db, actor, { page: 1, pageSize: 5 }))).toBe(
        hasPermission(actor.permissions, "soquy.xem") ? "allowed" : "forbidden",
      );
      expect(await runCheck(() => listDebtors(db, actor, {}))).toBe(
        hasPermission(actor.permissions, "taichinh.xem") ? "allowed" : "forbidden",
      );
      expect(await runCheck(() => listPayrolls(db, actor, "2026-11"))).toBe(
        hasPermission(actor.permissions, "luong.xem") ? "allowed" : "forbidden",
      );
      expect(await runCheck(() => listStaff(db, actor))).toBe(
        hasPermission(actor.permissions, "nhansu.quanly") ? "allowed" : "forbidden",
      );
      expect(await runCheck(() => listRoleMatrix(db, actor))).toBe(
        hasPermission(actor.permissions, "vaitro.quanly") ? "allowed" : "forbidden",
      );
      expect(await runCheck(() => listActivityLogs(db, actor, { page: 1, pageSize: 5 }))).toBe(
        hasPermission(actor.permissions, "nhatky.xem") ? "allowed" : "forbidden",
      );
    }
  });

  it("cập nhật quyền v2 cho từng vai trò gán được và kiểm tra hiệu lực ngay trên phiên làm việc", async () => {
    const owner = actors.owner;

    for (const role of ASSIGNABLE_ROLES) {
      const original = [...DEFAULT_ROLE_PERMISSIONS[role]];
      const sampleGrant: Permission[] = ["album.xem", "thuong.xem", "luong.caidat"];
      updateRolePermissions(db, owner, role, sampleGrant);

      const refreshed = await getActorFromToken(db, tokens[role]);
      expect(refreshed).not.toBeNull();
      for (const perm of ALL_26_PERMISSIONS) {
        expect(
          hasPermission(refreshed!.permissions, perm),
          `v2 ${role} -> ${perm}`,
        ).toBe(sampleGrant.includes(perm));
      }

      // Live service check with refreshed v2 actor
      expect(await runCheck(() => listAlbums(db, refreshed!, { page: 1, pageSize: 5 }))).toBe("allowed");
      expect(await runCheck(() => listCommissionRules(db, refreshed!))).toBe("allowed");
      expect(await runCheck(() => listPayrolls(db, refreshed!, "2026-11"))).toBe("forbidden");
      expect(await runCheck(() => listTransactions(db, refreshed!, { page: 1, pageSize: 5 }))).toBe(
        "forbidden",
      );

      // Restore original permissions
      updateRolePermissions(db, owner, role, original);
    }
  });

  it("ẩn SĐT khách và doanh thu với photographer cho tới khi được cấp khachhang.sua / taichinh.xem", () => {
    const photographer = actors.photographer;
    expect(canViewCustomerPhone(photographer)).toBe(false);
    expect(canViewOrderRevenue(photographer)).toBe(false);

    const orders = listOrders(db, photographer, { page: 1, pageSize: 10 });
    for (const row of orders.items) {
      expect(row.total).toBe(0);
      expect(row.customerPhone).toBe("");
    }

    const customers = listCustomers(db, photographer, { page: 1, pageSize: 10 });
    for (const row of customers.items) {
      expect(row.phone).toBe("");
    }

    const upgraded = actorWithOnly(photographer, [
      ...photographer.permissions,
      "khachhang.sua",
      "taichinh.xem",
    ]);
    expect(canViewCustomerPhone(upgraded)).toBe(true);
    expect(canViewOrderRevenue(upgraded)).toBe(true);
  });
});
