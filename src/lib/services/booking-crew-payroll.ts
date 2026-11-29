import { and, eq, inArray } from "drizzle-orm";
import type { AppDb } from "../db/client";
import { appointments, expenses, transactions, type BookingCrewMember, type BookingCrewRole } from "../db/schema";
import { ValidationError } from "../errors";

export const BOOKING_CREW_ROLES = {
  photographer: "Chụp ảnh",
  makeup: "Trang điểm",
  editor: "Hậu kỳ",
} satisfies Record<BookingCrewRole, string>;

export type BookingCrewWages = Partial<Record<BookingCrewRole, number>>;

export function buildBookingCrew(
  assignments: Record<BookingCrewRole, string | null>,
  wages: BookingCrewWages | undefined,
  previous: readonly BookingCrewMember[] = [],
): BookingCrewMember[] {
  const crew: BookingCrewMember[] = [];
  for (const role of Object.keys(BOOKING_CREW_ROLES) as BookingCrewRole[]) {
    const staffId = assignments[role];
    const wage = wages?.[role] ?? previous.find((member) => member.role === role && member.staffId === staffId)?.wage ?? 0;
    if (!Number.isSafeInteger(wage) || wage < 0) {
      throw new ValidationError("Tiền công ê-kíp phải là số nguyên không âm.");
    }
    if (!staffId && wage > 0) {
      throw new ValidationError(`Chọn nhân sự cho vai trò ${BOOKING_CREW_ROLES[role]} trước khi nhập tiền công.`);
    }
    if (staffId) crew.push({ role, staffId, wage });
  }
  return crew;
}

export function syncBookingCrewPayroll(db: Pick<AppDb, "select" | "insert" | "delete">, tenantId: string, bookingId: string) {
  const booking = db.select().from(appointments).where(and(
    eq(appointments.tenantId, tenantId), eq(appointments.id, bookingId),
  )).get();
  const prefix = `booking-crew:${bookingId}:`;
  const current = db.select({ id: transactions.id, key: transactions.idempotencyKey })
    .from(transactions).where(and(
      eq(transactions.tenantId, tenantId),
      inArray(transactions.idempotencyKey, Object.keys(BOOKING_CREW_ROLES).map((role) => `${prefix}${role}`)),
    )).all();
  const retained = new Set<string>();

  if (booking && !booking.archivedAt && booking.status !== "cancelled") {
    for (const member of booking.crew) {
      if (member.wage === 0) continue;
      const key = `${prefix}${member.role}`;
      const transactionId = current.find((row) => row.key === key)?.id ?? key;
      const details = {
        branchId: booking.branchId,
        category: "salary",
        amount: member.wage,
        description: `Lương ê-kíp · ${BOOKING_CREW_ROLES[member.role]}`,
        occurredAt: booking.startAt,
      };
      db.insert(transactions).values({
        ...details,
        id: transactionId,
        tenantId,
        type: "expense",
        orderId: booking.orderId,
        staffId: member.staffId,
        method: "accrual",
        reference: bookingId,
        idempotencyKey: key,
        createdBy: booking.createdBy,
      }).onConflictDoUpdate({
        target: [transactions.tenantId, transactions.idempotencyKey],
        set: { ...details, orderId: booking.orderId, staffId: member.staffId, updatedAt: new Date() },
      }).run();
      db.insert(expenses).values({
        ...details,
        id: transactionId,
        tenantId,
        transactionId,
        createdBy: booking.createdBy,
      }).onConflictDoUpdate({
        target: expenses.id,
        set: { ...details, updatedAt: new Date() },
      }).run();
      retained.add(transactionId);
    }
  }

  const removed = current.filter((row) => !retained.has(row.id)).map((row) => row.id);
  if (removed.length) {
    db.delete(expenses).where(and(eq(expenses.tenantId, tenantId), inArray(expenses.transactionId, removed))).run();
    db.delete(transactions).where(and(eq(transactions.tenantId, tenantId), inArray(transactions.id, removed))).run();
  }
}
