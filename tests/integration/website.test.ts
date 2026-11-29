import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { albums, studioWebsites, websiteLeads } from "@/lib/db/schema";
import {
  createWebsiteLead,
  getOrCreateWebsite,
  getPublicWebsite,
  getWebsitePublicData,
  getWebsiteStats,
  listWebsiteLeads,
  recordWebsiteEvent,
} from "@/lib/services/website-service";
import { defaultWebsiteConfig } from "@/lib/website/config";
import { DEMO_SECONDARY_TENANT, DEMO_TENANT } from "@/lib/demo-accounts";
import { createTestDb } from "../helpers/test-db";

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
