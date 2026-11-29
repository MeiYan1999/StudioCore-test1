"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  LoaderCircle,
  Monitor,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  Smartphone,
  Trash2,
} from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import {
  saveWebsiteAction,
  setWebsiteEnabledAction,
} from "@/lib/actions/website-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  websiteCompletion,
  type WebsiteConfig,
  type WebsitePanelKey,
} from "@/lib/website/config";
import {
  BLOCK_TEXT_LIMIT,
  createCustomBlock,
  CUSTOM_BLOCK_TYPES,
  isCustomBlock,
  MAX_CUSTOM_BLOCKS,
  safeBlockHref,
  type PageBlock,
  type PageBlockData,
} from "@/lib/website/page-blocks";
import {
  applyWebsiteTemplate,
  TEMPLATE_CATEGORIES,
  WEBSITE_TEMPLATES,
  type TemplateCategoryId,
} from "@/lib/website/templates";
import {
  getWebsiteStyle,
  STYLE_GROUPS,
  WEBSITE_STYLES,
  type WebsiteStyleGroupId,
} from "@/lib/website/styles";
import {
  BrandPanel,
  ContactExtras,
  PanelTip,
  SchedulePanel,
  ThemeOptions,
  VoucherEditor,
} from "@/components/website/website-studio-extra-panels";
import type {
  WebsiteEditorAlbum,
  WebsiteEditorService,
  WebsiteLeadListItem,
  WebsiteStats,
} from "@/lib/services/website-service";

type WebsiteStudioEditorProps = {
  config: WebsiteConfig;
  template: string | null;
  slug: string;
  enabled: boolean;
  albums: WebsiteEditorAlbum[];
  services: WebsiteEditorService[];
  leads: WebsiteLeadListItem[];
  stats: WebsiteStats;
};

const panels: { key: WebsitePanelKey; label: string }[] = [
  { key: "template", label: "Mẫu trọn bộ (16)" },
  { key: "layout", label: "Bố cục kéo thả" },
  { key: "general", label: "Cài đặt chung" },
  { key: "theme", label: "Giao diện" },
  { key: "hero", label: "Banner đầu trang" },
  { key: "about", label: "Giới thiệu" },
  { key: "albums", label: "Album ảnh" },
  { key: "videos", label: "Video" },
  { key: "pricing", label: "Báo giá & Voucher" },
  { key: "schedule", label: "Lịch nhận chụp" },
  { key: "contact", label: "Liên hệ & Chi nhánh" },
  { key: "faq", label: "FAQ" },
  { key: "reviews", label: "Đánh giá" },
  { key: "blog", label: "Nhật ký / Blog" },
  { key: "seo", label: "SEO" },
  { key: "brand", label: "Tên miền & logo" },
];

const blockLabels: Record<PageBlock["type"], string> = {
  hero: "Banner đầu trang",
  featured: "Ảnh nổi bật",
  portfolio: "Bộ sưu tập album",
  videos: "Video",
  pricing: "Bảng giá",
  schedule: "Lịch nhận chụp",
  testimonials: "Đánh giá khách hàng",
  blog: "Blog studio",
  about: "Giới thiệu và liên hệ",
  faq: "Câu hỏi thường gặp",
  custom_stats: "Con số nổi bật",
  custom_steps: "Các bước thực hiện",
  custom_cta: "Banner kêu gọi đặt lịch",
  custom_text: "Nội dung tự do",
};

function TextField({
  id,
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  maxLength,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  maxLength?: number;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

function TextareaField({
  id,
  label,
  value,
  onChange,
  placeholder,
  rows = 4,
  maxLength,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  maxLength?: number;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <textarea
        id={id}
        value={value}
        placeholder={placeholder}
        rows={rows}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
        className="w-full resize-y rounded-lg border border-[var(--input-border)] bg-surface px-3 py-2 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
      />
    </div>
  );
}

function CustomBlockFields({
  block,
  onChange,
}: {
  block: PageBlock;
  onChange: (data: PageBlockData) => void;
}) {
  const data = block.data ?? {};
  const itemCount = block.type === "custom_stats" ? 4 : block.type === "custom_steps" ? 3 : 0;
  const items = Array.from({ length: itemCount }, (_, index) =>
    data.items?.[index] ?? { title: "", subtitle: "" },
  );
  const field = (
    key: "eyebrow" | "heading" | "buttonLabel" | "buttonHref",
    label: string,
    maxLength: number,
    placeholder?: string,
  ) => (
    <TextField
      id={`${block.id}-${key}`}
      label={label}
      value={data[key] ?? ""}
      maxLength={maxLength}
      placeholder={placeholder}
      onChange={(value) => onChange({ ...data, [key]: value })}
    />
  );

  return (
    <div className="space-y-3 border-t border-border pt-3">
      {field("eyebrow", "Nhãn trên tiêu đề", 100)}
      {field("heading", "Tiêu đề", 160)}
      {itemCount === 0 ? (
        <TextareaField
          id={`${block.id}-body`}
          label="Nội dung"
          value={data.body ?? ""}
          maxLength={BLOCK_TEXT_LIMIT}
          onChange={(body) => onChange({ ...data, body })}
        />
      ) : items.map((item, index) => (
        <div key={index} className="grid gap-3 sm:grid-cols-2">
          {(["title", "subtitle"] as const).map((key) => (
            <TextField
              key={key}
              id={`${block.id}-${index}-${key}`}
              label={`${key === "title" ? "Tiêu đề" : "Mô tả"} ${index + 1}`}
              value={item[key]}
              maxLength={key === "title" ? 100 : 300}
              onChange={(value) => onChange({
                ...data,
                items: items.map((entry, i) => i === index ? { ...entry, [key]: value } : entry),
              })}
            />
          ))}
        </div>
      ))}
      {block.type === "custom_cta" ? (
        <>
          {field("buttonLabel", "Nhãn nút", 80)}
          {field("buttonHref", "Liên kết nút", 2000, "#dat-lich hoặc https://…")}
          {data.buttonHref && !safeBlockHref(data.buttonHref.trim()) ? (
            <p className="text-sm text-destructive">Hãy nhập liên kết HTTP(S) hoặc liên kết đến một mục trên trang.</p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function CheckboxRow({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-surface px-3 py-2.5 text-sm"
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 h-4 w-4 accent-primary"
      />
      <span>{label}</span>
    </label>
  );
}

function formatCount(value: number): string {
  return new Intl.NumberFormat("vi-VN").format(value);
}

function subscribeToOrigin(callback: () => void) {
  window.addEventListener("popstate", callback);
  return () => window.removeEventListener("popstate", callback);
}

function getBrowserOrigin() {
  return window.location.origin;
}

function getServerOrigin() {
  return "";
}

export function WebsiteStudioEditor({
  config: initialConfig,
  template: initialTemplate,
  slug,
  enabled: initialEnabled,
  albums,
  services,
  leads,
  stats,
}: WebsiteStudioEditorProps) {
  const [config, setConfig] = useState(initialConfig);
  const [template, setTemplate] = useState(initialTemplate);
  const [enabled, setEnabled] = useState(initialEnabled);
  const [selectedPanel, setSelectedPanel] =
    useState<WebsitePanelKey>("template");
  const [templateCategory, setTemplateCategory] =
    useState<TemplateCategoryId | "all">("all");
  const [styleGroup, setStyleGroup] =
    useState<WebsiteStyleGroupId | "all">("all");
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "phone">(
    "desktop",
  );
  const [previewRevision, setPreviewRevision] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [enableBusy, setEnableBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const qrCanvas = useRef<HTMLCanvasElement>(null);
  const sitePath = `/s/${encodeURIComponent(slug)}`;
  const browserOrigin = useSyncExternalStore(
    subscribeToOrigin,
    getBrowserOrigin,
    getServerOrigin,
  );
  const publicUrl = browserOrigin
    ? new URL(sitePath, browserOrigin).toString()
    : sitePath;

  function updateGeneral<K extends keyof WebsiteConfig["general"]>(
    key: K,
    value: WebsiteConfig["general"][K],
  ) {
    setConfig((current) => ({
      ...current,
      general: { ...current.general, [key]: value },
    }));
    setDirty(true);
  }

  function updateHero<K extends keyof WebsiteConfig["hero"]>(
    key: K,
    value: WebsiteConfig["hero"][K],
  ) {
    setConfig((current) => ({
      ...current,
      hero: { ...current.hero, [key]: value },
    }));
    setDirty(true);
  }

  function updateContact<K extends keyof WebsiteConfig["contact"]>(
    key: K,
    value: WebsiteConfig["contact"][K],
  ) {
    setConfig((current) => ({
      ...current,
      contact: { ...current.contact, [key]: value },
    }));
    setDirty(true);
  }

  async function save() {
    setSaving(true);
    setNotice("");
    const result = await saveWebsiteAction({ config, template });
    if (result.ok) {
      setConfig(result.config);
      setTemplate(result.template);
      setDirty(false);
      setPreviewRevision((revision) => revision + 1);
      setNotice(result.message);
    } else {
      setNotice(result.message);
    }
    setSaving(false);
  }

  async function toggleEnabled(value: boolean) {
    setEnableBusy(true);
    setNotice("");
    const result = await setWebsiteEnabledAction(value);
    if (result.ok) {
      setEnabled(value);
      setPreviewRevision((revision) => revision + 1);
      setNotice(result.message);
    } else {
      setNotice(result.message);
    }
    setEnableBusy(false);
  }

  function downloadQr() {
    const canvas = qrCanvas.current;
    if (!canvas) {
      setNotice("Mã QR chưa sẵn sàng. Vui lòng thử lại.");
      return;
    }
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `website-${slug}-qr.png`;
    link.click();
  }

  function updateBlocks(update: (blocks: PageBlock[]) => PageBlock[]) {
    setConfig((current) => ({ ...current, pageBlocks: update(current.pageBlocks) }));
    setDirty(true);
  }

  function moveBlock(id: string, offset: number) {
    updateBlocks((blocks) => {
      const index = blocks.findIndex((block) => block.id === id);
      const nextIndex = index + offset;
      if (index < 0 || nextIndex < 0 || nextIndex >= blocks.length) return blocks;
      const next = [...blocks];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
  }

  function updateBlog(update: (posts: WebsiteConfig["blogPosts"]) => WebsiteConfig["blogPosts"]) {
    setConfig((current) => ({ ...current, blogPosts: update(current.blogPosts) }));
    setDirty(true);
  }

  const updateConfig = (updater: (current: WebsiteConfig) => WebsiteConfig) => {
    setConfig(updater);
    setDirty(true);
  };

  function renderPanel() {
    switch (selectedPanel) {
      case "template": {
        const templates = WEBSITE_TEMPLATES.filter(
          (item) =>
            templateCategory === "all" || item.category === templateCategory,
        );
        return (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Mẫu trọn bộ (16)</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Mẫu sẽ điền sẵn nội dung, bố cục, đánh giá và câu hỏi thường gặp.
                Thông tin liên hệ, album và dịch vụ đã chọn vẫn được giữ lại.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={templateCategory === "all"}
                onClick={() => setTemplateCategory("all")}
                className={`rounded-full border px-3 py-1.5 text-xs ${
                  templateCategory === "all"
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-surface"
                }`}
              >
                Tất cả ngành ({WEBSITE_TEMPLATES.length})
              </button>
              {TEMPLATE_CATEGORIES.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  aria-pressed={templateCategory === category.id}
                  onClick={() => setTemplateCategory(category.id)}
                  className={`rounded-full border px-3 py-1.5 text-xs ${
                    templateCategory === category.id
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-surface"
                  }`}
                >
                  {category.label} (
                  {
                    WEBSITE_TEMPLATES.filter(
                      (item) => item.category === category.id,
                    ).length
                  }
                  )
                </button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {templates.map((item) => {
                const style = getWebsiteStyle(item.styleId);
                return (
                <article
                  key={item.id}
                  className={`rounded-xl border p-4 ${
                    template === item.id
                      ? "border-primary bg-accent/40"
                      : "border-border bg-surface"
                  }`}
                >
                  <div
                    className="mb-3 rounded-lg px-3 py-4"
                    style={{
                      backgroundColor: style.palette.bg,
                      color: style.palette.fg,
                    }}
                  >
                    <p className="text-[10px] font-semibold tracking-wide">
                      {item.industry}
                    </p>
                    <p className="mt-2 font-serif text-lg">{item.name}</p>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-accent px-2 py-1 text-[10px] font-medium">
                      {item.badge}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      {item.blockCount} khối
                    </span>
                  </div>
                  <h3 className="font-semibold">{item.name}</h3>
                  <p className="mt-2 min-h-10 text-xs leading-5 text-muted-foreground">
                    {item.description}
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Phong cách {style.name} ({style.defaultMode === "dark" ? "Nền tối" : "Nền sáng"})
                  </p>
                  <div className="mt-3 flex gap-2">
                    <Button
                      className="flex-1"
                      size="sm"
                      variant={template === item.id ? "secondary" : "outline"}
                      disabled={template === item.id}
                      onClick={() => {
                        setConfig((current) =>
                          applyWebsiteTemplate(current, item.id, template),
                        );
                        setTemplate(item.id);
                        setDirty(true);
                      }}
                    >
                      {template === item.id ? "Đang chọn mẫu" : "Dùng mẫu này"}
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <Link
                        href={`/website-templates/${item.id}`}
                        target="_blank"
                      >
                        Xem thử
                      </Link>
                    </Button>
                  </div>
                </article>
                );
              })}
            </div>
          </div>
        );
      }
      case "layout": {
        const canAddBlock = config.pageBlocks.filter((block) => isCustomBlock(block.type)).length < MAX_CUSTOM_BLOCKS;
        return (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Bố cục website</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Sắp xếp hoặc ẩn từng khối. Bạn có thể thêm nhiều khối nội dung tùy chỉnh.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {CUSTOM_BLOCK_TYPES.map((type) => (
                <Button
                  key={type}
                  variant="outline"
                  size="sm"
                  disabled={!canAddBlock}
                  onClick={() => {
                    const block = createCustomBlock(type, crypto.randomUUID());
                    updateBlocks((blocks) => [...blocks, block]);
                  }}
                >
                  <Plus className="h-4 w-4" aria-hidden />
                  {blockLabels[type]}
                </Button>
              ))}
            </div>
            <div className="space-y-2">
              {config.pageBlocks.map((block, index) => (
                <div key={block.id} className="space-y-3 rounded-xl border border-border bg-surface p-3">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost" size="icon" onClick={() => moveBlock(block.id, -1)}
                      disabled={index === 0} aria-label={`Đưa ${blockLabels[block.type]} lên trên`}
                    >
                      <ArrowUp className="h-4 w-4" aria-hidden />
                    </Button>
                    <Button
                      variant="ghost" size="icon" onClick={() => moveBlock(block.id, 1)}
                      disabled={index === config.pageBlocks.length - 1}
                      aria-label={`Đưa ${blockLabels[block.type]} xuống dưới`}
                    >
                      <ArrowDown className="h-4 w-4" aria-hidden />
                    </Button>
                    <span className="min-w-0 flex-1 text-sm font-medium">{blockLabels[block.type]}</span>
                    <Button
                      variant="ghost" size="icon" role="switch" aria-checked={block.enabled}
                      aria-label={`Hiển thị ${blockLabels[block.type]}`}
                      onClick={() => updateBlocks((blocks) => blocks.map((item) =>
                        item.id === block.id ? { ...item, enabled: !item.enabled } : item,
                      ))}
                    >
                      {block.enabled ? <Eye className="h-4 w-4" aria-hidden /> : <EyeOff className="h-4 w-4" aria-hidden />}
                    </Button>
                    {isCustomBlock(block.type) ? (
                      <Button
                        variant="ghost" size="icon" aria-label={`Xóa ${blockLabels[block.type]}`}
                        onClick={() => updateBlocks((blocks) => blocks.filter((item) => item.id !== block.id))}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </Button>
                    ) : null}
                  </div>
                  {isCustomBlock(block.type) ? (
                    <CustomBlockFields block={block} onChange={(data) =>
                      updateBlocks((blocks) => blocks.map((item) => item.id === block.id ? { ...item, data } : item))
                    } />
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        );
      }
      case "general":
        return (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Cài đặt chung</h2>
            <TextField
              id="website-studio-name"
              label="Tên studio"
              value={config.general.studioName}
              maxLength={100}
              onChange={(value) => updateGeneral("studioName", value)}
            />
            <TextField
              id="website-slogan"
              label="Slogan"
              value={config.general.slogan}
              maxLength={180}
              onChange={(value) => updateGeneral("slogan", value)}
            />
            <TextField
              id="website-city"
              label="Địa chỉ / Thành phố"
              value={config.general.city}
              maxLength={120}
              onChange={(value) => updateGeneral("city", value)}
            />
            <CheckboxRow
              id="website-announcement-enabled"
              label="Hiện thanh thông báo trên website"
              checked={config.general.announcement.enabled}
              onChange={(enabledValue) => {
                updateGeneral("announcement", {
                  ...config.general.announcement,
                  enabled: enabledValue,
                });
              }}
            />
            <TextareaField
              id="website-announcement-text"
              label="Nội dung thông báo"
              value={config.general.announcement.text}
              maxLength={200}
              rows={2}
              onChange={(value) =>
                updateGeneral("announcement", {
                  ...config.general.announcement,
                  text: value,
                })
              }
            />
            <CheckboxRow
              id="website-floating-contact"
              label="Hiện nút nổi Gọi / Zalo"
              checked={config.general.floatingContact}
              onChange={(value) => updateGeneral("floatingContact", value)}
            />
          </div>
        );
      case "theme": {
        const activeStyle = getWebsiteStyle(config.theme.styleId);
        const visibleStyles = WEBSITE_STYLES.filter(
          (style) => styleGroup === "all" || style.category === styleGroup,
        );
        return (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-semibold">Giao diện website</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Chọn một trong 40 phong cách, sau đó tùy chỉnh màu nhấn nếu cần.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {STYLE_GROUPS.map((group) => (
                <button
                  key={group.id}
                  type="button"
                  aria-pressed={styleGroup === group.id}
                  onClick={() => setStyleGroup(group.id)}
                  className={`rounded-full border px-3 py-1.5 text-xs ${
                    styleGroup === group.id
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-surface"
                  }`}
                >
                  {group.label} ({group.count})
                </button>
              ))}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {visibleStyles.map((style) => (
                <button
                  key={style.id}
                  type="button"
                  aria-pressed={config.theme.styleId === style.id}
                  onClick={() => {
                    setConfig((current) => ({
                      ...current,
                      theme: { ...current.theme, styleId: style.id, accentOverride: undefined },
                    }));
                    setDirty(true);
                  }}
                  className={`rounded-xl border p-3 text-left ${
                    config.theme.styleId === style.id
                      ? "border-primary ring-1 ring-primary"
                      : "border-border"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold">{style.name}</span>
                    <span className="text-[10px] text-muted-foreground">
                      {style.defaultMode === "dark" ? "Nền tối" : "Nền sáng"} ·{" "}
                      {{
                        "full-bleed": "Toàn màn",
                        centered: "Căn giữa",
                        split: "2 cột",
                        framed: "Khung triển lãm",
                        magazine: "Tạp chí 2 ảnh",
                        minimal: "Tối giản",
                      }[style.heroStyle]}
                      {style.defaultMenu === "left" ? " · Menu dọc" : ""}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {style.tagline}
                  </p>
                  <div className="mt-3 flex h-5 overflow-hidden rounded-md">
                    {[style.palette.bg, style.palette.surface, style.palette.accent].map(
                      (color) => (
                        <span
                          key={color}
                          className="flex-1"
                          style={{ backgroundColor: color }}
                        />
                      ),
                    )}
                  </div>
                </button>
              ))}
            </div>
            <fieldset className="space-y-3 rounded-xl border border-border p-3">
              <legend className="px-1 text-sm font-medium">Màu nhấn riêng</legend>
              <div className="flex items-center gap-3">
                <Input
                  type="color"
                  aria-label="Chọn màu nhấn riêng"
                  value={config.theme.accentOverride ?? activeStyle.palette.accent}
                  onChange={(event) => {
                    const accentOverride = event.target.value;
                    setConfig((current) => ({
                      ...current,
                      theme: { ...current.theme, accentOverride },
                    }));
                    setDirty(true);
                  }}
                  className="h-10 w-16 p-1"
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!config.theme.accentOverride}
                  onClick={() => {
                    setConfig((current) => ({
                      ...current,
                      theme: { ...current.theme, accentOverride: undefined },
                    }));
                    setDirty(true);
                  }}
                >
                  Dùng màu của phong cách
                </Button>
              </div>
            </fieldset>
            <ThemeOptions config={config} update={updateConfig} />
          </div>
        );
      }
      case "hero":
        return (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Banner đầu trang</h2>
            <TextField
              id="website-hero-title"
              label="Tiêu đề"
              value={config.hero.title}
              maxLength={160}
              onChange={(value) => updateHero("title", value)}
            />
            <TextareaField
              id="website-hero-subtitle"
              label="Mô tả ngắn"
              value={config.hero.subtitle}
              maxLength={500}
              onChange={(value) => updateHero("subtitle", value)}
            />
            <TextField
              id="website-hero-image"
              label="Đường dẫn ảnh bìa"
              value={config.hero.coverImageUrl}
              placeholder="https://… hoặc đường dẫn ảnh trong StudioCore"
              maxLength={2000}
              onChange={(value) => updateHero("coverImageUrl", value)}
            />
          </div>
        );
      case "about":
        return (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Giới thiệu</h2>
            <p className="text-sm text-muted-foreground">
              Chia sẻ phong cách chụp, kinh nghiệm và cách studio đồng hành cùng khách hàng.
            </p>
            <TextareaField
              id="website-about"
              label="Nội dung giới thiệu"
              value={config.about.content}
              rows={8}
              maxLength={5000}
              onChange={(value) => {
                setConfig((current) => ({
                  ...current,
                  about: { content: value },
                }));
                setDirty(true);
              }}
            />
          </div>
        );
      case "albums":
        return (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Album ảnh nổi bật</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Chỉ ảnh thuộc các album được chọn mới xuất hiện trên website. Tối đa 12 album.
              </p>
            </div>
            {albums.length ? (
              <div className="space-y-2">
                {albums.map((album) => (
                  <CheckboxRow
                    key={album.id}
                    id={`website-album-${album.id}`}
                    label={`${album.title} · ${album.status}`}
                    checked={config.featuredAlbumIds.includes(album.id)}
                    onChange={(checked) => {
                      setConfig((current) => {
                        const ids = current.featuredAlbumIds.filter(
                          (id) => id !== album.id,
                        );
                        return {
                          ...current,
                          featuredAlbumIds: checked
                            ? [...ids, album.id].slice(0, 12)
                            : ids,
                        };
                      });
                      setDirty(true);
                    }}
                  />
                ))}
              </div>
            ) : (
              <p className="rounded-lg bg-surface-muted p-4 text-sm text-muted-foreground">
                Studio chưa có album ảnh nào.
              </p>
            )}
          </div>
        );
      case "videos":
        return (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Video</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Thêm liên kết YouTube hoặc Vimeo. Liên kết sẽ được chuyển thành trình phát nhúng an toàn.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(["grid", "single"] as const).map((layout) => (
                <button
                  key={layout}
                  type="button"
                  aria-pressed={config.videos.layout === layout}
                  onClick={() => {
                    setConfig((current) => ({
                      ...current,
                      videos: { ...current.videos, layout },
                    }));
                    setDirty(true);
                  }}
                  className={`rounded-lg border px-3 py-2 text-sm ${
                    config.videos.layout === layout
                      ? "border-primary bg-accent text-accent-foreground"
                      : "border-border bg-surface"
                  }`}
                >
                  {layout === "grid" ? "Dạng lưới" : "Một video lớn"}
                </button>
              ))}
            </div>
            {config.videos.items.map((video, index) => (
              <div
                key={`video-${index}`}
                className="space-y-3 rounded-xl border border-border bg-surface p-3"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">Video {index + 1}</p>
                  <button
                    type="button"
                    aria-label={`Xóa video ${index + 1}`}
                    onClick={() => {
                      setConfig((current) => ({
                        ...current,
                        videos: {
                          ...current.videos,
                          items: current.videos.items.filter(
                            (_, itemIndex) => itemIndex !== index,
                          ),
                        },
                      }));
                      setDirty(true);
                    }}
                    className="rounded-md p-1 text-muted-foreground hover:bg-accent"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </div>
                <TextField
                  id={`website-video-url-${index}`}
                  label="Liên kết video"
                  value={video.url}
                  maxLength={500}
                  onChange={(value) => {
                    setConfig((current) => ({
                      ...current,
                      videos: {
                        ...current.videos,
                        items: current.videos.items.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, url: value } : item,
                        ),
                      },
                    }));
                    setDirty(true);
                  }}
                />
                <TextField
                  id={`website-video-title-${index}`}
                  label="Tiêu đề video"
                  value={video.title}
                  maxLength={120}
                  onChange={(value) => {
                    setConfig((current) => ({
                      ...current,
                      videos: {
                        ...current.videos,
                        items: current.videos.items.map((item, itemIndex) =>
                          itemIndex === index
                            ? { ...item, title: value }
                            : item,
                        ),
                      },
                    }));
                    setDirty(true);
                  }}
                />
              </div>
            ))}
            <Button
              variant="outline"
              size="sm"
              disabled={config.videos.items.length >= 8}
              onClick={() => {
                setConfig((current) => ({
                  ...current,
                  videos: {
                    ...current.videos,
                    items: [...current.videos.items, { url: "", title: "" }],
                  },
                }));
                setDirty(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden />
              Thêm video
            </Button>
          </div>
        );
      case "pricing":
        return (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Bảng giá</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Để trống lựa chọn để hiện tất cả dịch vụ đang hoạt động của studio.
              </p>
            </div>
            {services.length ? (
              <div className="space-y-2">
                <CheckboxRow
                  id="website-all-services"
                  label="Hiện tất cả dịch vụ đang hoạt động"
                  checked={config.pricing.serviceIds.length === 0}
                  onChange={(checked) => {
                    if (checked) {
                      setConfig((current) => ({
                        ...current,
                        pricing: {
                          ...current.pricing,
                          serviceIds: [],
                        },
                      }));
                    }
                    setDirty(true);
                  }}
                />
                {services.map((service) => (
                  <CheckboxRow
                    key={service.id}
                    id={`website-service-${service.id}`}
                    label={`${service.name} · ${formatCount(service.price)}đ`}
                    checked={
                      config.pricing.serviceIds.length === 0 ||
                      config.pricing.serviceIds.includes(service.id)
                    }
                    onChange={(checked) => {
                      setConfig((current) => {
                        if (current.pricing.serviceIds.length === 0) {
                          return {
                            ...current,
                            pricing: {
                              ...current.pricing,
                              serviceIds: checked
                                ? []
                                : services
                                    .filter((item) => item.id !== service.id)
                                    .map((item) => item.id),
                            },
                          };
                        }
                        const ids = current.pricing.serviceIds.filter(
                          (id) => id !== service.id,
                        );
                        const next = checked ? [...ids, service.id] : ids;
                        return {
                          ...current,
                          pricing: {
                            ...current.pricing,
                            serviceIds:
                              next.length === services.length ? [] : next,
                          },
                        };
                      });
                      setDirty(true);
                    }}
                  />
                ))}
              </div>
            ) : (
              <p className="rounded-lg bg-surface-muted p-4 text-sm text-muted-foreground">
                Studio chưa có dịch vụ hoạt động.
              </p>
            )}
            <div className="space-y-3 border-t border-border pt-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">Gói giá mẫu</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Các gói này hiển thị cùng dịch vụ đã chọn.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={config.pricing.packages.length >= 12}
                  onClick={() => {
                    setConfig((current) => ({
                      ...current,
                      pricing: {
                        ...current.pricing,
                        packages: [
                          ...current.pricing.packages,
                          {
                            name: "",
                            price: 0,
                            description: "",
                            features: [],
                          },
                        ],
                      },
                    }));
                    setDirty(true);
                  }}
                >
                  <Plus className="h-4 w-4" aria-hidden />
                  Thêm gói
                </Button>
              </div>
              {config.pricing.packages.map((item, index) => (
                <div
                  key={`package-${index}`}
                  className="space-y-3 rounded-xl border border-border bg-surface p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium">Gói {index + 1}</p>
                    <button
                      type="button"
                      aria-label={`Xóa gói giá ${index + 1}`}
                      onClick={() => {
                        setConfig((current) => ({
                          ...current,
                          pricing: {
                            ...current.pricing,
                            packages: current.pricing.packages.filter(
                              (_, itemIndex) => itemIndex !== index,
                            ),
                          },
                        }));
                        setDirty(true);
                      }}
                      className="rounded-md p-1 text-muted-foreground hover:bg-accent"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                  <TextField
                    id={`website-package-name-${index}`}
                    label="Tên gói"
                    value={item.name}
                    maxLength={100}
                    onChange={(name) => {
                      setConfig((current) => ({
                        ...current,
                        pricing: {
                          ...current.pricing,
                          packages: current.pricing.packages.map((row, rowIndex) =>
                            rowIndex === index ? { ...row, name } : row,
                          ),
                        },
                      }));
                      setDirty(true);
                    }}
                  />
                  <div className="space-y-1.5">
                    <Label htmlFor={`website-package-price-${index}`}>Giá</Label>
                    <Input
                      id={`website-package-price-${index}`}
                      type="number"
                      min={0}
                      max={1000000000}
                      value={item.price}
                      onChange={(event) => {
                        const price = Math.max(0, Number(event.target.value) || 0);
                        setConfig((current) => ({
                          ...current,
                          pricing: {
                            ...current.pricing,
                            packages: current.pricing.packages.map((row, rowIndex) =>
                              rowIndex === index ? { ...row, price } : row,
                            ),
                          },
                        }));
                        setDirty(true);
                      }}
                    />
                  </div>
                  <TextareaField
                    id={`website-package-description-${index}`}
                    label="Mô tả"
                    value={item.description}
                    maxLength={300}
                    rows={2}
                    onChange={(description) => {
                      setConfig((current) => ({
                        ...current,
                        pricing: {
                          ...current.pricing,
                          packages: current.pricing.packages.map((row, rowIndex) =>
                            rowIndex === index
                              ? { ...row, description }
                              : row,
                          ),
                        },
                      }));
                      setDirty(true);
                    }}
                  />
                  <TextareaField
                    id={`website-package-features-${index}`}
                    label="Quyền lợi (mỗi dòng một mục)"
                    value={item.features.join("\n")}
                    maxLength={2000}
                    rows={3}
                    onChange={(value) => {
                      const features = value
                        .split("\n")
                        .slice(0, 12)
                        .map((feature) => feature.slice(0, 160));
                      setConfig((current) => ({
                        ...current,
                        pricing: {
                          ...current.pricing,
                          packages: current.pricing.packages.map((row, rowIndex) =>
                            rowIndex === index ? { ...row, features } : row,
                          ),
                        },
                      }));
                      setDirty(true);
                    }}
                  />
                </div>
              ))}
            </div>
            <VoucherEditor config={config} update={updateConfig} />
          </div>
        );
      case "reviews":
        return (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Đánh giá khách hàng</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Chỉ đăng nhận xét đã được khách hàng đồng ý chia sẻ.
              </p>
            </div>
            {config.reviews.items.map((review, index) => (
              <div
                key={`review-${index}`}
                className="space-y-3 rounded-xl border border-border bg-surface p-3"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">Đánh giá {index + 1}</p>
                  <button
                    type="button"
                    aria-label={`Xóa đánh giá ${index + 1}`}
                    onClick={() => {
                      setConfig((current) => ({
                        ...current,
                        reviews: {
                          items: current.reviews.items.filter(
                            (_, itemIndex) => itemIndex !== index,
                          ),
                        },
                      }));
                      setDirty(true);
                    }}
                    className="rounded-md p-1 text-muted-foreground hover:bg-accent"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </div>
                <TextField
                  id={`website-review-name-${index}`}
                  label="Tên khách hàng"
                  value={review.name}
                  maxLength={100}
                  onChange={(value) => {
                    setConfig((current) => ({
                      ...current,
                      reviews: {
                        items: current.reviews.items.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, name: value } : item,
                        ),
                      },
                    }));
                    setDirty(true);
                  }}
                />
                <TextareaField
                  id={`website-review-content-${index}`}
                  label="Nội dung"
                  value={review.content}
                  maxLength={600}
                  rows={3}
                  onChange={(value) => {
                    setConfig((current) => ({
                      ...current,
                      reviews: {
                        items: current.reviews.items.map((item, itemIndex) =>
                          itemIndex === index
                            ? { ...item, content: value }
                            : item,
                        ),
                      },
                    }));
                    setDirty(true);
                  }}
                />
                <div className="space-y-1.5">
                  <Label htmlFor={`website-review-rating-${index}`}>Số sao</Label>
                  <select
                    id={`website-review-rating-${index}`}
                    value={review.rating}
                    onChange={(event) => {
                      const rating = Number(event.target.value) as 1 | 2 | 3 | 4 | 5;
                      setConfig((current) => ({
                        ...current,
                        reviews: {
                          items: current.reviews.items.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, rating } : item,
                          ),
                        },
                      }));
                      setDirty(true);
                    }}
                    className="h-10 w-full rounded-lg border border-[var(--input-border)] bg-surface px-3 text-sm"
                  >
                    {[5, 4, 3, 2, 1].map((rating) => (
                      <option key={rating} value={rating}>
                        {rating} sao
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
            <Button
              variant="outline"
              size="sm"
              disabled={config.reviews.items.length >= 12}
              onClick={() => {
                setConfig((current) => ({
                  ...current,
                  reviews: {
                    items: [
                      ...current.reviews.items,
                      { name: "", content: "", rating: 5 },
                    ],
                  },
                }));
                setDirty(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden />
              Thêm đánh giá
            </Button>
          </div>
        );
      case "contact":
        return (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Liên hệ</h2>
            <TextField
              id="website-phone"
              label="Số điện thoại"
              type="tel"
              value={config.contact.phone}
              maxLength={30}
              onChange={(value) => updateContact("phone", value)}
            />
            <TextField
              id="website-zalo"
              label="Liên kết hoặc số điện thoại Zalo"
              value={config.contact.zalo}
              maxLength={500}
              onChange={(value) => updateContact("zalo", value)}
            />
            <TextField
              id="website-facebook"
              label="Trang Facebook"
              value={config.contact.facebook}
              maxLength={500}
              onChange={(value) => updateContact("facebook", value)}
            />
            <TextField
              id="website-address"
              label="Địa chỉ"
              value={config.contact.address}
              maxLength={300}
              onChange={(value) => updateContact("address", value)}
            />
            <TextField
              id="website-map"
              label="Liên kết bản đồ"
              value={config.contact.mapUrl}
              maxLength={2000}
              onChange={(value) => updateContact("mapUrl", value)}
            />
            <ContactExtras config={config} update={updateConfig} />
          </div>
        );
      case "schedule":
        return <SchedulePanel config={config} update={updateConfig} />;
      case "brand":
        return <BrandPanel config={config} update={updateConfig} />;
      case "faq":
        return (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Câu hỏi thường gặp</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Giải đáp những điều khách thường muốn biết trước khi đặt lịch.
              </p>
            </div>
            {config.faq.items.map((item, index) => (
              <div
                key={`faq-${index}`}
                className="space-y-3 rounded-xl border border-border bg-surface p-3"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">Câu hỏi {index + 1}</p>
                  <button
                    type="button"
                    aria-label={`Xóa câu hỏi ${index + 1}`}
                    onClick={() => {
                      setConfig((current) => ({
                        ...current,
                        faq: {
                          items: current.faq.items.filter(
                            (_, itemIndex) => itemIndex !== index,
                          ),
                        },
                      }));
                      setDirty(true);
                    }}
                    className="rounded-md p-1 text-muted-foreground hover:bg-accent"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </div>
                <TextField
                  id={`website-faq-question-${index}`}
                  label="Câu hỏi"
                  value={item.question}
                  maxLength={180}
                  onChange={(value) => {
                    setConfig((current) => ({
                      ...current,
                      faq: {
                        items: current.faq.items.map((row, itemIndex) =>
                          itemIndex === index
                            ? { ...row, question: value }
                            : row,
                        ),
                      },
                    }));
                    setDirty(true);
                  }}
                />
                <TextareaField
                  id={`website-faq-answer-${index}`}
                  label="Câu trả lời"
                  value={item.answer}
                  maxLength={1200}
                  rows={3}
                  onChange={(value) => {
                    setConfig((current) => ({
                      ...current,
                      faq: {
                        items: current.faq.items.map((row, itemIndex) =>
                          itemIndex === index
                            ? { ...row, answer: value }
                            : row,
                        ),
                      },
                    }));
                    setDirty(true);
                  }}
                />
              </div>
            ))}
            <Button
              variant="outline"
              size="sm"
              disabled={config.faq.items.length >= 16}
              onClick={() => {
                setConfig((current) => ({
                  ...current,
                  faq: {
                    items: [
                      ...current.faq.items,
                      { question: "", answer: "" },
                    ],
                  },
                }));
                setDirty(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden />
              Thêm câu hỏi
            </Button>
          </div>
        );
      case "blog":
        return (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Blog studio</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Bài chưa có tiêu đề hoặc nội dung được lưu nháp. Bài hoàn chỉnh sẽ xuất hiện khi khối Blog studio được bật trong Bố cục.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={config.blogPosts.length >= 12}
              onClick={() => {
                const post = { id: crypto.randomUUID(), title: "", category: "", excerpt: "", content: "" };
                updateBlog((posts) => [post, ...posts]);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden /> Viết bài mới
            </Button>
            {config.blogPosts.map((post, index) => {
              const updatePost = (field: "title" | "category" | "excerpt" | "content", value: string) =>
                updateBlog((posts) => posts.map((item) => item.id === post.id ? { ...item, [field]: value } : item));
              return (
                <div key={post.id} className="space-y-3 rounded-xl border border-border p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">Bài viết {index + 1}</span>
                    <Button variant="ghost" size="icon" aria-label={`Xóa bài viết ${index + 1}`}
                      onClick={() => updateBlog((posts) => posts.filter((item) => item.id !== post.id))}>
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>
                  <TextField id={`${post.id}-title`} label="Tiêu đề" value={post.title} maxLength={160} onChange={(value) => updatePost("title", value)} />
                  <TextField id={`${post.id}-category`} label="Chuyên mục" value={post.category} maxLength={80} onChange={(value) => updatePost("category", value)} />
                  <TextField id={`${post.id}-excerpt`} label="Tóm tắt" value={post.excerpt} maxLength={320} onChange={(value) => updatePost("excerpt", value)} />
                  <TextareaField id={`${post.id}-content`} label="Nội dung" value={post.content} maxLength={5000} onChange={(value) => updatePost("content", value)} />
                </div>
              );
            })}
          </div>
        );
      case "seo":
        return (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Tối ưu tìm kiếm</h2>
            <TextField
              id="website-seo-title"
              label="Tiêu đề SEO"
              value={config.seo.title}
              maxLength={160}
              onChange={(value) => {
                setConfig((current) => ({
                  ...current,
                  seo: { ...current.seo, title: value },
                }));
                setDirty(true);
              }}
            />
            <TextareaField
              id="website-seo-description"
              label="Mô tả SEO"
              value={config.seo.description}
              rows={3}
              maxLength={320}
              onChange={(value) => {
                setConfig((current) => ({
                  ...current,
                  seo: { ...current.seo, description: value },
                }));
                setDirty(true);
              }}
            />
          </div>
        );
    }
  }

  const completion = websiteCompletion(config);
  const previewSrc = `${sitePath}?preview=1&revision=${previewRevision}`;

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">
              Địa chỉ website
            </p>
            <a
              href={sitePath}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex max-w-full items-center gap-2 break-all text-sm font-medium text-primary hover:underline"
            >
              {publicUrl}
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
            </a>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium">
              <input
                type="checkbox"
                role="switch"
                checked={enabled}
                disabled={enableBusy}
                onChange={(event) => toggleEnabled(event.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              Kích hoạt website
              {enableBusy ? (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
              ) : null}
            </label>
            <div className="flex h-10 items-center rounded-lg border border-border p-1">
              <button
                type="button"
                aria-pressed={previewDevice === "desktop"}
                onClick={() => setPreviewDevice("desktop")}
                className={`flex h-8 items-center gap-1.5 rounded-md px-2 text-xs ${
                  previewDevice === "desktop"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground"
                }`}
              >
                <Monitor className="h-3.5 w-3.5" aria-hidden />
                Máy tính
              </button>
              <button
                type="button"
                aria-pressed={previewDevice === "phone"}
                onClick={() => setPreviewDevice("phone")}
                className={`flex h-8 items-center gap-1.5 rounded-md px-2 text-xs ${
                  previewDevice === "phone"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground"
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden />
                Điện thoại
              </button>
            </div>
            <Button variant="outline" size="sm" onClick={downloadQr}>
              <QrCode className="h-4 w-4" aria-hidden />
              Tải QR
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={sitePath} target="_blank" rel="noreferrer">
                <Globe className="h-4 w-4" aria-hidden />
                Mở website
              </a>
            </Button>
            <span className="absolute -left-[9999px]" aria-hidden="true">
              <QRCodeCanvas
                value={publicUrl}
                size={512}
                ref={qrCanvas}
                includeMargin
              />
            </span>
          </div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Lượt xem", value: formatCount(stats.views) },
          { label: "Bấm Zalo / Gọi", value: formatCount(stats.contactClicks) },
          { label: "Form đặt lịch", value: formatCount(stats.bookings) },
          {
            label: "Tỷ lệ chuyển đổi",
            value:
              stats.views === 0
                ? "0%"
                : `${stats.conversionRate.toFixed(1)}%`,
          },
        ].map((stat) => (
          <article
            key={stat.label}
            className="rounded-xl border border-border bg-surface p-4"
          >
            <p className="text-xs font-medium text-muted-foreground">
              {stat.label} · 30 ngày
            </p>
            <p className="mt-2 text-2xl font-semibold">{stat.value}</p>
          </article>
        ))}
      </section>

      <div className="grid items-start gap-4 xl:grid-cols-[230px_minmax(0,1fr)_minmax(320px,0.95fr)]">
        <aside className="rounded-2xl border border-border bg-surface p-3">
          <div className="px-2 pb-3">
            <p className="text-sm font-semibold">Nội dung website</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {completion.label} phần đã xong
            </p>
            <div
              className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-label="Tiến độ hoàn thiện website"
              aria-valuemin={0}
              aria-valuemax={completion.total}
              aria-valuenow={completion.completed}
            >
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{
                  width: `${(completion.completed / completion.total) * 100}%`,
                }}
              />
            </div>
          </div>
          <nav aria-label="Các phần thiết lập website" className="space-y-1">
            {panels.map((panel) => {
              const done = completion.panels[panel.key].done;
              return (
                <button
                  key={panel.key}
                  type="button"
                  aria-current={selectedPanel === panel.key ? "page" : undefined}
                  onClick={() => setSelectedPanel(panel.key)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium ${
                    selectedPanel === panel.key
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                  }`}
                >
                  <span className="min-w-0 truncate">{panel.label}</span>
                  <span
                    className={`shrink-0 ${
                      done ? "text-emerald-600" : "text-amber-600"
                    }`}
                  >
                    {done ? (
                      <span className="inline-flex items-center gap-1">
                        <Check className="h-3.5 w-3.5" aria-hidden />
                        <span className="sr-only">Đã xong</span>
                      </span>
                    ) : (
                      "Thiếu"
                    )}
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        <section className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-5">
          <div className="min-h-[380px]">
            <PanelTip panel={selectedPanel} />
            {renderPanel()}
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <p
              aria-live="polite"
              className={`text-xs ${
                dirty ? "text-amber-700" : "text-muted-foreground"
              }`}
            >
              {notice || (dirty ? "Bạn có thay đổi chưa lưu." : "Mọi thay đổi đã được lưu.")}
            </p>
            <Button onClick={save} disabled={saving || !dirty}>
              {saving ? (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Save className="h-4 w-4" aria-hidden />
              )}
              Lưu thay đổi
            </Button>
          </div>
        </section>

        <aside className="min-w-0 rounded-2xl border border-border bg-surface p-3">
          <div className="flex items-center justify-between gap-2 px-1 pb-3">
            <div>
              <h2 className="text-sm font-semibold">Xem trước website</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {previewDevice === "desktop" ? "Máy tính" : "Điện thoại · 390px"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPreviewRevision((revision) => revision + 1)}
              aria-label="Tải lại bản xem trước"
              className="rounded-md p-2 text-muted-foreground hover:bg-accent"
            >
              <RefreshCw className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <div className="overflow-auto rounded-xl border border-border bg-muted p-2">
            <div
              className="mx-auto overflow-hidden rounded-lg bg-white shadow-sm transition-[width] duration-200"
              style={{
                width: previewDevice === "phone" ? "390px" : "100%",
                maxWidth: "100%",
              }}
            >
              <iframe
                key={previewRevision}
                title="Bản xem trước website"
                src={previewSrc}
                className="block h-[640px] w-full border-0"
              />
            </div>
          </div>
        </aside>
      </div>

      <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Khách đặt lịch từ website</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Những yêu cầu gần đây được gửi qua biểu mẫu công khai.
            </p>
          </div>
          <p className="text-xs text-muted-foreground">
            {leads.length} yêu cầu gần đây
          </p>
        </div>
        {leads.length ? (
          <div className="mt-4 divide-y divide-border">
            {leads.map((lead) => (
              <article
                key={lead.id}
                className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{lead.name}</p>
                  <a
                    href={`tel:${lead.phone}`}
                    className="mt-0.5 text-xs text-primary hover:underline"
                  >
                    {lead.phone}
                  </a>
                  {lead.message ? (
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                      {lead.message}
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {lead.serviceName ? <span>{lead.serviceName}</span> : null}
                  {lead.preferredDate ? (
                    <span>{lead.preferredDate}</span>
                  ) : null}
                  <time dateTime={lead.createdAt.toISOString()}>
                    {lead.createdAt.toLocaleDateString("vi-VN")}
                  </time>
                  <span className="rounded-full bg-amber-100 px-2 py-1 text-amber-800">
                    {lead.status === "new" ? "Mới" : lead.status}
                  </span>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="mt-4 rounded-xl bg-surface-muted px-4 py-6 text-center text-sm text-muted-foreground">
            Chưa có khách đặt lịch từ website.
          </p>
        )}
      </section>
    </div>
  );
}
