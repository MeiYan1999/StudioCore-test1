import { ListToolbar } from "@/components/shared/list-toolbar";
import Link from "next/link";
import { CalendarDays, CalendarPlus, FileText, Plus, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { BookingSheet } from "@/components/scheduling/booking-sheet";
import { GoogleCalendarSyncDialog } from "@/components/scheduling/google-calendar-sync-dialog";
import { GoogleSyncStatus } from "@/components/scheduling/google-sync-status";
import { getGoogleSyncStatus } from "@/lib/services/google-calendar-sync-service";
import { retryGoogleCalendarSyncAction } from "@/lib/actions/google-calendar-actions";
import { GoogleCalendarLiveRefresh } from "@/components/scheduling/google-calendar-live-refresh";
import { ContractCreateModal } from "@/components/orders/contract-create-modal";
import { canCreateScheduledContract, hasPermission } from "@/lib/auth/permissions";
import { requireActor } from "@/lib/auth/session";
import { disconnectGoogleCalendarAction, setShareExternalEventsAction } from "@/lib/actions/google-calendar-actions";
import { getDb } from "@/lib/db/client";
import { getOrCreateCalendarFeedToken } from "@/lib/services/ical-service";
import {
  canManageGoogleCalendar,
  canViewGoogleCalendar,
  getGoogleCalendarConfig,
  getGoogleCalendarConnection,
  getGoogleCalendarSnapshot,
  type GoogleCalendarEvent,
} from "@/lib/services/google-calendar-service";
import {
  APPOINTMENT_STATUS_META,
  type AppointmentStatus,
} from "@/lib/scheduling/status";
import {
  formatDateKey,
  formatTimeLabel,
  getTodayKey,
} from "@/lib/scheduling/time";
import {
  getCalendarData,
  type CalendarAppointment,
  type CalendarView,
} from "@/lib/services/appointment-service";
import { canRecordPayment, orderAssigneeOptions, listOrderOptions } from "@/lib/services/order-service";
import { listRooms } from "@/lib/services/room-service";
import { listServices } from "@/lib/services/catalog-service";
import { getTenantSettings } from "@/lib/services/settings-service";
import { cn } from "@/lib/utils";

export const metadata = {
  title: "Lịch chụp",
};

type SearchParams = {
  date?: string;
  view?: string;
  branchId?: string;
  photographerId?: string;
  roomId?: string;
  googleCalendar?: string;
  prefillStart?: string;
  prefillEnd?: string;
};

type DisplayEvent = CalendarAppointment | GoogleCalendarEvent;

function displayEventKey(event: DisplayEvent) {
  return "kind" in event ? `google:${event.id}` : event.id;
}

function mergeEvents(appointments: CalendarAppointment[], events: GoogleCalendarEvent[] = []) {
  return [...appointments, ...events].sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
}

const VIEWS: { value: CalendarView; label: string }[] = [
  { value: "day", label: "Ngày" },
  { value: "week", label: "Tuần" },
  { value: "month", label: "Tháng" },
  { value: "timeline", label: "Timeline" },
];

function buildQuery(filters: SearchParams): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  return params.toString();
}

function buildHref(
  current: SearchParams,
  overrides: Partial<SearchParams>,
): string {
  const query = buildQuery({ ...current, ...overrides });
  return query ? `/manage/calendar?${query}` : "/manage/calendar";
}

function eventColor(colorKey: string): string {
  let hash = 0;
  for (let index = 0; index < colorKey.length; index += 1) {
    hash = (hash * 31 + colorKey.charCodeAt(index)) % 360;
  }
  return `hsl(${hash} 62% 42%)`;
}

function EventCard({
  appointment,
  compact = false,
}: {
  appointment: DisplayEvent;
  compact?: boolean;
}) {
  if ("kind" in appointment) {
    return (
      <article
        className={cn(
          "rounded-lg border border-border border-l-4 border-l-sky-500 bg-surface p-2.5",
          compact ? "text-xs" : "text-sm",
        )}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold tabular-nums text-foreground">{appointment.timeLabel}</span>
          <Badge tone="info" className="px-1.5 py-0 text-[10px]">Google Calendar</Badge>
        </div>
        <p className="mt-1 truncate font-medium text-foreground" title={appointment.title}>{appointment.title}</p>
        {appointment.createHref ? (
          <Link href={appointment.createHref} className="mt-1 inline-block text-xs text-primary hover:underline">
            Tạo lịch chụp từ sự kiện này
          </Link>
        ) : null}
      </article>
    );
  }
  const meta = APPOINTMENT_STATUS_META[appointment.status];

  return (
    <Link
      href={`/manage/calendar/${appointment.id}`}
      className={cn(
        "block rounded-lg border border-border border-l-4 bg-surface p-2.5 transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-[var(--focus)]",
        compact ? "text-xs" : "text-sm",
      )}
      style={{ borderLeftColor: eventColor(appointment.colorKey) }}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-semibold tabular-nums text-foreground">
          {formatTimeLabel(appointment.startAt)}–{formatTimeLabel(appointment.endAt)}
        </span>
        <Badge tone={meta.tone} className="px-1.5 py-0 text-[10px]">
          {meta.label}
        </Badge>
        {appointment.googleSyncError ? (
          <span title={appointment.googleSyncError} aria-label={`Lỗi đồng bộ Google Lịch: ${appointment.googleSyncError}`} className="text-[var(--warning)]">
            <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        ) : null}
      </div>
      <p className="mt-1 truncate font-medium text-foreground">
        {appointment.customerName}
      </p>
      <p className="truncate text-xs text-muted-foreground">
        {appointment.orderCode}
        {appointment.roomName ? ` · ${appointment.roomName}` : ""}
        {appointment.photographerName ? ` · ${appointment.photographerName}` : ""}
      </p>
    </Link>
  );
}

function StatusLegend() {
  return (
    <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
      {(["scheduled", "checked_in", "completed", "cancelled"] as AppointmentStatus[]).map(
        (status) => (
          <span key={status} className="inline-flex items-center gap-1.5">
            <Badge tone={APPOINTMENT_STATUS_META[status].tone}>
              {APPOINTMENT_STATUS_META[status].label}
            </Badge>
          </span>
        ),
      )}
    </div>
  );
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "lichchup.xem")) {
    return <ForbiddenState description="Vai trò của bạn không có quyền xem lịch chụp." />;
  }

  const params = await searchParams;
  const todayKey = getTodayKey();
  const date = params.date ?? todayKey;
  const view = (VIEWS.some((item) => item.value === params.view)
    ? params.view
    : "week") as CalendarView;

  const data = getCalendarData(getDb(), actor, {
    date,
    view,
    branchId: params.branchId,
    photographerId: params.photographerId,
    roomId: params.roomId,
  });
  const canManage = hasPermission(actor.permissions, "lichchup.sua");
  const canCreateContract = canCreateScheduledContract(actor);
  const rooms = listRooms(getDb(), actor);
  const assignees = orderAssigneeOptions(getDb(), actor, "lichchup.xem");
  const orders = canManage ? listOrderOptions(getDb(), actor, "lichchup.sua") : [];
  const services = canCreateContract && hasPermission(actor.permissions, "orders.view") ? listServices(getDb(), actor) : [];
  const tenantSettings = getTenantSettings(getDb(), actor.tenantId);
  const defaultBranchId = actor.activeBranchId ?? actor.branches[0]?.id ?? "";
  const feedToken = getOrCreateCalendarFeedToken(getDb(), actor.tenantId);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://studiocore.io.vn";
  const googleConfig = getGoogleCalendarConfig();
  const googleConnection = getGoogleCalendarConnection(getDb(), actor.tenantId);
  const googleVisible = googleConnection && canViewGoogleCalendar(actor, googleConnection, data.branchId) &&
    !data.roomId && !data.photographerId && data.days.length > 0;
  const google = googleConfig && googleVisible
    ? await getGoogleCalendarSnapshot(googleConfig, googleConnection, data.rangeStartKey, data.rangeEndKey)
    : null;
  const displayDays = data.days.map((day) => ({
    ...day,
    events: mergeEvents(
      day.appointments,
      google?.days.get(day.dateKey)?.map((event) =>
        canManage
          ? {
              ...event,
              createHref: `/manage/calendar?${new URLSearchParams({ date: event.prefillStart.slice(0, 10), prefillStart: event.prefillStart, prefillEnd: event.prefillEnd }).toString()}`,
            }
          : event,
      ),
    ),
  }));
  const dayEvents = displayDays[0]?.events ?? [];
  const timelineDays = displayDays.filter(({ events }) => events.length);

  const studioBankConfig = {
    bankBin: tenantSettings["payment.bankBin"] || "970422",
    bankName: tenantSettings["payment.bankName"] || "MBBank",
    accountNumber: tenantSettings["payment.bankAccountNumber"] || "",
    accountName: tenantSettings["payment.bankAccountName"] || actor.tenantName,
  };

  const contractModalProps = {
    canCollectDeposit: canRecordPayment(actor),
    branches: actor.branches,
    services,
    rooms,
    assignees,
    defaultBranchId,
    studioBankConfig,
  };

  const currentFilters: SearchParams = {
    date: data.dateKey,
    view: data.view,
    branchId: data.branchId ?? undefined,
    photographerId: data.photographerId ?? undefined,
    roomId: data.roomId ?? undefined,
  };

  return (
    <div>
      <PageHeader
        title="Lịch chụp"
        description={`${data.rangeLabel} · ${data.appointments.length + (google?.count ?? 0)} lịch trong phạm vi xem.`}
        actions={
          <>
            <GoogleCalendarSyncDialog
              feedToken={feedToken}
              siteUrl={siteUrl}
              inbound={canManageGoogleCalendar(actor) ? {
                configured: !!googleConfig,
                connection: googleConnection ? { branchId: googleConnection.branchId, calendarId: googleConnection.calendarId } : null,
                branches: actor.branches,
                defaultBranchId,
                disconnectAction: disconnectGoogleCalendarAction.bind(null, buildQuery(currentFilters)),
                shareExternalEvents: googleConnection?.shareExternalEvents ?? true,
                shareAction: setShareExternalEventsAction.bind(null, buildQuery(currentFilters)),
                result: typeof params.googleCalendar === "string" ? params.googleCalendar : undefined,
              } : null}
            />
            {canCreateContract ? (
              <ContractCreateModal
                {...contractModalProps}
                defaultDate={data.dateKey}
                trigger={
                  <Button variant="outline">
                    <FileText className="h-4 w-4 mr-1.5" aria-hidden="true" />
                    Thêm hợp đồng
                  </Button>
                }
              />
            ) : null}
            {canManage ? (
              <BookingSheet
                canSetCrewWages={hasPermission(actor.permissions, "luong.caidat")}
                orders={orders}
                rooms={rooms}
                assignees={assignees}
                branches={actor.branches}
                defaultBranchId={defaultBranchId}
                defaultDate={data.dateKey}
                prefill={
                  params.prefillStart && params.prefillEnd && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(params.prefillStart) && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(params.prefillEnd)
                    ? { startAt: params.prefillStart, endAt: params.prefillEnd }
                    : undefined
                }
                contractModalProps={canCreateContract ? contractModalProps : undefined}
              />
            ) : null}
          </>
        }
      />

      {google ? <GoogleCalendarLiveRefresh /> : null}
      {googleConnection && googleVisible ? (
        <div className="mb-3">
          <GoogleSyncStatus
            initial={getGoogleSyncStatus(getDb(), actor.tenantId)}
            canManage={canManageGoogleCalendar(actor)}
            retryAction={retryGoogleCalendarSyncAction.bind(null, buildQuery(currentFilters))}
          />
        </div>
      ) : null}
      {googleVisible && (!google || google.status !== "ok") ? (
        <p role="status" className="mb-4 rounded-lg border border-border bg-surface p-3 text-sm text-muted-foreground">
          {google?.status === "reconnect"
            ? "Không còn quyền đọc Google Calendar. Chủ studio cần kết nối lại."
            : google
              ? "Tạm thời không đọc được Google Calendar. Lịch StudioCore vẫn hiển thị bình thường."
              : "Kết nối Google Calendar chưa được cấu hình trên máy chủ."}
        </p>
      ) : null}

      <div className="mb-4 rounded-lg border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1" role="tablist" aria-label="Chế độ xem lịch">
            {VIEWS.map((item) => (
              <Button
                key={item.value}
                asChild
                variant={data.view === item.value ? "primary" : "ghost"}
                size="sm"
              >
                <Link
                  href={buildHref(currentFilters, { view: item.value })}
                  role="tab"
                  aria-selected={data.view === item.value}
                >
                  {item.label}
                </Link>
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={buildHref(currentFilters, { date: data.prevDateKey })}>
                Trước
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={buildHref(currentFilters, { date: todayKey, view: "day" })}>
                Hôm nay
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={buildHref(currentFilters, { date: data.nextDateKey })}>
                Sau
              </Link>
            </Button>
            <span className="text-sm font-medium text-foreground">
              {data.monthLabel ?? formatDateKey(data.dateKey)}
            </span>
          </div>
        </div>

        <ListToolbar
          dates={[{ name: "date", label: "Ngày", value: data.dateKey }]}
          filters={[
            ...(actor.branches.length > 1
              ? [{ name: "branchId", label: "Chi nhánh", value: data.branchId ?? "", allowAll: actor.role === "owner", options: actor.branches.map((branch) => ({ value: branch.id, label: branch.name })) }]
              : []),
            { name: "photographerId", label: "Thợ chụp", value: data.photographerId ?? "", options: assignees.photographers.map((member) => ({ value: member.id, label: member.name })) },
            { name: "roomId", label: "Phòng", value: data.roomId ?? "", options: rooms.map((room) => ({ value: room.id, label: room.name })) },
          ]}
          hidden={{ view: data.view }}
          clearHref="/manage/calendar"
        />
        <div className="mt-3">
          <StatusLegend />
        </div>
      </div>

      {data.view === "day" ? (
        <section aria-label="Lịch ngày" className="space-y-3">
          {dayEvents.map((appointment) => (
            <EventCard key={displayEventKey(appointment)} appointment={appointment} />
          ))}
          {data.appointments.length === 0 ? (
            <EmptyState
              icon={<CalendarDays className="h-6 w-6" aria-hidden="true" />}
              title={dayEvents.length > 0 ? "Chưa có lịch chụp StudioCore trong ngày" : "Chưa có lịch trong ngày"}
              description="Chọn ngày khác hoặc thêm hợp đồng mới / xếp lịch chụp cho ngày này."
              action={
                canManage ? (
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    {canCreateContract ? <ContractCreateModal
                      {...contractModalProps}
                      defaultDate={data.dateKey}
                      trigger={
                        <Button size="sm" variant="primary">
                          <FileText className="mr-1.5 h-4 w-4" />
                          + Thêm hợp đồng mới
                        </Button>
                      }
                    /> : null}
                    <BookingSheet
                      canSetCrewWages={hasPermission(actor.permissions, "luong.caidat")}
                      orders={orders}
                      rooms={rooms}
                      assignees={assignees}
                      branches={actor.branches}
                      defaultBranchId={defaultBranchId}
                      defaultDate={data.dateKey}
                      contractModalProps={canCreateContract ? contractModalProps : undefined}
                      trigger={
                        <Button size="sm" variant="outline">
                          <CalendarPlus className="mr-1.5 h-4 w-4" />
                          Xếp lịch đơn có sẵn
                        </Button>
                      }
                    />
                  </div>
                ) : undefined
              }
            />
          ) : (
            <>
              {canManage ? (
                <div className="pt-2 flex items-center gap-2">
                  {canCreateContract ? <ContractCreateModal
                    {...contractModalProps}
                    defaultDate={data.dateKey}
                    trigger={
                      <Button variant="primary" size="sm" className="gap-1.5">
                        <FileText className="h-4 w-4" />
                        + Thêm hợp đồng ngày này
                      </Button>
                    }
                  /> : null}
                  <BookingSheet
                    canSetCrewWages={hasPermission(actor.permissions, "luong.caidat")}
                    orders={orders}
                    rooms={rooms}
                    assignees={assignees}
                    branches={actor.branches}
                    defaultBranchId={defaultBranchId}
                    defaultDate={data.dateKey}
                    contractModalProps={canCreateContract ? contractModalProps : undefined}
                    trigger={
                      <Button variant="outline" size="sm" className="gap-1.5">
                        <CalendarPlus className="h-4 w-4" />
                        Xếp lịch đơn có sẵn
                      </Button>
                    }
                  />
                </div>
              ) : null}
            </>
          )}
        </section>
      ) : null}

      {data.view === "week" ? (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <div className="grid min-w-[980px] grid-cols-7 divide-x divide-border">
            {displayDays.map((day) => (
              <div key={day.dateKey} className="min-h-64 p-2 flex flex-col justify-between">
                <div>
                  <div
                    className={cn(
                      "mb-2 flex items-center justify-between rounded-lg px-2 py-1 text-xs",
                      day.isToday ? "bg-accent text-accent-foreground font-semibold" : "text-muted-foreground",
                    )}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium">{day.weekdayLabel}</span>
                      <span className="tabular-nums">{day.label.slice(0, 5)}</span>
                    </div>
                    {canCreateContract ? (
                      <ContractCreateModal
                        {...contractModalProps}
                        defaultDate={day.dateKey}
                        trigger={
                          <button
                            type="button"
                            className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-surface hover:text-primary transition-colors"
                            title={`Thêm hợp đồng ngày ${day.label}`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        }
                      />
                    ) : null}
                  </div>
                  <div className="space-y-2">
                    {day.events.map((appointment) => (
                      <EventCard key={displayEventKey(appointment)} appointment={appointment} compact />
                    ))}
                    {day.appointments.length === 0 ? (
                      canManage ? (
                        <div className="flex flex-col gap-1.5 rounded-lg border border-dashed border-border/80 p-3 text-center">
                          {canCreateContract ? <ContractCreateModal
                            {...contractModalProps}
                            defaultDate={day.dateKey}
                            trigger={
                              <button
                                type="button"
                                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-md bg-primary/10 text-xs font-semibold text-primary hover:bg-primary hover:text-primary-foreground transition-all"
                              >
                                <FileText className="h-3.5 w-3.5" />
                                <span>+ Thêm hợp đồng</span>
                              </button>
                            }
                          /> : null}
                          <BookingSheet
                            canSetCrewWages={hasPermission(actor.permissions, "luong.caidat")}
                            orders={orders}
                            rooms={rooms}
                            assignees={assignees}
                            branches={actor.branches}
                            defaultBranchId={defaultBranchId}
                            defaultDate={day.dateKey}
                            contractModalProps={canCreateContract ? contractModalProps : undefined}
                            trigger={
                              <button
                                type="button"
                                className="w-full flex items-center justify-center gap-1 py-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
                              >
                                <CalendarPlus className="h-3 w-3" />
                                <span>Xếp lịch đơn có sẵn</span>
                              </button>
                            }
                          />
                        </div>
                      ) : day.events.length === 0 ? (
                        <p className="px-1 text-xs text-muted-foreground">Trống</p>
                      ) : null
                    ) : null}
                  </div>
                </div>
                {canManage && day.appointments.length > 0 ? (
                  <div className="pt-2 flex items-center gap-1">
                    {canCreateContract ? <ContractCreateModal
                      {...contractModalProps}
                      defaultDate={day.dateKey}
                      trigger={
                        <button
                          type="button"
                          className="flex-1 py-1 rounded border border-border/80 text-[11px] font-medium text-muted-foreground hover:border-primary/50 hover:text-primary flex items-center justify-center gap-1 transition-all"
                        >
                          <FileText className="h-3 w-3" />
                          <span>+ HĐ</span>
                        </button>
                      }
                    /> : null}
                    <BookingSheet
                      canSetCrewWages={hasPermission(actor.permissions, "luong.caidat")}
                      orders={orders}
                      rooms={rooms}
                      assignees={assignees}
                      branches={actor.branches}
                      defaultBranchId={defaultBranchId}
                      defaultDate={day.dateKey}
                      contractModalProps={canCreateContract ? contractModalProps : undefined}
                      trigger={
                        <button
                          type="button"
                          className="flex-1 py-1 rounded border border-border/80 text-[11px] font-medium text-muted-foreground hover:border-primary/50 hover:text-primary flex items-center justify-center gap-1 transition-all"
                        >
                          <CalendarPlus className="h-3 w-3" />
                          <span>+ Lịch</span>
                        </button>
                      }
                    />
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {data.view === "month" ? (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <div className="grid min-w-[900px] grid-cols-7 border-b border-border bg-surface-muted text-center text-xs font-medium text-muted-foreground">
            {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((label) => (
              <div key={label} className="py-2">
                {label}
              </div>
            ))}
          </div>
          <div className="grid min-w-[900px] grid-cols-7">
            {displayDays.map((day) => (
              <div
                key={day.dateKey}
                className={cn(
                  "group relative min-h-28 border-b border-r border-border p-1.5 transition-colors hover:bg-accent/10",
                  !day.isCurrentMonth && "bg-surface-muted/50 text-muted-foreground",
                  day.isToday && "bg-accent/40",
                )}
              >
                <div className="flex items-center justify-between mb-1">
                  <Link
                    href={buildHref(currentFilters, { view: "day", date: day.dateKey })}
                    className="inline-block rounded px-1 text-xs font-medium tabular-nums hover:text-primary"
                  >
                    {day.dateKey.slice(8)}
                  </Link>
                  {canCreateContract ? (
                    <ContractCreateModal
                      {...contractModalProps}
                      defaultDate={day.dateKey}
                      trigger={
                        <button
                          type="button"
                          className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground opacity-70 hover:opacity-100 hover:bg-surface hover:text-primary transition-all sm:opacity-0 sm:group-hover:opacity-100"
                          title={`Thêm hợp đồng ngày ${day.dateKey}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      }
                    />
                  ) : null}
                </div>
                <div className="space-y-1">
                  {day.events.slice(0, 3).map((appointment) => (
                    <EventCard key={displayEventKey(appointment)} appointment={appointment} compact />
                  ))}
                  {day.events.length > 3 ? (
                    <p className="px-1 text-[10px] text-muted-foreground">
                      +{day.events.length - 3} lịch khác
                    </p>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {data.view === "timeline" ? (
        <div className="space-y-5">
          {timelineDays.length === 0 ? (
            <EmptyState
              icon={<CalendarDays className="h-6 w-6" aria-hidden="true" />}
              title="Chưa có lịch trong 30 ngày"
              description="Dùng nút Xếp lịch để tạo buổi chụp đầu tiên trong khoảng này."
            />
          ) : (
            timelineDays
              .map((day) => (
                <section key={day.dateKey} aria-label={`Lịch ngày ${day.label}`}>
                  <h2 className="mb-2 text-sm font-semibold text-foreground">
                    {day.weekdayLabel}, {day.label}
                  </h2>
                  <div className="grid gap-2 lg:grid-cols-2">
                    {day.events.map((appointment) => (
                      <EventCard key={displayEventKey(appointment)} appointment={appointment} />
                    ))}
                  </div>
                </section>
              ))
          )}
        </div>
      ) : null}
    </div>
  );
}
