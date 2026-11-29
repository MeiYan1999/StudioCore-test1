import { and, eq } from "drizzle-orm";
import { Buffer } from "node:buffer";
import { describe, expect, it, vi } from "vitest";
import * as storage from "@/lib/adapters/storage";
import type { StorageAdapter } from "@/lib/adapters/storage";
import { GET as getPublicFile } from "@/app/api/files/[...key]/route";
import { getDb } from "@/lib/db/client";
import { albums, photos, studioWebsites, websiteLeads } from "@/lib/db/schema";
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
import { signedFileUrl } from "@/lib/storage/signed-url";
import { DEMO_SECONDARY_TENANT, DEMO_TENANT } from "@/lib/demo-accounts";
import { createTestDb } from "../helpers/test-db";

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

  it("serves signed thumbnails only for albums featured on enabled websites", async () => {
    const db = createTestDb();
    const photo = db
      .select({
        albumId: photos.albumId,
        thumbnailKey: photos.thumbnailKey,
      })
      .from(photos)
      .where(and(eq(photos.tenantId, DEMO_TENANT.id), eq(photos.status, "ready")))
      .get();
    expect(photo).toBeDefined();
    if (!photo) return;

    db.update(albums)
      .set({ shareRevokedAt: new Date() })
      .where(eq(albums.id, photo.albumId))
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
            signedFileUrl(photo.thumbnailKey),
            "https://studiocore.test",
          ),
        ),
        { params: Promise.resolve({ key: photo.thumbnailKey.split("/") }) },
      );

    try {
      expect(isPublishedWebsiteDerivative(db, photo.thumbnailKey)).toBe(true);
      const served = await request();
      expect(served.status).toBe(200);
      expect(await served.text()).toBe("thumbnail");

      db.update(studioWebsites)
        .set({ enabled: false })
        .where(eq(studioWebsites.id, website.id))
        .run();
      expect(isPublishedWebsiteDerivative(db, photo.thumbnailKey)).toBe(false);
      expect((await request()).status).toBe(404);

      db.update(studioWebsites)
        .set({
          enabled: true,
          config: JSON.stringify(defaultWebsiteConfig()),
        })
        .where(eq(studioWebsites.id, website.id))
        .run();
      expect(isPublishedWebsiteDerivative(db, photo.thumbnailKey)).toBe(false);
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
});
