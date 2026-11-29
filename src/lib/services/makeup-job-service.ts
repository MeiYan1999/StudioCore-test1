import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  like,
  lt,
  ne,
  or,
  sql,
} from "drizzle-orm";
import type { AppDb } from "../db/client";
import {
  branches,
  customers,
  makeupJobFees,
  makeupJobSessions,
  makeupJobs,
  staff,
  staffBranches,
} from "../db/schema";
import type { ActorContext } from "../auth/types";
import {
  assertBranchAccess,
  assertPermission,
  getBranchScope,
  hasPermission,
} from "../auth/permissions";
import { NotFoundError, ValidationError } from "../errors";
import { writeAudit } from "../audit";
import { customerScopeConditions } from "./customer-service";

export const MAKEUP_JOB_STATUSES = [
  { value: "booked", label: "Đã nhận" },
  { value: "done", label: "Hoàn thành" },
  { value: "cancelled", label: "Đã hủy" },
] as const;

export const MAKEUP_JOB_STATUS_LABELS: Record<string, string> =
  Object.fromEntries(
    MAKEUP_JOB_STATUSES.map((item) => [item.value, item.label]),
  );

export const MAKEUP_SESSION_LABELS = [
  "Đám hỏi",
  "Rước dâu",
  "Tiệc tối",
  "Chụp cưới",
  "Sự kiện",
];

const DEFAULT_FEE_LABELS = ["Đi sớm", "Dặm phấn", "Làm tóc", "Di chuyển xa"];
const MAX_SESSIONS = 10;
const MAX_FEES = 20;
const MAX_SESSION_MINUTES = 24 * 60;

export type MakeupJobSessionInput = {
  label: string;
  startAt: Date;
  durationMinutes: number;
  location?: string;
  artistId?: string;
};

export type MakeupJobFeeInput = { label: string; amount: number };

export type MakeupJobInput = {
  branchId: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  basePrice: number;
  deposit: number;
  notes?: string;
  sessions: MakeupJobSessionInput[];
  fees: MakeupJobFeeInput[];
};

export type MakeupJobSessionView = {
  id: string;
  label: string;
  startAt: Date;
  endAt: Date;
  location: string | null;
  artistId: string | null;
  artistName: string | null;
};

export type MakeupJobView = {
  id: string;
  code: string;
  branchId: string;
  branchName: string;
  customerId: string | null;
  customerName: string;
  customerPhone: string | null;
  status: string;
  basePrice: number;
  deposit: number;
  feeTotal: number;
  totalAmount: number;
  balance: number;
  notes: string | null;
  firstSessionAt: Date | null;
  sessions: MakeupJobSessionView[];
  fees: MakeupJobFeeInput[];
};

export type MakeupFeePreset = { label: string; amount: number };
export type MakeupArtistOption = {
  id: string;
  name: string;
  branchIds: string[];
};

function jobScopeConditions(actor: ActorContext) {
  const scope = getBranchScope(actor);
  const conditions = [eq(makeupJobs.tenantId, actor.tenantId)];
  if (scope.mode === "branch")
    conditions.push(eq(makeupJobs.branchId, scope.branchId));
  if (scope.mode === "none")
    conditions.push(eq(makeupJobs.id, "__scope_none__"));
  return conditions;
}

function nextJobCode(db: AppDb, tenantId: string): string {
  const rows = db
    .select({ code: makeupJobs.code })
    .from(makeupJobs)
    .where(eq(makeupJobs.tenantId, tenantId))
    .all();
  const max = rows.reduce((highest, row) => {
    const value = Number.parseInt(row.code.replace(/^MK-/, ""), 10);
    return Number.isFinite(value) && value > highest ? value : highest;
  }, 0);
  return `MK-${String(max + 1).padStart(4, "0")}`;
}

function isMoney(value: number): boolean {
  return Number.isInteger(value) && value >= 0;
}

function canPickCustomers(actor: ActorContext): boolean {
  return (
    hasPermission(actor.permissions, "customers.view") &&
    getBranchScope(actor).mode !== "none"
  );
}

export function makeupJobTotal(
  basePrice: number,
  fees: MakeupJobFeeInput[],
): number {
  return basePrice + fees.reduce((sum, fee) => sum + fee.amount, 0);
}

type NormalizedSession = {
  label: string;
  startAt: Date;
  endAt: Date;
  location: string | null;
  artistId: string | null;
};

function normalizeSessions(
  sessions: MakeupJobSessionInput[],
): NormalizedSession[] {
  if (sessions.length === 0)
    throw new ValidationError("Thêm ít nhất một buổi makeup.");
  if (sessions.length > MAX_SESSIONS) {
    throw new ValidationError(`Mỗi job tối đa ${MAX_SESSIONS} buổi.`);
  }
  const normalized = sessions.map((session) => {
    const label = session.label.trim();
    if (!label) throw new ValidationError("Nhập tên cho từng buổi.");
    if (label.length > 80)
      throw new ValidationError("Tên buổi tối đa 80 ký tự.");
    if (
      !(session.startAt instanceof Date) ||
      Number.isNaN(session.startAt.getTime())
    ) {
      throw new ValidationError(`Chọn giờ bắt đầu cho buổi ${label}.`);
    }
    if (
      !Number.isInteger(session.durationMinutes) ||
      session.durationMinutes < 15 ||
      session.durationMinutes > MAX_SESSION_MINUTES
    ) {
      throw new ValidationError(
        `Thời lượng buổi ${label} phải từ 15 phút đến 24 giờ.`,
      );
    }
    const location = session.location?.trim() || null;
    if (location && location.length > 200)
      throw new ValidationError("Địa điểm tối đa 200 ký tự.");
    return {
      label,
      startAt: session.startAt,
      endAt: new Date(
        session.startAt.getTime() + session.durationMinutes * 60_000,
      ),
      location,
      artistId: session.artistId || null,
    };
  });
  normalized.sort(
    (left, right) => left.startAt.getTime() - right.startAt.getTime(),
  );

  // One artist cannot work two sessions of the same job at once.
  for (let index = 0; index < normalized.length; index += 1) {
    for (let other = index + 1; other < normalized.length; other += 1) {
      const a = normalized[index];
      const b = normalized[other];
      if (
        a.artistId &&
        a.artistId === b.artistId &&
        a.startAt < b.endAt &&
        b.startAt < a.endAt
      ) {
        throw new ValidationError(
          `Buổi ${a.label} và ${b.label} trùng giờ cho cùng một thợ.`,
        );
      }
    }
  }
  return normalized;
}

function normalizeFees(fees: MakeupJobFeeInput[]): MakeupJobFeeInput[] {
  if (fees.length > MAX_FEES)
    throw new ValidationError(`Mỗi job tối đa ${MAX_FEES} phụ phí.`);
  return fees.map((fee) => {
    const label = fee.label.trim();
    if (!label) throw new ValidationError("Nhập tên cho từng phụ phí.");
    if (label.length > 80)
      throw new ValidationError("Tên phụ phí tối đa 80 ký tự.");
    if (!isMoney(fee.amount))
      throw new ValidationError(`Số tiền phụ phí ${label} không hợp lệ.`);
    return { label, amount: fee.amount };
  });
}

/** Sessions of other booked jobs that overlap the given artist's time. */
function findArtistConflict(
  db: AppDb,
  tenantId: string,
  session: NormalizedSession,
): { code: string; label: string; branchId: string } | undefined {
  if (!session.artistId) return undefined;
  return db
    .select({
      code: makeupJobs.code,
      label: makeupJobSessions.label,
      branchId: makeupJobs.branchId,
    })
    .from(makeupJobSessions)
    .innerJoin(makeupJobs, eq(makeupJobSessions.jobId, makeupJobs.id))
    .where(
      and(
        eq(makeupJobSessions.tenantId, tenantId),
        eq(makeupJobSessions.artistId, session.artistId),
        eq(makeupJobs.status, "booked"),
        lt(makeupJobSessions.startAt, session.endAt),
        gt(makeupJobSessions.endAt, session.startAt),
      ),
    )
    .get();
}

export function createMakeupJob(
  db: AppDb,
  actor: ActorContext,
  input: MakeupJobInput,
): string {
  assertPermission(actor, "schedule.manage");
  assertBranchAccess(actor, input.branchId);

  if (!isMoney(input.basePrice))
    throw new ValidationError("Giá gói không hợp lệ.");
  if (!isMoney(input.deposit))
    throw new ValidationError("Tiền cọc không hợp lệ.");
  const sessions = normalizeSessions(input.sessions);
  const fees = normalizeFees(input.fees);
  const total = makeupJobTotal(input.basePrice, fees);
  if (input.deposit > total) {
    throw new ValidationError("Tiền cọc không được lớn hơn tổng tiền của job.");
  }

  let customerId: string | null = null;
  let customerName = input.customerName?.trim() ?? "";
  let customerPhone = input.customerPhone?.trim() || null;
  if (input.customerId) {
    // Only customers the actor may already see can be attached to a job.
    const customer = !canPickCustomers(actor)
      ? undefined
      : db
          .select({
            id: customers.id,
            name: customers.name,
            phone: customers.phone,
          })
          .from(customers)
          .where(
            and(
              ...customerScopeConditions(actor),
              eq(customers.id, input.customerId),
            ),
          )
          .get();
    if (!customer) throw new NotFoundError("Không tìm thấy khách hàng.");
    customerId = customer.id;
    customerName = customerName || customer.name;
    customerPhone = customerPhone ?? customer.phone;
  }
  if (!customerName) throw new ValidationError("Nhập tên khách.");

  const id = crypto.randomUUID();
  db.transaction(
    (tx) => {
      const txDb = tx as unknown as AppDb;
      const artistIds = [
        ...new Set(sessions.flatMap((s) => (s.artistId ? [s.artistId] : []))),
      ];
      if (artistIds.length > 0) {
        const artists = tx
          .select({ id: staff.id })
          .from(staff)
          .innerJoin(staffBranches, eq(staffBranches.staffId, staff.id))
          .where(
            and(
              eq(staff.tenantId, actor.tenantId),
              eq(staff.active, true),
              isNull(staff.archivedAt),
              eq(staffBranches.branchId, input.branchId),
              inArray(staff.id, artistIds),
            ),
          )
          .all();
        if (
          new Set(artists.map((artist) => artist.id)).size !== artistIds.length
        ) {
          throw new ValidationError(
            "Thợ được phân công không thuộc chi nhánh của job.",
          );
        }
      }
      for (const session of sessions) {
        const conflict = findArtistConflict(txDb, actor.tenantId, session);
        if (conflict && conflict.branchId !== input.branchId) {
          // Do not reveal another branch's booking to this branch's staff.
          throw new ValidationError(
            `Trùng lịch thợ: buổi ${session.label} trùng với một job ở chi nhánh khác.`,
          );
        }
        if (conflict) {
          throw new ValidationError(
            `Trùng lịch thợ: buổi ${session.label} trùng với ${conflict.label} của job ${conflict.code}.`,
          );
        }
      }

      tx.insert(makeupJobs)
        .values({
          id,
          tenantId: actor.tenantId,
          branchId: input.branchId,
          code: nextJobCode(txDb, actor.tenantId),
          customerId,
          customerName,
          customerPhone,
          status: "booked",
          basePrice: input.basePrice,
          deposit: input.deposit,
          notes: input.notes?.trim() || null,
          createdBy: actor.staffId,
        })
        .run();
      sessions.forEach((session, position) => {
        tx.insert(makeupJobSessions)
          .values({
            id: crypto.randomUUID(),
            tenantId: actor.tenantId,
            jobId: id,
            label: session.label,
            startAt: session.startAt,
            endAt: session.endAt,
            location: session.location,
            artistId: session.artistId,
            position,
          })
          .run();
      });
      for (const fee of fees) {
        tx.insert(makeupJobFees)
          .values({
            id: crypto.randomUUID(),
            tenantId: actor.tenantId,
            jobId: id,
            label: fee.label,
            amount: fee.amount,
          })
          .run();
      }
      writeAudit(txDb, {
        tenantId: actor.tenantId,
        actorId: actor.staffId,
        branchId: input.branchId,
        action: "makeup_job.create",
        entity: "makeup_job",
        entityId: id,
        metadata: { sessions: sessions.length, total },
      });
    },
    { behavior: "immediate" },
  );
  return id;
}

function setJobStatus(
  db: AppDb,
  actor: ActorContext,
  jobId: string,
  status: "done" | "cancelled",
): void {
  assertPermission(actor, "schedule.manage");
  const job = db
    .select()
    .from(makeupJobs)
    .where(
      and(eq(makeupJobs.id, jobId), eq(makeupJobs.tenantId, actor.tenantId)),
    )
    .get();
  if (!job) throw new NotFoundError("Không tìm thấy job makeup.");
  assertBranchAccess(actor, job.branchId);

  const updated = db
    .update(makeupJobs)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(makeupJobs.id, job.id), eq(makeupJobs.status, "booked")))
    .run();
  if (updated.changes !== 1) {
    throw new ValidationError(
      "Chỉ cập nhật được job đang ở trạng thái Đã nhận.",
    );
  }
  writeAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.staffId,
    branchId: job.branchId,
    action: status === "done" ? "makeup_job.complete" : "makeup_job.cancel",
    entity: "makeup_job",
    entityId: job.id,
  });
}

export function completeMakeupJob(
  db: AppDb,
  actor: ActorContext,
  jobId: string,
): void {
  setJobStatus(db, actor, jobId, "done");
}

export function cancelMakeupJob(
  db: AppDb,
  actor: ActorContext,
  jobId: string,
): void {
  setJobStatus(db, actor, jobId, "cancelled");
}

export function listMakeupJobs(
  db: AppDb,
  actor: ActorContext,
  filters: { q?: string; status?: string } = {},
): MakeupJobView[] {
  assertPermission(actor, "schedule.view");
  const conditions = jobScopeConditions(actor);
  if (filters.status && filters.status in MAKEUP_JOB_STATUS_LABELS) {
    conditions.push(eq(makeupJobs.status, filters.status));
  }
  const q = filters.q?.trim();
  if (q) {
    const pattern = `%${q.replace(/[%_]/g, "")}%`;
    conditions.push(
      or(
        like(makeupJobs.code, pattern),
        like(makeupJobs.customerName, pattern),
        like(makeupJobs.customerPhone, pattern),
      )!,
    );
  }

  const rows = db
    .select({ job: makeupJobs, branchName: branches.name })
    .from(makeupJobs)
    .innerJoin(branches, eq(makeupJobs.branchId, branches.id))
    .where(and(...conditions))
    // Open jobs are never pushed out of the list by newer finished ones.
    .orderBy(
      sql`case when ${makeupJobs.status} = 'booked' then 0 else 1 end`,
      desc(makeupJobs.createdAt),
    )
    .limit(200)
    .all();
  if (rows.length === 0) return [];
  const jobIds = rows.map((row) => row.job.id);

  const sessionRows = db
    .select({
      id: makeupJobSessions.id,
      jobId: makeupJobSessions.jobId,
      label: makeupJobSessions.label,
      startAt: makeupJobSessions.startAt,
      endAt: makeupJobSessions.endAt,
      location: makeupJobSessions.location,
      artistId: makeupJobSessions.artistId,
      artistName: staff.name,
    })
    .from(makeupJobSessions)
    .leftJoin(staff, eq(makeupJobSessions.artistId, staff.id))
    .where(
      and(
        eq(makeupJobSessions.tenantId, actor.tenantId),
        inArray(makeupJobSessions.jobId, jobIds),
      ),
    )
    .orderBy(asc(makeupJobSessions.startAt))
    .all();
  const feeRows = db
    .select()
    .from(makeupJobFees)
    .where(
      and(
        eq(makeupJobFees.tenantId, actor.tenantId),
        inArray(makeupJobFees.jobId, jobIds),
      ),
    )
    .orderBy(asc(makeupJobFees.createdAt))
    .all();

  const views = rows.map(({ job, branchName }) => {
    const sessions = sessionRows
      .filter((session) => session.jobId === job.id)
      .map((session) => ({
        id: session.id,
        label: session.label,
        startAt: session.startAt,
        endAt: session.endAt,
        location: session.location,
        artistId: session.artistId,
        artistName: session.artistName,
      }));
    const fees = feeRows
      .filter((fee) => fee.jobId === job.id)
      .map((fee) => ({ label: fee.label, amount: fee.amount }));
    const totalAmount = makeupJobTotal(job.basePrice, fees);
    return {
      id: job.id,
      code: job.code,
      branchId: job.branchId,
      branchName,
      customerId: job.customerId,
      customerName: job.customerName,
      customerPhone: job.customerPhone,
      status: job.status,
      basePrice: job.basePrice,
      deposit: job.deposit,
      feeTotal: totalAmount - job.basePrice,
      totalAmount,
      balance: totalAmount - job.deposit,
      notes: job.notes,
      firstSessionAt: sessions[0]?.startAt ?? null,
      sessions,
      fees,
    };
  });
  // Open jobs first, soonest session on top.
  return views.sort((left, right) => {
    const leftOpen = left.status === "booked" ? 0 : 1;
    const rightOpen = right.status === "booked" ? 0 : 1;
    if (leftOpen !== rightOpen) return leftOpen - rightOpen;
    const leftTime = left.firstSessionAt?.getTime() ?? 0;
    const rightTime = right.firstSessionAt?.getTime() ?? 0;
    return leftOpen === 0 ? leftTime - rightTime : rightTime - leftTime;
  });
}

/** Default surcharges plus the amount last charged for each label in this studio. */
export function listMakeupFeePresets(
  db: AppDb,
  actor: ActorContext,
): MakeupFeePreset[] {
  assertPermission(actor, "schedule.view");
  const rows = db
    .select({ label: makeupJobFees.label, amount: makeupJobFees.amount })
    .from(makeupJobFees)
    .innerJoin(makeupJobs, eq(makeupJobFees.jobId, makeupJobs.id))
    .where(
      and(
        eq(makeupJobFees.tenantId, actor.tenantId),
        ne(makeupJobs.status, "cancelled"),
      ),
    )
    .orderBy(desc(makeupJobFees.createdAt))
    .limit(500)
    .all();
  const presets = new Map<string, MakeupFeePreset>();
  for (const row of rows) {
    const key = row.label.toLocaleLowerCase("vi");
    if (!presets.has(key))
      presets.set(key, { label: row.label, amount: row.amount });
  }
  // Defaults always stay available; only the studio's own labels are capped.
  const defaultKeys = new Set(
    DEFAULT_FEE_LABELS.map((label) => label.toLocaleLowerCase("vi")),
  );
  const custom = [...presets.entries()]
    .filter(([key]) => !defaultKeys.has(key))
    .slice(0, 12)
    .map(([, preset]) => preset);
  const defaults = DEFAULT_FEE_LABELS.map(
    (label) =>
      presets.get(label.toLocaleLowerCase("vi")) ?? { label, amount: 0 },
  );
  return [...defaults, ...custom];
}

export function listMakeupArtistOptions(
  db: AppDb,
  actor: ActorContext,
): MakeupArtistOption[] {
  assertPermission(actor, "schedule.view");
  const branchIds = actor.branches.map((branch) => branch.id);
  if (branchIds.length === 0) return [];
  const rows = db
    .select({
      id: staff.id,
      name: staff.name,
      branchId: staffBranches.branchId,
    })
    .from(staff)
    .innerJoin(staffBranches, eq(staffBranches.staffId, staff.id))
    .where(
      and(
        eq(staff.tenantId, actor.tenantId),
        eq(staff.active, true),
        isNull(staff.archivedAt),
        inArray(staffBranches.branchId, branchIds),
      ),
    )
    .orderBy(asc(staff.name))
    .all();
  const options = new Map<string, MakeupArtistOption>();
  for (const row of rows) {
    const option = options.get(row.id) ?? {
      id: row.id,
      name: row.name,
      branchIds: [],
    };
    option.branchIds.push(row.branchId);
    options.set(row.id, option);
  }
  return [...options.values()];
}
