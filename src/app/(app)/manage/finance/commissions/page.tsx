import { ListToolbar } from "@/components/shared/list-toolbar";
import Link from "next/link";
import { Percent, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/page-header";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { DateTimeText } from "@/components/shared/date-time";
import { EmptyState } from "@/components/shared/empty-state";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { Money } from "@/components/shared/money";
import {
  CommissionActions,
  CommissionRuleSheet,
} from "@/components/finance/commission-controls";
import { hasAnyPermission } from "@/lib/auth/permissions";
import { describeCommission } from "@/lib/ui/commission-format";
import { eq } from "drizzle-orm";
import { staff } from "@/lib/db/schema";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import {
  listCommissionRules,
  listStaffCommissionSettings,
  listCommissions,
  type CommissionView,
} from "@/lib/services/commission-payroll-service";
import { formatVnd } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata = { title: "Hoa hồng" };

export default async function CommissionsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; period?: string }>;
}) {
  const actor = await requireActor();
  if (!hasAnyPermission(actor.permissions, ["finance.view", "thuong.xem", "luong.caidat"])) {
    return <ForbiddenState description="Vai trò của bạn không có quyền xem hoa hồng." />;
  }
  const params = await searchParams;
  const db = getDb();
  const canViewEarnings = hasAnyPermission(actor.permissions, ["finance.view", "thuong.xem"]);
  const rules = listCommissionRules(db, actor);
  const personalSettings = listStaffCommissionSettings(db, actor);
  const staffNames = new Map(
    db.select({ id: staff.id, name: staff.name }).from(staff).where(eq(staff.tenantId, actor.tenantId)).all().map((row) => [row.id, row.name] as const),
  );
  const commissions = canViewEarnings ? listCommissions(db, actor, params) : [];
  const canManageRules = hasAnyPermission(actor.permissions, ["finance.manage", "luong.caidat"]);
  const canApprove = hasAnyPermission(actor.permissions, ["finance.manage", "luong.duyet"]);
  const pending = commissions.filter((row) => row.status === "pending");
  const approved = commissions.filter((row) => row.status === "approved");
  const paid = commissions.filter((row) => row.status === "paid");

  const columns: DataTableColumn<CommissionView>[] = [
    {
      key: "staff",
      header: "Nhân sự",
      cell: (row) => (
        <div>
          <p className="font-medium">{row.staffName}</p>
          <p className="text-xs text-muted-foreground">{row.role}</p>
        </div>
      ),
    },
    {
      key: "order",
      header: "Đơn",
      cell: (row) => (
        <Link
          href={`/manage/orders/${row.orderId}`}
          className="font-mono text-sm hover:text-primary"
        >
          {row.orderCode}
        </Link>
      ),
    },
    {
      key: "rule",
      header: "Rule snapshot",
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {row.ruleType === "percent" ? `${row.ruleValue}%` : formatVnd(row.ruleValue)}
          {" · "}base {formatVnd(row.baseAmount)}
        </span>
      ),
    },
    {
      key: "amount",
      header: "Hoa hồng",
      className: "text-right",
      cell: (row) => <Money value={row.amount} className="font-medium" />,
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
                : "warning"
          }
        >
          {row.status}
        </Badge>
      ),
    },
    {
      key: "payroll",
      header: "Bảng lương",
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {row.payrollId ? "Đã gắn kỳ lương" : "Chưa"}
        </span>
      ),
    },
    {
      key: "created",
      header: "Ngày tạo",
      cell: (row) => <DateTimeText value={row.createdAt} />,
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      cell: (row) =>
        canApprove ? (
          <CommissionActions
            commissionId={row.id}
            status={row.status}
            payrollId={row.payrollId}
          />
        ) : null,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Hoa hồng"
        description="Rule snapshot theo vai trò; commission chờ duyệt → đã duyệt → đã trả hoặc gắn kỳ lương."
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/manage/payroll">Bảng lương</Link>
            </Button>
            {canManageRules ? <CommissionRuleSheet /> : null}
          </>
        }
      />

      {canViewEarnings ? (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-border bg-surface p-3">
              <p className="text-xs text-muted-foreground">Chờ duyệt</p>
              <p className="mt-1 text-lg font-semibold">{formatVnd(pending.reduce((s, r) => s + r.amount, 0))}</p>
            </div>
            <div className="rounded-lg border border-border bg-surface p-3">
              <p className="text-xs text-muted-foreground">Đã duyệt</p>
              <p className="mt-1 text-lg font-semibold">{formatVnd(approved.reduce((s, r) => s + r.amount, 0))}</p>
            </div>
            <div className="rounded-lg border border-border bg-surface p-3">
              <p className="text-xs text-muted-foreground">Đã trả</p>
              <p className="mt-1 text-lg font-semibold">{formatVnd(paid.reduce((s, r) => s + r.amount, 0))}</p>
            </div>
          </div>

          <ListToolbar
            filters={[{ name: "status", label: "Trạng thái", value: params.status ?? "", options: [{ value: "pending", label: "Chờ duyệt" }, { value: "approved", label: "Đã duyệt" }, { value: "paid", label: "Đã trả" }] }]}
            dates={[{ name: "period", label: "Kỳ", value: params.period ?? "", type: "month" }]}
            clearHref="/manage/finance/commissions"
          />
        </>
      ) : null}

      <section className="mb-6 rounded-lg border border-border bg-surface p-4" aria-labelledby="personal-commission">
        <h2 id="personal-commission" className="text-base font-semibold">Mức riêng theo nhân sự</h2>
        {personalSettings.size === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            Chưa đặt mức riêng cho ai. Đặt trong “Sửa lương &amp; hoa hồng” của từng nhân sự ở mục Nhân sự.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-border text-sm">
            {[...personalSettings.entries()].map(([id, setting]) => (
              <li key={id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <Link href="/manage/staff" className="font-medium hover:text-primary hover:underline">
                  {staffNames.get(id) ?? "Nhân sự"}
                </Link>
                <span className="tabular-nums text-muted-foreground">{describeCommission(setting)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mb-6 rounded-lg border border-border bg-surface p-4">
        <h2 className="text-base font-semibold">Mức chung theo vai trò</h2>
        {rules.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Chưa có rule.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border text-sm">
            {rules.map((rule) => (
              <li key={rule.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <p className="font-medium">{rule.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {rule.role} · {rule.type === "percent" ? `${rule.value}%` : formatVnd(rule.value)} · hiệu lực <DateTimeText value={rule.effectiveFrom} />
                  </p>
                </div>
                <Badge tone={rule.active ? "success" : "neutral"}>
                  {rule.active ? "Đang bật" : "Tắt"}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </section>

      {canViewEarnings ? (
        <DataTable
          columns={columns}
          rows={commissions}
          getRowKey={(row) => row.id}
          caption="Danh sách hoa hồng"
          empty={
            <EmptyState
              icon={<Percent className="h-6 w-6" aria-hidden />}
              title="Chưa có hoa hồng"
              description="Đơn hoàn tất sẽ tự tính theo rule đang hiệu lực."
            />
          }
        />
      ) : null}
    </div>
  );
}
