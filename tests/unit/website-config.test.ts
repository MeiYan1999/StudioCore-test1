import { describe, expect, it } from "vitest";
import {
  defaultWebsiteConfig,
  parseWebsiteConfig,
  videoEmbedUrl,
  websiteCompletion,
} from "@/lib/website/config";
import {
  applyWebsiteTemplate,
  WEBSITE_TEMPLATES,
} from "@/lib/website/templates";
import { WEBSITE_STYLES } from "@/lib/website/styles";

describe("website config", () => {
  it("fills defaults for empty or invalid JSON", () => {
    const empty = parseWebsiteConfig("");
    const invalid = parseWebsiteConfig("{");
    const defaults = defaultWebsiteConfig();

    expect(empty.sections).toHaveLength(9);
    expect(invalid).toEqual(defaults);
    expect(empty.general.announcement).toEqual({
      enabled: false,
      text: "",
    });
    expect(empty.theme.styleId).toBe("tinh-te");
    expect(empty.pricing.serviceIds).toEqual([]);
  });

  it("accepts studio names up to the tenant limit of 120 characters", () => {
    const accepted = parseWebsiteConfig({
      general: { studioName: "A".repeat(120) },
    });
    const rejected = parseWebsiteConfig({
      general: { studioName: "A".repeat(121) },
    });

    expect(accepted.general.studioName).toHaveLength(120);
    expect(rejected.general.studioName).toBe("");
  });

  it("keeps contact details, selected albums, and services when applying a template", () => {
    const current = defaultWebsiteConfig();
    current.general.studioName = "MeiYing Studio";
    current.contact.phone = "0901234567";
    current.contact.zalo = "https://zalo.me/0901234567";
    current.featuredAlbumIds = ["album-demo"];
    current.pricing.serviceIds = ["service-demo"];

    const result = applyWebsiteTemplate(current, "wedding-photojournalism");

    expect(result.contact).toEqual(current.contact);
    expect(result.featuredAlbumIds).toEqual(["album-demo"]);
    expect(result.pricing.serviceIds).toEqual(["service-demo"]);
    expect(result.hero.title).toContain("khoảnh khắc");
    expect(result.general.studioName).toBe("MeiYing Studio");
  });

  it("provides unique styles and templates with valid default styles", () => {
    expect(WEBSITE_STYLES).toHaveLength(40);
    expect(new Set(WEBSITE_STYLES.map((style) => style.id)).size).toBe(40);
    expect(WEBSITE_TEMPLATES).toHaveLength(16);
    expect(new Set(WEBSITE_TEMPLATES.map((template) => template.id)).size).toBe(
      16,
    );

    const styleIds = new Set(WEBSITE_STYLES.map((style) => style.id));
    expect(
      WEBSITE_TEMPLATES.every((template) => styleIds.has(template.styleId)),
    ).toBe(true);
  });

  it("reports done and missing states with a stable completion count", () => {
    const config = defaultWebsiteConfig();
    const initial = websiteCompletion(config);
    expect(initial.total).toBe(13);
    expect(initial.label).toBe("4/13");
    expect(initial.panels.contact.missing).toBe(true);

    config.general.studioName = "MeiYing Studio";
    config.hero.title = "Ảnh cưới tự nhiên";
    config.about.content = "Câu chuyện của studio.";
    config.featuredAlbumIds = ["album-demo"];
    config.videos.items = [
      { url: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ", title: "Phim" },
    ];
    config.reviews.items = [{ name: "Mai", content: "Rất đẹp", rating: 5 }];
    config.contact.phone = "0901234567";
    config.faq.items = [{ question: "Khi nào?", answer: "Bất cứ lúc nào." }];
    config.seo.title = "MeiYing Studio";

    const complete = websiteCompletion(config);
    expect(complete.completed).toBe(13);
    expect(complete.label).toBe("13/13");
    expect(complete.panels.seo.done).toBe(true);
  });

  it("converts only YouTube and Vimeo links to embed URLs", () => {
    expect(videoEmbedUrl("https://youtu.be/dQw4w9WgXcQ")).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    );
    expect(
      videoEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
    ).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(videoEmbedUrl("https://vimeo.com/123456789")).toBe(
      "https://player.vimeo.com/video/123456789",
    );
    expect(videoEmbedUrl("https://vimeo.com/123456789/aBcD12")).toBe(
      "https://player.vimeo.com/video/123456789?h=aBcD12",
    );
    expect(
      videoEmbedUrl("https://vimeo.com/channels/staffpicks/123456789"),
    ).toBe("https://player.vimeo.com/video/123456789");
    expect(
      videoEmbedUrl("https://vimeo.com/groups/filmmakers/videos/123456789"),
    ).toBe("https://player.vimeo.com/video/123456789");
    expect(
      videoEmbedUrl("https://vimeo.com/showcase/12345/video/123456789"),
    ).toBe("https://player.vimeo.com/video/123456789");
    expect(
      videoEmbedUrl("https://player.vimeo.com/video/123456789?h=aBcD12"),
    ).toBe("https://player.vimeo.com/video/123456789?h=aBcD12");
    expect(videoEmbedUrl("https://vimeo.com/123456789/not-valid")).toBe(null);
    expect(videoEmbedUrl("https://youtube.com.evil.test/watch?v=123456")).toBe(
      null,
    );

    const config = parseWebsiteConfig({
      videos: {
        items: [
          { url: "https://youtu.be/dQw4w9WgXcQ", title: "Phim" },
          { url: "https://example.com/watch", title: "Không hợp lệ" },
        ],
      },
    });
    expect(config.videos.items).toEqual([
      {
        url: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
        title: "Phim",
      },
    ]);
  });
});
