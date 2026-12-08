"use client";

import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from "@/lib/finance/constants";
import { useActionState, useCallback, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  completeMaintenanceAction,
  createEquipmentBundleAction,
  createMaintenanceAction,
  deleteEquipmentBundleAction,
} from "@/lib/actions/equipment-rental-actions";
import { initialActionState, type ActionState } from "@/lib/actions/action-state";
import { MAINTENANCE_KINDS } from "@/lib/equipment-rental-pricing";
import type { EquipmentItem } from "@/lib/services/equipment-service";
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

type FileKind = "photo_out" | "photo_in" | "cccd_front" | "cccd_back";
type RentalFile = { id: string; kind: FileKind };

const FILE_SECTIONS: { kind: FileKind; label: string; identity: boolean }[] = [
  { kind: "photo_out", label: "Ảnh lúc giao", identity: false },
  { kind: "photo_in", label: "Ảnh lúc nhận lại", identity: false },
  { kind: "cccd_front", label: "CCCD mặt trước", identity: true },
  { kind: "cccd_back", label: "CCCD mặt sau", identity: true },
];

export function EquipmentBundleCreateSheet({
  branches,
  defaultBranchId,
  equipment,
}: {
  branches: { id: string; name: string }[];
  defaultBranchId: string | null;
  equipment: EquipmentItem[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [branchId, setBranchId] = useState(
    branches.find((branch) => branch.id === defaultBranchId)?.id ?? branches[0]?.id ?? "",
  );
  const [name, setName] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [state, formAction] = useActionState(
    async (previousState: ActionState, formData: FormData) => {
      const result = await createEquipmentBundleAction(previousState, formData);
      if (result.status === "success") {
        toast.success(result.message ?? "Đã tạo combo.");
        setOpen(false);
        setName("");
        setSelected([]);
        router.refresh();
      }
      return result;
    },
    initialActionState,
  );
  const options = equipment.filter(
    (item) => item.branchId === branchId && item.status !== "retired",
  );
  const rate = options
    .filter((item) => selected.includes(item.id))
    .reduce((sum, item) => sum + item.dailyRate, 0);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tạo combo
        </Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Tạo Combo Kit</SheetTitle>
          <SheetDescription>
            Gom các thiết bị hay thuê cùng nhau; khi tạo đơn chỉ cần bấm một lần để chọn cả bộ.
          </SheetDescription>
        </SheetHeader>
        <form action={formAction} className="space-y-4" noValidate>
          {state.status === "error" && state.message ? (
            <Alert tone="danger">{state.message}</Alert>
          ) : null}
          <div>
            <Label htmlFor="bundle-name">Tên combo</Label>
            <Input
              id="bundle-name"
              name="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={120}
              className="mt-1.5"
              required
            />
          </div>
          {branches.length > 1 ? (
            <div>
              <Label htmlFor="bundle-branch">Chi nhánh</Label>
              <Select
                id="bundle-branch"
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
          <fieldset>
            <legend className="text-sm font-medium text-foreground">Thiết bị trong combo</legend>
            <ul className="mt-2 max-h-72 space-y-1.5 overflow-y-auto rounded-lg border border-border p-2">
              {options.map((item) => (
                <li key={item.id}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
                    <input
                      type="checkbox"
                      name="equipmentIds"
                      value={item.id}
                      checked={selected.includes(item.id)}
                      onChange={(event) =>
                        setSelected((current) =>
                          event.target.checked
                            ? [...current, item.id]
                            : current.filter((id) => id !== item.id),
                        )
                      }
                      className="h-4 w-4"
                    />
                    <span className="min-w-0 flex-1 truncate">{item.name}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {formatVnd(item.dailyRate)}/ngày
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-muted-foreground" aria-live="polite">
              {selected.length} thiết bị · {formatVnd(rate)}/ngày
            </p>
          </fieldset>
          <div>
            <Label htmlFor="bundle-notes">Ghi chú</Label>
            <Input id="bundle-notes" name="notes" maxLength={500} className="mt-1.5" />
          </div>
          <SheetFooter>
            <SheetClose asChild>
              <Button type="button" variant="ghost">
                Hủy
              </Button>
            </SheetClose>
            <SubmitButton pendingLabel="Đang tạo...">Tạo combo</SubmitButton>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export function RentalHouseRowButton({
  id,
  action,
  label,
  variant = "outline",
}: {
  id: string;
  action: "deleteBundle" | "completeMaintenance";
  label: string;
  variant?: "outline" | "ghost";
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      size="sm"
      variant={variant}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result =
            action === "deleteBundle"
              ? await deleteEquipmentBundleAction(id)
              : await completeMaintenanceAction(id);
          if (result.status === "success") {
            toast.success(result.message ?? "Đã cập nhật.");
            router.refresh();
          } else {
            toast.error(result.message ?? "Không thể thực hiện thao tác.");
          }
        })
      }
    >
      {label}
    </Button>
  );
}

export function MaintenanceCreateSheet({
  equipment,
  canRecordExpense,
}: {
  equipment: EquipmentItem[];
  canRecordExpense: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [state, formAction] = useActionState(
    async (previousState: ActionState, formData: FormData) => {
      const result = await createMaintenanceAction(previousState, formData);
      if (result.status === "success") {
        toast.success(result.message ?? "Đã tạo phiếu bảo trì.");
        setOpen(false);
        setFormKey((key) => key + 1);
        router.refresh();
      }
      return result;
    },
    initialActionState,
  );

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button disabled={equipment.length === 0}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tạo phiếu bảo trì
        </Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Tạo phiếu bảo trì</SheetTitle>
          <SheetDescription>
            Ghi lại sửa chữa, vệ sinh, cân chỉnh; có thể khóa thiết bị để không nhận đơn mới.
          </SheetDescription>
        </SheetHeader>
        <form key={formKey} action={formAction} className="space-y-4" noValidate>
          {state.status === "error" && state.message ? (
            <Alert tone="danger">{state.message}</Alert>
          ) : null}
          <div>
            <Label htmlFor="maintenance-equipment">Thiết bị</Label>
            <Select id="maintenance-equipment" name="equipmentId" className="mt-1.5">
              {equipment.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {item.serialNumber}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="maintenance-kind">Loại</Label>
            <Select id="maintenance-kind" name="kind" className="mt-1.5">
              {MAINTENANCE_KINDS.map((kind) => (
                <option key={kind.key} value={kind.key}>
                  {kind.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="maintenance-description">Mô tả</Label>
            <Input
              id="maintenance-description"
              name="description"
              maxLength={500}
              className="mt-1.5"
              required
            />
          </div>
          <div>
            <Label htmlFor="maintenance-cost">Chi phí (đ)</Label>
            <Input
              id="maintenance-cost"
              name="cost"
              type="number"
              min={0}
              step={1000}
              inputMode="numeric"
              defaultValue="0"
              className="mt-1.5"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="lockEquipment" defaultChecked className="h-4 w-4" />
            Khóa thiết bị (chuyển sang Bảo trì) cho tới khi hoàn tất
          </label>
          {canRecordExpense ? (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="recordExpense" className="h-4 w-4" />
              Ghi chi phí vào sổ quỹ
            </label>
          ) : null}
          {canRecordExpense ? (
            <div>
              <Label htmlFor="maintenance-method">Hình thức chi (khi ghi sổ quỹ)</Label>
              <select
                id="maintenance-method"
                name="expenseMethod"
                defaultValue="cash"
                className="mt-1.5 h-10 w-full rounded-md border border-border bg-surface px-3 text-sm"
              >
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {PAYMENT_METHOD_LABELS[method]}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <SheetFooter>
            <SheetClose asChild>
              <Button type="button" variant="ghost">
                Hủy
              </Button>
            </SheetClose>
            <SubmitButton pendingLabel="Đang lưu...">Tạo phiếu</SubmitButton>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export function RentalFilesSheet({
  rentalId,
  code,
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
}: {
  rentalId: string;
  code: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const [files, setFiles] = useState<RentalFile[] | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch(`/api/equipment-rentals/${rentalId}/files`);
    if (!response.ok) {
      toast.error("Không tải được hồ sơ đơn thuê.");
      return;
    }
    const data = (await response.json()) as { files: RentalFile[] };
    setFiles(data.files);
  }, [rentalId]);

  function changeOpen(next: boolean) {
    setOpen(next);
    if (next) void load();
  }

  async function upload(kind: FileKind, list: FileList | null) {
    if (!list || list.length === 0) return;
    setBusy(true);
    try {
      for (const file of Array.from(list)) {
        const body = new FormData();
        body.set("kind", kind);
        body.set("file", file);
        const response = await fetch(`/api/equipment-rentals/${rentalId}/files`, {
          method: "POST",
          body,
        });
        if (!response.ok) {
          const data = (await response.json().catch(() => null)) as { error?: string } | null;
          toast.error(data?.error ?? "Không tải được ảnh lên.");
          break;
        }
      }
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function remove(fileId: string) {
    setBusy(true);
    try {
      const response = await fetch(`/api/equipment-rentals/files/${fileId}`, { method: "DELETE" });
      if (!response.ok) toast.error("Không xóa được ảnh.");
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={changeOpen}>
      {hideTrigger ? null : (
      <SheetTrigger asChild>
        <Button size="sm" variant="outline">
          Hồ sơ
        </Button>
      </SheetTrigger>
      )}
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Hồ sơ giao nhận · {code}</SheetTitle>
          <SheetDescription>
            Ảnh tình trạng thiết bị lúc giao, lúc nhận lại và CCCD khách để lại. Ảnh JPG, PNG hoặc
            WebP, tối đa 8MB.
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-5">
          {FILE_SECTIONS.map((section) => {
            const items = (files ?? []).filter((file) => file.kind === section.kind);
            return (
              <section key={section.kind}>
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-medium text-foreground">{section.label}</h3>
                  <label className="cursor-pointer text-sm text-primary hover:underline">
                    {section.identity && items.length > 0 ? "Thay ảnh" : "Thêm ảnh"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple={!section.identity}
                      disabled={busy}
                      className="sr-only"
                      onChange={(event) => {
                        void upload(section.kind, event.target.files);
                        event.target.value = "";
                      }}
                    />
                  </label>
                </div>
                {files === null ? (
                  <p className="mt-2 text-sm text-muted-foreground">Đang tải...</p>
                ) : items.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">Chưa có ảnh.</p>
                ) : (
                  <ul className="mt-2 grid grid-cols-3 gap-2">
                    {items.map((file) => (
                      <li key={file.id} className="relative">
                        <a
                          href={`/api/equipment-rentals/files/${file.id}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {/* Private, per-request image: next/image optimisation would cache it. */}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={`/api/equipment-rentals/files/${file.id}`}
                            alt={section.label}
                            className="aspect-square w-full rounded-lg border border-border object-cover"
                          />
                        </a>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void remove(file.id)}
                          aria-label={`Xóa ${section.label}`}
                          className="absolute right-1 top-1 rounded-full bg-surface/90 p-1 text-[var(--danger)] shadow"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      </SheetContent>
    </Sheet>
  );
}
