import Link from "next/link";
import {
  ArrowRight,
  Camera,
  Check,
  Layers3,
  PackageOpen,
  Settings2,
  Sparkles,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { hasPermission } from "@/lib/auth/permissions";
import { requireActor } from "@/lib/auth/session";
import {
  BUSINESS_MODES,
  type BusinessModeIconName,
} from "@/lib/business-modes";
import { getDb } from "@/lib/db/client";
import { getBusinessMode } from "@/lib/services/settings-service";
import { BUSINESS_TRIAL_MONTHS, BUSINESS_TRIAL_PLAN } from "@/lib/subscription-plans";
import { chooseBusinessModeAction } from "./actions";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Mô hình vận hành",
};

const MODE_ICONS: Record<BusinessModeIconName, LucideIcon> = {
  Camera,
  UserRound,
  Sparkles,
  PackageOpen,
  Layers3,
};

export default async function BusinessModePage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string; saved?: string }>;
}) {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "settings.manage")) {
    return (
      <ForbiddenState description="Chỉ người có quyền quản lý cấu hình mới được đổi mô hình vận hành." />
    );
  }

  const params = await searchParams;
  const mode = getBusinessMode(getDb(), actor.tenantId);
  const description =
    params.welcome === "1"
      ? `Chào mừng bạn đến với StudioCore! Chọn mô hình phù hợp để sắp xếp thanh công cụ theo nghiệp vụ của ${actor.tenantName}. Bạn có thể đổi lại bất cứ lúc nào mà không mất dữ liệu.`
      : `StudioCore sẽ sắp xếp thanh công cụ gọn gàng theo đúng nghiệp vụ của ${actor.tenantName}. Bạn có thể đổi lại bất cứ lúc nào mà không mất dữ liệu.`;

  return (
    <div className="space-y-6 pb-10">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Settings2 className="h-4 w-4" aria-hidden="true" />
        <Link href="/manage/settings" className="hover:text-foreground hover:underline">
          Cài đặt
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-foreground">Mô hình vận hành</span>
      </div>

      {params.saved === "1" ? (
        <Alert tone="success" className="mb-4">
          Đã cập nhật mô hình vận hành.
        </Alert>
      ) : null}
      {params.welcome === "1" && actor.tenantPlan === BUSINESS_TRIAL_PLAN ? (
        <Alert tone="success">
          Bạn được dùng thử miễn phí gói Doanh nghiệp trong {BUSINESS_TRIAL_MONTHS} tháng với đầy đủ tính năng.
          Khi hết hạn, studio chuyển sang chế độ chỉ xem. Bạn cần thanh toán để tiếp tục sử dụng;
          StudioCore không tự động trừ tiền.
        </Alert>
      ) : null}

      <header className="max-w-3xl">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Chào {actor.staffName}, bạn đang vận hành mô hình nào?
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
      </header>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3 xl:gap-4">
        {BUSINESS_MODES.map((businessMode) => {
          const Icon = MODE_ICONS[businessMode.icon];
          const active = businessMode.id === mode;
          return (
            <form
              key={businessMode.id}
              action={chooseBusinessModeAction}
              className="h-full"
            >
              <input type="hidden" name="mode" value={businessMode.id} />
              <article
                className={`flex h-full flex-col rounded-xl border bg-surface p-3 transition-colors sm:p-4 ${
                  active
                    ? "border-primary ring-1 ring-primary/20"
                    : "border-border hover:border-primary/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                      active
                        ? "bg-primary text-primary-foreground"
                        : "bg-accent text-accent-foreground"
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  {active ? <Badge tone="success">Đang dùng</Badge> : null}
                </div>
                <h2 className="mt-3 text-sm font-semibold leading-5 text-foreground sm:text-base">
                  {businessMode.label}
                </h2>
                <p className="mt-1.5 text-xs leading-5 text-muted-foreground sm:text-sm">
                  {businessMode.description}
                </p>
                <ul className="my-4 flex-1 space-y-2 border-t border-border pt-3">
                  {businessMode.features.map((feature) => (
                    <li
                      key={feature}
                      className="flex items-start gap-2 text-xs leading-5 text-foreground sm:text-sm"
                    >
                      <Check
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <Button
                  type="submit"
                  variant={active ? "primary" : "outline"}
                  className="mt-auto w-full justify-between gap-2 px-3 text-xs sm:text-sm"
                >
                  Chọn mô hình này
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </article>
            </form>
          );
        })}
      </div>
    </div>
  );
}
