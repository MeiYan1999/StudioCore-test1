import Link from "next/link";
import { Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { PageHeader } from "@/components/shared/page-header";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { Money } from "@/components/shared/money";
import { MakeupJobCreateSheet, MakeupJobRowActions } from "@/components/makeup/makeup-job-sheets";
import { hasPermission } from "@/lib/auth/permissions";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { listRentalCustomerOptions } from "@/lib/services/equipment-rental-service";
import {
  MAKEUP_JOB_STATUSES,
  MAKEUP_JOB_STATUS_LABELS,
  MAKEUP_SESSION_LABELS,
  listMakeupArtistOptions,
  listMakeupFeePresets,
  listMakeupJobs,
  type MakeupJobView,
} from "@/lib/services/makeup-job-service";
import { formatDateTime, toDateTimeLocalValue } from "@/lib/utils";

export const metadata = {
  title: "Job makeup",
};

function statusTone(status: string): "success" | "info" | "neutral" {
  if (status === "booked") return "info";
  if (status === "done") return "success";
  return "neutral";
}

export default async function MakeupJobsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "schedule.view")) {
    return <ForbiddenState description="Vai trò của bạn không có quyền xem job makeup." />;
  }

  const params = await searchParams;
  const db = getDb();
  const jobs = listMakeupJobs(db, actor, { q: params.q, status: params.status });
  const canManage = hasPermission(actor.permissions, "schedule.manage");
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const columns: DataTableColumn<MakeupJobView>[] = [
    {
      key: "code",
      header: "Job / khách",
      cell: (row) => (
        <div>
          <p className="font-mono text-xs text-muted-foreground">{row.code}</p>
          <p className="font-medium text-foreground">{row.customerName}</p>
          {row.customerPhone ? (
            <p className="text-xs text-muted-foreground">{row.customerPhone}</p>
          ) : null}
          {row.notes ? (
            <p className="mt-1 max-w-56 text-xs text-muted-foreground">{row.notes}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: "sessions",
      header: "Các buổi",
      cell: (row) => (
        <ul className="space-y-1.5 text-sm">
          {row.sessions.map((session) => (
            <li key={session.id}>
              <p>
                <span className="font-medium text-foreground">{session.label}</span>
                <span className="text-muted-foreground"> · {formatDateTime(session.startAt)}</span>
              </p>
              <p className="text-xs text-muted-foreground">
                {session.artistName ?? "Chưa phân công"}
                {session.location ? ` · ${session.location}` : ""}
              </p>
            </li>
          ))}
        </ul>
      ),
    },
    {
      key: "money",
      header: "Tiền",
      cell: (row) => (
        <div className="text-sm">
          <Money value={row.totalAmount} className="font-medium" />
          <p className="text-xs text-muted-foreground">
            Cọc <Money value={row.deposit} /> · Còn <Money value={row.balance} />
          </p>
          {row.fees.length > 0 ? (
            <p className="mt-1 max-w-56 text-xs text-muted-foreground">
              Phụ phí: {row.fees.map((fee) => fee.label).join(", ")}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "status",
      header: "Trạng thái",
      cell: (row) => (
        <Badge tone={statusTone(row.status)}>
          {MAKEUP_JOB_STATUS_LABELS[row.status] ?? row.status}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      cell: (row) => (canManage ? <MakeupJobRowActions job={row} /> : null),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Job makeup"
        description="Nhận job nhiều buổi (đám hỏi, rước dâu, tiệc tối), phân công thợ, cộng phụ phí và theo dõi tiền cọc."
        actions={
          canManage ? (
            <MakeupJobCreateSheet
              branches={actor.branches}
              defaultBranchId={actor.activeBranchId}
              customers={listRentalCustomerOptions(db, actor)}
              artists={listMakeupArtistOptions(db, actor)}
              feePresets={listMakeupFeePresets(db, actor)}
              sessionLabels={MAKEUP_SESSION_LABELS}
              defaultStartAt={toDateTimeLocalValue(tomorrow)}
            />
          ) : null
        }
      />

      <form method="get" className="mb-5 rounded-xl border border-border bg-surface p-4">
        <div className="grid gap-3 md:grid-cols-[1.5fr_0.6fr_auto] md:items-end">
          <div>
            <Label htmlFor="makeup-job-filter-q">Tìm kiếm</Label>
            <Input
              id="makeup-job-filter-q"
              name="q"
              defaultValue={params.q ?? ""}
              placeholder="Mã job, tên hoặc số điện thoại khách..."
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="makeup-job-filter-status">Trạng thái</Label>
            <Select
              id="makeup-job-filter-status"
              name="status"
              defaultValue={params.status ?? ""}
              className="mt-1.5"
            >
              <option value="">Tất cả</option>
              {MAKEUP_JOB_STATUSES.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="sm">
              Lọc
            </Button>
            <Button asChild size="sm" variant="ghost">
              <Link href="/manage/makeup-jobs">Xóa lọc</Link>
            </Button>
          </div>
        </div>
      </form>

      <DataTable
        columns={columns}
        rows={jobs}
        getRowKey={(row) => row.id}
        caption="Danh sách job makeup"
        empty={
          <EmptyState
            icon={<Sparkles className="h-6 w-6" aria-hidden="true" />}
            title="Chưa có job makeup"
            description="Tạo job đầu tiên và thêm từng buổi như đám hỏi, rước dâu hay tiệc tối."
          />
        }
      />
    </div>
  );
}
