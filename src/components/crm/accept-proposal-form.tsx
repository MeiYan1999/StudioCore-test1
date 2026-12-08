"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { initialActionState } from "@/lib/actions/action-state";
import { acceptProposalAction } from "@/lib/actions/crm-actions";
import { quoteDeposit, type ProposalInput } from "@/lib/crm/model";
import { formatVnd } from "@/lib/utils";
import { CrmActionMessage, CrmField } from "./form-controls";

export function AcceptProposalForm({ token, packages, addons, depositPercent, terms }: {
  token: string;
  packages: ProposalInput["packagesJson"];
  addons: ProposalInput["addonsJson"];
  depositPercent: number;
  terms: string;
}) {
  const [state, action] = useActionState(acceptProposalAction.bind(null, token), initialActionState);
  const [packageId, setPackageId] = useState(packages[0]?.id ?? "");
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [signatureName, setSignatureName] = useState("");
  const [agreed, setAgreed] = useState(false);
  const total = (packages.find(({ id }) => id === packageId)?.price ?? 0) +
    addons.reduce((sum, item) => sum + (addonIds.includes(item.id) ? item.price : 0), 0);
  return (
    <form action={action} className="space-y-6">
      <fieldset className="space-y-3">
        <legend className="mb-2 text-lg font-semibold">Chọn gói dịch vụ</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {packages.map((item) => <label key={item.id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-surface p-4 has-checked:border-primary">
            <input className="mt-1.5" type="radio" name="packageId" value={item.id} checked={item.id === packageId} onChange={() => setPackageId(item.id)} required />
            <span className="grid min-w-0 gap-1">
              <strong className="break-words">{item.name}</strong>
              <span className="font-semibold text-primary">{formatVnd(item.price)}</span>
              <span className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{item.description}</span>
            </span>
          </label>)}
        </div>
      </fieldset>
      {addons.length > 0 && <fieldset className="space-y-2">
        <legend className="mb-2 text-lg font-semibold">Dịch vụ thêm</legend>
        {addons.map((item) => <label key={item.id} className="flex cursor-pointer gap-3 rounded-lg border border-border bg-surface p-3">
          <input type="checkbox" name="addonIds" value={item.id} checked={addonIds.includes(item.id)}
            onChange={(e) => setAddonIds(e.target.checked ? [...addonIds, item.id] : addonIds.filter((id) => id !== item.id))} />
          <span className="grid min-w-0 gap-1">
            <strong className="break-words text-sm">{item.name} · {formatVnd(item.price)}</strong>
            {item.note && <span className="whitespace-pre-wrap break-words text-xs text-muted-foreground">{item.note}</span>}
          </span>
        </label>)}
      </fieldset>}
      <section className="space-y-4 rounded-lg border border-border bg-surface p-4 sm:p-6">
        <div className="grid gap-3 rounded-lg bg-surface-muted p-4 sm:grid-cols-2" aria-live="polite">
          <p>Tổng báo giá <strong className="block">{formatVnd(total)}</strong></p>
          <p>Đặt cọc ({depositPercent}%) <strong className="block">{formatVnd(quoteDeposit(total, depositPercent))}</strong></p>
        </div>
        {terms && <div>
          <h2 className="font-semibold">Điều khoản dịch vụ</h2>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">{terms}</p>
        </div>}
        <CrmField label="Họ tên người xác nhận">
          <Input required minLength={2} maxLength={120} name="signatureName" autoComplete="name" value={signatureName}
            onChange={(e) => setSignatureName(e.target.value)} />
        </CrmField>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="agree" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          Tôi đồng ý với gói đã chọn, số tiền và điều khoản trên.
        </label>
        <CrmActionMessage state={state} />
        <SubmitButton pendingLabel="Đang xác nhận...">Xác nhận báo giá</SubmitButton>
      </section>
    </form>
  );
}
