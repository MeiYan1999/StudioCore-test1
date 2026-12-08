"use client";

import Link from "next/link";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type RowMenuItem = {
  label: string;
  href?: string;
  onSelect?: () => void;
  destructive?: boolean;
  disabled?: boolean;
};

/** Kebab menu for secondary row actions; destructive items are sorted last. Sheets must stay mounted outside the menu. */
export function RowMenu({ items, label = "Thao tác khác" }: { items: RowMenuItem[]; label?: string }) {
  if (items.length === 0) return null;
  const ordered = [...items.filter((item) => !item.destructive), ...items.filter((item) => item.destructive)];
  const firstDestructive = ordered.findIndex((item) => item.destructive);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={label}>
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {ordered.map((item, index) => (
          <div key={item.label}>
            {index > 0 && index === firstDestructive ? <DropdownMenuSeparator /> : null}
            {item.href ? (
              <DropdownMenuItem asChild disabled={item.disabled}>
                <Link href={item.href}>{item.label}</Link>
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                disabled={item.disabled}
                onSelect={() => item.onSelect?.()}
                className={item.destructive ? "text-[var(--negative)]" : undefined}
              >
                {item.label}
              </DropdownMenuItem>
            )}
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
