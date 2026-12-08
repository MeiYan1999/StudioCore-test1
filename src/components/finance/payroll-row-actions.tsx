"use client";

import { useState } from "react";
import { RowMenu, type RowMenuItem } from "@/components/shared/row-menu";
import { PayrollEditSheet, PayrollStatusAction } from "@/components/finance/payroll-controls";
import { copyPayslipZalo, type PayrollExportRow } from "@/components/finance/payroll-export-controls";

type EditProps = React.ComponentProps<typeof PayrollEditSheet>;

export function PayrollRowActions({
  payroll,
  status,
  exportRow,
  canManage,
}: {
  payroll: EditProps["payroll"];
  status: string;
  exportRow: PayrollExportRow;
  canManage: boolean;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const items: RowMenuItem[] = [
    { label: "Sao chép phiếu lương gửi Zalo", onSelect: () => void copyPayslipZalo(exportRow) },
    ...(canManage && status === "draft" ? [{ label: "Sửa bảng lương", onSelect: () => setEditOpen(true) }] : []),
  ];
  return (
    <div className="flex items-center justify-end gap-1">
      {canManage ? <PayrollStatusAction payrollId={payroll.id} status={status} /> : null}
      <RowMenu items={items} />
      {canManage && status === "draft" ? (
        <PayrollEditSheet payroll={payroll} open={editOpen} onOpenChange={setEditOpen} hideTrigger />
      ) : null}
    </div>
  );
}
