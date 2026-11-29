import Link from "next/link";
import { notFound } from "next/navigation";
import { CrmActionForm, CrmField } from "@/components/crm/form-controls";
import { PortalPayment } from "@/components/crm/portal-payment";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { saveClientNotesAction } from "@/lib/actions/crm-actions";
import { FITTING_STATUSES, PRINT_STATUSES } from "@/lib/crm/model";
import { getDb } from "@/lib/db/client";
import { ORDER_STATUS_META } from "@/lib/orders/status";
import { getCustomerPortal } from "@/lib/services/customer-portal-service";
import { formatDate, formatDateTime, formatVnd } from "@/lib/utils";

export const metadata = { title: "Cổng khách hàng" };

const panel = "space-y-3 rounded-xl border border-border bg-surface p-4 sm:p-6";

export default async function CustomerPortalPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const portal = getCustomerPortal(getDb(), token);
  if (!portal) notFound();
  const state = ORDER_STATUS_META[portal.orderStatus];
  return (
    <>
      <header className="space-y-3 rounded-2xl border border-border bg-surface p-5 sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-primary">{portal.studioName} · Cổng khách hàng</p>
        <h1 className="break-words text-3xl font-bold sm:text-4xl">{portal.title}</h1>
        <p className="text-sm text-muted-foreground">{portal.clientName} · {portal.orderCode}</p>
        <Badge tone={state.tone}>{state.label}</Badge>
      </header>

      <section className={panel}>
        <h2 className="text-lg font-semibold">Lịch chụp</h2>
        {portal.sessions.length === 0 && <p className="text-sm text-muted-foreground">
          {portal.eventDate ? `Ngày dự kiến: ${formatDate(portal.eventDate)}. Studio sẽ xác nhận giờ chụp.` : "Studio sẽ cập nhật lịch chụp."}
        </p>}
        {portal.location && <p className="break-words text-sm">Địa điểm: {portal.location}</p>}
        {portal.sessions.map((session, index) => <div key={index} className="space-y-3 rounded-lg bg-surface-muted p-3 text-sm">
          <p className="font-semibold">{formatDateTime(session.startAt)} – {formatDateTime(session.endAt)}</p>
          {session.printLab && <div>
            <h3 className="font-medium">Tiến độ in ấn</h3>
            <p>{PRINT_STATUSES[session.printLab.status ?? "pending"]}</p>
            {session.printLab.items && <p className="whitespace-pre-wrap break-words">{session.printLab.items}</p>}
            {session.printLab.dueAt && <p>Dự kiến giao: {formatDate(session.printLab.dueAt)}</p>}
          </div>}
          {session.bridalFitting && <div>
            <h3 className="font-medium">Thử váy &amp; trang phục</h3>
            <p>{FITTING_STATUSES[session.bridalFitting.status ?? "scheduled"]}</p>
            {session.bridalFitting.dressCodes && <p className="break-words">{session.bridalFitting.dressCodes}</p>}
            {session.bridalFitting.fittingAt && <p>Ngày hẹn: {formatDate(session.bridalFitting.fittingAt)}</p>}
          </div>}
        </div>)}
      </section>

      {(portal.canSaveClientNotes || portal.clientNotes) && <section className={panel}>
        <h2 className="text-lg font-semibold">Phiếu yêu cầu chụp</h2>
        {portal.canSaveClientNotes ? <CrmActionForm action={saveClientNotesAction.bind(null, token)} submitLabel="Gửi yêu cầu">
          <CrmField label="Ghi chú phong cách, lịch trình hoặc khoảnh khắc cần lưu giữ">
            <Textarea name="clientNotes" defaultValue={portal.clientNotes} maxLength={3000} />
          </CrmField>
        </CrmActionForm> : <p className="whitespace-pre-wrap break-words text-sm">{portal.clientNotes}</p>}
      </section>}

      {portal.galleries.length > 0 && <section className={panel}>
        <h2 className="text-lg font-semibold">Album chọn ảnh</h2>
        <ul className="space-y-2">
          {portal.galleries.map(({ title, href }) => <li key={href}>
            <Button asChild variant="outline"><Link href={href} prefetch={false}>{title}</Link></Button>
          </li>)}
        </ul>
      </section>}

      <section className={panel}>
        <h2 className="text-lg font-semibold">{portal.acceptance ? "Đề xuất dịch vụ đã xác nhận" : "Hạng mục dịch vụ"}</h2>
        {portal.acceptance && <p className="break-words text-sm text-muted-foreground">
          Xác nhận bởi {portal.acceptance.signer} · {formatDateTime(portal.acceptance.signedAt)}
        </p>}
        <ul className="divide-y divide-border text-sm">
          {portal.items.map(({ name, quantity, total }, index) => <li key={index} className="flex justify-between gap-3 py-2">
            <span className="min-w-0 break-words">{name} × {quantity}</span><strong className="shrink-0">{formatVnd(total)}</strong>
          </li>)}
        </ul>
        {portal.acceptance?.terms && <details className="text-sm">
          <summary className="cursor-pointer font-medium">Điều khoản đã xác nhận</summary>
          <p className="mt-2 whitespace-pre-wrap break-words text-muted-foreground">{portal.acceptance.terms}</p>
        </details>}
      </section>

      <section className={panel}>
        <h2 className="text-lg font-semibold">Tiến độ thanh toán</h2>
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div><dt>Tổng giá trị</dt><dd className="font-semibold">{formatVnd(portal.total)}</dd></div>
          <div><dt>Đã thanh toán</dt><dd className="font-semibold">{formatVnd(portal.paid)}</dd></div>
          <div><dt>Còn lại</dt><dd className="font-semibold">{formatVnd(portal.remaining)}</dd></div>
        </dl>
        {portal.depositDue > 0 && <p className="text-sm font-medium">Đặt cọc còn thiếu: {formatVnd(portal.depositDue)}</p>}
        {portal.payment ? <>
          <PortalPayment payment={{
            payload: portal.payment.payload, bankName: portal.payment.bankName, accountName: portal.payment.accountName,
            accountNumber: portal.payment.accountNumber, amount: portal.payment.amount, content: portal.payment.content,
          }} />
          <p className="text-sm text-muted-foreground">Trạng thái chỉ thay đổi sau khi studio xác nhận đã nhận tiền.</p>
        </> : portal.remaining > 0 && <p className="text-sm text-muted-foreground">Chưa có mã VietQR. Vui lòng liên hệ studio để thanh toán.</p>}
      </section>
    </>
  );
}
