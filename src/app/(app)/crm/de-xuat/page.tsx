import Link from "next/link";
import { CheckCircle2, Clock, FileText, Wallet } from "lucide-react";
import { CrmActionForm, CrmCopyLink } from "@/components/crm/form-controls";
import { ProposalForm } from "@/components/crm/proposal-form";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { PageHeader } from "@/components/shared/page-header";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { revokeProposalAction } from "@/lib/actions/crm-actions";
import { getBranchScope, hasAnyPermission, hasPermission } from "@/lib/auth/permissions";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { listProposals, priceProposalSelection } from "@/lib/services/proposal-service";
import { revealShareToken } from "@/lib/share/token";
import { formatDate, formatVnd } from "@/lib/utils";

export const metadata = { title: "Đề xuất báo giá" };

type ProposalFilter = "all" | "pending" | "accepted" | "revoked";

export default async function ProposalsPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string; status?: string }>;
}) {
  const actor = await requireActor();
  if (!hasAnyPermission(actor.permissions, ["hopdong.xem", "orders.view"])) return <ForbiddenState />;
  const proposals = listProposals(getDb(), actor);
  const scope = getBranchScope(actor);
  const branches = actor.branches.filter(
    ({ id }) => scope.mode === "all" || (scope.mode === "branch" && scope.branchId === id),
  );
  const canManage =
    !actor.readOnly &&
    !actor.planLapsed &&
    hasAnyPermission(actor.permissions, ["hopdong.sua", "orders.manage"]);
  const { created, status } = await searchParams;
  const activeFilter: ProposalFilter =
    status === "pending" || status === "accepted" || status === "revoked" ? status : "all";

  const pendingCount = proposals.filter((p) => !p.revokedAt && !p.acceptedAt).length;
  const acceptedProposals = proposals.filter((p) => !p.revokedAt && Boolean(p.acceptedAt));
  const acceptedValue = acceptedProposals.reduce((sum, p) => {
    const sel = p.selection && priceProposalSelection(p, p.selection.packageId, p.selection.addonIds);
    return sum + (sel?.total ?? 0);
  }, 0);

  const visibleProposals = proposals.filter((p) => {
    if (activeFilter === "pending") return !p.revokedAt && !p.acceptedAt;
    if (activeFilter === "accepted") return !p.revokedAt && Boolean(p.acceptedAt);
    if (activeFilter === "revoked") return Boolean(p.revokedAt);
    return true;
  });

  const filterTabs: { key: ProposalFilter; label: string; count: number }[] = [
    { key: "all", label: "Tất cả", count: proposals.length },
    { key: "pending", label: "Chờ xác nhận", count: pendingCount },
    { key: "accepted", label: "Đã xác nhận", count: acceptedProposals.length },
    { key: "revoked", label: "Đã thu hồi", count: proposals.filter((p) => Boolean(p.revokedAt)).length },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Đề xuất báo giá"
        description="Gửi một liên kết để khách chọn gói, xác nhận điều khoản và xem mã VietQR đặt cọc."
      />
      {created === "1" && (
        <Alert tone="success">Đã tạo báo giá. Sao chép liên kết để gửi cho khách.</Alert>
      )}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-border bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Tổng đề xuất</span>
            <FileText className="h-4 w-4 text-primary" aria-hidden />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">{proposals.length}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">Trong chi nhánh đang chọn</p>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Chờ khách xác nhận</span>
            <Clock className="h-4 w-4 text-[var(--pill-warning-fg)]" aria-hidden />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">{pendingCount}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">Đang mở liên kết báo giá</p>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Khách đã xác nhận</span>
            <CheckCircle2 className="h-4 w-4 text-[var(--pill-positive-fg)]" aria-hidden />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">
            {acceptedProposals.length}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">Đã chuyển thành đơn hàng</p>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Giá trị đã chốt</span>
            <Wallet className="h-4 w-4 text-primary" aria-hidden />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">
            {formatVnd(acceptedValue)}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">Tổng theo gói khách đã chọn</p>
        </div>
      </section>

      {canManage && branches.length > 0 && (
        <details className="rounded-lg border border-border bg-surface p-4">
          <summary className="cursor-pointer font-semibold">+ Tạo đề xuất báo giá mới</summary>
          <div className="mt-4">
            <ProposalForm
              branches={branches}
              canSchedule={hasPermission(actor.permissions, "lichchup.sua")}
            />
          </div>
        </details>
      )}

      <nav aria-label="Lọc trạng thái đề xuất" className="flex flex-wrap gap-2">
        {filterTabs.map((item) => (
          <Button
            key={item.key}
            asChild
            size="sm"
            variant={item.key === activeFilter ? "primary" : "outline"}
          >
            <Link
              href={item.key === "all" ? "/crm/de-xuat" : `/crm/de-xuat?status=${item.key}`}
            >
              {item.label} ({item.count})
            </Link>
          </Button>
        ))}
      </nav>

      {visibleProposals.length === 0 && (
        <p className="rounded-lg border border-dashed border-border p-6 text-sm text-muted-foreground">
          Chưa có đề xuất báo giá phù hợp ở chi nhánh này.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {visibleProposals.map((proposal) => {
          const token = proposal.revokedAt ? null : revealShareToken(proposal.tokenEncrypted);
          const href = token ? `/de-xuat/${token}` : null;
          const selection =
            proposal.selection &&
            priceProposalSelection(proposal, proposal.selection.packageId, proposal.selection.addonIds);
          return (
            <article
              key={proposal.id}
              className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-surface p-4"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-semibold text-foreground">{proposal.title}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {proposal.clientName} · {formatDate(proposal.createdAt)} ·{" "}
                      {proposal.packagesJson.length} gói
                      {selection && ` · ${formatVnd(selection.total)}`}
                    </p>
                  </div>
                  <Badge
                    tone={
                      proposal.revokedAt ? "neutral" : proposal.acceptedAt ? "success" : "warning"
                    }
                  >
                    {proposal.revokedAt
                      ? "Đã thu hồi"
                      : proposal.acceptedAt
                        ? "Khách đã xác nhận"
                        : "Chờ xác nhận"}
                  </Badge>
                </div>

                {proposal.packagesJson.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {proposal.packagesJson.map((pkg) => (
                      <span
                        key={pkg.id}
                        className="inline-flex items-center rounded-md border border-border bg-surface-muted/60 px-2 py-0.5 text-xs text-muted-foreground"
                      >
                        {pkg.name} · {formatVnd(pkg.price)}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2 border-t border-border pt-3">
                <div className="flex flex-wrap items-start gap-2">
                  {href && (
                    <>
                      <Button asChild variant="outline" size="sm">
                        <Link href={href} target="_blank" rel="noreferrer" prefetch={false}>
                          Mở báo giá
                        </Link>
                      </Button>
                      <CrmCopyLink href={href} />
                      <CrmCopyLink
                        href={href}
                        greeting="Studio gửi bạn báo giá. Bạn có thể chọn gói và xác nhận tại đây:"
                      />
                    </>
                  )}
                  {proposal.orderId && hasPermission(actor.permissions, "orders.view") && (
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/manage/orders/${proposal.orderId}`}>Xem đơn hàng</Link>
                    </Button>
                  )}
                </div>
                {href && canManage && (
                  <details className="text-sm">
                    <summary className="cursor-pointer text-xs text-muted-foreground">
                      Thu hồi liên kết
                    </summary>
                    <div className="mt-2">
                      <CrmActionForm
                        action={revokeProposalAction.bind(null, proposal.id)}
                        submitLabel="Thu hồi liên kết"
                        destructive
                      >
                        <label className="flex items-start gap-2 text-xs">
                          <input type="checkbox" required name="confirm" />
                          Tắt liên kết báo giá và cổng khách đã gửi. Đơn hàng vẫn được giữ.
                        </label>
                      </CrmActionForm>
                    </div>
                  </details>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
