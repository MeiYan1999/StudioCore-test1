import { and, asc, eq, gt, inArray, isNull, ne, or } from "drizzle-orm";
import { clientNotesSchema } from "../crm/model";
import type { AppDb } from "../db/client";
import { albums, appointments, branches, customers, orderItems, orders, smartProposals, tenants } from "../db/schema";
import { AuthorizationError, NotFoundError, ValidationError } from "../errors";
import { buildVietQrPayload, NAPAS_BANKS, validateVietQrInput } from "../finance/vietqr";
import { hashShareToken, revealShareToken, shareLinkFor } from "../share/token";
import { isPlanLapsed } from "./plan-limits";
import { findPublicProposal, isCrmShareToken, priceProposalSelection } from "./proposal-service";
import { getTenantSettings } from "./settings-service";

function resolvePortal(db: AppDb, token: string) {
  if (!isCrmShareToken(token)) return null;
  const linkedProposal = findPublicProposal(db, token)?.proposal;
  const appointment = linkedProposal ? null : db.select({
    id: appointments.id, orderId: appointments.orderId, tenantId: appointments.tenantId, branchId: appointments.branchId,
  }).from(appointments).where(and(
    eq(appointments.questionnaireToken, hashShareToken(token)),
    ne(appointments.status, "cancelled"), ne(appointments.status, "no_show"), isNull(appointments.archivedAt),
  )).get();
  const scope = linkedProposal?.acceptedAt ? linkedProposal : appointment;
  if (!scope?.orderId) return null;
  const row = db.select({
    id: orders.id, tenantId: orders.tenantId, branchId: orders.branchId, customerId: orders.customerId,
    orderCode: orders.code, orderStatus: orders.status, location: orders.location,
    total: orders.total, paid: orders.paid, remaining: orders.remaining,
    studioName: tenants.name, planExpiresAt: tenants.planExpiresAt, clientName: customers.name,
  }).from(orders)
    .innerJoin(tenants, and(eq(tenants.id, orders.tenantId), eq(tenants.status, "active")))
    .innerJoin(branches, and(eq(branches.id, orders.branchId), eq(branches.tenantId, orders.tenantId), eq(branches.status, "active")))
    .innerJoin(customers, and(eq(customers.id, orders.customerId), eq(customers.tenantId, orders.tenantId), isNull(customers.archivedAt)))
    .where(and(
      eq(orders.id, scope.orderId), eq(orders.tenantId, scope.tenantId), eq(orders.branchId, scope.branchId),
      ne(orders.status, "cancelled"), isNull(orders.archivedAt),
    )).get();
  if (!row) return null;
  const proposal = linkedProposal ?? db.select().from(smartProposals).where(and(
    eq(smartProposals.orderId, row.id), eq(smartProposals.tenantId, row.tenantId),
    eq(smartProposals.branchId, row.branchId),
  )).get();
  const sessions = db.select({
    id: appointments.id, startAt: appointments.startAt, endAt: appointments.endAt,
    questionnaire: appointments.questionnaire,
  }).from(appointments).where(and(
    eq(appointments.orderId, row.id), eq(appointments.tenantId, row.tenantId), eq(appointments.branchId, row.branchId),
    appointment ? eq(appointments.id, appointment.id) : undefined,
    ne(appointments.status, "cancelled"), ne(appointments.status, "no_show"), isNull(appointments.archivedAt),
  )).orderBy(asc(appointments.startAt)).all();
  return { row, proposal, sessions };
}

export function buildPortalPayment(db: AppDb, tenantId: string, amount: number, reference: string) {
  if (amount <= 0) return null;
  const settings = getTenantSettings(db, tenantId);
  const bankBin = settings["payment.bankBin"] ?? "";
  if (!Object.hasOwn(NAPAS_BANKS, bankBin)) return null;
  const input = {
    bankBin, amount, accountNumber: settings["payment.bankAccountNumber"] ?? "",
    accountName: settings["payment.bankAccountName"] ?? "", content: reference,
  };
  if (validateVietQrInput(input).length > 0) return null;
  return { ...input, ...buildVietQrPayload(input), bankName: NAPAS_BANKS[bankBin as keyof typeof NAPAS_BANKS] };
}

export function getCustomerPortal(db: AppDb, token: string) {
  const result = resolvePortal(db, token);
  if (!result) return null;
  const { row, proposal, sessions } = result;
  const galleries = db.select({ title: albums.title, encrypted: albums.tokenEncrypted }).from(albums)
    .where(and(
      eq(albums.orderId, row.id), eq(albums.tenantId, row.tenantId), eq(albums.branchId, row.branchId),
      or(isNull(albums.customerId), eq(albums.customerId, row.customerId)), inArray(albums.status, ["ready", "delivered"]),
      isNull(albums.archivedAt), isNull(albums.shareRevokedAt), or(isNull(albums.expiresAt), gt(albums.expiresAt, new Date())),
    )).all().flatMap((album) => {
      const shareToken = revealShareToken(album.encrypted);
      return shareToken ? [{ title: album.title, href: shareLinkFor(shareToken) }] : [];
    });
  const items = db.select({ name: orderItems.name, quantity: orderItems.quantity, total: orderItems.total })
    .from(orderItems).where(and(eq(orderItems.orderId, row.id), eq(orderItems.tenantId, row.tenantId)))
    .orderBy(asc(orderItems.sortOrder)).all();
  const deposit = proposal?.selection
    ? priceProposalSelection(proposal, proposal.selection.packageId, proposal.selection.addonIds).deposit
    : 0;
  const depositDue = Math.min(Math.max(0, row.remaining), Math.max(0, deposit - row.paid));
  return {
    studioName: row.studioName,
    clientName: proposal?.clientName ?? row.clientName,
    title: proposal?.title ?? `Đơn hàng ${row.orderCode}`,
    orderCode: row.orderCode, orderStatus: row.orderStatus, location: row.location,
    total: row.total, paid: row.paid, remaining: row.remaining,
    eventDate: proposal?.eventDate ?? "",
    acceptance: proposal?.acceptedAt && proposal.selection
      ? { signedAt: proposal.acceptedAt, signer: proposal.selection.signatureName, terms: proposal.terms }
      : null,
    sessions: sessions.map(({ startAt, endAt, questionnaire }) => ({
      startAt, endAt,
      printLab: questionnaire?.printLab ? {
        status: questionnaire.printLab.status, items: questionnaire.printLab.items, dueAt: questionnaire.printLab.dueAt,
      } : null,
      bridalFitting: questionnaire?.bridalFitting ? {
        status: questionnaire.bridalFitting.status, fittingAt: questionnaire.bridalFitting.fittingAt,
        dressCodes: questionnaire.bridalFitting.dressCodes,
      } : null,
    })),
    clientNotes: sessions[0]?.questionnaire?.clientNotes ?? "",
    canSaveClientNotes: sessions.length > 0 && !isPlanLapsed(row.planExpiresAt),
    galleries, items, depositDue,
    payment: buildPortalPayment(db, row.tenantId, depositDue || row.remaining, `${depositDue ? "COC" : "TT"} ${row.orderCode}`),
  };
}

export function savePortalClientNotes(db: AppDb, token: string, rawNotes: unknown) {
  const notes = clientNotesSchema.safeParse(rawNotes);
  if (!notes.success) throw new ValidationError("Ghi chú không được vượt quá 3.000 ký tự.");
  db.transaction((tx) => {
    const result = resolvePortal(tx as unknown as AppDb, token);
    const booking = result?.sessions[0];
    if (!result || !booking) throw new NotFoundError("Không tìm thấy lịch chụp để gửi yêu cầu.");
    if (isPlanLapsed(result.row.planExpiresAt)) throw new AuthorizationError("Cổng khách hàng đang ở chế độ chỉ xem.");
    tx.update(appointments).set({
      questionnaire: { ...booking.questionnaire, clientNotes: notes.data }, updatedAt: new Date(),
    }).where(and(eq(appointments.id, booking.id), eq(appointments.tenantId, result.row.tenantId))).run();
  }, { behavior: "immediate" });
}
