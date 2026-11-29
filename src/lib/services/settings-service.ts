import { and, eq, isNull } from "drizzle-orm";
import type { AppDb } from "../db/client";
import { settings } from "../db/schema";
import { assertPermission } from "../auth/permissions";
import type { ActorContext } from "../auth/types";
import { ValidationError } from "../errors";
import { writeAudit } from "../audit";
import {
  isBusinessMode,
  normalizeBusinessMode,
  type BusinessMode,
} from "../business-modes";
import { setTenantSetting } from "./settings-write-service";

export function getTenantSettings(
  db: AppDb,
  tenantId: string,
): Record<string, string> {
  const rows = db
    .select({ key: settings.key, value: settings.value })
    .from(settings)
    .where(and(eq(settings.tenantId, tenantId), isNull(settings.branchId)))
    .all();

  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

export function getBusinessMode(db: AppDb, tenantId: string): BusinessMode {
  return normalizeBusinessMode(getTenantSettings(db, tenantId).business_mode);
}

export function setBusinessMode(
  db: AppDb,
  actor: ActorContext,
  mode: string,
): void {
  assertPermission(actor, "settings.manage");
  if (!isBusinessMode(mode)) {
    throw new ValidationError("Mô hình kinh doanh không hợp lệ.");
  }

  const previousMode = getBusinessMode(db, actor.tenantId);
  db.transaction((tx) => {
    setTenantSetting(tx, actor.tenantId, "business_mode", mode);
  });
  writeAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.staffId,
    branchId: null,
    action: "settings.business_mode.update",
    entity: "settings",
    entityId: "business_mode",
    metadata: { from: previousMode, to: mode },
  });
}
