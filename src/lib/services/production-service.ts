import { and, desc, eq, isNull, ne, type SQL } from "drizzle-orm";
import { writeAudit } from "../audit";
import { assertAnyPermission, assertPermission, getBranchScope } from "../auth/permissions";
import type { ActorContext } from "../auth/types";
import { commissionAmount, productionPatchSchema } from "../crm/model";
import type { Questionnaire } from "../crm/model";
import type { AppDb } from "../db/client";
import { appointments, customers, orders } from "../db/schema";
import { AuthorizationError, NotFoundError, ValidationError } from "../errors";
import { createShareTokenRecord } from "../share/token";

function listBookings(db: AppDb, actor: ActorContext, bookingId?: string) {
  const scope = getBranchScope(actor);
  if (scope.mode === "none") return [];
  const conditions: (SQL | undefined)[] = [
    eq(appointments.tenantId, actor.tenantId),
    scope.mode === "branch" ? eq(appointments.branchId, scope.branchId) : undefined,
    bookingId ? eq(appointments.id, bookingId) : undefined,
    ne(appointments.status, "cancelled"),
    ne(appointments.status, "no_show"),
    isNull(appointments.archivedAt),
    ne(orders.status, "cancelled"),
    isNull(orders.archivedAt),
  ];
  return db.select({
    id: appointments.id,
    branchId: appointments.branchId,
    startAt: appointments.startAt,
    status: appointments.status,
    questionnaire: appointments.questionnaire,
    portalEncrypted: appointments.questionnaireTokenEncrypted,
    orderId: orders.id,
    orderCode: orders.code,
    clientNotes: orders.portalClientNotes,
    price: orders.total,
    customerName: customers.name,
  }).from(appointments)
    .innerJoin(orders, and(eq(orders.id, appointments.orderId), eq(orders.tenantId, appointments.tenantId),
      eq(orders.branchId, appointments.branchId)))
    .innerJoin(customers, and(eq(customers.id, orders.customerId), eq(customers.tenantId, orders.tenantId)))
    .where(and(...conditions)).orderBy(desc(appointments.startAt)).limit(bookingId ? 1 : 100).all();
}

export function listProductionBookings(db: AppDb, actor: ActorContext, bookingId?: string) {
  assertPermission(actor, "lichchup.xem");
  return listBookings(db, actor, bookingId);
}

export function updateProduction(db: AppDb, actor: ActorContext, id: string, input: unknown) {
  assertPermission(actor, "lichchup.sua");
  if (actor.readOnly || actor.planLapsed) throw new AuthorizationError();
  const parsed = productionPatchSchema.safeParse(input);
  if (!parsed.success) throw new ValidationError("Dữ liệu hậu kỳ không hợp lệ.");
  const patch = parsed.data;
  if (patch.salesCommission) assertAnyPermission(actor, ["soquy.ghi", "finance.manage"]);
  return db.transaction((tx) => {
    const txDb = tx as unknown as AppDb;
    const [booking] = listBookings(txDb, actor, id);
    if (!booking) throw new NotFoundError("Không tìm thấy lịch chụp.");
    const questionnaire: Questionnaire = { ...booking.questionnaire };
    if (patch.printLab) questionnaire.printLab = { status: "pending", ...questionnaire.printLab, ...patch.printLab };
    if (patch.rawStorage) questionnaire.rawStorage = { backedUpSecondCopy: false, ...questionnaire.rawStorage, ...patch.rawStorage };
    if (patch.bridalFitting) questionnaire.bridalFitting = { status: "scheduled", ...questionnaire.bridalFitting, ...patch.bridalFitting };
    if (patch.salesCommission) {
      const commission = { ratePercent: 5, paid: false, ...questionnaire.salesCommission, ...patch.salesCommission };
      questionnaire.salesCommission = { ...commission, amount: commissionAmount(booking.price, commission.ratePercent) };
    }
    tx.update(appointments).set({ questionnaire, updatedAt: new Date() })
      .where(and(eq(appointments.id, id), eq(appointments.tenantId, actor.tenantId))).run();
    writeAudit(txDb, { tenantId: actor.tenantId, actorId: actor.staffId, branchId: booking.branchId,
      action: "appointments.production.update", entity: "appointment", entityId: id,
      metadata: { sections: Object.keys(patch) } });
    return {
      ...(patch.printLab && { printLab: questionnaire.printLab }),
      ...(patch.rawStorage && { rawStorage: questionnaire.rawStorage }),
      ...(patch.bridalFitting && { bridalFitting: questionnaire.bridalFitting }),
      ...(patch.salesCommission && { salesCommission: questionnaire.salesCommission }),
    };
  }, { behavior: "immediate" });
}

export function setBookingPortal(db: AppDb, actor: ActorContext, id: string, enabled: boolean) {
  assertPermission(actor, "lichchup.sua");
  assertAnyPermission(actor, ["hopdong.sua", "orders.manage"]);
  if (actor.readOnly || actor.planLapsed) throw new AuthorizationError();
  const [booking] = listBookings(db, actor, id);
  if (!booking) throw new NotFoundError("Không tìm thấy lịch chụp.");
  const token = enabled ? createShareTokenRecord() : null;
  db.update(appointments).set({
    questionnaireToken: token?.tokenHash ?? null,
    questionnaireTokenEncrypted: token?.tokenEncrypted ?? null,
    updatedAt: new Date(),
  }).where(and(eq(appointments.id, id), eq(appointments.tenantId, actor.tenantId))).run();
  writeAudit(db, { tenantId: actor.tenantId, actorId: actor.staffId, branchId: booking.branchId,
    action: enabled ? "appointments.portal.publish" : "appointments.portal.revoke", entity: "appointment", entityId: id });
}
