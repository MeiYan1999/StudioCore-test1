import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/page-header";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { RentalHouseTabs } from "@/components/wardrobe/rental-house-tabs";
import { hasPermission } from "@/lib/auth/permissions";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { vietnamDayStart } from "@/lib/mode-dashboard";
import { listRentalCalendar } from "@/lib/services/equipment-rental-service";
import { listEquipment } from "@/lib/services/equipment-service";
import { cn } from "@/lib/utils";

export const metadata = { title: "Lịch thuê thiết bị" };

const DAY_MS = 24 * 60 * 60 * 1000;
const DAYS = 14;
const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

const CELL_TONE: Record<string, string> = {
  reserved: "bg-[var(--warning)]/25 text-foreground",
  checked_out: "bg-[var(--info)]/25 text-foreground",
  returned: "bg-muted text-muted-foreground",
  overdue: "bg-[var(--danger)]/25 text-foreground",
};

const LEGEND = [
  { key: "reserved", label: "Đã đặt" },
  { key: "checked_out", label: "Đang thuê" },
  { key: "overdue", label: "Quá hạn trả" },
  { key: "returned", label: "Đã trả" },
];

export default async function EquipmentRentalCalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "schedule.view")) {
    return <ForbiddenState description="Vai trò của bạn không có quyền xem lịch thuê thiết bị." />;
  }
  const params = await searchParams;
  const now = new Date();
  const today = vietnamDayStart(now);
  const requested = /^\d{4}-\d{2}-\d{2}$/.test(params.from ?? "")
    ? new Date(`${params.from}T00:00:00+07:00`)
    : today;
  const from = Number.isNaN(requested.getTime()) ? today : requested;
  const to = new Date(from.getTime() + DAYS * DAY_MS);
  const dayKey = (date: Date) => new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const db = getDb();
  const items = listEquipment(db, actor).filter((item) => item.status !== "retired");
  const entries = listRentalCalendar(db, actor, from, to, now);
  const days = Array.from({ length: DAYS }, (_, index) => new Date(from.getTime() + index * DAY_MS));

  function cellFor(equipmentId: string, dayStart: Date) {
    const dayEnd = dayStart.getTime() + DAY_MS;
    const matches = entries.filter((entry) => {
      if (entry.equipmentId !== equipmentId) return false;
      // An overdue order keeps its equipment occupied up to now.
      const end = entry.overdue ? Math.max(entry.endAt.getTime(), now.getTime()) : entry.endAt.getTime();
      return entry.startAt.getTime() < dayEnd && end > dayStart.getTime();
    });
    // An order still open matters more than one already returned on the same day.
    const entry = matches.find((match) => match.status !== "returned") ?? matches[0];
    return entry ? { entry, more: matches.length - 1, codes: matches.map((match) => match.code) } : null;
  }

  return (
    <div>
      <PageHeader
        title="Lịch thuê thiết bị"
        description="Mỗi hàng là một thiết bị, mỗi cột là một ngày. Ô có màu là ngày thiết bị đã có đơn."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={`/manage/equipment/calendar?from=${dayKey(new Date(from.getTime() - DAYS * DAY_MS))}`}>
                ← 14 ngày trước
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/manage/equipment/calendar">Hôm nay</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={`/manage/equipment/calendar?from=${dayKey(to)}`}>14 ngày sau →</Link>
            </Button>
          </div>
        }
      />
      <RentalHouseTabs current="/manage/equipment/calendar" />

      <ul className="mb-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
        {LEGEND.map((item) => (
          <li key={item.key} className="flex items-center gap-1.5">
            <span className={cn("h-3 w-3 rounded-sm", CELL_TONE[item.key])} aria-hidden="true" />
            {item.label}
          </li>
        ))}
      </ul>

      {items.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted-foreground">
          Chưa có thiết bị. Thêm thiết bị trong Kho thiết bị để xem lịch thuê.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full min-w-[900px] border-collapse text-sm">
            <caption className="sr-only">Lịch thuê thiết bị trong 14 ngày</caption>
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 z-10 bg-surface px-3 py-2 text-left font-medium">
                  Thiết bị
                </th>
                {days.map((day) => (
                  <th
                    key={day.getTime()}
                    scope="col"
                    className={cn(
                      "border-l border-border px-1 py-2 text-center text-xs font-medium",
                      day.getTime() === today.getTime() ? "text-primary" : "text-muted-foreground",
                    )}
                  >
                    {WEEKDAYS[new Date(day.getTime() + 7 * 60 * 60 * 1000).getUTCDay()]}
                    <br />
                    {dayKey(day).slice(8)}/{dayKey(day).slice(5, 7)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-t border-border">
                  <th scope="row" className="sticky left-0 z-10 max-w-52 bg-surface px-3 py-2 text-left font-normal">
                    <Link href={`/manage/equipment/${item.id}`} className="block truncate font-medium text-foreground hover:text-primary">
                      {item.name}
                    </Link>
                    {item.status === "maintenance" ? (
                      <span className="text-xs text-[var(--warning)]">Đang bảo trì</span>
                    ) : null}
                  </th>
                  {days.map((day) => {
                    const cell = cellFor(item.id, day);
                    const entry = cell?.entry;
                    return (
                      <td key={day.getTime()} className="border-l border-border p-0.5">
                        {entry ? (
                          <Link
                            href={`/manage/equipment/rentals?q=${entry.code}`}
                            title={cell && cell.more > 0 ? cell.codes.join(", ") : `${entry.code} · ${entry.customerName}`}
                            className={cn(
                              "block truncate rounded px-1 py-1.5 text-center text-xs",
                              CELL_TONE[entry.overdue ? "overdue" : entry.status],
                            )}
                          >
                            {entry.code}
                            {cell && cell.more > 0 ? ` +${cell.more}` : ""}
                          </Link>
                        ) : (
                          <span className="block h-7" />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
