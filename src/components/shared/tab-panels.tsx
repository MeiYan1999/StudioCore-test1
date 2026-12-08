"use client";

import { useId, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

export type TabPanel = { id: string; label: string; content: React.ReactNode };

/** Underline tabs over server-rendered panels; the panels stay mounted so form state survives a tab switch. */
export function TabPanels({ panels, className }: { panels: TabPanel[]; className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requested = searchParams.get("tab");
  const initial = panels.some((panel) => panel.id === requested) ? requested : panels[0]?.id;
  const [active, setActive] = useState(initial);
  const select = (id: string) => {
    setActive(id);
    const next = new URLSearchParams(searchParams.toString());
    if (id === panels[0]?.id) next.delete("tab");
    else next.set("tab", id);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const base = useId();
  return (
    <div className={cn("min-w-0", className)}>
      <div role="tablist" aria-label="Nhóm thông tin" className="mb-5 flex gap-1 overflow-x-auto border-b border-[var(--rule)]">
        {panels.map((panel) => (
          <button
            key={panel.id}
            role="tab"
            type="button"
            id={`${base}-tab-${panel.id}`}
            aria-selected={active === panel.id}
            aria-controls={`${base}-panel-${panel.id}`}
            onClick={() => select(panel.id)}
            className={cn(
              "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm transition-colors",
              active === panel.id
                ? "border-foreground font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {panel.label}
          </button>
        ))}
      </div>
      {panels.map((panel) => (
        <div
          key={panel.id}
          role="tabpanel"
          id={`${base}-panel-${panel.id}`}
          aria-labelledby={`${base}-tab-${panel.id}`}
          hidden={active !== panel.id}
          className="space-y-6"
        >
          {panel.content}
        </div>
      ))}
    </div>
  );
}
