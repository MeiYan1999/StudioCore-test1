import { beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { authenticate } from "@/lib/auth/login-service";
import { getActorFromToken } from "@/lib/auth/session-core";
import type { ActorContext } from "@/lib/auth/types";
import type { AppDb } from "@/lib/db/client";
import { staff, staffBranches } from "@/lib/db/schema";
import {
  cancelMakeupJob,
  completeMakeupJob,
  createMakeupJob,
  listMakeupFeePresets,
  listMakeupJobs,
  type MakeupJobInput,
} from "@/lib/services/makeup-job-service";
import { createTestDb } from "../helpers/test-db";

let db: AppDb;
let owner: ActorContext;
let secondaryOwner: ActorContext;
let branchId: string;
let artistId: string;

async function actorFor(email: string, ip: string): Promise<ActorContext> {
  const login = await authenticate(
    db,
    { mode: "password", identifier: email, secret: "Demo@123" },
    { ip, userAgent: "vitest-makeup-jobs" },
  );
  if (!login.ok) throw new Error(login.error);
  const actor = await getActorFromToken(db, login.token);
  if (!actor) throw new Error(`Không dựng được actor ${email}`);
  return actor;
}

const at = (dayOfMonth: number, hour: number) =>
  new Date(Date.UTC(2031, 2, dayOfMonth, hour));

function jobInput(overrides: Partial<MakeupJobInput> = {}): MakeupJobInput {
  return {
    branchId,
    customerName: "Cô dâu Lan",
    customerPhone: "0900000002",
    basePrice: 3_000_000,
    deposit: 1_000_000,
    sessions: [
      { label: "Rước dâu", startAt: at(2, 2), durationMinutes: 120, artistId },
      {
        label: "Đám hỏi",
        startAt: at(1, 3),
        durationMinutes: 120,
        artistId,
        location: "Nhà gái",
      },
    ],
    fees: [{ label: "Đi sớm", amount: 300_000 }],
    ...overrides,
  };
}

beforeAll(async () => {
  db = createTestDb();
  owner = {
    ...(await actorFor("owner@studiocore.demo", "10.9.1.1")),
    activeBranchId: null,
  };
  secondaryOwner = await actorFor("owner@studiobinhminh.demo", "10.9.1.2");
  branchId = owner.branches[0].id;
  artistId = db
    .select({ id: staff.id })
    .from(staff)
    .innerJoin(staffBranches, eq(staffBranches.staffId, staff.id))
    .where(
      and(
        eq(staff.tenantId, owner.tenantId),
        eq(staff.active, true),
        eq(staffBranches.branchId, branchId),
      ),
    )
    .get()!.id;
});

describe("job makeup", () => {
  it("tạo job nhiều buổi, cộng phụ phí và sắp buổi theo giờ", () => {
    const id = createMakeupJob(db, owner, jobInput());
    const job = listMakeupJobs(db, owner).find((row) => row.id === id)!;
    expect(job.code).toBe("MK-0001");
    expect(job.sessions.map((session) => session.label)).toEqual([
      "Đám hỏi",
      "Rước dâu",
    ]);
    expect(job.sessions[0].location).toBe("Nhà gái");
    expect(job.sessions[0].artistName).toBeTruthy();
    expect(job.totalAmount).toBe(3_300_000);
    expect(job.balance).toBe(2_300_000);
    expect(listMakeupJobs(db, owner, { q: "Lan" })).toHaveLength(1);
    expect(listMakeupJobs(db, owner, { status: "done" })).toHaveLength(0);
  });

  it("chặn trùng giờ của cùng một thợ", () => {
    const overlapping = jobInput({
      customerName: "Khách trùng",
      sessions: [
        { label: "Tiệc tối", startAt: at(1, 4), durationMinutes: 60, artistId },
      ],
    });
    expect(() => createMakeupJob(db, owner, overlapping)).toThrow(
      /Trùng lịch thợ/,
    );

    // Unassigned sessions and back-to-back sessions do not conflict.
    createMakeupJob(db, owner, {
      ...overlapping,
      sessions: [
        { label: "Tiệc tối", startAt: at(1, 4), durationMinutes: 60 },
        { label: "Sự kiện", startAt: at(1, 5), durationMinutes: 60, artistId },
      ],
    });

    expect(() =>
      createMakeupJob(db, owner, {
        ...overlapping,
        sessions: [
          { label: "A", startAt: at(9, 3), durationMinutes: 120, artistId },
          { label: "B", startAt: at(9, 4), durationMinutes: 60, artistId },
        ],
      }),
    ).toThrow(/trùng giờ cho cùng một thợ/);
  });

  it("từ chối dữ liệu không hợp lệ", () => {
    expect(() =>
      createMakeupJob(db, owner, jobInput({ sessions: [] })),
    ).toThrow(/ít nhất một buổi/);
    expect(() =>
      createMakeupJob(db, owner, jobInput({ customerName: " " })),
    ).toThrow(/tên khách/);
    expect(() =>
      createMakeupJob(db, owner, jobInput({ deposit: 9_000_000 })),
    ).toThrow(/Tiền cọc/);
    expect(() =>
      createMakeupJob(
        db,
        owner,
        jobInput({ fees: [{ label: "Làm tóc", amount: -1 }] }),
      ),
    ).toThrow(/không hợp lệ/);
    expect(() =>
      createMakeupJob(
        db,
        owner,
        jobInput({
          sessions: [
            {
              label: "Ngoài chi nhánh",
              startAt: at(20, 3),
              durationMinutes: 60,
              artistId: "nope",
            },
          ],
        }),
      ),
    ).toThrow(/không thuộc chi nhánh/);
  });

  it("nhớ mức phụ phí gần nhất và giữ các gợi ý mặc định", () => {
    createMakeupJob(
      db,
      owner,
      jobInput({
        sessions: [
          { label: "Chụp cưới", startAt: at(12, 3), durationMinutes: 60 },
        ],
        fees: [
          { label: "Đi sớm", amount: 500_000 },
          { label: "Nối mi", amount: 150_000 },
        ],
      }),
    );
    const presets = listMakeupFeePresets(db, owner);
    expect(
      presets.find((preset) => preset.label === "Đi sớm")?.amount,
    ).toBeGreaterThan(0);
    expect(presets.find((preset) => preset.label === "Nối mi")?.amount).toBe(
      150_000,
    );
    expect(presets.find((preset) => preset.label === "Dặm phấn")?.amount).toBe(
      0,
    );
    createMakeupJob(
      db,
      owner,
      jobInput({
        sessions: [
          { label: "Sự kiện", startAt: at(13, 3), durationMinutes: 60 },
        ],
        fees: Array.from({ length: 14 }, (_, index) => ({
          label: `Phí riêng ${index}`,
          amount: 1000,
        })),
      }),
    );
    const crowded = listMakeupFeePresets(db, owner).map(
      (preset) => preset.label,
    );
    expect(crowded).toEqual(
      expect.arrayContaining(["Đi sớm", "Dặm phấn", "Làm tóc", "Di chuyển xa"]),
    );
    expect(
      listMakeupFeePresets(db, secondaryOwner).every(
        (preset) => preset.amount === 0,
      ),
    ).toBe(true);
  });

  it("hoàn thành hoặc hủy job; job đã hủy không còn giữ lịch thợ", () => {
    const [first, second] = listMakeupJobs(db, owner).filter(
      (job) => job.status === "booked",
    );
    completeMakeupJob(db, owner, first.id);
    expect(() => cancelMakeupJob(db, owner, first.id)).toThrow(/Đã nhận/);

    const blocked = jobInput({
      customerName: "Khách sau",
      sessions: [
        {
          label: "Tiệc tối",
          startAt: second.sessions.find((session) => session.artistId)!.startAt,
          durationMinutes: 60,
          artistId,
        },
      ],
    });
    expect(() => createMakeupJob(db, owner, blocked)).toThrow(/Trùng lịch thợ/);
    cancelMakeupJob(db, owner, second.id);
    expect(createMakeupJob(db, owner, blocked)).toBeTruthy();
  });

  it("cô lập theo tenant", () => {
    const job = listMakeupJobs(db, owner)[0];
    expect(listMakeupJobs(db, secondaryOwner)).toHaveLength(0);
    expect(() => completeMakeupJob(db, secondaryOwner, job.id)).toThrow(
      /Không tìm thấy/,
    );
    expect(() =>
      createMakeupJob(db, secondaryOwner, {
        ...jobInput(),
        branchId: secondaryOwner.branches[0].id,
      }),
    ).toThrow(/không thuộc chi nhánh/);
  });
});
