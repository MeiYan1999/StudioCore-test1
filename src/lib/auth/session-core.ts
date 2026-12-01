import { and, asc, eq, gt, gte, isNull } from "drizzle-orm";
import { SignJWT, jwtVerify } from "jose";
import { PASSWORD_CHANGED } from "../audit";
import { getEnv } from "../env";
import type { AppDb } from "../db/client";
import { activityLogs, branches, rolePermissions, sessions, staff, staffBranches, tenants } from "../db/schema";
import { isSharedDemoStaff } from "../demo-accounts";
import type { ActorBranch, ActorContext } from "./types";
import { isViewPermission, PERMISSIONS, resolveRolePermissions, type Permission, type Role } from "./roles";
import { AuthorizationError } from "../errors";
import { isPlanLapsed } from "../services/plan-limits";
import { hasPlanModule } from "../subscription-plans";

export const RECOVERED_SESSION_USER_AGENT = "self-healed";

const PAYROLL_PERMISSIONS: ReadonlySet<Permission> = new Set([
  "payroll.view", "payroll.manage", "luong.xem", "luong.duyet", "luong.caidat",
]);
const AUDIT_PERMISSIONS: ReadonlySet<Permission> = new Set(["audit.view", "nhatky.xem"]);

function getSecret(): Uint8Array {
  return new TextEncoder().encode(getEnv().AUTH_SECRET);
}

export async function signSessionToken(
  sessionId: string,
  expiresAt: Date,
  extra?: { staffId?: string; tenantId?: string; issuedAtMs?: number },
): Promise<string> {
  const payload: Record<string, unknown> = { sid: sessionId };
  if (extra?.staffId) payload.uid = extra.staffId;
  if (extra?.tenantId) payload.tid = extra.tenantId;
  if (extra?.issuedAtMs !== undefined) payload.iatMs = extra.issuedAtMs;

  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(getSecret());
}

export async function verifySessionToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    return typeof payload.sid === "string" ? payload.sid : null;
  } catch {
    return null;
  }
}

export type SessionTokenPayload = {
  sessionId: string;
  staffId?: string;
  tenantId?: string;
  issuedAtMs?: number;
};

export async function decodeSessionToken(token: string): Promise<SessionTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (typeof payload.sid !== "string") return null;
    return {
      sessionId: payload.sid,
      staffId: typeof payload.uid === "string" ? payload.uid : undefined,
      tenantId: typeof payload.tid === "string" ? payload.tid : undefined,
      issuedAtMs: typeof payload.iatMs === "number"
        ? payload.iatMs
        : payload.iat === undefined ? undefined : payload.iat * 1000,
    };
  } catch {
    return null;
  }
}

export type SessionCreation = {
  sessionId: string;
  token: string;
  expiresAt: Date;
};

export async function createSession(
  db: AppDb,
  input: {
    tenantId: string;
    staffId: string;
    activeBranchId: string | null;
    ip: string;
    userAgent: string;
    readOnly?: boolean;
    ttlMinutes?: number;
  },
): Promise<SessionCreation> {
  const ttlMinutes = input.ttlMinutes ?? getEnv().SESSION_TTL_HOURS * 60;
  const sessionId = crypto.randomUUID();
  const issuedAtMs = Date.now();
  const expiresAt = new Date(issuedAtMs + ttlMinutes * 60 * 1000);

  db.insert(sessions)
    .values({
      id: sessionId,
      tenantId: input.tenantId,
      staffId: input.staffId,
      activeBranchId: input.activeBranchId,
      ip: input.ip,
      userAgent: input.userAgent,
      expiresAt,
      readOnly: input.readOnly ?? false,
    })
    .run();

  const token = await signSessionToken(sessionId, expiresAt, input.readOnly ? undefined : {
    staffId: input.staffId,
    tenantId: input.tenantId,
    issuedAtMs,
  });

  return { sessionId, token, expiresAt };
}

export function getAllowedBranches(
  db: AppDb,
  staffId: string,
  tenantId: string,
  role: Role,
): ActorBranch[] {
  if (role === "owner") {
    return db
      .select({ id: branches.id, name: branches.name })
      .from(branches)
      .where(and(eq(branches.tenantId, tenantId), eq(branches.status, "active")))
      .orderBy(asc(branches.name))
      .all();
  }

  return db
    .select({ id: branches.id, name: branches.name })
    .from(staffBranches)
    .innerJoin(branches, eq(staffBranches.branchId, branches.id))
    .where(
      and(
        eq(staffBranches.staffId, staffId),
        eq(staffBranches.tenantId, tenantId),
        eq(branches.status, "active"),
      ),
    )
    .orderBy(asc(branches.name))
    .all();
}

export async function getActorFromToken(
  db: AppDb,
  token: string,
): Promise<ActorContext | null> {
  const decoded = await decodeSessionToken(token);
  if (!decoded) {
    return null;
  }
  const sessionId = decoded.sessionId;

  let row = db
    .select({
      session: sessions,
      staff,
      tenant: tenants,
    })
    .from(sessions)
    .innerJoin(staff, eq(sessions.staffId, staff.id))
    .innerJoin(tenants, eq(sessions.tenantId, tenants.id))
    .where(
      and(
        eq(sessions.id, sessionId),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, new Date()),
      ),
    )
    .get();

  // Tự động khôi phục session nếu container vừa khởi động lại nhưng SQLite chưa kịp sync session
  if (!row && decoded.staffId && decoded.tenantId && decoded.issuedAtMs !== undefined) {
    // A backup may have the password change but not the original session row.
    const changedSinceIssue = db.select({ id: activityLogs.id }).from(activityLogs)
      .where(and(
        eq(activityLogs.tenantId, decoded.tenantId),
        eq(activityLogs.actorId, decoded.staffId),
        eq(activityLogs.action, PASSWORD_CHANGED),
        gte(activityLogs.createdAt, new Date(decoded.issuedAtMs)),
      ))
      .get();
    if (changedSinceIssue) return null;

    const staffRow = db.select().from(staff).where(and(
      eq(staff.id, decoded.staffId),
      eq(staff.tenantId, decoded.tenantId),
    )).get();
    const tenantRow = db.select().from(tenants).where(eq(tenants.id, decoded.tenantId)).get();
    if (staffRow && tenantRow && staffRow.active && !staffRow.archivedAt && tenantRow.status === "active") {
      try {
        db.insert(sessions)
          .values({
            id: sessionId,
            tenantId: decoded.tenantId,
            staffId: decoded.staffId,
            activeBranchId: null,
            ip: "0.0.0.0",
            userAgent: RECOVERED_SESSION_USER_AGENT,
            expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
            readOnly: false,
          })
          .onConflictDoNothing()
          .run();

        row = db
          .select({
            session: sessions,
            staff,
            tenant: tenants,
          })
          .from(sessions)
          .innerJoin(staff, eq(sessions.staffId, staff.id))
          .innerJoin(tenants, eq(sessions.tenantId, tenants.id))
          .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date())))
          .get();
      } catch {
        // bỏ qua
      }
    }
  }

  if (!row) {
    return null;
  }

  if (!row.staff.active || row.staff.archivedAt !== null || row.tenant.status !== "active") {
    return null;
  }

  const readOnly = row.session.readOnly;
  const rolePermissionList = readOnly
    ? []
    : resolveRolePermissions(db
        .select({ permission: rolePermissions.permission })
        .from(rolePermissions)
        .where(
          and(
            eq(rolePermissions.tenantId, row.tenant.id),
            eq(rolePermissions.role, row.staff.role),
          ),
        )
        .all()
        .map((item) => item.permission)
        .filter(
          (permission) =>
            permission !== "tenants.manage" || mayManagePlatform(row.staff.id, row.staff.role),
        ));
  const planLapsed =
    !readOnly &&
    row.staff.role !== "platform_admin" &&
    isPlanLapsed(row.tenant.planExpiresAt, undefined, row.tenant.plan);
  const sessionPermissions = readOnly
    ? PERMISSIONS.filter(isViewPermission)
    : planLapsed
      ? rolePermissionList.filter(isViewPermission)
      : rolePermissionList;
  const permissions = sessionPermissions.filter((permission) =>
    (!PAYROLL_PERMISSIONS.has(permission) || hasPlanModule(row.tenant.plan, "payroll")) &&
    (!AUDIT_PERMISSIONS.has(permission) || hasPlanModule(row.tenant.plan, "audit")),
  );

  const allowedBranches = getAllowedBranches(
    db,
    row.staff.id,
    row.tenant.id,
    row.staff.role,
  );

  let activeBranchId = row.session.activeBranchId;
  if (row.staff.role !== "owner") {
    if (!activeBranchId || !allowedBranches.some((branch) => branch.id === activeBranchId)) {
      activeBranchId = allowedBranches[0]?.id ?? null;
    }
  } else if (activeBranchId && !allowedBranches.some((branch) => branch.id === activeBranchId)) {
    activeBranchId = null;
  }

  return {
    sessionId: row.session.id,
    staffId: row.staff.id,
    tenantId: row.tenant.id,
    tenantName: row.tenant.name,
    tenantSlug: row.tenant.slug,
    tenantPlan: row.tenant.plan,
    staffName: row.staff.name,
    staffCode: row.staff.code,
    staffEmail: row.staff.email,
    role: row.staff.role,
    permissions,
    branches: allowedBranches,
    activeBranchId,
    readOnly,
    planLapsed,
    canRenewPlan: rolePermissionList.includes("settings.manage"),
    canChangePassword: Boolean(
      !readOnly && !isSharedDemoStaff(row.staff.id) &&
      row.session.userAgent !== RECOVERED_SESSION_USER_AGENT && row.staff.passwordHash,
    ),
  };
}

/**
 * Platform administration is tied to the platform_admin role, never to a stored
 * role permission a studio could edit. The shared demo platform account has a
 * published password, so it loses platform access in production.
 */
export function mayManagePlatform(staffId: string, role: string): boolean {
  if (role !== "platform_admin") return false;
  return !(process.env.NODE_ENV === "production" && isSharedDemoStaff(staffId));
}

export function revokeSessionById(db: AppDb, sessionId: string, tenantId: string): void {
  db.update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.id, sessionId), eq(sessions.tenantId, tenantId)))
    .run();
}

export function setActiveBranch(
  db: AppDb,
  actor: ActorContext,
  branchId: string | null,
): void {
  if (branchId === null) {
    if (actor.role !== "owner") {
      throw new AuthorizationError("Chỉ chủ studio được xem tất cả chi nhánh.");
    }
  } else if (!actor.branches.some((branch) => branch.id === branchId)) {
    throw new AuthorizationError("Bạn không được giao chi nhánh này.");
  }

  db.update(sessions)
    .set({ activeBranchId: branchId, lastSeenAt: new Date() })
    .where(and(eq(sessions.id, actor.sessionId), eq(sessions.tenantId, actor.tenantId)))
    .run();
}
