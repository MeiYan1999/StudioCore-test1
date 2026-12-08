import { ListToolbar } from "@/components/shared/list-toolbar";
import Link from "next/link";
import { Activity, Download } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { PageHeader } from "@/components/shared/page-header";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { DateTimeText } from "@/components/shared/date-time";
import { EmptyState } from "@/components/shared/empty-state";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { hasPermission } from "@/lib/auth/permissions";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { activityActionLabel } from "@/lib/audit";
import {
  listActivityLogs,
  listAuditActions,
  type AuditView,
} from "@/lib/services/audit-service";

export const dynamic = "force-dynamic";

export const metadata = { title: "Nhật ký hoạt động" };

export default async function ActivityLogPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    action?: string;
    entity?: string;
    from?: string;
    to?: string;
    page?: string;
  }>;
}) {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "nhatky.xem")) {
    return <ForbiddenState description="Vai trò của bạn không có quyền xem nhật ký." />;
  }
  const params = await searchParams;
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const result = listActivityLogs(getDb(), actor, {
    q: params.q,
    action: params.action,
    entity: params.entity,
    from: params.from,
    to: params.to,
    page,
    pageSize: 30,
  });
  const actions = listAuditActions(getDb(), actor);
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const canBackup = hasPermission(actor.permissions, "settings.manage");

  const columns: DataTableColumn<AuditView>[] = [
    {
      key: "action",
      header: "Hành động",
      cell: (row) => (
        <div>
          <p className="font-medium">{activityActionLabel(row.action)}</p>
          <p className="font-mono text-[11px] text-muted-foreground">{row.action}</p>
        </div>
      ),
    },
    {
      key: "entity",
      header: "Đối tượng",
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {row.entity}
          {row.entityId ? ` · ${row.entityId.slice(0, 12)}` : ""}
        </span>
      ),
    },
    { key: "actor", header: "Người thực hiện", cell: (row) => row.actorName ?? "Hệ thống" },
    {
      key: "metadata",
      header: "Metadata",
      cell: (row) => (
        <span className="block max-w-64 truncate font-mono text-[11px] text-muted-foreground">
          {row.metadata}
        </span>
      ),
    },
    { key: "time", header: "Thời điểm", cell: (row) => <DateTimeText value={row.createdAt} /> },
  ];

  return (
    <div>
      <PageHeader
        title="Nhật ký hoạt động"
        description={`${result.total} bản ghi audit. Lọc đăng nhập, đổi quyền, thanh toán, hoa hồng, lương, hủy/hoàn và PhotoShare.`}
        actions={
          canBackup ? (
            <Button asChild variant="outline" size="sm">
              <a href="/api/exports/demo-backup">
                <Download className="h-4 w-4" aria-hidden />
                Sao lưu dữ liệu JSON
              </a>
            </Button>
          ) : null
        }
      />
      <ListToolbar
        search={{ value: params.q ?? "", placeholder: "Tìm trong nhật ký..." }}
        filters={[{ name: "action", label: "Hành động", value: params.action ?? "", options: actions.map((a) => ({ value: a, label: a })) }]}
        dates={[
          { name: "from", label: "Từ ngày", value: params.from ?? "" },
          { name: "to", label: "Đến ngày", value: params.to ?? "" },
        ]}
        texts={[{ name: "entity", label: "Đối tượng (entity)", value: params.entity ?? "" }]}
        clearHref="/manage/activity-log"
      />
      <DataTable
        columns={columns}
        rows={result.items}
        getRowKey={(row) => row.id}
        caption="Nhật ký hoạt động"
        empty={
          <EmptyState
            icon={<Activity className="h-6 w-6" aria-hidden />}
            title="Chưa có bản ghi"
            description="Các thao tác nhạy cảm sẽ được ghi audit."
          />
        }
      />
      {totalPages > 1 ? (
        <div className="mt-3 flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Trang {result.page}/{totalPages}</span>
          <div className="flex gap-2">
            <Button asChild variant="outline" size="sm">
              <Link
                href={`/manage/activity-log?${new URLSearchParams({
                  ...params,
                  page: String(Math.max(1, result.page - 1)),
                }).toString()}`}
              >
                Trước
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link
                href={`/manage/activity-log?${new URLSearchParams({
                  ...params,
                  page: String(Math.min(totalPages, result.page + 1)),
                }).toString()}`}
              >
                Sau
              </Link>
            </Button>
          </div>
        </div>
      ) : null}
      {canBackup ? (
        <Badge tone="info" className="mt-4">
          File sao lưu JSON chứa toàn bộ cấu hình, khách hàng, đơn hàng và sổ quỹ của studio; không gồm hash mật khẩu/API key/token.
        </Badge>
      ) : null}
    </div>
  );
}
