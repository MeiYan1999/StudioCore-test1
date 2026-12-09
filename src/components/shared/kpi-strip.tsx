import { cn } from "@/lib/utils";

export type Kpi = {
  label: string;
  value: React.ReactNode;
  caption?: React.ReactNode;
  tone?: "default" | "negative" | "positive";
};

export function KpiStrip({ items, className }: { items: Kpi[]; className?: string }) {
  return (
    <dl
      className={cn(
        "grid divide-y divide-[var(--rule)] rounded-lg border border-border sm:divide-x sm:divide-y-0",
        items.length === 2 && "sm:grid-cols-2",
        items.length === 3 && "sm:grid-cols-3",
        items.length === 4 && "sm:grid-cols-2 lg:grid-cols-4 lg:divide-y-0",
        items.length >= 5 && "sm:grid-cols-2 lg:grid-cols-5 lg:divide-y-0",
        className,
      )}
    >
      {items.map((item) => (
        <div key={item.label} className="px-4 py-3.5">
          <dt className="text-xs font-medium text-muted-foreground">{item.label}</dt>
          <dd
            className={cn(
              "mt-1 text-[26px] font-normal leading-8 tabular-nums text-foreground",
              item.tone === "negative" && "text-[var(--negative)]",
              item.tone === "positive" && "text-[var(--positive)]",
            )}
          >
            {item.value}
          </dd>
          {item.caption ? (
            <dd className="mt-0.5 text-xs tabular-nums text-muted-foreground">{item.caption}</dd>
          ) : null}
        </div>
      ))}
    </dl>
  );
}

/** Container for a row of KpiCell: one flat bordered strip with hairline dividers. */
export const KPI_STRIP_CLASS =
  "grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-[var(--rule)] xl:grid-cols-4";

export function KpiCell({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: "negative";
}) {
  return (
    <div className="bg-surface px-4 py-3.5">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-1 text-[20px] font-normal leading-7 tabular-nums text-foreground sm:text-[26px] sm:leading-8",
          tone === "negative" && "text-[var(--negative)]",
        )}
      >
        {value}
      </p>
      {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
