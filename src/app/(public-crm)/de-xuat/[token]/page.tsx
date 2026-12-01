import { notFound, redirect } from "next/navigation";
import { AcceptProposalForm } from "@/components/crm/accept-proposal-form";
import { getDb } from "@/lib/db/client";
import { isPlanLapsed } from "@/lib/services/plan-limits";
import { findPublicProposal } from "@/lib/services/proposal-service";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Báo giá dịch vụ" };

export default async function PublicProposalPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const row = findPublicProposal(getDb(), token);
  if (!row) notFound();
  const { proposal } = row;
  if (proposal.acceptedAt) redirect(`/khach/${token}`);
  const canAccept = row.authorActive && !row.authorArchivedAt && !isPlanLapsed(row.planExpiresAt, undefined, row.plan);
  return (
    <>
      <header className="space-y-3 rounded-2xl border border-border bg-surface p-5 sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-primary">{row.studioName} · Báo giá dịch vụ</p>
        <h1 className="break-words text-3xl font-bold sm:text-4xl">{proposal.title}</h1>
        <p className="text-sm text-muted-foreground">
          Dành cho {proposal.clientName}
          {proposal.eventDate && ` · Ngày dự kiến: ${formatDate(proposal.eventDate)}`}
          {proposal.startTime && ` · ${proposal.startTime}–${proposal.endTime}`}
        </p>
        {proposal.intro && <p className="whitespace-pre-wrap break-words">{proposal.intro}</p>}
      </header>
      {canAccept ? <AcceptProposalForm token={token} packages={proposal.packagesJson} addons={proposal.addonsJson}
        depositPercent={proposal.depositPercent} terms={proposal.terms} />
        : <p className="rounded-xl border border-border bg-surface p-4">Báo giá tạm thời không nhận xác nhận. Vui lòng liên hệ studio.</p>}
    </>
  );
}
