import Image from "next/image";
import type { CSSProperties } from "react";
import { WebsiteContactCta } from "@/components/website/website-contact-cta";
import { WebsiteLeadForm } from "@/components/website/website-lead-form";
import type { WebsitePublicData } from "@/lib/services/website-service";
import type { SectionKey, WebsiteConfig } from "@/lib/website/config";
import { websiteFontFamily, websiteFontVariables } from "@/lib/website/fonts";
import { getWebsiteStyle } from "@/lib/website/styles";
import { normalizeVietnamesePhone } from "@/lib/utils/phone";


function safeHttpUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

function safeImageUrl(value: string): string | null {
  if (value.startsWith("/api/files/") || value.startsWith("/uploads/")) {
    return value;
  }
  return safeHttpUrl(value);
}

function contactUrl(value: string): string | null {
  const external = safeHttpUrl(value);
  if (external) return external;
  const phone = normalizeVietnamesePhone(value);
  return phone ? `https://zalo.me/${phone}` : null;
}

function displayDate(value: string): string {
  const date = new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  }).format(date);
}

function WebsiteImage({
  src,
  alt,
  className = "",
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes="(max-width: 640px) 100vw, 50vw"
      unoptimized
      className={className}
    />
  );
}

function SectionHeading({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mx-auto mb-8 max-w-2xl text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--website-accent)]">
        {eyebrow}
      </p>
      <h2 className="mt-3 text-3xl font-semibold leading-tight text-stone-900 sm:text-4xl">
        {title}
      </h2>
      {subtitle ? (
        <p className="mt-3 text-sm leading-7 text-stone-600 sm:text-base">
          {subtitle}
        </p>
      ) : null}
    </div>
  );
}

function websiteContent(
  key: SectionKey,
  config: WebsiteConfig,
  data: WebsitePublicData,
) {
  const style = getWebsiteStyle(config.theme.styleId);
  switch (key) {
    case "hero": {
      const cover = safeImageUrl(config.hero.coverImageUrl);
      const fallbackImage = (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `radial-gradient(circle at 72% 28%, ${style.palette.accent}88, transparent 30%), linear-gradient(135deg, ${style.palette.surface}, ${style.palette.bg})`,
          }}
        />
      );
      const image = (
        <div className="relative min-h-[340px] overflow-hidden bg-[var(--website-surface)]">
          {cover ? (
            <WebsiteImage
              src={cover}
              alt={`Ảnh bìa ${config.general.studioName}`}
              className="object-cover"
            />
          ) : (
            fallbackImage
          )}
        </div>
      );
      const copy = (alignment = "text-left", light = false) => (
        <div className={`${alignment} ${light ? "text-white" : "text-[var(--website-fg)]"}`}>
          <p className="text-xs font-medium uppercase tracking-[0.25em] opacity-75">
            {config.general.city || "Studio ảnh"}
          </p>
          <h1 className="mt-5 max-w-3xl text-4xl font-semibold leading-tight sm:text-6xl">
            {config.hero.title || config.general.studioName}
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-8 opacity-80 sm:text-lg">
            {config.hero.subtitle || config.general.slogan}
          </p>
          <a
            href="#dat-lich"
            className="mt-8 inline-flex h-12 items-center rounded-full bg-[var(--website-accent)] px-6 text-sm font-semibold text-white shadow-lg transition hover:opacity-90"
          >
            Đặt lịch tư vấn
          </a>
        </div>
      );

      if (style.heroLayout === "split") {
        return (
          <section id="hero" className="grid min-h-[620px] md:grid-cols-2">
            {image}
            <div className="flex items-center px-6 py-16 sm:px-12">
              {copy()}
            </div>
          </section>
        );
      }
      if (style.heroLayout === "exhibition") {
        return (
          <section id="hero" className="px-4 pb-10 pt-24 sm:px-10">
            <div className="relative mx-auto min-h-[580px] max-w-6xl overflow-hidden border-[10px] border-[var(--website-surface)] sm:min-h-[680px]">
              {image}
              <div className="absolute inset-0 flex items-end bg-gradient-to-t from-black/70 to-transparent p-6 sm:p-12">
                {copy("text-left", true)}
              </div>
            </div>
          </section>
        );
      }
      if (style.heroLayout === "magazine") {
        return (
          <section id="hero" className="grid min-h-[620px] gap-8 px-5 pb-12 pt-28 lg:grid-cols-[0.8fr_1.2fr] lg:items-center lg:px-12">
            <div className="max-w-xl">{copy()}</div>
            <div className="grid min-h-[440px] grid-cols-2 gap-3">
              {image}
              <div
                className="relative min-h-[340px] overflow-hidden"
                style={{
                  backgroundImage: `linear-gradient(145deg, ${style.palette.accent}80, transparent), linear-gradient(35deg, ${style.palette.bg}, ${style.palette.surface})`,
                }}
              />
            </div>
          </section>
        );
      }
      if (style.heroLayout === "sidebar") {
        return (
          <section id="hero" className="grid min-h-[660px] md:grid-cols-[210px_1fr]">
            <aside className="flex flex-col justify-between bg-[var(--website-surface)] px-6 py-10">
              <span className="text-sm font-semibold">{config.general.studioName}</span>
              <nav className="flex flex-row gap-4 text-xs md:flex-col">
                <a href="#bo-suu-tap">Bộ sưu tập</a>
                <a href="#bang-gia">Dịch vụ</a>
                <a href="#dat-lich">Đặt lịch</a>
              </nav>
              <span className="text-xs text-[var(--website-muted)]">{config.general.city || "Việt Nam"}</span>
            </aside>
            <div className="relative flex min-h-[580px] items-end overflow-hidden p-6 sm:p-12">
              {image}
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
              <div className="relative z-10">{copy("text-left", true)}</div>
            </div>
          </section>
        );
      }
      const centered = style.heroLayout === "centered";
      return (
        <section
          id="hero"
          className={`relative isolate flex min-h-[620px] items-center overflow-hidden px-5 pb-16 pt-32 sm:min-h-[700px] sm:pb-24 ${
            centered ? "justify-center text-center" : "items-end"
          }`}
          style={{
            backgroundImage: cover
              ? `linear-gradient(90deg, rgb(18 16 15 / 76%), rgb(18 16 15 / 20%)), url("${cover.replaceAll('"', "%22")}")`
              : `radial-gradient(circle at 75% 25%, ${style.palette.accent}66, transparent 32%), linear-gradient(135deg, ${style.palette.surface}, ${style.palette.bg})`,
            backgroundPosition: "center",
            backgroundSize: "cover",
          }}
        >
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/50 to-transparent" />
          <div className={`mx-auto w-full max-w-6xl ${centered ? "flex justify-center" : ""}`}>
            {copy(centered ? "text-center" : "text-left", Boolean(cover))}
          </div>
        </section>
      );
    }
    case "highlights":
      return (
        <section id="anh-noi-bat" className="bg-white px-5 py-16 sm:py-24">
          <div className="mx-auto max-w-6xl">
            <SectionHeading
              eyebrow="Khoảnh khắc"
              title="Những khung hình được yêu mến"
              subtitle="Một vài câu chuyện gần đây được studio lưu giữ bằng hình ảnh."
            />
            {data.photos.length ? (
              <div className="columns-2 gap-3 space-y-3 sm:columns-3 sm:gap-5 sm:space-y-5">
                {data.photos.slice(0, 12).map((photo, index) => (
                  <figure
                    key={photo.id}
                    className={`relative isolate mb-3 break-inside-avoid overflow-hidden rounded-2xl bg-stone-100 sm:mb-5 ${
                      index % 4 === 0 ? "aspect-[4/5]" : "aspect-[4/3]"
                    }`}
                  >
                    <WebsiteImage
                      src={photo.imageUrl}
                      alt={photo.filename || "Ảnh từ album nổi bật"}
                      className="object-cover transition duration-500 hover:scale-105"
                    />
                  </figure>
                ))}
              </div>
            ) : (
              <p className="rounded-2xl bg-stone-50 px-5 py-8 text-center text-sm text-stone-500">
                Bộ sưu tập hình ảnh sẽ sớm được cập nhật.
              </p>
            )}
          </div>
        </section>
      );
    case "albums":
      return (
        <section id="bo-suu-tap" className="bg-[#f8f6f2] px-5 py-16 sm:py-24">
          <div className="mx-auto max-w-6xl">
            <SectionHeading
              eyebrow="Bộ sưu tập"
              title="Một vài câu chuyện của chúng tôi"
            />
            {data.albums.length ? (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {data.albums.map((album) => (
                  <article
                    key={album.id}
                    className="overflow-hidden rounded-2xl bg-white shadow-sm"
                  >
                    <div className="relative aspect-[4/3] bg-stone-200">
                      {album.coverUrl ? (
                        <WebsiteImage
                          src={album.coverUrl}
                          alt={`Ảnh bìa ${album.title}`}
                          className="object-cover"
                        />
                      ) : (
                        <div
                          className="absolute inset-0"
                          style={{
                            backgroundImage: `linear-gradient(145deg, ${style.palette.accent}88, transparent), linear-gradient(35deg, ${style.palette.bg}, ${style.palette.surface})`,
                          }}
                        />
                      )}
                    </div>
                    <h3 className="px-5 py-4 text-lg font-semibold text-stone-900">
                      {album.title}
                    </h3>
                  </article>
                ))}
              </div>
            ) : (
              <p className="rounded-2xl bg-white px-5 py-8 text-center text-sm text-stone-500">
                Bộ sưu tập hình ảnh sẽ sớm được cập nhật.
              </p>
            )}
          </div>
        </section>
      );
    case "videos":
      return (
        <section id="video" className="bg-white px-5 py-16 sm:py-24">
          <div className="mx-auto max-w-6xl">
            <SectionHeading
              eyebrow="Thước phim"
              title="Những khoảnh khắc chuyển động"
            />
            {config.videos.items.length ? (
              <div
                className={`grid gap-5 ${
                  config.videos.layout === "single"
                    ? "mx-auto max-w-4xl grid-cols-1"
                    : "md:grid-cols-2"
                }`}
              >
                {config.videos.items.map((video, index) => (
                  <article
                    key={`${video.url}-${index}`}
                    className="overflow-hidden rounded-2xl bg-stone-950"
                  >
                    <div className="aspect-video">
                      <iframe
                        src={video.url}
                        title={video.title || `Video của studio ${index + 1}`}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        referrerPolicy="strict-origin-when-cross-origin"
                        allowFullScreen
                        className="h-full w-full"
                      />
                    </div>
                    {video.title ? (
                      <h3 className="px-4 py-3 text-sm font-medium text-white">
                        {video.title}
                      </h3>
                    ) : null}
                  </article>
                ))}
              </div>
            ) : (
              <p className="text-center text-sm text-stone-500">
                Thước phim của studio sẽ sớm được cập nhật.
              </p>
            )}
          </div>
        </section>
      );
    case "pricing": {
      const packages = config.pricing.packages;
      return (
        <section id="bang-gia" className="bg-[var(--website-bg)] px-5 py-16 sm:py-24">
          <div className="mx-auto max-w-6xl">
            <SectionHeading
              eyebrow="Dịch vụ"
              title="Chọn gói chụp phù hợp"
              subtitle="Liên hệ với studio để được tư vấn chi tiết theo nhu cầu của bạn."
            />
            {data.services.length || packages.length ? (
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {packages.map((item, index) => (
                  <article
                    key={`package-${item.name}-${index}`}
                    className="flex flex-col rounded-2xl border border-stone-200 bg-[var(--website-surface)] p-6"
                  >
                    <h3 className="text-xl font-semibold">{item.name}</h3>
                    <p className="mt-3 text-2xl font-semibold text-[var(--website-accent)]">
                      {item.price.toLocaleString("vi-VN")}đ
                    </p>
                    <p className="mt-3 text-sm leading-7 text-[var(--website-muted)]">
                      {item.description}
                    </p>
                    <ul className="mt-4 flex-1 space-y-2 text-sm">
                      {item.features.map((feature, featureIndex) => (
                        <li key={`${index}-${featureIndex}`}>✓ {feature}</li>
                      ))}
                    </ul>
                    <a
                      href="#dat-lich"
                      className="mt-6 text-sm font-semibold text-[var(--website-accent)] hover:underline"
                    >
                      Tư vấn gói này
                    </a>
                  </article>
                ))}
                {data.services.map((service) => (
                  <article
                    key={service.id}
                    className="flex flex-col rounded-2xl border border-stone-200 bg-[var(--website-surface)] p-6"
                  >
                    <h3 className="text-xl font-semibold">{service.name}</h3>
                    <p className="mt-3 text-2xl font-semibold text-[var(--website-accent)]">
                      {service.price.toLocaleString("vi-VN")}đ
                    </p>
                    <p className="mt-1 text-xs text-stone-500">
                      Thời lượng {service.durationMinutes} phút
                    </p>
                    {service.description ? (
                      <p className="mt-4 flex-1 text-sm leading-7 text-[var(--website-muted)]">
                        {service.description}
                      </p>
                    ) : null}
                    <a
                      href="#dat-lich"
                      className="mt-6 text-sm font-semibold text-[var(--website-accent)] hover:underline"
                    >
                      Tư vấn gói này
                    </a>
                  </article>
                ))}
              </div>
            ) : (
              <p className="text-center text-sm text-stone-500">
                Vui lòng liên hệ studio để được tư vấn dịch vụ.
              </p>
            )}
          </div>
        </section>
      );
    }
    case "availability":
      return (
        <section id="lich-nhan-chup" className="bg-white px-5 py-16 sm:py-24">
          <div className="mx-auto max-w-6xl">
            <SectionHeading
              eyebrow="Lịch nhận chụp"
              title="Chọn ngày bạn muốn giữ lịch"
              subtitle="Lịch được cập nhật theo tình trạng nhận chụp của studio."
            />
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-10">
              {data.availability.map((day) => (
                <div
                  key={day.date}
                  className="rounded-xl border border-stone-200 px-2 py-3 text-center"
                >
                  <p className="text-xs text-stone-500">
                    {displayDate(day.date)}
                  </p>
                  <p
                    className={`mt-2 text-xs font-semibold ${
                      day.busy
                        ? "text-stone-400"
                        : "text-[var(--website-accent)]"
                    }`}
                  >
                    {day.busy ? "Đã kín" : "Còn lịch"}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      );
    case "reviews":
      return (
        <section id="danh-gia" className="bg-[#f8f6f2] px-5 py-16 sm:py-24">
          <div className="mx-auto max-w-6xl">
            <SectionHeading
              eyebrow="Lời yêu thương"
              title="Khách hàng nói gì về studio"
            />
            {config.reviews.items.length ? (
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {config.reviews.items.map((review, index) => (
                  <figure
                    key={`${review.name}-${index}`}
                    className="rounded-2xl bg-white p-6 shadow-sm"
                  >
                    <p
                      aria-label={`${review.rating} trên 5 sao`}
                      className="tracking-[0.2em] text-[var(--website-accent)]"
                    >
                      {"★".repeat(review.rating)}
                    </p>
                    <blockquote className="mt-4 text-sm leading-7 text-stone-700">
                      “{review.content}”
                    </blockquote>
                    <figcaption className="mt-5 text-sm font-semibold text-stone-900">
                      {review.name}
                    </figcaption>
                  </figure>
                ))}
              </div>
            ) : (
              <p className="text-center text-sm text-stone-500">
                Đánh giá của khách hàng sẽ sớm được cập nhật.
              </p>
            )}
          </div>
        </section>
      );
    case "about":
      return (
        <section id="gioi-thieu" className="bg-white px-5 py-16 sm:py-24">
          <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[1.2fr_0.8fr]">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--website-accent)]">
                Về chúng tôi
              </p>
              <h2 className="mt-3 text-3xl font-semibold leading-tight text-stone-900 sm:text-4xl">
                {config.general.studioName}
              </h2>
              {config.about.content ? (
                <p className="mt-5 whitespace-pre-line text-sm leading-8 text-stone-600 sm:text-base">
                  {config.about.content}
                </p>
              ) : null}
            </div>
            <div className="rounded-2xl bg-[#f8f6f2] p-6 sm:p-8">
              <h3 className="text-xl font-semibold text-stone-900">
                Liên hệ studio
              </h3>
              <div className="mt-5 space-y-4 text-sm text-stone-700">
                {config.contact.address ? (
                  <p>{config.contact.address}</p>
                ) : null}
                {config.contact.phone ? (
                  <p>
                    Điện thoại:{" "}
                    {normalizeVietnamesePhone(config.contact.phone) ? (
                      <a
                        className="font-semibold text-[var(--website-accent)] hover:underline"
                        href={`tel:${normalizeVietnamesePhone(config.contact.phone)}`}
                      >
                        {config.contact.phone}
                      </a>
                    ) : (
                      config.contact.phone
                    )}
                  </p>
                ) : null}
                {contactUrl(config.contact.zalo) ? (
                  <p>
                    <a
                      className="font-semibold text-[var(--website-accent)] hover:underline"
                      href={contactUrl(config.contact.zalo) ?? undefined}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Nhắn Zalo
                    </a>
                  </p>
                ) : null}
                {safeHttpUrl(config.contact.facebook) ? (
                  <p>
                    <a
                      className="font-semibold text-[var(--website-accent)] hover:underline"
                      href={safeHttpUrl(config.contact.facebook) ?? undefined}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Trang Facebook
                    </a>
                  </p>
                ) : null}
                {safeHttpUrl(config.contact.mapUrl) ? (
                  <p>
                    <a
                      className="font-semibold text-[var(--website-accent)] hover:underline"
                      href={safeHttpUrl(config.contact.mapUrl) ?? undefined}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Xem bản đồ
                    </a>
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </section>
      );
    case "faq":
      return (
        <section id="cau-hoi" className="bg-[#f8f6f2] px-5 py-16 sm:py-24">
          <div className="mx-auto max-w-3xl">
            <SectionHeading
              eyebrow="Giải đáp"
              title="Câu hỏi thường gặp"
            />
            {config.faq.items.length ? (
              <div className="space-y-3">
                {config.faq.items.map((item, index) => (
                  <details
                    key={`${item.question}-${index}`}
                    className="group rounded-xl border border-stone-200 bg-white p-5"
                  >
                    <summary className="cursor-pointer list-none font-semibold text-stone-900 marker:hidden">
                      {item.question}
                    </summary>
                    <p className="mt-3 text-sm leading-7 text-stone-600">
                      {item.answer}
                    </p>
                  </details>
                ))}
              </div>
            ) : (
              <p className="text-center text-sm text-stone-500">
                Hãy liên hệ để studio giải đáp câu hỏi của bạn.
              </p>
            )}
          </div>
        </section>
      );
  }
}

export function WebsiteRenderer({
  config,
  data,
  slug,
  studioName,
  demo = false,
}: {
  config: WebsiteConfig;
  data: WebsitePublicData;
  slug: string;
  studioName: string;
  demo?: boolean;
}) {
  const style = getWebsiteStyle(config.theme.styleId);
  const hasHeroCover = Boolean(safeImageUrl(config.hero.coverImageUrl));
  const phone = normalizeVietnamesePhone(config.contact.phone);
  const zalo = contactUrl(config.contact.zalo);
  const contactPhone = phone ? `tel:${phone}` : null;
  const accentStyle = {
    "--website-bg": style.palette.bg,
    "--website-surface": style.palette.surface,
    "--website-fg": style.palette.fg,
    "--website-muted": style.palette.muted,
    "--website-accent": config.theme.accentOverride ?? style.palette.accent,
    "--website-font-heading": websiteFontFamily(style.fontPair.heading),
    "--website-font-body": websiteFontFamily(style.fontPair.body),
  } as CSSProperties;

  return (
    <div
      className={`${websiteFontVariables} website-public min-h-screen bg-[var(--website-bg)] text-[var(--website-fg)]`}
      style={accentStyle}
    >
      <style>{`.website-public{font-family:var(--website-font-body)}.website-public h1,.website-public h2,.website-public h3{font-family:var(--website-font-heading)}.website-public section:not(#hero):not(#dat-lich){background-color:var(--website-bg)!important;color:var(--website-fg)}.website-public article{background-color:var(--website-surface)!important;color:var(--website-fg)}.website-public .text-stone-900{color:var(--website-fg)!important}.website-public .text-stone-500,.website-public .text-stone-600,.website-public .text-stone-700{color:var(--website-muted)!important}.website-public .bg-white,.website-public .bg-stone-50{background-color:var(--website-surface)!important}.website-public input,.website-public select,.website-public textarea{background-color:var(--website-surface);color:var(--website-fg);border-color:var(--website-muted)}.website-public input::placeholder,.website-public textarea::placeholder{color:var(--website-muted)}`}</style>
      {config.general.announcement.enabled && config.general.announcement.text ? (
        <div className="bg-[var(--website-accent)] px-4 py-2 text-center text-xs font-medium text-white sm:text-sm">
          {config.general.announcement.text}
        </div>
      ) : null}
      <header className="absolute left-0 right-0 top-0 z-20">
        <div
          className={`mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 ${
            hasHeroCover || style.mode === "dark"
              ? "text-white"
              : "text-[var(--website-fg)]"
          }`}
        >
          <a href="#hero" className="truncate text-base font-semibold sm:text-lg">
            {config.general.studioName || studioName}
          </a>
          <nav className="hidden items-center gap-5 text-xs font-medium text-white/90 md:flex">
            <a href="#bo-suu-tap" className="hover:text-white">Bộ sưu tập</a>
            <a href="#bang-gia" className="hover:text-white">Dịch vụ</a>
            <a href="#gioi-thieu" className="hover:text-white">Giới thiệu</a>
          </nav>
          <a
            href="#dat-lich"
            className="shrink-0 rounded-full bg-white px-4 py-2 text-xs font-semibold text-stone-900"
          >
            Đặt lịch
          </a>
        </div>
      </header>
      <main>
        {config.sections
          .filter((section) => section.visible)
          .map((section) => (
            <div key={section.key}>
              {websiteContent(section.key, config, data)}
            </div>
          ))}
        <section id="dat-lich" className="bg-stone-950 px-5 py-16 text-white sm:py-24">
          <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-white/60">
                Bắt đầu câu chuyện
              </p>
              <h2 className="mt-3 text-3xl font-semibold sm:text-4xl">
                Cùng studio lên lịch cho buổi chụp của bạn
              </h2>
              <p className="mt-4 text-sm leading-7 text-white/65">
                Gửi thông tin mong muốn, studio sẽ liên hệ để tư vấn lịch chụp phù hợp.
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--website-surface)] p-5 text-[var(--website-fg)] sm:p-8">
              {demo ? (
                <p className="rounded-xl border border-stone-300 p-4 text-sm text-stone-600">
                  Đây là bản xem thử chỉ đọc. Hãy chọn “Dùng mẫu này” trong Website Studio để áp dụng.
                </p>
              ) : (
                <WebsiteLeadForm slug={slug} services={data.services} />
              )}
            </div>
          </div>
        </section>
      </main>
      <footer className="bg-stone-950 px-5 pb-8 text-center text-xs text-white/55">
        {config.general.studioName || studioName} · {config.general.city || "Việt Nam"}
      </footer>
      {!demo && config.general.floatingContact ? (
        <WebsiteContactCta
          slug={slug}
          phoneHref={contactPhone}
          zaloHref={zalo}
        />
      ) : null}
    </div>
  );
}
