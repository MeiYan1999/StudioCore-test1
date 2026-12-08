import { ListToolbar } from "@/components/shared/list-toolbar";
import Link from "next/link";
import { Shirt } from "lucide-react";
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
import { WardrobeItemSheet } from "@/components/wardrobe/wardrobe-item-sheet";
import { hasPermission } from "@/lib/auth/permissions";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { listWardrobeItems, type WardrobeItemView } from "@/lib/services/wardrobe-service";
import { WARDROBE_STATUSES, WARDROBE_STATUS_LABELS } from "@/lib/wardrobe/constants";

export const metadata = {
  title: "Kho trang phục",
};

function statusTone(status: string): "success" | "warning" | "info" | "neutral" {
  if (status === "available") return "success";
  if (status === "rented") return "info";
  if (status === "cleaning") return "warning";
  return "neutral";
}

export default async function WardrobePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "lichchup.xem")) {
    return <ForbiddenState description="Vai trò của bạn không có quyền xem kho trang phục." />;
  }

  const params = await searchParams;
  const items = listWardrobeItems(getDb(), actor, {
    q: params.q,
    status: params.status,
  });
  const canManage = hasPermission(actor.permissions, "lichchup.sua");

  const columns: DataTableColumn<WardrobeItemView>[] = [
    {
      key: "item",
      header: "Trang phục",
      cell: (row) => (
        <div className="min-w-40">
          <Link
            href={`/manage/wardrobe/${row.id}`}
            className="font-medium text-foreground hover:text-primary"
          >
            {row.name}
          </Link>
          <p className="font-mono text-xs text-muted-foreground">
            {row.sku} · {row.qrCode}
          </p>
        </div>
      ),
    },
    {
      key: "branch",
      header: "Chi nhánh",
      cell: (row) => <span className="text-sm text-muted-foreground">{row.branchName}</span>,
    },
    {
      key: "size",
      header: "Size / màu",
      cell: (row) => (
        <span className="text-sm text-muted-foreground">
          {row.size} · {row.color}
        </span>
      ),
    },
    {
      key: "status",
      header: "Trạng thái",
      cell: (row) => (
        <Badge tone={statusTone(row.status)}>
          {WARDROBE_STATUS_LABELS[row.status] ?? row.status}
        </Badge>
      ),
    },
    {
      key: "price",
      header: "Thuê / cọc",
      className: "text-right",
      cell: (row) => (
        <div className="text-sm">
          <p><Money value={row.rentalPrice} /></p>
          <p className="text-xs text-muted-foreground">Cọc <Money value={row.depositPrice} /></p>
        </div>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      cell: (row) => (
        <div className="flex justify-end gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/manage/wardrobe/${row.id}`}>Mở</Link>
          </Button>
          {canManage ? <WardrobeItemSheet item={row} branches={actor.branches} /> : null}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Kho trang phục"
        description="Quản lý SKU, mã QR, tình trạng và lịch sử thuê/trả."
        actions={
          <>
            {canManage ? <WardrobeItemSheet branches={actor.branches} /> : null}
          </>
        }
      />

      <ListToolbar
        search={{ value: params.q ?? "", placeholder: "Tìm tên, SKU hoặc quét mã QR..." }}
        filters={[{ name: "status", label: "Trạng thái", value: params.status ?? "", options: WARDROBE_STATUSES.map((s) => ({ value: s.value, label: s.label })) }]}
        clearHref="/manage/wardrobe"
      />

      <DataTable
        columns={columns}
        rows={items}
        getRowKey={(row) => row.id}
        caption="Danh sách trang phục"
        empty={
          <EmptyState
            icon={<Shirt className="h-6 w-6" aria-hidden="true" />}
            title="Chưa có trang phục phù hợp"
            description="Thử xóa bộ lọc hoặc thêm trang phục mới."
          />
        }
      />
    </div>
  );
}
