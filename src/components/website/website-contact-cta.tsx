"use client";

import { Phone, MessageCircle } from "lucide-react";

export function WebsiteContactCta({
  slug,
  phoneHref,
  zaloHref,
}: {
  slug: string;
  phoneHref: string | null;
  zaloHref: string | null;
}) {
  function recordClick() {
    const body = new Blob([JSON.stringify({ type: "contact_click" })], {
      type: "application/json",
    });
    navigator.sendBeacon(
      `/api/website/${encodeURIComponent(slug)}/event`,
      body,
    );
  }

  if (!phoneHref && !zaloHref) return null;

  return (
    <aside
      aria-label="Liên hệ studio"
      className="fixed bottom-4 right-4 z-30 flex flex-col gap-2"
    >
      {zaloHref ? (
        <a
          href={zaloHref}
          target="_blank"
          rel="noreferrer"
          onClick={recordClick}
          className="flex h-12 items-center gap-2 rounded-full bg-[var(--website-accent)] px-4 text-sm font-semibold text-[var(--website-on-accent)] shadow-lg"
        >
          <MessageCircle className="h-4 w-4" aria-hidden />
          Zalo
        </a>
      ) : null}
      {phoneHref ? (
        <a
          href={phoneHref}
          onClick={recordClick}
          className="flex h-12 items-center gap-2 rounded-full bg-[var(--website-surface)] px-4 text-sm font-semibold text-[var(--website-fg)] shadow-lg"
        >
          <Phone className="h-4 w-4 text-[var(--website-accent)]" aria-hidden />
          Gọi ngay
        </a>
      ) : null}
    </aside>
  );
}
