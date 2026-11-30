import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Calendar,
  Check,
  ClipboardList,
  FileText,
  Images,
  MapPin,
  Printer,
  QrCode,
  Shirt,
  User,
} from "lucide-react";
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

const panel = "space-y-4 rounded-2xl border border-border bg-surface p-5 sm:p-6";

const PORTAL_STEPS = [
  { key: "deposit", label: "Đã đặt cọc" },
  { key: "shoot", label: "Ngày chụp" },
  { key: "select", label: "Chọn ảnh" },
  { key: "retouch", label: "Hậu kỳ" },
  { key: "deliver", label: "Bàn giao" },
] as const;

function resolveCompletedStepIndex(
  orderStatus: string,
  paid: number,
  hasGalleries: boolean,
  hasPrintProgress: boolean,
): number {
  if (orderStatus === "cancelled") return -1;
  if (orderStatus === "completed" || orderStatus === "delivered") return 4;
  if (orderStatus === "editing" || orderStatus === "awaiting_approval" || hasPrintProgress) return 3;
  if (orderStatus === "awaiting_selection" || hasGalleries) return 2;
  if (orderStatus === "shooting" || orderStatus === "awaiting_edit") return 1;
  if (paid > 0 || orderStatus === "deposit_received") return 0;
  return -1;
}

export default async function CustomerPortalPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const portal = getCustomerPortal(getDb(), token);
  if (!portal) notFound();
  const state = ORDER_STATUS_META[portal.orderStatus];
  const primarySession = portal.sessions[0] ?? null;
  const hasPrintProgress = portal.sessions.some(
    (s) => s.printLab && s.printLab.status && s.printLab.status !== "pending",
  );
  const completedStep = resolveCompletedStepIndex(
    portal.orderStatus,
    portal.paid,
    portal.galleries.length > 0,
    hasPrintProgress,
  );
  const firstGallery = portal.galleries[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Header + 5-step progress stepper */}
      <header className="space-y-5 rounded-2xl border border-border bg-surface p-5 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-full bg-primary px-3 py-1 text-xs font-semibold uppercase tracking-wide text-primary-foreground">
            Cổng thông tin khách hàng · {portal.studioName}
          </span>
          <Badge tone={state.tone}>{state.label}</Badge>
        </div>

        <div className="space-y-2">
          <h1 className="break-words text-3xl font-bold tracking-tight sm:text-4xl">{portal.title}</h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <User className="h-4 w-4 text-primary" aria-hidden />
              Khách hàng: <strong className="font-medium text-foreground">{portal.clientName}</strong>
            </span>
            {(primarySession || portal.eventDate) && (
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-primary" aria-hidden />
                {primarySession ? formatDateTime(primarySession.startAt) : formatDate(portal.eventDate!)}
              </span>
            )}
            {portal.location && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-primary" aria-hidden />
                <span className="break-words">{portal.location}</span>
              </span>
            )}
          </div>
        </div>

        <ol
          aria-label="Tiến độ thực hiện"
          className="grid grid-cols-5 gap-2 rounded-xl border border-border bg-surface-muted/60 p-3 sm:p-4"
        >
          {PORTAL_STEPS.map((step, index) => {
            const done = index <= completedStep;
            return (
              <li key={step.key} className="flex flex-col items-center gap-1.5 text-center">
                <span
                  className={
                    done
                      ? "flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm"
                      : "flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-xs font-semibold text-muted-foreground"
                  }
                >
                  {done ? <Check className="h-4 w-4" aria-hidden /> : index + 1}
                </span>
                <span
                  className={
                    done
                      ? "text-xs font-semibold text-foreground"
                      : "text-xs text-muted-foreground"
                  }
                >
                  {step.label}
                </span>
              </li>
            );
          })}
        </ol>
      </header>

      {/* 3-column Quick Action Cards */}
      <section className="grid gap-4 md:grid-cols-3">
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-surface p-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-surface-muted text-primary">
                <ClipboardList className="h-4 w-4" aria-hidden />
              </span>
              <Badge tone={portal.clientNotes ? "success" : "warning"}>
                {portal.clientNotes ? "Đã điền" : "Cần điền"}
              </Badge>
            </div>
            <h2 className="text-base font-semibold">Phiếu yêu cầu chụp</h2>
            <p className="text-sm text-muted-foreground">
              Ghi chú phong cách ảnh, lịch trình &amp; những khoảnh khắc quan trọng bạn muốn lưu giữ.
            </p>
          </div>
          {(portal.canSaveClientNotes || portal.clientNotes) && (
            <div>
              <a
                href="#phieu-yeu-cau"
                className="inline-flex items-center text-sm font-medium text-primary hover:underline"
              >
                {portal.clientNotes ? "Xem / cập nhật →" : "Điền ngay →"}
              </a>
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-surface p-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-surface-muted text-primary">
                <FileText className="h-4 w-4" aria-hidden />
              </span>
              <Badge tone={portal.acceptance ? "success" : "info"}>
                {portal.acceptance ? "Đã xác nhận" : "Đang xử lý"}
              </Badge>
            </div>
            <h2 className="text-base font-semibold">Hợp đồng {portal.orderCode}</h2>
            <p className="text-sm text-muted-foreground">
              Xem đầy đủ hạng mục dịch vụ, tiến độ bàn giao và xác nhận của hai bên.
            </p>
          </div>
          <div>
            <a
              href="#hang-muc-dich-vu"
              className="inline-flex items-center text-sm font-medium text-primary hover:underline"
            >
              Xem hạng mục →
            </a>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-surface p-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-surface-muted text-primary">
                <Images className="h-4 w-4" aria-hidden />
              </span>
              <Badge tone={portal.galleries.length > 0 ? "success" : "neutral"}>
                {portal.galleries.length > 0 ? `${portal.galleries.length} album` : "Chờ ảnh"}
              </Badge>
            </div>
            <h2 className="text-base font-semibold">
              {firstGallery ? firstGallery.title : "Album chọn ảnh"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {firstGallery
                ? "Mở album để thả tim chọn ảnh retouch, ghi chú hoặc tải ảnh về máy."
                : "Album chọn ảnh sẽ xuất hiện ngay tại đây sau khi buổi chụp được tải lên."}
            </p>
          </div>
          {portal.galleries.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {portal.galleries.map(({ title, href }, idx) => (
                <Button key={href} asChild variant={idx === 0 ? "primary" : "outline"} size="sm">
                  <Link href={href} prefetch={false}>
                    {idx === 0 ? "Mở chọn ảnh →" : title}
                  </Link>
                </Button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Schedule, Print Lab & Bridal Fitting details */}
      <section className={panel}>
        <h2 className="text-lg font-semibold">Lịch chụp &amp; Tiến độ sản phẩm</h2>
        {portal.sessions.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {portal.eventDate
              ? `Ngày dự kiến: ${formatDate(portal.eventDate)}. Studio sẽ xác nhận giờ chụp.`
              : "Studio sẽ cập nhật lịch chụp."}
          </p>
        )}
        {portal.sessions.map((session, index) => (
          <div key={index} className="space-y-3 rounded-xl border border-border bg-surface-muted/50 p-4 text-sm">
            <p className="font-semibold text-foreground">
              {formatDateTime(session.startAt)} – {formatDateTime(session.endAt)}
            </p>
            {(session.printLab || session.bridalFitting) && (
              <div className="grid gap-3 md:grid-cols-2">
                {session.printLab && (
                  <div className="space-y-1.5 rounded-xl border border-border bg-surface p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="inline-flex items-center gap-1.5 font-semibold">
                        <Printer className="h-4 w-4 text-primary" aria-hidden />
                        Tiến độ In ấn &amp; Sản phẩm vật lý
                      </h3>
                      <Badge tone={session.printLab.status === "delivered" ? "success" : "info"}>
                        {PRINT_STATUSES[session.printLab.status ?? "pending"]}
                      </Badge>
                    </div>
                    {session.printLab.items && (
                      <p className="whitespace-pre-wrap break-words text-muted-foreground">
                        {session.printLab.items}
                      </p>
                    )}
                    {session.printLab.dueAt && (
                      <p className="text-xs text-muted-foreground">
                        Dự kiến giao: <strong className="text-foreground">{formatDate(session.printLab.dueAt)}</strong>
                      </p>
                    )}
                  </div>
                )}
                {session.bridalFitting && (
                  <div className="space-y-1.5 rounded-xl border border-border bg-surface p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="inline-flex items-center gap-1.5 font-semibold">
                        <Shirt className="h-4 w-4 text-primary" aria-hidden />
                        Trang phục &amp; Lịch thử váy cưới
                      </h3>
                      <Badge tone={session.bridalFitting.status === "ready" ? "success" : "warning"}>
                        {FITTING_STATUSES[session.bridalFitting.status ?? "scheduled"]}
                      </Badge>
                    </div>
                    {session.bridalFitting.dressCodes && (
                      <p className="break-words text-muted-foreground">{session.bridalFitting.dressCodes}</p>
                    )}
                    {session.bridalFitting.fittingAt && (
                      <p className="text-xs text-muted-foreground">
                        Ngày hẹn thử đồ: <strong className="text-foreground">{formatDate(session.bridalFitting.fittingAt)}</strong>
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </section>

      {/* Client questionnaire */}
      {(portal.canSaveClientNotes || portal.clientNotes) && (
        <section id="phieu-yeu-cau" className={panel}>
          <h2 className="text-lg font-semibold">Phiếu yêu cầu chụp</h2>
          {portal.canSaveClientNotes ? (
            <CrmActionForm action={saveClientNotesAction.bind(null, token)} submitLabel="Gửi yêu cầu">
              <CrmField label="Ghi chú phong cách, lịch trình hoặc khoảnh khắc cần lưu giữ">
                <Textarea name="clientNotes" defaultValue={portal.clientNotes} maxLength={3000} />
              </CrmField>
            </CrmActionForm>
          ) : (
            <p className="whitespace-pre-wrap break-words text-sm">{portal.clientNotes}</p>
          )}
        </section>
      )}

      {/* Service items & contract acceptance */}
      <section id="hang-muc-dich-vu" className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">
            {portal.acceptance ? "Đề xuất dịch vụ đã xác nhận" : "Hạng mục dịch vụ"}
          </h2>
          {portal.acceptance && (
            <p className="break-words text-xs text-muted-foreground">
              Xác nhận bởi {portal.acceptance.signer} · {formatDateTime(portal.acceptance.signedAt)}
            </p>
          )}
        </div>
        <ul className="divide-y divide-border text-sm">
          {portal.items.map(({ name, quantity, total }, index) => (
            <li key={index} className="flex justify-between gap-3 py-2.5">
              <span className="min-w-0 break-words">
                {name} × {quantity}
              </span>
              <strong className="shrink-0 tabular-nums">{formatVnd(total)}</strong>
            </li>
          ))}
        </ul>
        {portal.acceptance?.terms && (
          <details className="rounded-lg bg-surface-muted/60 p-3 text-sm">
            <summary className="cursor-pointer font-medium">Điều khoản đã xác nhận</summary>
            <p className="mt-2 whitespace-pre-wrap break-words text-muted-foreground">
              {portal.acceptance.terms}
            </p>
          </details>
        )}
      </section>

      {/* Payment Progress + VietQR 2-column card */}
      <section className={panel}>
        <h2 className="inline-flex items-center gap-2 text-lg font-semibold">
          <QrCode className="h-5 w-5 text-primary" aria-hidden />
          Tiến độ thanh toán
        </h2>
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-start">
          <div className="min-w-0 space-y-4">
            <dl className="grid gap-3 sm:grid-cols-3">
              <div className="min-w-0 rounded-xl border border-border bg-surface-muted/60 p-3.5">
                <dt className="text-xs text-muted-foreground">Tổng gói</dt>
                <dd className="mt-1 break-words text-base font-bold tabular-nums text-foreground sm:text-lg">
                  {formatVnd(portal.total)}
                </dd>
              </div>
              <div className="min-w-0 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                <dt className="text-xs text-emerald-700 dark:text-emerald-300">Đã thanh toán</dt>
                <dd className="mt-1 break-words text-base font-bold tabular-nums text-emerald-700 sm:text-lg dark:text-emerald-300">
                  {formatVnd(portal.paid)}
                </dd>
              </div>
              <div className="min-w-0 rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 dark:border-rose-900/60 dark:bg-rose-950/30">
                <dt className="text-xs text-rose-700 dark:text-rose-300">Còn lại</dt>
                <dd className="mt-1 break-words text-base font-bold tabular-nums text-rose-700 sm:text-lg dark:text-rose-300">
                  {formatVnd(portal.remaining)}
                </dd>
              </div>
            </dl>
            {portal.depositDue > 0 && (
              <p className="text-sm font-medium text-foreground">
                Đặt cọc còn thiếu: <span className="tabular-nums text-primary">{formatVnd(portal.depositDue)}</span>
              </p>
            )}
            {portal.payment ? (
              <p className="text-sm text-muted-foreground">
                Quét mã VietQR bên cạnh để chuyển khoản nhanh — nội dung:{" "}
                <strong className="font-mono text-foreground">{portal.payment.content}</strong>.
                Trạng thái chỉ thay đổi sau khi studio xác nhận đã nhận tiền.
              </p>
            ) : (
              portal.remaining > 0 && (
                <p className="text-sm text-muted-foreground">
                  Chưa có mã VietQR. Vui lòng liên hệ studio để thanh toán.
                </p>
              )
            )}
          </div>

          {portal.payment && (
            <div className="rounded-2xl border border-border bg-surface-muted/40 p-4">
              <PortalPayment
                payment={{
                  payload: portal.payment.payload,
                  bankName: portal.payment.bankName,
                  accountName: portal.payment.accountName,
                  accountNumber: portal.payment.accountNumber,
                  amount: portal.payment.amount,
                  content: portal.payment.content,
                }}
              />
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
