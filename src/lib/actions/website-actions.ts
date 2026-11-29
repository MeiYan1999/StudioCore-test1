"use server";

import { revalidatePath } from "next/cache";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import {
  saveWebsiteConfig,
  setWebsiteEnabled,
} from "@/lib/services/website-service";

type WebsiteActionResult =
  | {
      ok: true;
      message: string;
      config: ReturnType<typeof saveWebsiteConfig>["config"];
      template: string | null;
    }
  | { ok: false; message: string };

function actionError(error: unknown): string {
  if (
    error instanceof AuthorizationError ||
    error instanceof NotFoundError ||
    error instanceof ValidationError
  ) {
    return error.message;
  }
  return "Không thể lưu website. Vui lòng thử lại.";
}

export async function saveWebsiteAction(
  input: unknown,
): Promise<WebsiteActionResult> {
  const actor = await requireActor();
  try {
    const website = saveWebsiteConfig(getDb(), actor, input);
    revalidatePath("/manage/website");
    revalidatePath("/website-studio");
    revalidatePath(`/s/${website.slug}`);
    return {
      ok: true,
      message: "Đã lưu thay đổi.",
      config: website.config,
      template: website.template,
    };
  } catch (error) {
    return { ok: false, message: actionError(error) };
  }
}

export async function setWebsiteEnabledAction(
  enabled: boolean,
): Promise<WebsiteActionResult> {
  const actor = await requireActor();
  try {
    if (typeof enabled !== "boolean") {
      throw new ValidationError("Trạng thái website không hợp lệ.");
    }
    const website = setWebsiteEnabled(getDb(), actor, enabled);
    revalidatePath("/manage/website");
    revalidatePath("/website-studio");
    revalidatePath(`/s/${website.slug}`);
    return {
      ok: true,
      message: enabled ? "Website đã được kích hoạt." : "Website đã tạm dừng.",
      config: website.config,
      template: website.template,
    };
  } catch (error) {
    return { ok: false, message: actionError(error) };
  }
}
