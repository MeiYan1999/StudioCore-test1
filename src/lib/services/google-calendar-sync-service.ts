import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { AppDb } from "@/lib/db/client";
import {
  appointments,
  customers,
  googleCalendarConnections,
  notifications,
  orderItems,
  orders,
  rooms,
  staff,
  staffBranches,
  tenants,
} from "@/lib/db/schema";
import { getEnv } from "@/lib/env";
import { withKeyedMutex } from "@/lib/concurrency/keyed-mutex";
import { VIETNAM_TIME_ZONE } from "@/lib/scheduling/time";
import { decryptSecret } from "@/lib/security/secret-crypto";
import { isPlanLapsed } from "@/lib/services/plan-limits";
import {
  cancelAppointmentFromGoogle,
  rescheduleAppointmentFromGoogle,
} from "@/lib/services/appointment-service";
import {
  eventsUrl,
  getAccessToken,
  getGoogleCalendarConfig,
  GoogleCalendarError,
  type Config,
  type Connection,
} from "@/lib/services/google-calendar-service";

const ACTIVE = ["scheduled", "checked_in", "completed"] as const;
const REQUEST_TIMEOUT = 8000;
const THIRTY_DAYS = 30 * 86_400_000;
const failures = new Map<string, { count: number; retryAt: number }>();

class HttpError extends Error {
  constructor(readonly status: number) {
    super(`Google Calendar HTTP ${status}`);
  }
}

async function gfetch(config: Config, connection: Connection, url: URL | string, init: RequestInit = {}) {
  const token = await getAccessToken(config, connection.refreshTokenEncrypted);
  const response = await fetch(url, {
    ...init,
    headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT),
  });
  return response;
}

async function gjson(config: Config, connection: Connection, url: URL | string, init: RequestInit = {}, okStatuses: number[] = []) {
  const response = await gfetch(config, connection, url, init);
  if (!response.ok && !okStatuses.includes(response.status)) throw new HttpError(response.status);
  if (response.status === 204) return null;
  return (await response.json().catch(() => null)) as unknown;
}

const eventResultSchema = z.object({ id: z.string(), etag: z.string().optional() });

/** Lapsed or inactive studios are read-only: no inbound changes applied, nothing pushed, sync token untouched. */
export function isGoogleSyncPaused(db: AppDb, tenantId: string): boolean {
  const tenant = db
    .select({ status: tenants.status, plan: tenants.plan, planExpiresAt: tenants.planExpiresAt })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .get();
  return !tenant || tenant.status !== "active" || isPlanLapsed(tenant.planExpiresAt, new Date(), tenant.plan);
}

function getConnection(db: AppDb, tenantId: string) {
  return db.select().from(googleCalendarConnections).where(eq(googleCalendarConnections.tenantId, tenantId)).get();
}

function siteOrigin() {
  return new URL(getEnv().NEXT_PUBLIC_SITE_URL).origin;
}

type EventBody = Record<string, unknown>;

function buildEventBody(db: AppDb, appointment: typeof appointments.$inferSelect): EventBody {
  const order = db.select().from(orders).where(eq(orders.id, appointment.orderId)).get();
  const customer = order ? db.select({ name: customers.name }).from(customers).where(eq(customers.id, order.customerId)).get() : null;
  const room = appointment.roomId ? db.select({ name: rooms.name }).from(rooms).where(eq(rooms.id, appointment.roomId)).get() : null;
  const crewIds = [appointment.photographerId, appointment.makeupId, appointment.editorId].filter((id): id is string => Boolean(id));
  const crew = crewIds.length ? db.select({ name: staff.name }).from(staff).where(inArray(staff.id, crewIds)).all() : [];
  const orderCode = order?.code ?? "";
  const firstItem = order ? db.select({ name: orderItems.name }).from(orderItems).where(eq(orderItems.orderId, order.id)).get() : null;
  const title = firstItem?.name ?? "Lịch chụp";
  const location = [room?.name, order?.location].filter(Boolean).join(" · ");
  return {
    summary: `${[orderCode, customer?.name].filter(Boolean).join(" · ")} — ${title}`.trim(),
    start: { dateTime: appointment.startAt.toISOString(), timeZone: VIETNAM_TIME_ZONE },
    end: { dateTime: appointment.endAt.toISOString(), timeZone: VIETNAM_TIME_ZONE },
    ...(location ? { location } : {}),
    description: [`${siteOrigin()}/manage/calendar/${appointment.id}`, crew.length ? `Ê-kíp: ${crew.map((c) => c.name).join(", ")}` : ""].filter(Boolean).join("\n"),
    extendedProperties: { private: { studiocoreAppointmentId: appointment.id, studiocoreTenantId: appointment.tenantId } },
  };
}

function saveSyncResult(db: AppDb, appointmentId: string, values: { eventId?: string | null; etag?: string | null; error?: string | null; syncedAt?: Date | null }) {
  db.update(appointments)
    .set({
      ...(values.eventId !== undefined ? { googleEventId: values.eventId } : {}),
      ...(values.etag !== undefined ? { googleEtag: values.etag } : {}),
      googleSyncError: values.error ?? null,
      ...(values.syncedAt !== undefined ? { googleSyncedAt: values.syncedAt } : {}),
    })
    .where(eq(appointments.id, appointmentId))
    .run();
}

async function findExistingEvent(config: Config, connection: Connection, appointmentId: string) {
  const url = eventsUrl(connection.calendarId);
  url.search = new URLSearchParams({
    privateExtendedProperty: `studiocoreAppointmentId=${appointmentId}`,
    showDeleted: "false",
    maxResults: "1",
    fields: "items(id,etag)",
  }).toString();
  const data = z.object({ items: z.array(eventResultSchema).optional() }).safeParse(await gjson(config, connection, url));
  return data.success ? (data.data.items?.[0] ?? null) : null;
}

export async function pushAppointmentsToGoogle(db: AppDb, config: Config, tenantId: string): Promise<{ pushed: number; failed: number }> {
  const connection = getConnection(db, tenantId);
  if (!connection || !connection.canWrite || isGoogleSyncPaused(db, tenantId)) return { pushed: 0, failed: 0 };
  const now = Date.now();
  const rows = db
    .select()
    .from(appointments)
    .where(
      and(
        eq(appointments.tenantId, tenantId),
        eq(appointments.branchId, connection.branchId),
        or(
          and(isNull(appointments.googleEventId), inArray(appointments.status, [...ACTIVE]), sql`${appointments.startAt} >= ${now - THIRTY_DAYS}`, isNull(appointments.archivedAt)),
          sql`${appointments.googleEventId} IS NOT NULL AND (${appointments.googleSyncedAt} IS NULL OR ${appointments.updatedAt} > ${appointments.googleSyncedAt} OR ${appointments.googleEtag} IS NULL)`,
        ),
      ),
    )
    .all();
  let pushed = 0;
  let failed = 0;
  for (const appointment of rows) {
    const backoff = failures.get(appointment.id);
    if (backoff && backoff.retryAt > now) continue;
    try {
      const active = (ACTIVE as readonly string[]).includes(appointment.status) && !appointment.archivedAt;
      const stamp = new Date(Math.max(Date.now(), appointment.updatedAt.getTime()));
      if (!active) {
        if (appointment.googleEventId) {
          const url = `${eventsUrl(connection.calendarId).toString()}/${encodeURIComponent(appointment.googleEventId)}`;
          const response = await gfetch(config, connection, url, { method: "DELETE" });
          if (!response.ok && ![404, 410].includes(response.status)) throw new HttpError(response.status);
          saveSyncResult(db, appointment.id, { eventId: null, etag: null, syncedAt: stamp });
        }
      } else {
        const body = buildEventBody(db, appointment);
        let eventId = appointment.googleEventId;
        let result: z.infer<typeof eventResultSchema>;
        if (eventId) {
          const url = `${eventsUrl(connection.calendarId).toString()}/${encodeURIComponent(eventId)}`;
          const response = await gfetch(config, connection, url, { method: "PATCH", body: JSON.stringify(body) });
          if (response.status === 404 || response.status === 410) {
            eventId = null;
          } else if (!response.ok) {
            throw new HttpError(response.status);
          } else {
            result = eventResultSchema.parse(await response.json());
            saveSyncResult(db, appointment.id, { eventId: result.id, etag: result.etag ?? null, syncedAt: stamp });
          }
        }
        if (!eventId) {
          const existing = await findExistingEvent(config, connection, appointment.id);
          if (existing) {
            const url = `${eventsUrl(connection.calendarId).toString()}/${encodeURIComponent(existing.id)}`;
            result = eventResultSchema.parse(await gjson(config, connection, url, { method: "PATCH", body: JSON.stringify(body) }));
          } else {
            result = eventResultSchema.parse(await gjson(config, connection, eventsUrl(connection.calendarId), { method: "POST", body: JSON.stringify(body) }));
          }
          saveSyncResult(db, appointment.id, { eventId: result.id, etag: result.etag ?? null, syncedAt: stamp });
        }
      }
      failures.delete(appointment.id);
      pushed += 1;
    } catch (error) {
      failed += 1;
      const count = (failures.get(appointment.id)?.count ?? 0) + 1;
      failures.set(appointment.id, { count, retryAt: Date.now() + Math.min(15 * 60_000, 2 ** count * 15_000) });
      saveSyncResult(db, appointment.id, { error: error instanceof HttpError ? `Google trả lỗi ${error.status}` : "Không đồng bộ được lên Google Lịch" });
    }
  }
  if (rows.length > 0) {
    db.update(googleCalendarConnections)
      .set({ lastSyncedAt: new Date(), lastError: failed > 0 ? "Một số lịch chưa đồng bộ được" : null })
      .where(eq(googleCalendarConnections.tenantId, tenantId))
      .run();
  }
  return { pushed, failed };
}

const boundarySchema = z.object({ date: z.string().optional(), dateTime: z.string().optional() });
const pulledEventSchema = z.object({
  id: z.string(),
  etag: z.string().optional(),
  status: z.string().optional(),
  start: boundarySchema.optional(),
  end: boundarySchema.optional(),
  extendedProperties: z.object({ private: z.record(z.string(), z.string()).optional() }).optional(),
});
const listSchema = z.object({
  items: z.array(z.unknown()).optional(),
  nextPageToken: z.string().optional(),
  nextSyncToken: z.string().optional(),
});

function notifyRevert(db: AppDb, appointment: typeof appointments.$inferSelect, content: string) {
  const managers = db
    .select({ id: staff.id })
    .from(staff)
    .innerJoin(staffBranches, eq(staffBranches.staffId, staff.id))
    .where(and(eq(staff.tenantId, appointment.tenantId), eq(staffBranches.branchId, appointment.branchId), inArray(staff.role, ["manager", "owner"])))
    .all()
    .map((row) => row.id);
  const recipients = [...new Set([appointment.createdBy, ...managers])];
  db.insert(notifications)
    .values(
      recipients.map((userId) => ({
        id: crypto.randomUUID(),
        tenantId: appointment.tenantId,
        userId,
        type: "appointment",
        title: "Google Lịch đã được khôi phục",
        content,
        link: `/manage/calendar/${appointment.id}`,
        createdAt: new Date(),
      })),
    )
    .run();
}

async function revertEvent(db: AppDb, config: Config, connection: Connection, appointment: typeof appointments.$inferSelect) {
  const url = `${eventsUrl(connection.calendarId).toString()}/${encodeURIComponent(appointment.googleEventId ?? "")}`;
  const body = buildEventBody(db, appointment);
  const result = eventResultSchema.parse(await gjson(config, connection, url, { method: "PATCH", body: JSON.stringify(body) }));
  saveSyncResult(db, appointment.id, { eventId: result.id, etag: result.etag ?? null, syncedAt: new Date() });
}

async function processEvent(db: AppDb, config: Config, connection: Connection, raw: unknown) {
  const parsed = pulledEventSchema.safeParse(raw);
  if (!parsed.success) return;
  const event = parsed.data;
  const props = event.extendedProperties?.private;
  let appointment: typeof appointments.$inferSelect | undefined;
  if (event.status === "cancelled") {
    appointment = db
      .select()
      .from(appointments)
      .where(
        and(
          eq(appointments.googleEventId, event.id),
          eq(appointments.tenantId, connection.tenantId),
          eq(appointments.branchId, connection.branchId),
        ),
      )
      .get();
  } else {
    const appointmentId = props?.studiocoreAppointmentId;
    if (!appointmentId || props?.studiocoreTenantId !== connection.tenantId) return;
    appointment = db
      .select()
      .from(appointments)
      .where(and(eq(appointments.id, appointmentId), eq(appointments.tenantId, connection.tenantId)))
      .get();
  }
  if (!appointment || appointment.googleEventId !== event.id) return;
  const appointmentId = appointment.id;
  if (event.etag && event.etag === appointment.googleEtag) return;

  if (event.status === "cancelled") {
    if (appointment.status === "scheduled") {
      cancelAppointmentFromGoogle(db, { tenantId: connection.tenantId, appointmentId, reason: "Xoá trên Google Lịch" });
      saveSyncResult(db, appointmentId, { eventId: null, etag: null, syncedAt: new Date() });
    } else if (appointment.status === "checked_in" || appointment.status === "completed") {
      saveSyncResult(db, appointmentId, { eventId: null, etag: null, syncedAt: null });
      notifyRevert(db, appointment, `Sự kiện Google của lịch đã check-in/hoàn tất bị xoá nên đã được tạo lại: ${appointment.id}.`);
    } else {
      saveSyncResult(db, appointmentId, { eventId: null, etag: null });
    }
    return;
  }

  const startValue = event.start?.dateTime;
  const endValue = event.end?.dateTime;
  if (!startValue || !endValue) {
    if (appointment.status === "scheduled" && (event.start?.date || event.end?.date)) {
      await revertEvent(db, config, connection, appointment);
      notifyRevert(db, appointment, "Lịch trên Google bị đổi thành cả ngày/không hợp lệ nên đã được khôi phục.");
    }
    return;
  }
  const startAt = new Date(startValue);
  const endAt = new Date(endValue);
  if (startAt.getTime() === appointment.startAt.getTime() && endAt.getTime() === appointment.endAt.getTime()) {
    saveSyncResult(db, appointmentId, { etag: event.etag ?? appointment.googleEtag, syncedAt: appointment.googleSyncedAt });
    return;
  }
  if (appointment.status !== "scheduled") {
    await revertEvent(db, config, connection, appointment);
    notifyRevert(db, appointment, "Lịch đã check-in hoặc hoàn tất nên giờ trên Google đã được khôi phục.");
    return;
  }
  const result = rescheduleAppointmentFromGoogle(db, { tenantId: connection.tenantId, appointmentId, startAt, endAt });
  if (result.ok) {
    saveSyncResult(db, appointmentId, { etag: event.etag ?? null, syncedAt: null });
    return;
  }
  await revertEvent(db, config, connection, appointment);
  notifyRevert(db, appointment, `Lịch trên Google bị trùng/không hợp lệ nên đã được khôi phục: ${result.conflict}`);
}

export async function pullGoogleChanges(db: AppDb, config: Config, tenantId: string): Promise<{ processed: number }> {
  const connection = getConnection(db, tenantId);
  if (!connection || isGoogleSyncPaused(db, tenantId)) return { processed: 0 };
  let processed = 0;
  let syncToken = connection.syncToken;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const url = eventsUrl(connection.calendarId);
      const params: Record<string, string> = { showDeleted: "true", maxResults: "250", singleEvents: "false",
        fields: "nextPageToken,nextSyncToken,items(id,etag,status,start(date,dateTime),end(date,dateTime),extendedProperties/private)" };
      if (syncToken) params.syncToken = syncToken;
      else params.timeMin = new Date(Date.now() - THIRTY_DAYS).toISOString();
      url.search = new URLSearchParams(params).toString();
      let nextSyncToken: string | undefined;
      for (let page = 0; page < 20; page += 1) {
        const data = listSchema.parse(await gjson(config, connection, url));
        for (const item of data.items ?? []) {
          await processEvent(db, config, connection, item);
          processed += 1;
        }
        if (data.nextPageToken) {
          url.searchParams.set("pageToken", data.nextPageToken);
          continue;
        }
        nextSyncToken = data.nextSyncToken;
        break;
      }
      db.update(googleCalendarConnections)
        .set({ syncToken: nextSyncToken ?? syncToken, lastSyncedAt: new Date(), lastError: null })
        .where(eq(googleCalendarConnections.tenantId, tenantId))
        .run();
      return { processed };
    } catch (error) {
      if (error instanceof HttpError && error.status === 410 && attempt === 0) {
        syncToken = null;
        db.update(googleCalendarConnections).set({ syncToken: null }).where(eq(googleCalendarConnections.tenantId, tenantId)).run();
        continue;
      }
      db.update(googleCalendarConnections)
        .set({ lastError: error instanceof GoogleCalendarError && error.reconnect ? "Cần kết nối lại Google Lịch" : "Không đọc được thay đổi từ Google Lịch" })
        .where(eq(googleCalendarConnections.tenantId, tenantId))
        .run();
      return { processed };
    }
  }
  return { processed };
}

const hashToken = (value: string) => createHash("sha256").update(value).digest("hex");

export async function ensureGoogleChannel(db: AppDb, config: Config, tenantId: string, options: { force?: boolean; origin?: string } = {}) {
  const connection = getConnection(db, tenantId);
  if (!connection || !connection.canWrite) return false;
  const origin = options.origin ?? siteOrigin();
  if (!origin.startsWith("https://")) return false;
  const expiring = !connection.channelExpiresAt || connection.channelExpiresAt.getTime() < Date.now() + 24 * 3_600_000;
  if (connection.channelId && !expiring && !options.force) return true;
  if (connection.channelId && connection.channelResourceId) await stopChannel(config, connection);
  const channelId = crypto.randomUUID();
  const secret = randomBytes(24).toString("base64url");
  try {
    const url = `${eventsUrl(connection.calendarId).toString()}/watch`;
    const data = z
      .object({ resourceId: z.string(), expiration: z.union([z.string(), z.number()]).optional() })
      .parse(
        await gjson(config, connection, url, {
          method: "POST",
          body: JSON.stringify({ id: channelId, type: "web_hook", address: `${origin}/api/calendar/google/webhook`, token: secret }),
        }),
      );
    db.update(googleCalendarConnections)
      .set({
        channelId,
        channelResourceId: data.resourceId,
        channelTokenHash: hashToken(secret),
        channelExpiresAt: data.expiration ? new Date(Number(data.expiration)) : new Date(Date.now() + 6 * 86_400_000),
      })
      .where(eq(googleCalendarConnections.tenantId, tenantId))
      .run();
    return true;
  } catch {
    db.update(googleCalendarConnections)
      .set({ channelId: null, channelResourceId: null, channelTokenHash: null, channelExpiresAt: null })
      .where(eq(googleCalendarConnections.tenantId, tenantId))
      .run();
    return false;
  }
}

export async function stopChannel(config: Config, connection: Pick<Connection, "refreshTokenEncrypted" | "channelId" | "channelResourceId" | "calendarId">) {
  if (!connection.channelId || !connection.channelResourceId) return;
  try {
    await gfetch(config, connection as Connection, "https://www.googleapis.com/calendar/v3/channels/stop", {
      method: "POST",
      body: JSON.stringify({ id: connection.channelId, resourceId: connection.channelResourceId }),
    });
  } catch {
    /* best effort */
  }
}

const PULL_INTERVAL_WITH_CHANNEL_MS = 5 * 60_000;
const lastPullAt = new Map<string, number>();

export function resetGoogleSyncPullClock() {
  lastPullAt.clear();
}

export async function runGoogleCalendarSync(
  db: AppDb,
  tenantId: string,
  configOverride?: Config | null,
  options: { now?: () => number } = {},
) {
  const config = configOverride ?? getGoogleCalendarConfig();
  if (!config) return;
  const now = options.now ?? Date.now;
  await withKeyedMutex([`gcal-sync:${tenantId}`], async () => {
    const connection = getConnection(db, tenantId);
    if (!connection || !connection.canWrite || isGoogleSyncPaused(db, tenantId)) return;
    await pushAppointmentsToGoogle(db, config, tenantId);
    const live = connection.channelId && connection.channelExpiresAt && connection.channelExpiresAt.getTime() > now();
    const last = lastPullAt.get(tenantId);
    if (!live || last === undefined || now() - last >= PULL_INTERVAL_WITH_CHANNEL_MS) {
      await pullGoogleChanges(db, config, tenantId);
      lastPullAt.set(tenantId, now());
    }
    await ensureGoogleChannel(db, config, tenantId);
  });
}

const debounce = new Map<string, ReturnType<typeof setTimeout>>();

/** Fire-and-forget: never throws into callers. */
export function queueGoogleCalendarSync(tenantId: string) {
  if (!getGoogleCalendarConfig()) return;
  if (debounce.has(tenantId)) return;
  const timer = setTimeout(async () => {
    debounce.delete(tenantId);
    try {
      const { getDb } = await import("@/lib/db/client");
      await runGoogleCalendarSync(getDb(), tenantId);
    } catch (error) {
      console.error("Google Calendar sync lỗi", error instanceof Error ? error.name : "Error");
    }
  }, 1000);
  timer.unref?.();
  debounce.set(tenantId, timer);
}

export async function handleGoogleCalendarWebhook(
  db: AppDb,
  headers: Pick<Headers, "get">,
  configOverride?: Config | null,
): Promise<{ status: number }> {
  const channelId = headers.get("x-goog-channel-id");
  const token = headers.get("x-goog-channel-token");
  const resourceId = headers.get("x-goog-resource-id");
  const state = headers.get("x-goog-resource-state");
  if (!channelId || !token || !resourceId) return { status: 404 };
  const connection = db.select().from(googleCalendarConnections).where(eq(googleCalendarConnections.channelId, channelId)).get();
  const config = configOverride ?? getGoogleCalendarConfig();
  const valid =
    connection &&
    connection.channelTokenHash &&
    connection.channelResourceId === resourceId &&
    (() => {
      const actual = Buffer.from(hashToken(token));
      const expected = Buffer.from(connection.channelTokenHash!);
      return actual.length === expected.length && timingSafeEqual(actual, expected);
    })();
  if (!valid) {
    console.warn("Google Calendar webhook bị từ chối");
    if (config) void stopChannel(config, { refreshTokenEncrypted: "", calendarId: "", channelId, channelResourceId: resourceId }).catch(() => undefined);
    return { status: 404 };
  }
  if (state !== "sync" && config && !isGoogleSyncPaused(db, connection.tenantId)) {
    void withKeyedMutex([`gcal-sync:${connection.tenantId}`], () => pullGoogleChanges(db, config, connection.tenantId)).catch(() => undefined);
  }
  return { status: 200 };
}

export function getGoogleSyncStatus(db: AppDb, tenantId: string) {
  const connection = getConnection(db, tenantId);
  if (!connection) return { connected: false as const };
  return {
    connected: true as const,
    canWrite: connection.canWrite,
    lastSyncedAt: connection.lastSyncedAt?.getTime() ?? null,
    lastError: connection.lastError,
    realtime: Boolean(connection.channelId),
    paused: isGoogleSyncPaused(db, tenantId),
  };
}

