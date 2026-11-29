import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { authenticate } from "@/lib/auth/login-service";
import { getActorFromToken } from "@/lib/auth/session-core";
import type { ActorContext } from "@/lib/auth/types";
import type { AppDb } from "@/lib/db/client";
import { albums, appointments, customers, notifications, orderItems, orders, orderStatusHistory, payments, smartProposals, tenants } from "@/lib/db/schema";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import { NAPAS_BANKS } from "@/lib/finance/vietqr";
import { cancelAppointment, checkInAppointment, checkOutAppointment, createAppointment, updateAppointment } from "@/lib/services/appointment-service";
import { buildPortalPayment, getCustomerPortal, savePortalClientNotes } from "@/lib/services/customer-portal-service";
import { listProductionBookings, setBookingPortal, updateProduction } from "@/lib/services/production-service";
import { acceptProposal, createProposal, findPublicProposal, listProposals, revokeProposal } from "@/lib/services/proposal-service";
import { setTenantSetting } from "@/lib/services/settings-write-service";
import { createShareTokenRecord, revealShareToken } from "@/lib/share/token";
import { createTestDb } from "../helpers/test-db";

let db: AppDb;
let owner: ActorContext;
let otherOwner: ActorContext;

async function login(identifier: string, ip: string) {
  const result = await authenticate(db, { mode: "password", identifier, secret: "Demo@123" }, { ip, userAgent: "crm-tests" });
  if (!result.ok) throw new Error(result.error);
  const actor = await getActorFromToken(db, result.token);
  if (!actor) throw new Error("Missing actor");
  return actor;
}

beforeAll(async () => {
  db = createTestDb();
  owner = await login("owner@studiocore.demo", "192.0.2.46");
  otherOwner = await login("owner@studiobinhminh.demo", "192.0.2.47");
});

const quote = {
  branchId: "branch-demo-q1", title: "Chụp ngày cưới", clientName: "Khách kiểm thử",
  clientPhone: "+84 987 100 244", clientEmail: "client@example.test", eventDate: "2030-09-02",
  intro: "Gói chụp", terms: "Đồng ý ngày chụp.", startTime: "09:00", endTime: "11:00",
  packagesJson: [
    { id: "base", name: "Gói chụp", price: 5_000_000, description: "Gói cơ bản" },
    { id: "extra", name: "Gói cao cấp", price: 6_000_000, description: "Gói cao cấp" },
  ],
  addonsJson: [{ id: "print", name: "Album in", price: 2_000_000, note: "30 trang" }],
};
const accepted = { packageId: "base", addonIds: ["print"], signatureName: "Khách kiểm thử" };

function shareProposal(input: unknown) {
  const id = createProposal(db, owner, input);
  const row = db.select().from(smartProposals).where(eq(smartProposals.id, id)).get()!;
  const token = revealShareToken(row.tokenEncrypted)!;
  expect(row.token).not.toBe(token);
  return { id, token };
}

describe("Báo giá và cổng khách", () => {
  it("validates selection, creates one order/session, and requests but never records the deposit", () => {
    const { id, token } = shareProposal(quote);
    expect(listProposals(db, otherOwner)).toHaveLength(0);
    expect(listProposals(db, { ...owner, activeBranchId: "branch-demo-thu-duc" })).toHaveLength(0);
    expect(() => revokeProposal(db, otherOwner, id)).toThrow(NotFoundError);
    expect(getCustomerPortal(db, token)).toBeNull();
    expect(() => acceptProposal(db, token, { ...accepted, addonIds: ["print", "print"] })).toThrow(ValidationError);
    expect(() => acceptProposal(db, token, { ...accepted, packageId: "not-in-quote" })).toThrow(ValidationError);
    expect(() => acceptProposal(db, token, { ...accepted, price: 1 })).toThrow(ValidationError);
    expect(findPublicProposal(db, token)?.proposal.acceptedAt).toBeNull();

    const orderId = acceptProposal(db, token, accepted);
    expect(acceptProposal(db, token, { ...accepted, packageId: "extra" })).toBe(orderId);
    const order = db.select().from(orders).where(eq(orders.id, orderId)).get()!;
    expect(order).toMatchObject({ tenantId: owner.tenantId, branchId: quote.branchId, status: "scheduled", total: 7_000_000, paid: 0, remaining: 7_000_000 });
    expect(db.select().from(orderItems).where(eq(orderItems.orderId, orderId)).all().map((row) => row.total).sort()).toEqual([2_000_000, 5_000_000]);
    expect(db.select().from(customers).where(eq(customers.id, order.customerId)).get()).toMatchObject({ phone: "0987100244", email: quote.clientEmail });
    expect(db.select().from(payments).where(eq(payments.orderId, orderId)).all()).toHaveLength(0);
    const sessions = db.select().from(appointments).where(eq(appointments.orderId, orderId)).all();
    expect(sessions).toMatchObject([{ startAt: new Date("2030-09-02T02:00:00Z") }]);
    expect(db.select().from(notifications).where(and(eq(notifications.userId, owner.staffId), eq(notifications.link, `/manage/orders/${orderId}`))).all()).toHaveLength(1);
    expect(getCustomerPortal(db, token)).toMatchObject({
      acceptance: { signer: "Khách kiểm thử", terms: quote.terms },
      depositDue: 2_100_000, payment: { amount: 2_100_000, bankBin: "970436" },
    });
    setBookingPortal(db, owner, sessions[0].id, true);
    const [booking] = listProductionBookings(db, owner, sessions[0].id);
    const bookingToken = revealShareToken(booking.portalEncrypted)!;
    expect(getCustomerPortal(db, bookingToken)?.payment?.amount).toBe(2_100_000);
    revokeProposal(db, owner, id);
    expect(findPublicProposal(db, token)).toBeNull();
    expect(getCustomerPortal(db, token)).toBeNull();
    expect(getCustomerPortal(db, bookingToken)?.payment?.amount).toBe(2_100_000);
    db.update(orders).set({ paid: 500_000, remaining: 6_500_000 }).where(eq(orders.id, orderId)).run();
    expect(getCustomerPortal(db, bookingToken)?.payment?.amount).toBe(1_600_000);
    db.update(orders).set({ paid: 2_100_000, remaining: 4_900_000 }).where(eq(orders.id, orderId)).run();
    expect(getCustomerPortal(db, bookingToken)?.payment?.amount).toBe(4_900_000);
    checkInAppointment(db, owner, sessions[0].id);
    expect(db.select().from(orders).where(eq(orders.id, orderId)).get()?.status).toBe("shooting");
    checkOutAppointment(db, owner, sessions[0].id);
    expect(db.select().from(orders).where(eq(orders.id, orderId)).get()?.status).toBe("awaiting_edit");
    expect(db.select().from(orderStatusHistory).where(eq(orderStatusHistory.orderId, orderId)).all()).toEqual(expect.arrayContaining([
      expect.objectContaining({ fromStatus: "new", toStatus: "confirmed" }),
      expect.objectContaining({ fromStatus: "confirmed", toStatus: "scheduled" }),
    ]));
  });

  it("does not invent a time, and respects a lapsed plan", () => {
    const { token } = shareProposal({ ...quote, startTime: "", endTime: "" });
    const expiredAt = new Date(0);
    const before = db.select().from(tenants).where(eq(tenants.id, owner.tenantId)).get()!.planExpiresAt;
    db.update(tenants).set({ planExpiresAt: expiredAt }).where(eq(tenants.id, owner.tenantId)).run();
    try {
      expect(() => acceptProposal(db, token, accepted)).toThrow(AuthorizationError);
    } finally {
      db.update(tenants).set({ planExpiresAt: before }).where(eq(tenants.id, owner.tenantId)).run();
    }
    acceptProposal(db, token, accepted);
    expect(getCustomerPortal(db, token)).toMatchObject({ sessions: [], orderStatus: "confirmed", eventDate: quote.eventDate });
  });

  it("lets an all-branch owner quote an existing customer without duplicating the record", () => {
    const customer = db.select().from(customers).where(and(
      eq(customers.tenantId, owner.tenantId), eq(customers.branchId, "branch-demo-thu-duc"),
    )).get()!;
    const input = { ...quote, clientPhone: customer.phone, startTime: "", endTime: "" };
    expect(() => createProposal(db, { ...owner, activeBranchId: quote.branchId }, input)).toThrow(ValidationError);
    const { token } = shareProposal(input);
    const orderId = acceptProposal(db, token, accepted);
    expect(db.select().from(orders).where(eq(orders.id, orderId)).get())
      .toMatchObject({ customerId: customer.id, branchId: quote.branchId });
  });

  it("keeps customer instructions on the order when a shoot is replaced", async () => {
    const { token } = shareProposal({ ...quote, clientPhone: "0987100247" });
    const orderId = acceptProposal(db, token, accepted);
    const session = db.select().from(appointments).where(eq(appointments.orderId, orderId)).get()!;
    savePortalClientNotes(db, token, "Ảnh gia đình trước");
    cancelAppointment(db, owner, session.id, "Đổi ngày chụp");
    expect(getCustomerPortal(db, token)).toMatchObject({ clientNotes: "Ảnh gia đình trước", sessions: [] });
    const { appointmentId } = await createAppointment(db, owner, {
      branchId: quote.branchId, orderId, roomId: "", photographerId: null, editorId: null, makeupId: null,
      notes: "", idempotencyKey: "replacement-crm", startAt: "2030-09-03T02:00:00Z", endAt: "2030-09-03T04:00:00Z",
    });
    expect(listProductionBookings(db, owner, appointmentId)[0].clientNotes).toBe("Ảnh gia đình trước");
    expect(getCustomerPortal(db, token)).toMatchObject({ clientNotes: "Ảnh gia đình trước", sessions: [{ startAt: new Date("2030-09-03T02:00:00Z") }] });
  });
});

describe("Hậu kỳ theo lịch chụp", () => {
  it("revokes a reassigned booking link and prevents moving shoots with production records", async () => {
    const { token: quoteToken } = shareProposal({ ...quote, clientPhone: "0987100245" });
    const sourceId = acceptProposal(db, quoteToken, accepted);
    const [session] = db.select().from(appointments).where(eq(appointments.orderId, sourceId)).all();
    const { token: replacementToken } = shareProposal({ ...quote, clientPhone: "0987100246", startTime: "", endTime: "" });
    const replacementId = acceptProposal(db, replacementToken, accepted);
    setBookingPortal(db, owner, session.id, true);
    const [published] = listProductionBookings(db, owner, session.id);
    const token = revealShareToken(published.portalEncrypted)!;
    expect(getCustomerPortal(db, token)).not.toBeNull();

    const input = {
      branchId: quote.branchId, orderId: sourceId, roomId: "", photographerId: null,
      editorId: null, makeupId: null, startAt: session.startAt.toISOString(), endAt: session.endAt.toISOString(), notes: "",
    };
    await updateAppointment(db, owner, session.id, input);
    expect(getCustomerPortal(db, token)).not.toBeNull();
    await updateAppointment(db, owner, session.id, { ...input, orderId: replacementId });
    expect(getCustomerPortal(db, token)).toBeNull();
    expect(() => savePortalClientNotes(db, token, "Not for the new customer")).toThrow(NotFoundError);
    const [updated] = listProductionBookings(db, owner, session.id);
    expect(updated).toMatchObject({ questionnaire: null, portalEncrypted: null });

    updateProduction(db, owner, session.id, { salesCommission: { paid: true } });
    await expect(updateAppointment(db, owner, session.id, input)).rejects.toThrow(ValidationError);
    expect(listProductionBookings(db, owner, session.id)[0])
      .toMatchObject({ orderId: replacementId, questionnaire: { salesCommission: { paid: true } } });
  });

  it("merges all four sections; only allows public fields and eligible albums", () => {
    const id = "appointment-demo-01";
    const branchId = "branch-demo-q1";
    const orderId = "order-demo-01";
    expect(() => updateProduction(db, otherOwner, id, { printLab: { status: "printing" } })).toThrow(NotFoundError);
    expect(() => updateProduction(db, { ...owner, activeBranchId: "branch-demo-thu-duc" }, id, { printLab: { status: "printing" } })).toThrow(NotFoundError);
    expect(() => updateProduction(db, { ...owner, permissions: ["schedule.manage"] }, id, { salesCommission: { paid: true } })).toThrow(AuthorizationError);
    expect(() => updateProduction(db, owner, id, { printLab: { status: "invalid" } })).toThrow(ValidationError);
    expect(() => updateProduction(db, owner, id, { clientNotes: "unexpected" })).toThrow(ValidationError);
    setBookingPortal(db, owner, id, true);
    const [booking] = listProductionBookings(db, owner, id);
    const token = revealShareToken(booking.portalEncrypted)!;
    savePortalClientNotes(db, token, "Chụp với gia đình.");
    updateProduction(db, owner, id, { printLab: { status: "printing", items: "Photobook", labName: "Internal Lab" } });
    updateProduction(db, owner, id, { printLab: { dueAt: "2030-01-21" } });
    updateProduction(db, owner, id, {
      rawStorage: { driveLabel: "DISK", folderPath: "internal/path", backupLocation: "OFFSITE", backedUpSecondCopy: true },
      bridalFitting: { status: "fitted", dressCodes: "D-01", measurements: "private measurements" },
      salesCommission: { repName: "Internal Sales", paid: false },
    });
    const [saved] = listProductionBookings(db, owner, id);
    expect(saved.clientNotes).toBe("Chụp với gia đình.");
    expect(saved.questionnaire).toMatchObject({
      printLab: { status: "printing", items: "Photobook", dueAt: "2030-01-21" },
      rawStorage: { backedUpSecondCopy: true },
      salesCommission: { ratePercent: 5, amount: Math.round(saved.price * .05) },
    });
    const readyGallery = createShareTokenRecord();
    const draftGallery = createShareTokenRecord();
    const base = { tenantId: owner.tenantId, branchId, orderId, createdBy: owner.staffId };
    db.insert(albums).values([
      { ...base, id: "crm-album-ready", status: "ready", title: "Album đã xuất bản", token: readyGallery.tokenHash, tokenEncrypted: readyGallery.tokenEncrypted, passwordHash: "keep-password-gate" },
      { ...base, id: "crm-album-draft", status: "draft", title: "Album nháp", token: draftGallery.tokenHash, tokenEncrypted: draftGallery.tokenEncrypted },
    ]).run();
    const portal = getCustomerPortal(db, token)!;
    expect(portal.sessions[0]).toMatchObject({
      printLab: { status: "printing", items: "Photobook" },
      bridalFitting: { status: "fitted", dressCodes: "D-01" },
    });
    expect(portal.galleries).toContainEqual({ title: "Album đã xuất bản", href: `/share/${readyGallery.rawToken}` });
    expect(portal.galleries).not.toContainEqual(expect.objectContaining({ title: "Album nháp" }));
    expect(JSON.stringify(portal)).not.toMatch(/rawStorage|internal\/path|salesCommission|Internal Lab|private measurements/);
    setBookingPortal(db, owner, id, false);
    expect(getCustomerPortal(db, token)).toBeNull();
    expect(() => savePortalClientNotes(db, token, "Không lưu")).toThrow(NotFoundError);
  });

  it("supports the 15 NAPAS BINs and skips unknown accounts and balances", () => {
    expect(Object.keys(NAPAS_BANKS)).toHaveLength(15);
    try {
      for (const [bin, bankName] of Object.entries(NAPAS_BANKS)) {
        setTenantSetting(db, owner.tenantId, "payment.bankBin", bin);
        const payment = buildPortalPayment(db, owner.tenantId, 120_000, "COC TEST");
        expect(payment).toMatchObject({ amount: 120_000, bankName, content: "COC TEST" });
        expect(payment?.payload).toContain(bin);
        expect(payment?.imageUrl).toContain(`${bin}-0000000000-compact2.png?amount=120000`);
      }
      setTenantSetting(db, owner.tenantId, "payment.bankBin", "999999");
      expect(buildPortalPayment(db, owner.tenantId, 120_000, "COC TEST")).toBeNull();
    } finally {
      setTenantSetting(db, owner.tenantId, "payment.bankBin", "970436");
    }
    expect(buildPortalPayment(db, owner.tenantId, 0, "COC TEST")).toBeNull();
  });
});
