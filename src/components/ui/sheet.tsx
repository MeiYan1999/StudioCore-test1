"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const Sheet = DialogPrimitive.Root;
const SheetTrigger = DialogPrimitive.Trigger;
const SheetClose = DialogPrimitive.Close;

function SheetContent({
  className,
  children,
  side = "right",
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  side?: "left" | "right";
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-black/40 data-[state=open]:opacity-100" />
      <DialogPrimitive.Content
        className={cn(
          "fixed inset-y-0 z-50 flex w-full max-w-lg flex-col overflow-y-auto border-border bg-surface p-6 shadow-lg transition-transform duration-200",
          side === "right"
            ? "right-0 border-l data-[state=closed]:translate-x-full data-[state=open]:translate-x-0"
            : "left-0 border-r data-[state=closed]:-translate-x-full data-[state=open]:translate-x-0",
          "[&_form>div:last-child:has(button[type=submit])]:sticky [&_form>div:last-child:has(button[type=submit])]:bottom-[-1.5rem] [&_form>div:last-child:has(button[type=submit])]:z-10 [&_form>div:last-child:has(button[type=submit])]:-mx-6 [&_form>div:last-child:has(button[type=submit])]:mt-4 [&_form>div:last-child:has(button[type=submit])]:border-t [&_form>div:last-child:has(button[type=submit])]:border-[var(--rule)] [&_form>div:last-child:has(button[type=submit])]:bg-surface [&_form>div:last-child:has(button[type=submit])]:px-6 [&_form>div:last-child:has(button[type=submit])]:py-3",
          className,
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close className="absolute right-4 top-4 rounded-lg p-2 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus)]">
          <X className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only">Đóng</span>
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("mb-6 flex flex-col gap-1 pr-8", className)} {...props} />;
}

function SheetTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      className={cn("text-lg font-semibold text-foreground", className)}
      {...props}
    />
  );
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end", className)}
      {...props}
    />
  );
}

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
};
