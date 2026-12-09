"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import type { SettingsGroup } from "@/lib/ui/sections";

const STANDALONE = ["/manage/settings/rooms"];

export function SettingsFrame({ groups, children }: { groups: SettingsGroup[]; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  if (STANDALONE.includes(pathname) || pathname === "/manage/settings") return <>{children}</>;
  const links = groups.flatMap((group) => group.links);
  const current = links
    .filter((link) => pathname === link.href || pathname.startsWith(`${link.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
  if (!current) return <>{children}</>;
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-8">
      <div>
        <label htmlFor="settings-section" className="sr-only">
          Mục cài đặt
        </label>
        <select
          id="settings-section"
          value={current.href}
          onChange={(event) => router.push(event.target.value)}
          className="h-8 w-full rounded-md border border-[var(--control)] bg-surface px-3 text-sm lg:hidden"
        >
          {groups.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.links.map((link) => (
                <option key={link.href} value={link.href}>
                  {link.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <nav aria-label="Mục cài đặt" className="hidden space-y-5 text-sm lg:block lg:sticky lg:top-16 lg:self-start">
          <Link href="/manage/settings" className="block text-muted-foreground hover:text-foreground">
            Tất cả cài đặt
          </Link>
          {groups.map((group) => (
            <div key={group.label}>
              <p className="px-2 pb-1 text-xs text-muted-foreground">{group.label}</p>
              <ul className="space-y-0.5">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      aria-current={link.href === current.href ? "page" : undefined}
                      className={cn(
                        "block rounded-md px-2 py-1.5",
                        link.href === current.href
                          ? "bg-[var(--active)] font-medium text-foreground"
                          : "text-muted-foreground hover:bg-[var(--active)]/60 hover:text-foreground",
                      )}
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
