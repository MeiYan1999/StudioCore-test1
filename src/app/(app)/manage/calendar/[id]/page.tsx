import { PageActions } from "@/components/shared/page-actions";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { TabPanels } from "@/components/shared/tab-panels";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Calendar, CalendarClock, DoorOpen, MapPin, TriangleAlert, UserRound } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { SubmitButton } from "@/components/shared/submit-button";
import { BookingSheet } from "@/components/scheduling/booking-sheet";
import { CancelAppointmentDialog } from "@/components/scheduling/cancel-appointment-dialog";
import {
  checkInAppointmentAction,
  checkInEquipmentAction,
  checkOutAppointmentAction,
  checkOutEquipmentAction,
} from "@/lib/actions/scheduling-actions";
import { hasPermission } from "@/lib/auth/permissions";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { ORDER_STATUS_META } from "@/lib/orders/status";
import {
  APPOINTMENT_STATUS_META,
} from "@/lib/scheduling/status";
import { formatDateKey, getVietnamDateKey } from "@/lib/scheduling/time";
import { formatDateTime } from "@/lib/utils";
import { getAppointmentDetail } from "@/lib/services/appointment-service";
import { listAppointmentEquipment, listEquipment } from "@/lib/services/equipment-service";
import { ReservationForm } from "@/components/wardrobe/rental-sheets";
import { toDateTimeLocalValue } from "@/lib/utils";
import { listWardrobeItems, listUnreturnedRentalItems } from "@/lib/services/wardrobe-service";
import { buildGoogleCalendarEventUrl } from "@/lib/services/ical-service";
import { listOrderOptions, orderAssigneeOptions } from "@/lib/services/order-service";
import { listRooms } from "@/lib/services/room-service";

export const metadata = {
  title: "Chi tiết lịch chụp",
};

export default async function AppointmentDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    error?: string;
    checkedIn?: string;
    checkedOut?: string;
    cancelled?: string;
    equipment?: string;
  }>;
}) {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "lichchup.xem")) {
    return <ForbiddenState description="Vai trò của bạn không có quyền xem lịch chụp." />;
  }

  const { id } = await params;
  const messages = await searchParams;
  const appointment = getAppointmentDetail(getDb(), actor, id);
  if (!appointment) notFound();

  const unreturnedItems =
    appointment.status === "cancelled"
      ? listUnreturnedRentalItems(getDb(), actor, appointment.orderId)
      : [];

  const canManage = hasPermission(actor.permissions, "lichchup.sua");
  const canCheck =
    !actor.readOnly && !actor.planLapsed && (canManage || appointment.photographer?.id === actor.staffId);
  const canViewEquipment = hasPermission(actor.permissions, "thietbi.xem");
  const canManageEquipment = canViewEquipment && hasPermission(actor.permissions, "thietbi.sua");
  const equipmentUsages = canViewEquipment ? listAppointmentEquipment(getDb(), actor, appointment.id) : [];
  const openEquipment = equipmentUsages.filter((usage) => !usage.returnedAt);
  // An inactive branch is not in the actor's branches; lending there is not offered.
  const canLendEquipment =
    canManageEquipment &&
    (appointment.status === "scheduled" || appointment.status === "checked_in") &&
    actor.branches.some((branch) => branch.id === appointment.branchId);
  const availableEquipment = canLendEquipment
    ? listEquipment(getDb(), actor, { status: "available", branchId: appointment.branchId })
    : [];
  const statusMeta = APPOINTMENT_STATUS_META[appointment.status];
  const dateKey = getVietnamDateKey(appointment.startAt);
  const rooms = listRooms(getDb(), actor);
  const orders = canManage ? listOrderOptions(getDb(), actor, "lichchup.sua") : [];
  const assignees = canManage ? orderAssigneeOptions(getDb(), actor, "lichchup.sua") : { photographers: [], editors: [], makeup: [] };

  const googleCalendarEventUrl = buildGoogleCalendarEventUrl({
    orderCode: appointment.orderCode,
    customerName: appointment.customerName,
    customerPhone: appointment.customerPhone,
    startAt: appointment.startAt,
    endAt: appointment.endAt,
    branchName: appointment.branchName,
    roomName: appointment.roomName ?? undefined,
    photographerName: appointment.photographer?.name,
    notes: appointment.notes ?? undefined,
  });

  return (
    <div>
      <PageHeader
        title={`Buổi chụp · ${appointment.orderCode}`}
        description={`${appointment.customerName} · ${formatDateTime(appointment.startAt)} · ${appointment.branchName}`}
        actions={
          <>
            {appointment.googleSyncError ? (
              <span title={appointment.googleSyncError} aria-label={`Lỗi đồng bộ Google Lịch: ${appointment.googleSyncError}`} className="inline-flex items-center text-[var(--warning)]">
                <TriangleAlert className="h-5 w-5" aria-hidden="true" />
              </span>
            ) : null}
            <PageActions
              more={
                <>
                  <DropdownMenuItem asChild>
                    <Link href={`/crm/hau-ky?booking=${encodeURIComponent(id)}`}>Hậu kỳ &amp; cổng khách</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/manage/calendar">Về lịch</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <a href={googleCalendarEventUrl} target="_blank" rel="noopener noreferrer">
                      Thêm vào Google Calendar
                    </a>
                  </DropdownMenuItem>
                </>
              }
              primary={
                <>
                  {canManage && appointment.status === "scheduled" ? (
              <BookingSheet
                canSetCrewWages={hasPermission(actor.permissions, "luong.caidat")}
                appointment={appointment}
                orders={orders}
                rooms={rooms}
                assignees={assignees}
                branches={actor.branches}
                defaultBranchId={appointment.branchId}
                defaultDate={dateKey}
              />
            ) : null}
                </>
              }
            />
          </>
        }
      />

      {canManage && appointment.status === "scheduled" && <ReservationForm appointmentId={id}
        dueAt={toDateTimeLocalValue(appointment.endAt)} items={listWardrobeItems(getDb(), actor, {branchId: appointment.branchId, status: "available"})} />}
      {messages.error ? (
        <Alert tone="danger" className="mb-4">{messages.error}</Alert>
      ) : null}
      {messages.checkedIn ? (
        <Alert tone="success" className="mb-4">Đã check-in buổi chụp.</Alert>
      ) : null}
      {messages.checkedOut ? (
        <Alert tone="success" className="mb-4">Đã check-out buổi chụp.</Alert>
      ) : null}
      {messages.cancelled ? (
        <Alert tone="success" className="mb-4">Đã hủy lịch chụp.</Alert>
      ) : null}
      {messages.equipment === "out" ? (
        <Alert tone="success" className="mb-4">Đã xuất thiết bị cho buổi chụp.</Alert>
      ) : null}
      {messages.equipment === "in" ? (
        <Alert tone="success" className="mb-4">Đã nhận lại thiết bị.</Alert>
      ) : null}
      {openEquipment.length > 0 &&
      (appointment.status === "cancelled" || appointment.status === "completed") ? (
        <Alert tone="warning" className="mb-4">
          Buổi chụp đã {appointment.status === "cancelled" ? "hủy" : "hoàn tất"} nhưng còn{" "}
          {openEquipment.length} thiết bị chưa nhận lại:{" "}
          {openEquipment.map((usage) => usage.equipmentName).join(", ")}.
        </Alert>
      ) : null}
      {unreturnedItems.length > 0 ? (
        <Alert tone="warning" className="mb-4">
          Lịch đã hủy nhưng đơn còn {unreturnedItems.length} trang phục đang mượn chưa trả:{" "}
          {unreturnedItems.join(", ")}.{" "}
          <Link href="/manage/wardrobe/rentals" className="font-medium underline">
            Mở phiếu thuê
          </Link>
        </Alert>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <TabPanels
          panels={[
            { id: "info", label: "Thông tin", content: (
<>
          <Card>
            <CardHeader className="flex-row items-start justify-between gap-3">
              <div>
                <CardTitle>Thông tin buổi chụp</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">
                  {formatDateKey(dateKey)} · {appointment.branchName}
                </p>
              </div>
              <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                  Thời gian
                </p>
                <p className="mt-1 text-sm font-medium text-foreground">
                  {formatDateTime(appointment.startAt)} → {formatDateTime(appointment.endAt)}
                </p>
                <p className="text-xs text-muted-foreground">
                  Buffer {appointment.bufferMinutes} phút
                </p>
              </div>
              <div>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <DoorOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  Phòng chụp
                </p>
                <p className="mt-1 text-sm font-medium text-foreground">
                  {appointment.roomName ?? "Không chỉ định phòng"}
                </p>
              </div>
              <div>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
                  Photographer
                </p>
                <p className="mt-1 text-sm text-foreground">
                  {appointment.photographer?.name ?? "Chưa phân công"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Makeup</p>
                <p className="mt-1 text-sm text-foreground">
                  {appointment.makeup?.name ?? "Chưa phân công"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Retoucher / Editor</p>
                <p className="mt-1 text-sm text-foreground">
                  {appointment.editor?.name ?? "Chưa phân công"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Trạng thái đơn</p>
                <p className="mt-1 text-sm text-foreground">
                  {ORDER_STATUS_META[appointment.orderStatus].label}
                </p>
              </div>
              {appointment.notes ? (
                <div className="sm:col-span-2">
                  <p className="text-xs text-muted-foreground">Ghi chú</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">
                    {appointment.notes}
                  </p>
                </div>
              ) : null}
              {appointment.cancelReason ? (
                <div className="sm:col-span-2 rounded-lg bg-[var(--pill-negative-bg)] p-3 text-sm text-[var(--danger)]">
                  <p className="font-medium">Lý do hủy</p>
                  <p className="mt-1">{appointment.cancelReason}</p>
                </div>
              ) : null}
            </CardContent>
          </Card>
</>
            ) },
            { id: "crew", label: "Ê-kíp & thiết bị", content: (
<>
          <Card>
            <CardHeader>
              <CardTitle>Thiết bị của buổi chụp</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {equipmentUsages.length === 0 ? (
                <p className="text-muted-foreground">Chưa xuất thiết bị nào cho buổi chụp này.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {equipmentUsages.map((usage) => (
                    <li key={usage.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                      <div>
                        <Link
                          href={`/manage/equipment/${usage.equipmentId}`}
                          className="font-medium text-foreground hover:text-primary"
                        >
                          {usage.equipmentName}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {usage.serialNumber} · xuất {formatDateTime(usage.checkedOutAt)}
                          {usage.returnedAt
                            ? ` · nhận lại ${formatDateTime(usage.returnedAt)}${usage.conditionIn === "damaged" ? " (hư hỏng)" : ""}`
                            : ""}
                        </p>
                      </div>
                      {usage.returnedAt ? (
                        <Badge tone="success">Đã nhận lại</Badge>
                      ) : canManageEquipment ? (
                        <form action={checkInEquipmentAction} className="flex items-center gap-2">
                          <input type="hidden" name="appointmentId" value={appointment.id} />
                          <input type="hidden" name="usageId" value={usage.id} />
                          <select
                            name="conditionIn"
                            aria-label={`Tình trạng khi nhận lại ${usage.equipmentName}`}
                            defaultValue="good"
                            className="h-9 rounded-md border border-border bg-background px-2 text-sm"
                          >
                            <option value="good">Tốt</option>
                            <option value="damaged">Hư hỏng</option>
                          </select>
                          <SubmitButton pendingLabel="Đang nhận...">Nhận lại</SubmitButton>
                        </form>
                      ) : (
                        <Badge tone="info">Đang mượn</Badge>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {canLendEquipment ? (
                availableEquipment.length > 0 ? (
                  <form action={checkOutEquipmentAction} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="appointmentId" value={appointment.id} />
                    <select
                      name="equipmentId"
                      aria-label="Thiết bị cần xuất"
                      required
                      className="h-9 min-w-56 rounded-md border border-border bg-background px-2 text-sm"
                    >
                      {availableEquipment.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} · {item.serialNumber}
                        </option>
                      ))}
                    </select>
                    <SubmitButton pendingLabel="Đang xuất...">Xuất thiết bị</SubmitButton>
                  </form>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Chi nhánh không còn thiết bị sẵn sàng.
                  </p>
                )
              ) : null}
            </CardContent>
          </Card>
</>
            ) },
            { id: "history", label: "Lịch sử", content: (
<>
          <Card>
            <CardHeader>
              <CardTitle>Thời gian thực tế</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Check-in</p>
                <p className="mt-1 font-medium text-foreground">
                  {appointment.checkInAt ? formatDateTime(appointment.checkInAt) : "Chưa check-in"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Check-out</p>
                <p className="mt-1 font-medium text-foreground">
                  {appointment.checkOutAt ? formatDateTime(appointment.checkOutAt) : "Chưa check-out"}
                </p>
              </div>
            </CardContent>
          </Card>
</>
            ) },
          ]}
        />

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Khách hàng & đơn hàng</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Khách hàng</p>
                <Link
                  href={`/manage/customers/${appointment.customerId}`}
                  className="mt-1 block font-medium text-foreground hover:text-primary"
                >
                  {appointment.customerName}
                </Link>
                <p className="tabular-nums text-muted-foreground">{appointment.customerPhone}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Đơn hàng</p>
                <Link
                  href={`/manage/orders/${appointment.orderId}`}
                  className="mt-1 block font-mono text-sm font-medium text-foreground hover:text-primary"
                >
                  {appointment.orderCode}
                </Link>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Thao tác</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {appointment.status === "scheduled" && canCheck ? (
                <form action={checkInAppointmentAction}>
                  <input type="hidden" name="appointmentId" value={appointment.id} />
                  <SubmitButton pendingLabel="Đang check-in...">
                    Check-in buổi chụp
                  </SubmitButton>
                </form>
              ) : null}
              {appointment.status === "checked_in" && canCheck ? (
                <form action={checkOutAppointmentAction}>
                  <input type="hidden" name="appointmentId" value={appointment.id} />
                  <SubmitButton pendingLabel="Đang check-out...">
                    Check-out buổi chụp
                  </SubmitButton>
                </form>
              ) : null}
              {appointment.status === "completed" ? (
                <p className="text-sm text-muted-foreground">
                  Buổi chụp đã hoàn tất. Đơn hàng đã chuyển sang bước hậu kỳ.
                </p>
              ) : null}
              {appointment.status === "cancelled" ? (
                <p className="text-sm text-muted-foreground">Lịch đã hủy.</p>
              ) : null}
              {hasPermission(actor.permissions, "lichchup.xoa") && appointment.status === "scheduled" ? (
                <CancelAppointmentDialog appointmentId={appointment.id} />
              ) : null}
              {!canCheck && appointment.status !== "completed" ? (
                <p className="text-xs text-muted-foreground">
                  Bạn chỉ có quyền xem lịch này.
                </p>
              ) : null}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Quy tắc lịch</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-muted-foreground">
              <p className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                Kiểm tra giờ làm việc, ca làm và nghỉ phép.
              </p>
              <p>Xung đột phòng/nhân sự bị chặn trong transaction ghi.</p>
              <p>Buffer 30 phút áp dụng giữa hai ca.</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
