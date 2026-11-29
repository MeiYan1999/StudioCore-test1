import { z } from "zod";
import { canonicalWebsiteStyleId, STYLE_IDS } from "./styles";
import { DEFAULT_BLOCK_TYPES, legacySectionsSchema, pageBlocksSchema, readPageBlocks } from "./page-blocks";

export const ACCENT_PRESETS = [
  "#a65442",
  "#8f6a4f",
  "#b75c79",
  "#557d70",
  "#5d6f9c",
  "#252525",
] as const;

function toEmbedUrl(input: string): string | null {
  try {
    const url = new URL(input);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    let videoId: string | null = null;
    let vimeoHash: string | null = null;

    if (host === "youtu.be") {
      videoId = url.pathname.split("/").filter(Boolean)[0] ?? null;
    } else if (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "youtube-nocookie.com"
    ) {
      const path = url.pathname.split("/").filter(Boolean);
      videoId =
        url.searchParams.get("v") ??
        (["embed", "shorts", "live"].includes(path[0] ?? "")
          ? path[1] ?? null
          : null);
      if (host === "youtube-nocookie.com" && path[0] === "embed") {
        videoId = path[1] ?? videoId;
      }
    } else if (host === "vimeo.com" || host === "player.vimeo.com") {
      const parts = url.pathname.split("/").filter(Boolean);
      if (host === "player.vimeo.com" && parts[0] === "video") {
        if (parts.length === 2) videoId = parts[1] ?? null;
        vimeoHash = url.searchParams.get("h");
      } else if (host === "vimeo.com") {
        const idIndex =
          parts[0] === "channels" && parts.length === 3
            ? 2
            : parts[0] === "groups" &&
                parts[2] === "videos" &&
                parts.length === 4
              ? 3
              : parts[0] === "showcase" &&
                  parts[2] === "video" &&
                  parts.length === 4
                ? 3
                : /^\d+$/.test(parts[0] ?? "")
                  ? 0
                  : -1;
        if (idIndex >= 0) {
          videoId = parts[idIndex] ?? null;
          const pathHash = parts[idIndex + 1] ?? null;
          const queryHash = url.searchParams.has("h")
            ? url.searchParams.get("h")
            : null;
          if (
            (pathHash !== null && !/^[a-f0-9]{6,20}$/i.test(pathHash)) ||
            (queryHash !== null && !/^[a-f0-9]{6,20}$/i.test(queryHash)) ||
            (pathHash !== null &&
              queryHash !== null &&
              pathHash.toLowerCase() !== queryHash.toLowerCase())
          ) {
            return null;
          }
          if (parts.length > idIndex + 2) videoId = null;
          vimeoHash = pathHash ?? queryHash;
        }
      }
      if (videoId && !/^\d+$/.test(videoId)) videoId = null;
      if (vimeoHash !== null && !/^[a-f0-9]{6,20}$/i.test(vimeoHash)) {
        return null;
      }
    }

    if (!videoId || !/^[\w-]{6,20}$/.test(videoId)) return null;
    if (host.includes("vimeo.com")) {
      return `https://player.vimeo.com/video/${videoId}${
        vimeoHash ? `?h=${vimeoHash}` : ""
      }`;
    }
    return `https://www.youtube-nocookie.com/embed/${videoId}`;
  } catch {
    return null;
  }
}

const videoItemSchema = z
  .object({
    url: z.string().trim().min(1).max(500),
    title: z.string().trim().max(120).default(""),
  })
  .transform((item) => ({ ...item, url: toEmbedUrl(item.url) ?? "" }));

const voucherSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{2,24}$/),
  kind: z.enum(["percent", "amount"]).default("percent"),
  value: z.number().int().min(1).max(1_000_000_000).default(10),
  note: z.string().trim().max(160).default(""),
  active: z.boolean().default(true),
});

export const websiteConfigSchema = z
  .object({
    pageBlocks: pageBlocksSchema.optional(),
    sections: legacySectionsSchema.optional(),
    general: z
      .object({
        studioName: z.string().trim().max(120).default(""),
        slogan: z.string().trim().max(180).default(""),
        city: z.string().trim().max(120).default(""),
        announcement: z
          .object({
            enabled: z.boolean().default(false),
            text: z.string().trim().max(200).default(""),
          })
          .prefault({}),
        floatingContact: z.boolean().default(true),
        logoUrl: z.string().trim().max(2000).default(""),
        customDomain: z
          .string()
          .trim()
          .toLowerCase()
          .max(253)
          .regex(/^$|^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/)
          .catch("")
          .default(""),
      })
      .prefault({}),
    hero: z
      .object({
        title: z.string().trim().max(160).default(""),
        subtitle: z.string().trim().max(500).default(""),
        coverImageUrl: z.string().trim().max(2000).default(""),
      })
      .prefault({}),
    about: z
      .object({
        content: z.string().trim().max(5000).default(""),
      })
      .prefault({}),
    featuredAlbumIds: z.array(z.string().max(100)).max(12).default([]),
    videos: z
      .object({
        layout: z.enum(["grid", "single"]).default("grid"),
        items: z.array(videoItemSchema).max(8).default([]),
      })
      .transform((videos) => ({
        ...videos,
        items: videos.items.filter((item) => item.url),
      }))
      .prefault({}),
    pricing: z
      .object({
        serviceIds: z.array(z.string().max(100)).max(50).default([]),
        packages: z
          .array(
            z.object({
              name: z.string().trim().max(100).default(""),
              price: z.number().int().min(0).max(1_000_000_000).default(0),
              description: z.string().trim().max(300).default(""),
              features: z.array(z.string().trim().max(160)).max(12).default([]),
            }),
          )
          .max(12)
          .default([]),
      })
      .prefault({}),
    reviews: z
      .object({
        items: z
          .array(
            z.object({
              name: z.string().trim().max(100).default(""),
              content: z.string().trim().max(600).default(""),
              rating: z.number().int().min(1).max(5).default(5),
            }),
          )
          .max(12)
          .default([]),
      })
      .prefault({}),
    contact: z
      .object({
        phone: z.string().trim().max(30).default(""),
        zalo: z.string().trim().max(500).default(""),
        facebook: z.string().trim().max(500).default(""),
        address: z.string().trim().max(300).default(""),
        mapUrl: z.string().trim().max(2000).default(""),
        instagram: z.string().trim().max(500).default(""),
        tiktok: z.string().trim().max(500).default(""),
        youtube: z.string().trim().max(500).default(""),
        messenger: z.string().trim().max(500).default(""),
        email: z.string().trim().max(200).default(""),
        branches: z
          .array(
            z.object({
              name: z.string().trim().max(120).default(""),
              address: z.string().trim().max(300).default(""),
              mapUrl: z.string().trim().max(2000).default(""),
            }),
          )
          .max(8)
          .default([]),
      })
      .prefault({}),
    schedule: z
      .object({
        status: z.enum(["open", "limited", "closed"]).default("open"),
        busyDates: z
          .array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
          .max(366)
          .default([]),
      })
      .prefault({}),
    vouchers: z
      .preprocess((value) => {
        if (!Array.isArray(value)) return [];
        const seen = new Set<string>();
        return value.flatMap((item) => {
          const parsed = voucherSchema.safeParse(item);
          if (!parsed.success || seen.has(parsed.data.code)) return [];
          seen.add(parsed.data.code);
          return [parsed.data];
        });
      }, z.array(voucherSchema).max(20))
      .default([]),
    faq: z
      .object({
        items: z
          .array(
            z.object({
              question: z.string().trim().max(180).default(""),
              answer: z.string().trim().max(1200).default(""),
            }),
          )
          .max(16)
          .default([]),
      })
      .prefault({}),
    blogPosts: z.array(z.object({
      id: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
      title: z.string().trim().max(160),
      category: z.string().trim().max(80).default(""),
      excerpt: z.string().trim().max(320).default(""),
      content: z.string().trim().max(5000),
    })).max(12).default([]),
    seo: z
      .object({
        title: z.string().trim().max(160).default(""),
        description: z.string().trim().max(320).default(""),
      })
      .prefault({}),
    theme: z
      .object({
        styleId: z.preprocess(
          (value) => typeof value === "string" ? canonicalWebsiteStyleId(value) : value,
          z.enum(STYLE_IDS).default("tinh-te"),
        ),
        accentOverride: z
          .string()
          .regex(/^#[0-9a-fA-F]{6}$/)
          .optional(),
        background: z.enum(["auto", "light", "dark"]).default("auto"),
        menuLayout: z.enum(["auto", "top", "side"]).default("auto"),
      })
      .prefault({}),
  })
  .prefault({})
  .transform(({ pageBlocks, sections, ...config }) => ({
    ...config,
    pageBlocks: readPageBlocks(pageBlocks, sections),
  }));

export type WebsiteConfig = z.infer<typeof websiteConfigSchema>;

export function isPublishableWebsitePost(post: WebsiteConfig["blogPosts"][number]): boolean {
  return Boolean(post.title.trim() && post.content.trim());
}

export type WebsitePanelKey =
  | "template"
  | "layout"
  | "general"
  | "theme"
  | "hero"
  | "about"
  | "albums"
  | "videos"
  | "pricing"
  | "reviews"
  | "schedule"
  | "contact"
  | "faq"
  | "blog"
  | "seo"
  | "brand";

export function defaultWebsiteConfig(): WebsiteConfig {
  return websiteConfigSchema.parse({});
}

export function parseWebsiteConfig(json: unknown): WebsiteConfig {
  let value = json;
  if (typeof json === "string") {
    try {
      value = JSON.parse(json);
    } catch {
      return defaultWebsiteConfig();
    }
  }

  const result = websiteConfigSchema.safeParse(value);
  if (!result.success) return defaultWebsiteConfig();
  return result.data;
}

export function websiteCompletion(config: WebsiteConfig): {
  panels: Record<WebsitePanelKey, { done: boolean; missing: boolean }>;
  completed: number;
  total: number;
  label: string;
} {
  const done: Record<WebsitePanelKey, boolean> = {
    template: true,
    layout: DEFAULT_BLOCK_TYPES.every((type) => config.pageBlocks.some((block) => block.type === type)),
    general: Boolean(config.general.studioName.trim()),
    theme: Boolean(config.theme.styleId),
    hero: Boolean(config.hero.title.trim()),
    about: Boolean(config.about.content.trim()),
    albums: config.featuredAlbumIds.length > 0,
    videos: config.videos.items.length > 0,
    pricing: true,
    reviews: config.reviews.items.length > 0,
    contact: Boolean(
      config.contact.phone ||
        config.contact.zalo ||
        config.contact.facebook ||
        config.contact.address,
    ),
    schedule: true,
    faq: config.faq.items.length > 0,
    blog: config.blogPosts.some(isPublishableWebsitePost),
    seo: Boolean(config.seo.title.trim() || config.seo.description.trim()),
    brand: Boolean(config.general.logoUrl || config.general.customDomain),
  };
  const keys = Object.keys(done) as WebsitePanelKey[];
  const completed = keys.filter((key) => done[key]).length;

  return {
    panels: Object.fromEntries(
      keys.map((key) => [key, { done: done[key], missing: !done[key] }]),
    ) as Record<WebsitePanelKey, { done: boolean; missing: boolean }>,
    completed,
    total: keys.length,
    label: `${completed}/${keys.length}`,
  };
}

export function videoEmbedUrl(input: string): string | null {
  return toEmbedUrl(input);
}

export const WEBSITE_ACCENT_SWATCHES = [
  "#e11d48",
  "#db2777",
  "#b4603a",
  "#c9a24b",
  "#15803d",
  "#0ea5e9",
  "#ea580c",
  "#27272a",
] as const;

export type WebsiteVoucher = WebsiteConfig["vouchers"][number];

export function findWebsiteVoucher(
  config: WebsiteConfig,
  code: string,
): WebsiteVoucher | null {
  const wanted = code.trim().toUpperCase();
  if (!wanted) return null;
  return config.vouchers.find((voucher) => voucher.active && voucher.code === wanted) ?? null;
}

export function describeWebsiteVoucher(voucher: WebsiteVoucher): string {
  return voucher.kind === "percent"
    ? `Giảm ${Math.min(voucher.value, 100)}%`
    : `Giảm ${voucher.value.toLocaleString("vi-VN")}đ`;
}

const LIGHT_PALETTE = { bg: "#fbfaf8", surface: "#ffffff", fg: "#1c1917", muted: "#6b645d" };
const DARK_PALETTE = { bg: "#121214", surface: "#1c1c20", fg: "#f5f3ef", muted: "#a8a29e" };

export function websiteBackgroundPalette<
  T extends { bg: string; surface: string; fg: string; muted: string },
>(theme: WebsiteConfig["theme"], palette: T, defaultMode: "light" | "dark"): T {
  if (theme.background === "auto" || theme.background === defaultMode) return palette;
  return { ...palette, ...(theme.background === "dark" ? DARK_PALETTE : LIGHT_PALETTE) };
}

export const WEBSITE_SCHEDULE_STATUS_LABELS: Record<WebsiteConfig["schedule"]["status"], string> = {
  open: "Đang nhận chụp",
  limited: "Sắp kín lịch",
  closed: "Tạm ngưng nhận lịch",
};

function relativeLuminance(hex: string): number {
  const channels = [1, 3, 5].map((index) => {
    const value = parseInt(hex.slice(index, index + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

/** Text colour for accent-filled buttons; recomputed once the studio overrides accent or background. */
export function websiteOnAccentColor(
  theme: WebsiteConfig["theme"],
  style: { fg: string; accent: string },
): string {
  if (!theme.accentOverride && theme.background === "auto") return style.fg;
  const accent = theme.accentOverride ?? style.accent;
  if (!/^#[0-9a-fA-F]{6}$/.test(accent)) return style.fg;
  const luminance = relativeLuminance(accent);
  return 1.05 / (luminance + 0.05) >= (luminance + 0.05) / 0.05 ? "#ffffff" : "#111111";
}
