import type { BusinessMode } from "./business-modes";
import type { EquipmentRentalView } from "./services/equipment-rental-service";
import type { MakeupJobView } from "./services/makeup-job-service";

const DAY_MS = 24 * 60 * 60 * 1000;
const UPCOMING_LIMIT = 5;

/** Start of the current day in Vietnam time (UTC+7, no DST). */
export function vietnamDayStart(now: Date): Date {
  const key = new Date(now.getTime() + 7 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  return new Date(`${key}T00:00:00+07:00`);
}

export type MakeupDashboardSummary = {
  openJobs: number;
  sessionsToday: number;
  sessionsThisWeek: number;
  unassignedSessions: number;
  outstandingBalance: number;
  upcoming: {
    id: string;
    jobCode: string;
    customerName: string;
    label: string;
    startAt: Date;
    artistName: string | null;
    location: string | null;
  }[];
};

export function summarizeMakeupJobs(
  jobs: MakeupJobView[],
  now: Date,
): MakeupDashboardSummary {
  const dayStart = vietnamDayStart(now).getTime();
  const dayEnd = dayStart + DAY_MS;
  const weekEnd = dayStart + 7 * DAY_MS;
  const open = jobs.filter((job) => job.status === "booked");
  const sessions = open
    .flatMap((job) =>
      job.sessions.map((session) => ({
        id: session.id,
        jobCode: job.code,
        customerName: job.customerName,
        label: session.label,
        startAt: session.startAt,
        endAt: session.endAt,
        artistId: session.artistId,
        artistName: session.artistName,
        location: session.location,
      })),
    )
    .sort((left, right) => left.startAt.getTime() - right.startAt.getTime());
  const inRange = (start: number, end: number) =>
    sessions.filter(
      (s) => s.startAt.getTime() >= start && s.startAt.getTime() < end,
    ).length;
  const notFinished = sessions.filter(
    (session) => session.endAt.getTime() > now.getTime(),
  );

  return {
    openJobs: open.length,
    sessionsToday: inRange(dayStart, dayEnd),
    sessionsThisWeek: inRange(dayStart, weekEnd),
    unassignedSessions: notFinished.filter((session) => !session.artistId)
      .length,
    outstandingBalance: open.reduce(
      (sum, job) => sum + Math.max(0, job.balance),
      0,
    ),
    upcoming: notFinished.slice(0, UPCOMING_LIMIT).map((session) => ({
      id: session.id,
      jobCode: session.jobCode,
      customerName: session.customerName,
      label: session.label,
      startAt: session.startAt,
      artistName: session.artistName,
      location: session.location,
    })),
  };
}

export type RentalDashboardSummary = {
  reserved: number;
  checkedOut: number;
  overdue: number;
  pickupsToday: number;
  returnsToday: number;
  itemsOut: number;
  /** Rentals that need a hand-over or a return next, most urgent first. */
  upcoming: {
    id: string;
    code: string;
    customerName: string;
    kind: "pickup" | "return";
    at: Date;
    overdue: boolean;
    itemCount: number;
  }[];
};

export function summarizeEquipmentRentals(
  rentals: EquipmentRentalView[],
  now: Date,
): RentalDashboardSummary {
  const dayStart = vietnamDayStart(now).getTime();
  const dayEnd = dayStart + DAY_MS;
  const isToday = (date: Date) =>
    date.getTime() >= dayStart && date.getTime() < dayEnd;
  const reserved = rentals.filter((rental) => rental.status === "reserved");
  const checkedOut = rentals.filter(
    (rental) => rental.status === "checked_out",
  );

  const upcoming = [
    ...reserved.map((rental) => ({
      rental,
      kind: "pickup" as const,
      at: rental.startAt,
    })),
    ...checkedOut.map((rental) => ({
      rental,
      kind: "return" as const,
      at: rental.endAt,
    })),
  ]
    // Overdue returns always lead; the rest follow by time.
    .sort(
      (left, right) =>
        Number(right.kind === "return" && right.rental.overdue) -
          Number(left.kind === "return" && left.rental.overdue) ||
        left.at.getTime() - right.at.getTime(),
    )
    .slice(0, UPCOMING_LIMIT)
    .map(({ rental, kind, at }) => ({
      id: rental.id,
      code: rental.code,
      customerName: rental.customerName,
      kind,
      at,
      overdue: kind === "return" && rental.overdue,
      itemCount: rental.items.length,
    }));

  return {
    reserved: reserved.length,
    checkedOut: checkedOut.length,
    overdue: checkedOut.filter((rental) => rental.overdue).length,
    pickupsToday: reserved.filter((rental) => isToday(rental.startAt)).length,
    returnsToday: checkedOut.filter((rental) => isToday(rental.endAt)).length,
    itemsOut: checkedOut.reduce((sum, rental) => sum + rental.items.length, 0),
    upcoming,
  };
}

export type DashboardModeLayout = {
  /** The photo-shoot calendar metric and shortcut. */
  showShootCalendar: boolean;
  /** Room utilisation and photographer performance cards. */
  showStudioPerformance: boolean;
  showMakeup: boolean;
  showRentals: boolean;
  calendarLabel: string;
};

export function dashboardLayoutForMode(
  mode: BusinessMode,
): DashboardModeLayout {
  return {
    showShootCalendar: mode !== "rental",
    showStudioPerformance: mode === "studio" || mode === "studio_rental",
    showMakeup: mode === "makeup",
    showRentals: mode === "rental" || mode === "studio_rental",
    calendarLabel: mode === "makeup" ? "Lịch Job" : "Lịch chụp",
  };
}
