import Link from "next/link";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/manage/equipment/rentals", label: "Đơn thuê" },
  { href: "/manage/equipment", label: "Kho thiết bị" },
  { href: "/manage/equipment/kits", label: "Combo Kit" },
  { href: "/manage/equipment/calendar", label: "Lịch thuê" },
  { href: "/manage/equipment/maintenance", label: "Bảo trì & hoàn vốn" },
] as const;

export function RentalHouseTabs({ current }: { current: (typeof TABS)[number]["href"] }) {
  return (
    <nav aria-label="Rental House" className="mb-5 flex flex-wrap gap-1.5">
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.href === current ? "page" : undefined}
          className={cn(
            "rounded-full border px-3 py-1.5 text-sm transition-colors",
            tab.href === current
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-surface text-muted-foreground hover:text-foreground",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
