import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex h-5 items-center gap-1 whitespace-nowrap rounded-full px-2 text-xs font-medium",
  {
    variants: {
      tone: {
        neutral: "bg-[var(--pill-neutral-bg)] text-[var(--pill-neutral-fg)]",
        info: "bg-[var(--pill-info-bg)] text-[var(--pill-info-fg)]",
        success: "bg-[var(--pill-positive-bg)] text-[var(--pill-positive-fg)]",
        warning: "bg-[var(--pill-warning-bg)] text-[var(--pill-warning-fg)]",
        danger: "bg-[var(--pill-negative-bg)] text-[var(--pill-negative-fg)]",
      },
    },
    defaultVariants: {
      tone: "neutral",
    },
  },
);

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>["tone"]>;

export function Badge({
  className,
  tone,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
