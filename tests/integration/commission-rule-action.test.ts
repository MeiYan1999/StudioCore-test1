import { beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { saveCommissionRuleAction } from "@/lib/actions/payroll-hr-actions";
import { authenticate } from "@/lib/auth/login-service";
import { getActorContext } from "@/lib/auth/session";
import { getActorFromToken } from "@/lib/auth/session-core";
import { getDb, type AppDb } from "@/lib/db/client";
import { commissionRules } from "@/lib/db/schema";
import { createTestDb } from "../helpers/test-db";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getActorContext: vi.fn() }));
vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

let db: AppDb;

function ruleForm(name: string, active: boolean): FormData {
  const formData = new FormData();
  formData.set("name", name);
  formData.set("role", "photographer");
  formData.set("type", "percent");
  formData.set("value", "8");
  formData.set("effectiveFrom", "2026-01-01T00:00");
  if (active) formData.set("active", "on");
  return formData;
}

function savedRule(name: string) {
  return db.select().from(commissionRules).where(eq(commissionRules.name, name)).get();
}

beforeAll(async () => {
  db = createTestDb();
  const result = await authenticate(
    db,
    { mode: "password", identifier: "owner@studiocore.demo", secret: "Demo@123" },
    { ip: "192.0.2.130", userAgent: "vitest-commission-rule-action" },
  );
  if (!result.ok) throw new Error(result.error);
  const owner = await getActorFromToken(db, result.token);
  if (!owner) throw new Error("Không dựng actor");
  vi.mocked(getDb).mockReturnValue(db);
  vi.mocked(getActorContext).mockResolvedValue(owner);
});

describe("saveCommissionRuleAction", () => {
  it("lưu rule không hoạt động khi bỏ tick Đang hoạt động", async () => {
    const result = await saveCommissionRuleAction({ status: "idle" }, ruleForm("Rule bỏ tick", false));
    expect(result.status).toBe("success");
    expect(savedRule("Rule bỏ tick")?.active).toBe(false);
  });

  it("lưu rule hoạt động khi tick Đang hoạt động", async () => {
    const result = await saveCommissionRuleAction({ status: "idle" }, ruleForm("Rule có tick", true));
    expect(result.status).toBe("success");
    expect(savedRule("Rule có tick")?.active).toBe(true);
  });
});
