"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActor } from "../auth/session";
import { getDb } from "../db/client";
import { AuthorizationError, NotFoundError, ValidationError } from "../errors";
import { savePortalClientNotes } from "../services/customer-portal-service";
import { setBookingPortal, updateProduction } from "../services/production-service";
import { acceptProposal, createProposal, revokeProposal } from "../services/proposal-service";
import { getFormString, getFormStrings, type ActionState } from "./action-state";

function errorState(error: unknown): ActionState {
  if (error instanceof AuthorizationError || error instanceof NotFoundError || error instanceof ValidationError) {
    return { status: "error", message: error.message };
  }
  console.error("[CRM] Không thể lưu thay đổi.", error instanceof Error ? error.name : "UnknownError");
  return { status: "error", message: "Không thể lưu thay đổi. Vui lòng thử lại." };
}

function localJson(form: FormData, key: string): unknown {
  try {
    return JSON.parse(getFormString(form, key));
  } catch {
    throw new ValidationError("Danh sách gói hoặc dịch vụ thêm không hợp lệ.");
  }
}

export async function createProposalAction(_: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireActor();
  const get = (key: string) => getFormString(form, key);
  try {
    createProposal(getDb(), actor, {
      title: get("title"), clientName: get("clientName"), clientPhone: get("clientPhone"),
      clientEmail: get("clientEmail").trim(), eventDate: get("eventDate"), intro: get("intro"), terms: get("terms"),
      branchId: get("branchId"), depositPercent: get("depositPercent") === "" ? undefined : Number(get("depositPercent")),
      startTime: get("startTime"), endTime: get("endTime"),
      packagesJson: localJson(form, "packagesJson"), addonsJson: localJson(form, "addonsJson"),
    });
  } catch (error) {
    return errorState(error);
  }
  revalidatePath("/crm/de-xuat");
  redirect("/crm/de-xuat?created=1");
}

export async function revokeProposalAction(id: string, _: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireActor();
  if (!form.has("confirm")) return { status: "error", message: "Hãy xác nhận thu hồi liên kết." };
  try {
    revokeProposal(getDb(), actor, id);
    revalidatePath("/crm/de-xuat");
    return { status: "success", message: "Đã thu hồi liên kết." };
  } catch (error) {
    return errorState(error);
  }
}

export async function acceptProposalAction(token: string, _: ActionState, form: FormData): Promise<ActionState> {
  if (!form.has("agree")) return { status: "error", message: "Vui lòng đồng ý với báo giá và điều khoản trước khi xác nhận." };
  try {
    acceptProposal(getDb(), token, {
      packageId: getFormString(form, "packageId"), addonIds: getFormStrings(form, "addonIds"),
      signatureName: getFormString(form, "signatureName"),
    });
  } catch (error) {
    return errorState(error);
  }
  revalidatePath("/crm/de-xuat");
  redirect(`/khach/${token}`);
}

export async function updateProductionAction(id: string, section: string, _: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireActor();
  const get = (key: string) => getFormString(form, key);
  const sections = {
    printLab: { status: get("status"), items: get("items"), labName: get("labName"), dueAt: get("dueAt") },
    rawStorage: { driveLabel: get("driveLabel"), folderPath: get("folderPath"), backupLocation: get("backupLocation"),
      backedUpSecondCopy: form.has("backedUpSecondCopy") },
    bridalFitting: { status: get("status"), fittingAt: get("fittingAt"), dressCodes: get("dressCodes"),
      measurements: get("measurements"), tailorNote: get("tailorNote") },
    salesCommission: { repName: get("repName"), ratePercent: Number(get("ratePercent") || 5), paid: form.has("paid") },
  };
  if (!Object.hasOwn(sections, section)) return { status: "error", message: "Tab hậu kỳ không hợp lệ." };
  try {
    updateProduction(getDb(), actor, id, { [section]: sections[section as keyof typeof sections] });
    revalidatePath("/crm/hau-ky");
    return { status: "success", message: "Đã lưu hậu kỳ." };
  } catch (error) {
    return errorState(error);
  }
}

export async function setBookingPortalAction(id: string, enabled: boolean): Promise<ActionState> {
  const actor = await requireActor();
  try {
    setBookingPortal(getDb(), actor, id, enabled);
    revalidatePath("/crm/hau-ky");
    return { status: "success", message: enabled ? "Đã tạo liên kết cổng khách." : "Đã thu hồi liên kết." };
  } catch (error) {
    return errorState(error);
  }
}

export async function saveClientNotesAction(token: string, _: ActionState, form: FormData): Promise<ActionState> {
  try {
    savePortalClientNotes(getDb(), token, getFormString(form, "clientNotes"));
    revalidatePath(`/khach/${token}`);
    return { status: "success", message: "Đã gửi ghi chú cho studio." };
  } catch (error) {
    return errorState(error);
  }
}
