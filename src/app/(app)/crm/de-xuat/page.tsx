import Link from "next/link";
import { CrmActionForm, CrmCopyLink } from "@/components/crm/form-controls";
import { ProposalForm } from "@/components/crm/proposal-form";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { PageHeader } from "@/components/shared/page-header";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { revokeProposalAction } from "@/lib/actions/crm-actions";
import { getBranchScope, hasPermission } from "@/lib/auth/permissions";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { listProposals, priceProposalSelection } from "@/lib/services/proposal-service";
import { revealShareToken } from "@/lib/share/token";
import { formatDate, formatVnd } from "@/lib/utils";

export const metadata = { title: "Đề xuất báo giá" };

export default async function ProposalsPage({ searchParams }: { searchParams: Promise<{ created?: string }> }) {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "orders.view")) return <ForbiddenState />;
  const proposals = listProposals(getDb(), actor);
  const scope = getBranchScope(actor);
  const branches = actor.branches.filter(({ id }) => scope.mode === "all" || (scope.mode === "branch" && scope.branchId === id));
  const canManage = !actor.readOnly && !actor.planLapsed && hasPermission(actor.permissions, "orders.manage");
  const { created } = await searchParams;
  return (
    <div className="space-y-5">
      <PageHeader title="Đề xuất báo giá" description="Gửi một liên kết để khách chọn gói, xác nhận điều khoản và xem mã VietQR đặt cọc." />
      {created === "1" && <Alert tone="success">Đã tạo báo giá. Sao chép liên kết để gửi cho khách.</Alert>}
      {canManage && branches.length > 0 && (
        <details className="rounded-xl border border-border bg-surface p-4">
          <summary className="cursor-pointer font-semibold">Tạo đề xuất mới</summary>
          <div className="mt-4"><ProposalForm branches={branches} canSchedule={hasPermission(actor.permissions, "schedule.manage")} /></div>
        </details>
      )}
      {proposals.length === 0 && <p className="rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">Chưa có đề xuất báo giá ở chi nhánh này.</p>}
      {proposals.map((proposal) => {
        const token = proposal.revokedAt ? null : revealShareToken(proposal.tokenEncrypted);
        const href = token ? `/de-xuat/${token}` : null;
        const selection = proposal.selection && priceProposalSelection(proposal, proposal.selection.packageId, proposal.selection.addonIds);
        return (
          <article key={proposal.id} className="space-y-3 rounded-xl border border-border bg-surface p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">{proposal.title}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {proposal.clientName} · {formatDate(proposal.createdAt)} · {proposal.packagesJson.length} gói
                  {selection && ` · ${formatVnd(selection.total)}`}
                </p>
              </div>
              <Badge tone={proposal.revokedAt ? "neutral" : proposal.acceptedAt ? "success" : "warning"}>
                {proposal.revokedAt ? "Đã thu hồi liên kết" : proposal.acceptedAt ? "Khách đã xác nhận" : "Chờ khách xác nhận"}
              </Badge>
            </div>
            <div className="flex flex-wrap items-start gap-2">
              {href && <>
                <Button asChild variant="outline" size="sm"><Link href={href} target="_blank" rel="noreferrer" prefetch={false}>Mở báo giá</Link></Button>
                <CrmCopyLink href={href} />
                <CrmCopyLink href={href} greeting="Studio gửi bạn báo giá. Bạn có thể chọn gói và xác nhận tại đây:" />
              </>}
              {proposal.orderId && <Button asChild variant="outline" size="sm"><Link href={`/manage/orders/${proposal.orderId}`}>Xem đơn hàng</Link></Button>}
            </div>
            {href && canManage && (
              <details className="text-sm">
                <summary className="cursor-pointer text-muted-foreground">Thu hồi liên kết</summary>
                <div className="mt-2">
                  <CrmActionForm action={revokeProposalAction.bind(null, proposal.id)} submitLabel="Thu hồi liên kết" destructive>
                    <label className="flex items-start gap-2"><input type="checkbox" required name="confirm" />Tắt liên kết báo giá và cổng khách đã gửi. Đơn hàng vẫn được giữ.</label>
                  </CrmActionForm>
                </div>
              </details>
            )}
          </article>
        );
      })}
    </div>
  );
}
