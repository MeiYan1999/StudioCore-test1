"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getFormString, type ActionState } from "@/lib/actions/action-state";
import { getActorContext } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import {
  cancelMakeupJob,
  completeMakeupJob,
  createMakeupJob,
} from "@/lib/services/makeup-job-service";
import { parseVietnamDateTimeLocal } from "@/lib/utils";

const sessionsSchema = z
  .array(
    z.object({
      label: z.string().max(80),
      startAt: z.string().max(40),
      durationMinutes: z.number().int(),
      location: z.string().max(200).optional(),
      artistId: z.string().max(80).optional(),
    }),
  )
  .max(10);

const feesSchema = z
  .array(z.object({ label: z.string().max(80), amount: z.number().int().min(0) }))
  .max(20);

function errorMessage(error: unknown): string {
  if (
    error instanceof AuthorizationError ||
    error instanceof ValidationError ||
    error instanceof NotFoundError
  ) {
    return error.message;
  }
  return "Không thể thực hiện thao tác. Vui lòng thử lại.";
}

function parseMoney(value: string): number {
  if (value.trim() === "") return 0;
  const amount = Number(value);
  if (!Number.isInteger(amount) || amount < 0) {
    throw new ValidationError("Số tiền không hợp lệ.");
  }
  return amount;
}

function parseJson<T>(schema: z.ZodType<T>, raw: string, message: string): T {
  try {
    const parsed = schema.safeParse(JSON.parse(raw || "[]"));
    if (parsed.success) return parsed.data;
  } catch {
    // Fall through to the validation error below.
  }
  throw new ValidationError(message);
}

export async function createMakeupJobAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActorContext();
  if (!actor) return { status: "error", message: "Phiên đăng nhập đã hết hạn." };

  try {
    const notes = getFormString(formData, "notes");
    if (notes.length > 1000) throw new ValidationError("Ghi chú tối đa 1000 ký tự.");
    const customerName = getFormString(formData, "customerName");
    if (customerName.length > 150) throw new ValidationError("Tên khách tối đa 150 ký tự.");
    const customerPhone = getFormString(formData, "customerPhone");
    if (customerPhone.length > 30) throw new ValidationError("Số điện thoại tối đa 30 ký tự.");

    const sessions = parseJson(
      sessionsSchema,
      getFormString(formData, "sessions"),
      "Danh sách buổi makeup không hợp lệ.",
    ).map((session) => {
      const startAt = parseVietnamDateTimeLocal(session.startAt);
      if (!startAt) {
        throw new ValidationError(`Chọn giờ bắt đầu cho buổi ${session.label || "makeup"}.`);
      }
      return { ...session, startAt };
    });
    const fees = parseJson(
      feesSchema,
      getFormString(formData, "fees"),
      "Số tiền phụ phí phải là số nguyên không âm.",
    );

    createMakeupJob(getDb(), actor, {
      branchId: getFormString(formData, "branchId"),
      customerId: getFormString(formData, "customerId") || undefined,
      customerName,
      customerPhone,
      basePrice: parseMoney(getFormString(formData, "basePrice")),
      deposit: parseMoney(getFormString(formData, "deposit")),
      notes,
      sessions,
      fees,
    });
    revalidatePath("/manage/makeup-jobs");
    return { status: "success", message: "Đã tạo job makeup." };
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }
}

async function runStatusAction(
  jobId: string,
  run: typeof completeMakeupJob,
  message: string,
): Promise<ActionState> {
  const actor = await getActorContext();
  if (!actor) return { status: "error", message: "Phiên đăng nhập đã hết hạn." };
  try {
    run(getDb(), actor, jobId);
    revalidatePath("/manage/makeup-jobs");
    return { status: "success", message };
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }
}

export async function completeMakeupJobAction(jobId: string): Promise<ActionState> {
  return runStatusAction(jobId, completeMakeupJob, "Đã hoàn thành job.");
}

export async function cancelMakeupJobAction(jobId: string): Promise<ActionState> {
  return runStatusAction(jobId, cancelMakeupJob, "Đã hủy job.");
}
