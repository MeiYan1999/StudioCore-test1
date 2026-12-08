import Link from "next/link";
import { Camera, CheckCircle2, Clock, TrendingUp, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { Money } from "@/components/shared/money";
import { EquipmentQrButton } from "@/components/wardrobe/equipment-qr-button";
import { EquipmentSheet } from "@/components/wardrobe/equipment-sheet";
import { RentalHouseTabs } from "@/components/wardrobe/rental-house-tabs";
import {
  EQUIPMENT_CATEGORY_OPTIONS,
  equipmentCategoryLabel,
  normalizeEquipmentCategory,
  roiPercent,
} from "@/lib/equipment-rental-pricing";
import { hasPermission } from "@/lib/auth/permissions";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { getMaintenanceOverview } from "@/lib/services/equipment-maintenance-service";
import { listEquipment } from "@/lib/services/equipment-service";
import { EQUIPMENT_STATUSES, EQUIPMENT_STATUS_LABELS } from "@/lib/wardrobe/constants";

export const metadata = {
  title: "Thiết bị",
};

function statusTone(status: string): "success" | "info" | "warning" | "neutral" {
  if (status === "available") return "success";
  if (status === "in_use") return "info";
  if (status === "maintenance") return "warning";
  return "neutral";
}

function parseAccessories(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(/[\n,;]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export default async function EquipmentPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; category?: string }>;
}) {
  const actor = await requireActor();
  if (!hasPermission(actor.permissions, "thietbi.xem")) {
    return <ForbiddenState description="Vai trò của bạn không có quyền xem thiết bị." />;
  }

  const params = await searchParams;
  const db = getDb();
  const allItems = listEquipment(db, actor, {});
  const filteredBySearchAndStatus = listEquipment(db, actor, {
    q: params.q,
    status: params.status,
  });
  const activeCategory = params.category?.trim() || "";
  const items = activeCategory
    ? filteredBySearchAndStatus.filter(
        (item) => normalizeEquipmentCategory(item.category) === activeCategory,
      )
    : filteredBySearchAndStatus;

  const overview = getMaintenanceOverview(db, actor);
  const roiByEquipmentId = new Map(overview.roi.map((row) => [row.equipmentId, row]));

  const availableCount = allItems.filter((item) => item.status === "available").length;
  const inUseCount = allItems.filter((item) => item.status === "in_use").length;
  const maintenanceCount = allItems.filter((item) => item.status === "maintenance").length;

  const pricedRoiRows = overview.roi.filter((row) => row.purchasePrice > 0);
  const totalPurchasePrice = pricedRoiRows.reduce((sum, row) => sum + row.purchasePrice, 0);
  const pricedRevenue = pricedRoiRows.reduce((sum, row) => sum + row.revenue, 0);
  const overallRoi = roiPercent(pricedRevenue, totalPurchasePrice);
  const breakEvenCount = pricedRoiRows.filter((row) => (row.roi ?? 0) >= 100).length;

  const categoryCounts = new Map<string, number>();
  for (const item of allItems) {
    const key = normalizeEquipmentCategory(item.category);
    categoryCounts.set(key, (categoryCounts.get(key) ?? 0) + 1);
  }
  const activeCategories = EQUIPMENT_CATEGORY_OPTIONS.filter(
    (option) => (categoryCounts.get(option.key) ?? 0) > 0 || option.key === activeCategory,
  );

  const canManage = hasPermission(actor.permissions, "thietbi.sua");

  function buildFilterUrl(nextCategory: string) {
    const query = new URLSearchParams();
    if (params.q) query.set("q", params.q);
    if (params.status) query.set("status", params.status);
    if (nextCategory) query.set("category", nextCategory);
    const qs = query.toString();
    return qs ? `/manage/equipment?${qs}` : "/manage/equipment";
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Kho thiết bị & ROI"
        description="Máy ảnh, ống kính, đèn và phụ kiện theo chi nhánh; theo dõi doanh thu cho thuê, khấu hao và tem QR."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href="/manage/equipment/rentals">Đơn thuê</Link>
            </Button>
            {canManage ? <EquipmentSheet branches={actor.branches} /> : null}
          </div>
        }
      />

      <RentalHouseTabs current="/manage/equipment" />

      {/* 4 KPI Cards */}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-border bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Tổng thiết bị</span>
            <Camera className="h-4 w-4 text-primary" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">{allItems.length}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {activeCategories.length} nhóm danh mục
          </p>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Sẵn sàng cho thuê</span>
            <CheckCircle2 className="h-4 w-4 text-[var(--pill-positive-fg)]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--pill-positive-fg)]">
            {availableCount}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">Có thể xuất kho ngay</p>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Đang sử dụng / cho thuê</span>
            <Clock className="h-4 w-4 text-[var(--pill-info-fg)]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">{inUseCount}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">Đang ngoài kho</p>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Đang bảo trì</span>
            <Wrench className="h-4 w-4 text-[var(--pill-warning-fg)]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">{maintenanceCount}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {overview.openCount} phiếu bảo trì đang mở
          </p>
        </div>
      </section>

      {/* Aggregate ROI Progress Banner */}
      <section className="rounded-lg border border-border bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-surface-muted text-primary">
              <TrendingUp className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Hiệu quả hoàn vốn kho thiết bị (ROI)
              </h2>
              <p className="text-xs text-muted-foreground">
                Tổng vốn đầu tư{" "}
                <strong className="text-foreground">
                  <Money value={totalPurchasePrice} />
                </strong>{" "}
                · Doanh thu (thiết bị đã nhập giá mua){" "}
                <strong className="text-foreground">
                  <Money value={pricedRevenue} />
                </strong>{" "}
                · Đã hoàn vốn:{" "}
                <strong className="text-foreground">{breakEvenCount}</strong> thiết bị
              </p>
            </div>
          </div>
          <Badge tone={(overallRoi ?? 0) >= 100 ? "success" : "info"}>
            {overallRoi !== null ? `${overallRoi}% ROI` : "Chưa nhập giá mua"}
          </Badge>
        </div>
        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
          <div
            className={`h-full rounded-full transition-all ${
              (overallRoi ?? 0) >= 100 ? "bg-[var(--positive)]" : "bg-primary"
            }`}
            style={{ width: `${Math.min(100, Math.max(0, overallRoi ?? 0))}%` }}
          />
        </div>
      </section>

      {/* Category Filter Pills */}
      {activeCategories.length > 0 && (
        <nav aria-label="Lọc theo danh mục thiết bị" className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant={activeCategory === "" ? "primary" : "outline"}>
            <Link href={buildFilterUrl("")}>Tất cả ({allItems.length})</Link>
          </Button>
          {activeCategories.map((option) => (
            <Button
              key={option.key}
              asChild
              size="sm"
              variant={activeCategory === option.key ? "primary" : "outline"}
            >
              <Link href={buildFilterUrl(option.key)}>
                {option.label} ({categoryCounts.get(option.key) ?? 0})
              </Link>
            </Button>
          ))}
        </nav>
      )}

      {/* Search & Status Filter */}
      <form method="get" className="rounded-lg border border-border bg-surface p-4">
        {activeCategory ? <input type="hidden" name="category" value={activeCategory} /> : null}
        <div className="grid gap-3 md:grid-cols-[1.5fr_0.6fr_auto] md:items-end">
          <div>
            <Label htmlFor="equipment-filter-q">Tìm kiếm</Label>
            <Input
              id="equipment-filter-q"
              name="q"
              defaultValue={params.q ?? ""}
              placeholder="Tên hoặc serial..."
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="equipment-filter-status">Trạng thái</Label>
            <Select
              id="equipment-filter-status"
              name="status"
              defaultValue={params.status ?? ""}
              className="mt-1.5"
            >
              <option value="">Tất cả</option>
              {EQUIPMENT_STATUSES.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="sm">Lọc</Button>
            <Button asChild size="sm" variant="ghost">
              <Link href="/manage/equipment">Xóa lọc</Link>
            </Button>
          </div>
        </div>
      </form>

      {/* Equipment Cards Grid */}
      {items.length === 0 ? (
        <EmptyState
          icon={<Camera className="h-6 w-6" aria-hidden="true" />}
          title="Chưa có thiết bị"
          description="Thêm máy ảnh, ống kính hoặc phụ kiện đầu tiên, hoặc thử xóa bộ lọc."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((row) => {
            const categoryLabel = equipmentCategoryLabel(row.category);
            const roiRow = roiByEquipmentId.get(row.id);
            const itemRoi = roiRow?.roi ?? roiPercent(roiRow?.revenue ?? 0, row.purchasePrice);
            const accessories = parseAccessories(row.accessories);
            const isBrokenEven = (itemRoi ?? 0) >= 100;

            return (
              <article
                key={row.id}
                className="flex flex-col justify-between gap-4 rounded-lg border border-border bg-surface p-4"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <Badge tone="neutral">{categoryLabel}</Badge>
                    <Badge tone={statusTone(row.status)}>
                      {EQUIPMENT_STATUS_LABELS[row.status] ?? row.status}
                    </Badge>
                  </div>

                  <div>
                    <Link
                      href={`/manage/equipment/${row.id}`}
                      className="text-base font-semibold text-foreground hover:text-primary"
                    >
                      {row.name}
                    </Link>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="font-mono">{row.serialNumber}</span>
                      <span>·</span>
                      <span>{row.branchName}</span>
                    </div>
                  </div>

                  {/* Pricing Grid: Daily Rate / Deposit / Purchase Price */}
                  <dl className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-surface-muted/50 p-2.5 text-xs">
                    <div>
                      <dt className="text-muted-foreground">Giá / ngày</dt>
                      <dd className="mt-0.5 font-semibold text-foreground">
                        {row.dailyRate > 0 ? <Money value={row.dailyRate} /> : "Chưa đặt"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Tiền cọc</dt>
                      <dd className="mt-0.5 font-semibold text-foreground">
                        {row.depositRequired > 0 ? <Money value={row.depositRequired} /> : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Giá mua</dt>
                      <dd className="mt-0.5 font-semibold text-foreground">
                        {row.purchasePrice > 0 ? <Money value={row.purchasePrice} /> : "—"}
                      </dd>
                    </div>
                  </dl>

                  {/* Accessories Pills */}
                  {accessories.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {accessories.slice(0, 5).map((acc) => (
                        <span
                          key={acc}
                          className="rounded-md bg-surface-muted px-2 py-0.5 text-[11px] text-muted-foreground"
                        >
                          {acc}
                        </span>
                      ))}
                      {accessories.length > 5 && (
                        <span className="rounded-md bg-surface-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                          +{accessories.length - 5}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Per-item ROI progress */}
                  {row.purchasePrice > 0 && (
                    <div className="space-y-1.5 rounded-lg border border-border/70 bg-surface-muted/30 p-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-muted-foreground">
                          Hoàn vốn ({roiRow?.rentalCount ?? 0} lượt thuê)
                        </span>
                        <span
                          className={`font-semibold tabular-nums ${
                            isBrokenEven
                              ? "text-[var(--pill-positive-fg)]"
                              : "text-foreground"
                          }`}
                        >
                          {itemRoi ?? 0}%{isBrokenEven ? " · Đã hoàn vốn" : ""}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className={`h-full rounded-full ${
                            isBrokenEven ? "bg-[var(--positive)]" : "bg-primary"
                          }`}
                          style={{ width: `${Math.min(100, Math.max(0, itemRoi ?? 0))}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] text-muted-foreground">
                        <span>
                          Thu: <Money value={roiRow?.revenue ?? 0} />
                        </span>
                        <span>
                          Vốn: <Money value={row.purchasePrice} />
                        </span>
                      </div>
                    </div>
                  )}

                  {row.notes && (
                    <p className="line-clamp-2 text-xs text-muted-foreground">{row.notes}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/manage/equipment/${row.id}`}>Lịch sử</Link>
                  </Button>
                  <div className="flex items-center gap-2">
                    <EquipmentQrButton
                      id={row.id}
                      name={row.name}
                      serialNumber={row.serialNumber}
                      categoryLabel={categoryLabel}
                    />
                    {canManage ? <EquipmentSheet equipment={row} branches={actor.branches} /> : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
