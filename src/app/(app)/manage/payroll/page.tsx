import Link from "next/link";
import { Award, Banknote, Lock, Users, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/shared/page-header";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { Money } from "@/components/shared/money";
import {
  GeneratePayrollButton,
  PayrollEditSheet,
  PayrollStatusAction,
} from "@/components/finance/payroll-controls";
import {
  CopyPayslipZaloButton,
  PayrollCsvExportButton,
  type PayrollExportRow,
} from "@/components/finance/payroll-export-controls";
import { hasPermission } from "@/lib/auth/permissions";
import { ROLE_LABELS, type Role } from "@/lib/auth/roles";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import {
  listPayrolls,
  payrollSources,
  type PayrollView,
} from "@/lib/services/commission-payroll-service";
import { formatVnd } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata = { title: "Bảng lương" };

const PAYROLL_STATUS_LABELS: Record<string, string> = {
  draft: "Nháp",
  pending: "Chờ duyệt",
  approved: "Đã duyệt",
  paid: "Đã chi trả",
};

function currentPeriod(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
}

export default async function PayrollPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "luong.xem")) {
    return (
      <ForbiddenState description="Chỉ chủ studio hoặc kế toán được xem bảng lương." />
    );
  }
  const params = await searchParams;
  const period = params.period || currentPeriod();
  const sources = payrollSources(getDb(), actor, period);
  const rows = listPayrolls(getDb(), actor, period);
  const canManage = hasPermission(actor.permissions, "luong.duyet");

  const totalNet = rows.reduce((sum, row) => sum + row.net, 0);
  const totalBase = rows.reduce((sum, row) => sum + row.baseSalary, 0);
  const totalCommissionAndBonus = rows.reduce(
    (sum, row) => sum + row.commissionAmount + row.bonus,
    0,
  );
  const totalWorkDays = rows.reduce((sum, row) => sum + row.workDays, 0);
  const paidCount = rows.filter((row) => row.status === "paid").length;
  const locked = rows.some((row) => row.status === "approved" || row.status === "paid");

  const exportRows: PayrollExportRow[] = rows.map((row) => ({
    staffCode: row.staffCode,
    staffName: row.staffName,
    roleLabel: ROLE_LABELS[row.role as Role] ?? row.role,
    period: row.period,
    baseSalary: row.baseSalary,
    workDays: row.workDays,
    commissionAmount: row.commissionAmount,
    bonus: row.bonus,
    deduction: row.deduction,
    net: row.net,
    statusLabel: PAYROLL_STATUS_LABELS[row.status] ?? row.status,
  }));

  const exportRowById = new Map(rows.map((row, idx) => [row.id, exportRows[idx]!]));

  const columns: DataTableColumn<PayrollView>[] = [
    {
      key: "staff",
      header: "Nhân sự",
      cell: (row) => (
        <div>
          <p className="font-medium">{row.staffName}</p>
          <p className="text-xs text-muted-foreground">
            {row.staffCode} · {ROLE_LABELS[row.role as Role] ?? row.role}
          </p>
        </div>
      ),
    },
    {
      key: "base",
      header: "Lương cơ bản",
      className: "text-right",
      cell: (row) => <Money value={row.baseSalary} />,
    },
    {
      key: "days",
      header: "Ngày công",
      className: "text-right",
      cell: (row) => (
        <details>
          <summary>{row.workDays}</summary>
          {sources.days
            .filter((r) => r.staffId === row.staffId)
            .map((r) => (
              <p key={r.id}>
                {r.at.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}
              </p>
            ))}
        </details>
      ),
    },
    {
      key: "commission",
      header: "Hoa hồng",
      className: "text-right",
      cell: (row) => (
        <details>
          <summary>
            <Money value={row.commissionAmount} />
          </summary>
          {sources.earned
            .filter((r) => r.payrollId === row.id)
            .map((r) => (
              <p key={r.orderId + r.role}>
                <Link href={"/manage/orders/" + r.orderId}>{r.code}</Link> ·{" "}
                {ROLE_LABELS[r.role as Role] ?? r.role} · {formatVnd(r.amount)}
              </p>
            ))}
        </details>
      ),
    },
    {
      key: "bonus",
      header: "Thưởng / khấu trừ",
      className: "text-right",
      cell: (row) => (
        <details className="text-xs text-muted-foreground">
          <summary>
            +{formatVnd(row.bonus)} / −{formatVnd(row.deduction)}
          </summary>
          {sources.bonuses
            .filter((b) => b.payrollId === row.id)
            .map((b, i) => (
              <p key={i}>
                {b.by} · {b.at.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })} ·{" "}
                {formatVnd(JSON.parse(b.detail).bonus)} thưởng
              </p>
            ))}
        </details>
      ),
    },
    {
      key: "net",
      header: "Thực nhận",
      className: "text-right",
      cell: (row) => <Money value={row.net} className="font-semibold" />,
    },
    {
      key: "status",
      header: "Trạng thái",
      cell: (row) => (
        <Badge
          tone={
            row.status === "paid"
              ? "success"
              : row.status === "approved"
                ? "info"
                : row.status === "pending"
                  ? "warning"
                  : "neutral"
          }
        >
          {PAYROLL_STATUS_LABELS[row.status] ?? row.status}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      cell: (row) => (
        <div className="flex flex-wrap items-center justify-end gap-1">
          <CopyPayslipZaloButton row={exportRowById.get(row.id)!} />
          {canManage ? (
            <>
              {row.status === "draft" ? (
                <PayrollEditSheet
                  payroll={{
                    id: row.id,
                    staffName: row.staffName,
                    period: row.period,
                    baseSalary: row.baseSalary,
                    commissionAmount: row.commissionAmount,
                    bonus: row.bonus,
                    deduction: row.deduction,
                    net: row.net,
                  }}
                />
              ) : null}
              <PayrollStatusAction payrollId={row.id} status={row.status} />
            </>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Bảng lương"
        description="Lương cơ bản + hoa hồng snapshot + thưởng/khấu trừ; duyệt và chi trả sẽ khóa kỳ."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/manage/finance/commissions">Hoa hồng</Link>
            </Button>
            <PayrollCsvExportButton period={period} rows={exportRows} />
            {canManage ? <GeneratePayrollButton period={period} /> : null}
          </div>
        }
      />

      {/* 4 KPI Cards */}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-border bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Tổng thực nhận ({period})</span>
            <Wallet className="h-4 w-4 text-primary" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">
            <Money value={totalNet} />
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">Sau thưởng và khấu trừ</p>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Tổng lương cơ bản</span>
            <Banknote className="h-4 w-4 text-[var(--pill-info-fg)]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">
            <Money value={totalBase} />
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">{totalWorkDays} ngày công ghi nhận</p>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Hoa hồng &amp; thưởng</span>
            <Award className="h-4 w-4 text-[var(--pill-positive-fg)]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">
            <Money value={totalCommissionAndBonus} />
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">Theo đơn đã duyệt trong kỳ</p>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Nhân sự trong kỳ</span>
            <Users className="h-4 w-4 text-[var(--pill-warning-fg)]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">
            {paidCount}/{rows.length}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">Đã hoàn tất chi trả</p>
        </div>
      </section>

      <form
        method="get"
        className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-surface p-4"
      >
        <div>
          <Label htmlFor="payroll-period">Kỳ lương</Label>
          <Input
            id="payroll-period"
            name="period"
            type="month"
            defaultValue={period}
            className="mt-1.5"
          />
        </div>
        <Button type="submit" size="sm">
          Xem
        </Button>
        <Badge tone={locked ? "warning" : "info"} className="ml-auto">
          {locked ? (
            <>
              <Lock className="h-3 w-3" aria-hidden /> Kỳ đã duyệt/khóa
            </>
          ) : (
            "Kỳ đang mở"
          )}
        </Badge>
        <Badge tone="success">Tổng thực nhận: {formatVnd(totalNet)}</Badge>
      </form>

      <DataTable
        columns={columns}
        rows={rows}
        getRowKey={(row) => row.id}
        caption="Bảng lương theo kỳ"
        empty={
          <EmptyState
            icon={<Wallet className="h-6 w-6" aria-hidden />}
            title="Chưa có bảng lương kỳ này"
            description="Tạo bảng lương để snapshot lương cơ bản, ngày công và commission đã duyệt."
            action={canManage ? <GeneratePayrollButton period={period} /> : null}
          />
        }
      />

      <p className="text-xs text-muted-foreground">
        Ngày công lấy từ bản ghi chấm công trong kỳ. Commission đã duyệt được gắn
        vào bảng lương một lần; chi trả tạo transaction lương và khóa kỳ.
      </p>
    </div>
  );
}
