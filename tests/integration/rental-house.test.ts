import { beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { authenticate } from "@/lib/auth/login-service";
import { getActorFromToken } from "@/lib/auth/session-core";
import type { ActorContext } from "@/lib/auth/types";
import type { AppDb } from "@/lib/db/client";
import { equipment, equipmentRentals, transactions } from "@/lib/db/schema";
import {
  multiDayDiscount,
  normalizeEquipmentCategory,
  rentalRiskLevel,
  roiPercent,
} from "@/lib/equipment-rental-pricing";
import {
  completeMaintenance,
  createMaintenance,
  getMaintenanceOverview,
} from "@/lib/services/equipment-maintenance-service";
import {
  checkOutEquipmentRental,
  checkRentalRisk,
  createEquipmentBundle,
  createEquipmentRental,
  deleteEquipmentBundle,
  listEquipmentBundles,
  listEquipmentRentals,
  returnEquipmentRental,
} from "@/lib/services/equipment-rental-service";
import {
  deleteRentalFile,
  getRentalFile,
  listRentalFiles,
  uploadRentalFile,
} from "@/lib/services/equipment-rental-file-service";
import { listRentalCalendar } from "@/lib/services/equipment-rental-service";
import { createEquipment } from "@/lib/services/equipment-service";
import { createTestDb } from "../helpers/test-db";

let db: AppDb;
let owner: ActorContext;
let other: ActorContext;
let branchId: string;
let bodyId: string;
let lensId: string;

async function actorFor(email: string, ip: string): Promise<ActorContext> {
  const login = await authenticate(
    db,
    { mode: "password", identifier: email, secret: "Demo@123" },
    { ip, userAgent: "vitest-rental-house" },
  );
  if (!login.ok) throw new Error(login.error);
  const actor = await getActorFromToken(db, login.token);
  if (!actor) throw new Error(`Không dựng được actor ${email}`);
  return actor;
}

const day = (n: number) => new Date(Date.UTC(2032, 0, n, 2));

beforeAll(async () => {
  db = createTestDb();
  owner = { ...(await actorFor("owner@studiocore.demo", "10.9.2.1")), activeBranchId: null };
  other = await actorFor("owner@studiobinhminh.demo", "10.9.2.2");
  branchId = owner.branches[0].id;
  const make = (name: string, serialNumber: string, category: string) =>
    createEquipment(db, owner, {
      branchId,
      name,
      category,
      serialNumber,
      status: "available",
      dailyRate: 500_000,
      purchasePrice: 10_000_000,
      depositRequired: 2_000_000,
      accessories: "Pin, sạc",
      notes: "",
    });
  bodyId = make("Body RH", "RH-BODY-1", "body");
  lensId = make("Lens RH", "RH-LENS-1", "lens");
});

describe("rental house", () => {
  it("tính giảm giá nhiều ngày, hoàn vốn và phân loại", () => {
    expect(multiDayDiscount(1_000_000, 2).amount).toBe(0);
    expect(multiDayDiscount(1_555_000, 3)).toMatchObject({ percent: 10, amount: 156_000 });
    expect(multiDayDiscount(7_000_000, 7)).toMatchObject({ percent: 20, amount: 1_400_000 });
    expect(roiPercent(2_500_000, 10_000_000)).toBe(25);
    expect(roiPercent(1, 0)).toBeNull();
    expect(normalizeEquipmentCategory("camera")).toBe("body");
    expect(normalizeEquipmentCategory("wedding_dress")).toBe("wedding_dress");
    expect(rentalRiskLevel({ totalOrders: 0, cancelled: 0, lateReturns: 0, damaged: 0, overdueNow: 0 })).toBe("new");
  });

  it("áp giảm giá khi tạo đơn và lưu thông tin thiết bị mới", () => {
    const id = createEquipmentRental(db, owner, {
      branchId,
      customerName: "Khách dài ngày",
      customerPhone: "0911 222 333",
      startAt: day(1),
      endAt: day(4),
      equipmentIds: [bodyId, lensId],
      deposit: 0,
    });
    const rental = listEquipmentRentals(db, owner).find((row) => row.id === id)!;
    expect(rental.rentalDays).toBe(3);
    expect(rental.discount).toBe(300_000);
    expect(rental.totalAmount).toBe(2_700_000);
    const saved = db.select().from(equipment).where(eq(equipment.id, bodyId)).get()!;
    expect(saved).toMatchObject({ purchasePrice: 10_000_000, depositRequired: 2_000_000, accessories: "Pin, sạc" });
  });

  it("đánh giá rủi ro theo số điện thoại, không lộ sang tenant khác", () => {
    expect(checkRentalRisk(db, owner, "0900999888").level).toBe("new");
    const rental = listEquipmentRentals(db, owner).find((row) => row.customerName === "Khách dài ngày")!;
    checkOutEquipmentRental(db, owner, rental.id);
    expect(checkRentalRisk(db, owner, "0911222333", day(10))).toMatchObject({
      totalOrders: 1,
      overdueNow: 1,
      level: "high",
    });
    returnEquipmentRental(db, owner, rental.id, { damagedEquipmentIds: [lensId], extraFee: 0 });
    db.update(equipmentRentals).set({ returnedAt: day(3) }).where(eq(equipmentRentals.id, rental.id)).run();
    expect(checkRentalRisk(db, owner, "0911-222-333", day(10))).toMatchObject({ damaged: 1, level: "medium" });
    expect(checkRentalRisk(db, other, "0911222333").totalOrders).toBe(0);
  });

  it("tạo combo từ thiết bị cùng chi nhánh", () => {
    expect(() => createEquipmentBundle(db, owner, { branchId, name: "Combo", equipmentIds: [bodyId] })).toThrow(/ít nhất 2/);
    expect(() =>
      createEquipmentBundle(db, other, { branchId: other.branches[0].id, name: "Combo lạ", equipmentIds: [bodyId, lensId] }),
    ).toThrow(/cùng chi nhánh/);
    const id = createEquipmentBundle(db, owner, { branchId, name: "Combo cưới", equipmentIds: [bodyId, lensId] });
    const bundle = listEquipmentBundles(db, owner).find((row) => row.id === id)!;
    expect(bundle).toMatchObject({ dailyRate: 1_000_000, equipmentIds: [bodyId, lensId] });
    expect(listEquipmentBundles(db, other)).toHaveLength(0);
    expect(() => deleteEquipmentBundle(db, other, id)).toThrow(/Không tìm thấy/);
    deleteEquipmentBundle(db, owner, id);
    expect(listEquipmentBundles(db, owner)).toHaveLength(0);
  });

  it("lưu ảnh giao nhận và CCCD, chặn tenant khác và người chỉ có quyền xem", async () => {
    const rental = listEquipmentRentals(db, owner).find((row) => row.customerName === "Khách dài ngày")!;
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.from("rental-house-test"),
    ]);
    await expect(
      uploadRentalFile(db, owner, { rentalId: rental.id, kind: "photo_out", buffer: Buffer.from("<html>") }),
    ).rejects.toThrow(/JPG, PNG/);
    await expect(
      uploadRentalFile(db, other, { rentalId: rental.id, kind: "photo_out", buffer: png }),
    ).rejects.toThrow(/Không tìm thấy/);

    const photoId = await uploadRentalFile(db, owner, { rentalId: rental.id, kind: "photo_out", buffer: png });
    await uploadRentalFile(db, owner, { rentalId: rental.id, kind: "cccd_front", buffer: png });
    const frontId = await uploadRentalFile(db, owner, { rentalId: rental.id, kind: "cccd_front", buffer: png });
    const files = listRentalFiles(db, owner, rental.id);
    expect(files.filter((file) => file.kind === "cccd_front").map((file) => file.id)).toEqual([frontId]);

    const viewer: ActorContext = {
      ...owner,
      permissions: owner.permissions.filter((permission) => permission !== "schedule.manage"),
    };
    expect(listRentalFiles(db, viewer, rental.id).map((file) => file.kind)).toEqual(["photo_out"]);
    await expect(getRentalFile(db, viewer, frontId)).rejects.toThrow();
    await expect(getRentalFile(db, other, photoId)).rejects.toThrow(/Không tìm thấy/);
    const loaded = await getRentalFile(db, owner, photoId);
    expect(loaded.contentType).toBe("image/png");
    expect(loaded.buffer.equals(png)).toBe(true);

    for (const file of files) await deleteRentalFile(db, owner, file.id);
    expect(listRentalFiles(db, owner, rental.id)).toHaveLength(0);
  });

  it("lịch thuê trả về đơn trong khoảng ngày theo từng thiết bị", () => {
    const entries = listRentalCalendar(db, owner, day(2), day(3), day(2));
    expect(entries.map((entry) => entry.equipmentId).sort()).toEqual([bodyId, lensId].sort());
    expect(listRentalCalendar(db, owner, day(20), day(25), day(20))).toHaveLength(0);
    expect(listRentalCalendar(db, other, day(2), day(3))).toHaveLength(0);
  });

  it("phiếu bảo trì khóa thiết bị, ghi chi phí và tính hoàn vốn", () => {
    // The lens came back damaged, so the return already moved it to maintenance.
    const status = () => db.select().from(equipment).where(eq(equipment.id, bodyId)).get()!.status;
    const ticket = createMaintenance(db, owner, {
      equipmentId: bodyId,
      kind: "cleaning",
      description: "Vệ sinh sensor",
      cost: 300_000,
      lockEquipment: true,
      recordExpense: true,
    });
    expect(status()).toBe("maintenance");
    const expense = db
      .select()
      .from(transactions)
      .where(and(eq(transactions.tenantId, owner.tenantId), eq(transactions.amount, 300_000)))
      .all();
    expect(expense.some((row) => row.description?.includes("Body RH"))).toBe(true);
    expect(() =>
      createMaintenance(db, owner, { equipmentId: bodyId, kind: "nope", description: "x", cost: 0, lockEquipment: false, recordExpense: false }),
    ).toThrow(/không hợp lệ/);
    expect(() => completeMaintenance(db, other, ticket)).toThrow(/Không tìm thấy/);

    const overview = getMaintenanceOverview(db, owner);
    expect(overview.openCount).toBe(1);
    expect(overview.totalCost).toBe(300_000);
    const row = overview.roi.find((item) => item.equipmentId === bodyId)!;
    expect(row).toMatchObject({ revenue: 1_350_000, rentalCount: 1, maintenanceCost: 300_000, roi: 13.5 });
    expect(getMaintenanceOverview(db, other).roi.some((item) => item.equipmentId === bodyId)).toBe(false);

    completeMaintenance(db, owner, ticket);
    expect(status()).toBe("available");
    expect(() => completeMaintenance(db, owner, ticket)).toThrow(/đã hoàn tất/);
  });
});
