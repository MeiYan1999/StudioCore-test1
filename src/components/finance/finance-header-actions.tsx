"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { BudgetSheet, ExpenseSheet, RefundSheet, TransactionSheet } from "@/components/finance/finance-sheets";

type Branch = { id: string; name: string };
type RefundOrders = React.ComponentProps<typeof RefundSheet>["orders"];

/** Sổ quỹ header: one primary, one outlined, the rest in a "Thêm" menu whose sheets stay mounted outside it. */
export function FinanceHeaderActions({
  branches,
  defaultBranchId,
  period,
  orders,
  canManage,
  canManageFinance,
}: {
  branches: Branch[];
  defaultBranchId: string;
  period: string;
  orders: RefundOrders;
  canManage: boolean;
  canManageFinance: boolean;
}) {
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  return (
    <>
      {canManageFinance ? (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline">
            Thêm
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setBudgetOpen(true)}>Thiết lập ngân sách</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setRefundOpen(true)}>Hoàn tiền</DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/manage/finance?unmatched=1">Thu SePay chưa khớp</Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      ) : null}
      {canManage ? (
        <>
          <ExpenseSheet branches={branches} defaultBranchId={defaultBranchId} />
          <TransactionSheet branches={branches} defaultBranchId={defaultBranchId} />
        </>
      ) : null}
      {canManageFinance ? (
        <>
          <BudgetSheet branches={branches} defaultBranchId={defaultBranchId} period={period} open={budgetOpen} onOpenChange={setBudgetOpen} hideTrigger />
          <RefundSheet orders={orders} open={refundOpen} onOpenChange={setRefundOpen} hideTrigger />
        </>
      ) : null}
    </>
  );
}
