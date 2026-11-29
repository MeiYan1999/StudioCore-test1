import crypto from "node:crypto";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  ne,
  or,
} from "drizzle-orm";
import type { AppDb } from "@/lib/db/client";
import {
  albums,
  appointments,
  photos,
  services,
  studioWebsites,
  tenants,
  websiteEvents,
  websiteLeads,
  type WebsiteEvent,
} from "@/lib/db/schema";
import type { ActorContext } from "@/lib/auth/types";
import { assertPermission } from "@/lib/auth/permissions";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { signedFileUrl } from "@/lib/storage/signed-url";
import {
  defaultWebsiteConfig,
  parseWebsiteConfig,
  type WebsiteConfig,
  describeWebsiteVoucher,
  findWebsiteVoucher,
} from "@/lib/website/config";
import { websiteLeadSchema, websiteSaveSchema } from "@/lib/validators/website";
import { normalizeVietnamesePhone } from "@/lib/utils/phone";

export type WebsiteStats = {
  views: number;
  contactClicks: number;
  bookings: number;
  conversionRate: number;
};

export type WebsiteRecord = {
  id: string;
  tenantId: string;
  tenantName: string;
  slug: string;
  enabled: boolean;
  template: string | null;
  config: WebsiteConfig;
};

export type WebsiteEditorAlbum = {
  id: string;
  title: string;
  status: string;
};

export type WebsiteEditorService = {
  id: string;
  name: string;
  price: number;
  durationMinutes: number;
  description: string | null;
};

export type WebsiteLeadListItem = {
  id: string;
  name: string;
  phone: string;
  preferredDate: string | null;
  serviceName: string | null;
  message: string;
  status: string;
  createdAt: Date;
};

export type WebsitePublicData = {
  services: WebsiteEditorService[];
  albums: {
    id: string;
    title: string;
    coverUrl: string | null;
  }[];
  photos: {
    id: string;
    albumId: string;
    filename: string;
    imageUrl: string;
  }[];
  availability: {
    date: string;
    busy: boolean;
  }[];
};

const websiteEventTypes = new Set<WebsiteEvent["type"]>([
  "view",
  "contact_click",
  "booking_submit",
]);

export class WebsiteRateLimitError extends Error {
  constructor() {
    super("Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.");
    this.name = "WebsiteRateLimitError";
  }
}

function websiteBySlug(
  db: AppDb,
  slug: string,
): (typeof studioWebsites.$inferSelect & { tenantName: string }) | null {
  const row = db
    .select({
      website: studioWebsites,
      tenantName: tenants.name,
    })
    .from(studioWebsites)
    .innerJoin(tenants, eq(studioWebsites.tenantId, tenants.id))
    .where(eq(studioWebsites.slug, slug))
    .get();
  if (!row) return null;
  return { ...row.website, tenantName: row.tenantName };
}

export function getOrCreateWebsite(
  db: AppDb,
  tenantId: string,
  tenantSlug: string,
  tenantName = "",
): WebsiteRecord {
  let website = db
    .select()
    .from(studioWebsites)
    .where(eq(studioWebsites.tenantId, tenantId))
    .get();

  if (!website) {
    const tenant = db
      .select({ name: tenants.name, slug: tenants.slug })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .get();
    if (!tenant) throw new NotFoundError("Không tìm thấy studio.");
    const config = defaultWebsiteConfig();
    config.general.studioName = tenant.name;
    db.insert(studioWebsites)
      .values({
        id: crypto.randomUUID(),
        tenantId,
        slug: tenantSlug || tenant.slug,
        enabled: false,
        template: null,
        config: JSON.stringify(config),
      })
      .onConflictDoNothing()
      .run();
    website = db
      .select()
      .from(studioWebsites)
      .where(eq(studioWebsites.tenantId, tenantId))
      .get();
    if (!website) throw new NotFoundError("Không thể tạo website cho studio.");
  }

  const config = parseWebsiteConfig(website.config);
  if (!config.general.studioName && tenantName) {
    config.general.studioName = tenantName;
  }
  return {
    id: website.id,
    tenantId: website.tenantId,
    tenantName,
    slug: website.slug,
    enabled: website.enabled,
    template: website.template,
    config,
  };
}

export function getPublicWebsite(
  db: AppDb,
  slug: string,
  previewTenantId?: string | null,
): WebsiteRecord | null {
  const website = websiteBySlug(db, slug);
  if (!website || (!website.enabled && website.tenantId !== previewTenantId)) {
    return null;
  }
  const config = parseWebsiteConfig(website.config);
  if (!config.general.studioName) config.general.studioName = website.tenantName;
  return {
    id: website.id,
    tenantId: website.tenantId,
    tenantName: website.tenantName,
    slug: website.slug,
    enabled: website.enabled,
    template: website.template,
    config,
  };
}

export function isPublishedWebsiteDerivative(
  db: AppDb,
  storageKey: string,
): boolean {
  const rows = db
    .select({
      config: studioWebsites.config,
      albumId: photos.albumId,
    })
    .from(photos)
    .innerJoin(
      albums,
      and(
        eq(albums.id, photos.albumId),
        eq(albums.tenantId, photos.tenantId),
      ),
    )
    .innerJoin(
      studioWebsites,
      and(
        eq(studioWebsites.tenantId, photos.tenantId),
        eq(studioWebsites.enabled, true),
      ),
    )
    .where(
      and(
        or(
          eq(photos.thumbnailKey, storageKey),
          eq(photos.previewKey, storageKey),
        ),
        eq(photos.status, "ready"),
      ),
    )
    .all();

  return rows.some(({ config, albumId }) => {
    const websiteConfig = parseWebsiteConfig(config);
    const hasVisiblePhotoSection = websiteConfig.pageBlocks.some(
      ({ type, enabled }) =>
        enabled && (type === "featured" || type === "portfolio"),
    );
    return (
      hasVisiblePhotoSection &&
      websiteConfig.featuredAlbumIds.includes(albumId)
    );
  });
}

export function saveWebsiteConfig(
  db: AppDb,
  actor: ActorContext,
  input: unknown,
): WebsiteRecord {
  assertPermission(actor, "settings.manage");
  const parsed = websiteSaveSchema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError("Cấu hình website không hợp lệ.");
  }
  const current = getOrCreateWebsite(
    db,
    actor.tenantId,
    actor.tenantSlug,
    actor.tenantName,
  );
  db.update(studioWebsites)
    .set({
      config: JSON.stringify(parsed.data.config),
      template: parsed.data.template,
      updatedAt: new Date(),
    })
    .where(eq(studioWebsites.id, current.id))
    .run();
  return getOrCreateWebsite(db, actor.tenantId, actor.tenantSlug, actor.tenantName);
}

export function setWebsiteEnabled(
  db: AppDb,
  actor: ActorContext,
  enabled: boolean,
): WebsiteRecord {
  assertPermission(actor, "settings.manage");
  const current = getOrCreateWebsite(
    db,
    actor.tenantId,
    actor.tenantSlug,
    actor.tenantName,
  );
  db.update(studioWebsites)
    .set({ enabled, updatedAt: new Date() })
    .where(eq(studioWebsites.id, current.id))
    .run();
  return { ...current, enabled };
}

export function listWebsiteEditorAlbums(
  db: AppDb,
  tenantId: string,
): WebsiteEditorAlbum[] {
  return db
    .select({
      id: albums.id,
      title: albums.title,
      status: albums.status,
    })
    .from(albums)
    .where(eq(albums.tenantId, tenantId))
    .orderBy(asc(albums.title))
    .all();
}

export function listWebsiteEditorServices(
  db: AppDb,
  tenantId: string,
): WebsiteEditorService[] {
  return db
    .select({
      id: services.id,
      name: services.name,
      price: services.price,
      durationMinutes: services.durationMinutes,
      description: services.description,
    })
    .from(services)
    .where(and(eq(services.tenantId, tenantId), eq(services.active, true)))
    .orderBy(asc(services.name))
    .all();
}

export function listWebsiteLeads(
  db: AppDb,
  tenantId: string,
  limit = 12,
): WebsiteLeadListItem[] {
  return db
    .select({
      id: websiteLeads.id,
      name: websiteLeads.name,
      phone: websiteLeads.phone,
      preferredDate: websiteLeads.preferredDate,
      serviceName: services.name,
      message: websiteLeads.message,
      status: websiteLeads.status,
      createdAt: websiteLeads.createdAt,
    })
    .from(websiteLeads)
    .leftJoin(services, eq(websiteLeads.serviceId, services.id))
    .where(eq(websiteLeads.tenantId, tenantId))
    .orderBy(desc(websiteLeads.createdAt))
    .limit(limit)
    .all();
}

export function getWebsiteStats(
  db: AppDb,
  tenantId: string,
  now = new Date(),
): WebsiteStats {
  const since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const counts = db
    .select({ type: websiteEvents.type, value: count() })
    .from(websiteEvents)
    .where(
      and(
        eq(websiteEvents.tenantId, tenantId),
        gte(websiteEvents.createdAt, since),
      ),
    )
    .groupBy(websiteEvents.type)
    .all();
  const valueFor = (type: WebsiteEvent["type"]) =>
    counts.find((row) => row.type === type)?.value ?? 0;
  const views = valueFor("view");
  const bookings = valueFor("booking_submit");
  return {
    views,
    contactClicks: valueFor("contact_click"),
    bookings,
    conversionRate: views === 0 ? 0 : (bookings / views) * 100,
  };
}

export function recordWebsiteEvent(
  db: AppDb,
  tenantId: string,
  type: string,
  createdAt = new Date(),
): void {
  if (!websiteEventTypes.has(type as WebsiteEvent["type"])) {
    throw new ValidationError("Sự kiện website không hợp lệ.");
  }
  db.insert(websiteEvents)
    .values({
      id: crypto.randomUUID(),
      tenantId,
      type: type as WebsiteEvent["type"],
      createdAt,
    })
    .run();
}

function validDateString(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date);
}

export function createWebsiteLead(
  db: AppDb,
  slug: string,
  input: unknown,
  ip: string,
  now = new Date(),
): { id: string; tenantId: string } {
  const parsed = websiteLeadSchema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Thông tin đặt lịch không hợp lệ.",
    );
  }
  const phone = normalizeVietnamesePhone(parsed.data.phone);
  if (!phone) {
    throw new ValidationError("Số điện thoại không hợp lệ.");
  }
  if (
    parsed.data.preferredDate &&
    !validDateString(parsed.data.preferredDate)
  ) {
    throw new ValidationError("Ngày mong muốn không hợp lệ.");
  }

  return db.transaction((tx) => {
    const website = tx
      .select()
      .from(studioWebsites)
      .where(and(eq(studioWebsites.slug, slug), eq(studioWebsites.enabled, true)))
      .get();
    if (!website) throw new NotFoundError("Website không khả dụng.");

    const since = new Date(now.getTime() - 60 * 60 * 1000);
    const recentCount =
      tx
        .select({ value: count() })
        .from(websiteLeads)
        .where(and(eq(websiteLeads.ip, ip), gte(websiteLeads.createdAt, since)))
        .get()?.value ?? 0;
    if (recentCount >= 5) {
      throw new WebsiteRateLimitError();
    }

    if (parsed.data.serviceId) {
      const service = tx
        .select({ id: services.id })
        .from(services)
        .where(
          and(
            eq(services.id, parsed.data.serviceId),
            eq(services.tenantId, website.tenantId),
            eq(services.active, true),
          ),
        )
        .get();
      if (!service) throw new ValidationError("Dịch vụ đã chọn không hợp lệ.");
    }

    // Only a code checked against the studio's vouchers may carry the bracketed marker.
    let message = parsed.data.message.replace(/\[(\s*mã giảm giá)/giu, "($1");
    if (parsed.data.voucherCode) {
      const voucher = findWebsiteVoucher(
        parseWebsiteConfig(website.config),
        parsed.data.voucherCode,
      );
      if (!voucher) {
        throw new ValidationError("Mã giảm giá không hợp lệ hoặc đã hết hạn.");
      }
      const voucherNote = `[Mã giảm giá ${voucher.code}: ${describeWebsiteVoucher(voucher)}]`;
      message = `${voucherNote}\n${message}`.trim().slice(0, 2000);
    }

    const id = crypto.randomUUID();
    tx.insert(websiteLeads)
      .values({
        id,
        tenantId: website.tenantId,
        name: parsed.data.name,
        phone,
        preferredDate: parsed.data.preferredDate,
        serviceId: parsed.data.serviceId,
        message,
        status: "new",
        ip,
        createdAt: now,
      })
      .run();
    tx.insert(websiteEvents)
      .values({
        id: crypto.randomUUID(),
        tenantId: website.tenantId,
        type: "booking_submit",
        createdAt: now,
      })
      .run();
    return { id, tenantId: website.tenantId };
  });
}

const vietnamDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function localDate(date: Date): string {
  const parts = vietnamDateFormatter.formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

export function getWebsitePublicData(
  db: AppDb,
  tenantId: string,
  config: WebsiteConfig,
  now = new Date(),
): WebsitePublicData {
  const serviceQuery = db
    .select({
      id: services.id,
      name: services.name,
      price: services.price,
      durationMinutes: services.durationMinutes,
      description: services.description,
    })
    .from(services)
    .where(
      config.pricing.serviceIds.length
        ? and(
            eq(services.tenantId, tenantId),
            eq(services.active, true),
            inArray(services.id, config.pricing.serviceIds),
          )
        : and(eq(services.tenantId, tenantId), eq(services.active, true)),
    )
    .orderBy(asc(services.name))
    .all();

  const selectedAlbums = config.featuredAlbumIds.length
    ? db
        .select({
          id: albums.id,
          title: albums.title,
        })
        .from(albums)
        .where(
          and(
            eq(albums.tenantId, tenantId),
            inArray(albums.id, config.featuredAlbumIds),
          ),
        )
        .orderBy(asc(albums.title))
        .all()
    : [];
  const selectedAlbumIds = selectedAlbums.map((album) => album.id);
  const photoRows = selectedAlbumIds.length
    ? db
        .select({
          id: photos.id,
          albumId: photos.albumId,
          filename: photos.filename,
          thumbnailKey: photos.thumbnailKey,
        })
        .from(photos)
        .where(
          and(
            eq(photos.tenantId, tenantId),
            inArray(photos.albumId, selectedAlbumIds),
            eq(photos.status, "ready"),
          ),
        )
        .orderBy(asc(photos.sortOrder))
        .limit(12)
        .all()
    : [];
  const publicPhotos = photoRows.map((photo) => {
    return {
      id: photo.id,
      albumId: photo.albumId,
      filename: photo.filename,
      imageUrl: signedFileUrl(photo.thumbnailKey),
    };
  });
  const coverByAlbum = new Map(
    selectedAlbums.map((album) => {
      const cover = db
        .select({ thumbnailKey: photos.thumbnailKey })
        .from(photos)
        .where(
          and(
            eq(photos.tenantId, tenantId),
            eq(photos.albumId, album.id),
            eq(photos.status, "ready"),
          ),
        )
        .orderBy(asc(photos.sortOrder))
        .get();
      return [album.id, cover ? signedFileUrl(cover.thumbnailKey) : null];
    }),
  );

  const start = new Date(`${localDate(now)}T00:00:00+07:00`);
  const end = new Date(start.getTime() + 30 * 24 * 60 * 60 * 1000);
  const busyRows = db
    .select({ startAt: appointments.startAt })
    .from(appointments)
    .where(
      and(
        eq(appointments.tenantId, tenantId),
        gte(appointments.startAt, start),
        lt(appointments.startAt, end),
        ne(appointments.status, "cancelled"),
        isNull(appointments.archivedAt),
      ),
    )
    .all();
  const busyDates = new Set(
    busyRows.map((row) => localDate(row.startAt)),
  );
  const manualBusyDates = new Set(config.schedule.busyDates);
  const availability = Array.from({ length: 30 }, (_, index) => {
    const date = new Date(start.getTime() + index * 24 * 60 * 60 * 1000);
    const dateString = localDate(date);
    return {
      date: dateString,
      busy:
        config.schedule.status === "closed" ||
        busyDates.has(dateString) ||
        manualBusyDates.has(dateString),
    };
  });

  return {
    services: serviceQuery,
    albums: selectedAlbums.map((album) => ({
      ...album,
      coverUrl: coverByAlbum.get(album.id) ?? null,
    })),
    photos: publicPhotos,
    availability,
  };
}
