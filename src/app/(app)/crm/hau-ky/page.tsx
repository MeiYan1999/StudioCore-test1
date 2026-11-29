import Link from "next/link";
import { CrmActionForm, CrmCopyLink, CrmField } from "@/components/crm/form-controls";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { setBookingPortalAction, updateProductionAction } from "@/lib/actions/crm-actions";
import { hasPermission } from "@/lib/auth/permissions";
import { requireActor } from "@/lib/auth/session";
import { commissionAmount, FITTING_STATUSES, PRINT_STATUSES, type ProductionSection, type Questionnaire } from "@/lib/crm/model";
import { getDb } from "@/lib/db/client";
import { listProductionBookings } from "@/lib/services/production-service";
import { revealShareToken } from "@/lib/share/token";
import { formatDateTime, formatVnd } from "@/lib/utils";

export const metadata = { title: "Hậu kỳ" };

const tabs: Record<ProductionSection, string> = {
  printLab: "In ấn",
  rawStorage: "RAW 2 nơi",
  bridalFitting: "Thử váy",
  salesCommission: "Hoa hồng Sale",
};

function StatusSelect({ options, selected }: { options: Record<string, string>; selected: string }) {
  return (
    <CrmField label="Trạng thái">
      <select name="status" defaultValue={selected} className="h-10 rounded-lg border border-border bg-surface px-3">
        {Object.entries(options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </CrmField>
  );
}

function SectionFields({ tab, questionnaire, price }: { tab: ProductionSection; questionnaire: Questionnaire; price: number }) {
  switch (tab) {
    case "printLab": {
      const value = questionnaire.printLab;
      return <div className="grid gap-3 sm:grid-cols-2">
        <StatusSelect options={PRINT_STATUSES} selected={value?.status ?? "pending"} />
        <CrmField label="Xưởng in"><Input name="labName" maxLength={150} defaultValue={value?.labName} /></CrmField>
        <CrmField label="Ngày hẹn giao"><Input name="dueAt" type="date" defaultValue={value?.dueAt} /></CrmField>
        <div className="sm:col-span-2"><CrmField label="Sản phẩm in"><Textarea name="items" maxLength={2000} defaultValue={value?.items} /></CrmField></div>
      </div>;
    }
    case "rawStorage": {
      const value = questionnaire.rawStorage;
      return <div className="grid gap-3 sm:grid-cols-2">
        <CrmField label="Tên ổ cứng"><Input name="driveLabel" maxLength={150} defaultValue={value?.driveLabel} /></CrmField>
        <CrmField label="Đường dẫn thư mục"><Input name="folderPath" maxLength={500} defaultValue={value?.folderPath} /></CrmField>
        <CrmField label="Vị trí bản sao thứ hai"><Input name="backupLocation" maxLength={500} defaultValue={value?.backupLocation} /></CrmField>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="backedUpSecondCopy" defaultChecked={value?.backedUpSecondCopy} /> Đã sao lưu bản thứ hai</label>
      </div>;
    }
    case "bridalFitting": {
      const value = questionnaire.bridalFitting;
      return <div className="grid gap-3 sm:grid-cols-2">
        <StatusSelect options={FITTING_STATUSES} selected={value?.status ?? "scheduled"} />
        <CrmField label="Ngày thử váy"><Input name="fittingAt" type="date" defaultValue={value?.fittingAt} /></CrmField>
        <CrmField label="Mã trang phục"><Input name="dressCodes" maxLength={500} defaultValue={value?.dressCodes} /></CrmField>
        <CrmField label="Số đo (nội bộ)"><Input name="measurements" maxLength={500} defaultValue={value?.measurements} /></CrmField>
        <div className="sm:col-span-2"><CrmField label="Ghi chú chỉnh sửa (nội bộ)"><Textarea name="tailorNote" maxLength={2000} defaultValue={value?.tailorNote} /></CrmField></div>
      </div>;
    }
    case "salesCommission": {
      const value = questionnaire.salesCommission;
      return <div className="grid gap-3 sm:grid-cols-2">
        <CrmField label="Nhân viên Sale"><Input name="repName" maxLength={150} defaultValue={value?.repName} /></CrmField>
        <CrmField label="Tỷ lệ hoa hồng (%)"><Input name="ratePercent" type="number" min={0} max={100} step="0.01" defaultValue={value?.ratePercent ?? 5} /></CrmField>
        <p className="text-sm text-muted-foreground">Hoa hồng theo giá đơn: <strong>{formatVnd(commissionAmount(price, value?.ratePercent))}</strong></p>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="paid" defaultChecked={value?.paid} /> Đã chi hoa hồng</label>
      </div>;
    }
  }
}

export default async function ProductionPage({ searchParams }: {
  searchParams: Promise<{ tab?: string; booking?: string }>;
}) {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "schedule.view")) return <ForbiddenState />;
  const { tab: requested, booking: bookingId } = await searchParams;
  const canSeeCommission = hasPermission(actor.permissions, "finance.view");
  const visibleTabs = (Object.keys(tabs) as ProductionSection[]).filter((tab) => tab !== "salesCommission" || canSeeCommission);
  const tab = visibleTabs.find((item) => item === requested) ?? "printLab";
  const canManage = !actor.readOnly && !actor.planLapsed && hasPermission(actor.permissions, "schedule.manage");
  const canPublish = canManage && hasPermission(actor.permissions, "orders.manage");
  const canEdit = canManage && (tab !== "salesCommission" || hasPermission(actor.permissions, "finance.manage"));
  const bookings = listProductionBookings(getDb(), actor, bookingId);

  return (
    <div className="space-y-5">
      <PageHeader title="Hậu kỳ" description="Theo dõi xưởng in, sao lưu RAW, lịch thử váy và hoa hồng theo lịch chụp." />
      {bookingId && <Button asChild variant="outline" size="sm"><Link href="/crm/hau-ky">Tất cả lịch chụp</Link></Button>}
      <nav aria-label="Nghiệp vụ hậu kỳ" className="flex flex-wrap gap-2">
        {visibleTabs.map((key) => (
          <Button key={key} asChild variant={key === tab ? "primary" : "outline"}>
            <Link aria-current={key === tab ? "page" : undefined}
              href={`/crm/hau-ky?${new URLSearchParams({ tab: key, ...(bookingId && { booking: bookingId }) })}`}>{tabs[key]}</Link>
          </Button>
        ))}
      </nav>
      {!bookings.length && <p className="rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">Không có lịch chụp phù hợp trong chi nhánh đang chọn.</p>}
      {bookings.map((booking) => {
        const questionnaire = booking.questionnaire ?? {};
        const token = hasPermission(actor.permissions, "orders.manage") ? revealShareToken(booking.portalEncrypted) : null;
        const href = token ? `/khach/${token}` : null;
        return (
          <article key={booking.id} className="space-y-4 rounded-xl border border-border bg-surface p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">{booking.customerName} · {booking.orderCode}</h2>
                <p className="text-sm text-muted-foreground">{formatDateTime(booking.startAt)}</p>
              </div>
              <Button asChild variant="outline" size="sm"><Link href={`/manage/calendar/${booking.id}`}>Xem lịch chụp</Link></Button>
            </div>
            <CrmActionForm key={tab} action={updateProductionAction.bind(null, booking.id, tab)} submitLabel="Lưu hậu kỳ" disabled={!canEdit}>
              <fieldset disabled={!canEdit}>
                <legend className="sr-only">{tabs[tab]}</legend>
                <SectionFields tab={tab} questionnaire={questionnaire} price={booking.price} />
              </fieldset>
            </CrmActionForm>
            {questionnaire.clientNotes && <div className="rounded-lg bg-surface-muted p-3 text-sm">
              <h3 className="font-medium">Yêu cầu chụp từ khách</h3>
              <p className="mt-1 whitespace-pre-wrap break-words">{questionnaire.clientNotes}</p>
            </div>}
            {(href || canPublish) && <div className="flex flex-wrap items-start gap-2 border-t border-border pt-3">
              {href && <>
                <Button asChild variant="outline" size="sm"><Link href={href} target="_blank" rel="noreferrer" prefetch={false}>Mở cổng khách</Link></Button>
                <CrmCopyLink href={href} />
              </>}
              {canPublish && <CrmActionForm key={href ? "revoke" : "publish"}
                action={setBookingPortalAction.bind(null, booking.id, !href)}
                submitLabel={href ? "Thu hồi cổng khách" : "Tạo liên kết cổng khách"}
                destructive={Boolean(href)} />}
            </div>}
          </article>
        );
      })}
    </div>
  );
}
