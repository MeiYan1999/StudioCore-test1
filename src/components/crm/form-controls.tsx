"use client";

import { useActionState, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/shared/submit-button";
import { initialActionState, type ActionState } from "@/lib/actions/action-state";
import { toast } from "sonner";
import { RowMenu } from "@/components/shared/row-menu";
import { copyToClipboard } from "@/lib/utils/clipboard";

export function CrmField({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-1.5 text-sm font-medium">{label}{children}</label>;
}

export function CrmActionMessage({ state }: { state: ActionState }) {
  if (!state.message) return null;
  return <div role="status"><Alert tone={state.status === "error" ? "danger" : "success"}>{state.message}</Alert></div>;
}

export function CrmActionForm({ action, children, submitLabel, destructive = false, disabled = false }: {
  action: (state: ActionState, data: FormData) => Promise<ActionState>;
  children?: React.ReactNode;
  submitLabel: string;
  destructive?: boolean;
  disabled?: boolean;
}) {
  const [state, formAction] = useActionState(action, initialActionState);
  return (
    <form action={formAction} className="space-y-3">
      {children}
      <CrmActionMessage state={state} />
      {!disabled && <SubmitButton size="sm" variant={destructive ? "destructive" : "primary"}>{submitLabel}</SubmitButton>}
    </form>
  );
}

export function CrmCopyLink({ href, greeting }: { href: string; greeting?: string }) {
  const [feedback, setFeedback] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" variant="outline" onClick={async () => {
        const link = new URL(href, window.location.origin).href;
        const copied = await copyToClipboard(greeting ? `${greeting} ${link}` : link);
        setFeedback(copied ? "Đã sao chép." : "Không sao chép được. Hãy mở liên kết để sao chép.");
      }}>{greeting ? "Chép lời nhắn Zalo" : "Chép liên kết"}</Button>
      <span role="status" className="text-xs text-muted-foreground">{feedback}</span>
    </div>
  );
}

export function ProposalRowMenu({ href, orderHref }: { href: string | null; orderHref: string | null }) {
  const copy = async (greeting?: string) => {
    if (!href) return;
    const link = new URL(href, window.location.origin).href;
    const copied = await copyToClipboard(greeting ? `${greeting} ${link}` : link);
    if (copied) toast.success("Đã sao chép.");
    else toast.error("Không sao chép được. Hãy mở liên kết để sao chép.");
  };
  return (
    <RowMenu
      items={[
        ...(href ? [{ label: "Chép liên kết", onSelect: () => void copy() }] : []),
        ...(href
          ? [{ label: "Chép lời nhắn Zalo", onSelect: () => void copy("Studio gửi bạn báo giá. Bạn có thể chọn gói và xác nhận tại đây:") }]
          : []),
        ...(orderHref ? [{ label: "Xem đơn hàng", href: orderHref }] : []),
      ]}
    />
  );
}
