import { beforeAll, describe, expect, it } from "vitest";
import { and, count, eq } from "drizzle-orm";
import { authenticate } from "@/lib/auth/login-service";
import { getActorFromToken } from "@/lib/auth/session-core";
import type { ActorContext } from "@/lib/auth/types";
import type { AppDb } from "@/lib/db/client";
import { appointments, expenses, notifications, transactions, wardrobeRentals } from "@/lib/db/schema";
import { BookingConflictError, AuthorizationError } from "@/lib/errors";
import {
  checkInAppointment,
  cancelAppointment,
  checkOutAppointment,
  createAppointment,
  getAppointmentDetail,
  getCalendarData,
  updateAppointment,
} from "@/lib/services/appointment-service";
import { listUnreturnedRentalItems } from "@/lib/services/wardrobe-service";
import { createExpense, getFinanceSummary } from "@/lib/services/finance-service";
import { createTestDb } from "../helpers/test-db";

let db: AppDb;
let owner: ActorContext;
let manager: ActorContext;
let secondaryOwner: ActorContext;

function iso(value: string): string {
  return new Date(value).toISOString();
}

beforeAll(async () => {
  db = createTestDb();

  const ownerLogin = await authenticate(
    db,
    { mode: "password", identifier: "owner@studiocore.demo", secret: "Demo@123" },
    { ip: "192.0.2.30", userAgent: "vitest-booking" },
  );
  if (!ownerLogin.ok) throw new Error("Không login owner");
  const ownerActor = await getActorFromToken(db, ownerLogin.token);
  if (!ownerActor) throw new Error("Không tạo owner actor");
  owner = ownerActor;

  const managerLogin = await authenticate(
    db,
    { mode: "pin", identifier: "SC-MANAGER", secret: "222222" },
    { ip: "192.0.2.31", userAgent: "vitest-booking-manager" },
  );
  if (!managerLogin.ok) throw new Error("Không login manager");
  const managerActor = await getActorFromToken(db, managerLogin.token);
  if (!managerActor) throw new Error("Không tạo manager actor");
  manager = managerActor;

  const secondaryLogin = await authenticate(
    db,
    {
      mode: "password",
      identifier: "owner@studiobinhminh.demo",
      secret: "Demo@123",
    },
    { ip: "192.0.2.32", userAgent: "vitest-booking-secondary" },
  );
  if (!secondaryLogin.ok) throw new Error("Không login tenant phụ");
  const secondaryActor = await getActorFromToken(db, secondaryLogin.token);
  if (!secondaryActor) throw new Error("Không tạo secondary actor");
  secondaryOwner = secondaryActor;
});

const baseAppointment = {
  orderId: "order-demo-03",
  branchId: "branch-demo-thu-duc",
  roomId: "room-demo-thu-duc-1",
  photographerId: "staff-sc-photo2",
  makeupId: null,
  editorId: null,
  startAt: iso("2026-11-11T10:00:00+07:00"),
  endAt: iso("2026-11-11T12:00:00+07:00"),
  notes: "Lịch integration test",
  idempotencyKey: crypto.randomUUID(),
};

describe("booking và chống trùng lịch", () => {
  it("đồng bộ tiền công theo booking, không nhân đôi và gỡ khỏi sổ quỹ khi hủy", async () => {
    const input = {
      ...baseAppointment,
      startAt: iso("2026-11-30T10:00:00+07:00"),
      endAt: iso("2026-11-30T12:00:00+07:00"),
      crewWages: { photographer: 350_000 },
      idempotencyKey: crypto.randomUUID(),
    };
    const filters = { branchId: input.branchId, from: "2026-11-30", to: "2026-11-30" };
    const cashBefore = getFinanceSummary(db, owner, filters);
    const { appointmentId } = await createAppointment(db, owner, input);
    expect(await createAppointment(db, owner, input)).toEqual({ appointmentId, created: false });
    const ledger = () => db.select().from(transactions).where(and(
      eq(transactions.tenantId, owner.tenantId), eq(transactions.reference, appointmentId),
    )).all();
    expect(ledger()).toMatchObject([{ type: "expense", amount: 350_000, staffId: input.photographerId }]);
    const transactionId = ledger()[0].id;
    const expense = () => db.select().from(expenses).where(eq(expenses.transactionId, transactionId)).get();
    expect(expense()?.amount).toBe(350_000);

    await expect(updateAppointment(db, {
      ...owner,
      permissions: owner.permissions.filter((permission) => permission !== "luong.caidat"),
    }, appointmentId, input)).rejects.toBeInstanceOf(AuthorizationError);
    const startAt = iso("2026-11-30T13:00:00+07:00");
    await updateAppointment(db, owner, appointmentId, {
      ...input, startAt, endAt: iso("2026-11-30T15:00:00+07:00"), crewWages: { photographer: 450_000 },
    });
    expect(ledger()).toMatchObject([{ id: transactionId, amount: 450_000, occurredAt: new Date(startAt) }]);
    expect(expense()?.amount).toBe(450_000);
    expect(getFinanceSummary(db, owner, filters)).toEqual(cashBefore);
    createExpense(db, owner, {
      branchId: input.branchId,
      category: "salary",
      amount: 450_000,
      vendor: "",
      description: "Thanh toán tiền công",
      occurredAt: "2026-11-30T16:00",
      method: "cash",
    });
    expect(getFinanceSummary(db, owner, filters).expense - cashBefore.expense).toBe(450_000);

    cancelAppointment(db, owner, appointmentId, "Hủy kiểm thử");
    expect(ledger()).toEqual([]);
    expect(expense()).toBeUndefined();
  });

  it("hai request đồng thời cùng slot: một thành công, một bị chặn", async () => {
    const results = await Promise.allSettled([
      createAppointment(db, owner, { ...baseAppointment, idempotencyKey: crypto.randomUUID() }),
      createAppointment(db, owner, { ...baseAppointment, idempotencyKey: crypto.randomUUID() }),
    ]);

    const fulfilled = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter((result) => result.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.status).toBe("rejected");
    if (rejected[0]?.status === "rejected") {
      expect(rejected[0].reason).toBeInstanceOf(BookingConflictError);
    }

    const slotCount =
      db
        .select({ value: count() })
        .from(appointments)
        .where(
          eq(appointments.startAt, new Date(baseAppointment.startAt)),
        )
        .get()?.value ?? 0;
    expect(slotCount).toBe(1);
  });

  it("idempotency key trả lại cùng lịch, không tạo bản ghi trùng", async () => {
    const key = crypto.randomUUID();
    const first = await createAppointment(db, owner, {
      ...baseAppointment,
      startAt: iso("2026-11-11T14:00:00+07:00"),
      endAt: iso("2026-11-11T16:00:00+07:00"),
      idempotencyKey: key,
    });
    const second = await createAppointment(db, owner, {
      ...baseAppointment,
      startAt: iso("2026-11-11T14:00:00+07:00"),
      endAt: iso("2026-11-11T16:00:00+07:00"),
      idempotencyKey: key,
    });

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.appointmentId).toBe(first.appointmentId);
  });

  it("chặn slot nằm trong buffer 30 phút", async () => {
    await expect(
      createAppointment(db, owner, {
        ...baseAppointment,
        startAt: iso("2026-11-11T12:15:00+07:00"),
        endAt: iso("2026-11-11T13:15:00+07:00"),
        idempotencyKey: crypto.randomUUID(),
      }),
    ).rejects.toBeInstanceOf(BookingConflictError);
  });

  it("chặn ngoài giờ làm việc", async () => {
    await expect(
      createAppointment(db, owner, {
        orderId: "order-demo-06",
        branchId: "branch-demo-q1",
        roomId: "room-demo-q1-1",
        photographerId: null,
        makeupId: null,
        editorId: null,
        startAt: iso("2026-11-14T17:30:00+07:00"),
        endAt: iso("2026-11-14T18:30:00+07:00"),
        notes: "",
        idempotencyKey: crypto.randomUUID(),
      }),
    ).rejects.toThrow(/giờ làm việc|đóng cửa/);
  });

  it("chặn khi nhân sự đang nghỉ phép", async () => {
    await expect(
      createAppointment(db, owner, {
        ...baseAppointment,
        startAt: iso("2026-11-12T09:00:00+07:00"),
        endAt: iso("2026-11-12T11:00:00+07:00"),
        idempotencyKey: crypto.randomUUID(),
      }),
    ).rejects.toThrow(/nghỉ phép/);
  });

  it("manager chi nhánh Q1 không được xếp lịch chi nhánh Thủ Đức", async () => {
    await expect(
      createAppointment(db, manager, {
        ...baseAppointment,
        idempotencyKey: crypto.randomUUID(),
      }),
    ).rejects.toBeInstanceOf(AuthorizationError);
  });

  it("tenant phụ không thấy lịch của tenant demo", () => {
    const calendar = getCalendarData(db, secondaryOwner, {
      date: "2026-11-11",
      view: "day",
    });
    expect(calendar.appointments).toHaveLength(0);
    expect(getAppointmentDetail(db, secondaryOwner, "appointment-demo-01")).toBeNull();
  });
});

describe("dời lịch trùng", () => {
  const slot = (day: string, from: string, to: string) => ({
    startAt: iso(`${day}T${from}:00+07:00`),
    endAt: iso(`${day}T${to}:00+07:00`),
  });
  const q1 = { branchId: "branch-demo-q1", makeupId: null, editorId: null, notes: "Dời lịch" };
  const stored = (id: string) => db.select().from(appointments).where(eq(appointments.id, id)).get()!;

  it("từ chối dời vào giờ trùng nhiếp ảnh gia hoặc phòng, cho phép dời sang giờ trống", async () => {
    const a = await createAppointment(db, owner, {
      ...q1, orderId: "order-demo-04", roomId: "room-demo-q1-1", photographerId: "staff-sc-photo",
      ...slot("2027-03-02", "10:00", "12:00"), idempotencyKey: crypto.randomUUID(),
    });
    const original = slot("2027-03-02", "14:00", "16:00");
    const b = await createAppointment(db, owner, {
      ...q1, orderId: "order-demo-06", roomId: "room-demo-q1-2", photographerId: "staff-sc-photo",
      ...original, idempotencyKey: crypto.randomUUID(),
    });
    const input = (changes: object) => ({ ...q1, orderId: "order-demo-06", roomId: "room-demo-q1-2", photographerId: "staff-sc-photo", ...original, ...changes });
    const onA = slot("2027-03-02", "10:00", "12:00");

    await expect(updateAppointment(db, owner, b.appointmentId, input(onA))).rejects.toBeInstanceOf(BookingConflictError);
    expect(stored(b.appointmentId).startAt.toISOString()).toBe(original.startAt);

    await updateAppointment(db, owner, b.appointmentId, input({ roomId: "room-demo-q1-1", photographerId: null }));
    await expect(updateAppointment(db, owner, b.appointmentId, input({ roomId: "room-demo-q1-1", photographerId: null, ...onA }))).rejects.toBeInstanceOf(BookingConflictError);
    expect(stored(b.appointmentId)).toMatchObject({ roomId: "room-demo-q1-1" });
    expect(stored(b.appointmentId).startAt.toISOString()).toBe(original.startAt);

    const free = slot("2027-03-03", "10:00", "12:00");
    await updateAppointment(db, owner, b.appointmentId, input({ roomId: "room-demo-q1-1", photographerId: null, ...free }));
    const moved = stored(b.appointmentId);
    expect(moved.startAt.toISOString()).toBe(free.startAt);
    expect(moved.endAt.toISOString()).toBe(free.endAt);
    expect(stored(a.appointmentId).startAt.toISOString()).toBe(onA.startAt);
  });
});

describe("check-in / check-out", () => {
  it("check-in chuyển đơn scheduled sang shooting, check-out sang awaiting_edit", async () => {
    const created = await createAppointment(db, owner, {
      orderId: "order-demo-06",
      branchId: "branch-demo-q1",
      roomId: "room-demo-q1-2",
      photographerId: "staff-sc-photo",
      makeupId: "staff-sc-makeup",
      editorId: null,
      startAt: iso("2026-12-07T09:00:00+07:00"),
      endAt: iso("2026-12-07T11:00:00+07:00"),
      notes: "Kiểm tra check-in/out",
      idempotencyKey: crypto.randomUUID(),
    });

    const before = getAppointmentDetail(db, owner, created.appointmentId);
    expect(before?.status).toBe("scheduled");
    expect(before?.orderStatus).toBe("scheduled");

    checkInAppointment(db, owner, created.appointmentId);
    const afterCheckIn = getAppointmentDetail(db, owner, created.appointmentId);
    expect(afterCheckIn?.status).toBe("checked_in");
    expect(afterCheckIn?.orderStatus).toBe("shooting");
    expect(afterCheckIn?.checkInAt).not.toBeNull();

    checkOutAppointment(db, owner, created.appointmentId);
    const afterCheckOut = getAppointmentDetail(db, owner, created.appointmentId);
    expect(afterCheckOut?.status).toBe("completed");
    expect(afterCheckOut?.orderStatus).toBe("awaiting_edit");
    expect(afterCheckOut?.checkOutAt).not.toBeNull();
  });

  it("hủy lịch không tự đánh dấu trả trang phục và cảnh báo người hủy", async () => {
    const created = await createAppointment(db, owner, {
      orderId: "order-demo-06",
      branchId: "branch-demo-q1",
      roomId: "room-demo-q1-2",
      photographerId: "staff-sc-photo",
      makeupId: null,
      editorId: null,
      startAt: iso("2026-12-14T09:00:00+07:00"),
      endAt: iso("2026-12-14T11:00:00+07:00"),
      notes: "Kiểm tra hủy lịch",
      idempotencyKey: crypto.randomUUID(),
    });
    db.insert(wardrobeRentals)
      .values({
        id: "rental-cancel-test",
        tenantId: owner.tenantId,
        branchId: "branch-demo-q1",
        wardrobeItemId: "wardrobe-demo-02",
        orderId: "order-demo-06",
        checkedOutAt: new Date("2026-12-10T09:00:00+07:00"),
        dueAt: new Date("2026-12-15T18:00:00+07:00"),
        status: "active",
        createdBy: owner.staffId,
      })
      .run();

    cancelAppointment(db, owner, created.appointmentId, "Khách đổi ngày");

    const rental = db
      .select()
      .from(wardrobeRentals)
      .where(eq(wardrobeRentals.id, "rental-cancel-test"))
      .get();
    expect(rental?.status).toBe("active");
    expect(rental?.returnedAt).toBeNull();
    expect(listUnreturnedRentalItems(db, owner, "order-demo-06")).toHaveLength(1);
    expect(listUnreturnedRentalItems(db, secondaryOwner, "order-demo-06")).toHaveLength(0);
    // manager chỉ thuộc chi nhánh Q1; phiếu ở chi nhánh khác không được lộ tên trang phục
    db.update(wardrobeRentals)
      .set({ branchId: "branch-demo-thu-duc" })
      .where(eq(wardrobeRentals.id, "rental-cancel-test"))
      .run();
    expect(listUnreturnedRentalItems(db, manager, "order-demo-06")).toHaveLength(0);

    const warning = db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, owner.staffId),
          eq(notifications.title, "Trang phục chưa trả sau khi hủy lịch"),
        ),
      )
      .get();
    expect(warning?.link).toBe(`/manage/calendar/${created.appointmentId}`);
  });
});
