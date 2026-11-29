import type { PaymentMethod } from "../finance/constants";
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import type { AppDb } from "../db/client";
import {
  equipment,
  equipmentMaintenance,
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
import { MAINTENANCE_KIND_LABELS, roiPercent } from "../equipment-rental-pricing";
import { createExpense } from "./finance-service";

export type MaintenanceInput = {
  equipmentId: string;
  kind: string;
  description: string;
  cost: number;
  lockEquipment: boolean;
  recordExpense: boolean;
  expenseMethod?: PaymentMethod;
};

export type MaintenanceView = {
  id: string;
  equipmentId: string;
  equipmentName: string;
  serialNumber: string;
  kind: string;
  description: string;
  cost: number;
  status: string;
  lockEquipment: boolean;
  createdAt: Date;
  completedAt: Date | null;
};

export type EquipmentRoiRow = {
  equipmentId: string;
  name: string;
  serialNumber: string;
  category: string;
  purchasePrice: number;
  revenue: number;
  rentalCount: number;
  maintenanceCost: number;
  roi: number | null;
};

export type MaintenanceOverview = {
  openCount: number;
  totalCost: number;
  totalRevenue: number;
  tickets: MaintenanceView[];
  roi: EquipmentRoiRow[];
};

function equipmentScope(actor: ActorContext) {
  const scope = getBranchScope(actor);
  const conditions = [eq(equipment.tenantId, actor.tenantId)];
  if (scope.mode === "branch") conditions.push(eq(equipment.branchId, scope.branchId));
  if (scope.mode === "none") conditions.push(eq(equipment.id, "__scope_none__"));
  return conditions;
}

export function createMaintenance(
  db: AppDb,
  actor: ActorContext,
  input: MaintenanceInput,
): string {
  assertPermission(actor, "schedule.manage");
  if (!(input.kind in MAINTENANCE_KIND_LABELS)) {
    throw new ValidationError("Loại bảo trì không hợp lệ.");
  }
  const description = input.description.trim();
  if (description.length < 2 || description.length > 500) {
    throw new ValidationError("Mô tả phải từ 2 đến 500 ký tự.");
  }
  if (!Number.isInteger(input.cost) || input.cost < 0) {
    throw new ValidationError("Chi phí không hợp lệ.");
  }
  if (input.recordExpense && input.cost <= 0) {
    throw new ValidationError("Nhập chi phí lớn hơn 0 để ghi vào sổ quỹ.");
  }
  if (input.recordExpense && !hasPermission(actor.permissions, "finance.manage")) {
    throw new ValidationError("Bạn không có quyền ghi chi phí vào sổ quỹ.");
  }
  const item = db
    .select()
    .from(equipment)
    .where(and(eq(equipment.id, input.equipmentId), eq(equipment.tenantId, actor.tenantId)))
    .get();
  if (!item) throw new NotFoundError("Không tìm thấy thiết bị.");
  assertBranchAccess(actor, item.branchId);
  if (input.lockEquipment && item.status === "in_use") {
    throw new ValidationError("Thiết bị đang cho thuê, nhận lại trước khi khóa để bảo trì.");
  }

  const id = crypto.randomUUID();
  db.transaction(
    (tx) => {
      const txDb = tx as unknown as AppDb;
      tx.insert(equipmentMaintenance)
        .values({
          id,
          tenantId: actor.tenantId,
          branchId: item.branchId,
          equipmentId: item.id,
          kind: input.kind,
          description,
          cost: input.cost,
          status: "open",
          lockEquipment: input.lockEquipment,
          createdBy: actor.staffId,
        })
        .run();
      if (input.lockEquipment && item.status === "available") {
        tx.update(equipment)
          .set({ status: "maintenance", updatedAt: new Date() })
          .where(eq(equipment.id, item.id))
          .run();
      }
      if (input.recordExpense) {
        createExpense(txDb, actor, {
          branchId: item.branchId,
          category: "equipment",
          amount: input.cost,
          vendor: "",
          description: `${MAINTENANCE_KIND_LABELS[input.kind]}: ${item.name} (${item.serialNumber})`,
          occurredAt: new Date().toISOString(),
          method: input.expenseMethod ?? "cash",
        });
      }
      writeAudit(txDb, {
        tenantId: actor.tenantId,
        actorId: actor.staffId,
        branchId: item.branchId,
        action: "equipment_maintenance.create",
        entity: "equipment_maintenance",
        entityId: id,
        metadata: { kind: input.kind, cost: input.cost, locked: input.lockEquipment },
      });
    },
    { behavior: "immediate" },
  );
  return id;
}

export function completeMaintenance(db: AppDb, actor: ActorContext, id: string): void {
  assertPermission(actor, "schedule.manage");
  const ticket = db
    .select()
    .from(equipmentMaintenance)
    .where(and(eq(equipmentMaintenance.id, id), eq(equipmentMaintenance.tenantId, actor.tenantId)))
    .get();
  if (!ticket) throw new NotFoundError("Không tìm thấy phiếu bảo trì.");
  // The equipment may have moved branch since the ticket was opened.
  const current = db
    .select({ branchId: equipment.branchId })
    .from(equipment)
    .where(and(eq(equipment.id, ticket.equipmentId), eq(equipment.tenantId, actor.tenantId)))
    .get();
  assertBranchAccess(actor, current?.branchId ?? ticket.branchId);
  if (ticket.status !== "open") throw new ValidationError("Phiếu bảo trì đã hoàn tất.");

  db.transaction(
    (tx) => {
      tx.update(equipmentMaintenance)
        .set({ status: "done", completedAt: new Date(), updatedAt: new Date() })
        .where(eq(equipmentMaintenance.id, ticket.id))
        .run();
      // The equipment is released only when no other open ticket still locks it.
      const stillLocked = tx
        .select({ id: equipmentMaintenance.id })
        .from(equipmentMaintenance)
        .where(
          and(
            eq(equipmentMaintenance.tenantId, actor.tenantId),
            eq(equipmentMaintenance.equipmentId, ticket.equipmentId),
            eq(equipmentMaintenance.status, "open"),
            eq(equipmentMaintenance.lockEquipment, true),
            ne(equipmentMaintenance.id, ticket.id),
          ),
        )
        .get();
      if (ticket.lockEquipment && !stillLocked) {
        tx.update(equipment)
          .set({ status: "available", updatedAt: new Date() })
          .where(and(eq(equipment.id, ticket.equipmentId), eq(equipment.status, "maintenance")))
          .run();
      }
      writeAudit(tx as unknown as AppDb, {
        tenantId: actor.tenantId,
        actorId: actor.staffId,
        branchId: ticket.branchId,
        action: "equipment_maintenance.complete",
        entity: "equipment_maintenance",
        entityId: ticket.id,
      });
    },
    { behavior: "immediate" },
  );
}

export function getMaintenanceOverview(db: AppDb, actor: ActorContext): MaintenanceOverview {
  assertPermission(actor, "schedule.view");
  const items = db
    .select()
    .from(equipment)
    .where(and(...equipmentScope(actor)))
    .all();
  if (items.length === 0) {
    return { openCount: 0, totalCost: 0, totalRevenue: 0, tickets: [], roi: [] };
  }
  const itemIds = items.map((item) => item.id);
  const byId = new Map(items.map((item) => [item.id, item]));

  const ticketRows = db
    .select()
    .from(equipmentMaintenance)
    .where(
      and(
        eq(equipmentMaintenance.tenantId, actor.tenantId),
        inArray(equipmentMaintenance.equipmentId, itemIds),
      ),
    )
    .orderBy(desc(equipmentMaintenance.createdAt))
    .all();
  // Revenue counts returned rentals at the rate snapshot taken when the order was made.
  const allReturnedRows = db
    .select({
      rentalId: equipmentRentalItems.rentalId,
      equipmentId: equipmentRentalItems.equipmentId,
      dailyRate: equipmentRentalItems.dailyRate,
      rentalDays: equipmentRentals.rentalDays,
      discount: equipmentRentals.discount,
    })
    .from(equipmentRentalItems)
    .innerJoin(equipmentRentals, eq(equipmentRentalItems.rentalId, equipmentRentals.id))
    .where(
      and(
        eq(equipmentRentalItems.tenantId, actor.tenantId),
        eq(equipmentRentals.status, "returned"),
      ),
    )
    .all();
  // The order discount is spread over its items in proportion to their rate.
  const rateSumByRental = new Map<string, number>();
  for (const row of allReturnedRows) {
    rateSumByRental.set(row.rentalId, (rateSumByRental.get(row.rentalId) ?? 0) + row.dailyRate);
  }
  const revenueRows = allReturnedRows
    .filter((row) => byId.has(row.equipmentId))
    .map((row) => {
      const gross = row.dailyRate * row.rentalDays;
      const rateSum = rateSumByRental.get(row.rentalId) ?? 0;
      const share = rateSum > 0 ? Math.round(((row.discount ?? 0) * row.dailyRate) / rateSum) : 0;
      return { equipmentId: row.equipmentId, revenue: gross - share };
    });

  const roi = items
    .map((item) => {
      const rentals = revenueRows.filter((row) => row.equipmentId === item.id);
      const revenue = rentals.reduce((sum, row) => sum + row.revenue, 0);
      return {
        equipmentId: item.id,
        name: item.name,
        serialNumber: item.serialNumber,
        category: item.category,
        purchasePrice: item.purchasePrice ?? 0,
        revenue,
        rentalCount: rentals.length,
        maintenanceCost: ticketRows
          .filter((ticket) => ticket.equipmentId === item.id)
          .reduce((sum, ticket) => sum + ticket.cost, 0),
        roi: roiPercent(revenue, item.purchasePrice ?? 0),
      };
    })
    .sort((left, right) => right.revenue - left.revenue);

  return {
    openCount: ticketRows.filter((ticket) => ticket.status === "open").length,
    totalCost: ticketRows.reduce((sum, ticket) => sum + ticket.cost, 0),
    totalRevenue: roi.reduce((sum, row) => sum + row.revenue, 0),
    tickets: [
      ...ticketRows.filter((ticket) => ticket.status === "open"),
      ...ticketRows.filter((ticket) => ticket.status !== "open").slice(0, 200),
    ].map((ticket) => ({
      id: ticket.id,
      equipmentId: ticket.equipmentId,
      equipmentName: byId.get(ticket.equipmentId)?.name ?? "",
      serialNumber: byId.get(ticket.equipmentId)?.serialNumber ?? "",
      kind: ticket.kind,
      description: ticket.description,
      cost: ticket.cost,
      status: ticket.status,
      lockEquipment: ticket.lockEquipment,
      createdAt: ticket.createdAt,
      completedAt: ticket.completedAt,
    })),
    roi,
  };
}
