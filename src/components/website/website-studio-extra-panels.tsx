"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  WEBSITE_ACCENT_SWATCHES,
  describeWebsiteVoucher,
  type WebsiteConfig,
  type WebsitePanelKey,
} from "@/lib/website/config";

type Update = (updater: (current: WebsiteConfig) => WebsiteConfig) => void;
type PanelProps = { config: WebsiteConfig; update: Update };

const PANEL_TIPS: Record<WebsitePanelKey, { title: string; body: string }> = {
  template: {
    title: "Chọn nhanh một mẫu theo đúng nghề của bạn",
    body: "Bấm “Dùng mẫu này” để điền sẵn giao diện, bố cục, bảng giá và câu hỏi thường gặp. Sau đó chỉ cần sửa tên, số điện thoại rồi bấm Lưu thay đổi.",
  },
  layout: {
    title: "Sắp xếp thứ tự các khối trên trang",
    body: "Dùng mũi tên để đổi vị trí, biểu tượng con mắt để ẩn hoặc hiện, và thêm tối đa 4 khối tùy chỉnh.",
  },
  general: {
    title: "Tên studio và thông báo đầu trang",
    body: "Tên studio, khẩu hiệu và thành phố hiện ở đầu trang và trong kết quả tìm kiếm.",
  },
  theme: {
    title: "Đổi màu sắc, nền Sáng/Tối và kiểu menu",
    body: "Bấm thử từng phong cách trong 40 mẫu, khung xem trước bên phải đổi ngay sau khi lưu.",
  },
  hero: {
    title: "Ấn tượng đầu tiên của khách",
    body: "Tiêu đề ngắn và một ảnh bìa đẹp nhất giúp khách ở lại trang lâu hơn.",
  },
  about: {
    title: "Kể câu chuyện của studio",
    body: "Vài dòng về phong cách chụp và kinh nghiệm giúp khách tin tưởng hơn.",
  },
  albums: {
    title: "Chọn những bộ ảnh đẹp nhất để khoe lên website",
    body: "Chỉ album được chọn mới hiện công khai. Album không chọn vẫn giữ riêng tư.",
  },
  videos: {
    title: "Nhúng phim highlight, hậu trường",
    body: "Bấm “Thêm video” rồi dán đường link YouTube hoặc Vimeo.",
  },
  pricing: {
    title: "Niêm yết bảng giá và tạo mã giảm giá",
    body: "Thêm các gói chụp để khách tham khảo, kéo xuống dưới để tạo mã giảm giá (% hoặc VNĐ) dùng trong form đặt lịch.",
  },
  schedule: {
    title: "Đánh dấu những ngày studio đã kín lịch",
    body: "Bấm vào ngày trên lịch để báo Đã kín lịch, khách xem web sẽ chủ động chọn ngày khác.",
  },
  contact: {
    title: "Điền SĐT, Zalo, mạng xã hội và chi nhánh",
    body: "Link Zalo dạng https://zalo.me/0909... để nút nhắn tin hoạt động; thêm địa chỉ chi nhánh kèm liên kết bản đồ.",
  },
  faq: {
    title: "Trả lời trước các câu khách hay hỏi",
    body: "Giá, đặt cọc, thời gian trả ảnh là những câu nên có.",
  },
  reviews: {
    title: "Đánh giá thật của khách cũ",
    body: "Vài nhận xét kèm số sao giúp khách mới yên tâm đặt lịch.",
  },
  blog: {
    title: "Viết bài chia sẻ kinh nghiệm",
    body: "Bài tư vấn địa điểm chụp, trang phục giúp website có thêm nội dung cho Google. Bài thiếu tiêu đề hoặc nội dung được giữ làm nháp.",
  },
  seo: {
    title: "Tiêu đề và mô tả trên Google",
    body: "Viết ngắn gọn, có tên studio, dịch vụ chính và thành phố.",
  },
  brand: {
    title: "Logo thương hiệu và tên miền riêng",
    body: "Dán đường dẫn ảnh logo PNG nền trong suốt. Nhập tên miền riêng để lưu lại yêu cầu gắn tên miền.",
  },
};

export function PanelTip({ panel }: { panel: WebsitePanelKey }) {
  const tip = PANEL_TIPS[panel];
  return (
    <div className="mb-4 rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs leading-relaxed">
      <p className="font-semibold text-primary">{tip.title}</p>
      <p className="mt-1 text-muted-foreground">{tip.body}</p>
    </div>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{label}</legend>
      <div
        className="grid gap-2"
        style={{
          gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
        }}
      >
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
            className={`rounded-lg border px-3 py-2 text-sm font-medium ${
              value === option.value
                ? "border-primary bg-primary/10 text-primary"
                : "border-border text-foreground hover:bg-accent/60"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function ThemeOptions({ config, update }: PanelProps) {
  const setTheme = (patch: Partial<WebsiteConfig["theme"]>) =>
    update((current) => ({
      ...current,
      theme: { ...current.theme, ...patch },
    }));
  return (
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Màu nhấn</legend>
        <div className="flex flex-wrap gap-2">
          {WEBSITE_ACCENT_SWATCHES.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`Màu nhấn ${color}`}
              aria-pressed={config.theme.accentOverride === color}
              onClick={() => setTheme({ accentOverride: color })}
              className={`h-7 w-7 rounded-full border-2 ${
                config.theme.accentOverride === color
                  ? "border-foreground"
                  : "border-transparent"
              }`}
              style={{ backgroundColor: color }}
            />
          ))}
        </div>
      </fieldset>
      <Segmented
        label="Nền trang"
        value={config.theme.background}
        options={[
          { value: "auto", label: "Theo mẫu" },
          { value: "light", label: "Sáng" },
          { value: "dark", label: "Tối" },
        ]}
        onChange={(background) => setTheme({ background })}
      />
      <Segmented
        label="Bố cục Menu"
        value={config.theme.menuLayout}
        options={[
          { value: "auto", label: "Theo mẫu" },
          { value: "top", label: "Menu ngang" },
          { value: "side", label: "Menu dọc bên trái" },
        ]}
        onChange={(menuLayout) => setTheme({ menuLayout })}
      />
    </div>
  );
}

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

function dateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function SchedulePanel({ config, update }: PanelProps) {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const busy = new Set(config.schedule.busyDates);
  const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
  const offset = (new Date(cursor.year, cursor.month, 1).getDay() + 6) % 7;
  const move = (delta: number) =>
    setCursor((current) => {
      const next = new Date(current.year, current.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  const toggle = (key: string) =>
    update((current) => {
      const dates = new Set(current.schedule.busyDates);
      if (dates.has(key)) dates.delete(key);
      else dates.add(key);
      return {
        ...current,
        schedule: {
          ...current.schedule,
          busyDates: [...dates].sort().slice(0, 366),
        },
      };
    });

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Lịch nhận chụp</h2>
        <p className="text-sm text-muted-foreground">
          Đánh dấu những ngày đã kín lịch để khách chủ động chọn ngày khác.
        </p>
      </div>
      <label className="block space-y-1.5 text-sm font-medium">
        Tình trạng
        <select
          value={config.schedule.status}
          onChange={(event) =>
            update((current) => ({
              ...current,
              schedule: {
                ...current.schedule,
                status: event.target
                  .value as WebsiteConfig["schedule"]["status"],
              },
            }))
          }
          className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm font-normal"
        >
          <option value="open">Đang nhận chụp</option>
          <option value="limited">Sắp kín lịch</option>
          <option value="closed">Tạm ngưng nhận lịch</option>
        </select>
      </label>
      <div className="rounded-xl border border-border p-3">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm font-semibold">
            Tháng {cursor.month + 1} năm {cursor.year}
          </p>
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="sm"
              aria-label="Tháng trước"
              onClick={() => move(-1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              aria-label="Tháng sau"
              onClick={() => move(1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs">
          {WEEKDAYS.map((day) => (
            <span key={day} className="py-1 text-muted-foreground">
              {day}
            </span>
          ))}
          {Array.from({ length: offset }, (_, index) => (
            <span key={`blank-${index}`} />
          ))}
          {Array.from({ length: daysInMonth }, (_, index) => {
            const key = dateKey(cursor.year, cursor.month, index + 1);
            const isBusy = busy.has(key);
            return (
              <button
                key={key}
                type="button"
                aria-pressed={isBusy}
                aria-label={`${key}${isBusy ? " đã kín lịch" : " còn lịch"}`}
                onClick={() => toggle(key)}
                className={`rounded-md py-2 text-sm font-medium ${
                  isBusy
                    ? "bg-primary/15 text-primary line-through"
                    : "bg-background hover:bg-accent/60"
                }`}
              >
                {index + 1}
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Chạm vào ngày để đánh dấu bận (gạch ngang) hoặc rảnh. Đã đánh dấu{" "}
          {config.schedule.busyDates.length} ngày.
        </p>
      </div>
    </div>
  );
}

export function VoucherEditor({ config, update }: PanelProps) {
  const setVoucher = (
    index: number,
    patch: Partial<WebsiteConfig["vouchers"][number]>,
  ) =>
    update((current) => ({
      ...current,
      vouchers: current.vouchers.map((item, i) =>
        i === index ? { ...item, ...patch } : item,
      ),
    }));
  return (
    <div className="space-y-3 border-t border-border pt-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold">
            Mã giảm giá / Voucher khuyến mãi
          </h3>
          <p className="text-sm text-muted-foreground">
            Khách nhập mã trong form đặt lịch trên website.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={config.vouchers.length >= 20}
          onClick={() =>
            update((current) => {
              const used = new Set(current.vouchers.map((item) => item.code));
              let next = current.vouchers.length + 1;
              while (used.has(`MA${next}`)) next++;
              return {
                ...current,
                vouchers: [
                  ...current.vouchers,
                  {
                    code: `MA${next}`,
                    kind: "percent" as const,
                    value: 10,
                    note: "",
                    active: true,
                  },
                ],
              };
            })
          }
        >
          <Plus className="h-4 w-4" /> Tạo mã
        </Button>
      </div>
      {config.vouchers.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
          Chưa có mã giảm giá nào (VD: MUACUOI10 giảm 10% hoặc GIAM200K giảm
          200.000đ).
        </p>
      ) : (
        config.vouchers.map((voucher, index) => (
          <div
            key={index}
            className="space-y-2 rounded-xl border border-border p-3"
          >
            <div className="flex items-center gap-2">
              <Input
                aria-label={`Mã giảm giá ${index + 1}`}
                value={voucher.code}
                maxLength={24}
                onChange={(event) =>
                  setVoucher(index, {
                    code: event.target.value
                      .toUpperCase()
                      .replace(/[^A-Z0-9_-]/g, ""),
                  })
                }
              />
              <Button
                variant="outline"
                size="sm"
                aria-label={`Xóa mã ${voucher.code}`}
                onClick={() =>
                  update((current) => ({
                    ...current,
                    vouchers: current.vouchers.filter((_, i) => i !== index),
                  }))
                }
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label={`Loại giảm của mã ${voucher.code}`}
                value={voucher.kind}
                onChange={(event) =>
                  setVoucher(index, {
                    kind: event.target.value as "percent" | "amount",
                  })
                }
                className="h-10 rounded-lg border border-border bg-background px-3 text-sm"
              >
                <option value="percent">Giảm theo %</option>
                <option value="amount">Giảm theo VNĐ</option>
              </select>
              <Input
                type="number"
                min={1}
                aria-label={`Giá trị giảm của mã ${voucher.code}`}
                value={voucher.value}
                onChange={(event) =>
                  setVoucher(index, {
                    value: Math.max(
                      1,
                      Math.round(Number(event.target.value) || 1),
                    ),
                  })
                }
              />
            </div>
            <label className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{describeWebsiteVoucher(voucher)}</span>
              <span className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primary"
                  checked={voucher.active}
                  onChange={(event) =>
                    setVoucher(index, { active: event.target.checked })
                  }
                />
                Đang áp dụng
              </span>
            </label>
          </div>
        ))
      )}
    </div>
  );
}

const SOCIAL_FIELDS = [
  {
    key: "instagram",
    label: "Instagram",
    placeholder: "https://instagram.com/...",
  },
  { key: "tiktok", label: "TikTok", placeholder: "https://tiktok.com/@..." },
  { key: "youtube", label: "YouTube", placeholder: "https://youtube.com/@..." },
  { key: "messenger", label: "Messenger", placeholder: "https://m.me/..." },
] as const;

export function ContactExtras({ config, update }: PanelProps) {
  const setContact = (patch: Partial<WebsiteConfig["contact"]>) =>
    update((current) => ({
      ...current,
      contact: { ...current.contact, ...patch },
    }));
  const setBranch = (
    index: number,
    patch: Partial<WebsiteConfig["contact"]["branches"][number]>,
  ) =>
    setContact({
      branches: config.contact.branches.map((item, i) =>
        i === index ? { ...item, ...patch } : item,
      ),
    });
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        {SOCIAL_FIELDS.map((field) => (
          <label
            key={field.key}
            className="block space-y-1.5 text-sm font-medium"
          >
            {field.label}
            <Input
              value={config.contact[field.key]}
              placeholder={field.placeholder}
              maxLength={500}
              onChange={(event) =>
                setContact({ [field.key]: event.target.value })
              }
            />
          </label>
        ))}
      </div>
      <label className="block space-y-1.5 text-sm font-medium">
        Email liên hệ
        <Input
          type="email"
          value={config.contact.email}
          placeholder="booking@studio.vn"
          maxLength={200}
          onChange={(event) => setContact({ email: event.target.value })}
        />
      </label>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium">
            Chi nhánh &amp; Bản đồ ({config.contact.branches.length})
          </p>
          <Button
            variant="outline"
            size="sm"
            disabled={config.contact.branches.length >= 8}
            onClick={() =>
              setContact({
                branches: [
                  ...config.contact.branches,
                  { name: "", address: "", mapUrl: "" },
                ],
              })
            }
          >
            <Plus className="h-4 w-4" /> Thêm chi nhánh
          </Button>
        </div>
        {config.contact.branches.map((branch, index) => (
          <div
            key={index}
            className="space-y-2 rounded-xl border border-border p-3"
          >
            <div className="flex gap-2">
              <Input
                aria-label={`Tên chi nhánh ${index + 1}`}
                placeholder="Tên chi nhánh"
                value={branch.name}
                maxLength={120}
                onChange={(event) =>
                  setBranch(index, { name: event.target.value })
                }
              />
              <Button
                variant="outline"
                size="sm"
                aria-label={`Xóa chi nhánh ${index + 1}`}
                onClick={() =>
                  setContact({
                    branches: config.contact.branches.filter(
                      (_, i) => i !== index,
                    ),
                  })
                }
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
            <Input
              aria-label={`Địa chỉ chi nhánh ${index + 1}`}
              placeholder="Địa chỉ"
              value={branch.address}
              maxLength={300}
              onChange={(event) =>
                setBranch(index, { address: event.target.value })
              }
            />
            <Input
              aria-label={`Liên kết bản đồ chi nhánh ${index + 1}`}
              placeholder="Liên kết Google Maps"
              value={branch.mapUrl}
              maxLength={2000}
              onChange={(event) =>
                setBranch(index, { mapUrl: event.target.value })
              }
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export function BrandPanel({ config, update }: PanelProps) {
  const setGeneral = (patch: Partial<WebsiteConfig["general"]>) =>
    update((current) => ({
      ...current,
      general: { ...current.general, ...patch },
    }));
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Tên miền &amp; logo</h2>
        <p className="text-sm text-muted-foreground">
          Thay tên studio bằng logo và ghi lại tên miền riêng của studio.
        </p>
      </div>
      <div className="space-y-2 rounded-xl border border-border p-3">
        <p className="text-sm font-medium">Logo studio</p>
        <p className="text-xs text-muted-foreground">
          Ảnh PNG nền trong suốt là đẹp nhất. Chưa có thì website hiện tên
          studio bằng chữ.
        </p>
        <div className="flex items-center gap-3">
          <div className="flex h-14 w-20 items-center justify-center overflow-hidden rounded-lg border border-border bg-background">
            {config.general.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={config.general.logoUrl}
                alt="Logo studio"
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <span className="text-[10px] text-muted-foreground">Chưa có</span>
            )}
          </div>
          <Input
            aria-label="Đường dẫn ảnh logo"
            placeholder="https://.../logo.png"
            value={config.general.logoUrl}
            maxLength={2000}
            onChange={(event) => setGeneral({ logoUrl: event.target.value })}
          />
        </div>
      </div>
      <label className="block space-y-1.5 text-sm font-medium">
        Tên miền riêng
        <Input
          placeholder="anh.tenstudio.vn"
          value={config.general.customDomain}
          maxLength={253}
          onChange={(event) =>
            setGeneral({
              customDomain: event.target.value.trim().toLowerCase(),
            })
          }
        />
      </label>
      <p className="rounded-xl border border-dashed border-border p-3 text-xs leading-relaxed text-muted-foreground">
        Tên miền được lưu lại cùng cấu hình website. Việc trỏ tên miền về
        website cần quản trị StudioCore bật trên máy chủ, nên hiện tại website
        vẫn chạy ở địa chỉ mặc định phía trên.
      </p>
    </div>
  );
}
