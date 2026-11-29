import { and, eq, isNull } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { authenticate } from "@/lib/auth/login-service";
import { getActorFromToken } from "@/lib/auth/session-core";
import type { ActorContext } from "@/lib/auth/types";
import type { AppDb } from "@/lib/db/client";
import { AuthorizationError } from "@/lib/errors";
import { activityLogs, settings } from "@/lib/db/schema";
import {
  getBusinessMode,
  setBusinessMode,
} from "@/lib/services/settings-service";
import { createTestDb } from "../helpers/test-db";

let db: AppDb;
let studioOwner: ActorContext;
let otherStudioOwner: ActorContext;
let receptionist: ActorContext;

async function login(email: string, ip: string): Promise<ActorContext> {
  const result = await authenticate(
    db,
    { mode: "password", identifier: email, secret: "Demo@123" },
    { ip, userAgent: "vitest-business-modes" },
  );
  if (!result.ok) throw new Error(result.error);
  const actor = await getActorFromToken(db, result.token);
  if (!actor) throw new Error("Không dựng actor");
  return actor;
}

beforeAll(async () => {
  db = createTestDb();
  studioOwner = await login("owner@studiocore.demo", "192.0.2.180");
  otherStudioOwner = await login(
    "owner@studiobinhminh.demo",
    "192.0.2.181",
  );
  receptionist = await login("letan@studiocore.demo", "192.0.2.182");
});

describe("business mode settings", () => {
  it("reads studio as the default, saves the mode and audits the change", () => {
    expect(getBusinessMode(db, studioOwner.tenantId)).toBe("studio");

    setBusinessMode(db, studioOwner, "makeup");

    expect(getBusinessMode(db, studioOwner.tenantId)).toBe("makeup");
    const storedMode = db
      .select()
      .from(settings)
      .where(
        and(
          eq(settings.tenantId, studioOwner.tenantId),
          eq(settings.key, "business_mode"),
          isNull(settings.branchId),
        ),
      )
      .get();
    expect(storedMode?.value).toBe("makeup");
    const audit = db
      .select()
      .from(activityLogs)
      .where(
        and(
          eq(activityLogs.tenantId, studioOwner.tenantId),
          eq(activityLogs.action, "settings.business_mode.update"),
        ),
      )
      .get();
    expect(audit?.actorId).toBe(studioOwner.staffId);
    expect(audit?.entityId).toBe("business_mode");
    expect(JSON.parse(audit?.metadata ?? "{}")).toEqual({
      from: "studio",
      to: "makeup",
    });
  });

  it("rejects users without settings.manage", () => {
    expect(receptionist.permissions).not.toContain("settings.manage");
    expect(() => setBusinessMode(db, receptionist, "rental")).toThrow(
      AuthorizationError,
    );
    expect(getBusinessMode(db, studioOwner.tenantId)).toBe("makeup");
  });

  it("keeps each tenant's business mode isolated", () => {
    setBusinessMode(db, studioOwner, "freelancer");
    setBusinessMode(db, otherStudioOwner, "rental");

    expect(getBusinessMode(db, studioOwner.tenantId)).toBe("freelancer");
    expect(getBusinessMode(db, otherStudioOwner.tenantId)).toBe("rental");
  });
});
