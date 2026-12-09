import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const alertVariants = cva("rounded-lg border p-4 text-sm", {
  variants: {
    tone: {
      info: "border-transparent bg-[var(--pill-info-bg)] text-[var(--pill-info-fg)]",
      success: "border-transparent bg-[var(--pill-positive-bg)] text-[var(--pill-positive-fg)]",
      warning: "border-[var(--warning)]/25 bg-[var(--pill-warning-bg)] text-[var(--pill-warning-fg)]",
      danger: "border-transparent bg-[var(--pill-negative-bg)] text-[var(--pill-negative-fg)]",
    },
  },
  defaultVariants: {
    tone: "info",
  },
});

export function Alert({
  className,
  tone,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      role="alert"
      className={cn(alertVariants({ tone }), className)}
      {...props}
    />
  );
}
