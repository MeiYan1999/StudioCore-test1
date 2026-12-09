import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import type { AppDb } from "@/lib/db/client";
import { appointments, googleCalendarConnections, notifications } from "@/lib/db/schema";
import { encryptSecret } from "@/lib/security/secret-crypto";
import {
  ensureGoogleChannel,
  handleGoogleCalendarWebhook,
  pullGoogleChanges,
  resetGoogleSyncPullClock,
  runGoogleCalendarSync,
  pushAppointmentsToGoogle,
} from "@/lib/services/google-calendar-sync-service";
import { getGoogleCalendarSnapshot } from "@/lib/services/google-calendar-service";
import { createHash } from "node:crypto";
import { permissionsForRole } from "@/lib/auth/permissions";
import type { ActorContext } from "@/lib/auth/types";
import { inboxBookings } from "@/lib/db/schema";
import { canViewGoogleCalendar, saveGoogleCalendarConnectionFromSignup, setShareExternalEvents, completeGoogleCalendarOAuth } from "@/lib/services/google-calendar-service";
import { tenants } from "@/lib/db/schema";
import { updateBooking } from "@/lib/omnichannel/booking";
import { createTestDb } from "../helpers/test-db";

const config = {
  clientId: "dummy",
  clientSecret: "dummy-secret",
  redirectUri: new URL("https://www.studiocore.io.vn/api/calendar/google/callback"),
};
const TENANT = "tenant-demo";
const SCHEDULED = "appointment-demo-04";
const OTHER_SCHEDULED = "appointment-demo-06";
const COMPLETED = "appointment-demo-01";

type FakeEvent = { id: string; etag: string; status?: string; start: { dateTime: string }; end: { dateTime: string }; extendedProperties?: { private: Record<string, string> } };

class FakeGoogle {
  events = new Map<string, FakeEvent>();
  calls: { method: string; path: string }[] = [];
  changed: FakeEvent[] = [];
  gone = false;
  version = 0;
  private bump() {
    this.version += 1;
    return `"etag-${this.version}"`;
  }
  edit(id: string, patch: Partial<FakeEvent>) {
    const current = this.events.get(id)!;
    const next = { ...current, ...patch, etag: this.bump() };
    this.events.set(id, next);
    this.changed.push(next);
  }
  handler = async (input: URL | string | Request, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url);
    const method = init?.method ?? "GET";
    this.calls.push({ method, path: url.pathname + (url.search ? "?" : "") });
    const json = (body: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status });
    if (url.hostname === "oauth2.googleapis.com") return json({ access_token: "token", expires_in: 3600 });
    if (url.pathname.endsWith("/channels/stop")) return json({}, 204);
    if (url.pathname.endsWith("/events/watch")) return json({ resourceId: "res-1", expiration: String(Date.now() + 7 * 86_400_000) });
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    const idMatch = url.pathname.match(/\/events\/([^/]+)$/);
    if (method === "POST") {
      const id = `ev-${this.events.size + 1}`;
      const event = { id, etag: this.bump(), ...body } as FakeEvent;
      this.events.set(id, event);
      return json(event);
    }
    if (method === "PATCH" && idMatch) {
      const current = this.events.get(decodeURIComponent(idMatch[1]!));
      if (!current) return json({}, 404);
      const next = { ...current, ...body, etag: this.bump() };
      this.events.set(current.id, next);
      return json(next);
    }
    if (method === "DELETE" && idMatch) {
      const existed = this.events.delete(decodeURIComponent(idMatch[1]!));
      return json({}, existed ? 204 : 404);
    }
    if (method === "GET") {
      const property = url.searchParams.get("privateExtendedProperty");
      if (property) {
        const [, value] = property.split("=");
        const items = [...this.events.values()].filter((event) => event.extendedProperties?.private.studiocoreAppointmentId === value);
        return json({ items });
      }
      if (url.searchParams.has("syncToken")) {
        if (this.gone) {
          this.gone = false;
          return json({ error: {} }, 410);
        }
        const items = this.changed;
        this.changed = [];
        return json({ items, nextSyncToken: "sync-2" });
      }
      return json({ items: [...this.events.values()], nextSyncToken: "sync-1", accessRole: "owner" });
    }
    return json({}, 400);
  };
  inserts() {
    return this.calls.filter((call) => call.method === "POST" && call.path.endsWith("/events")).length;
  }
}

let db: AppDb;
let google: FakeGoogle;

function connect(overrides: Partial<typeof googleCalendarConnections.$inferInsert> = {}) {
  db.delete(googleCalendarConnections).run();
  db.insert(googleCalendarConnections)
    .values({
      tenantId: TENANT,
      branchId: "branch-demo-q1",
      calendarId: "primary",
      refreshTokenEncrypted: encryptSecret("refresh"),
      canWrite: true,
      ...overrides,
    })
    .run();
}

const row = (id: string) => db.select().from(appointments).where(eq(appointments.id, id)).get()!;
const iso = (value: string) => new Date(`${value}+07:00`).toISOString();

beforeEach(() => {
  db = createTestDb();
  google = new FakeGoogle();
  vi.stubGlobal("fetch", vi.fn(google.handler));
  connect();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("đẩy lịch lên Google", () => {
  it("chèn một lần rồi patch khi đổi, không chèn lần hai", async () => {
    await pushAppointmentsToGoogle(db, config, TENANT);
    const first = row(SCHEDULED);
    expect(first.googleEventId).toBeTruthy();
    expect(first.googleEtag).toBeTruthy();
    const insertsAfterFirst = google.inserts();
    await pushAppointmentsToGoogle(db, config, TENANT);
    expect(google.inserts()).toBe(insertsAfterFirst);
    db.update(appointments).set({ notes: "đổi", updatedAt: new Date(Date.now() + 5000) }).where(eq(appointments.id, SCHEDULED)).run();
    await pushAppointmentsToGoogle(db, config, TENANT);
    expect(google.inserts()).toBe(insertsAfterFirst);
    expect(google.calls.some((call) => call.method === "PATCH")).toBe(true);
    const body = google.events.get(first.googleEventId!)!;
    expect(body.extendedProperties?.private).toMatchObject({ studiocoreAppointmentId: SCHEDULED, studiocoreTenantId: TENANT });
    expect(JSON.stringify(body)).not.toMatch(/0900000|₫|VND/);
  });

  it("xoá sự kiện khi lịch bị huỷ", async () => {
    await pushAppointmentsToGoogle(db, config, TENANT);
    const eventId = row(SCHEDULED).googleEventId!;
    db.update(appointments).set({ status: "cancelled", updatedAt: new Date(Date.now() + 5000) }).where(eq(appointments.id, SCHEDULED)).run();
    await pushAppointmentsToGoogle(db, config, TENANT);
    expect(google.events.has(eventId)).toBe(false);
    expect(row(SCHEDULED).googleEventId).toBeNull();
  });

  it("nối lại sự kiện cũ theo thuộc tính private sau khi kết nối lại", async () => {
    await pushAppointmentsToGoogle(db, config, TENANT);
    const eventId = row(SCHEDULED).googleEventId!;
    db.update(appointments).set({ googleEventId: null, googleEtag: null, googleSyncedAt: null }).where(eq(appointments.tenantId, TENANT)).run();
    const before = google.events.size;
    await pushAppointmentsToGoogle(db, config, TENANT);
    expect(row(SCHEDULED).googleEventId).toBe(eventId);
    expect(google.events.size).toBe(before);
  });

  it("kết nối chỉ đọc không bao giờ ghi lên Google", async () => {
    connect({ canWrite: false });
    const result = await pushAppointmentsToGoogle(db, config, TENANT);
    expect(result.pushed).toBe(0);
    expect(google.calls.filter((call) => call.method !== "GET" && !call.path.includes("oauth2"))).toHaveLength(0);
  });
});

describe("kéo thay đổi từ Google", () => {
  async function synced() {
    await pushAppointmentsToGoogle(db, config, TENANT);
    return row(SCHEDULED).googleEventId!;
  }

  it("bỏ qua tiếng vọng của chính mình theo etag", async () => {
    const id = await synced();
    google.changed.push(google.events.get(id)!);
    const before = row(SCHEDULED).updatedAt.getTime();
    await pullGoogleChanges(db, config, TENANT);
    expect(row(SCHEDULED).updatedAt.getTime()).toBe(before);
  });

  it("đổi giờ trên Google đổi lịch đang ở trạng thái đã lên lịch", async () => {
    const id = await synced();
    db.update(googleCalendarConnections).set({ syncToken: "sync-1" }).run();
    google.edit(id, { start: { dateTime: iso("2026-11-20T10:00:00") }, end: { dateTime: iso("2026-11-20T12:00:00") } });
    await pullGoogleChanges(db, config, TENANT);
    expect(row(SCHEDULED).startAt.toISOString()).toBe(iso("2026-11-20T10:00:00"));
  });

  it("đổi giờ trùng lịch khác bị từ chối, khôi phục sự kiện và báo", async () => {
    const id = await synced();
    db.update(googleCalendarConnections).set({ syncToken: "sync-1" }).run();
    const original = row(SCHEDULED).startAt.toISOString();
    const noticesBefore = db.select().from(notifications).all().length;
    google.edit(id, { start: { dateTime: iso("2026-12-05T10:00:00") }, end: { dateTime: iso("2026-12-05T12:00:00") } });
    await pullGoogleChanges(db, config, TENANT);
    expect(row(SCHEDULED).startAt.toISOString()).toBe(original);
    expect(google.events.get(id)!.start.dateTime).toBe(original);
    expect(db.select().from(notifications).all().length).toBeGreaterThan(noticesBefore);
    expect(row(OTHER_SCHEDULED).startAt.toISOString()).toBe(iso("2026-12-05T09:00:00"));
  });

  it("đổi giờ lịch đã check-in bị khôi phục", async () => {
    const id = await synced();
    db.update(googleCalendarConnections).set({ syncToken: "sync-1" }).run();
    db.update(appointments).set({ status: "checked_in" }).where(eq(appointments.id, SCHEDULED)).run();
    const original = row(SCHEDULED).startAt.toISOString();
    google.edit(id, { start: { dateTime: iso("2026-11-20T10:00:00") }, end: { dateTime: iso("2026-11-20T12:00:00") } });
    await pullGoogleChanges(db, config, TENANT);
    expect(row(SCHEDULED).startAt.toISOString()).toBe(original);
    expect(google.events.get(id)!.start.dateTime).toBe(original);
  });

  it("xoá trên Google huỷ lịch đã lên lịch, tạo lại với lịch đã hoàn tất", async () => {
    await pushAppointmentsToGoogle(db, config, TENANT);
    const scheduledEvent = row(SCHEDULED).googleEventId!;
    db.update(appointments).set({ googleEventId: "ev-done", googleEtag: '"x"', googleSyncedAt: new Date() }).where(eq(appointments.id, COMPLETED)).run();
    google.events.set("ev-done", { id: "ev-done", etag: '"y"', start: { dateTime: iso("2026-10-01T09:00:00") }, end: { dateTime: iso("2026-10-01T13:00:00") }, extendedProperties: { private: { studiocoreAppointmentId: COMPLETED, studiocoreTenantId: TENANT } } });
    db.update(googleCalendarConnections).set({ syncToken: "sync-1" }).run();
    google.changed.push(
      { ...google.events.get(scheduledEvent)!, etag: '"gone-1"', status: "cancelled" },
      { ...google.events.get("ev-done")!, etag: '"gone-2"', status: "cancelled" },
    );
    await pullGoogleChanges(db, config, TENANT);
    expect(row(SCHEDULED)).toMatchObject({ status: "cancelled", cancelReason: "Xoá trên Google Lịch" });
    expect(row(COMPLETED).status).toBe("completed");
    expect(row(COMPLETED).googleEventId).toBeNull();
    db.update(appointments).set({ startAt: new Date(Date.now() - 86_400_000), endAt: new Date(Date.now() - 80_000_000) }).where(eq(appointments.id, COMPLETED)).run();
    await pushAppointmentsToGoogle(db, config, TENANT);
    expect(row(COMPLETED).googleEventId).toBeTruthy();
  });

  it("410 xoá sync token và đồng bộ lại từ đầu", async () => {
    await synced();
    db.update(googleCalendarConnections).set({ syncToken: "stale" }).run();
    google.gone = true;
    await pullGoogleChanges(db, config, TENANT);
    const connection = db.select().from(googleCalendarConnections).get()!;
    expect(connection.syncToken).toBe("sync-1");
  });

  it("bỏ qua sự kiện của studio khác hoặc không có mã của mình", async () => {
    const id = await synced();
    db.update(googleCalendarConnections).set({ syncToken: "sync-1" }).run();
    const original = row(SCHEDULED).startAt.toISOString();
    const moved = { start: { dateTime: iso("2026-11-20T10:00:00") }, end: { dateTime: iso("2026-11-20T12:00:00") } };
    google.changed.push(
      { ...google.events.get(id)!, ...moved, etag: '"o-1"', extendedProperties: { private: { studiocoreAppointmentId: SCHEDULED, studiocoreTenantId: "tenant-other" } } },
      { id: "plain", etag: '"p-1"', ...moved },
    );
    await pullGoogleChanges(db, config, TENANT);
    expect(row(SCHEDULED).startAt.toISOString()).toBe(original);
  });
});

describe("webhook và kênh thời gian thực", () => {
  async function withChannel(origin = "https://studio.example.com") {
    await ensureGoogleChannel(db, config, TENANT, { force: true, origin });
    return db.select().from(googleCalendarConnections).get()!;
  }

  it("từ chối sai kênh, sai token, sai resource; chấp nhận hợp lệ", async () => {
    const secret = "known-secret";
    connect({ channelId: "chan-1", channelResourceId: "res-1", channelTokenHash: createHash("sha256").update(secret).digest("hex"), channelExpiresAt: new Date(Date.now() + 86_400_000 * 3) });
    const call = (headers: Record<string, string>) => handleGoogleCalendarWebhook(db, new Headers(headers), config);
    expect((await call({})).status).toBe(404);
    expect((await call({ "x-goog-channel-id": "unknown", "x-goog-channel-token": secret, "x-goog-resource-id": "res-1" })).status).toBe(404);
    expect((await call({ "x-goog-channel-id": "chan-1", "x-goog-channel-token": "wrong", "x-goog-resource-id": "res-1" })).status).toBe(404);
    expect((await call({ "x-goog-channel-id": "chan-1", "x-goog-channel-token": secret, "x-goog-resource-id": "other" })).status).toBe(404);
    expect((await call({ "x-goog-channel-id": "chan-1", "x-goog-channel-token": secret, "x-goog-resource-id": "res-1", "x-goog-resource-state": "exists" })).status).toBe(200);
  });

  it("đăng ký kênh bằng https và chỉ lưu băm của token; gia hạn thay kênh cũ", async () => {
    const first = await withChannel();
    expect(first.channelId).toBeTruthy();
    expect(first.channelTokenHash).toMatch(/^[0-9a-f]{64}$/);
    const watch = google.calls.find((call) => call.path.endsWith("/events/watch"));
    expect(watch).toBeTruthy();
    const second = await withChannel();
    expect(second.channelId).not.toBe(first.channelId);
    expect(google.calls.some((call) => call.path.endsWith("/channels/stop"))).toBe(true);
  });

  it("không đăng ký kênh khi địa chỉ công khai không phải https", async () => {
    const result = await withChannel("http://localhost:3000");
    expect(result.channelId).toBeNull();
  });
});

describe("snapshot", () => {
  it("ẩn sự kiện mang mã lịch của StudioCore", async () => {
    const connection = db.select().from(googleCalendarConnections).get()!;
    google.events.set("own", { id: "own", etag: '"1"', start: { dateTime: iso("2026-11-20T10:00:00") }, end: { dateTime: iso("2026-11-20T11:00:00") }, extendedProperties: { private: { studiocoreAppointmentId: "a" } } });
    google.events.set("foreign", { id: "foreign", etag: '"2"', start: { dateTime: iso("2026-11-20T12:00:00") }, end: { dateTime: iso("2026-11-20T13:00:00") } });
    const snapshot = await getGoogleCalendarSnapshot(config, connection, "2026-11-19", "2026-11-22");
    expect(snapshot.count).toBe(1);
  });
});

describe("đặt lịch từ Inbox", () => {
  it("huỷ booking Inbox làm bộ đối soát xoá sự kiện Google ở lần đẩy kế tiếp", async () => {
    await pushAppointmentsToGoogle(db, config, TENANT);
    const eventId = row(SCHEDULED).googleEventId!;
    expect(google.events.has(eventId)).toBe(true);
    const order = db.select({ id: appointments.orderId }).from(appointments).where(eq(appointments.id, SCHEDULED)).get()!;
    const serviceId = (db.all(sql`SELECT id FROM services WHERE tenant_id = ${TENANT} LIMIT 1`) as { id: string }[])[0]!.id;
    db.insert(inboxBookings)
      .values({ id: "booking-gcal", tenantId: TENANT, serviceId, orderId: order.id, appointmentId: SCHEDULED, status: "held", expiresAt: Date.now() + 3_600_000, source: "test", requestKey: "gcal-1" })
      .run();
    const branches = (db.all(sql`SELECT id, name FROM branches WHERE tenant_id = ${TENANT}`) as { id: string; name: string }[]);
    const actor = {
      sessionId: "s", tenantId: TENANT, tenantSlug: "demo", tenantName: "Demo", tenantPlan: "pro", staffId: "staff-sc-owner", staffName: "Owner", staffCode: "SC-OWNER", staffEmail: null,
      role: "owner", permissions: [...permissionsForRole("owner")], branches, activeBranchId: null, readOnly: false, canChangePassword: true,
    } as ActorContext;
    const before = row(SCHEDULED).updatedAt.getTime();
    await new Promise((resolve) => setTimeout(resolve, 5));
    updateBooking(db, actor, "booking-gcal", { action: "cancel", key: "cancel-gcal-1", reference: "Khách huỷ" });
    expect(row(SCHEDULED).status).toBe("cancelled");
    expect(row(SCHEDULED).updatedAt.getTime()).toBeGreaterThan(before);
    await pushAppointmentsToGoogle(db, config, TENANT);
    expect(google.events.has(eventId)).toBe(false);
    expect(row(SCHEDULED).googleEventId).toBeNull();
  });
});

describe("bản ghi xoá chỉ có id", () => {
  it("huỷ lịch đã liên kết theo google_event_id dù thiếu metadata", async () => {
    await pushAppointmentsToGoogle(db, config, TENANT);
    const eventId = row(SCHEDULED).googleEventId!;
    db.update(googleCalendarConnections).set({ syncToken: "sync-1" }).run();
    google.changed.push({ id: eventId, status: "cancelled" } as FakeEvent);
    await pullGoogleChanges(db, config, TENANT);
    expect(row(SCHEDULED)).toMatchObject({ status: "cancelled", cancelReason: "Xoá trên Google Lịch" });
  });

  it("bản ghi xoá khớp id của chi nhánh/studio khác thì không làm gì", async () => {
    await pushAppointmentsToGoogle(db, config, TENANT);
    const eventId = row(SCHEDULED).googleEventId!;
    db.update(googleCalendarConnections).set({ syncToken: "sync-1", branchId: "branch-demo-thu-duc" }).run();
    google.changed.push({ id: eventId, status: "cancelled" } as FakeEvent);
    await pullGoogleChanges(db, config, TENANT);
    expect(row(SCHEDULED).status).toBe("scheduled");
    db.update(googleCalendarConnections).set({ branchId: "branch-demo-q1" }).run();
    db.update(appointments).set({ branchId: "branch-demo-thu-duc" }).where(eq(appointments.id, SCHEDULED)).run();
    google.changed.push({ id: eventId, status: "cancelled" } as FakeEvent);
    await pullGoogleChanges(db, config, TENANT);
    expect(row(SCHEDULED).status).toBe("scheduled");
  });
});

describe("studio hết hạn gói", () => {
  const lapse = () => db.update(tenants).set({ planExpiresAt: new Date(Date.now() - 90 * 86_400_000) }).where(eq(tenants.id, TENANT)).run();
  const renew = () => db.update(tenants).set({ planExpiresAt: new Date(Date.now() + 90 * 86_400_000) }).where(eq(tenants.id, TENANT)).run();

  it("webhook hợp lệ không đổi lịch, token giữ nguyên, không đẩy; gia hạn xong thì áp dụng", async () => {
    await pushAppointmentsToGoogle(db, config, TENANT);
    const eventId = row(SCHEDULED).googleEventId!;
    const secret = "known-secret";
    db.update(googleCalendarConnections)
      .set({ syncToken: "sync-1", channelId: "chan-1", channelResourceId: "res-1", channelTokenHash: createHash("sha256").update(secret).digest("hex"), channelExpiresAt: new Date(Date.now() + 86_400_000 * 3) })
      .run();
    lapse();
    const original = row(SCHEDULED).startAt.toISOString();
    google.edit(eventId, { start: { dateTime: iso("2026-11-20T10:00:00") }, end: { dateTime: iso("2026-11-20T12:00:00") } });
    const headers = new Headers({ "x-goog-channel-id": "chan-1", "x-goog-channel-token": secret, "x-goog-resource-id": "res-1", "x-goog-resource-state": "exists" });
    expect((await handleGoogleCalendarWebhook(db, headers, config)).status).toBe(200);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(row(SCHEDULED).startAt.toISOString()).toBe(original);
    expect(db.select().from(googleCalendarConnections).get()!.syncToken).toBe("sync-1");
    google.calls.length = 0;
    db.update(appointments).set({ notes: "x", updatedAt: new Date(Date.now() + 5000) }).where(eq(appointments.id, SCHEDULED)).run();
    expect((await pushAppointmentsToGoogle(db, config, TENANT)).pushed).toBe(0);
    expect(google.calls.filter((call) => call.method !== "GET")).toHaveLength(0);
    expect((await pullGoogleChanges(db, config, TENANT)).processed).toBe(0);
    renew();
    await pullGoogleChanges(db, config, TENANT);
    expect(row(SCHEDULED).startAt.toISOString()).toBe(iso("2026-11-20T10:00:00"));
  });
});

describe("chia sẻ sự kiện Google khác", () => {
  const actorFor = (role: string) => ({ role, tenantId: TENANT, permissions: [...permissionsForRole(role as never)], branches: [{ id: "branch-demo-q1", name: "Q1" }], activeBranchId: null, readOnly: false } as unknown as ActorContext);

  it("liên kết lúc đăng ký lưu false: lễ tân không thấy sự kiện Google khác, chủ studio thấy; bật thì thấy", () => {
    db.delete(googleCalendarConnections).run();
    expect(saveGoogleCalendarConnectionFromSignup(db, { tenantId: TENANT, branchId: "branch-demo-q1", refreshToken: "r", scopes: "https://www.googleapis.com/auth/calendar.events" })).toBe(true);
    const connection = db.select().from(googleCalendarConnections).get()!;
    expect(connection.shareExternalEvents).toBe(false);
    expect(canViewGoogleCalendar(actorFor("receptionist"), connection, null)).toBe(false);
    expect(canViewGoogleCalendar(actorFor("owner"), connection, null)).toBe(true);
    expect(setShareExternalEvents(db, { ...actorFor("owner"), sessionId: "s" } as ActorContext, true)).toBe(true);
    const shared = db.select().from(googleCalendarConnections).get()!;
    expect(canViewGoogleCalendar(actorFor("receptionist"), shared, null)).toBe(true);
  });

  it("kết nối thủ công giữ hiển thị (true); công tắc chỉ dành cho chủ studio", async () => {
    expect(db.select().from(googleCalendarConnections).get()!.shareExternalEvents).toBe(true);
    const receptionist = { ...actorFor("receptionist"), sessionId: "s" } as ActorContext;
    expect(setShareExternalEvents(db, receptionist, false)).toBe(false);
    expect(db.select().from(googleCalendarConnections).get()!.shareExternalEvents).toBe(true);
    void completeGoogleCalendarOAuth;
  });
});

describe("worker kéo thay đổi bất kể kênh", () => {
  const liveChannel = () =>
    db.update(googleCalendarConnections)
      .set({ syncToken: "sync-1", channelId: "chan-1", channelResourceId: "res-1", channelTokenHash: "h", channelExpiresAt: new Date(Date.now() + 3 * 86_400_000) })
      .run();
  const listCalls = () => google.calls.filter((call) => call.method === "GET").length;
  const moveInGoogle = (eventId: string) =>
    google.edit(eventId, { start: { dateTime: iso("2026-11-20T10:00:00") }, end: { dateTime: iso("2026-11-20T12:00:00") } });

  beforeEach(() => resetGoogleSyncPullClock());

  it("hết hạn gói, kênh còn sống, Google đổi giờ trong thời gian đó: gia hạn xong worker kế tiếp tự áp dụng", async () => {
    await pushAppointmentsToGoogle(db, config, TENANT);
    const eventId = row(SCHEDULED).googleEventId!;
    liveChannel();
    db.update(tenants).set({ planExpiresAt: new Date(Date.now() - 90 * 86_400_000) }).where(eq(tenants.id, TENANT)).run();
    const original = row(SCHEDULED).startAt.toISOString();
    moveInGoogle(eventId);
    await runGoogleCalendarSync(db, TENANT, config);
    expect(row(SCHEDULED).startAt.toISOString()).toBe(original);
    db.update(tenants).set({ planExpiresAt: new Date(Date.now() + 90 * 86_400_000) }).where(eq(tenants.id, TENANT)).run();
    await runGoogleCalendarSync(db, TENANT, config);
    expect(row(SCHEDULED).startAt.toISOString()).toBe(iso("2026-11-20T10:00:00"));
  });

  it("kênh còn sống và vừa kéo 1 phút trước: không kéo; 6 phút trước: kéo", async () => {
    let clock = Date.now();
    const now = () => clock;
    liveChannel();
    await runGoogleCalendarSync(db, TENANT, config, { now });
    const afterFirst = listCalls();
    clock += 60_000;
    await runGoogleCalendarSync(db, TENANT, config, { now });
    const pullsBefore = db.select().from(googleCalendarConnections).get()!.syncToken;
    expect(pullsBefore).toBe("sync-2");
    google.changed.push({ id: "x", etag: '"x"', start: { dateTime: iso("2026-11-20T10:00:00") }, end: { dateTime: iso("2026-11-20T11:00:00") } });
    db.update(googleCalendarConnections).set({ syncToken: "sync-marker" }).run();
    clock += 60_000;
    await runGoogleCalendarSync(db, TENANT, config, { now });
    expect(db.select().from(googleCalendarConnections).get()!.syncToken).toBe("sync-marker");
    clock += 6 * 60_000;
    await runGoogleCalendarSync(db, TENANT, config, { now });
    expect(db.select().from(googleCalendarConnections).get()!.syncToken).toBe("sync-2");
    expect(listCalls()).toBeGreaterThan(afterFirst);
  });
});
