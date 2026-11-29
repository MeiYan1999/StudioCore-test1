"use server";

import { revalidatePath } from "next/cache";
import {
  getFormString,
  getFormStrings,
  type ActionState,
} from "@/lib/actions/action-state";
import { getActorContext } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import {
  cancelEquipmentRental,
  checkOutEquipmentRental,
  createEquipmentRental,
  returnEquipmentRental,
} from "@/lib/services/equipment-rental-service";
import { parseVietnamDateTimeLocal } from "@/lib/utils";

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

function revalidateRentals() {
  revalidatePath("/manage/equipment/rentals");
  revalidatePath("/manage/equipment");
}

export async function createEquipmentRentalAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActorContext();
  if (!actor) return { status: "error", message: "Phiên đăng nhập đã hết hạn." };

  try {
    const startAt = parseVietnamDateTimeLocal(getFormString(formData, "startAt"));
    const endAt = parseVietnamDateTimeLocal(getFormString(formData, "endAt"));
    if (!startAt || !endAt) throw new ValidationError("Chọn thời gian nhận và trả thiết bị.");
    const notes = getFormString(formData, "notes");
    if (notes.length > 1000) throw new ValidationError("Ghi chú tối đa 1000 ký tự.");
    const customerName = getFormString(formData, "customerName");
    if (customerName.length > 150) throw new ValidationError("Tên khách tối đa 150 ký tự.");
    const customerPhone = getFormString(formData, "customerPhone");
    if (customerPhone.length > 30) throw new ValidationError("Số điện thoại tối đa 30 ký tự.");

    createEquipmentRental(getDb(), actor, {
      branchId: getFormString(formData, "branchId"),
      customerId: getFormString(formData, "customerId") || undefined,
      customerName,
      customerPhone,
      startAt,
      endAt,
      equipmentIds: getFormStrings(formData, "equipmentIds"),
      deposit: parseMoney(getFormString(formData, "deposit")),
      notes,
    });
    revalidateRentals();
    return { status: "success", message: "Đã tạo đơn thuê thiết bị." };
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }
}

export async function checkOutEquipmentRentalAction(rentalId: string): Promise<ActionState> {
  const actor = await getActorContext();
  if (!actor) return { status: "error", message: "Phiên đăng nhập đã hết hạn." };
  try {
    checkOutEquipmentRental(getDb(), actor, rentalId);
    revalidateRentals();
    return { status: "success", message: "Đã giao thiết bị cho khách." };
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }
}

export async function cancelEquipmentRentalAction(rentalId: string): Promise<ActionState> {
  const actor = await getActorContext();
  if (!actor) return { status: "error", message: "Phiên đăng nhập đã hết hạn." };
  try {
    cancelEquipmentRental(getDb(), actor, rentalId);
    revalidateRentals();
    return { status: "success", message: "Đã hủy đơn thuê." };
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }
}

export async function returnEquipmentRentalAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActorContext();
  if (!actor) return { status: "error", message: "Phiên đăng nhập đã hết hạn." };
  try {
    const notes = getFormString(formData, "notes");
    if (notes.length > 1000) throw new ValidationError("Ghi chú tối đa 1000 ký tự.");
    returnEquipmentRental(getDb(), actor, getFormString(formData, "rentalId"), {
      damagedEquipmentIds: getFormStrings(formData, "damagedEquipmentIds"),
      extraFee: parseMoney(getFormString(formData, "extraFee")),
      notes,
    });
    revalidateRentals();
    return { status: "success", message: "Đã nhận lại thiết bị." };
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }
}
