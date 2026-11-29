import Image from "next/image";
import type { CSSProperties } from "react";
import { WebsiteContactCta } from "@/components/website/website-contact-cta";
import { WebsiteLeadForm } from "@/components/website/website-lead-form";
import { WebsitePackageInquiryLink } from "@/components/website/website-package-inquiry-link";
import type { WebsitePublicData } from "@/lib/services/website-service";
import {
  WEBSITE_SCHEDULE_STATUS_LABELS,
  describeWebsiteVoucher,
  isPublishableWebsitePost,
  websiteBackgroundPalette,
  websiteOnAccentColor,
  type WebsiteConfig,
} from "@/lib/website/config";
import { safeBlockHref, type PageBlock } from "@/lib/website/page-blocks";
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

function placeholderGradient(index: number): string {
  const x = 24 + ((index * 23) % 58);
  const y = 22 + ((index * 17) % 56);
  const angle = 125 + ((index * 29) % 110);
  return `radial-gradient(circle at ${x}% ${y}%, color-mix(in srgb, var(--website-accent) 36%, transparent), transparent 48%), linear-gradient(${angle}deg, var(--website-surface), var(--website-bg))`;
}

function hasContactDetails(contact: WebsiteConfig["contact"]): boolean {
  return Object.values(contact).some((value) =>
    typeof value === "string" ? value.trim().length > 0 : value.length > 0,
  );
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
      <h2
        className="mt-3 text-3xl font-semibold leading-tight text-[var(--website-fg)] sm:text-4xl"
        style={{ fontFamily: "var(--website-font-heading)" }}
      >
        {title}
      </h2>
      {subtitle ? (
        <p className="mt-3 text-sm leading-7 text-[var(--website-muted)] sm:text-base">
          {subtitle}
        </p>
      ) : null}
    </div>
  );
}

function websiteContent(
  block: PageBlock,
  config: WebsiteConfig,
  data: WebsitePublicData,
  preview: boolean,
  demo: boolean,
) {
  const style = getWebsiteStyle(config.theme.styleId);
  const showEmptyPlaceholder = preview || demo;
  switch (block.type) {
    case "hero": {
      const cover = safeImageUrl(config.hero.coverImageUrl);
      const fallbackImage = (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(circle at 72% 28%, color-mix(in srgb, var(--website-accent) 54%, transparent), transparent 30%), linear-gradient(135deg, var(--website-surface), var(--website-bg))",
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
        <div
          className={`${alignment} ${
            light
              ? "text-[var(--website-image-fg)]"
              : "text-[var(--website-fg)]"
          }`}
        >
          <p className="text-xs font-medium uppercase tracking-[0.25em] opacity-75">
            {config.general.city || "Studio ảnh"}
          </p>
          <h1
            className="mt-5 max-w-3xl text-4xl font-semibold leading-tight sm:text-6xl"
            style={{ fontFamily: "var(--website-font-heading)" }}
          >
            {config.hero.title || config.general.studioName}
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-8 opacity-80 sm:text-lg">
            {config.hero.subtitle || config.general.slogan}
          </p>
          <a
            href="#dat-lich"
            className={`mt-8 inline-flex h-12 items-center bg-[var(--website-accent)] px-6 text-sm font-semibold text-[var(--website-on-accent)] shadow-lg transition hover:opacity-90 ${style.buttonRadius}`}
          >
            Đặt lịch tư vấn
          </a>
        </div>
      );

      if (style.heroStyle === "split") {
        return (
          <section id="hero" className="grid min-h-[620px] md:grid-cols-2">
            {image}
            <div className="flex items-center px-6 py-16 sm:px-12">
              {copy()}
            </div>
          </section>
        );
      }
      if (style.heroStyle === "framed") {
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
      if (style.heroStyle === "magazine") {
        return (
          <section id="hero" className="grid min-h-[620px] gap-8 px-5 pb-12 pt-28 lg:grid-cols-[0.8fr_1.2fr] lg:items-center lg:px-12">
            <div className="max-w-xl">{copy()}</div>
            <div className="grid min-h-[440px] grid-cols-2 gap-3">
              {image}
              <div
                className="relative min-h-[340px] overflow-hidden"
                style={{
                  backgroundImage:
                    "linear-gradient(145deg, color-mix(in srgb, var(--website-accent) 50%, transparent), transparent), linear-gradient(35deg, var(--website-bg), var(--website-surface))",
                }}
              />
            </div>
          </section>
        );
      }
      if (style.heroStyle === "minimal") {
        return (
          <section id="hero" className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-20 sm:px-10">
            {copy()}
            {cover ? image : null}
          </section>
        );
      }
      const centered = style.heroStyle === "centered";
      return (
        <section
          id="hero"
          className={`relative isolate flex min-h-[620px] items-center overflow-hidden px-5 pb-16 pt-32 sm:min-h-[700px] sm:pb-24 ${
            centered ? "justify-center text-center" : "items-end"
          }`}
            style={{
            backgroundImage: cover
              ? `linear-gradient(90deg, rgb(18 16 15 / 76%), rgb(18 16 15 / 20%)), url("${cover.replaceAll('"', "%22")}")`
              : "radial-gradient(circle at 75% 25%, color-mix(in srgb, var(--website-accent) 40%, transparent), transparent 32%), linear-gradient(135deg, var(--website-surface), var(--website-bg))",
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
    case "featured": {
      const photos = data.photos.length
        ? data.photos.slice(0, 12)
        : demo
          ? Array.from({ length: 8 }, (_, index) => ({
              id: `demo-photo-${index}`,
              albumId: "",
              filename: `Ảnh minh họa ${index + 1}`,
              imageUrl: "",
            }))
          : [];
      return (
        <section id="anh-noi-bat" className="bg-[var(--website-bg)] px-5 py-16 sm:py-24">
          <div className="mx-auto max-w-6xl">
            <SectionHeading
              eyebrow="Khoảnh khắc"
              title="Những khung hình được yêu mến"
              subtitle="Một vài câu chuyện gần đây được studio lưu giữ bằng hình ảnh."
            />
            {photos.length ? (
              <div className="columns-2 gap-3 space-y-3 sm:columns-3 sm:gap-5 sm:space-y-5">
                {photos.map((photo, index) => (
                  <figure
                    key={photo.id}
                    className={`relative isolate mb-3 break-inside-avoid overflow-hidden bg-[var(--website-surface)] sm:mb-5 ${style.cardRadius} ${
                      index % 4 === 0 ? "aspect-[4/5]" : "aspect-[4/3]"
                    }`}
                  >
                    {photo.imageUrl ? (
                      <WebsiteImage
                        src={photo.imageUrl}
                        alt={photo.filename || "Ảnh từ album nổi bật"}
                        className="object-cover transition duration-500 hover:scale-105"
                      />
                    ) : (
                      <div
                        aria-label={photo.filename}
                        className="absolute inset-0"
                        role="img"
                        style={{ backgroundImage: placeholderGradient(index) }}
                      />
                    )}
                  </figure>
                ))}
              </div>
            ) : showEmptyPlaceholder ? (
              <p className="rounded-2xl border border-[var(--website-border)] bg-[var(--website-surface)] px-5 py-8 text-center text-sm text-[var(--website-muted)]">
                Bộ sưu tập hình ảnh sẽ sớm được cập nhật.
              </p>
            ) : null}
          </div>
        </section>
      );
    }
    case "portfolio": {
      const albums = data.albums.length
        ? data.albums
        : demo
          ? [
              { id: "demo-album-1", title: "Một ngày đáng nhớ", coverUrl: null },
              {
                id: "demo-album-2",
                title: "Câu chuyện của chúng tôi",
                coverUrl: null,
              },
              {
                id: "demo-album-3",
                title: "Khoảnh khắc thân thương",
                coverUrl: null,
              },
            ]
          : [];
      return (
        <section id="bo-suu-tap" className="bg-[var(--website-surface)] px-5 py-16 sm:py-24">
          <div className="mx-auto max-w-6xl">
            <SectionHeading
              eyebrow="Bộ sưu tập"
              title="Một vài câu chuyện của chúng tôi"
            />
            {albums.length ? (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {albums.map((album, index) => (
                  <article
                    key={album.id}
                    className={`overflow-hidden border border-[var(--website-border)] bg-[var(--website-bg)] shadow-sm ${style.cardRadius}`}
                  >
                    <div className="relative bg-[var(--website-surface)]" style={{ aspectRatio: style.albumAspect }}>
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
                            backgroundImage: placeholderGradient(index + 3),
                          }}
                        />
                      )}
                    </div>
                    <h3
                      className="px-5 py-4 text-lg font-semibold text-[var(--website-fg)]"
                      style={{ fontFamily: "var(--website-font-heading)" }}
                    >
                      {album.title}
                    </h3>
                  </article>
                ))}
              </div>
            ) : showEmptyPlaceholder ? (
              <p className="rounded-2xl border border-[var(--website-border)] bg-[var(--website-bg)] px-5 py-8 text-center text-sm text-[var(--website-muted)]">
                Bộ sưu tập hình ảnh sẽ sớm được cập nhật.
              </p>
            ) : null}
          </div>
        </section>
      );
    }
    case "videos":
      return (
        <section id="video" className="bg-[var(--website-bg)] px-5 py-16 sm:py-24">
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
                    className="overflow-hidden rounded-2xl bg-[var(--website-surface)]"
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
                      <h3
                        className="px-4 py-3 text-sm font-medium text-[var(--website-fg)]"
                        style={{ fontFamily: "var(--website-font-heading)" }}
                      >
                        {video.title}
                      </h3>
                    ) : null}
                  </article>
                ))}
              </div>
            ) : showEmptyPlaceholder ? (
              <p className="text-center text-sm text-[var(--website-muted)]">
                Thước phim của studio sẽ sớm được cập nhật.
              </p>
            ) : null}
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
                    className={`flex flex-col border border-[var(--website-border)] bg-[var(--website-surface)] p-6 ${style.cardRadius}`}
                  >
                    <h3
                      className="text-xl font-semibold"
                      style={{ fontFamily: "var(--website-font-heading)" }}
                    >
                      {item.name}
                    </h3>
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
                    <WebsitePackageInquiryLink
                      packageName={item.name}
                      className="mt-6 text-sm font-semibold text-[var(--website-accent)] hover:underline"
                    >
                      Tư vấn gói này
                    </WebsitePackageInquiryLink>
                  </article>
                ))}
                {data.services.map((service) => (
                  <article
                    key={service.id}
                    className={`flex flex-col border border-[var(--website-border)] bg-[var(--website-surface)] p-6 ${style.cardRadius}`}
                  >
                    <h3
                      className="text-xl font-semibold"
                      style={{ fontFamily: "var(--website-font-heading)" }}
                    >
                      {service.name}
                    </h3>
                    <p className="mt-3 text-2xl font-semibold text-[var(--website-accent)]">
                      {service.price.toLocaleString("vi-VN")}đ
                    </p>
                    <p className="mt-1 text-xs text-[var(--website-muted)]">
                      Thời lượng {service.durationMinutes} phút
                    </p>
                    {service.description ? (
                      <p className="mt-4 flex-1 text-sm leading-7 text-[var(--website-muted)]">
                        {service.description}
                      </p>
                    ) : null}
                    <WebsitePackageInquiryLink
                      serviceId={service.id}
                      className="mt-6 text-sm font-semibold text-[var(--website-accent)] hover:underline"
                    >
                      Tư vấn gói này
                    </WebsitePackageInquiryLink>
                  </article>
                ))}
              </div>
            ) : (
              <p className="text-center text-sm text-[var(--website-muted)]">
                Vui lòng liên hệ studio để được tư vấn dịch vụ.
              </p>
            )}
            {config.vouchers.some((voucher) => voucher.active) ? (
              <div className="mt-8 flex flex-wrap justify-center gap-2">
                {config.vouchers
                  .filter((voucher) => voucher.active)
                  .map((voucher) => (
                    <span
                      key={voucher.code}
                      className="rounded-full border border-dashed border-[var(--website-accent)] px-4 py-2 text-xs font-semibold text-[var(--website-accent)]"
                    >
                      {voucher.code} · {describeWebsiteVoucher(voucher)}
                    </span>
                  ))}
              </div>
            ) : null}
          </div>
        </section>
      );
    }
    case "schedule":
      return (
        <section id="lich-nhan-chup" className="bg-[var(--website-bg)] px-5 py-16 sm:py-24">
          <div className="mx-auto max-w-6xl">
            <SectionHeading
              eyebrow="Lịch nhận chụp"
              title="Chọn ngày bạn muốn giữ lịch"
              subtitle="Lịch được cập nhật theo tình trạng nhận chụp của studio."
            />
            <p className="mb-6 text-center">
              <span className="inline-flex rounded-full border border-[var(--website-border)] px-3 py-1 text-xs font-semibold text-[var(--website-accent)]">
                {WEBSITE_SCHEDULE_STATUS_LABELS[config.schedule.status]}
              </span>
            </p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-10">
              {data.availability.map((day) => (
                <div
                  key={day.date}
                  className="rounded-xl border border-[var(--website-border)] px-2 py-3 text-center"
                >
                  <p className="text-xs text-[var(--website-muted)]">
                    {displayDate(day.date)}
                  </p>
                  <p
                    className={`mt-2 text-xs font-semibold ${
                      day.busy
                        ? "text-[var(--website-muted)]"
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
    case "testimonials":
      return (
        <section id="danh-gia" className="bg-[var(--website-surface)] px-5 py-16 sm:py-24">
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
                    className={`border border-[var(--website-border)] bg-[var(--website-bg)] p-6 shadow-sm ${style.cardRadius}`}
                  >
                    <p
                      aria-label={`${review.rating} trên 5 sao`}
                      className="tracking-[0.2em] text-[var(--website-accent)]"
                    >
                      {"★".repeat(review.rating)}
                    </p>
                    <blockquote className="mt-4 text-sm leading-7 text-[var(--website-muted)]">
                      “{review.content}”
                    </blockquote>
                    <figcaption className="mt-5 text-sm font-semibold text-[var(--website-fg)]">
                      {review.name}
                    </figcaption>
                  </figure>
                ))}
              </div>
            ) : showEmptyPlaceholder ? (
              <p className="text-center text-sm text-[var(--website-muted)]">
                Đánh giá của khách hàng sẽ sớm được cập nhật.
              </p>
            ) : null}
          </div>
        </section>
      );
    case "blog": {
      const posts = config.blogPosts.filter(isPublishableWebsitePost);
      return (
        <section className="bg-[var(--website-surface)] px-5 py-16 sm:py-24" id="blog">
          <div className="mx-auto max-w-3xl">
            <SectionHeading eyebrow="Blog studio" title="Nhật ký & kinh nghiệm" />
            <div className="space-y-3">
              {posts.map((post) => (
                <details key={post.id} className={`border border-[var(--website-border)] bg-[var(--website-bg)] p-5 ${style.cardRadius}`}>
                  <summary className="cursor-pointer text-lg font-semibold">{post.title}</summary>
                  {post.category ? <p className="mt-2 text-sm text-[var(--website-muted)]">{post.category}</p> : null}
                  {post.excerpt ? <p className="mt-2 text-sm leading-7">{post.excerpt}</p> : null}
                  <p className="mt-4 whitespace-pre-wrap text-sm leading-7">{post.content}</p>
                </details>
              ))}
              {posts.length === 0 ? (
                <p className="text-center text-sm text-[var(--website-muted)]">Studio chưa đăng bài viết.</p>
              ) : null}
            </div>
          </div>
        </section>
      );
    }
    case "about":
      return (
        <section id="gioi-thieu" className="bg-[var(--website-bg)] px-5 py-16 sm:py-24">
          <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[1.2fr_0.8fr]">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--website-accent)]">
                Về chúng tôi
              </p>
              <h2
                className="mt-3 text-3xl font-semibold leading-tight text-[var(--website-fg)] sm:text-4xl"
                style={{ fontFamily: "var(--website-font-heading)" }}
              >
                {config.general.studioName}
              </h2>
              {config.about.content ? (
                <p className="mt-5 whitespace-pre-line text-sm leading-8 text-[var(--website-muted)] sm:text-base">
                  {config.about.content}
                </p>
              ) : null}
            </div>
            {hasContactDetails(config.contact) ? (
              <div className="rounded-2xl border border-[var(--website-border)] bg-[var(--website-surface)] p-6 sm:p-8">
                <h3
                  className="text-xl font-semibold text-[var(--website-fg)]"
                  style={{ fontFamily: "var(--website-font-heading)" }}
                >
                  Liên hệ studio
                </h3>
                <div className="mt-5 space-y-4 text-sm text-[var(--website-muted)]">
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
                  {config.contact.email ? (
                    <p>
                      <a
                        className="font-semibold text-[var(--website-accent)] hover:underline"
                        href={`mailto:${config.contact.email}`}
                      >
                        {config.contact.email}
                      </a>
                    </p>
                  ) : null}
                  <p className="flex flex-wrap gap-x-4 gap-y-1">
                    {(
                      [
                        ["Instagram", config.contact.instagram],
                        ["TikTok", config.contact.tiktok],
                        ["YouTube", config.contact.youtube],
                        ["Messenger", config.contact.messenger],
                      ] as const
                    ).map(([label, value]) =>
                      safeHttpUrl(value) ? (
                        <a
                          key={label}
                          className="font-semibold text-[var(--website-accent)] hover:underline"
                          href={safeHttpUrl(value) ?? undefined}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {label}
                        </a>
                      ) : null,
                    )}
                  </p>
                  {config.contact.branches
                    .filter((branch) => branch.name || branch.address || safeHttpUrl(branch.mapUrl))
                    .map((branch, index) => (
                      <p key={index}>
                        <span className="font-semibold text-[var(--website-fg)]">
                          {branch.name || `Chi nhánh ${index + 1}`}
                        </span>
                        {branch.address ? ` · ${branch.address}` : ""}
                        {safeHttpUrl(branch.mapUrl) ? (
                          <>
                            {" · "}
                            <a
                              className="text-[var(--website-accent)] hover:underline"
                              href={safeHttpUrl(branch.mapUrl) ?? undefined}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Bản đồ
                            </a>
                          </>
                        ) : null}
                      </p>
                    ))}
                </div>
              </div>
            ) : null}
          </div>
        </section>
      );
    case "faq":
      return (
        <section id="cau-hoi" className="bg-[var(--website-surface)] px-5 py-16 sm:py-24">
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
                    className="group rounded-xl border border-[var(--website-border)] bg-[var(--website-bg)] p-5"
                  >
                    <summary
                      className="cursor-pointer list-none font-semibold text-[var(--website-fg)] marker:hidden"
                      style={{ fontFamily: "var(--website-font-heading)" }}
                    >
                      {item.question}
                    </summary>
                    <p className="mt-3 text-sm leading-7 text-[var(--website-muted)]">
                      {item.answer}
                    </p>
                  </details>
                ))}
              </div>
            ) : showEmptyPlaceholder ? (
              <p className="text-center text-sm text-[var(--website-muted)]">
                Hãy liên hệ để studio giải đáp câu hỏi của bạn.
              </p>
            ) : null}
          </div>
        </section>
      );
    case "custom_stats":
    case "custom_steps":
    case "custom_cta":
    case "custom_text": {
      const { eyebrow, heading, body, buttonLabel, buttonHref, items = [] } = block.data ?? {};
      const isList = block.type === "custom_stats" || block.type === "custom_steps";
      const isCta = block.type === "custom_cta";
      const href = isCta && buttonHref ? safeBlockHref(buttonHref) : null;
      const entries = items.filter((item) => item.title || item.subtitle);
      if (!heading && !eyebrow && !(isList ? entries.length : body || (href && buttonLabel))) return null;
      return (
        <section id={`block-${block.id}`} className={`px-5 py-16 sm:py-24 ${isCta ? "bg-[var(--website-surface)]" : "bg-[var(--website-bg)]"}`}>
          <div className="mx-auto max-w-6xl">
            {heading || eyebrow ? <SectionHeading eyebrow={eyebrow ?? ""} title={heading ?? ""} /> : null}
            {isList ? (
              <div className={`grid gap-4 sm:grid-cols-2 ${block.type === "custom_stats" ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
                {entries.map((item, index) => (
                  <div key={index} className={`border border-[var(--website-border)] p-5 ${style.cardRadius}`}>
                    {block.type === "custom_steps" ? (
                      <p className="text-sm font-semibold text-[var(--website-accent)]">{String(index + 1).padStart(2, "0")}</p>
                    ) : null}
                    <p className="text-xl font-semibold" style={{ fontFamily: "var(--website-font-heading)" }}>{item.title}</p>
                    <p className="mt-2 text-sm text-[var(--website-muted)]">{item.subtitle}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mx-auto max-w-2xl text-center">
                {body ? <p className="whitespace-pre-wrap text-sm leading-7 text-[var(--website-muted)]">{body}</p> : null}
                {href && buttonLabel ? (
                  <a href={href} className={`mt-6 inline-flex bg-[var(--website-accent)] px-6 py-3 text-sm font-semibold hover:opacity-90 ${style.buttonRadius}`}>
                    {buttonLabel}
                  </a>
                ) : null}
              </div>
            )}
          </div>
        </section>
      );
    }
  }
}

export function WebsiteRenderer({
  config,
  data,
  slug,
  studioName,
  demo = false,
  preview = false,
}: {
  config: WebsiteConfig;
  data: WebsitePublicData;
  slug: string;
  studioName: string;
  demo?: boolean;
  preview?: boolean;
}) {
  const style = getWebsiteStyle(config.theme.styleId);
  const leftMenu =
    config.theme.menuLayout === "auto"
      ? style.defaultMenu === "left"
      : config.theme.menuLayout === "side";
  const palette = websiteBackgroundPalette(config.theme, style.palette, style.defaultMode);
  const logoUrl = safeImageUrl(config.general.logoUrl);
  const phone = normalizeVietnamesePhone(config.contact.phone);
  const zalo = contactUrl(config.contact.zalo);
  const contactPhone = phone ? `tel:${phone}` : null;
  const accentStyle = {
    "--website-bg": palette.bg,
    "--website-surface": palette.surface,
    "--website-fg": palette.fg,
    "--website-muted": palette.muted,
    "--website-border": `color-mix(in srgb, ${palette.muted} 30%, ${palette.bg})`,
    "--website-image-fg": "white",
    "--website-accent": config.theme.accentOverride ?? style.palette.accent,
    "--website-on-accent": websiteOnAccentColor(config.theme, style.palette),
    "--website-font-heading": websiteFontFamily(style.headingStyle === "editorial" ? style.fontPair.heading : "Be Vietnam Pro"),
    "--website-font-body": websiteFontFamily(style.fontPair.body),
  } as CSSProperties;
  const visibleBlocks = config.pageBlocks.filter((block) => {
    if (!block.enabled) return false;
    if (preview || demo) return true;
    switch (block.type) {
      case "featured":
        return data.photos.length > 0;
      case "portfolio":
        return data.albums.length > 0;
      case "videos":
        return config.videos.items.length > 0;
      case "testimonials":
        return config.reviews.items.length > 0;
      case "faq":
        return config.faq.items.length > 0;
      case "blog":
        return config.blogPosts.some(isPublishableWebsitePost);
      default:
        return true;
    }
  });
  const navLinks = [
    { type: "portfolio", id: "bo-suu-tap", text: "Bộ sưu tập" },
    { type: "pricing", id: "bang-gia", text: "Dịch vụ" },
    { type: "blog", id: "blog", text: "Blog" },
    { type: "about", id: "gioi-thieu", text: "Giới thiệu" },
  ].filter(({ type }) => visibleBlocks.some((block) => block.type === type));

  return (
    <div
      id="website-top"
      className={`${websiteFontVariables} website-public min-h-screen bg-[var(--website-bg)] text-[var(--website-fg)] ${style.headingStyle === "uppercase" ? "[&_h1]:uppercase [&_h2]:uppercase [&_h3]:uppercase" : ""}`}
      style={{ ...accentStyle, fontFamily: "var(--website-font-body)" }}
    >
      {config.general.announcement.enabled && config.general.announcement.text ? (
        <div className="bg-[var(--website-accent)] px-4 py-2 text-center text-xs font-medium text-[var(--website-on-accent)] sm:text-sm">
          {config.general.announcement.text}
        </div>
      ) : null}
      <div className={leftMenu ? "lg:grid lg:grid-cols-[13rem_minmax(0,1fr)]" : undefined}>
      <header className={`border-b border-[var(--website-border)] bg-[var(--website-surface)] ${leftMenu ? "lg:sticky lg:top-0 lg:self-start lg:border-r" : ""}`}>
        <div
          className={`mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 ${leftMenu ? "lg:items-start lg:flex-col" : ""}`}
        >
          <a
            href="#website-top"
            className="truncate text-base font-semibold sm:text-lg"
            style={{ fontFamily: "var(--website-font-heading)" }}
          >
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt={config.general.studioName || studioName}
                className="h-9 w-auto max-w-[10rem] object-contain"
              />
            ) : (
              config.general.studioName || studioName
            )}
          </a>
          <nav
            className={`hidden items-center gap-5 text-xs font-medium text-[var(--website-muted)] md:flex ${leftMenu ? "lg:flex-col lg:items-start" : ""}`}
          >
            {navLinks.map(({ id, text }) => (
              <a key={id} href={`#${id}`} className="hover:opacity-75">{text}</a>
            ))}
          </nav>
          <a
            href="#dat-lich"
            className={`shrink-0 border border-[var(--website-border)] px-4 py-2 text-xs font-semibold ${style.buttonRadius}`}
          >
            Đặt lịch
          </a>
        </div>
      </header>
      <main>
        {visibleBlocks.map((block) => (
          <div key={block.id}>{websiteContent(block, config, data, preview, demo)}</div>
        ))}
        <section id="dat-lich" className="bg-[var(--website-surface)] px-5 py-16 text-[var(--website-fg)] sm:py-24">
          <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--website-muted)]">
                Bắt đầu câu chuyện
              </p>
              <h2
                className="mt-3 text-3xl font-semibold sm:text-4xl"
                style={{ fontFamily: "var(--website-font-heading)" }}
              >
                Cùng studio lên lịch cho buổi chụp của bạn
              </h2>
              <p className="mt-4 text-sm leading-7 text-[var(--website-muted)]">
                Gửi thông tin mong muốn, studio sẽ liên hệ để tư vấn lịch chụp phù hợp.
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--website-border)] bg-[var(--website-bg)] p-5 text-[var(--website-fg)] sm:p-8">
              {demo ? (
                <p className="rounded-xl border border-[var(--website-border)] p-4 text-sm text-[var(--website-muted)]">
                  Đây là bản xem thử chỉ đọc. Hãy chọn “Dùng mẫu này” trong Website Studio để áp dụng.
                </p>
              ) : (
                <WebsiteLeadForm
                  slug={slug}
                  services={data.services}
                  previewOnly={preview || demo}
                />
              )}
            </div>
          </div>
        </section>
      </main>
      </div>
      <footer className="border-t border-[var(--website-border)] bg-[var(--website-bg)] px-5 pb-8 pt-4 text-center text-xs text-[var(--website-muted)]">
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
