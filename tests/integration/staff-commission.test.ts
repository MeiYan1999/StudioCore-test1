import { beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { authenticate } from "@/lib/auth/login-service";
import { getActorFromToken } from "@/lib/auth/session-core";
import type { ActorContext } from "@/lib/auth/types";
import type { AppDb } from "@/lib/db/client";
import { commissionRules, commissions } from "@/lib/db/schema";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import {
  accrueCommissionsForOrderSystem,
  generatePayrolls,
  getStaffCommissionSetting,
  listCommissionRules,
  listPayrolls,
  listStaffCommissionSettings,
  saveStaffCommissionSetting,
} from "@/lib/services/commission-payroll-service";
import { createTestDb } from "../helpers/test-db";

let counter = 0;

async function login(db: AppDb, email: string): Promise<ActorContext> {
  counter += 1;
  const result = await authenticate(
    db,
    { mode: "password", identifier: email, secret: "Demo@123" },
    { ip: `203.0.113.${(counter % 200) + 1}`, userAgent: "vitest-staff-commission" },
  );
  if (!result.ok) throw new Error(result.error);
  const actor = await getActorFromToken(db, result.token);
  if (!actor) throw new Error("no actor");
  return actor;
}

const PHOTO = "staff-sc-photo";
const MAKEUP = "staff-sc-makeup";
const ORDER = "order-demo-01";

async function setup() {
  const db = createTestDb();
  const owner = await login(db, "owner@studiocore.demo");
  db.delete(commissions).where(eq(commissions.orderId, ORDER)).run();
  return { db, owner };
}

const rowFor = (db: AppDb, staffId: string) =>
  db
    .select()
    .from(commissions)
    .where(and(eq(commissions.orderId, ORDER), eq(commissions.staffId, staffId)))
    .get();

describe("hoa hồng riêng theo nhân sự", () => {
  it("mức phần trăm riêng thắng mức theo vai trò", async () => {
    const { db, owner } = await setup();
    saveStaffCommissionSetting(db, owner, PHOTO, { mode: "percent", value: 10, effectiveFrom: "2020-01-01" });
    accrueCommissionsForOrderSystem(db, ORDER);
    expect(rowFor(db, PHOTO)).toMatchObject({ ruleType: "percent", ruleValue: 10, amount: 1_350_000 });
    expect(rowFor(db, MAKEUP)).toMatchObject({ ruleType: "fixed", ruleValue: 200_000 });
  });

  it("mức riêng áp dụng cho mọi vai trò mà người đó được tính", async () => {
    const { db, owner } = await setup();
    saveStaffCommissionSetting(db, owner, MAKEUP, { mode: "fixed", value: 500_000, effectiveFrom: "2020-01-01" });
    db.update(await import("@/lib/db/schema").then((m) => m.orders))
      .set({ photographerId: MAKEUP, makeupId: null })
      .where(eq((await import("@/lib/db/schema")).orders.id, ORDER))
      .run();
    accrueCommissionsForOrderSystem(db, ORDER);
    expect(rowFor(db, MAKEUP)).toMatchObject({ role: "photographer", ruleType: "fixed", ruleValue: 500_000, amount: 500_000 });
  });

  it("default quay về mức theo vai trò", async () => {
    const { db, owner } = await setup();
    saveStaffCommissionSetting(db, owner, PHOTO, { mode: "percent", value: 10, effectiveFrom: "2020-01-01" });
    saveStaffCommissionSetting(db, owner, PHOTO, { mode: "default" });
    expect(getStaffCommissionSetting(db, owner, PHOTO).mode).toBe("default");
    accrueCommissionsForOrderSystem(db, ORDER);
    expect(rowFor(db, PHOTO)).toMatchObject({ ruleValue: 5, amount: 675_000 });
  });

  it("none (cố định 0) không tạo dòng hoa hồng", async () => {
    const { db, owner } = await setup();
    saveStaffCommissionSetting(db, owner, PHOTO, { mode: "none", effectiveFrom: "2020-01-01" });
    expect(getStaffCommissionSetting(db, owner, PHOTO)).toMatchObject({ mode: "none", value: 0 });
    accrueCommissionsForOrderSystem(db, ORDER);
    expect(rowFor(db, PHOTO)).toBeUndefined();
    expect(rowFor(db, MAKEUP)).toBeDefined();
  });

  it("mức riêng mới nhất thắng và mức ghi ngày tương lai chưa dùng", async () => {
    const { db, owner } = await setup();
    saveStaffCommissionSetting(db, owner, PHOTO, { mode: "percent", value: 8, effectiveFrom: "2020-01-01" });
    saveStaffCommissionSetting(db, owner, PHOTO, { mode: "percent", value: 12, effectiveFrom: "2021-01-01" });
    saveStaffCommissionSetting(db, owner, PHOTO, { mode: "percent", value: 50, effectiveFrom: "2099-01-01" });
    expect(getStaffCommissionSetting(db, owner, PHOTO)).toMatchObject({ mode: "percent", value: 12 });
    expect(listStaffCommissionSettings(db, owner).get(PHOTO)).toMatchObject({ value: 12 });
    expect(db.select().from(commissionRules).where(eq(commissionRules.staffId, PHOTO)).all()).toHaveLength(3);
    accrueCommissionsForOrderSystem(db, ORDER);
    expect(rowFor(db, PHOTO)).toMatchObject({ ruleValue: 12 });
  });

  it("hoa hồng cũ giữ snapshot sau khi đổi mức", async () => {
    const { db, owner } = await setup();
    saveStaffCommissionSetting(db, owner, PHOTO, { mode: "percent", value: 10, effectiveFrom: "2020-01-01" });
    accrueCommissionsForOrderSystem(db, ORDER);
    saveStaffCommissionSetting(db, owner, PHOTO, { mode: "percent", value: 30, effectiveFrom: "2021-01-01" });
    saveStaffCommissionSetting(db, owner, PHOTO, { mode: "none" });
    accrueCommissionsForOrderSystem(db, ORDER);
    expect(rowFor(db, PHOTO)).toMatchObject({ ruleValue: 10, amount: 1_350_000 });
  });

  it("mức riêng không lẫn vào danh sách mức theo vai trò", async () => {
    const { db, owner } = await setup();
    const before = listCommissionRules(db, owner).length;
    saveStaffCommissionSetting(db, owner, PHOTO, { mode: "percent", value: 10 });
    expect(listCommissionRules(db, owner)).toHaveLength(before);
  });

  it("kiểm tra giá trị, phân quyền và tenant", async () => {
    const { db, owner } = await setup();
    expect(() => saveStaffCommissionSetting(db, owner, PHOTO, { mode: "percent", value: 0 })).toThrow(ValidationError);
    expect(() => saveStaffCommissionSetting(db, owner, PHOTO, { mode: "percent", value: 101 })).toThrow(ValidationError);
    expect(() => saveStaffCommissionSetting(db, owner, PHOTO, { mode: "weird", value: 1 })).toThrow(ValidationError);
    expect(() => saveStaffCommissionSetting(db, owner, "khong-co", { mode: "default" })).toThrow(NotFoundError);
    const photographer = await login(db, "photo@studiocore.demo");
    expect(() => saveStaffCommissionSetting(db, photographer, PHOTO, { mode: "default" })).toThrow(AuthorizationError);
    expect(() => getStaffCommissionSetting(db, photographer, PHOTO)).toThrow(AuthorizationError);
    const other = await login(db, "owner@studiobinhminh.demo");
    expect(() => saveStaffCommissionSetting(db, other, PHOTO, { mode: "percent", value: 5 })).toThrow(NotFoundError);
    expect(() => getStaffCommissionSetting(db, other, PHOTO)).toThrow(NotFoundError);
    expect(listStaffCommissionSettings(db, other).size).toBe(0);
  });

  it("bảng lương kỳ lấy số tiền từ hoa hồng theo mức riêng", async () => {
    const { db, owner } = await setup();
    saveStaffCommissionSetting(db, owner, PHOTO, { mode: "fixed", value: 777_000, effectiveFrom: "2020-01-01" });
    accrueCommissionsForOrderSystem(db, ORDER);
    const row = rowFor(db, PHOTO)!;
    const at = new Date("2026-11-05T00:00:00+07:00");
    db.update(commissions).set({ status: "approved", approvedAt: at, createdAt: at }).where(eq(commissions.id, row.id)).run();
    generatePayrolls(db, owner, "2026-11");
    const payroll = listPayrolls(db, owner, "2026-11").find((entry) => entry.staffId === PHOTO);
    expect(payroll?.commissionAmount).toBe(777_000);
  });

  it("quay về mức chung luôn có hiệu lực ngay, kể cả khi còn mức riêng ghi ngày tương lai", async () => {
    const { db, owner } = await setup();
    saveStaffCommissionSetting(db, owner, PHOTO, { mode: "percent", value: 50, effectiveFrom: "2099-01-01" });
    saveStaffCommissionSetting(db, owner, PHOTO, { mode: "default", effectiveFrom: "2099-06-01" });
    expect(db.select().from(commissionRules).where(and(eq(commissionRules.staffId, PHOTO), eq(commissionRules.active, true))).all()).toHaveLength(0);
    accrueCommissionsForOrderSystem(db, ORDER);
    expect(rowFor(db, PHOTO)).toMatchObject({ ruleValue: 5 });
    db.delete(commissions).where(eq(commissions.orderId, ORDER)).run();
    accrueCommissionsForOrderSystem(db, ORDER, new Date("2100-01-01T00:00:00Z"));
    expect(rowFor(db, PHOTO)).toMatchObject({ ruleValue: 5 });
  });
});
