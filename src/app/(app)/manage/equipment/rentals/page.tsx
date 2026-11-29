import Link from "next/link";
import { PackageOpen } from "lucide-react";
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
import {
  EquipmentRentalCreateSheet,
  EquipmentRentalRowActions,
} from "@/components/wardrobe/equipment-rental-sheets";
import { RentalHouseTabs } from "@/components/wardrobe/rental-house-tabs";
import { hasPermission } from "@/lib/auth/permissions";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { listEquipment } from "@/lib/services/equipment-service";
import {
  EQUIPMENT_RENTAL_STATUSES,
  EQUIPMENT_RENTAL_STATUS_LABELS,
  listEquipmentBundles,
  listEquipmentRentals,
  listRentalCustomerOptions,
  type EquipmentRentalView,
} from "@/lib/services/equipment-rental-service";
import { formatDateTime, toDateTimeLocalValue } from "@/lib/utils";

export const metadata = {
  title: "Đơn thuê thiết bị",
};

function statusTone(rental: EquipmentRentalView): "success" | "info" | "warning" | "neutral" | "danger" {
  if (rental.overdue) return "danger";
  if (rental.status === "reserved") return "warning";
  if (rental.status === "checked_out") return "info";
  if (rental.status === "returned") return "success";
  return "neutral";
}

export default async function EquipmentRentalsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "schedule.view")) {
    return <ForbiddenState description="Vai trò của bạn không có quyền xem đơn thuê thiết bị." />;
  }

  const params = await searchParams;
  const db = getDb();
  const rentals = listEquipmentRentals(db, actor, { q: params.q, status: params.status });
  const canManage = hasPermission(actor.permissions, "schedule.manage");
  const now = new Date();

  const columns: DataTableColumn<EquipmentRentalView>[] = [
    {
      key: "code",
      header: "Đơn / khách",
      cell: (row) => (
        <div>
          <p className="font-mono text-xs text-muted-foreground">{row.code}</p>
          <p className="font-medium text-foreground">{row.customerName}</p>
          {row.customerPhone ? (
            <p className="text-xs text-muted-foreground">{row.customerPhone}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: "items",
      header: "Thiết bị",
      cell: (row) => (
        <ul className="space-y-0.5 text-sm">
          {row.items.map((item) => (
            <li key={item.equipmentId}>
              <Link
                href={`/manage/equipment/${item.equipmentId}`}
                className="text-foreground hover:text-primary"
              >
                {item.name}
              </Link>
              {item.conditionIn === "damaged" ? (
                <span className="ml-1.5 text-xs text-[var(--danger)]">(hư hỏng)</span>
              ) : null}
            </li>
          ))}
        </ul>
      ),
    },
    {
      key: "period",
      header: "Thời gian thuê",
      cell: (row) => (
        <div className="text-sm">
          <p>{formatDateTime(row.startAt)}</p>
          <p className="text-muted-foreground">đến {formatDateTime(row.endAt)}</p>
          <p className="text-xs text-muted-foreground">{row.rentalDays} ngày</p>
        </div>
      ),
    },
    {
      key: "money",
      header: "Tiền thuê",
      cell: (row) => (
        <div className="text-sm">
          <Money value={row.totalAmount + row.extraFee} className="font-medium" />
          <p className="text-xs text-muted-foreground">
            Cọc <Money value={row.deposit} />
            {row.discount > 0 ? (
              <>
                {" "}
                · Đã giảm <Money value={row.discount} />
              </>
            ) : null}
            {row.extraFee > 0 ? (
              <>
                {" "}
                · Phụ phí <Money value={row.extraFee} />
              </>
            ) : null}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Trạng thái",
      cell: (row) => (
        <Badge tone={statusTone(row)}>
          {row.overdue ? "Quá hạn trả" : (EQUIPMENT_RENTAL_STATUS_LABELS[row.status] ?? row.status)}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      cell: (row) => (canManage ? <EquipmentRentalRowActions rental={row} /> : null),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Đơn thuê thiết bị"
        description="Đặt trước, giao và nhận lại máy ảnh, ống kính, đèn; tự chặn trùng lịch và tính tiền theo ngày."
        actions={
          <div className="flex flex-wrap gap-2">
            {canManage ? (
              <EquipmentRentalCreateSheet
                branches={actor.branches}
                defaultBranchId={actor.activeBranchId}
                equipment={listEquipment(db, actor)}
                customers={listRentalCustomerOptions(db, actor)}
                bundles={listEquipmentBundles(db, actor)}
                defaultStartAt={toDateTimeLocalValue(now)}
                defaultEndAt={toDateTimeLocalValue(new Date(now.getTime() + 24 * 60 * 60 * 1000))}
              />
            ) : null}
          </div>
        }
      />

      <RentalHouseTabs current="/manage/equipment/rentals" />

      <form method="get" className="mb-5 rounded-xl border border-border bg-surface p-4">
        <div className="grid gap-3 md:grid-cols-[1.5fr_0.6fr_auto] md:items-end">
          <div>
            <Label htmlFor="equipment-rental-filter-q">Tìm kiếm</Label>
            <Input
              id="equipment-rental-filter-q"
              name="q"
              defaultValue={params.q ?? ""}
              placeholder="Mã đơn, tên hoặc số điện thoại khách..."
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="equipment-rental-filter-status">Trạng thái</Label>
            <Select
              id="equipment-rental-filter-status"
              name="status"
              defaultValue={params.status ?? ""}
              className="mt-1.5"
            >
              <option value="">Tất cả</option>
              {EQUIPMENT_RENTAL_STATUSES.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="sm">Lọc</Button>
            <Button asChild size="sm" variant="ghost">
              <Link href="/manage/equipment/rentals">Xóa lọc</Link>
            </Button>
          </div>
        </div>
      </form>

      <DataTable
        columns={columns}
        rows={rentals}
        getRowKey={(row) => row.id}
        caption="Danh sách đơn thuê thiết bị"
        empty={
          <EmptyState
            icon={<PackageOpen className="h-6 w-6" aria-hidden="true" />}
            title="Chưa có đơn thuê thiết bị"
            description="Tạo đơn thuê đầu tiên; nhớ đặt giá thuê theo ngày cho từng thiết bị trong Kho thiết bị."
          />
        }
      />
    </div>
  );
}
