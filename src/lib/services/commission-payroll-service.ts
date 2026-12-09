import crypto from "node:crypto";
import { and, count, desc, eq, gte, isNull, lte, ne, or, sql } from "drizzle-orm";
import type { AppDb } from "../db/client";
import {
  activityLogs,
  attendance,
  branches,
  commissionRules,
  commissions,
  orders,
  payrolls,
  staff,
  staffBranches,
  transactions,
} from "../db/schema";
import type { ActorContext } from "../auth/types";
import { assertAnyPermission, assertBranchAccess, assertPermission, getBranchScope } from "../auth/permissions";
import { NotFoundError, ValidationError } from "../errors";
import { writeAudit } from "../audit";
import { parseVietnamDateTimeLocal } from "../utils";
import { getVietnamMonthRange } from "../scheduling/time";

export type CommissionRuleView = {
  id: string;
  name: string;
  role: string;
  type: string;
  value: number;
  effectiveFrom: Date;
  active: boolean;
};

export type CommissionView = {
  id: string;
  orderId: string;
  orderCode: string;
  staffId: string;
  staffName: string;
  role: string;
  ruleType: string;
  ruleValue: number;
  baseAmount: number;
  amount: number;
  status: string;
  approvedAt: Date | null;
  paidAt: Date | null;
  payrollId: string | null;
  createdAt: Date;
};

export function listCommissionRules(
  db: AppDb,
  actor: ActorContext,
): CommissionRuleView[] {
  assertAnyPermission(actor, ["finance.view", "thuong.xem", "luong.caidat"]);
  return db
    .select({
      id: commissionRules.id,
      name: commissionRules.name,
      role: commissionRules.role,
      type: commissionRules.type,
      value: commissionRules.value,
      effectiveFrom: commissionRules.effectiveFrom,
      active: commissionRules.active,
    })
    .from(commissionRules)
    .where(and(eq(commissionRules.tenantId, actor.tenantId), isNull(commissionRules.staffId)))
    .orderBy(desc(commissionRules.effectiveFrom))
    .all();
}

export function saveCommissionRule(
  db: AppDb,
  actor: ActorContext,
  input: {
    id?: string;
    name: string;
    role: string;
    type: "fixed" | "percent";
    value: number;
    effectiveFrom: string;
    active: boolean;
  },
): string {
  assertAnyPermission(actor, ["finance.manage", "luong.caidat"]);
  if (!input.name.trim()) throw new ValidationError("Tên rule là bắt buộc.");
  if (!["photographer", "makeup", "retoucher", "sale"].includes(input.role)) {
    throw new ValidationError("Vai trò commission không hợp lệ.");
  }
  if (!["fixed", "percent"].includes(input.type)) {
    throw new ValidationError("Loại commission không hợp lệ.");
  }
  if (!Number.isInteger(input.value) || input.value <= 0) {
    throw new ValidationError("Giá trị commission phải là số nguyên dương.");
  }
  if (input.type === "percent" && input.value > 100) {
    throw new ValidationError("Phần trăm commission không được vượt 100.");
  }
  const effectiveFrom = parseVietnamDateTimeLocal(input.effectiveFrom);
  if (!effectiveFrom) throw new ValidationError("Ngày hiệu lực không hợp lệ.");

  if (input.id) {
    const existing = db
      .select()
      .from(commissionRules)
      .where(
        and(
          eq(commissionRules.id, input.id),
          eq(commissionRules.tenantId, actor.tenantId),
        ),
      )
      .get();
    if (!existing) throw new NotFoundError("Không tìm thấy rule.");
    db.update(commissionRules)
      .set({
        name: input.name.trim(),
        role: input.role,
        type: input.type,
        value: input.value,
        effectiveFrom,
        active: input.active,
        updatedAt: new Date(),
      })
      .where(eq(commissionRules.id, input.id))
      .run();
    writeAudit(db, {
      tenantId: actor.tenantId,
      actorId: actor.staffId,
      action: "finance.commission_rule.update",
      entity: "commission_rule",
      entityId: input.id,
    });
    return input.id;
  }
  const id = crypto.randomUUID();
  db.insert(commissionRules)
    .values({
      id,
      tenantId: actor.tenantId,
      name: input.name.trim(),
      role: input.role,
      type: input.type,
      value: input.value,
      effectiveFrom,
      active: input.active,
      createdBy: actor.staffId,
    })
    .run();
  writeAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.staffId,
    action: "finance.commission_rule.create",
    entity: "commission_rule",
    entityId: id,
  });
  return id;
}

function latestRuleForRole(
  db: AppDb,
  tenantId: string,
  role: string,
  at: Date,
) {
  return db
    .select()
    .from(commissionRules)
    .where(
      and(
        eq(commissionRules.tenantId, tenantId),
        eq(commissionRules.role, role),
        isNull(commissionRules.staffId),
        eq(commissionRules.active, true),
        lte(commissionRules.effectiveFrom, at),
      ),
    )
    .orderBy(desc(commissionRules.effectiveFrom))
    .get();
}

function latestPersonalRule(db: AppDb, tenantId: string, staffId: string, at: Date) {
  return db
    .select()
    .from(commissionRules)
    .where(
      and(
        eq(commissionRules.tenantId, tenantId),
        eq(commissionRules.staffId, staffId),
        eq(commissionRules.active, true),
        lte(commissionRules.effectiveFrom, at),
      ),
    )
    .orderBy(desc(commissionRules.effectiveFrom), desc(commissionRules.createdAt))
    .get();
}

export type StaffCommissionSetting = {
  mode: "default" | "percent" | "fixed" | "none";
  value: number;
  effectiveFrom: Date | null;
};

function settingFromRule(rule: { type: string; value: number; effectiveFrom: Date } | undefined): StaffCommissionSetting {
  if (!rule) return { mode: "default", value: 0, effectiveFrom: null };
  if (rule.value === 0) return { mode: "none", value: 0, effectiveFrom: rule.effectiveFrom };
  return { mode: rule.type === "percent" ? "percent" : "fixed", value: rule.value, effectiveFrom: rule.effectiveFrom };
}

export function getStaffCommissionSetting(
  db: AppDb,
  actor: ActorContext,
  staffId: string,
  at: Date = new Date(),
): StaffCommissionSetting {
  assertAnyPermission(actor, ["finance.view", "thuong.xem", "luong.caidat"]);
  const member = db
    .select({ id: staff.id })
    .from(staff)
    .where(and(eq(staff.id, staffId), eq(staff.tenantId, actor.tenantId)))
    .get();
  if (!member) throw new NotFoundError("Không tìm thấy nhân sự.");
  return settingFromRule(latestPersonalRule(db, actor.tenantId, staffId, at));
}

/** Currently effective personal commission setting for every staff member that has one. */
export function listStaffCommissionSettings(
  db: AppDb,
  actor: ActorContext,
  at: Date = new Date(),
): Map<string, StaffCommissionSetting> {
  assertAnyPermission(actor, ["finance.view", "thuong.xem", "luong.caidat"]);
  const rows = db
    .select()
    .from(commissionRules)
    .where(
      and(
        eq(commissionRules.tenantId, actor.tenantId),
        eq(commissionRules.active, true),
        lte(commissionRules.effectiveFrom, at),
      ),
    )
    .orderBy(desc(commissionRules.effectiveFrom), desc(commissionRules.createdAt))
    .all();
  const result = new Map<string, StaffCommissionSetting>();
  for (const row of rows) {
    if (!row.staffId || result.has(row.staffId)) continue;
    result.set(row.staffId, settingFromRule(row));
  }
  return result;
}

export function saveStaffCommissionSetting(
  db: AppDb,
  actor: ActorContext,
  staffId: string,
  input: { mode: string; value?: number; effectiveFrom?: string },
): void {
  assertAnyPermission(actor, ["finance.manage", "luong.caidat"]);
  if (!["default", "percent", "fixed", "none"].includes(input.mode)) {
    throw new ValidationError("Kiểu hoa hồng không hợp lệ.");
  }
  const member = db
    .select()
    .from(staff)
    .where(and(eq(staff.id, staffId), eq(staff.tenantId, actor.tenantId), isNull(staff.archivedAt)))
    .get();
  if (!member) throw new NotFoundError("Không tìm thấy nhân sự.");
  let effectiveFrom = new Date();
  if (input.mode !== "default" && input.effectiveFrom && input.effectiveFrom.trim()) {
    const raw = input.effectiveFrom.trim();
    const parsed = parseVietnamDateTimeLocal(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00` : raw);
    if (!parsed) throw new ValidationError("Ngày hiệu lực không hợp lệ.");
    effectiveFrom = parsed;
  }
  if (input.mode === "default") {
    db.update(commissionRules)
      .set({ active: false, updatedAt: new Date() })
      .where(
        and(
          eq(commissionRules.tenantId, actor.tenantId),
          eq(commissionRules.staffId, staffId),
          eq(commissionRules.active, true),
        ),
      )
      .run();
  } else {
    const value = input.mode === "none" ? 0 : Number(input.value);
    if (input.mode !== "none") {
      if (!Number.isInteger(value) || value <= 0) throw new ValidationError("Giá trị hoa hồng phải là số nguyên dương.");
      if (input.mode === "percent" && value > 100) throw new ValidationError("Phần trăm hoa hồng không được vượt 100.");
    }
    db.insert(commissionRules)
      .values({
        id: crypto.randomUUID(),
        tenantId: actor.tenantId,
        name: `Mức riêng — ${member.name}`,
        role: "personal",
        staffId,
        type: input.mode === "percent" ? "percent" : "fixed",
        value,
        effectiveFrom,
        active: true,
        createdBy: actor.staffId,
      })
      .run();
  }
  writeAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.staffId,
    action: "finance.commission_rule.staff_set",
    entity: "staff",
    entityId: staffId,
    metadata: { mode: input.mode, value: input.value ?? 0 },
  });
}

export function accrueCommissionsForOrderSystem(
  db: AppDb,
  orderId: string,
  at: Date = new Date(),
): number {
  const order = db
    .select()
    .from(orders)
    .where(eq(orders.id, orderId))
    .get();
  if (!order) return 0;
  const assignments = [
    { staffId: order.photographerId, role: "photographer" },
    { staffId: order.makeupId, role: "makeup" },
    { staffId: order.editorId, role: "retoucher" },
  ].filter(
    (item): item is { staffId: string; role: string } => Boolean(item.staffId),
  );
  let created = 0;
  for (const assignment of assignments) {
    const existing = db
      .select({ id: commissions.id })
      .from(commissions)
      .where(
        and(
          eq(commissions.tenantId, order.tenantId),
          eq(commissions.orderId, order.id),
          eq(commissions.staffId, assignment.staffId),
          eq(commissions.role, assignment.role),
        ),
      )
      .get();
    if (existing) continue;
    const rule =
      latestPersonalRule(db, order.tenantId, assignment.staffId, at) ??
      latestRuleForRole(db, order.tenantId, assignment.role, at);
    if (!rule || rule.value === 0) continue;
    const amount =
      rule.type === "fixed"
        ? rule.value
        : Math.round((order.total * rule.value) / 100);
    db.insert(commissions)
      .values({
        id: crypto.randomUUID(),
        tenantId: order.tenantId,
        orderId: order.id,
        staffId: assignment.staffId,
        ruleId: rule.id,
        role: assignment.role,
        ruleType: rule.type,
        ruleValue: rule.value,
        baseAmount: order.total,
        amount,
        status: "pending",
        note: `Tính tự động từ rule "${rule.name}".`,
      })
      .run();
    created += 1;
  }
  return created;
}

export function accrueCommissionsForOrder(
  db: AppDb,
  actor: ActorContext,
  orderId: string,
): number {
  assertAnyPermission(actor, ["finance.manage", "luong.duyet"]);
  const order = db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.tenantId, actor.tenantId)))
    .get();
  if (!order) throw new NotFoundError("Không tìm thấy đơn hàng.");
  assertBranchAccess(actor, order.branchId);
  if (order.status !== "completed") {
    throw new ValidationError("Chỉ tính hoa hồng cho đơn đã hoàn tất.");
  }
  const created = accrueCommissionsForOrderSystem(db, orderId, new Date());
  if (created > 0) {
    writeAudit(db, {
      tenantId: actor.tenantId,
      actorId: actor.staffId,
      action: "finance.commission.accrue",
      entity: "order",
      entityId: orderId,
      metadata: { created },
    });
  }
  return created;
}

export function listCommissions(
  db: AppDb,
  actor: ActorContext,
  filters: { status?: string; staffId?: string; period?: string } = {},
): CommissionView[] {
  assertAnyPermission(actor, ["finance.view", "thuong.xem"]);
  const scope = getBranchScope(actor);
  if (scope.mode === "none") return [];
  const conditions = [eq(commissions.tenantId, actor.tenantId)];
  if (scope.mode === "branch") conditions.push(eq(orders.branchId, scope.branchId));
  if (filters.status) conditions.push(eq(commissions.status, filters.status));
  if (filters.staffId) conditions.push(eq(commissions.staffId, filters.staffId));
  if (filters.period && /^\d{4}-\d{2}$/.test(filters.period)) {
    const range = getVietnamMonthRange(filters.period);
    conditions.push(
      gte(commissions.createdAt, range.start),
      lte(commissions.createdAt, range.end),
    );
  }
  return db
    .select({
      id: commissions.id,
      orderId: commissions.orderId,
      orderCode: orders.code,
      staffId: commissions.staffId,
      staffName: staff.name,
      role: commissions.role,
      ruleType: commissions.ruleType,
      ruleValue: commissions.ruleValue,
      baseAmount: commissions.baseAmount,
      amount: commissions.amount,
      status: commissions.status,
      approvedAt: commissions.approvedAt,
      paidAt: commissions.paidAt,
      payrollId: commissions.payrollId,
      createdAt: commissions.createdAt,
    })
    .from(commissions)
    .innerJoin(orders, eq(commissions.orderId, orders.id))
    .innerJoin(staff, eq(commissions.staffId, staff.id))
    .where(and(...conditions))
    .orderBy(desc(commissions.createdAt))
    .limit(200)
    .all();
}

export function approveCommission(
  db: AppDb,
  actor: ActorContext,
  commissionId: string,
): void {
  assertAnyPermission(actor, ["finance.manage", "luong.duyet"]);
  const found = db
    .select({ commission: commissions, order: orders })
    .from(commissions)
    .innerJoin(orders, eq(commissions.orderId, orders.id))
    .where(
      and(
        eq(commissions.id, commissionId),
        eq(commissions.tenantId, actor.tenantId),
      ),
    )
    .get();
  if (!found) throw new NotFoundError("Không tìm thấy hoa hồng.");
  const scope = getBranchScope(actor);
  if (scope.mode === "none") throw new NotFoundError("Không tìm thấy hoa hồng.");
  if (scope.mode === "branch") assertBranchAccess(actor, found.order.branchId);
  const row = found.commission;
  if (row.status !== "pending") {
    throw new ValidationError("Chỉ duyệt hoa hồng đang chờ.");
  }
  db.update(commissions)
    .set({
      status: "approved",
      approvedBy: actor.staffId,
      approvedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(commissions.id, commissionId))
    .run();
  writeAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.staffId,
    action: "finance.commission.approve",
    entity: "commission",
    entityId: commissionId,
    metadata: { amount: row.amount },
  });
}

export function markCommissionPaid(
  db: AppDb,
  actor: ActorContext,
  commissionId: string,
): void {
  assertAnyPermission(actor, ["finance.manage", "luong.duyet"]);
  const row = db
    .select({ commission: commissions, order: orders })
    .from(commissions)
    .innerJoin(orders, eq(commissions.orderId, orders.id))
    .where(
      and(
        eq(commissions.id, commissionId),
        eq(commissions.tenantId, actor.tenantId),
      ),
    )
    .get();
  if (!row) throw new NotFoundError("Không tìm thấy hoa hồng.");
  const scope = getBranchScope(actor);
  if (scope.mode === "none") throw new NotFoundError("Không tìm thấy hoa hồng.");
  if (scope.mode === "branch") assertBranchAccess(actor, row.order.branchId);
  if (row.commission.status !== "approved") {
    throw new ValidationError("Chỉ chi trả hoa hồng đã duyệt.");
  }
  const now = new Date();
  db.transaction((tx) => {
    tx.update(commissions)
      .set({ status: "paid", paidAt: now, updatedAt: now })
      .where(eq(commissions.id, commissionId))
      .run();
    if (!row.commission.payrollId) {
      tx.insert(transactions)
        .values({
          id: crypto.randomUUID(),
          tenantId: actor.tenantId,
          branchId: row.order.branchId,
          type: "expense",
          category: "commission",
          amount: row.commission.amount,
          staffId: row.commission.staffId,
          method: "bank_transfer",
          description: `Chi hoa hồng ${row.commission.role} đơn ${row.order.code}`,
          idempotencyKey: `commission:${commissionId}`,
          occurredAt: now,
          createdBy: actor.staffId,
        })
        .run();
    }
  });
  writeAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.staffId,
    action: "finance.commission.pay",
    entity: "commission",
    entityId: commissionId,
    metadata: { amount: row.commission.amount },
  });
}

export type PayrollView = {
  id: string;
  period: string;
  staffId: string;
  staffName: string;
  staffCode: string;
  role: string;
  baseSalary: number;
  workDays: number;
  commissionAmount: number;
  bonus: number;
  deduction: number;
  net: number;
  status: string;
  approvedAt: Date | null;
  paidAt: Date | null;
  lockedAt: Date | null;
};

export function listPayrolls(
  db: AppDb,
  actor: ActorContext,
  period: string,
): PayrollView[] {
  assertPermission(actor, "luong.xem");
  return db
    .select({
      id: payrolls.id,
      period: payrolls.period,
      staffId: payrolls.staffId,
      staffName: staff.name,
      staffCode: staff.code,
      role: staff.role,
      baseSalary: payrolls.baseSalary,
      workDays: payrolls.workDays,
      commissionAmount: payrolls.commissionAmount,
      bonus: payrolls.bonus,
      deduction: payrolls.deduction,
      net: payrolls.net,
      status: payrolls.status,
      approvedAt: payrolls.approvedAt,
      paidAt: payrolls.paidAt,
      lockedAt: payrolls.lockedAt,
    })
    .from(payrolls)
    .innerJoin(staff, eq(payrolls.staffId, staff.id))
    .where(
      and(eq(payrolls.tenantId, actor.tenantId), eq(payrolls.period, period)),
    )
    .orderBy(staff.name)
    .all();
}

function payrollPeriodRange(period: string): { start: Date; end: Date } {
  if (!/^\d{4}-\d{2}$/.test(period)) {
    throw new ValidationError("Kỳ lương phải có dạng YYYY-MM.");
  }
  const month = Number(period.slice(5, 7));
  if (month < 1 || month > 12) {
    throw new ValidationError("Kỳ lương không hợp lệ.");
  }
  return getVietnamMonthRange(period);
}

export function generatePayrolls(
  db: AppDb,
  actor: ActorContext,
  period: string,
): { created: number; skipped: number } {
  assertPermission(actor, "luong.duyet");
  const range = payrollPeriodRange(period);
  return db.transaction((tx) => {
    const locked = tx
      .select({ value: count() })
      .from(payrolls)
      .where(
        and(
          eq(payrolls.tenantId, actor.tenantId),
          eq(payrolls.period, period),
          or(eq(payrolls.status, "approved"), eq(payrolls.status, "paid")) ?? sql`1=0`,
        ),
      )
      .get()?.value ?? 0;
    if (locked > 0) {
      throw new ValidationError("Kỳ lương đã duyệt/khóa, không thể tạo lại.");
    }
    const staffRows = tx
      .select()
      .from(staff)
      .where(
        and(
          eq(staff.tenantId, actor.tenantId),
          eq(staff.active, true),
          isNull(staff.archivedAt),
          ne(staff.role, "platform_admin"),
        ),
      )
      .all();
    const existing = new Map(
      tx
        .select()
        .from(payrolls)
        .where(
          and(eq(payrolls.tenantId, actor.tenantId), eq(payrolls.period, period)),
        )
        .all()
        .map((row) => [row.staffId, row] as const),
    );
    let created = 0;
    let skipped = 0;
    for (const staffRow of staffRows) {
      const previous = existing.get(staffRow.id);
      if (previous && previous.status !== "draft") {
        skipped += 1;
        continue;
      }
      const attendanceRows = tx
        .select()
        .from(attendance)
        .where(
          and(
            eq(attendance.tenantId, actor.tenantId),
            eq(attendance.staffId, staffRow.id),
            gte(attendance.checkInAt, range.start),
            lte(attendance.checkInAt, range.end),
          ),
        )
        .all();
      const workDays = new Set(
        attendanceRows.map((row) =>
          new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Ho_Chi_Minh",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }).format(row.checkInAt),
        ),
      ).size;
      const commissionRows = tx
        .select()
        .from(commissions)
        .where(
          and(
            eq(commissions.tenantId, actor.tenantId),
            eq(commissions.staffId, staffRow.id),
            eq(commissions.status, "approved"),
            or(isNull(commissions.payrollId), previous ? eq(commissions.payrollId, previous.id) : undefined),
            gte(commissions.createdAt, range.start),
            lte(commissions.createdAt, range.end),
          ),
        )
        .all();
      const commissionAmount = commissionRows.reduce(
        (sum, row) => sum + row.amount,
        0,
      );
      const payrollId = previous?.id ?? crypto.randomUUID();
      if (previous) {
        const baseSalary = previous.baseSalary;
        tx.update(payrolls).set({ workDays, commissionAmount,
          net: baseSalary + commissionAmount + previous.bonus - previous.deduction, updatedAt: new Date() })
          .where(eq(payrolls.id, payrollId)).run();
        skipped += 1;
      } else {
        tx.insert(payrolls)
          .values({
            id: payrollId,
            tenantId: actor.tenantId,
            period,
            staffId: staffRow.id,
            baseSalary: staffRow.baseSalary,
            workDays,
            commissionAmount,
            bonus: 0,
            deduction: 0,
            net: staffRow.baseSalary + commissionAmount,
            status: "draft",
            createdBy: actor.staffId,
          })
          .run();
        created += 1;
      }
      for (const commission of commissionRows) {
          tx.update(commissions)
            .set({ payrollId, updatedAt: new Date() })
            .where(eq(commissions.id, commission.id))
            .run();
        }
  
    }
    writeAudit(tx, {
      tenantId: actor.tenantId,
      actorId: actor.staffId,
      action: "finance.payroll.generate",
      entity: "payroll",
      entityId: period,
      metadata: { created, skipped },
    });
    return { created, skipped };
  }, { behavior: "immediate" });
}

export function updatePayroll(
  db: AppDb,
  actor: ActorContext,
  payrollId: string,
  input: { bonus: number; deduction: number },
): void {
  assertPermission(actor, "luong.duyet");
  const row = db
    .select()
    .from(payrolls)
    .where(and(eq(payrolls.id, payrollId), eq(payrolls.tenantId, actor.tenantId)))
    .get();
  if (!row) throw new NotFoundError("Không tìm thấy bảng lương.");
  if (row.status !== "draft") {
    throw new ValidationError("Chỉ sửa bảng lương ở trạng thái nháp.");
  }
  if (
    !Number.isInteger(input.bonus) ||
    input.bonus < 0 ||
    !Number.isInteger(input.deduction) ||
    input.deduction < 0
  ) {
    throw new ValidationError("Thưởng/khấu trừ không hợp lệ.");
  }
  const net = row.baseSalary + row.commissionAmount + input.bonus - input.deduction;
  db.update(payrolls)
    .set({
      bonus: input.bonus,
      deduction: input.deduction,
      net,
      updatedAt: new Date(),
    })
    .where(eq(payrolls.id, payrollId))
    .run();
  writeAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.staffId,
    action: "finance.payroll.update",
    entity: "payroll",
    entityId: payrollId,
    metadata: { bonus: input.bonus, deduction: input.deduction, net },
  });
}

export function setPayrollStatus(
  db: AppDb,
  actor: ActorContext,
  payrollId: string,
  status: "pending" | "approved" | "paid",
): void {
  assertPermission(actor, "luong.duyet");
  const row = db
    .select()
    .from(payrolls)
    .where(and(eq(payrolls.id, payrollId), eq(payrolls.tenantId, actor.tenantId)))
    .get();
  if (!row) throw new NotFoundError("Không tìm thấy bảng lương.");
  const allowed: Record<string, string[]> = {
    draft: ["pending"],
    pending: ["approved"],
    approved: ["paid"],
    paid: [],
  };
  if (!(allowed[row.status] ?? []).includes(status)) {
    throw new ValidationError("Không thể chuyển trạng thái bảng lương.");
  }
  const now = new Date();
  db.transaction((tx) => {
    tx.update(payrolls)
      .set({
        status,
        approvedBy: status === "approved" || status === "paid" ? actor.staffId : row.approvedBy,
        approvedAt:
          status === "approved" || status === "paid" ? row.approvedAt ?? now : row.approvedAt,
        paidAt: status === "paid" ? now : row.paidAt,
        lockedAt: status === "paid" ? now : row.lockedAt,
        updatedAt: now,
      })
      .where(eq(payrolls.id, payrollId))
      .run();
    if (status === "paid") {
      tx.update(commissions)
        .set({ status: "paid", paidAt: now, updatedAt: now })
        .where(
          and(
            eq(commissions.tenantId, actor.tenantId),
            eq(commissions.payrollId, payrollId),
          ),
        )
        .run();
      const branchRow = tx
        .select({ branchId: orders.branchId })
        .from(orders)
        .innerJoin(commissions, eq(commissions.orderId, orders.id))
        .where(
          and(
            eq(commissions.payrollId, payrollId),
            eq(commissions.tenantId, actor.tenantId),
          ),
        )
        .get();
      const fallbackBranch = tx
        .select({ id: branches.id })
        .from(branches)
        .where(eq(branches.tenantId, actor.tenantId))
        .get();
      const branchId = branchRow?.branchId ?? fallbackBranch?.id;
      if (branchId) {
        tx.insert(transactions)
          .values({
            id: crypto.randomUUID(),
            tenantId: actor.tenantId,
            branchId,
            type: "expense",
            category: "salary",
            amount: row.net,
            staffId: row.staffId,
            method: "bank_transfer",
            description: `Chi lương kỳ ${row.period}`,
            idempotencyKey: `payroll:${payrollId}`,
            occurredAt: now,
            createdBy: actor.staffId,
          })
          .run();
      }
    }
  });
  writeAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.staffId,
    action: "finance.payroll.status",
    entity: "payroll",
    entityId: payrollId,
    metadata: { from: row.status, to: status },
  });
}

export type HrStaffView = {
  id: string;
  code: string;
  name: string;
  role: string;
  email: string | null;
  phone: string | null;
  baseSalary: number;
  active: boolean;
  branches: string[];
};

export function listHrStaff(db: AppDb, actor: ActorContext): HrStaffView[] {
  assertPermission(actor, "staff.view");
  const staffRows = db
    .select({
      id: staff.id,
      code: staff.code,
      name: staff.name,
      role: staff.role,
      email: staff.email,
      phone: staff.phone,
      baseSalary: staff.baseSalary,
      active: staff.active,
    })
    .from(staff)
    .where(and(eq(staff.tenantId, actor.tenantId), ne(staff.role, "platform_admin")))
    .orderBy(staff.name)
    .all();
  const branchRows = db
    .select({ staffId: staffBranches.staffId, name: branches.name })
    .from(staffBranches)
    .innerJoin(branches, eq(staffBranches.branchId, branches.id))
    .where(eq(staffBranches.tenantId, actor.tenantId))
    .all();
  const branchMap = new Map<string, string[]>();
  for (const row of branchRows) {
    const list = branchMap.get(row.staffId) ?? [];
    list.push(row.name);
    branchMap.set(row.staffId, list);
  }
  return staffRows.map((row) => ({
    ...row,
    branches: branchMap.get(row.id) ?? [],
  }));
}

export function payrollSources(db:AppDb,actor:ActorContext,period:string) {
  assertPermission(actor,"luong.xem");
  const range=payrollPeriodRange(period);
  const earned=db.select({payrollId:payrolls.id,orderId:orders.id,code:orders.code,role:commissions.role,amount:commissions.amount})
    .from(commissions).innerJoin(payrolls,eq(payrolls.id,commissions.payrollId)).innerJoin(orders,eq(orders.id,commissions.orderId))
    .where(and(eq(payrolls.tenantId,actor.tenantId),eq(orders.tenantId,actor.tenantId),eq(commissions.tenantId,actor.tenantId),eq(payrolls.period,period))).all();
  const days=db.select({staffId:attendance.staffId,id:attendance.id,at:attendance.checkInAt}).from(attendance)
    .where(and(eq(attendance.tenantId,actor.tenantId),gte(attendance.checkInAt,range.start),lte(attendance.checkInAt,range.end))).orderBy(attendance.checkInAt).all();
  const bonuses=db.select({payrollId:payrolls.id,at:activityLogs.createdAt,by:staff.name,detail:activityLogs.metadata})
    .from(activityLogs).innerJoin(payrolls,eq(payrolls.id,activityLogs.entityId)).leftJoin(staff,eq(staff.id,activityLogs.actorId))
    .where(and(eq(payrolls.tenantId,actor.tenantId),eq(activityLogs.tenantId,actor.tenantId),eq(activityLogs.action,"finance.payroll.update"),eq(payrolls.period,period))).orderBy(desc(activityLogs.createdAt)).all();
  return {earned,days,bonuses};
}
