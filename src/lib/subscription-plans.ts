export const BUSINESS_TRIAL_PLAN = "enterprise_trial";
export const BUSINESS_TRIAL_MONTHS = 6;
export const BUSINESS_TRIAL_NAME = `Dùng thử Doanh nghiệp ${BUSINESS_TRIAL_MONTHS} tháng`;
export const PAID_PLAN_KEYS = ["basic", "pro", "enterprise"] as const;
export type PaidPlanKey = (typeof PAID_PLAN_KEYS)[number];
export type SubscriptionPlanKey = PaidPlanKey | "trial" | typeof BUSINESS_TRIAL_PLAN;
export type BillingCycle = "monthly" | "yearly";
export type PlanLimits = { branches: number | null; staff: number | null };

function paidPlan(name: string, monthly: number, limits: PlanLimits, description: string, modules: { payroll: boolean; audit: boolean }) {
  return { name, monthly, yearly: monthly * 10, limits, description, modules };
}

const PAID_PLANS = {
  basic: paidPlan("Vận hành cơ bản", 399_000, { branches: 1, staff: 10 }, "Cho studio một chi nhánh muốn số hóa quy trình vận hành.", { payroll: false, audit: false }),
  pro: paidPlan("Chuyên nghiệp (Pro)", 499_000, { branches: 3, staff: 30 }, "Cho studio có nhiều chi nhánh và đội ngũ đang phát triển.", { payroll: true, audit: false }),
  enterprise: paidPlan("Doanh nghiệp", 699_000, { branches: null, staff: null }, "Cho chuỗi studio lớn, không giới hạn quy mô đội ngũ.", { payroll: true, audit: true }),
};

export const SUBSCRIPTION_PLANS = {
  ...PAID_PLANS,
  trial: { ...PAID_PLANS.enterprise, name: "Dùng thử", monthly: 0, yearly: 0, limits: { branches: 3, staff: 30 } },
  [BUSINESS_TRIAL_PLAN]: {
    ...PAID_PLANS.enterprise,
    name: BUSINESS_TRIAL_NAME,
    monthly: 0,
    yearly: 0,
    description: "Trải nghiệm tất cả tính năng Doanh nghiệp, không cần thẻ tín dụng.",
  },
};

export function resolvePlanKey(plan: string): SubscriptionPlanKey | undefined {
  const key = plan.trim().toLowerCase();
  if (key === "business") return "enterprise";
  return Object.hasOwn(SUBSCRIPTION_PLANS, key) ? (key as SubscriptionPlanKey) : undefined;
}

export function isPaidPlan(key: unknown): key is PaidPlanKey {
  return PAID_PLAN_KEYS.some((plan) => plan === key);
}

export function isTrialPlan(plan: string): boolean {
  const key = resolvePlanKey(plan);
  return key === "trial" || key === BUSINESS_TRIAL_PLAN;
}

export function planName(plan: string): string {
  const key = resolvePlanKey(plan);
  return key ? SUBSCRIPTION_PLANS[key].name : plan;
}

const INCLUDED_MODULES = [
  "CRM, đơn hàng, lịch chụp, thu chi & công nợ",
  "Hợp đồng, kho trang phục & hoa hồng",
  "PhotoShare, lọc ảnh theo mã & báo cáo",
];

export const MODULE_NAMES = { payroll: "Bảng lương", audit: "Nhật ký hoạt động" };

export function hasPlanModule(plan: string, module: keyof typeof MODULE_NAMES): boolean {
  const key = resolvePlanKey(plan);
  return !key || SUBSCRIPTION_PLANS[key].modules[module];
}

export function planFeatures(key: SubscriptionPlanKey): string[] {
  return [
    ...planCapacity(key),
    ...INCLUDED_MODULES,
    ...Object.entries(MODULE_NAMES)
      .filter(([module]) => hasPlanModule(key, module as keyof typeof MODULE_NAMES))
      .map(([, name]) => name),
  ];
}

export function planCapacity(key: SubscriptionPlanKey) {
  const { branches, staff } = SUBSCRIPTION_PLANS[key].limits;
  return [
    branches === null ? "Không giới hạn chi nhánh" : `Tối đa ${branches} chi nhánh`,
    staff === null ? "Không giới hạn nhân sự" : `Tối đa ${staff} nhân sự`,
  ];
}

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

export function addBillingMonths(from: Date, months: number): Date {
  const result = new Date(from.getTime() + VIETNAM_OFFSET_MS);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const endOfMonth = new Date(result);
  endOfMonth.setUTCMonth(endOfMonth.getUTCMonth() + 1, 0);
  result.setUTCDate(Math.min(day, endOfMonth.getUTCDate()));
  return new Date(result.getTime() - VIETNAM_OFFSET_MS);
}
