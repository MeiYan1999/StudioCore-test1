import { z } from "zod";
import { STYLE_IDS } from "./styles";

export const SECTION_KEYS = [
  "hero",
  "highlights",
  "albums",
  "videos",
  "pricing",
  "availability",
  "reviews",
  "about",
  "faq",
] as const;

export type SectionKey = (typeof SECTION_KEYS)[number];

export const ACCENT_PRESETS = [
  "#a65442",
  "#8f6a4f",
  "#b75c79",
  "#557d70",
  "#5d6f9c",
  "#252525",
] as const;

const sectionDefaults: { key: SectionKey; visible: boolean }[] = [
  { key: "hero", visible: true },
  { key: "highlights", visible: true },
  { key: "albums", visible: true },
  { key: "videos", visible: true },
  { key: "pricing", visible: true },
  { key: "availability", visible: true },
  { key: "reviews", visible: true },
  { key: "about", visible: true },
  { key: "faq", visible: true },
];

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

export const websiteConfigSchema = z
  .object({
    sections: z
      .array(
        z.object({
          key: z.enum(SECTION_KEYS),
          visible: z.boolean().default(true),
        }),
      )
      .max(SECTION_KEYS.length)
      .default(sectionDefaults),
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
      })
      .prefault({}),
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
    seo: z
      .object({
        title: z.string().trim().max(160).default(""),
        description: z.string().trim().max(320).default(""),
      })
      .prefault({}),
    theme: z
      .object({
        styleId: z.enum(STYLE_IDS).default("tinh-te"),
        accentOverride: z
          .string()
          .regex(/^#[0-9a-fA-F]{6}$/)
          .optional(),
      })
      .prefault({}),
  })
  .prefault({});

export type WebsiteConfig = z.infer<typeof websiteConfigSchema>;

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
  | "contact"
  | "faq"
  | "seo";

export function defaultWebsiteConfig(): WebsiteConfig {
  return websiteConfigSchema.parse({});
}

function normalizeSections(
  sections: WebsiteConfig["sections"],
): WebsiteConfig["sections"] {
  const seen = new Set<SectionKey>();
  const ordered = sections.filter((section) => {
    if (seen.has(section.key)) return false;
    seen.add(section.key);
    return true;
  });

  for (const section of sectionDefaults) {
    if (!seen.has(section.key)) ordered.push(section);
  }
  return ordered;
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
  return { ...result.data, sections: normalizeSections(result.data.sections) };
}

export function websiteCompletion(config: WebsiteConfig): {
  panels: Record<WebsitePanelKey, { done: boolean; missing: boolean }>;
  completed: number;
  total: number;
  label: string;
} {
  const done: Record<WebsitePanelKey, boolean> = {
    template: true,
    layout: config.sections.length === SECTION_KEYS.length,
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
    faq: config.faq.items.length > 0,
    seo: Boolean(config.seo.title.trim() || config.seo.description.trim()),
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
