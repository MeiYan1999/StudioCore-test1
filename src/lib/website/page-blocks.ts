import { z } from "zod";

export const DEFAULT_BLOCK_TYPES = [
  "hero", "featured", "portfolio", "videos", "pricing", "schedule",
  "testimonials", "blog", "about", "faq",
] as const;

export const CUSTOM_BLOCK_TYPES = [
  "custom_stats", "custom_steps", "custom_cta", "custom_text",
] as const;

export const MAX_CUSTOM_BLOCKS = 30;
export const BLOCK_TEXT_LIMIT = 3000;
export type DefaultBlockType = (typeof DEFAULT_BLOCK_TYPES)[number];
export type CustomBlockType = (typeof CUSTOM_BLOCK_TYPES)[number];

export function safeBlockHref(value: string): string | null {
  if (/^#[\w-]+$/.test(value)) return value;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

const blockDataSchema = z.object({
  eyebrow: z.string().trim().max(100).optional(),
  heading: z.string().trim().max(160).optional(),
  body: z.string().trim().max(BLOCK_TEXT_LIMIT).optional(),
  buttonLabel: z.string().trim().max(80).optional(),
  buttonHref: z.string().trim().max(2000)
    .refine((value) => !value || safeBlockHref(value) !== null, "Hãy nhập liên kết HTTP(S) hoặc #muc-tren-trang.")
    .optional(),
  items: z.array(z.object({
    title: z.string().trim().max(100),
    subtitle: z.string().trim().max(300),
  })).max(4).optional(),
});

const pageBlockSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
  type: z.enum([...DEFAULT_BLOCK_TYPES, ...CUSTOM_BLOCK_TYPES]),
  enabled: z.boolean().default(true),
  data: blockDataSchema.optional(),
});

export type PageBlock = z.infer<typeof pageBlockSchema>;
export type PageBlockData = z.infer<typeof blockDataSchema>;

export const pageBlocksSchema = z.array(pageBlockSchema)
  .max(DEFAULT_BLOCK_TYPES.length + MAX_CUSTOM_BLOCKS)
  .refine(
    (blocks) => blocks.filter((block) => isCustomBlock(block.type)).length <= MAX_CUSTOM_BLOCKS,
  );

const legacyTypes = {
  hero: "hero", highlights: "featured", albums: "portfolio", videos: "videos",
  pricing: "pricing", availability: "schedule", reviews: "testimonials",
  about: "about", faq: "faq",
} as const;

export const legacySectionsSchema = z.array(z.object({
  key: z.enum(Object.keys(legacyTypes) as (keyof typeof legacyTypes)[]),
  visible: z.boolean().default(true),
})).max(9);

export function isCustomBlock(type: PageBlock["type"]): type is CustomBlockType {
  return !(DEFAULT_BLOCK_TYPES as readonly string[]).includes(type);
}

export function completePageBlocks(blocks: PageBlock[], defaultEnabled = false): PageBlock[] {
  const seen = new Set<string>();
  const unique = blocks.flatMap((block) => {
    const custom = isCustomBlock(block.type);
    const id = custom ? block.id : block.type;
    if (seen.has(id) || (custom && (DEFAULT_BLOCK_TYPES as readonly string[]).includes(id))) return [];
    seen.add(id);
    return [{ ...block, id }];
  });
  return [
    ...unique,
    ...DEFAULT_BLOCK_TYPES.filter((type) => !seen.has(type)).map((type) => ({
      id: type, type, enabled: defaultEnabled,
    })),
  ];
}

export function readPageBlocks(
  blocks?: PageBlock[],
  legacySections?: z.infer<typeof legacySectionsSchema>,
): PageBlock[] {
  if (blocks) return completePageBlocks(blocks);
  if (legacySections) {
    const migrated = legacySections.map(({ key, visible }) => ({
      id: legacyTypes[key], type: legacyTypes[key], enabled: visible,
    }));
    return completePageBlocks([...migrated, { id: "blog", type: "blog", enabled: false }], true);
  }
  return completePageBlocks([], true);
}

export function createCustomBlock(type: CustomBlockType, id: string): PageBlock {
  return {
    id, type, enabled: true,
    data: type === "custom_stats" || type === "custom_steps"
      ? { items: Array.from({ length: type === "custom_stats" ? 4 : 3 }, () => ({ title: "", subtitle: "" })) }
      : {},
  };
}
