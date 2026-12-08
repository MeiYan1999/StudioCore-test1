"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createProposalAction } from "@/lib/actions/crm-actions";
import { initialActionState } from "@/lib/actions/action-state";
import type { ActorBranch } from "@/lib/auth/types";
import { CrmActionMessage, CrmField } from "./form-controls";

type DraftItem = { id: string; name: string; price: string; detail: string };
const blankItem = (id: string): DraftItem => ({ id, name: "", price: "", detail: "" });

function Items({ label, detailLabel, items, setItems, min, max }: {
  label: string;
  detailLabel: string;
  items: DraftItem[];
  setItems: (items: DraftItem[]) => void;
  min: number;
  max: number;
}) {
  return (
    <fieldset className="space-y-3 rounded-lg border border-border p-4">
      <legend className="px-1 font-semibold">{label}</legend>
      {items.map((item, idx) => {
        const change = (values: Partial<DraftItem>) => setItems(items.map((row) => row.id === item.id ? { ...row, ...values } : row));
        return (
          <div key={item.id} className="grid gap-3 rounded-lg bg-surface-muted p-3 sm:grid-cols-2">
            <CrmField label={`Tên hạng mục ${idx + 1}`}>
              <Input required maxLength={150} value={item.name} onChange={(e) => change({ name: e.target.value })} />
            </CrmField>
            <CrmField label="Giá (đ)">
              <Input required type="number" min={0} max={1_000_000_000_000} value={item.price} onChange={(e) => change({ price: e.target.value })} />
            </CrmField>
            <div className="sm:col-span-2">
              <CrmField label={detailLabel}>
                <Textarea maxLength={2000} value={item.detail} onChange={(e) => change({ detail: e.target.value })} />
              </CrmField>
            </div>
            {items.length > min && <Button type="button" size="sm" variant="outline" className="w-fit"
              onClick={() => setItems(items.filter((row) => row.id !== item.id))}>Bỏ hạng mục</Button>}
          </div>
        );
      })}
      <Button type="button" size="sm" variant="outline" disabled={items.length >= max}
        onClick={() => setItems([...items, blankItem(crypto.randomUUID())])}>Thêm hạng mục</Button>
    </fieldset>
  );
}

export function ProposalForm({ branches, canSchedule }: { branches: ActorBranch[]; canSchedule: boolean }) {
  const [state, action] = useActionState(createProposalAction, initialActionState);
  const [packages, setPackages] = useState([blankItem("package-1")]);
  const [addons, setAddons] = useState<DraftItem[]>([]);
  const [fields, setFields] = useState<Record<string, string>>({ branchId: branches[0]?.id ?? "", depositPercent: "30" });
  const field = (name: string) => ({
    name, value: fields[name] ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setFields((current) => ({ ...current, [name]: e.target.value })),
  });
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="packagesJson" value={JSON.stringify(packages.map(({ id, name, price, detail }) => ({ id, name, price: Number(price), description: detail })))} />
      <input type="hidden" name="addonsJson" value={JSON.stringify(addons.map(({ id, name, price, detail }) => ({ id, name, price: Number(price), note: detail })))} />
      <div className="grid gap-4 sm:grid-cols-2">
        <CrmField label="Tiêu đề"><Input required maxLength={150} {...field("title")} /></CrmField>
        <CrmField label="Chi nhánh">
          <select required className="h-10 rounded-lg border border-border bg-surface px-3" {...field("branchId")}>
            {branches.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </CrmField>
        <CrmField label="Tên khách hàng"><Input required maxLength={120} {...field("clientName")} /></CrmField>
        <CrmField label="Số điện thoại"><Input type="tel" required maxLength={30} {...field("clientPhone")} /></CrmField>
        <CrmField label="Email"><Input type="email" maxLength={254} {...field("clientEmail")} /></CrmField>
        <CrmField label="Đặt cọc (%)"><Input required type="number" step="0.01" min={0} max={100} {...field("depositPercent")} /></CrmField>
        <CrmField label="Ngày chụp dự kiến"><Input type="date" {...field("eventDate")} /></CrmField>
        {canSchedule && <>
          <CrmField label="Bắt đầu (tùy chọn)"><Input type="time" {...field("startTime")} /></CrmField>
          <CrmField label="Kết thúc (tùy chọn)"><Input type="time" {...field("endTime")} /></CrmField>
        </>}
      </div>
      {canSchedule && <p className="text-sm text-muted-foreground">Chỉ tạo lịch chụp khi có đủ ngày và giờ. Nếu chưa chốt giờ, hãy để trống.</p>}
      <CrmField label="Lời giới thiệu"><Textarea maxLength={4000} {...field("intro")} /></CrmField>
      <Items label="Gói chụp" detailLabel="Mô tả gói" items={packages} setItems={setPackages} min={1} max={12} />
      <Items label="Dịch vụ thêm" detailLabel="Ghi chú" items={addons} setItems={setAddons} min={0} max={20} />
      <CrmField label="Điều khoản"><Textarea maxLength={8000} {...field("terms")} /></CrmField>
      <CrmActionMessage state={state} />
      <SubmitButton>Tạo liên kết báo giá</SubmitButton>
    </form>
  );
}
