import { describe, expect, it } from "vitest";
import { websiteSaveSchema } from "@/lib/validators/website";
import {
  defaultWebsiteConfig,
  parseWebsiteConfig,
  videoEmbedUrl,
  websiteCompletion,
  describeWebsiteVoucher,
  findWebsiteVoucher,
  websiteBackgroundPalette,
  websiteOnAccentColor,
} from "@/lib/website/config";
import {
  applyWebsiteTemplate,
  WEBSITE_TEMPLATES,
} from "@/lib/website/templates";
import { WEBSITE_STYLES } from "@/lib/website/styles";
import { CUSTOM_BLOCK_TYPES, DEFAULT_BLOCK_TYPES, MAX_CUSTOM_BLOCKS, createCustomBlock, isCustomBlock } from "@/lib/website/page-blocks";

describe("website config", () => {
  it("fills defaults for empty or invalid JSON", () => {
    const empty = parseWebsiteConfig("");
    const invalid = parseWebsiteConfig("{");
    const defaults = defaultWebsiteConfig();

    expect(empty.pageBlocks).toHaveLength(10);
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
    expect(WEBSITE_STYLES.find((style) => style.id === "suong-som-dalat")).toMatchObject({
      category: "wedding", defaultMenu: "left", heroStyle: "split", albumAspect: "4 / 5",
    });
    expect(WEBSITE_STYLES.find((style) => style.id === "rental-pro")?.category).toBe("commercial");
    for (const template of WEBSITE_TEMPLATES) {
      const config = applyWebsiteTemplate(defaultWebsiteConfig(), template.id);
      expect(config.pageBlocks.filter((block) => block.enabled)).toHaveLength(template.blockCount);
      expect(config.pageBlocks.filter((block) => block.enabled)).toEqual(template.pageBlocks);
      expect(parseWebsiteConfig(JSON.stringify(config))).toEqual(config);
    }
  });

  it("migrates legacy block order, toggles and theme identifiers without resetting other fields", () => {
    const config = parseWebsiteConfig({
      sections: [
        { key: "albums", visible: false },
        { key: "hero", visible: true },
        { key: "highlights", visible: false },
      ],
      theme: { styleId: "mua-thu-da-lat", accentOverride: "#123456" },
      general: { studioName: "Existing studio" },
    });
    expect(config.pageBlocks.slice(0, 3)).toEqual([
      { id: "portfolio", type: "portfolio", enabled: false },
      { id: "hero", type: "hero", enabled: true },
      { id: "featured", type: "featured", enabled: false },
    ]);
    expect(config.pageBlocks.find(({ type }) => type === "blog")?.enabled).toBe(false);
    expect(config.pageBlocks).toHaveLength(DEFAULT_BLOCK_TYPES.length);
    expect(config.theme).toEqual({
      styleId: "mua-thu",
      accentOverride: "#123456",
      background: "auto",
      menuLayout: "auto",
    });
    expect(config.general.studioName).toBe("Existing studio");
  });

  it("round-trips each custom block and preserves the order of repeated block types", () => {
    const customBlocks = CUSTOM_BLOCK_TYPES.map((type) => createCustomBlock(type, `first-${type}`));
    const cta = { id: "second-cta", type: "custom_cta", enabled: false, data: {
      heading: "Liên hệ studio", buttonLabel: "Đặt lịch", buttonHref: "#dat-lich",
    } };
    const config = parseWebsiteConfig({ pageBlocks: [...customBlocks, cta] });
    expect(config.pageBlocks.slice(0, 5)).toEqual([...customBlocks, cta]);
    expect(config.pageBlocks.slice(5).every(({ enabled }) => !enabled)).toBe(true);
    expect(parseWebsiteConfig(JSON.stringify(config))).toEqual(config);
  });

  it("keeps the reference preset's custom blocks in order and clones their editable data", () => {
    const config = applyWebsiteTemplate(defaultWebsiteConfig(), "rental-house");
    expect(config.theme.styleId).toBe("rental-pro");
    expect(config.pageBlocks.filter((block) => block.enabled).map((block) => block.type)).toEqual([
      "hero", "custom_cta", "custom_stats", "pricing", "testimonials", "faq", "about",
    ]);
    config.pageBlocks[2].data!.items![0].title = "Đổi nội dung";
    expect(applyWebsiteTemplate(defaultWebsiteConfig(), "rental-house").pageBlocks[2].data!.items![0].title).not.toBe("Đổi nội dung");
  });

  it("does not reset content when reapplying the selected canonical preset", () => {
    const config = applyWebsiteTemplate(defaultWebsiteConfig(), "wedding-classic");
    config.hero.title = "Tiêu đề đã chỉnh sửa";
    config.pageBlocks.reverse();

    expect(applyWebsiteTemplate(config, "wedding-classic", "wedding-classic")).toBe(config);
  });

  it("preserves custom blocks and restores returning preset blocks to their preset positions", () => {
    const rental = applyWebsiteTemplate(defaultWebsiteConfig(), "rental-house");
    const currentBlocks = rental.pageBlocks.filter((block) => isCustomBlock(block.type));
    currentBlocks[0].enabled = false;
    currentBlocks[0].data!.heading = "Nội dung đã chỉnh sửa";
    const addedBlock = { ...createCustomBlock("custom_text", "studio-note"), data: { body: "Ghi chú riêng" } };
    rental.pageBlocks.push(addedBlock);

    const wedding = applyWebsiteTemplate(rental, "wedding-classic", "rental-house");
    const weddingCustom = wedding.pageBlocks.filter((block) => isCustomBlock(block.type));
    expect(weddingCustom).toHaveLength(4);
    expect(weddingCustom.slice(1)).toEqual([...currentBlocks, addedBlock]);
    const switchedBack = applyWebsiteTemplate(wedding, "rental-house", "wedding-classic");
    expect(switchedBack.pageBlocks[0].type).toBe("hero");
    expect(switchedBack.pageBlocks.slice(1, 3)).toEqual(currentBlocks);
    expect(switchedBack.pageBlocks.filter((block) => isCustomBlock(block.type))).toEqual([
      ...currentBlocks, weddingCustom[0], addedBlock,
    ]);
  });

  it("keeps all custom blocks when applying a preset at the custom block limit", () => {
    const config = defaultWebsiteConfig();
    const customBlocks = Array.from({ length: MAX_CUSTOM_BLOCKS }, (_, index) => createCustomBlock("custom_text", `studio-text-${index}`));
    config.pageBlocks.push(...customBlocks);

    const result = applyWebsiteTemplate(config, "rental-house");
    expect(result.pageBlocks.filter((block) => isCustomBlock(block.type))).toEqual(customBlocks);
    expect(parseWebsiteConfig(JSON.stringify(result))).toEqual(result);
  });

  it("saves incomplete blog drafts without marking the blog complete", () => {
    const drafts = [
      { id: "body-draft", title: "", content: "Nội dung đang viết", category: "", excerpt: "" },
      { id: "title-draft", title: "Tiêu đề đang viết", content: "", category: "", excerpt: "" },
    ];
    const { config } = websiteSaveSchema.parse({ config: { blogPosts: drafts }, template: null });

    expect(config.blogPosts).toEqual(drafts);
    expect(parseWebsiteConfig(JSON.stringify(config)).blogPosts).toEqual(drafts);
    expect(websiteCompletion(config).panels.blog.missing).toBe(true);
  });

  it("reports done and missing states with a stable completion count", () => {
    const config = defaultWebsiteConfig();
    const initial = websiteCompletion(config);
    expect(initial.total).toBe(16);
    expect(initial.label).toBe("5/16");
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
    config.blogPosts = [{ id: "post", title: "Chuẩn bị cho buổi chụp", content: "Chọn trang phục trước.", category: "", excerpt: "" }];
    config.seo.title = "MeiYing Studio";
    config.general.customDomain = "anh.meiying.vn";

    const complete = websiteCompletion(config);
    expect(complete.completed).toBe(16);
    expect(complete.label).toBe("16/16");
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

describe("website studio extras", () => {
  it("defaults the new schedule, voucher, contact and theme fields for saved sites", () => {
    const config = parseWebsiteConfig({ theme: { styleId: "tinh-te" }, contact: { phone: "0901234567" } });
    expect(config.schedule).toEqual({ status: "open", busyDates: [] });
    expect(config.vouchers).toEqual([]);
    expect(config.contact.branches).toEqual([]);
    expect(config.theme.background).toBe("auto");
    expect(config.theme.menuLayout).toBe("auto");
    expect(config.contact.phone).toBe("0901234567");
  });

  it("finds only active vouchers, ignoring case", () => {
    const config = parseWebsiteConfig({
      vouchers: [
        { code: "muacuoi10", kind: "percent", value: 10 },
        { code: "GIAM200K", kind: "amount", value: 200000, active: false },
      ],
    });
    const voucher = findWebsiteVoucher(config, " MuaCuoi10 ");
    expect(voucher?.code).toBe("MUACUOI10");
    expect(describeWebsiteVoucher(voucher!)).toBe("Giảm 10%");
    expect(findWebsiteVoucher(config, "GIAM200K")).toBeNull();
    expect(findWebsiteVoucher(config, "")).toBeNull();
  });

  it("drops only invalid or duplicate vouchers", () => {
    const config = parseWebsiteConfig({
      vouchers: [
        { code: "TET", kind: "percent", value: 5 },
        { code: "X", kind: "percent", value: 5 },
        { code: "tet", kind: "amount", value: 1000 },
      ],
    });
    expect(config.vouchers.map((voucher) => [voucher.code, voucher.kind])).toEqual([
      ["TET", "percent"],
    ]);
  });

  it("drops an invalid custom domain without losing the rest of the config", () => {
    const config = parseWebsiteConfig({
      general: { studioName: "Studio A", customDomain: "not a domain" },
    });
    expect(config.general.customDomain).toBe("");
    expect(config.general.studioName).toBe("Studio A");
    expect(
      parseWebsiteConfig({ general: { customDomain: "Anh.Studio.VN" } }).general.customDomain,
    ).toBe("anh.studio.vn");
  });

  it("overrides the palette only when the chosen background differs from the style", () => {
    const palette = { bg: "#fff", surface: "#fff", fg: "#000", muted: "#666", accent: "#f00" };
    const theme = parseWebsiteConfig({}).theme;
    expect(websiteBackgroundPalette(theme, palette, "light")).toBe(palette);
    const dark = websiteBackgroundPalette({ ...theme, background: "dark" }, palette, "light");
    expect(dark.bg).not.toBe("#fff");
    expect(dark.accent).toBe("#f00");
  });

  it("picks readable button text once accent or background is overridden", () => {
    const theme = parseWebsiteConfig({}).theme;
    const style = { fg: "#222222", accent: "#b4603a" };
    expect(websiteOnAccentColor(theme, style)).toBe("#222222");
    expect(websiteOnAccentColor({ ...theme, accentOverride: "#0ea5e9" }, style)).toBe("#111111");
    expect(websiteOnAccentColor({ ...theme, accentOverride: "#27272a" }, style)).toBe("#ffffff");
  });

  it("keeps schedule, vouchers and branches when applying a template", () => {
    const current = parseWebsiteConfig({
      schedule: { status: "limited", busyDates: ["2026-12-24"] },
      vouchers: [{ code: "TET", kind: "percent", value: 5 }],
      contact: { branches: [{ name: "Quận 1" }] },
      theme: { background: "dark", menuLayout: "side" },
    });
    const next = applyWebsiteTemplate(current, "wedding-classic");
    expect(next.schedule.busyDates).toEqual(["2026-12-24"]);
    expect(next.vouchers[0].code).toBe("TET");
    expect(next.contact.branches[0].name).toBe("Quận 1");
    expect(next.theme.background).toBe("dark");
    expect(next.theme.menuLayout).toBe("side");
  });
});
