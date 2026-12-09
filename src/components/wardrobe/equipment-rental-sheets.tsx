"use client";

import { RowMenu } from "@/components/shared/row-menu";
import { useActionState, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import {
  cancelEquipmentRentalAction,
  checkOutEquipmentRentalAction,
  createEquipmentRentalAction,
  returnEquipmentRentalAction,
} from "@/lib/actions/equipment-rental-actions";
import { initialActionState, type ActionState } from "@/lib/actions/action-state";
import type { EquipmentItem } from "@/lib/services/equipment-service";
import type { EquipmentRentalView } from "@/lib/services/equipment-rental-service";
import {
  multiDayDiscount,
  RENTAL_RISK_LABELS,
  type RentalRiskLevel,
} from "@/lib/equipment-rental-pricing";
import { RentalFilesSheet } from "@/components/wardrobe/rental-house-panels";
import { formatVnd } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { SubmitButton } from "@/components/shared/submit-button";

const DAY_MS = 24 * 60 * 60 * 1000;
const textareaClass =
  "mt-1.5 w-full rounded-lg border border-[var(--input-border)] bg-surface px-3 py-2 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus)]";

export type RentalCustomerOption = { id: string; name: string; phone: string };

type RentalRisk = {
  level: RentalRiskLevel;
  totalOrders: number;
  cancelled: number;
  lateReturns: number;
  damaged: number;
  overdueNow: number;
};

function rentalDays(startAt: string, endAt: string): number | null {
  const start = new Date(startAt).getTime();
  const end = new Date(endAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  return Math.max(1, Math.ceil((end - start) / DAY_MS));
}

export function EquipmentRentalCreateSheet({
  branches,
  equipment,
  customers,
  bundles = [],
  defaultBranchId,
  defaultStartAt,
  defaultEndAt,
}: {
  defaultBranchId: string | null;
  branches: { id: string; name: string }[];
  equipment: EquipmentItem[];
  customers: RentalCustomerOption[];
  bundles?: { id: string; branchId: string; name: string; equipmentIds: string[] }[];
  defaultStartAt: string;
  defaultEndAt: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [branchId, setBranchId] = useState(
    branches.find((branch) => branch.id === defaultBranchId)?.id ?? branches[0]?.id ?? "",
  );
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [startAt, setStartAt] = useState(defaultStartAt);
  const [endAt, setEndAt] = useState(defaultEndAt);
  const [selected, setSelected] = useState<string[]>([]);
  const [deposit, setDeposit] = useState("0");
  const [notes, setNotes] = useState("");
  const [risk, setRisk] = useState<RentalRisk | null>(null);
  const [riskPending, setRiskPending] = useState(false);

  async function checkRisk() {
    setRiskPending(true);
    try {
      const response = await fetch(
        `/api/equipment-rentals/check-risk?phone=${encodeURIComponent(customerPhone)}`,
      );
      if (!response.ok) throw new Error("risk");
      setRisk((await response.json()) as RentalRisk);
    } catch {
      toast.error("Không kiểm tra được lịch sử thuê.");
    } finally {
      setRiskPending(false);
    }
  }

  const [state, formAction] = useActionState(
    async (previousState: ActionState, formData: FormData) => {
      const result = await createEquipmentRentalAction(previousState, formData);
      if (result.status === "success") {
        toast.success(result.message ?? "Đã tạo đơn thuê.");
        setOpen(false);
        setSelected([]);
        setCustomerId("");
        setCustomerName("");
        setCustomerPhone("");
        setDeposit("0");
        setNotes("");
        setRisk(null);
        router.refresh();
      }
      return result;
    },
    initialActionState,
  );

  const branchEquipment = useMemo(
    () =>
      equipment.filter(
        (item) =>
          item.branchId === branchId &&
          item.status !== "maintenance" &&
          item.status !== "retired",
      ),
    [equipment, branchId],
  );
  const days = rentalDays(startAt, endAt);
  const ratePerDay = branchEquipment
    .filter((item) => selected.includes(item.id))
    .reduce((sum, item) => sum + item.dailyRate, 0);

  const baseAmount = days === null ? 0 : ratePerDay * days;
  const discount = multiDayDiscount(baseAmount, days ?? 0);
  const suggestedDeposit = branchEquipment
    .filter((item) => selected.includes(item.id))
    .reduce((sum, item) => sum + item.depositRequired, 0);
  const branchBundles = bundles.filter((bundle) => bundle.branchId === branchId);

  function addBundle(equipmentIds: string[]) {
    const available = equipmentIds.filter((id) => branchEquipment.some((item) => item.id === id));
    if (available.length < equipmentIds.length) {
      toast.warning("Một số thiết bị trong combo đang bảo trì hoặc ngừng dùng nên không được chọn.");
    }
    setSelected((current) => [...new Set([...current, ...available])]);
  }

  function toggle(id: string) {
    setSelected((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
  }

  function pickCustomer(id: string) {
    setCustomerId(id);
    const customer = customers.find((option) => option.id === id);
    setCustomerName(customer?.name ?? "");
    setCustomerPhone(customer?.phone ?? "");
    setRisk(null);
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tạo đơn thuê
        </Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Tạo đơn thuê thiết bị</SheetTitle>
          <SheetDescription>
            Hệ thống tự chặn thiết bị đã có đơn trùng thời gian và tính tiền theo số ngày thuê.
          </SheetDescription>
        </SheetHeader>
        <form action={formAction} className="space-y-4" noValidate>
          {state.status === "error" && state.message ? (
            <Alert tone="danger">{state.message}</Alert>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            {customers.length > 0 ? (
              <div className="sm:col-span-2">
                <Label htmlFor="rental-customer">Khách hàng có sẵn</Label>
                <Select
                  id="rental-customer"
                  name="customerId"
                  value={customerId}
                  onChange={(event) => pickCustomer(event.target.value)}
                  className="mt-1.5"
                >
                  <option value="">Khách mới (nhập bên dưới)</option>
                  {customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name} · {customer.phone}
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}
            <div>
              <Label htmlFor="rental-customer-name">Tên khách thuê</Label>
              <Input
                id="rental-customer-name"
                name="customerName"
                value={customerName}
                onChange={(event) => setCustomerName(event.target.value)}
                maxLength={150}
                className="mt-1.5"
                required
              />
            </div>
            <div>
              <Label htmlFor="rental-customer-phone">Số điện thoại</Label>
              <Input
                id="rental-customer-phone"
                name="customerPhone"
                value={customerPhone}
                onChange={(event) => {
                  setCustomerPhone(event.target.value);
                  setRisk(null);
                }}
                maxLength={30}
                inputMode="tel"
                className="mt-1.5"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="mt-2"
                disabled={riskPending || customerPhone.replace(/\D/g, "").length < 8}
                onClick={() => void checkRisk()}
              >
                {riskPending ? "Đang kiểm tra..." : "Kiểm tra lịch sử thuê"}
              </Button>
            </div>
            {risk ? (
              <div className="sm:col-span-2" aria-live="polite">
                <Alert
                  tone={
                    risk.level === "high" ? "danger" : risk.level === "medium" ? "warning" : "info"
                  }
                >
                  <strong>{RENTAL_RISK_LABELS[risk.level]}.</strong>{" "}
                  {risk.totalOrders > 0
                    ? `${risk.totalOrders} đơn trước đây: ${risk.lateReturns} lần trả trễ, ${risk.damaged} lần làm hư thiết bị, ${risk.cancelled} lần hủy${risk.overdueNow > 0 ? `, ${risk.overdueNow} đơn đang quá hạn chưa trả` : ""}.`
                    : "Nên giữ cọc và giấy tờ đầy đủ."}
                </Alert>
              </div>
            ) : null}
            <div>
              <Label htmlFor="rental-start">Nhận thiết bị</Label>
              <Input
                id="rental-start"
                name="startAt"
                type="datetime-local"
                value={startAt}
                onChange={(event) => setStartAt(event.target.value)}
                className="mt-1.5"
                required
              />
            </div>
            <div>
              <Label htmlFor="rental-end">Trả thiết bị</Label>
              <Input
                id="rental-end"
                name="endAt"
                type="datetime-local"
                value={endAt}
                onChange={(event) => setEndAt(event.target.value)}
                className="mt-1.5"
                required
              />
            </div>
            {branches.length > 1 ? (
              <div className="sm:col-span-2">
                <Label htmlFor="rental-branch">Chi nhánh</Label>
                <Select
                  id="rental-branch"
                  name="branchId"
                  value={branchId}
                  onChange={(event) => {
                    setBranchId(event.target.value);
                    setSelected([]);
                  }}
                  className="mt-1.5"
                >
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </Select>
              </div>
            ) : (
              <input type="hidden" name="branchId" value={branchId} />
            )}
          </div>

          <fieldset>
            <legend className="text-sm font-medium text-foreground">Thiết bị thuê</legend>
            {branchBundles.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {branchBundles.map((bundle) => (
                  <Button
                    key={bundle.id}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => addBundle(bundle.equipmentIds)}
                  >
                    + {bundle.name}
                  </Button>
                ))}
              </div>
            ) : null}
            {branchEquipment.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">
                Chi nhánh này chưa có thiết bị sẵn sàng cho thuê.
              </p>
            ) : (
              <ul className="mt-2 max-h-64 space-y-1.5 overflow-y-auto rounded-lg border border-border p-2">
                {branchEquipment.map((item) => (
                  <li key={item.id}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
                      <input
                        type="checkbox"
                        name="equipmentIds"
                        value={item.id}
                        checked={selected.includes(item.id)}
                        onChange={() => toggle(item.id)}
                        className="h-4 w-4"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-foreground">
                          {item.name}
                        </span>
                        <span className="font-mono text-xs text-muted-foreground">
                          {item.serialNumber}
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {formatVnd(item.dailyRate)}/ngày
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </fieldset>


          <div>
            <Label htmlFor="rental-deposit">Tiền cọc (đ)</Label>
            <Input
              id="rental-deposit"
              name="deposit"
              type="number"
              min={0}
              step={1000}
              inputMode="numeric"
              value={deposit}
              onChange={(event) => setDeposit(event.target.value)}
              className="mt-1.5"
            />
            {suggestedDeposit > 0 ? (
              <button
                type="button"
                className="mt-1.5 text-sm text-primary hover:underline"
                onClick={() => setDeposit(String(suggestedDeposit))}
              >
                Dùng mức cọc yêu cầu: {formatVnd(suggestedDeposit)}
              </button>
            ) : null}
          </div>
          <div>
            <Label htmlFor="rental-notes">Ghi chú</Label>
            <textarea
              id="rental-notes"
              name="notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={2}
              maxLength={1000}
              placeholder="Phụ kiện đi kèm, giấy tờ giữ lại..."
              className={textareaClass}
            />
          </div>

          <div className="sticky bottom-8 z-10 -mx-6 border-t border-[var(--rule)] bg-surface px-6 py-2 text-sm" aria-live="polite">
            {days === null ? (
              <p className="text-[var(--danger)]">Thời gian trả phải sau thời gian nhận.</p>
            ) : (
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">
                    {selected.length} thiết bị × {days} ngày
                  </span>
                  <span className="tabular-nums text-foreground">{formatVnd(baseAmount)}</span>
                </div>
                {discount.amount > 0 ? (
                  <div className="flex items-center justify-between gap-3 text-[var(--success)]">
                    <span>{discount.label}</span>
                    <span className="tabular-nums">−{formatVnd(discount.amount)}</span>
                  </div>
                ) : null}
                <div className="flex items-center justify-between gap-3 font-semibold">
                  <span>Tiền thuê</span>
                  <span className="tabular-nums text-foreground">
                    {formatVnd(baseAmount - discount.amount)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 text-muted-foreground">
                  <span>Tiền cọc</span>
                  <span className="tabular-nums">{formatVnd(Number(deposit) || 0)}</span>
                </div>
              </div>
            )}
          </div>

          <SheetFooter>
            <SheetClose asChild>
              <Button type="button" variant="ghost">
                Hủy
              </Button>
            </SheetClose>
            <SubmitButton pendingLabel="Đang tạo...">Tạo đơn thuê</SubmitButton>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function ReturnSheet({
  rental,
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
}: {
  rental: EquipmentRentalView;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
}) {
  const router = useRouter();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const [damaged, setDamaged] = useState<string[]>([]);
  const [extraFee, setExtraFee] = useState("0");
  const [notes, setNotes] = useState(rental.notes ?? "");
  const [state, formAction] = useActionState(
    async (previousState: ActionState, formData: FormData) => {
      const result = await returnEquipmentRentalAction(previousState, formData);
      if (result.status === "success") {
        toast.success(result.message ?? "Đã nhận lại thiết bị.");
        setOpen(false);
        router.refresh();
      }
      return result;
    },
    initialActionState,
  );

  function changeOpen(next: boolean) {
    if (next) {
      // Start every return from the saved rental, not from edits of a dismissed attempt.
      setDamaged([]);
      setExtraFee("0");
      setNotes(rental.notes ?? "");
    }
    setOpen(next);
  }

  return (
    <Sheet open={open} onOpenChange={changeOpen}>
      {hideTrigger ? null : (
      <SheetTrigger asChild>
        <Button size="sm">Nhận lại</Button>
      </SheetTrigger>
      )}
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Nhận lại thiết bị · {rental.code}</SheetTitle>
          <SheetDescription>
            Đánh dấu thiết bị hư hỏng để chuyển sang bảo trì; các thiết bị còn lại trở về Sẵn sàng.
          </SheetDescription>
        </SheetHeader>
        <form action={formAction} className="space-y-4" noValidate>
          <input type="hidden" name="rentalId" value={rental.id} />
          {state.status === "error" && state.message ? (
            <Alert tone="danger">{state.message}</Alert>
          ) : null}
          <fieldset>
            <legend className="text-sm font-medium text-foreground">Thiết bị hư hỏng (nếu có)</legend>
            <ul className="mt-2 space-y-1.5 rounded-lg border border-border p-2">
              {rental.items.map((item) => (
                <li key={item.equipmentId}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
                    <input
                      type="checkbox"
                      name="damagedEquipmentIds"
                      value={item.equipmentId}
                      checked={damaged.includes(item.equipmentId)}
                      onChange={(event) =>
                        setDamaged((current) =>
                          event.target.checked
                            ? [...current, item.equipmentId]
                            : current.filter((id) => id !== item.equipmentId),
                        )
                      }
                      className="h-4 w-4"
                    />
                    <span className="min-w-0 flex-1 truncate">{item.name}</span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {item.serialNumber}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <div>
            <Label htmlFor={`return-fee-${rental.id}`}>Phụ phí trả trễ / hư hỏng (đ)</Label>
            <Input
              id={`return-fee-${rental.id}`}
              name="extraFee"
              type="number"
              min={0}
              step={1000}
              inputMode="numeric"
              value={extraFee}
              onChange={(event) => setExtraFee(event.target.value)}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor={`return-notes-${rental.id}`}>Ghi chú</Label>
            <textarea
              id={`return-notes-${rental.id}`}
              name="notes"
              rows={2}
              maxLength={1000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              className={textareaClass}
            />
          </div>
          <SheetFooter>
            <SheetClose asChild>
              <Button type="button" variant="ghost">
                Hủy
              </Button>
            </SheetClose>
            <SubmitButton pendingLabel="Đang lưu...">Xác nhận nhận lại</SubmitButton>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export function EquipmentRentalRowActions({ rental }: { rental: EquipmentRentalView }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function run(action: (rentalId: string) => Promise<ActionState>) {
    startTransition(async () => {
      const result = await action(rental.id);
      if (result.status === "success") {
        toast.success(result.message ?? "Đã cập nhật.");
        router.refresh();
      } else {
        toast.error(result.message ?? "Không thể thực hiện thao tác.");
      }
    });
  }

  const [filesOpen, setFilesOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const files = (
    <RentalFilesSheet rentalId={rental.id} code={rental.code} open={filesOpen} onOpenChange={setFilesOpen} hideTrigger />
  );
  if (rental.status === "reserved") {
    return (
      <div className="flex items-center justify-end gap-1">
        <Button size="sm" disabled={pending} onClick={() => run(checkOutEquipmentRentalAction)}>
          Giao thiết bị
        </Button>
        <RowMenu
          items={[
            { label: "Hồ sơ & tệp", onSelect: () => setFilesOpen(true) },
            { label: "Hủy đơn", destructive: true, disabled: pending, onSelect: () => run(cancelEquipmentRentalAction) },
          ]}
        />
        {files}
      </div>
    );
  }
  if (rental.status === "checked_out") {
    return (
      <div className="flex items-center justify-end gap-1">
        <Button size="sm" onClick={() => setReturnOpen(true)}>
          Nhận lại
        </Button>
        <RowMenu items={[{ label: "Hồ sơ & tệp", onSelect: () => setFilesOpen(true) }]} />
        <ReturnSheet rental={rental} open={returnOpen} onOpenChange={setReturnOpen} hideTrigger />
        {files}
      </div>
    );
  }
  return (
    <div className="flex justify-end">
      <RowMenu items={[{ label: "Hồ sơ & tệp", onSelect: () => setFilesOpen(true) }]} />
      {files}
    </div>
  );
}
