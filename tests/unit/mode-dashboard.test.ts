import { describe, expect, it } from "vitest";
import {
  dashboardLayoutForMode,
  summarizeEquipmentRentals,
  summarizeMakeupJobs,
  vietnamDayStart,
} from "@/lib/mode-dashboard";
import type { EquipmentRentalView } from "@/lib/services/equipment-rental-service";
import type { MakeupJobView } from "@/lib/services/makeup-job-service";

// 10:00 on 2031-03-10 in Vietnam.
const now = new Date("2031-03-10T03:00:00Z");
const vn = (day: number, hour: number) =>
  new Date(
    `2031-03-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:00:00+07:00`,
  );

function job(overrides: Partial<MakeupJobView>): MakeupJobView {
  return {
    id: "job",
    code: "MK-0001",
    branchId: "b",
    branchName: "Chi nhánh",
    customerId: null,
    customerName: "Lan",
    customerPhone: null,
    status: "booked",
    basePrice: 0,
    deposit: 0,
    feeTotal: 0,
    totalAmount: 0,
    balance: 0,
    notes: null,
    firstSessionAt: null,
    sessions: [],
    fees: [],
    ...overrides,
  };
}

function session(
  id: string,
  label: string,
  startAt: Date,
  artistId: string | null = "a",
) {
  return {
    id,
    label,
    startAt,
    endAt: new Date(startAt.getTime() + 2 * 60 * 60 * 1000),
    location: null,
    artistId,
    artistName: artistId ? "Hồng" : null,
  };
}

function rental(overrides: Partial<EquipmentRentalView>): EquipmentRentalView {
  return {
    id: "r",
    code: "ER-0001",
    branchId: "b",
    branchName: "Chi nhánh",
    customerId: null,
    customerName: "Minh",
    customerPhone: null,
    startAt: vn(10, 8),
    endAt: vn(11, 8),
    status: "reserved",
    rentalDays: 1,
    totalAmount: 0,
    discount: 0,
    deposit: 0,
    extraFee: 0,
    checkedOutAt: null,
    returnedAt: null,
    notes: null,
    overdue: false,
    items: [
      {
        equipmentId: "e",
        name: "Máy ảnh",
        serialNumber: "S",
        dailyRate: 0,
        conditionIn: null,
      },
    ],
    ...overrides,
  };
}

describe("mode dashboard", () => {
  it("tính đầu ngày theo giờ Việt Nam", () => {
    expect(
      vietnamDayStart(new Date("2031-03-09T18:30:00Z")).toISOString(),
    ).toBe("2031-03-09T17:00:00.000Z");
  });

  it("tổng hợp job makeup đang nhận", () => {
    const summary = summarizeMakeupJobs(
      [
        job({
          id: "1",
          balance: 2_000_000,
          sessions: [
            session("s1", "Đã xong", vn(10, 5)),
            session("s2", "Đám hỏi", vn(10, 14), null),
            session("s3", "Rước dâu", vn(13, 5)),
          ],
        }),
        job({
          id: "2",
          code: "MK-0002",
          balance: 500_000,
          sessions: [session("s4", "Tiệc tối", vn(25, 18))],
        }),
        job({
          id: "3",
          status: "cancelled",
          balance: 900_000,
          sessions: [session("s5", "Hủy", vn(10, 15))],
        }),
        job({
          id: "4",
          status: "done",
          balance: 100_000,
          sessions: [session("s6", "Xong", vn(10, 16))],
        }),
      ],
      now,
    );
    expect(summary).toMatchObject({
      openJobs: 2,
      sessionsToday: 2,
      sessionsThisWeek: 3,
      unassignedSessions: 1,
      outstandingBalance: 2_500_000,
    });
    expect(summary.upcoming.map((item) => item.label)).toEqual([
      "Đám hỏi",
      "Rước dâu",
      "Tiệc tối",
    ]);
  });

  it("tổng hợp đơn thuê thiết bị", () => {
    const summary = summarizeEquipmentRentals(
      [
        rental({ id: "1", startAt: vn(8, 15) }),
        rental({ id: "2", startAt: vn(12, 9) }),
        rental({
          id: "3",
          status: "checked_out",
          endAt: vn(9, 9),
          overdue: true,
        }),
        rental({ id: "4", status: "checked_out", endAt: vn(10, 20) }),
        rental({ id: "5", status: "returned" }),
        rental({ id: "6", status: "cancelled" }),
      ],
      now,
    );
    expect(summary).toMatchObject({
      reserved: 2,
      checkedOut: 2,
      overdue: 1,
      pickupsToday: 0,
      returnsToday: 1,
      itemsOut: 2,
    });
    expect(
      summary.upcoming.map((item) => [item.id, item.kind, item.overdue]),
    ).toEqual([
      ["3", "return", true],
      ["1", "pickup", false],
      ["4", "return", false],
      ["2", "pickup", false],
    ]);
  });

  it("chọn khối hiển thị theo mô hình", () => {
    expect(dashboardLayoutForMode("studio")).toMatchObject({
      showShootCalendar: true,
      showStudioPerformance: true,
      showMakeup: false,
      showRentals: false,
    });
    expect(dashboardLayoutForMode("freelancer").showStudioPerformance).toBe(
      false,
    );
    expect(dashboardLayoutForMode("makeup")).toMatchObject({
      showMakeup: true,
      showStudioPerformance: false,
      calendarLabel: "Lịch Job",
    });
    expect(dashboardLayoutForMode("rental")).toMatchObject({
      showShootCalendar: false,
      showRentals: true,
      showStudioPerformance: false,
    });
    expect(dashboardLayoutForMode("studio_rental")).toMatchObject({
      showShootCalendar: true,
      showRentals: true,
      showStudioPerformance: true,
    });
  });
});
