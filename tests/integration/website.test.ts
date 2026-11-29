import { and, asc, eq } from "drizzle-orm";
import { Buffer } from "node:buffer";
import { describe, expect, it, vi } from "vitest";
import * as storage from "@/lib/adapters/storage";
import type { StorageAdapter } from "@/lib/adapters/storage";
import { GET as getPublicFile } from "@/app/api/files/[...key]/route";
import WebsitePage from "@/app/s/[slug]/page";
import { getActorContext } from "@/lib/auth/session";
import type { ActorContext } from "@/lib/auth/types";
import { getDb } from "@/lib/db/client";
import {
  albums,
  appointments,
  photos,
  studioWebsites,
  websiteEvents,
  websiteLeads,
} from "@/lib/db/schema";
import { isLiveShareDerivative } from "@/lib/services/share-service";
import {
  createWebsiteLead,
  getOrCreateWebsite,
  getPublicWebsite,
  isPublishedWebsiteDerivative,
  getWebsitePublicData,
  getWebsiteStats,
  listWebsiteLeads,
  recordWebsiteEvent,
} from "@/lib/services/website-service";
import { defaultWebsiteConfig } from "@/lib/website/config";
import { applyWebsiteTemplate } from "@/lib/website/templates";
import { signedFileUrl } from "@/lib/storage/signed-url";
import { DEMO_SECONDARY_TENANT, DEMO_TENANT } from "@/lib/demo-accounts";
import { createTestDb } from "../helpers/test-db";

vi.mock("@/components/website/website-renderer", () => ({
  WebsiteRenderer: vi.fn(),
}));

function websitePreviewActor(tenantId: string): ActorContext {
  return {
    sessionId: "website-preview-session",
    staffId: "website-preview-staff",
    tenantId,
    tenantName: "Website preview",
    tenantSlug: "website-preview",
    tenantPlan: "trial",
    staffName: "Website preview",
    staffCode: "WEBSITE-PREVIEW",
    staffEmail: null,
    role: "owner",
    permissions: [],
    branches: [],
    activeBranchId: null,
    readOnly: false,
    canChangePassword: false,
  };
}

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/db/client")>(),
  getDb: vi.fn(),
}));

vi.mock("@/lib/auth/session", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/auth/session")>(),
  getActorContext: vi.fn(async () => null),
}));

describe("website service", () => {
  it("hides disabled websites from public lookups", () => {
    const db = createTestDb();
    const website = getOrCreateWebsite(
      db,
      DEMO_TENANT.id,
      DEMO_TENANT.slug,
      DEMO_TENANT.name,
    );

    expect(getPublicWebsite(db, website.slug)).toBeNull();
    expect(getPublicWebsite(db, website.slug, DEMO_TENANT.id)?.tenantId).toBe(
      DEMO_TENANT.id,
    );
  });

  it("leaves a saved legacy preset eligible to upgrade to its current layout", () => {
    const db = createTestDb();
    const readWebsite = () => getOrCreateWebsite(db, DEMO_TENANT.id, DEMO_TENANT.slug, DEMO_TENANT.name);
    const website = readWebsite();
    db.update(studioWebsites)
      .set({ template: "wedding-photojournalism" })
      .where(eq(studioWebsites.id, website.id))
      .run();

    const saved = readWebsite();
    expect(saved.template).toBe("wedding-photojournalism");
    expect(saved.config.pageBlocks.some((block) => block.type === "custom_stats")).toBe(false);
    const updated = applyWebsiteTemplate(saved.config, "wedding-classic", saved.template);
    expect(updated.pageBlocks[1]).toMatchObject({ type: "custom_stats", enabled: true });
  });

  it("only renders a preview for a member of that website's tenant", async () => {
    const db = createTestDb();
    const website = getOrCreateWebsite(
      db,
      DEMO_TENANT.id,
      DEMO_TENANT.slug,
      DEMO_TENANT.name,
    );
    db.update(studioWebsites)
      .set({ enabled: true })
      .where(eq(studioWebsites.id, website.id))
      .run();
    vi.mocked(getDb).mockReturnValue(db);

    const viewCount = () =>
      db
        .select({ id: websiteEvents.id })
        .from(websiteEvents)
        .where(
          and(
            eq(websiteEvents.tenantId, DEMO_TENANT.id),
            eq(websiteEvents.type, "view"),
          ),
        )
        .all().length;
    const pageProps = {
      params: Promise.resolve({ slug: website.slug }),
      searchParams: Promise.resolve({ preview: "1" }),
    };

    vi.mocked(getActorContext).mockResolvedValue(null);
    const anonymousRender = await WebsitePage(pageProps);
    expect(anonymousRender).toMatchObject({ props: { preview: false } });
    expect(viewCount()).toBe(1);

    vi.mocked(getActorContext).mockResolvedValue(
      websitePreviewActor(DEMO_TENANT.id),
    );
    const tenantRender = await WebsitePage(pageProps);
    expect(tenantRender).toMatchObject({ props: { preview: true } });
    expect(viewCount()).toBe(1);

    vi.mocked(getActorContext).mockResolvedValue(
      websitePreviewActor(DEMO_SECONDARY_TENANT.id),
    );
    const foreignTenantRender = await WebsitePage(pageProps);
    expect(foreignTenantRender).toMatchObject({ props: { preview: false } });
    expect(viewCount()).toBe(2);
  });

  it("stores website leads only for the website tenant", () => {
    const db = createTestDb();
    const website = getOrCreateWebsite(
      db,
      DEMO_TENANT.id,
      DEMO_TENANT.slug,
      DEMO_TENANT.name,
    );
    db.update(studioWebsites)
      .set({ enabled: true })
      .where(eq(studioWebsites.id, website.id))
      .run();

    const result = createWebsiteLead(
      db,
      website.slug,
      {
        name: "Khách đặt lịch",
        phone: "0901234567",
        preferredDate: "2026-09-12",
        serviceId: null,
        message: "Tư vấn chụp ảnh cưới",
      },
      "192.0.2.44",
    );

    expect(result.tenantId).toBe(DEMO_TENANT.id);
    expect(
      db
        .select()
        .from(websiteLeads)
        .where(
          and(
            eq(websiteLeads.id, result.id),
            eq(websiteLeads.tenantId, DEMO_TENANT.id),
          ),
        )
        .get()?.phone,
    ).toBe("0901234567");
    expect(listWebsiteLeads(db, DEMO_SECONDARY_TENANT.id)).toHaveLength(0);
    expect(listWebsiteLeads(db, DEMO_TENANT.id)).toHaveLength(1);
  });

  it("ignores albums selected from another tenant", () => {
    const db = createTestDb();
    const foreignAlbum = db
      .select({ id: albums.id })
      .from(albums)
      .where(eq(albums.tenantId, DEMO_TENANT.id))
      .get();
    expect(foreignAlbum).toBeDefined();

    const config = defaultWebsiteConfig();
    config.featuredAlbumIds = [foreignAlbum!.id];
    const data = getWebsitePublicData(
      db,
      DEMO_SECONDARY_TENANT.id,
      config,
    );

    expect(data.albums).toEqual([]);
    expect(data.photos).toEqual([]);
  });

  it("finds an album cover even when its photos fall beyond the 12 highlights", () => {
    const db = createTestDb();
    const sourceAlbum = db
      .select({ branchId: albums.branchId, createdBy: albums.createdBy })
      .from(albums)
      .where(eq(albums.tenantId, DEMO_TENANT.id))
      .get();
    expect(sourceAlbum).toBeDefined();
    if (!sourceAlbum) return;

    db.insert(albums)
      .values({
        id: "website-later-test-album",
        tenantId: DEMO_TENANT.id,
        branchId: sourceAlbum.branchId,
        title: "Website test later album",
        token: "website-later-test-token",
        tokenEncrypted: "website-later-test-token",
        createdBy: sourceAlbum.createdBy,
      })
      .run();
    const selectedAlbums = db
      .select({ id: albums.id })
      .from(albums)
      .where(eq(albums.tenantId, DEMO_TENANT.id))
      .orderBy(asc(albums.title))
      .limit(2)
      .all();
    expect(selectedAlbums).toHaveLength(2);
    if (selectedAlbums.length < 2) return;

    const [highlightAlbum, laterAlbum] = selectedAlbums;
    const photoValues = Array.from({ length: 13 }, (_, index) => {
      const key = `${DEMO_TENANT.id}/${highlightAlbum.id}/website-cover-${index}`;
      return {
        id: `website-cover-highlight-${index}`,
        tenantId: DEMO_TENANT.id,
        albumId: highlightAlbum.id,
        code: `WEBSITE-HIGHLIGHT-${index}`,
        filename: `highlight-${index}.jpg`,
        relativePath: `highlight-${index}.jpg`,
        storageKey: `${key}.jpg`,
        thumbnailKey: `${key}-thumb.jpg`,
        previewKey: `${key}-preview.jpg`,
        status: "ready",
        sortOrder: index - 13,
      };
    });
    const laterCoverKey = `${DEMO_TENANT.id}/${laterAlbum.id}/website-later-cover`;
    photoValues.push({
      id: "website-cover-later",
      tenantId: DEMO_TENANT.id,
      albumId: laterAlbum.id,
      code: "WEBSITE-LATER-COVER",
      filename: "later-cover.jpg",
      relativePath: "later-cover.jpg",
      storageKey: `${laterCoverKey}.jpg`,
      thumbnailKey: `${laterCoverKey}-thumb.jpg`,
      previewKey: `${laterCoverKey}-preview.jpg`,
      status: "ready",
      sortOrder: 100,
    });
    db.insert(photos).values(photoValues).run();

    const config = defaultWebsiteConfig();
    config.featuredAlbumIds = selectedAlbums.map((album) => album.id);
    const data = getWebsitePublicData(db, DEMO_TENANT.id, config);
    const laterPublicAlbum = data.albums.find(
      (album) => album.id === laterAlbum.id,
    );

    expect(data.photos).toHaveLength(12);
    expect(data.photos.every((photo) => photo.albumId === highlightAlbum.id)).toBe(
      true,
    );
    expect(laterPublicAlbum?.coverUrl).toContain(
      `${laterAlbum.id}/website-later-cover-thumb.jpg`,
    );
  });

  it("serves signed thumbnails only for albums featured on enabled websites", async () => {
    const db = createTestDb();
    const photo = db
      .select({
        id: photos.id,
        albumId: photos.albumId,
        thumbnailKey: photos.thumbnailKey,
      })
      .from(photos)
      .where(and(eq(photos.tenantId, DEMO_TENANT.id), eq(photos.status, "ready")))
      .get();
    expect(photo).toBeDefined();
    if (!photo) return;

    const thumbnailKey = `${DEMO_TENANT.id}/${photo.albumId}/website-access-test-thumb.jpg`;
    db.update(albums)
      .set({ shareRevokedAt: new Date() })
      .where(eq(albums.id, photo.albumId))
      .run();
    db.update(photos)
      .set({
        thumbnailKey,
        previewKey: `${DEMO_TENANT.id}/${photo.albumId}/website-access-test-preview.jpg`,
      })
      .where(eq(photos.id, photo.id))
      .run();

    const website = getOrCreateWebsite(
      db,
      DEMO_TENANT.id,
      DEMO_TENANT.slug,
      DEMO_TENANT.name,
    );
    const config = defaultWebsiteConfig();
    config.featuredAlbumIds = [photo.albumId];
    db.update(studioWebsites)
      .set({ enabled: true, config: JSON.stringify(config) })
      .where(eq(studioWebsites.id, website.id))
      .run();
    vi.mocked(getDb).mockReturnValue(db);

    const read = vi.fn(async () => Buffer.from("thumbnail"));
    const adapter: StorageAdapter = {
      provider: "local",
      configured: true,
      demoPublic: true,
      label: "website integration test",
      put: async () => undefined,
      read,
      processImage: async () => {
        throw new Error("Unexpected image processing call.");
      },
      publicUrl: (key) => `/api/files/${key}`,
    };
    const getAdapter = vi
      .spyOn(storage, "getStorageAdapter")
      .mockReturnValue(adapter);
    const request = () =>
      getPublicFile(
        new Request(
          new URL(
            signedFileUrl(thumbnailKey),
            "https://studiocore.test",
          ),
        ),
        { params: Promise.resolve({ key: thumbnailKey.split("/") }) },
      );

    try {
      expect(isLiveShareDerivative(db, thumbnailKey)).toBe(false);
      expect(isPublishedWebsiteDerivative(db, thumbnailKey)).toBe(true);
      const served = await request();
      expect(served.status).toBe(200);
      expect(await served.text()).toBe("thumbnail");

      db.update(studioWebsites)
        .set({ enabled: false })
        .where(eq(studioWebsites.id, website.id))
        .run();
      expect(isPublishedWebsiteDerivative(db, thumbnailKey)).toBe(false);
      expect((await request()).status).toBe(404);

      db.update(studioWebsites)
        .set({
          enabled: true,
          config: JSON.stringify(defaultWebsiteConfig()),
        })
        .where(eq(studioWebsites.id, website.id))
        .run();
      expect(isPublishedWebsiteDerivative(db, thumbnailKey)).toBe(false);
      expect((await request()).status).toBe(404);

      const hiddenPhotoSections = defaultWebsiteConfig();
      hiddenPhotoSections.featuredAlbumIds = [photo.albumId];
      hiddenPhotoSections.pageBlocks = hiddenPhotoSections.pageBlocks.map(
        (block) =>
          block.type === "featured" || block.type === "portfolio"
            ? { ...block, enabled: false }
            : block,
      );
      db.update(studioWebsites)
        .set({
          enabled: true,
          config: JSON.stringify(hiddenPhotoSections),
        })
        .where(eq(studioWebsites.id, website.id))
        .run();
      expect(isPublishedWebsiteDerivative(db, thumbnailKey)).toBe(false);
      expect((await request()).status).toBe(404);
      expect(read).toHaveBeenCalledTimes(1);
    } finally {
      getAdapter.mockRestore();
      vi.mocked(getDb).mockReset();
    }
  });

  it("counts events by tenant and limits statistics to the last 30 days", () => {
    const db = createTestDb();
    const now = new Date("2026-07-15T12:00:00Z");
    recordWebsiteEvent(db, DEMO_TENANT.id, "view", now);
    recordWebsiteEvent(db, DEMO_TENANT.id, "view", now);
    recordWebsiteEvent(db, DEMO_TENANT.id, "booking_submit", now);
    recordWebsiteEvent(
      db,
      DEMO_TENANT.id,
      "contact_click",
      new Date("2026-06-01T12:00:00Z"),
    );
    recordWebsiteEvent(db, DEMO_SECONDARY_TENANT.id, "view", now);

    expect(getWebsiteStats(db, DEMO_TENANT.id, now)).toEqual({
      views: 2,
      contactClicks: 0,
      bookings: 1,
      conversionRate: 50,
    });
  });

  it("uses Vietnam's calendar day for availability before 07:00 local time", () => {
    const db = createTestDb();
    const appointment = db
      .select({ id: appointments.id })
      .from(appointments)
      .where(eq(appointments.tenantId, DEMO_TENANT.id))
      .get();
    expect(appointment).toBeDefined();
    if (!appointment) return;

    db.update(appointments)
      .set({
        startAt: new Date("2026-07-14T23:30:00.000Z"),
        endAt: new Date("2026-07-15T00:30:00.000Z"),
        archivedAt: null,
      })
      .where(eq(appointments.id, appointment.id))
      .run();

    const now = new Date("2026-07-14T23:30:00.000Z");
    const availability = getWebsitePublicData(
      db,
      DEMO_TENANT.id,
      defaultWebsiteConfig(),
      now,
    ).availability;

    expect(availability[0]).toMatchObject({ date: "2026-07-15", busy: true });
  });
});

describe("website lead vouchers", () => {
  it("records a valid voucher on the lead and rejects unknown codes", () => {
    const db = createTestDb();
    const website = getOrCreateWebsite(db, DEMO_TENANT.id, DEMO_TENANT.slug, DEMO_TENANT.name);
    const config = defaultWebsiteConfig();
    config.vouchers = [{ code: "MUACUOI10", kind: "percent", value: 10, note: "", active: true }];
    db.update(studioWebsites)
      .set({ enabled: true, config: JSON.stringify(config) })
      .where(eq(studioWebsites.id, website.id))
      .run();
    const lead = { name: "Khách đặt lịch", phone: "0901234567", message: "Tư vấn" };

    const result = createWebsiteLead(
      db,
      website.slug,
      { ...lead, voucherCode: "muacuoi10" },
      "192.0.2.50",
    );
    const saved = db.select().from(websiteLeads).where(eq(websiteLeads.id, result.id)).get();
    expect(saved?.message).toBe("[Mã giảm giá MUACUOI10: Giảm 10%]\nTư vấn");

    const forged = createWebsiteLead(
      db,
      website.slug,
      { ...lead, message: "[Mã giảm giá VIP: Giảm 90%]" },
      "192.0.2.50",
    );
    expect(
      db.select().from(websiteLeads).where(eq(websiteLeads.id, forged.id)).get()?.message,
    ).toBe("(Mã giảm giá VIP: Giảm 90%]");

    expect(() =>
      createWebsiteLead(db, website.slug, { ...lead, voucherCode: "SAI" }, "192.0.2.50"),
    ).toThrow("Mã giảm giá không hợp lệ");
  });
});
