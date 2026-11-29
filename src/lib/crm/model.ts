import { z } from "zod";
import { normalizeVietnamesePhone } from "../utils/phone";

export const PRINT_STATUSES = {
  pending: "Chưa gửi lab",
  sent_to_lab: "Đã gửi xưởng in",
  printing: "Xưởng đang in",
  received: "Đã nhận & kiểm lỗi",
  delivered: "Khách đã nhận hàng",
} as const;

export const FITTING_STATUSES = {
  scheduled: "Đã hẹn thử",
  fitted: "Đã thử váy",
  altering: "Đang chỉnh sửa",
  ready: "Sẵn sàng giao",
} as const;

const text = (max: number) => z.string().trim().max(max);
const date = z.iso.date();
const optionalDate = z.union([date, z.literal("")]);
const money = z.number().int().min(0).max(1_000_000_000_000);
const percent = z.number().min(0).max(100);

export const productionSchemas = {
  printLab: z.strictObject({
    status: z.enum(Object.keys(PRINT_STATUSES) as (keyof typeof PRINT_STATUSES)[]),
    items: text(2000),
    labName: text(150),
    dueAt: optionalDate,
  }).partial(),
  rawStorage: z.strictObject({
    driveLabel: text(150),
    folderPath: text(500),
    backupLocation: text(500),
    backedUpSecondCopy: z.boolean(),
  }).partial(),
  bridalFitting: z.strictObject({
    status: z.enum(["scheduled", "fitted", "altering", "ready"]),
    fittingAt: optionalDate,
    dressCodes: text(500),
    measurements: text(500),
    tailorNote: text(2000),
  }).partial(),
  salesCommission: z.strictObject({
    repName: text(150),
    ratePercent: percent,
    paid: z.boolean(),
  }).partial(),
};

export const productionPatchSchema = z.strictObject(productionSchemas)
  .partial()
  .refine((value) => Object.values(value).some((section) => Object.keys(section).length > 0), "Không có dữ liệu hậu kỳ để lưu.");

export type ProductionPatch = z.infer<typeof productionPatchSchema>;
export type ProductionSection = keyof ProductionPatch;
export type Questionnaire = ProductionPatch & {
  salesCommission?: ProductionPatch["salesCommission"] & { amount?: number };
  clientNotes?: string;
  [key: string]: unknown;
};

const pricedItem = { id: text(64).min(1), name: text(150).min(1), price: money };
const uniqueItems = (items: { id: string }[]) => new Set(items.map(({ id }) => id)).size === items.length;
const time = z.union([z.iso.time({ precision: -1 }), z.literal("")]);

export const proposalSchema = z.strictObject({
  branchId: text(120).min(1),
  title: text(150).min(1, "Hãy nhập tiêu đề."),
  clientName: text(120).min(1, "Hãy nhập tên khách hàng."),
  clientPhone: text(30).transform((value) => normalizeVietnamesePhone(value) ?? "").pipe(z.string().min(1, "Số điện thoại khách hàng không hợp lệ.")),
  clientEmail: z.union([z.email(), z.literal("")]),
  eventDate: optionalDate,
  startTime: time.default(""),
  endTime: time.default(""),
  depositPercent: percent.default(30),
  intro: text(4000),
  terms: text(8000),
  packagesJson: z.array(z.strictObject({ ...pricedItem, description: text(2000) })).min(1).max(12).refine(uniqueItems),
  addonsJson: z.array(z.strictObject({ ...pricedItem, note: text(2000) })).max(20).refine(uniqueItems),
}).refine(
  ({ eventDate, startTime, endTime }) => (!startTime && !endTime) || Boolean(eventDate && startTime && endTime && endTime > startTime),
  { message: "Lịch chụp cần ngày, giờ bắt đầu và giờ kết thúc hợp lệ." },
);

export type ProposalInput = z.infer<typeof proposalSchema>;
export type ProposalSelection = {
  packageId: string;
  addonIds: string[];
  signatureName: string;
};

export const proposalSelectionSchema: z.ZodType<ProposalSelection> = z.strictObject({
  packageId: text(64).min(1, "Hãy chọn một gói dịch vụ."),
  addonIds: z.array(text(64).min(1)).max(20),
  signatureName: text(120).min(2, "Hãy nhập họ tên để xác nhận."),
});

export const clientNotesSchema = text(3000);

export function commissionAmount(price: number, rate: number = 5) {
  return Math.round(price * rate / 100);
}

export function quoteDeposit(total: number, depositPercent: number) {
  return Math.round(total * depositPercent / 100);
}
