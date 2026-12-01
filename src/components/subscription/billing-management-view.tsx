"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  History,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatVnd } from "@/lib/utils";
import { DateTimeText } from "@/components/shared/date-time";
import { createSubscriptionInvoiceAction } from "@/lib/actions/subscription-actions";
import type { platformSubscriptions } from "@/lib/db/schema";
import { VIETNAM_TIME_ZONE } from "@/lib/scheduling/time";
import { SubscriptionCheckoutModal } from "./subscription-checkout-modal";
import type { CreateSubscriptionResult } from "@/lib/services/subscription-service";
import {
  PAID_PLAN_KEYS,
  planFeatures,
  planName,
  SUBSCRIPTION_PLANS,
  type BillingCycle,
  type PaidPlanKey,
} from "@/lib/subscription-plans";

interface BillingManagementViewProps {
  currentPlanData: {
    tenant: {
      id: string;
      name: string;
      plan: string;
      planExpiresAt: Date | null;
      status: string;
    };
    planName: string;
    isTrial: boolean;
    isLapsed: boolean;
    nowMs: number;
  };
  subscriptionHistory: (typeof platformSubscriptions.$inferSelect)[];
  canPurchase: boolean;
  initialPlan?: PaidPlanKey;
  initialCycle: BillingCycle;
}

export function BillingManagementView({
  currentPlanData,
  subscriptionHistory,
  canPurchase,
  initialPlan,
  initialCycle,
}: BillingManagementViewProps) {
  const router = useRouter();
  const [billingCycle, setBillingCycle] = useState(initialCycle);
  const [checkoutData, setCheckoutData] = useState<CreateSubscriptionResult | null>(null);
  const [isCreating, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const { nowMs } = currentPlanData;

  const handleSelectPlan = (planKey: PaidPlanKey) => {
    setErrorMsg(null);
    startTransition(async () => {
      try {
        const res = await createSubscriptionInvoiceAction(planKey, billingCycle);
        if (res.success && res.data) {
          setCheckoutData(res.data);
          router.refresh();
        } else {
          setErrorMsg(res.error || "Không thể tạo mã thanh toán.");
        }
      } catch (err) {
        setErrorMsg((err as Error)?.message || "Lỗi hệ thống.");
      }
    });
  };

  const daysRemaining = currentPlanData.tenant.planExpiresAt
    ? Math.max(
        0,
        Math.ceil(
          (currentPlanData.tenant.planExpiresAt.getTime() - nowMs) /
            (1000 * 60 * 60 * 24),
        ),
      )
    : null;

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/manage/settings"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Cài đặt
          </Link>
          <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Quản lý gói cước &amp; Dịch vụ
          </h1>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Card 1: Gói cước hiện tại của Studio */}
      <div className="rounded-2xl border border-blue-200/80 bg-gradient-to-r from-blue-50/60 via-indigo-50/40 to-white p-6 shadow-xs dark:border-blue-900/50 dark:from-blue-950/30 dark:via-slate-900 dark:to-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Gói dịch vụ đang kích hoạt
            </span>
            <div className="flex items-center gap-2.5">
              <h2 className="text-2xl font-black text-slate-900 dark:text-slate-100">
                {currentPlanData.planName}
              </h2>
              <Badge tone={currentPlanData.isLapsed || daysRemaining === 0 || currentPlanData.isTrial ? "warning" : "success"}>
                {currentPlanData.isLapsed ? "Hết hạn · Chỉ xem" : daysRemaining === 0 ? "Đã hết hạn" : currentPlanData.isTrial ? "Dùng thử" : "Đang hoạt động"}
              </Badge>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Studio: <strong>{currentPlanData.tenant.name}</strong>
            </p>
          </div>

          <div className="rounded-xl bg-white/80 dark:bg-slate-800/80 p-3.5 border border-slate-200/70 dark:border-slate-700/70 text-right min-w-44">
            <span className="text-xs text-slate-500">Thời hạn sử dụng</span>
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              {currentPlanData.tenant.planExpiresAt
                ? currentPlanData.tenant.planExpiresAt.toLocaleDateString("vi-VN", { timeZone: VIETNAM_TIME_ZONE })
                : "Không giới hạn"}
            </p>
            {daysRemaining !== null && daysRemaining > 0 && (
              <span className="inline-block mt-1 text-xs font-medium text-amber-600 dark:text-amber-400">
                (Còn {daysRemaining} ngày)
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Card 2: Chọn gói cước nâng cấp / gia hạn */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Bảng giá nâng cấp & gia hạn
            </h3>
            <p className="text-xs text-slate-500">
              Gói mới áp dụng ngay khi thanh toán. Thời hạn trả phí còn lại được cộng dồn;
              thời gian dùng thử không chuyển sang gói trả phí. Dữ liệu hiện có không bị xóa.
            </p>
          </div>

          {/* Billing Cycle Switcher */}
          <div className="inline-flex rounded-full border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-800">
            <button
              type="button"
              aria-pressed={billingCycle === "monthly"}
              disabled={isCreating}
              onClick={() => setBillingCycle("monthly")}
              className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-all ${
                billingCycle === "monthly"
                  ? "bg-white text-blue-600 shadow-xs dark:bg-slate-900 dark:text-blue-400"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
              }`}
            >
              Theo tháng
            </button>
            <button
              type="button"
              aria-pressed={billingCycle === "yearly"}
              disabled={isCreating}
              onClick={() => setBillingCycle("yearly")}
              className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-all flex items-center gap-1 ${
                billingCycle === "yearly"
                  ? "bg-white text-blue-600 shadow-xs dark:bg-slate-900 dark:text-blue-400"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
              }`}
            >
              Theo năm
              <span className="rounded-full bg-emerald-100 px-1.5 py-0.2 text-[10px] text-emerald-700 font-bold">
                -2 tháng
              </span>
            </button>
          </div>
        </div>

        {/* 3 Paid Plans Grid */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {PAID_PLAN_KEYS.map((key) => {
            const plan = SUBSCRIPTION_PLANS[key];
            const highlighted = key === (initialPlan ?? "pro");
            return (
              <div
                key={key}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs dark:bg-slate-900 ${highlighted ? "border-2 border-blue-600" : "border-slate-200/90 dark:border-slate-800"}`}
              >
                <div className="space-y-3">
                  <h4 className="text-base font-bold">{plan.name}</h4>
                  <p className="min-h-8 text-xs text-slate-500">{plan.description}</p>
                  <p>
                    <strong className="text-2xl font-black">{formatVnd(plan[billingCycle])}</strong>
                    <span className="ml-1 text-xs text-slate-500">/{billingCycle === "yearly" ? "năm" : "tháng"}</span>
                  </p>
                  <ul className="space-y-2 pt-2 text-xs text-slate-600 dark:text-slate-300">
                    {planFeatures(key).map((item) => (
                      <li key={item} className="flex items-center gap-2">
                        <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
                {canPurchase && (
                  <Button
                    type="button"
                    variant={highlighted ? "primary" : "outline"}
                    onClick={() => handleSelectPlan(key)}
                    disabled={isCreating}
                    className="mt-6 w-full"
                  >
                    {isCreating && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                    Chọn gói {plan.name}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Card 3: Lịch sử nạp / thanh toán gói */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <History className="h-4 w-4 text-slate-500" />
          Lịch sử giao dịch gói cước
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Nhật ký các lần thanh toán và gia hạn dịch vụ của studio.
        </p>

        {subscriptionHistory.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Chưa có giao dịch thanh toán gói cước nào.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 pr-4 font-semibold">Mã chuyển khoản</th>
                  <th className="py-2.5 pr-4 font-semibold">Gói cước</th>
                  <th className="py-2.5 pr-4 font-semibold">Chu kỳ</th>
                  <th className="py-2.5 pr-4 font-semibold">Số tiền</th>
                  <th className="py-2.5 pr-4 font-semibold">Trạng thái</th>
                  <th className="py-2.5 font-semibold">Thời gian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {subscriptionHistory.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-850">
                    <td className="py-3 pr-4 font-mono font-bold text-blue-600 dark:text-blue-400">
                      {sub.transferCode ?? sub.code}
                      {sub.transactionRef && <div className="font-normal text-muted-foreground">Tham chiếu: {sub.transactionRef}</div>}
                    </td>
                    <td className="py-3 pr-4 font-semibold text-slate-800 dark:text-slate-200 uppercase">
                      {planName(sub.plan)}
                    </td>
                    <td className="py-3 pr-4 text-slate-500">
                      {sub.gateway === "manual_admin"
                        ? "Thủ công"
                        : sub.billingCycle === "yearly" ? "1 năm" : "1 tháng"}
                    </td>
                    <td className="py-3 pr-4 font-bold text-slate-900 dark:text-slate-100">
                      {formatVnd(sub.receivedAmount ?? sub.amount)}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge tone={sub.status === "completed" ? "success" : "warning"}>
                        {sub.status === "completed" ? "Đã kích hoạt" : sub.status === "review_required" ? "Chờ đối soát" : sub.expiresAt.getTime() <= nowMs ? "Mã hết hạn" : "Đang chờ"}
                      </Badge>
                    </td>
                    <td className="py-3 text-slate-500">
                      <DateTimeText value={sub.paidAt ?? sub.createdAt} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* POPUP THANH TOÁN VIETQR NẾU ĐANG CÓ HÓA ĐƠN ĐƯỢC CHỌN */}
      {checkoutData && (
        <SubscriptionCheckoutModal
          data={checkoutData}
          onClose={() => setCheckoutData(null)}
          onSuccess={router.refresh}
        />
      )}
    </div>
  );
}
