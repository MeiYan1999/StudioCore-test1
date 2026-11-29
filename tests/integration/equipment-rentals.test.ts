import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { authenticate } from "@/lib/auth/login-service";
import { getActorFromToken } from "@/lib/auth/session-core";
import type { ActorContext } from "@/lib/auth/types";
import type { AppDb } from "@/lib/db/client";
import { customers, equipment, equipmentRentals } from "@/lib/db/schema";
import { updateEquipment } from "@/lib/services/equipment-service";
import {
  cancelEquipmentRental,
  checkOutEquipmentRental,
  countRentalDays,
  createEquipmentRental,
  listEquipmentRentals,
  returnEquipmentRental,
} from "@/lib/services/equipment-rental-service";
import { createTestDb } from "../helpers/test-db";

let db: AppDb;
let owner: ActorContext;
let secondaryOwner: ActorContext;
let branchId: string;
const cameraId = "equipment-demo-camera";
const lensId = "equipment-demo-lens";

async function actorFor(email: string, ip: string): Promise<ActorContext> {
  const login = await authenticate(
    db,
    { mode: "password", identifier: email, secret: "Demo@123" },
    { ip, userAgent: "vitest-equipment-rentals" },
  );
  if (!login.ok) throw new Error(login.error);
  const actor = await getActorFromToken(db, login.token);
  if (!actor) throw new Error(`Không dựng được actor ${email}`);
  return actor;
}

function statusOf(id: string): string | undefined {
  return db.select().from(equipment).where(eq(equipment.id, id)).get()?.status;
}

const day = (n: number, hour = 9) => new Date(Date.UTC(2031, 0, n, hour));

beforeAll(async () => {
  db = createTestDb();
  owner = { ...(await actorFor("owner@studiocore.demo", "10.9.0.1")), activeBranchId: null };
  secondaryOwner = await actorFor("owner@studiobinhminh.demo", "10.9.0.2");
  branchId = db.select().from(equipment).where(eq(equipment.id, cameraId)).get()!.branchId;
  db.update(equipment).set({ dailyRate: 400_000 }).where(eq(equipment.id, cameraId)).run();
  db.update(equipment).set({ dailyRate: 200_000 }).where(eq(equipment.id, lensId)).run();
});

describe("đơn thuê thiết bị", () => {
  it("tính số ngày theo mỗi 24 giờ bắt đầu, tối thiểu 1 ngày", () => {
    expect(countRentalDays(day(1), day(1, 12))).toBe(1);
    expect(countRentalDays(day(1), day(2))).toBe(1);
    expect(countRentalDays(day(1), day(2, 10))).toBe(2);
    expect(countRentalDays(day(1), day(4))).toBe(3);
  });

  it("tạo đơn, chốt giá theo ngày và chặn trùng lịch", () => {
    const id = createEquipmentRental(db, owner, {
      branchId,
      customerName: "Khách thuê máy",
      customerPhone: "0900000001",
      startAt: day(1),
      endAt: day(3),
      equipmentIds: [cameraId, lensId],
      deposit: 1_000_000,
    });
    const rental = listEquipmentRentals(db, owner).find((row) => row.id === id)!;
    expect(rental.code).toBe("TB-0001");
    expect(rental.rentalDays).toBe(2);
    expect(rental.totalAmount).toBe(1_200_000);
    expect(rental.items).toHaveLength(2);

    expect(() =>
      createEquipmentRental(db, owner, {
        branchId,
        customerName: "Khách khác",
        startAt: day(2),
        endAt: day(4),
        equipmentIds: [cameraId],
        deposit: 0,
      }),
    ).toThrow(/Trùng lịch thuê/);

    // Back-to-back and non-overlapping bookings are allowed.
    const next = createEquipmentRental(db, owner, {
      branchId,
      customerName: "Khách kế tiếp",
      startAt: day(3),
      endAt: day(4),
      equipmentIds: [cameraId],
      deposit: 0,
    });
    cancelEquipmentRental(db, owner, next);
    expect(() => cancelEquipmentRental(db, owner, next)).toThrow(/chưa giao/);

    // A cancelled rental no longer blocks the slot.
    const again = createEquipmentRental(db, owner, {
      branchId,
      customerName: "Khách kế tiếp",
      startAt: day(3),
      endAt: day(4),
      equipmentIds: [cameraId],
      deposit: 0,
    });
    cancelEquipmentRental(db, owner, again);
  });

  it("từ chối dữ liệu không hợp lệ", () => {
    const base = { branchId, customerName: "A", deposit: 0 };
    expect(() =>
      createEquipmentRental(db, owner, { ...base, startAt: day(10), endAt: day(10), equipmentIds: [cameraId] }),
    ).toThrow(/sau thời gian nhận/);
    expect(() =>
      createEquipmentRental(db, owner, { ...base, startAt: day(10), endAt: day(11), equipmentIds: [] }),
    ).toThrow(/ít nhất một thiết bị/);
    expect(() =>
      createEquipmentRental(db, owner, {
        ...base,
        customerName: " ",
        startAt: day(10),
        endAt: day(11),
        equipmentIds: [cameraId],
      }),
    ).toThrow(/tên khách/);
  });

  it("giao và nhận lại thiết bị, hư hỏng chuyển sang bảo trì", () => {
    const rental = listEquipmentRentals(db, owner).find((row) => row.code === "TB-0001")!;
    db.update(equipment).set({ status: "available" }).where(eq(equipment.id, cameraId)).run();
    db.update(equipment).set({ status: "available" }).where(eq(equipment.id, lensId)).run();

    checkOutEquipmentRental(db, owner, rental.id);
    expect(statusOf(cameraId)).toBe("in_use");
    expect(statusOf(lensId)).toBe("in_use");
    expect(() => checkOutEquipmentRental(db, owner, rental.id)).toThrow(/Đã đặt/);
    expect(() => cancelEquipmentRental(db, owner, rental.id)).toThrow(/chưa giao/);

    const overdue = listEquipmentRentals(db, owner, {}, day(20)).find((row) => row.id === rental.id);
    expect(overdue?.overdue).toBe(true);

    returnEquipmentRental(db, owner, rental.id, {
      damagedEquipmentIds: [lensId],
      extraFee: 150_000,
    });
    expect(statusOf(cameraId)).toBe("available");
    expect(statusOf(lensId)).toBe("maintenance");
    const closed = listEquipmentRentals(db, owner).find((row) => row.id === rental.id)!;
    expect(closed.status).toBe("returned");
    expect(closed.extraFee).toBe(150_000);
    expect(closed.overdue).toBe(false);
    expect(closed.items.find((item) => item.equipmentId === lensId)?.conditionIn).toBe("damaged");
    expect(() => returnEquipmentRental(db, owner, rental.id)).toThrow(/đang thuê/);
  });

  it("giao thất bại thì không đổi trạng thái đơn hay thiết bị", () => {
    db.update(equipment).set({ status: "available" }).where(eq(equipment.id, lensId)).run();
    const id = createEquipmentRental(db, owner, {
      branchId,
      customerName: "Khách giao lỗi",
      startAt: day(15),
      endAt: day(16),
      equipmentIds: [cameraId, lensId],
      deposit: 0,
    });
    db.update(equipment).set({ status: "in_use" }).where(eq(equipment.id, lensId)).run();
    expect(() => checkOutEquipmentRental(db, owner, id)).toThrow(/chưa sẵn sàng/);
    expect(statusOf(cameraId)).toBe("available");
    expect(db.select().from(equipmentRentals).where(eq(equipmentRentals.id, id)).get()?.status).toBe(
      "reserved",
    );
    db.update(equipment).set({ status: "available" }).where(eq(equipment.id, lensId)).run();
  });

  it("chặn sửa trạng thái thiết bị đang cho thuê và giao thiết bị đã chuyển chi nhánh", () => {
    const id = createEquipmentRental(db, owner, {
      branchId,
      customerName: "Khách giữ máy",
      startAt: day(40),
      endAt: day(41),
      equipmentIds: [cameraId],
      deposit: 0,
      notes: "Giữ CCCD",
    });
    const camera = db.select().from(equipment).where(eq(equipment.id, cameraId)).get()!;
    const otherBranch = owner.branches.find((branch) => branch.id !== branchId)!;

    db.update(equipment).set({ branchId: otherBranch.id }).where(eq(equipment.id, cameraId)).run();
    expect(() => checkOutEquipmentRental(db, owner, id)).toThrow(/chuyển chi nhánh/);
    db.update(equipment).set({ branchId }).where(eq(equipment.id, cameraId)).run();

    checkOutEquipmentRental(db, owner, id);
    expect(() =>
      updateEquipment(db, owner, cameraId, {
        branchId,
        name: camera.name,
        category: camera.category,
        serialNumber: camera.serialNumber,
        status: "available",
        notes: "",
      }),
    ).toThrow(/cho thuê/);

    returnEquipmentRental(db, owner, id, { notes: "" });
    expect(listEquipmentRentals(db, owner).find((row) => row.id === id)?.notes).toBeNull();
  });

  it("không gắn khách hàng ngoài phạm vi được xem", () => {
    const base = {
      branchId,
      customerId: "customer-of-another-tenant",
      startAt: day(50),
      endAt: day(51),
      equipmentIds: [lensId],
      deposit: 0,
    };
    db.update(equipment).set({ status: "available" }).where(eq(equipment.id, lensId)).run();
    expect(() => createEquipmentRental(db, owner, base)).toThrow(/Không tìm thấy khách hàng/);

    const own = db.select().from(customers).where(eq(customers.tenantId, owner.tenantId)).get()!;
    const noCustomerAccess = {
      ...owner,
      permissions: owner.permissions.filter((permission) => permission !== "customers.view"),
    } as ActorContext;
    expect(() =>
      createEquipmentRental(db, noCustomerAccess, { ...base, customerId: own.id }),
    ).toThrow(/Không tìm thấy khách hàng/);
  });

  it("cô lập theo tenant", () => {
    const rental = listEquipmentRentals(db, owner)[0];
    expect(listEquipmentRentals(db, secondaryOwner)).toHaveLength(0);
    expect(() => checkOutEquipmentRental(db, secondaryOwner, rental.id)).toThrow(/Không tìm thấy/);
    expect(() =>
      createEquipmentRental(db, secondaryOwner, {
        branchId: secondaryOwner.branches[0].id,
        customerName: "Tenant khác",
        startAt: day(25),
        endAt: day(26),
        equipmentIds: [cameraId],
        deposit: 0,
      }),
    ).toThrow(/Không tìm thấy thiết bị/);
  });
});
