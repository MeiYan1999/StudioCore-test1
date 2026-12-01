import { and, count, eq, isNull } from "drizzle-orm";
import type { AppDb } from "../db/client";
import { branches, staff, tenants } from "../db/schema";
import { ValidationError } from "../errors";
import {
  addBillingMonths,
  BUSINESS_TRIAL_MONTHS,
  BUSINESS_TRIAL_PLAN,
  resolvePlanKey,
  SUBSCRIPTION_PLANS,
  type PlanLimits,
} from "../subscription-plans";

export const PLAN_GRACE_DAYS = 7;

/** Expiry of a trial that starts at `from`. */
export function trialExpiryFrom(from: Date = new Date()): Date {
  return addBillingMonths(from, BUSINESS_TRIAL_MONTHS);
}
const PLAN_GRACE_MS = PLAN_GRACE_DAYS * 24 * 60 * 60 * 1000;

/** Unknown plan keys are not capped, so legacy tenants keep working. */
export function getPlanLimits(plan: string): PlanLimits {
  const key = resolvePlanKey(plan);
  return key ? SUBSCRIPTION_PLANS[key].limits : { branches: null, staff: null };
}

export function isPlanLapsed(planExpiresAt: Date | null, now: Date = new Date(), plan?: string): boolean {
  if (!planExpiresAt) return false;
  if (plan === BUSINESS_TRIAL_PLAN) return planExpiresAt <= now;
  return planExpiresAt.getTime() + PLAN_GRACE_MS < now.getTime();
}

/**
 * Blocks creating one more branch or staff member beyond the plan's cap.
 * Existing data above the cap is left alone.
 */
export function assertPlanAllowsNew(
  db: AppDb,
  tenantId: string,
  resource: "branches" | "staff",
): void {
  const tenant = db
    .select({ plan: tenants.plan })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .get();
  if (!tenant) return;
  const limit = getPlanLimits(tenant.plan)[resource];
  if (limit === null) return;

  const used =
    resource === "branches"
      ? db
          .select({ value: count() })
          .from(branches)
          .where(eq(branches.tenantId, tenantId))
          .get()
      : db
          .select({ value: count() })
          .from(staff)
          .where(and(eq(staff.tenantId, tenantId), isNull(staff.archivedAt)))
          .get();
  if ((used?.value ?? 0) >= limit) {
    throw new ValidationError(
      resource === "branches"
        ? `Gói hiện tại cho phép tối đa ${limit} chi nhánh. Hãy nâng cấp gói để thêm chi nhánh.`
        : `Gói hiện tại cho phép tối đa ${limit} nhân sự. Hãy nâng cấp gói để thêm nhân sự.`,
    );
  }
}
