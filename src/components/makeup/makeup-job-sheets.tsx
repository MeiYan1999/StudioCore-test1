"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  cancelMakeupJobAction,
  completeMakeupJobAction,
  createMakeupJobAction,
} from "@/lib/actions/makeup-job-actions";
import {
  initialActionState,
  type ActionState,
} from "@/lib/actions/action-state";
import type {
  MakeupArtistOption,
  MakeupFeePreset,
  MakeupJobView,
} from "@/lib/services/makeup-job-service";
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

const textareaClass =
  "mt-1.5 w-full rounded-lg border border-[var(--input-border)] bg-surface px-3 py-2 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus)]";

export type MakeupCustomerOption = { id: string; name: string; phone: string };

type SessionDraft = {
  key: number;
  label: string;
  startAt: string;
  durationMinutes: string;
  location: string;
  artistId: string;
};

type FeeDraft = { key: number; label: string; amount: string };

const DURATIONS = [
  { value: "60", label: "1 giờ" },
  { value: "90", label: "1 giờ 30" },
  { value: "120", label: "2 giờ" },
  { value: "180", label: "3 giờ" },
  { value: "240", label: "4 giờ" },
];

function toAmount(value: string): number {
  const amount = Number(value);
  return Number.isInteger(amount) && amount >= 0 ? amount : 0;
}

export function MakeupJobCreateSheet({
  branches,
  defaultBranchId,
  customers,
  artists,
  feePresets,
  sessionLabels,
  defaultStartAt,
}: {
  branches: { id: string; name: string }[];
  defaultBranchId: string | null;
  customers: MakeupCustomerOption[];
  artists: MakeupArtistOption[];
  feePresets: MakeupFeePreset[];
  sessionLabels: string[];
  defaultStartAt: string;
}) {
  const router = useRouter();
  const initialBranchId =
    branches.find((branch) => branch.id === defaultBranchId)?.id ??
    branches[0]?.id ??
    "";
  const [nextKey, setNextKey] = useState(2);
  const newSession = (key: number, label: string): SessionDraft => ({
    key,
    label,
    startAt: defaultStartAt,
    durationMinutes: "120",
    location: "",
    artistId: "",
  });

  const [open, setOpen] = useState(false);
  const [branchId, setBranchId] = useState(initialBranchId);
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [basePrice, setBasePrice] = useState("0");
  const [deposit, setDeposit] = useState("0");
  const [notes, setNotes] = useState("");
  const [sessions, setSessions] = useState<SessionDraft[]>([
    newSession(1, sessionLabels[0] ?? "Buổi 1"),
  ]);
  const [fees, setFees] = useState<FeeDraft[]>([]);

  function reset() {
    setBranchId(initialBranchId);
    setCustomerId("");
    setCustomerName("");
    setCustomerPhone("");
    setBasePrice("0");
    setDeposit("0");
    setNotes("");
    setSessions([newSession(1, sessionLabels[0] ?? "Buổi 1")]);
    setFees([]);
    setNextKey(2);
  }

  const [state, formAction] = useActionState(
    async (previousState: ActionState, formData: FormData) => {
      const result = await createMakeupJobAction(previousState, formData);
      if (result.status === "success") {
        toast.success(result.message ?? "Đã tạo job makeup.");
        setOpen(false);
        reset();
        router.refresh();
      }
      return result;
    },
    initialActionState,
  );

  const branchArtists = artists.filter((artist) =>
    artist.branchIds.includes(branchId),
  );
  const feeTotal = fees.reduce((sum, fee) => sum + toAmount(fee.amount), 0);
  const total = toAmount(basePrice) + feeTotal;
  const balance = total - toAmount(deposit);

  function pickCustomer(id: string) {
    setCustomerId(id);
    const customer = customers.find((option) => option.id === id);
    setCustomerName(customer?.name ?? "");
    setCustomerPhone(customer?.phone ?? "");
  }

  function takeKey(): number {
    setNextKey((current) => current + 1);
    return nextKey;
  }

  function addSession() {
    const unused = sessionLabels.find(
      (label) => !sessions.some((session) => session.label === label),
    );
    const last = sessions[sessions.length - 1];
    setSessions((current) => [
      ...current,
      {
        ...newSession(takeKey(), unused ?? `Buổi ${current.length + 1}`),
        startAt: last?.startAt ?? defaultStartAt,
        location: last?.location ?? "",
        artistId: last?.artistId ?? "",
      },
    ]);
  }

  function patchSession(key: number, patch: Partial<SessionDraft>) {
    setSessions((current) =>
      current.map((session) =>
        session.key === key ? { ...session, ...patch } : session,
      ),
    );
  }

  function patchFee(key: number, patch: Partial<FeeDraft>) {
    setFees((current) =>
      current.map((fee) => (fee.key === key ? { ...fee, ...patch } : fee)),
    );
  }

  function addFee(preset?: MakeupFeePreset) {
    setFees((current) => [
      ...current,
      {
        key: takeKey(),
        label: preset?.label ?? "",
        amount: String(preset?.amount ?? 0),
      },
    ]);
  }

  const sessionsJson = JSON.stringify(
    sessions.map((session) => ({
      label: session.label,
      startAt: session.startAt,
      durationMinutes: Number(session.durationMinutes),
      location: session.location,
      artistId: session.artistId,
    })),
  );
  const feesJson = JSON.stringify(
    // Send what was typed so the server rejects a bad amount instead of saving it as 0.
    fees.map((fee) => ({
      label: fee.label,
      amount: fee.amount.trim() === "" ? 0 : Number(fee.amount),
    })),
  );
  const unusedPresets = feePresets.filter(
    (preset) => !fees.some((fee) => fee.label.trim() === preset.label),
  );

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tạo job
        </Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Tạo job makeup</SheetTitle>
          <SheetDescription>
            Một job có thể gồm nhiều buổi; hệ thống chặn trùng giờ của thợ và
            nhớ mức phụ phí lần trước.
          </SheetDescription>
        </SheetHeader>
        <form action={formAction} className="space-y-5" noValidate>
          {state.status === "error" && state.message ? (
            <Alert tone="danger">{state.message}</Alert>
          ) : null}
          <input type="hidden" name="sessions" value={sessionsJson} />
          <input type="hidden" name="fees" value={feesJson} />

          <h3 className="text-sm font-semibold text-foreground">Khách hàng</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            {customers.length > 0 ? (
              <div className="sm:col-span-2">
                <Label htmlFor="makeup-customer">Khách hàng có sẵn</Label>
                <Select
                  id="makeup-customer"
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
              <Label htmlFor="makeup-customer-name">Tên khách</Label>
              <Input
                id="makeup-customer-name"
                name="customerName"
                value={customerName}
                onChange={(event) => setCustomerName(event.target.value)}
                maxLength={150}
                className="mt-1.5"
                required
              />
            </div>
            <div>
              <Label htmlFor="makeup-customer-phone">Số điện thoại</Label>
              <Input
                id="makeup-customer-phone"
                name="customerPhone"
                value={customerPhone}
                onChange={(event) => setCustomerPhone(event.target.value)}
                maxLength={30}
                inputMode="tel"
                className="mt-1.5"
              />
            </div>
            {branches.length > 1 ? (
              <div className="sm:col-span-2">
                <Label htmlFor="makeup-branch">Chi nhánh</Label>
                <Select
                  id="makeup-branch"
                  name="branchId"
                  value={branchId}
                  onChange={(event) => {
                    setBranchId(event.target.value);
                    setSessions((current) =>
                      current.map((session) => ({ ...session, artistId: "" })),
                    );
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
            <legend className="text-sm font-medium text-foreground">
              Các buổi makeup
            </legend>
            <ul className="mt-2 space-y-3">
              {sessions.map((session, index) => (
                <li
                  key={session.key}
                  className="rounded-lg border border-border p-3"
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <Label htmlFor={`makeup-session-label-${session.key}`}>
                        Buổi {index + 1}
                      </Label>
                      <Input
                        id={`makeup-session-label-${session.key}`}
                        list="makeup-session-labels"
                        value={session.label}
                        onChange={(event) =>
                          patchSession(session.key, {
                            label: event.target.value,
                          })
                        }
                        maxLength={80}
                        placeholder="Đám hỏi, Rước dâu..."
                        className="mt-1.5"
                      />
                    </div>
                    <div>
                      <Label htmlFor={`makeup-session-start-${session.key}`}>
                        Giờ bắt đầu
                      </Label>
                      <Input
                        id={`makeup-session-start-${session.key}`}
                        type="datetime-local"
                        value={session.startAt}
                        onChange={(event) =>
                          patchSession(session.key, {
                            startAt: event.target.value,
                          })
                        }
                        className="mt-1.5"
                      />
                    </div>
                    <div>
                      <Label htmlFor={`makeup-session-duration-${session.key}`}>
                        Thời lượng
                      </Label>
                      <Select
                        id={`makeup-session-duration-${session.key}`}
                        value={session.durationMinutes}
                        onChange={(event) =>
                          patchSession(session.key, {
                            durationMinutes: event.target.value,
                          })
                        }
                        className="mt-1.5"
                      >
                        {DURATIONS.map((duration) => (
                          <option key={duration.value} value={duration.value}>
                            {duration.label}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor={`makeup-session-artist-${session.key}`}>
                        Thợ phụ trách
                      </Label>
                      <Select
                        id={`makeup-session-artist-${session.key}`}
                        value={session.artistId}
                        onChange={(event) =>
                          patchSession(session.key, {
                            artistId: event.target.value,
                          })
                        }
                        className="mt-1.5"
                      >
                        <option value="">Chưa phân công</option>
                        {branchArtists.map((artist) => (
                          <option key={artist.id} value={artist.id}>
                            {artist.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="sm:col-span-2">
                      <Label htmlFor={`makeup-session-location-${session.key}`}>
                        Địa điểm
                      </Label>
                      <Input
                        id={`makeup-session-location-${session.key}`}
                        value={session.location}
                        onChange={(event) =>
                          patchSession(session.key, {
                            location: event.target.value,
                          })
                        }
                        maxLength={200}
                        placeholder="Nhà cô dâu, nhà hàng..."
                        className="mt-1.5"
                      />
                    </div>
                  </div>
                  {sessions.length > 1 ? (
                    <div className="mt-2 flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setSessions((current) =>
                            current.filter((item) => item.key !== session.key),
                          )
                        }
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        Xóa buổi {index + 1}
                      </Button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
            <datalist id="makeup-session-labels">
              {sessionLabels.map((label) => (
                <option key={label} value={label} />
              ))}
            </datalist>
            {sessions.length < 10 ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="mt-3"
                onClick={addSession}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Thêm buổi
              </Button>
            ) : null}
          </fieldset>

          <h3 className="text-sm font-semibold text-foreground">Giá &amp; cọc</h3>
          <div>
            <Label htmlFor="makeup-base-price">Giá gói (đ)</Label>
            <Input
              id="makeup-base-price"
              name="basePrice"
              type="number"
              min={0}
              step={1000}
              inputMode="numeric"
              value={basePrice}
              onChange={(event) => setBasePrice(event.target.value)}
              className="mt-1.5"
            />
          </div>

          <fieldset>
            <legend className="text-sm font-medium text-foreground">
              Phụ phí
            </legend>
            {unusedPresets.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {unusedPresets.map((preset) => (
                  <Button
                    key={preset.label}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => addFee(preset)}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    {preset.label}
                    {preset.amount > 0 ? ` · ${formatVnd(preset.amount)}` : ""}
                  </Button>
                ))}
              </div>
            ) : null}
            {fees.length > 0 ? (
              <ul className="mt-3 space-y-2">
                {fees.map((fee, index) => (
                  <li key={fee.key} className="flex items-end gap-2">
                    <div className="min-w-0 flex-1">
                      <Label
                        htmlFor={`makeup-fee-label-${fee.key}`}
                        className="sr-only"
                      >
                        Tên phụ phí {index + 1}
                      </Label>
                      <Input
                        id={`makeup-fee-label-${fee.key}`}
                        value={fee.label}
                        onChange={(event) =>
                          patchFee(fee.key, { label: event.target.value })
                        }
                        maxLength={80}
                        placeholder="Tên phụ phí"
                      />
                    </div>
                    <div className="w-32">
                      <Label
                        htmlFor={`makeup-fee-amount-${fee.key}`}
                        className="sr-only"
                      >
                        Số tiền phụ phí {index + 1}
                      </Label>
                      <Input
                        id={`makeup-fee-amount-${fee.key}`}
                        type="number"
                        min={0}
                        step={1000}
                        inputMode="numeric"
                        value={fee.amount}
                        onChange={(event) =>
                          patchFee(fee.key, { amount: event.target.value })
                        }
                      />
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Xóa phụ phí ${fee.label || index + 1}`}
                      onClick={() =>
                        setFees((current) =>
                          current.filter((item) => item.key !== fee.key),
                        )
                      }
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="mt-2"
              onClick={() => addFee()}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Phụ phí khác
            </Button>
          </fieldset>

          <div>
            <Label htmlFor="makeup-deposit">Tiền cọc (đ)</Label>
            <Input
              id="makeup-deposit"
              name="deposit"
              type="number"
              min={0}
              step={1000}
              inputMode="numeric"
              value={deposit}
              onChange={(event) => setDeposit(event.target.value)}
              className="mt-1.5"
            />
          </div>

          <dl className="space-y-1 rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">
                Tổng tiền (gói + phụ phí)
              </dt>
              <dd className="font-semibold tabular-nums text-foreground">
                {formatVnd(total)}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Còn lại sau cọc</dt>
              <dd className="tabular-nums text-foreground">
                {formatVnd(Math.max(0, balance))}
              </dd>
            </div>
          </dl>
          <h3 className="text-sm font-semibold text-foreground">Ghi chú</h3>
          <div>
            <Label htmlFor="makeup-notes">Ghi chú</Label>
            <textarea
              id="makeup-notes"
              name="notes"
              rows={2}
              maxLength={1000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Tông makeup, kiểu tóc, lưu ý da..."
              className={textareaClass}
            />
          </div>

          <SheetFooter>
            <SheetClose asChild>
              <Button type="button" variant="ghost">
                Hủy
              </Button>
            </SheetClose>
            <SubmitButton pendingLabel="Đang tạo...">Lưu job</SubmitButton>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export function MakeupJobRowActions({ job }: { job: MakeupJobView }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function run(action: (jobId: string) => Promise<ActionState>) {
    startTransition(async () => {
      const result = await action(job.id);
      if (result.status === "success") {
        toast.success(result.message ?? "Đã cập nhật.");
        router.refresh();
      } else {
        toast.error(result.message ?? "Không thể thực hiện thao tác.");
      }
    });
  }

  if (job.status !== "booked") return null;
  return (
    <div className="flex justify-end gap-2">
      <Button
        size="sm"
        disabled={pending}
        onClick={() => run(completeMakeupJobAction)}
      >
        Hoàn thành
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={pending}
        onClick={() => run(cancelMakeupJobAction)}
      >
        Hủy job
      </Button>
    </div>
  );
}
