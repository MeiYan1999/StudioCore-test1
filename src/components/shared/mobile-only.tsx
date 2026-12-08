"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(max-width: 767px)";

function subscribe(callback: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

/** Renders children only on phone widths, so desktop DOM has no duplicated content. */
export function MobileOnly({ children }: { children: React.ReactNode }) {
  const matches = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
  return matches ? <>{children}</> : null;
}
