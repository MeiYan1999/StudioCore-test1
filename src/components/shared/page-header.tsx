import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { SectionTabs } from "@/components/shared/section-tabs";

export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <>
    <div
      className={cn(
        "mb-6 [&:has(+[data-section-tabs])]:mb-3 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className="text-[22px] font-semibold leading-8 text-foreground max-sm:text-[22px] max-sm:leading-[30px]">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
    <SectionTabs />
    </>
  );
}
