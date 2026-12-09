"use client";

import { useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatVnd } from "@/lib/utils";

export type PayrollExportRow = {
  staffCode: string;
  staffName: string;
  roleLabel: string;
  period: string;
  baseSalary: number;
  workDays: number;
  commissionAmount: number;
  bonus: number;
  deduction: number;
  net: number;
  statusLabel: string;
};

function escapeCsvCell(value: string | number): string {
  let str = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function PayrollCsvExportButton({
  period,
  rows,
}: {
  period: string;
  rows: PayrollExportRow[];
}) {
  function handleExport() {
    if (rows.length === 0) {
      toast.error("Chưa có dữ liệu bảng lương để xuất.");
      return;
    }
    const headers = [
      "Mã NV",
      "Họ tên",
      "Vai trò",
      "Kỳ lương",
      "Lương cơ bản",
      "Ngày công",
      "Hoa hồng",
      "Thưởng",
      "Khấu trừ",
      "Thực nhận",
      "Trạng thái",
    ];
    const lines = [
      headers.map(escapeCsvCell).join(","),
      ...rows.map((r) =>
        [
          r.staffCode,
          r.staffName,
          r.roleLabel,
          r.period,
          r.baseSalary,
          r.workDays,
          r.commissionAmount,
          r.bonus,
          r.deduction,
          r.net,
          r.statusLabel,
        ]
          .map(escapeCsvCell)
          .join(","),
      ),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `bang-luong-${period}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success(`Đã xuất bảng lương kỳ ${period}.`);
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={handleExport}>
      <Download className="h-4 w-4" aria-hidden="true" />
      Xuất CSV
    </Button>
  );
}

export async function copyPayslipZalo(row: PayrollExportRow): Promise<boolean> {
  const text = [
      `PHIẾU LƯƠNG KỲ ${row.period}`,
      `Nhân sự: ${row.staffName} (${row.staffCode} · ${row.roleLabel})`,
      `- Lương cơ bản: ${formatVnd(row.baseSalary)}`,
      `- Ngày công: ${row.workDays} ngày`,
      `- Hoa hồng: ${formatVnd(row.commissionAmount)}`,
      `- Thưởng: +${formatVnd(row.bonus)}`,
      `- Khấu trừ: -${formatVnd(row.deduction)}`,
      `=> THỰC NHẬN: ${formatVnd(row.net)} (${row.statusLabel})`,
    ].join("\n");
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`Đã sao chép phiếu lương của ${row.staffName} để gửi Zalo.`);
    return true;
  } catch {
    toast.error("Không thể sao chép vào clipboard.");
    return false;
  }
}

export function CopyPayslipZaloButton({ row }: { row: PayrollExportRow }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    if (await copyPayslipZalo(row)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={handleCopy}
      title="Sao chép phiếu lương gửi Zalo"
      aria-label={`Sao chép phiếu lương ${row.staffName}`}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-[var(--pill-positive-fg)]" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      Zalo
    </Button>
  );
}
