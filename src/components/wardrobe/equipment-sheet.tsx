"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import {
  createEquipmentAction,
  updateEquipmentAction,
} from "@/lib/actions/wardrobe-actions";
import { initialActionState } from "@/lib/actions/action-state";
import { EQUIPMENT_STATUSES } from "@/lib/wardrobe/constants";
import {
  EQUIPMENT_CATEGORY_OPTIONS,
  normalizeEquipmentCategory,
} from "@/lib/equipment-rental-pricing";
import type { EquipmentItem } from "@/lib/services/equipment-service";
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

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1 text-xs text-[var(--danger)]">
      {message}
    </p>
  );
}

export function EquipmentSheet({
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
  equipment,
  branches,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
  equipment?: EquipmentItem;
  branches: { id: string; name: string }[];
}) {
  const isEdit = Boolean(equipment);
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const router = useRouter();
  const [state, formAction] = useActionState(
    async (previousState: typeof initialActionState, formData: FormData) => {
      const result = isEdit
        ? await updateEquipmentAction(previousState, formData)
        : await createEquipmentAction(previousState, formData);
      if (result.status === "success") {
        toast.success(result.message ?? "Đã lưu thiết bị.");
        setOpen(false);
        router.refresh();
      }
      return result;
    },
    initialActionState,
  );

  const values = state.values;
  const defaultBranchId = equipment?.branchId ?? branches[0]?.id ?? "";

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      {hideTrigger ? null : (
      <SheetTrigger asChild>
        <Button variant={isEdit ? "outline" : "primary"} size={isEdit ? "sm" : "default"}>
          {isEdit ? (
            "Sửa"
          ) : (
            <>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Thêm thiết bị
            </>
          )}
        </Button>
      </SheetTrigger>
      )}
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{isEdit ? "Sửa thiết bị" : "Thêm thiết bị"}</SheetTitle>
          <SheetDescription>
            Quản lý máy ảnh, ống kính, đèn và phụ kiện theo chi nhánh.
          </SheetDescription>
        </SheetHeader>
        <form action={formAction} className="space-y-4" noValidate>
          {equipment ? <input type="hidden" name="equipmentId" value={equipment.id} /> : null}
          {state.status === "error" && state.message ? (
            <Alert tone="danger">{state.message}</Alert>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <h3 className="pt-1 text-sm font-semibold text-foreground sm:col-span-2">Nhận diện</h3>
            <div className="sm:col-span-2">
              <Label htmlFor="equipment-name">Tên thiết bị</Label>
              <Input
                id="equipment-name"
                name="name"
                defaultValue={values?.name ?? equipment?.name ?? ""}
                className="mt-1.5"
                required
              />
              <FieldError id="equipment-name-error" message={state.fieldErrors?.name} />
            </div>
            <div>
              <Label htmlFor="equipment-serial">Serial</Label>
              <Input
                id="equipment-serial"
                name="serialNumber"
                defaultValue={values?.serialNumber ?? equipment?.serialNumber ?? ""}
                className="mt-1.5"
                required
              />
              <FieldError id="equipment-serial-error" message={state.fieldErrors?.serialNumber} />
            </div>
            <div>
              <Label htmlFor="equipment-category">Danh mục</Label>
              <Select
                id="equipment-category"
                name="category"
                defaultValue={
                  values?.category ??
                  (equipment ? normalizeEquipmentCategory(equipment.category) : "body")
                }
                className="mt-1.5"
              >
                {EQUIPMENT_CATEGORY_OPTIONS.map((category) => (
                  <option key={category.key} value={category.key}>
                    {category.label}
                  </option>
                ))}
              </Select>
            </div>
            <h3 className="pt-1 text-sm font-semibold text-foreground sm:col-span-2">Kho & tình trạng</h3>
            <div>
              <Label htmlFor="equipment-branch">Chi nhánh</Label>
              <Select
                id="equipment-branch"
                name="branchId"
                defaultValue={values?.branchId ?? defaultBranchId}
                className="mt-1.5"
              >
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="equipment-status">Trạng thái</Label>
              <Select
                id="equipment-status"
                name="status"
                defaultValue={values?.status ?? equipment?.status ?? "available"}
                className="mt-1.5"
              >
                {EQUIPMENT_STATUSES.map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </Select>
            </div>
            <h3 className="pt-1 text-sm font-semibold text-foreground sm:col-span-2">Giá thuê & cọc</h3>
            <div>
              <Label htmlFor="equipment-daily-rate">Giá thuê / ngày (đ)</Label>
              <Input
                id="equipment-daily-rate"
                name="dailyRate"
                type="number"
                min={0}
                step={1000}
                inputMode="numeric"
                defaultValue={values?.dailyRate ?? String(equipment?.dailyRate ?? 0)}
                className="mt-1.5"
              />
              <FieldError id="equipment-daily-rate-error" message={state.fieldErrors?.dailyRate} />
            </div>
            <div>
              <Label htmlFor="equipment-deposit-required">Tiền cọc yêu cầu (đ)</Label>
              <Input
                id="equipment-deposit-required"
                name="depositRequired"
                type="number"
                min={0}
                step={1000}
                inputMode="numeric"
                defaultValue={
                  values?.depositRequired ?? String(equipment?.depositRequired ?? 0)
                }
                className="mt-1.5"
              />
              <FieldError
                id="equipment-deposit-required-error"
                message={state.fieldErrors?.depositRequired}
              />
            </div>
            <div>
              <Label htmlFor="equipment-purchase-price">Giá mua (đ, để tính hoàn vốn)</Label>
              <Input
                id="equipment-purchase-price"
                name="purchasePrice"
                type="number"
                min={0}
                step={1000}
                inputMode="numeric"
                defaultValue={values?.purchasePrice ?? String(equipment?.purchasePrice ?? 0)}
                className="mt-1.5"
              />
              <FieldError
                id="equipment-purchase-price-error"
                message={state.fieldErrors?.purchasePrice}
              />
            </div>
            </div>
            <details className="rounded-lg border border-[var(--rule)] px-3 py-2">
              <summary className="cursor-pointer text-sm font-medium text-foreground">Thêm tuỳ chọn</summary>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <h3 className="text-sm font-semibold text-foreground sm:col-span-2">Phụ kiện & ghi chú</h3>
            <div className="sm:col-span-2">
              <Label htmlFor="equipment-accessories">Phụ kiện đi kèm</Label>
              <Input
                id="equipment-accessories"
                name="accessories"
                maxLength={500}
                placeholder="Pin, sạc, thẻ nhớ, túi..."
                defaultValue={values?.accessories ?? equipment?.accessories ?? ""}
                className="mt-1.5"
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="equipment-notes">Ghi chú</Label>
              <textarea
                id="equipment-notes"
                name="notes"
                rows={2}
                defaultValue={values?.notes ?? equipment?.notes ?? ""}
                className="mt-1.5 w-full rounded-lg border border-[var(--input-border)] bg-surface px-3 py-2 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
              />
            </div>
          </div>
            </details>

          <SheetFooter>
            <SheetClose asChild>
              <Button type="button" variant="ghost">
                Hủy
              </Button>
            </SheetClose>
            <SubmitButton pendingLabel="Đang lưu...">
              {isEdit ? "Lưu thay đổi" : "Thêm thiết bị"}
            </SubmitButton>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
