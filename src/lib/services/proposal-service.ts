import { and, desc, eq, isNull } from "drizzle-orm";
import { writeAudit } from "../audit";
import { assertAnyPermission, assertBranchAccess, assertPermission, getBranchScope } from "../auth/permissions";
import type { ActorContext } from "../auth/types";
import { proposalSchema, proposalSelectionSchema, quoteDeposit } from "../crm/model";
import type { AppDb } from "../db/client";
import { appointments, branches, customers, orders, smartProposals, staff, tenants } from "../db/schema";
import type { SmartProposal } from "../db/schema";
import { AuthorizationError, NotFoundError, ValidationError } from "../errors";
import { isWithinWorkingHours } from "../scheduling/time";
import { createShareTokenRecord, hashShareToken } from "../share/token";
import { parseVietnamDateTimeLocal } from "../utils";
import { createNotification } from "./notification-service";
import { changeOrderStatus, createOrder } from "./order-service";
import { isPlanLapsed } from "./plan-limits";

export function listProposals(db: AppDb, actor: ActorContext) {
  assertAnyPermission(actor, ["hopdong.xem", "orders.view"]);
  const scope = getBranchScope(actor);
  if (scope.mode === "none") return [];
  return db.select().from(smartProposals).where(and(
    eq(smartProposals.tenantId, actor.tenantId),
    scope.mode === "branch" ? eq(smartProposals.branchId, scope.branchId) : undefined,
  )).orderBy(desc(smartProposals.createdAt)).all();
}

function proposedSession(
  proposal: Pick<SmartProposal, "eventDate" | "startTime" | "endTime">,
  workingHours: string | null,
) {
  if (!proposal.startTime) return null;
  const startAt = parseVietnamDateTimeLocal(`${proposal.eventDate}T${proposal.startTime}`);
  const endAt = parseVietnamDateTimeLocal(`${proposal.eventDate}T${proposal.endTime}`);
  if (!startAt || !endAt || endAt <= startAt || !isWithinWorkingHours(workingHours ?? "{}", startAt, endAt)) {
    throw new ValidationError("Giờ chụp không nằm trong giờ làm việc của chi nhánh.");
  }
  return { startAt, endAt };
}

function findQuoteCustomer(db: AppDb, tenantId: string, phone: string, allowedBranchId: string | null) {
  const customer = db.select({ id: customers.id, branchId: customers.branchId, archivedAt: customers.archivedAt })
    .from(customers).where(and(eq(customers.tenantId, tenantId), eq(customers.phone, phone))).get();
  if (customer && (customer.archivedAt || (allowedBranchId && customer.branchId !== allowedBranchId))) {
    throw new ValidationError("Hồ sơ của số điện thoại này đã lưu trữ hoặc nằm ngoài chi nhánh đang quản lý.");
  }
  return customer;
}

export function createProposal(db: AppDb, actor: ActorContext, rawInput: unknown) {
  assertAnyPermission(actor, ["hopdong.sua", "orders.manage"]);
  if (actor.readOnly || actor.planLapsed) throw new AuthorizationError();
  const parsed = proposalSchema.safeParse(rawInput);
  if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message ?? "Đề xuất không hợp lệ.");
  const input = parsed.data;
  assertBranchAccess(actor, input.branchId);
  const scope = getBranchScope(actor);
  if (scope.mode === "none" || (scope.mode === "branch" && scope.branchId !== input.branchId)) {
    throw new AuthorizationError("Hãy chuyển sang chi nhánh của đề xuất.");
  }
  const branch = db.select().from(branches).where(and(
    eq(branches.id, input.branchId), eq(branches.tenantId, actor.tenantId), eq(branches.status, "active"),
  )).get();
  if (!branch) throw new NotFoundError("Không tìm thấy chi nhánh.");
  findQuoteCustomer(db, actor.tenantId, input.clientPhone, scope.mode === "all" ? null : input.branchId);
  if (input.startTime) {
    assertPermission(actor, "lichchup.sua");
    proposedSession(input, branch.workingHours);
  }
  const { tokenHash, tokenEncrypted } = createShareTokenRecord();
  const id = crypto.randomUUID();
  db.transaction((tx) => {
    tx.insert(smartProposals).values({
      ...input, id, tenantId: actor.tenantId, createdBy: actor.staffId, token: tokenHash, tokenEncrypted,
    }).run();
    writeAudit(tx as unknown as AppDb, { tenantId: actor.tenantId, actorId: actor.staffId, branchId: input.branchId,
      action: "proposals.create", entity: "smart_proposal", entityId: id });
  });
  return id;
}

export function revokeProposal(db: AppDb, actor: ActorContext, id: string) {
  assertAnyPermission(actor, ["hopdong.sua", "orders.manage"]);
  if (actor.readOnly || actor.planLapsed) throw new AuthorizationError();
  const scope = getBranchScope(actor);
  if (scope.mode === "none") throw new AuthorizationError();
  const row = db.update(smartProposals).set({ revokedAt: new Date() }).where(and(
    eq(smartProposals.id, id), eq(smartProposals.tenantId, actor.tenantId),
    scope.mode === "branch" ? eq(smartProposals.branchId, scope.branchId) : undefined,
    isNull(smartProposals.revokedAt),
  )).returning({ branchId: smartProposals.branchId }).get();
  if (!row) throw new NotFoundError("Không tìm thấy đề xuất đang mở.");
  writeAudit(db, { tenantId: actor.tenantId, actorId: actor.staffId, branchId: row.branchId,
    action: "proposals.revoke", entity: "smart_proposal", entityId: id });
}

export function isCrmShareToken(token: string) {
  return /^[A-Za-z0-9_-]{32}$/.test(token);
}

export function findPublicProposal(db: AppDb, token: string) {
  if (!isCrmShareToken(token)) return null;
  return db.select({
    proposal: smartProposals,
    studioName: tenants.name,
    studioSlug: tenants.slug,
    plan: tenants.plan,
    planExpiresAt: tenants.planExpiresAt,
    branchName: branches.name,
    workingHours: branches.workingHours,
    authorName: staff.name,
    authorCode: staff.code,
    authorRole: staff.role,
    authorActive: staff.active,
    authorArchivedAt: staff.archivedAt,
  }).from(smartProposals)
    .innerJoin(tenants, and(eq(tenants.id, smartProposals.tenantId), eq(tenants.status, "active")))
    .innerJoin(branches, and(eq(branches.id, smartProposals.branchId), eq(branches.tenantId, tenants.id), eq(branches.status, "active")))
    .innerJoin(staff, and(eq(staff.id, smartProposals.createdBy), eq(staff.tenantId, tenants.id)))
    .where(and(eq(smartProposals.token, hashShareToken(token)), isNull(smartProposals.revokedAt)))
    .get() ?? null;
}

export function priceProposalSelection(proposal: Pick<SmartProposal, "packagesJson" | "addonsJson" | "depositPercent">, packageId: string, addonIds: string[]) {
  const proposedPackage = proposal.packagesJson.find((item) => item.id === packageId);
  const addons = proposal.addonsJson.filter((item) => addonIds.includes(item.id));
  if (!proposedPackage || addons.length !== addonIds.length) {
    throw new ValidationError("Gói hoặc dịch vụ thêm không thuộc báo giá.");
  }
  const total = proposedPackage.price + addons.reduce((sum, item) => sum + item.price, 0);
  return { proposedPackage, addons, total, deposit: quoteDeposit(total, proposal.depositPercent) };
}

export function acceptProposal(db: AppDb, token: string, rawSelection: unknown) {
  const parsed = proposalSelectionSchema.safeParse(rawSelection);
  if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message ?? "Lựa chọn không hợp lệ.");
  return db.transaction((tx) => {
    const txDb = tx as unknown as AppDb;
    const row = findPublicProposal(txDb, token);
    if (!row) throw new NotFoundError("Đề xuất không còn khả dụng.");
    const { proposal } = row;
    if (proposal.acceptedAt && proposal.orderId) return proposal.orderId;
    if (isPlanLapsed(row.planExpiresAt, undefined, row.plan) || !row.authorActive || row.authorArchivedAt) {
      throw new AuthorizationError("Đề xuất tạm thời không nhận xác nhận. Vui lòng liên hệ studio.");
    }
    const selection = parsed.data;
    const quote = priceProposalSelection(proposal, selection.packageId, selection.addonIds);
    const session = proposedSession(proposal, row.workingHours);
    const activeBranchId = row.authorRole === "owner" ? null : proposal.branchId;
    const customer = findQuoteCustomer(txDb, proposal.tenantId, proposal.clientPhone, activeBranchId);
    // The unrevoked offer delegates only creation of its own order in this branch.
    const actor: ActorContext = {
      sessionId: "", staffId: proposal.createdBy, tenantId: proposal.tenantId,
      tenantName: row.studioName, tenantSlug: row.studioSlug, tenantPlan: row.plan,
      staffName: row.authorName, staffCode: row.authorCode, staffEmail: null, role: row.authorRole,
      activeBranchId, branches: [{ id: proposal.branchId, name: row.branchName }],
      permissions: ["orders.manage"], readOnly: false, canChangePassword: false,
    };
    const orderId = createOrder(txDb, actor, {
      customerMode: customer ? "existing" : "new",
      customerId: customer?.id ?? "",
      customerName: proposal.clientName,
      customerPhone: proposal.clientPhone,
      branchId: proposal.branchId,
      scheduledAt: session?.startAt.toISOString() ?? "",
      location: "", photographerId: "", editorId: "", makeupId: "",
      items: [
        { itemType: "custom", refId: null, name: quote.proposedPackage.name, quantity: 1, unitPrice: quote.proposedPackage.price },
        ...quote.addons.map((item) => ({ itemType: "custom" as const, refId: null, name: item.name, quantity: 1, unitPrice: item.price })),
      ],
      surcharge: 0, discount: 0, voucherCode: "", deposit: 0, depositMethod: "bank_transfer",
      notes: proposal.eventDate && !session ? `Ngày khách dự kiến chụp: ${proposal.eventDate}` : "",
    });
    if (!customer && proposal.clientEmail) {
      const order = tx.select({ customerId: orders.customerId }).from(orders).where(eq(orders.id, orderId)).get()!;
      tx.update(customers).set({ email: proposal.clientEmail }).where(eq(customers.id, order.customerId)).run();
    }
    changeOrderStatus(txDb, actor, orderId, "confirmed", "Khách xác nhận báo giá.");
    if (session) {
      tx.insert(appointments).values({
        ...session, id: crypto.randomUUID(), tenantId: proposal.tenantId, branchId: proposal.branchId,
        orderId, createdBy: proposal.createdBy, idempotencyKey: `proposal:${proposal.id}`,
      }).run();
      changeOrderStatus(txDb, actor, orderId, "scheduled", "Xếp lịch chụp theo báo giá.");
    }
    tx.update(smartProposals).set({ orderId, selection, acceptedAt: new Date() })
      .where(eq(smartProposals.id, proposal.id)).run();
    createNotification(txDb, {
      tenantId: proposal.tenantId, userId: proposal.createdBy, type: "proposal_accepted",
      title: "Khách đã chốt báo giá", content: proposal.title, link: `/manage/orders/${orderId}`,
    });
    writeAudit(txDb, { tenantId: proposal.tenantId, actorId: null, branchId: proposal.branchId,
      action: "proposals.accept", entity: "smart_proposal", entityId: proposal.id, metadata: { orderId } });
    return orderId;
  }, { behavior: "immediate" });
}
