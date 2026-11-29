import { Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { Money } from "@/components/shared/money";
import {
  MaintenanceCreateSheet,
  RentalHouseRowButton,
} from "@/components/wardrobe/rental-house-panels";
import { RentalHouseTabs } from "@/components/wardrobe/rental-house-tabs";
import { hasPermission } from "@/lib/auth/permissions";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { equipmentCategoryLabel, MAINTENANCE_KIND_LABELS } from "@/lib/equipment-rental-pricing";
import {
  getMaintenanceOverview,
  type EquipmentRoiRow,
  type MaintenanceView,
} from "@/lib/services/equipment-maintenance-service";
import { listEquipment } from "@/lib/services/equipment-service";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "Bảo trì & hoàn vốn thiết bị" };

export default async function EquipmentMaintenancePage() {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "schedule.view")) {
    return <ForbiddenState description="Vai trò của bạn không có quyền xem bảo trì thiết bị." />;
  }
  const db = getDb();
  const canManage = hasPermission(actor.permissions, "schedule.manage");
  const overview = getMaintenanceOverview(db, actor);

  const ticketColumns: DataTableColumn<MaintenanceView>[] = [
    {
      key: "equipment",
      header: "Thiết bị",
      cell: (row) => (
        <div>
          <p className="font-medium text-foreground">{row.equipmentName}</p>
          <p className="font-mono text-xs text-muted-foreground">{row.serialNumber}</p>
        </div>
      ),
    },
    {
      key: "kind",
      header: "Nội dung",
      cell: (row) => (
        <div className="text-sm">
          <p>{MAINTENANCE_KIND_LABELS[row.kind] ?? row.kind}</p>
          <p className="text-muted-foreground">{row.description}</p>
        </div>
      ),
    },
    { key: "cost", header: "Chi phí", cell: (row) => <Money value={row.cost} className="text-sm" /> },
    {
      key: "status",
      header: "Trạng thái",
      cell: (row) => (
        <div className="text-sm">
          <Badge tone={row.status === "open" ? "warning" : "success"}>
            {row.status === "open" ? "Đang bảo trì" : "Hoàn tất"}
          </Badge>
          <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(row.createdAt)}</p>
        </div>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      cell: (row) =>
        canManage && row.status === "open" ? (
          <RentalHouseRowButton id={row.id} action="completeMaintenance" label="Hoàn tất" />
        ) : null,
    },
  ];

  const roiColumns: DataTableColumn<EquipmentRoiRow>[] = [
    {
      key: "equipment",
      header: "Thiết bị",
      cell: (row) => (
        <div>
          <p className="font-medium text-foreground">{row.name}</p>
          <p className="text-xs text-muted-foreground">{equipmentCategoryLabel(row.category)}</p>
        </div>
      ),
    },
    {
      key: "purchase",
      header: "Giá mua",
      cell: (row) =>
        row.purchasePrice > 0 ? <Money value={row.purchasePrice} className="text-sm" /> : "—",
    },
    {
      key: "revenue",
      header: "Doanh thu thuê",
      cell: (row) => (
        <div className="text-sm">
          <Money value={row.revenue} />
          <p className="text-xs text-muted-foreground">{row.rentalCount} đơn đã trả</p>
        </div>
      ),
    },
    {
      key: "maintenance",
      header: "Chi phí bảo trì",
      cell: (row) => <Money value={row.maintenanceCost} className="text-sm" />,
    },
    {
      key: "roi",
      header: "Hoàn vốn",
      cell: (row) =>
        row.roi === null ? (
          <span className="text-sm text-muted-foreground">Chưa nhập giá mua</span>
        ) : (
          <Badge tone={row.roi >= 100 ? "success" : "neutral"}>{row.roi}%</Badge>
        ),
    },
  ];

  const stats = [
    { label: "Đang bảo trì", value: String(overview.openCount), hint: "Phiếu chưa hoàn tất" },
    { label: "Tổng chi phí bảo trì", money: overview.totalCost, hint: "Toàn bộ lịch sử" },
    { label: "Doanh thu thiết bị", money: overview.totalRevenue, hint: "Các đơn đã trả" },
  ];

  return (
    <div>
      <PageHeader
        title="Bảo trì & hoàn vốn thiết bị"
        description="Theo dõi sửa chữa, vệ sinh, chi phí bảo trì và tỷ lệ hoàn vốn của từng thiết bị."
        actions={
          canManage ? (
            <MaintenanceCreateSheet
              equipment={listEquipment(db, actor).filter((item) => item.status !== "retired")}
              canRecordExpense={hasPermission(actor.permissions, "finance.manage")}
            />
          ) : null
        }
      />
      <RentalHouseTabs current="/manage/equipment/maintenance" />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {stats.map((stat) => (
          <Card key={stat.label}>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{stat.label}</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                {stat.money !== undefined ? <Money value={stat.money} /> : stat.value}
              </p>
              <p className="text-xs text-muted-foreground">{stat.hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <h2 className="mb-2 text-base font-semibold text-foreground">Phiếu bảo trì</h2>
      <DataTable
        columns={ticketColumns}
        rows={overview.tickets}
        getRowKey={(row) => row.id}
        caption="Danh sách phiếu bảo trì"
        empty={
          <EmptyState
            icon={<Wrench className="h-6 w-6" aria-hidden="true" />}
            title="Chưa có phiếu bảo trì"
            description="Tạo phiếu khi thiết bị cần sửa chữa, vệ sinh hoặc cân chỉnh."
          />
        }
      />

      <h2 className="mb-2 mt-8 text-base font-semibold text-foreground">Hoàn vốn theo thiết bị</h2>
      <p className="mb-3 text-sm text-muted-foreground">
        Hoàn vốn = doanh thu thuê của các đơn đã trả ÷ giá mua. Nhập giá mua trong Kho thiết bị.
      </p>
      <DataTable
        columns={roiColumns}
        rows={overview.roi}
        getRowKey={(row) => row.equipmentId}
        caption="Tỷ lệ hoàn vốn theo thiết bị"
        empty={
          <EmptyState
            icon={<Wrench className="h-6 w-6" aria-hidden="true" />}
            title="Chưa có thiết bị"
            description="Thêm thiết bị trong Kho thiết bị để theo dõi hoàn vốn."
          />
        }
      />
    </div>
  );
}
