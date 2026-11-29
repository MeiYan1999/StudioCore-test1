import { Boxes } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { Money } from "@/components/shared/money";
import {
  EquipmentBundleCreateSheet,
  RentalHouseRowButton,
} from "@/components/wardrobe/rental-house-panels";
import { RentalHouseTabs } from "@/components/wardrobe/rental-house-tabs";
import { hasPermission } from "@/lib/auth/permissions";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import {
  listEquipmentBundles,
  type EquipmentBundleView,
} from "@/lib/services/equipment-rental-service";
import { listEquipment } from "@/lib/services/equipment-service";

export const metadata = { title: "Combo Kit" };

export default async function EquipmentKitsPage() {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "schedule.view")) {
    return <ForbiddenState description="Vai trò của bạn không có quyền xem combo thiết bị." />;
  }
  const db = getDb();
  const canManage = hasPermission(actor.permissions, "schedule.manage");
  const columns: DataTableColumn<EquipmentBundleView>[] = [
    {
      key: "name",
      header: "Combo",
      cell: (row) => (
        <div>
          <p className="font-medium text-foreground">{row.name}</p>
          {row.notes ? <p className="text-xs text-muted-foreground">{row.notes}</p> : null}
        </div>
      ),
    },
    {
      key: "items",
      header: "Thiết bị",
      cell: (row) => (
        <p className="text-sm text-muted-foreground">
          {row.itemNames.length > 0 ? row.itemNames.join(", ") : "Không còn thiết bị nào"}
        </p>
      ),
    },
    {
      key: "rate",
      header: "Giá thuê / ngày",
      cell: (row) => <Money value={row.dailyRate} className="text-sm" />,
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      cell: (row) =>
        canManage ? (
          <RentalHouseRowButton id={row.id} action="deleteBundle" label="Xóa" variant="ghost" />
        ) : null,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Combo Kit"
        description="Bộ thiết bị thuê cùng nhau. Mỗi thiết bị trong combo vẫn được chặn trùng lịch riêng khi tạo đơn."
        actions={
          canManage ? (
            <EquipmentBundleCreateSheet
              branches={actor.branches}
              defaultBranchId={actor.activeBranchId}
              equipment={listEquipment(db, actor)}
            />
          ) : null
        }
      />
      <RentalHouseTabs current="/manage/equipment/kits" />
      <DataTable
        columns={columns}
        rows={listEquipmentBundles(db, actor)}
        getRowKey={(row) => row.id}
        caption="Danh sách combo thiết bị"
        empty={
          <EmptyState
            icon={<Boxes className="h-6 w-6" aria-hidden="true" />}
            title="Chưa có combo"
            description="Tạo combo đầu tiên từ ít nhất 2 thiết bị trong cùng chi nhánh."
          />
        }
      />
    </div>
  );
}
