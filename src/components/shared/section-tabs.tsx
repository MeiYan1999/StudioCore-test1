"use client";

import Link from "next/link";
import { createContext, useContext } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import type { SectionDef, SectionTab } from "@/lib/ui/sections";

const SectionsContext = createContext<SectionDef[]>([]);

export function SectionsProvider({ sections, children }: { sections: SectionDef[]; children: React.ReactNode }) {
  return <SectionsContext.Provider value={sections}>{children}</SectionsContext.Provider>;
}

function score(pathname: string, tab: SectionTab): number {
  if (tab.exact?.includes(pathname)) return tab.href.length + 1000;
  const prefixes = [tab.href, ...(tab.match ?? [])];
  let best = 0;
  for (const prefix of prefixes) {
    if (pathname === prefix || pathname.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`)) {
      best = Math.max(best, prefix.length);
    }
  }
  return best;
}

export function SectionTabs() {
  const pathname = usePathname();
  const sections = useContext(SectionsContext);
  const section = sections.find((item) => item.prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)));
  if (!section || section.tabs.length < 2) return null;
  const scored = section.tabs.map((tab) => ({ tab, value: score(pathname, tab) }));
  const best = scored.reduce((top, entry) => (entry.value > top.value ? entry : top), { tab: null as SectionTab | null, value: 0 });
  return (
    <nav aria-label="Mục con" data-section-tabs className="mb-5 flex gap-1 overflow-x-auto border-b border-[var(--rule)]">
      {section.tabs.map((tab) => {
        const active = best.tab?.href === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm transition-colors",
              active
                ? "border-foreground font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
