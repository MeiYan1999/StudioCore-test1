import { z } from "zod";
import { websiteConfigSchema } from "@/lib/website/config";

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

export const websiteSaveSchema = z.object({
  config: websiteConfigSchema,
  template: z.string().trim().max(80).nullable(),
});

export const websiteLeadSchema = z.object({
  name: z.string().trim().min(2, "Vui lòng nhập họ tên.").max(120),
  phone: z.string().trim().min(1, "Vui lòng nhập số điện thoại.").max(40),
  preferredDate: z
    .string()
    .trim()
    .max(10)
    .nullable()
    .optional()
    .transform((value) => value || null)
    .refine((value) => value === null || isoDate.test(value), {
      message: "Ngày mong muốn không hợp lệ.",
    }),
  serviceId: z
    .string()
    .trim()
    .max(100)
    .nullable()
    .optional()
    .transform((value) => value || null),
  message: z.string().trim().max(2000).default(""),
  voucherCode: z
    .string()
    .trim()
    .max(24)
    .nullable()
    .optional()
    .transform((value) => value || null),
});

export type WebsiteLeadInput = z.infer<typeof websiteLeadSchema>;
