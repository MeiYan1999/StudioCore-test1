export const EQUIPMENT_CATEGORY_OPTIONS = [
  { key: "body", label: "Body máy ảnh / quay" },
  { key: "lens", label: "Ống kính (Lens)" },
  { key: "lighting", label: "Đèn & Modifier" },
  { key: "gimbal", label: "Gimbal / Tripod" },
  { key: "audio", label: "Âm thanh / Mic" },
  { key: "accessory", label: "Pin / Thẻ / Phụ kiện" },
  { key: "combo", label: "Combo Kit" },
  { key: "wedding_dress", label: "Váy cưới / Bridal" },
  { key: "ao_dai", label: "Áo dài cặp / Ăn hỏi" },
  { key: "vest", label: "Vest chú rể / Suit" },
  { key: "bridal_acc", label: "Phụ kiện cưới (Lúp, Vương miện)" },
] as const;

export type EquipmentCategory = (typeof EQUIPMENT_CATEGORY_OPTIONS)[number]["key"];

export const EQUIPMENT_CATEGORY_KEYS = EQUIPMENT_CATEGORY_OPTIONS.map((option) => option.key) as [
  EquipmentCategory,
  ...EquipmentCategory[],
];

/** Categories used before the 11-category catalogue, mapped to their replacement. */
const LEGACY_CATEGORIES: Record<string, EquipmentCategory> = {
  camera: "body",
  light: "lighting",
  other: "accessory",
};

export function normalizeEquipmentCategory(value: string): EquipmentCategory {
  if ((EQUIPMENT_CATEGORY_KEYS as string[]).includes(value)) return value as EquipmentCategory;
  return LEGACY_CATEGORIES[value] ?? "accessory";
}

export function equipmentCategoryLabel(value: string): string {
  const key = normalizeEquipmentCategory(value);
  return EQUIPMENT_CATEGORY_OPTIONS.find((option) => option.key === key)?.label ?? value;
}

export const MAINTENANCE_KINDS = [
  { key: "repair", label: "Sửa chữa kỹ thuật" },
  { key: "cleaning", label: "Vệ sinh / Giặt hấp" },
  { key: "calibration", label: "Cân chỉnh / Bóp sửa" },
  { key: "damage", label: "Hư hỏng từ khách thuê" },
] as const;

export type MaintenanceKind = (typeof MAINTENANCE_KINDS)[number]["key"];

export const MAINTENANCE_KIND_LABELS: Record<string, string> = Object.fromEntries(
  MAINTENANCE_KINDS.map((kind) => [kind.key, kind.label]),
);

export type RentalDiscount = { percent: number; amount: number; label: string | null };

/** Weekly (7+ days) and multi-day (3+ days) discounts, rounded to the nearest 1.000 đ. */
export function multiDayDiscount(baseAmount: number, rentalDays: number): RentalDiscount {
  if (baseAmount <= 0) return { percent: 0, amount: 0, label: null };
  if (rentalDays >= 7) {
    return {
      percent: 20,
      amount: 1000 * Math.round((0.2 * baseAmount) / 1000),
      label: "Ưu đãi thuê tuần (-20%)",
    };
  }
  if (rentalDays >= 3) {
    return {
      percent: 10,
      amount: 1000 * Math.round((0.1 * baseAmount) / 1000),
      label: "Ưu đãi thuê từ 3 ngày (-10%)",
    };
  }
  return { percent: 0, amount: 0, label: null };
}

/** Share of the purchase price earned back through rentals, in percent. */
export function roiPercent(revenue: number, purchasePrice: number): number | null {
  if (purchasePrice <= 0) return null;
  return Math.round((revenue / purchasePrice) * 1000) / 10;
}

export type RentalRiskLevel = "new" | "low" | "medium" | "high";

export type RentalRiskCounts = {
  totalOrders: number;
  cancelled: number;
  lateReturns: number;
  damaged: number;
  overdueNow: number;
};

export function rentalRiskLevel(counts: RentalRiskCounts): RentalRiskLevel {
  if (counts.totalOrders === 0) return "new";
  if (counts.overdueNow > 0 || counts.damaged >= 2 || counts.lateReturns >= 3) return "high";
  if (counts.damaged > 0 || counts.lateReturns > 0 || counts.cancelled >= 2) return "medium";
  return "low";
}

export const RENTAL_RISK_LABELS: Record<RentalRiskLevel, string> = {
  new: "Khách mới, chưa có lịch sử thuê",
  low: "Rủi ro thấp",
  medium: "Cần lưu ý",
  high: "Rủi ro cao",
};
