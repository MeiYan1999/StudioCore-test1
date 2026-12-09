"use client";

import Link from "next/link";
import { useRef } from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

export type ToolbarFilter = {
  name: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  /** Keep the empty "all" option; set false when the select has no "all" state. */
  allowAll?: boolean;
};

export type ToolbarDate = { name: string; label: string; value: string; type?: "date" | "month" };

/**
 * One-row toolbar: search first, compact filters next, count and extras on the right.
 * Submits as a GET form (same query params as before); selects submit on change.
 */
export function ListToolbar({
  search,
  filters = [],
  dates = [],
  texts = [],
  hidden = {},
  count,
  trailing,
  clearHref,
  action,
}: {
  search?: { name?: string; value: string; placeholder: string };
  filters?: ToolbarFilter[];
  dates?: ToolbarDate[];
  texts?: { name: string; label: string; value: string }[];
  hidden?: Record<string, string | undefined>;
  count?: React.ReactNode;
  trailing?: React.ReactNode;
  clearHref?: string;
  action?: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const active =
    Boolean(search?.value) || filters.some((filter) => filter.value) || texts.some((text) => text.value) || dates.some((date) => date.value);
  const submit = () => formRef.current?.requestSubmit();
  return (
    <form ref={formRef} method="get" action={action} role="search" className="mb-4 flex flex-wrap items-center gap-2">
      {Object.entries(hidden).map(([name, value]) =>
        value ? <input key={name} type="hidden" name={name} value={value} /> : null,
      )}
      {search ? (
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <Input
            name={search.name ?? "q"}
            defaultValue={search.value}
            placeholder={search.placeholder}
            aria-label={search.placeholder}
            className="pl-8"
          />
        </div>
      ) : null}
      {filters.map((filter) => (
        <Select
          key={filter.name}
          name={filter.name}
          defaultValue={filter.value}
          aria-label={filter.label}
          onChange={submit}
          className="w-auto min-w-32 max-w-48"
        >
          {filter.allowAll === false ? null : <option value="">{filter.label}</option>}
          {filter.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      ))}
      {texts.map((text) => (
        <Input key={text.name} name={text.name} defaultValue={text.value} placeholder={text.label} aria-label={text.label} className="w-36" />
      ))}
      {dates.map((date) => (
        <Input
          key={date.name}
          name={date.name}
          type={date.type ?? "date"}
          defaultValue={date.value}
          aria-label={date.label}
          title={date.label}
          onChange={submit}
          className="w-auto"
        />
      ))}
      <button type="submit" className="sr-only">
        Lọc
      </button>
      {active && clearHref ? (
        <Link href={clearHref} className="inline-flex h-8 items-center gap-1 px-2 text-sm text-muted-foreground hover:text-foreground">
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          Xoá bộ lọc
        </Link>
      ) : null}
      {count || trailing ? (
        <div className="ml-auto flex items-center gap-3 text-sm text-muted-foreground">
          {count ? <span className="tabular-nums">{count}</span> : null}
          {trailing}
        </div>
      ) : null}
    </form>
  );
}
