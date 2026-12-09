"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, RotateCcw, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { SubmitButton } from "@/components/shared/submit-button";
import { initialActionState } from "@/lib/actions/action-state";
import {
  createExpenseAction,
  createTransactionAction,
  recordRefundAction,
  reconcileSepayAction,
  saveBudgetAction,
} from "@/lib/actions/finance-actions";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  TRANSACTION_CATEGORIES,
  TRANSACTION_CATEGORY_LABELS,
} from "@/lib/finance/constants";
import { formatDateTime, formatVnd, newRequestId } from "@/lib/utils";

type BranchOption = { id: string; name: string };
type OrderOption = {
  id: string;
  code: string;
  customerName: string;
  paid: number;
  remaining: number;
  receipts: { id: string; reference: string | null; paidAt: Date; available: number }[];
};

export function TransactionSheet({
  branches,
  defaultBranchId,
}: {
  branches: BranchOption[];
  defaultBranchId: string;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const [state, formAction] = useActionState(
    async (previousState: typeof initialActionState, formData: FormData) => {
      const result = await createTransactionAction(previousState, formData);
      if (result.status === "success") {
        toast.success(result.message ?? "Đã ghi giao dịch.");
        setOpen(false);
        router.refresh();
      }
      return result;
    },
    initialActionState,
  );

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm">
          <Plus className="h-4 w-4" aria-hidden />
          Ghi giao dịch
        </Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Ghi giao dịch sổ quỹ</SheetTitle>
          <SheetDescription>
            Giao dịch thủ công có audit; thanh toán đơn tự sinh giao dịch thu.
          </SheetDescription>
        </SheetHeader>
        <form action={formAction} className="space-y-4">
          {state.status === "error" ? <Alert tone="danger">{state.message}</Alert> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <h3 className="pt-1 text-sm font-semibold text-foreground sm:col-span-2">Khoản thu chi</h3>
            <div>
              <Label htmlFor="tx-type">Loại</Label>
              <Select id="tx-type" name="type" defaultValue="income" className="mt-1.5">
                <option value="income">Thu</option>
                <option value="expense">Chi</option>
                <option value="refund">Hoàn tiền</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="tx-branch">Chi nhánh</Label>
              <Select
                id="tx-branch"
                name="branchId"
                defaultValue={defaultBranchId}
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
              <Label htmlFor="tx-category">Danh mục</Label>
              <Select id="tx-category" name="category" defaultValue="other" className="mt-1.5">
                {TRANSACTION_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {TRANSACTION_CATEGORY_LABELS[category] ?? category}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="tx-method">Phương thức</Label>
              <Select id="tx-method" name="method" defaultValue="cash" className="mt-1.5">
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {PAYMENT_METHOD_LABELS[method]}
                  </option>
                ))}
              </Select>
            </div>
            <h3 className="pt-1 text-sm font-semibold text-foreground sm:col-span-2">Số tiền & thời điểm</h3>
            <div>
              <Label htmlFor="tx-amount">Số tiền (VND)</Label>
              <Input
                id="tx-amount"
                name="amount"
                type="number"
                min={1}
                step={1}
                className="mt-1.5"
                required
              />
            </div>
            <div>
              <Label htmlFor="tx-occurred">Thời điểm</Label>
              <Input
                id="tx-occurred"
                name="occurredAt"
                type="datetime-local"
                className="mt-1.5"
              />
            </div>
          </div>
          <h3 className="pt-1 text-sm font-semibold text-foreground sm:col-span-2">Diễn giải</h3>
          <div>
            <Label htmlFor="tx-description">Diễn giải</Label>
            <Textarea id="tx-description" name="description" rows={3} className="mt-1.5" />
          </div>
          <div>
            <Label htmlFor="tx-reference">Mã tham chiếu</Label>
            <Input id="tx-reference" name="reference" className="mt-1.5" maxLength={200} />
          </div>
          <div className="flex justify-end">
            <SubmitButton pendingLabel="Đang lưu...">Lưu giao dịch</SubmitButton>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export function ExpenseSheet({
  branches,
  defaultBranchId,
}: {
  branches: BranchOption[];
  defaultBranchId: string;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const [state, formAction] = useActionState(
    async (previousState: typeof initialActionState, formData: FormData) => {
      const result = await createExpenseAction(previousState, formData);
      if (result.status === "success") {
        toast.success(result.message ?? "Đã ghi khoản chi.");
        setOpen(false);
        router.refresh();
      }
      return result;
    },
    initialActionState,
  );
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm">
          <Wallet className="h-4 w-4" aria-hidden />
          Ghi khoản chi
        </Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Ghi khoản chi</SheetTitle>
          <SheetDescription>
            Khoản chi được lưu vào expenses và sinh giao dịch chi tương ứng.
          </SheetDescription>
        </SheetHeader>
        <form action={formAction} className="space-y-4">
          {state.status === "error" ? <Alert tone="danger">{state.message}</Alert> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <h3 className="pt-1 text-sm font-semibold text-foreground sm:col-span-2">Khoản chi</h3>
            <div>
              <Label htmlFor="expense-branch">Chi nhánh</Label>
              <Select
                id="expense-branch"
                name="branchId"
                defaultValue={defaultBranchId}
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
              <Label htmlFor="expense-category">Danh mục</Label>
              <Select id="expense-category" name="category" defaultValue="other" className="mt-1.5">
                {EXPENSE_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {EXPENSE_CATEGORY_LABELS[category] ?? category}
                  </option>
                ))}
              </Select>
            </div>
            <h3 className="pt-1 text-sm font-semibold text-foreground sm:col-span-2">Số tiền & thời điểm</h3>
            <div>
              <Label htmlFor="expense-amount">Số tiền (VND)</Label>
              <Input
                id="expense-amount"
                name="amount"
                type="number"
                min={1}
                step={1}
                className="mt-1.5"
                required
              />
            </div>
            <div>
              <Label htmlFor="expense-method">Phương thức</Label>
              <Select id="expense-method" name="method" defaultValue="cash" className="mt-1.5">
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {PAYMENT_METHOD_LABELS[method]}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="expense-vendor">Nhà cung cấp</Label>
              <Input id="expense-vendor" name="vendor" className="mt-1.5" />
            </div>
            <div>
              <Label htmlFor="expense-occurred">Thời điểm</Label>
              <Input id="expense-occurred" name="occurredAt" type="datetime-local" className="mt-1.5" />
            </div>
          </div>
          <h3 className="pt-1 text-sm font-semibold text-foreground sm:col-span-2">Ghi chú</h3>
          <div>
            <Label htmlFor="expense-description">Diễn giải</Label>
            <Textarea id="expense-description" name="description" rows={3} className="mt-1.5" />
          </div>
          <div className="flex justify-end">
            <SubmitButton pendingLabel="Đang lưu...">Lưu khoản chi</SubmitButton>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export function BudgetSheet({
  branches,
  defaultBranchId,
  period,
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
}: {
  branches: BranchOption[];
  defaultBranchId: string;
  period: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const router = useRouter();
  const [state, formAction] = useActionState(
    async (previousState: typeof initialActionState, formData: FormData) => {
      const result = await saveBudgetAction(previousState, formData);
      if (result.status === "success") {
        toast.success(result.message ?? "Đã lưu ngân sách.");
        setOpen(false);
        router.refresh();
      }
      return result;
    },
    initialActionState,
  );
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      {hideTrigger ? null : (
        <SheetTrigger asChild>
          <Button variant="outline" size="sm">
            <Plus className="h-4 w-4" aria-hidden />
            Ngân sách
          </Button>
        </SheetTrigger>
      )}
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Thiết lập ngân sách</SheetTitle>
          <SheetDescription>
            Ngân sách theo danh mục/kỳ; so sánh với giao dịch chi thực tế.
          </SheetDescription>
        </SheetHeader>
        <form action={formAction} className="space-y-4">
          {state.status === "error" ? <Alert tone="danger">{state.message}</Alert> : null}
          <div>
            <Label htmlFor="budget-branch">Chi nhánh</Label>
            <Select id="budget-branch" name="branchId" defaultValue={defaultBranchId} className="mt-1.5">
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="budget-category">Danh mục</Label>
              <Select id="budget-category" name="category" defaultValue="marketing" className="mt-1.5">
                {EXPENSE_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {EXPENSE_CATEGORY_LABELS[category] ?? category}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="budget-period">Kỳ</Label>
              <Input id="budget-period" name="period" type="month" defaultValue={period} className="mt-1.5" />
            </div>
          </div>
          <div>
            <Label htmlFor="budget-amount">Ngân sách (VND)</Label>
            <Input id="budget-amount" name="amount" type="number" min={0} step={1} className="mt-1.5" />
          </div>
          <div>
            <Label htmlFor="budget-notes">Ghi chú</Label>
            <Textarea id="budget-notes" name="notes" rows={2} className="mt-1.5" />
          </div>
          <div className="flex justify-end">
            <SubmitButton pendingLabel="Đang lưu...">Lưu ngân sách</SubmitButton>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export function RefundSheet({
  orders,
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
}: {
  orders: OrderOption[];
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const [requestId, setRequestId] = useState("");
  const [orderId, setOrderId] = useState(orders[0]?.id ?? "");
  const [sourceId, setSourceId] = useState("");
  const [amount, setAmount] = useState("");
  const router = useRouter();
  const [state, formAction] = useActionState(
    async (previousState: typeof initialActionState, formData: FormData) => {
      const result = await recordRefundAction(previousState, formData);
      if (result.status === "success") {
        toast.success(result.message ?? "Đã hoàn tiền.");
        setOpen(false);
        router.refresh();
      }
      return result;
    },
    initialActionState,
  );
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setRequestId(newRequestId());
  }
  const selected = orders.find((order) => order.id === orderId);
  const receipt = selected?.receipts.find(item => item.id === sourceId);
  const available = Math.min(selected?.paid ?? 0, receipt?.available ?? 0);
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (next) setRequestId(newRequestId());
        setOpen(next);
      }}
    >
      {hideTrigger ? null : (
        <SheetTrigger asChild>
          <Button variant="outline" size="sm">
            <RotateCcw className="h-4 w-4" aria-hidden />
            Hoàn tiền
          </Button>
        </SheetTrigger>
      )}
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Hoàn tiền đơn hàng</SheetTitle>
          <SheetDescription>
            Chọn khoản thu gốc và nhập số tiền thực hoàn cho khách.
          </SheetDescription>
        </SheetHeader>
        <form action={formAction} className="space-y-4">
          <input type="hidden" name="requestId" value={requestId} />
          {state.status === "error" ? <Alert tone="danger">{state.message}</Alert> : null}
          <h3 className="pt-1 text-sm font-semibold text-foreground sm:col-span-2">Khoản hoàn</h3>
          <div>
            <Label htmlFor="refund-order">Đơn hàng</Label>
            <Select
              id="refund-order"
              name="orderId"
              value={orderId}
              onChange={(event) => {
                setOrderId(event.target.value);
                setSourceId("");
                setAmount("");
              }}
              className="mt-1.5"
            >
              {orders.map((order) => (
                <option key={order.id} value={order.id}>
                  {order.code} · {order.customerName} · đã thu {formatVnd(order.paid)}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="refund-source">Khoản thu gốc</Label>
            <Select id="refund-source" name="sourcePaymentId" value={sourceId} required
              onChange={event => { setSourceId(event.target.value); setAmount(""); }}>
              <option value="">Chọn khoản thu</option>
              {selected?.receipts.map(item => (
                <option key={item.id} value={item.id}>
                  {formatDateTime(item.paidAt)} · {item.reference || item.id} · {formatVnd(item.available)}
                </option>
              ))}
            </Select>
          </div>
          <h3 className="pt-1 text-sm font-semibold text-foreground sm:col-span-2">Số tiền</h3>
          <div>
            <Label htmlFor="refund-amount">Số tiền hoàn</Label>
            <Input
              id="refund-amount"
              name="amount"
              type="number"
              min={1}
              required
              max={available}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              className="mt-1.5"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Tối đa {formatVnd(available)}.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="refund-method">Phương thức</Label>
              <Select id="refund-method" name="method" defaultValue="bank_transfer" className="mt-1.5">
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {PAYMENT_METHOD_LABELS[method]}
                  </option>
                ))}
              </Select>
            </div>
            <h3 className="pt-1 text-sm font-semibold text-foreground sm:col-span-2">Lý do</h3>
            <div>
              <Label htmlFor="refund-reason">Lý do</Label>
              <Input id="refund-reason" name="reason" required className="mt-1.5" />
            </div>
          </div>
          <div className="flex justify-end">
            <SubmitButton pendingLabel="Đang lưu...">Xác nhận hoàn tiền</SubmitButton>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export function MatchSepayForm({ transactionId }: { transactionId: string }) {
  const [state, action] = useActionState(reconcileSepayAction, initialActionState);
  return <form action={action} className="mt-2 space-y-1">
    <input type="hidden" name="transactionId" value={transactionId} />
    <Input name="code" aria-label="Mã đơn cần khớp" placeholder="Mã đơn" required />
    <SubmitButton pendingLabel="Đang khớp…">Khớp khoản thu</SubmitButton>
    {state.status === "error" && <Alert tone="danger">{state.message}</Alert>}
  </form>;
}
