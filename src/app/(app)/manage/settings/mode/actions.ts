"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db/client";
import {
  businessModeSaveRedirectTarget,
  isBusinessMode,
} from "@/lib/business-modes";
import { ValidationError } from "@/lib/errors";
import { requireActor } from "@/lib/auth/session";
import { setBusinessMode } from "@/lib/services/settings-service";

export async function chooseBusinessModeAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const mode = formData.get("mode");
  if (typeof mode !== "string" || !isBusinessMode(mode)) {
    throw new ValidationError("Mô hình kinh doanh không hợp lệ.");
  }

  setBusinessMode(getDb(), actor, mode);
  revalidatePath("/manage", "layout");
  redirect(businessModeSaveRedirectTarget(actor.permissions));
}
