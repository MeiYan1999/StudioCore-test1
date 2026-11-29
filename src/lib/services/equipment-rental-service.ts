import { and, asc, desc, eq, gt, inArray, isNotNull, like, lt, or } from "drizzle-orm";
import type { AppDb } from "../db/client";
import {
  branches,
  customers,
  equipment,
  equipmentBundles,
  equipmentRentalItems,
  equipmentRentals,
} from "../db/schema";
import type { ActorContext } from "../auth/types";
import {
  assertBranchAccess,
  assertPermission,
  getBranchScope,
  hasPermission,
} from "../auth/permissions";
import { NotFoundError, ValidationError } from "../errors";
import { writeAudit } from "../audit";
import { customerScopeConditions } from "./customer-service";
import {
  multiDayDiscount,
  rentalRiskLevel,
  type RentalRiskCounts,
  type RentalRiskLevel,
} from "../equipment-rental-pricing";

export const EQUIPMENT_RENTAL_STATUSES = [
  { value: "reserved", label: "Đã đặt" },
  { value: "checked_out", label: "Đang thuê" },
  { value: "returned", label: "Đã trả" },
  { value: "cancelled", label: "Đã hủy" },
] as const;

export const EQUIPMENT_RENTAL_STATUS_LABELS: Record<string, string> =
  Object.fromEntries(
    EQUIPMENT_RENTAL_STATUSES.map((item) => [item.value, item.label]),
  );

const OPEN_STATUSES = ["reserved", "checked_out"];
const DAY_MS = 24 * 60 * 60 * 1000;

export type EquipmentRentalItemView = {
  equipmentId: string;
  name: string;
  serialNumber: string;
  dailyRate: number;
  conditionIn: string | null;
};

export type EquipmentRentalView = {
  id: string;
  code: string;
  branchId: string;
  branchName: string;
  customerId: string | null;
  customerName: string;
  customerPhone: string | null;
  startAt: Date;
  endAt: Date;
  status: string;
  rentalDays: number;
  totalAmount: number;
  discount: number;
  deposit: number;
  extraFee: number;
  checkedOutAt: Date | null;
  returnedAt: Date | null;
  notes: string | null;
  overdue: boolean;
  items: EquipmentRentalItemView[];
};

export type EquipmentRentalInput = {
  branchId: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  startAt: Date;
  endAt: Date;
  equipmentIds: string[];
  deposit: number;
  notes?: string;
};

/** Rental days are billed per started 24 hours, with a minimum of one day. */
export function countRentalDays(startAt: Date, endAt: Date): number {
  return Math.max(1, Math.ceil((endAt.getTime() - startAt.getTime()) / DAY_MS));
}

function rentalScopeConditions(actor: ActorContext) {
  const scope = getBranchScope(actor);
  const conditions = [eq(equipmentRentals.tenantId, actor.tenantId)];
  if (scope.mode === "branch") {
    conditions.push(eq(equipmentRentals.branchId, scope.branchId));
  }
  if (scope.mode === "none") {
    conditions.push(eq(equipmentRentals.id, "__scope_none__"));
  }
  return conditions;
}

function nextRentalCode(db: AppDb, tenantId: string): string {
  const rows = db
    .select({ code: equipmentRentals.code })
    .from(equipmentRentals)
    .where(eq(equipmentRentals.tenantId, tenantId))
    .all();
  const max = rows.reduce((highest, row) => {
    const value = Number.parseInt(row.code.replace(/^TB-/, ""), 10);
    return Number.isFinite(value) && value > highest ? value : highest;
  }, 0);
  return `TB-${String(max + 1).padStart(4, "0")}`;
}

/** Equipment ids already held by another open rental overlapping [startAt, endAt). */
export function findRentalConflicts(
  db: AppDb,
  tenantId: string,
  equipmentIds: string[],
  startAt: Date,
  endAt: Date,
): string[] {
  if (equipmentIds.length === 0) return [];
  const rows = db
    .select({ equipmentId: equipmentRentalItems.equipmentId })
    .from(equipmentRentalItems)
    .innerJoin(
      equipmentRentals,
      eq(equipmentRentalItems.rentalId, equipmentRentals.id),
    )
    .where(
      and(
        eq(equipmentRentals.tenantId, tenantId),
        inArray(equipmentRentals.status, OPEN_STATUSES),
        inArray(equipmentRentalItems.equipmentId, equipmentIds),
        lt(equipmentRentals.startAt, endAt),
        gt(equipmentRentals.endAt, startAt),
      ),
    )
    .all();
  return [...new Set(rows.map((row) => row.equipmentId))];
}

export function createEquipmentRental(
  db: AppDb,
  actor: ActorContext,
  input: EquipmentRentalInput,
): string {
  assertPermission(actor, "schedule.manage");
  assertBranchAccess(actor, input.branchId);

  if (!(input.endAt.getTime() > input.startAt.getTime())) {
    throw new ValidationError("Thời gian trả phải sau thời gian nhận.");
  }
  if (!Number.isInteger(input.deposit) || input.deposit < 0) {
    throw new ValidationError("Tiền cọc không hợp lệ.");
  }
  const equipmentIds = [...new Set(input.equipmentIds)];
  if (equipmentIds.length === 0) {
    throw new ValidationError("Chọn ít nhất một thiết bị.");
  }

  let customerId: string | null = null;
  let customerName = input.customerName?.trim() ?? "";
  let customerPhone = input.customerPhone?.trim() || null;
  if (input.customerId) {
    // Only customers the actor may already see can be attached to a rental.
    const customer = !canPickCustomers(actor)
      ? undefined
      : db
          .select({
            id: customers.id,
            name: customers.name,
            phone: customers.phone,
          })
          .from(customers)
          .where(
            and(
              ...customerScopeConditions(actor),
              eq(customers.id, input.customerId),
            ),
          )
          .get();
    if (!customer) throw new NotFoundError("Không tìm thấy khách hàng.");
    customerId = customer.id;
    customerName = customerName || customer.name;
    customerPhone = customerPhone ?? customer.phone;
  }
  if (!customerName) throw new ValidationError("Nhập tên khách thuê.");

  const id = crypto.randomUUID();
  const rentalDays = countRentalDays(input.startAt, input.endAt);

  db.transaction(
    (tx) => {
      const items = tx
        .select()
        .from(equipment)
        .where(
          and(
            eq(equipment.tenantId, actor.tenantId),
            inArray(equipment.id, equipmentIds),
          ),
        )
        .all();
      if (items.length !== equipmentIds.length) {
        throw new NotFoundError("Không tìm thấy thiết bị.");
      }
      for (const item of items) {
        if (item.branchId !== input.branchId) {
          throw new ValidationError(
            `${item.name} thuộc chi nhánh khác với đơn thuê.`,
          );
        }
        if (item.status === "maintenance" || item.status === "retired") {
          throw new ValidationError(
            `${item.name} đang bảo trì hoặc ngừng dùng.`,
          );
        }
      }

      const conflicts = findRentalConflicts(
        tx as unknown as AppDb,
        actor.tenantId,
        equipmentIds,
        input.startAt,
        input.endAt,
      );
      if (conflicts.length > 0) {
        const names = items
          .filter((item) => conflicts.includes(item.id))
          .map((item) => item.name)
          .join(", ");
        throw new ValidationError(
          `Trùng lịch thuê: ${names} đã có đơn trong khoảng thời gian này.`,
        );
      }

      const baseAmount =
        items.reduce((sum, item) => sum + item.dailyRate, 0) * rentalDays;
      const discount = multiDayDiscount(baseAmount, rentalDays).amount;
      const totalAmount = baseAmount - discount;

      tx.insert(equipmentRentals)
        .values({
          id,
          tenantId: actor.tenantId,
          branchId: input.branchId,
          code: nextRentalCode(tx as unknown as AppDb, actor.tenantId),
          customerId,
          customerName,
          customerPhone,
          startAt: input.startAt,
          endAt: input.endAt,
          status: "reserved",
          rentalDays,
          totalAmount,
          discount,
          deposit: input.deposit,
          notes: input.notes?.trim() || null,
          createdBy: actor.staffId,
        })
        .run();
      for (const item of items) {
        tx.insert(equipmentRentalItems)
          .values({
            id: crypto.randomUUID(),
            tenantId: actor.tenantId,
            rentalId: id,
            equipmentId: item.id,
            dailyRate: item.dailyRate,
          })
          .run();
      }
      writeAudit(tx as unknown as AppDb, {
        tenantId: actor.tenantId,
        actorId: actor.staffId,
        action: "equipment_rental.create",
        entity: "equipment_rental",
        entityId: id,
        metadata: { equipmentIds, rentalDays, totalAmount },
      });
    },
    { behavior: "immediate" },
  );
  return id;
}

function loadRental(db: AppDb, actor: ActorContext, rentalId: string) {
  const rental = db
    .select()
    .from(equipmentRentals)
    .where(
      and(
        eq(equipmentRentals.id, rentalId),
        eq(equipmentRentals.tenantId, actor.tenantId),
      ),
    )
    .get();
  if (!rental) throw new NotFoundError("Không tìm thấy đơn thuê.");
  assertBranchAccess(actor, rental.branchId);
  return rental;
}

function rentalEquipmentIds(
  db: AppDb,
  tenantId: string,
  rentalId: string,
): string[] {
  return db
    .select({ equipmentId: equipmentRentalItems.equipmentId })
    .from(equipmentRentalItems)
    .where(
      and(
        eq(equipmentRentalItems.tenantId, tenantId),
        eq(equipmentRentalItems.rentalId, rentalId),
      ),
    )
    .all()
    .map((row) => row.equipmentId);
}

/** Hands the equipment to the customer; every item must be available. */
export function checkOutEquipmentRental(
  db: AppDb,
  actor: ActorContext,
  rentalId: string,
): void {
  assertPermission(actor, "schedule.manage");
  const rental = loadRental(db, actor, rentalId);

  db.transaction(
    (tx) => {
      const claimed = tx
        .update(equipmentRentals)
        .set({
          status: "checked_out",
          checkedOutAt: new Date(),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(equipmentRentals.id, rental.id),
            eq(equipmentRentals.status, "reserved"),
          ),
        )
        .run();
      if (claimed.changes !== 1) {
        throw new ValidationError(
          "Chỉ giao thiết bị cho đơn đang ở trạng thái Đã đặt.",
        );
      }
      for (const equipmentId of rentalEquipmentIds(
        tx as unknown as AppDb,
        actor.tenantId,
        rental.id,
      )) {
        const flipped = tx
          .update(equipment)
          .set({ status: "in_use", updatedAt: new Date() })
          .where(
            and(
              eq(equipment.id, equipmentId),
              eq(equipment.tenantId, actor.tenantId),
              eq(equipment.branchId, rental.branchId),
              eq(equipment.status, "available"),
            ),
          )
          .run();
        if (flipped.changes !== 1) {
          const item = tx
            .select()
            .from(equipment)
            .where(eq(equipment.id, equipmentId))
            .get();
          throw new ValidationError(
            `${item?.name ?? "Thiết bị"} chưa sẵn sàng (đang được dùng, bảo trì hoặc đã chuyển chi nhánh).`,
          );
        }
      }
      writeAudit(tx as unknown as AppDb, {
        tenantId: actor.tenantId,
        actorId: actor.staffId,
        action: "equipment_rental.checkout",
        entity: "equipment_rental",
        entityId: rental.id,
      });
    },
    { behavior: "immediate" },
  );
}

/** Takes the equipment back; damaged items go to maintenance. */
export function returnEquipmentRental(
  db: AppDb,
  actor: ActorContext,
  rentalId: string,
  input: {
    damagedEquipmentIds?: string[];
    extraFee?: number;
    notes?: string;
  } = {},
): void {
  assertPermission(actor, "schedule.manage");
  const rental = loadRental(db, actor, rentalId);
  const extraFee = input.extraFee ?? 0;
  if (!Number.isInteger(extraFee) || extraFee < 0) {
    throw new ValidationError("Phụ phí không hợp lệ.");
  }
  const damaged = new Set(input.damagedEquipmentIds ?? []);

  db.transaction(
    (tx) => {
      const closed = tx
        .update(equipmentRentals)
        .set({
          status: "returned",
          returnedAt: new Date(),
          extraFee,
          ...(input.notes === undefined ? {} : { notes: input.notes.trim() || null }),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(equipmentRentals.id, rental.id),
            eq(equipmentRentals.status, "checked_out"),
          ),
        )
        .run();
      if (closed.changes !== 1) {
        throw new ValidationError("Chỉ nhận lại thiết bị của đơn đang thuê.");
      }
      for (const equipmentId of rentalEquipmentIds(
        tx as unknown as AppDb,
        actor.tenantId,
        rental.id,
      )) {
        const isDamaged = damaged.has(equipmentId);
        tx.update(equipmentRentalItems)
          .set({ conditionIn: isDamaged ? "damaged" : "good" })
          .where(
            and(
              eq(equipmentRentalItems.rentalId, rental.id),
              eq(equipmentRentalItems.equipmentId, equipmentId),
            ),
          )
          .run();
        tx.update(equipment)
          .set({
            status: isDamaged ? "maintenance" : "available",
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(equipment.id, equipmentId),
              eq(equipment.tenantId, actor.tenantId),
              eq(equipment.status, "in_use"),
            ),
          )
          .run();
      }
      writeAudit(tx as unknown as AppDb, {
        tenantId: actor.tenantId,
        actorId: actor.staffId,
        action: "equipment_rental.return",
        entity: "equipment_rental",
        entityId: rental.id,
        metadata: { extraFee, damaged: [...damaged] },
      });
    },
    { behavior: "immediate" },
  );
}

export function cancelEquipmentRental(
  db: AppDb,
  actor: ActorContext,
  rentalId: string,
): void {
  assertPermission(actor, "schedule.manage");
  const rental = loadRental(db, actor, rentalId);
  const cancelled = db
    .update(equipmentRentals)
    .set({ status: "cancelled", updatedAt: new Date() })
    .where(
      and(
        eq(equipmentRentals.id, rental.id),
        eq(equipmentRentals.status, "reserved"),
      ),
    )
    .run();
  if (cancelled.changes !== 1) {
    throw new ValidationError("Chỉ hủy được đơn chưa giao thiết bị.");
  }
  writeAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.staffId,
    action: "equipment_rental.cancel",
    entity: "equipment_rental",
    entityId: rental.id,
  });
}

export function listEquipmentRentals(
  db: AppDb,
  actor: ActorContext,
  filters: { q?: string; status?: string } = {},
  now: Date = new Date(),
): EquipmentRentalView[] {
  assertPermission(actor, "schedule.view");
  const conditions = rentalScopeConditions(actor);
  if (filters.status)
    conditions.push(eq(equipmentRentals.status, filters.status));
  if (filters.q?.trim()) {
    const term = `%${filters.q.trim()}%`;
    const search = or(
      like(equipmentRentals.code, term),
      like(equipmentRentals.customerName, term),
      like(equipmentRentals.customerPhone, term),
    );
    if (search) conditions.push(search);
  }

  const rentals = db
    .select({ rental: equipmentRentals, branchName: branches.name })
    .from(equipmentRentals)
    .leftJoin(branches, eq(equipmentRentals.branchId, branches.id))
    .where(and(...conditions))
    .orderBy(desc(equipmentRentals.startAt))
    .limit(200)
    .all();
  if (rentals.length === 0) return [];

  const itemRows = db
    .select({
      rentalId: equipmentRentalItems.rentalId,
      equipmentId: equipmentRentalItems.equipmentId,
      name: equipment.name,
      serialNumber: equipment.serialNumber,
      dailyRate: equipmentRentalItems.dailyRate,
      conditionIn: equipmentRentalItems.conditionIn,
    })
    .from(equipmentRentalItems)
    .innerJoin(equipment, eq(equipmentRentalItems.equipmentId, equipment.id))
    .where(
      and(
        eq(equipmentRentalItems.tenantId, actor.tenantId),
        inArray(
          equipmentRentalItems.rentalId,
          rentals.map((row) => row.rental.id),
        ),
      ),
    )
    .all();

  return rentals.map(({ rental, branchName }) => ({
    id: rental.id,
    code: rental.code,
    branchId: rental.branchId,
    branchName: branchName ?? "Không xác định",
    customerId: rental.customerId,
    customerName: rental.customerName,
    customerPhone: rental.customerPhone,
    startAt: rental.startAt,
    endAt: rental.endAt,
    status: rental.status,
    rentalDays: rental.rentalDays,
    totalAmount: rental.totalAmount,
    discount: rental.discount ?? 0,
    deposit: rental.deposit,
    extraFee: rental.extraFee,
    checkedOutAt: rental.checkedOutAt,
    returnedAt: rental.returnedAt,
    notes: rental.notes,
    overdue:
      rental.status === "checked_out" && rental.endAt.getTime() < now.getTime(),
    items: itemRows
      .filter((item) => item.rentalId === rental.id)
      .map((item) => ({
        equipmentId: item.equipmentId,
        name: item.name,
        serialNumber: item.serialNumber,
        dailyRate: item.dailyRate,
        conditionIn: item.conditionIn,
      })),
  }));
}

/** Existing customers offered in the rental form; empty without customers.view. */
function canPickCustomers(actor: ActorContext): boolean {
  return (
    hasPermission(actor.permissions, "customers.view") &&
    getBranchScope(actor).mode !== "none"
  );
}

export function listRentalCustomerOptions(
  db: AppDb,
  actor: ActorContext,
): { id: string; name: string; phone: string }[] {
  if (!canPickCustomers(actor)) return [];
  return db
    .select({ id: customers.id, name: customers.name, phone: customers.phone })
    .from(customers)
    .where(and(...customerScopeConditions(actor)))
    .orderBy(asc(customers.name))
    .limit(500)
    .all();
}

export type RentalRisk = RentalRiskCounts & { level: RentalRiskLevel };

function phoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  // +84 912 345 678 and 0912 345 678 are the same Vietnamese number.
  return digits.startsWith("84") && digits.length >= 11 ? `0${digits.slice(2)}` : digits;
}

/**
 * Rental history of a phone number across the whole studio. Only counts are
 * returned, so staff of one branch learn nothing about another branch's orders.
 */
export function checkRentalRisk(
  db: AppDb,
  actor: ActorContext,
  phone: string,
  now: Date = new Date(),
): RentalRisk {
  assertPermission(actor, "schedule.view");
  const digits = phoneDigits(phone);
  const counts: RentalRiskCounts = {
    totalOrders: 0,
    cancelled: 0,
    lateReturns: 0,
    damaged: 0,
    overdueNow: 0,
  };
  if (digits.length < 8) return { ...counts, level: rentalRiskLevel(counts) };

  const rows = db
    .select({
      id: equipmentRentals.id,
      phone: equipmentRentals.customerPhone,
      status: equipmentRentals.status,
      endAt: equipmentRentals.endAt,
      returnedAt: equipmentRentals.returnedAt,
    })
    .from(equipmentRentals)
    .where(
      and(
        eq(equipmentRentals.tenantId, actor.tenantId),
        isNotNull(equipmentRentals.customerPhone),
      ),
    )
    .all()
    // Stored numbers keep the spacing staff typed, so they are compared digit by digit.
    .filter((row) => row.phone && phoneDigits(row.phone) === digits);
  if (rows.length === 0) return { ...counts, level: rentalRiskLevel(counts) };

  const damagedRentalIds = new Set(
    db
      .select({ rentalId: equipmentRentalItems.rentalId })
      .from(equipmentRentalItems)
      .where(
        and(
          eq(equipmentRentalItems.tenantId, actor.tenantId),
          eq(equipmentRentalItems.conditionIn, "damaged"),
          inArray(
            equipmentRentalItems.rentalId,
            rows.map((row) => row.id),
          ),
        ),
      )
      .all()
      .map((row) => row.rentalId),
  );
  for (const row of rows) {
    counts.totalOrders += 1;
    if (row.status === "cancelled") counts.cancelled += 1;
    if (row.status === "returned" && row.returnedAt && row.returnedAt > row.endAt) {
      counts.lateReturns += 1;
    }
    if (row.status === "checked_out" && row.endAt < now) counts.overdueNow += 1;
    if (damagedRentalIds.has(row.id)) counts.damaged += 1;
  }
  return { ...counts, level: rentalRiskLevel(counts) };
}

export type EquipmentBundleView = {
  id: string;
  branchId: string;
  name: string;
  notes: string | null;
  equipmentIds: string[];
  itemNames: string[];
  dailyRate: number;
};

function bundleScopeConditions(actor: ActorContext) {
  const scope = getBranchScope(actor);
  const conditions = [eq(equipmentBundles.tenantId, actor.tenantId)];
  if (scope.mode === "branch") conditions.push(eq(equipmentBundles.branchId, scope.branchId));
  if (scope.mode === "none") conditions.push(eq(equipmentBundles.id, "__scope_none__"));
  return conditions;
}

function parseBundleItems(itemsJson: string): string[] {
  try {
    const parsed: unknown = JSON.parse(itemsJson);
    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === "string")
      : [];
  } catch {
    return [];
  }
}

export function listEquipmentBundles(db: AppDb, actor: ActorContext): EquipmentBundleView[] {
  assertPermission(actor, "schedule.view");
  const bundles = db
    .select()
    .from(equipmentBundles)
    .where(and(...bundleScopeConditions(actor)))
    .orderBy(asc(equipmentBundles.name))
    .all();
  if (bundles.length === 0) return [];
  const items = db
    .select({
      id: equipment.id,
      name: equipment.name,
      branchId: equipment.branchId,
      dailyRate: equipment.dailyRate,
    })
    .from(equipment)
    .where(eq(equipment.tenantId, actor.tenantId))
    .all();
  return bundles.map((bundle) => {
    // Items moved to another branch or deleted simply drop out of the kit.
    const members = parseBundleItems(bundle.itemsJson)
      .map((id) => items.find((item) => item.id === id && item.branchId === bundle.branchId))
      .filter((item) => item !== undefined);
    return {
      id: bundle.id,
      branchId: bundle.branchId,
      name: bundle.name,
      notes: bundle.notes,
      equipmentIds: members.map((item) => item.id),
      itemNames: members.map((item) => item.name),
      dailyRate: members.reduce((sum, item) => sum + item.dailyRate, 0),
    };
  });
}

export function createEquipmentBundle(
  db: AppDb,
  actor: ActorContext,
  input: { branchId: string; name: string; equipmentIds: string[]; notes?: string },
): string {
  assertPermission(actor, "schedule.manage");
  assertBranchAccess(actor, input.branchId);
  const name = input.name.trim();
  if (name.length < 2 || name.length > 120) {
    throw new ValidationError("Tên combo phải từ 2 đến 120 ký tự.");
  }
  const equipmentIds = [...new Set(input.equipmentIds)];
  if (equipmentIds.length < 2) throw new ValidationError("Combo cần ít nhất 2 thiết bị.");
  if (equipmentIds.length > 30) throw new ValidationError("Combo tối đa 30 thiết bị.");
  const found = db
    .select({ id: equipment.id })
    .from(equipment)
    .where(
      and(
        eq(equipment.tenantId, actor.tenantId),
        eq(equipment.branchId, input.branchId),
        inArray(equipment.id, equipmentIds),
      ),
    )
    .all();
  if (found.length !== equipmentIds.length) {
    throw new ValidationError("Combo chỉ gồm thiết bị của cùng chi nhánh.");
  }
  const id = crypto.randomUUID();
  db.insert(equipmentBundles)
    .values({
      id,
      tenantId: actor.tenantId,
      branchId: input.branchId,
      name,
      itemsJson: JSON.stringify(equipmentIds),
      notes: input.notes?.trim() || null,
      createdBy: actor.staffId,
    })
    .run();
  writeAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.staffId,
    branchId: input.branchId,
    action: "equipment_bundle.create",
    entity: "equipment_bundle",
    entityId: id,
    metadata: { items: equipmentIds.length },
  });
  return id;
}

export function deleteEquipmentBundle(db: AppDb, actor: ActorContext, bundleId: string): void {
  assertPermission(actor, "schedule.manage");
  const bundle = db
    .select()
    .from(equipmentBundles)
    .where(and(eq(equipmentBundles.id, bundleId), eq(equipmentBundles.tenantId, actor.tenantId)))
    .get();
  if (!bundle) throw new NotFoundError("Không tìm thấy combo.");
  assertBranchAccess(actor, bundle.branchId);
  db.delete(equipmentBundles).where(eq(equipmentBundles.id, bundle.id)).run();
  writeAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.staffId,
    branchId: bundle.branchId,
    action: "equipment_bundle.delete",
    entity: "equipment_bundle",
    entityId: bundle.id,
  });
}

export type RentalCalendarEntry = {
  rentalId: string;
  code: string;
  customerName: string;
  status: string;
  startAt: Date;
  endAt: Date;
  overdue: boolean;
  equipmentId: string;
};

/** Reserved, checked-out and returned rentals touching [from, to), one entry per item. */
export function listRentalCalendar(
  db: AppDb,
  actor: ActorContext,
  from: Date,
  to: Date,
  now: Date = new Date(),
): RentalCalendarEntry[] {
  assertPermission(actor, "schedule.view");
  return db
    .select({
      rentalId: equipmentRentals.id,
      code: equipmentRentals.code,
      customerName: equipmentRentals.customerName,
      status: equipmentRentals.status,
      startAt: equipmentRentals.startAt,
      endAt: equipmentRentals.endAt,
      equipmentId: equipmentRentalItems.equipmentId,
    })
    .from(equipmentRentalItems)
    .innerJoin(equipmentRentals, eq(equipmentRentalItems.rentalId, equipmentRentals.id))
    .where(
      and(
        ...rentalScopeConditions(actor),
        inArray(equipmentRentals.status, ["reserved", "checked_out", "returned"]),
        lt(equipmentRentals.startAt, to),
        // An overdue order still occupies its equipment after the planned end.
        or(gt(equipmentRentals.endAt, from), eq(equipmentRentals.status, "checked_out")),
      ),
    )
    .orderBy(asc(equipmentRentals.startAt))
    .all()
    .map((row) => ({
      ...row,
      overdue: row.status === "checked_out" && row.endAt.getTime() < now.getTime(),
    }));
}
