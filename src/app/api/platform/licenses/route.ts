import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { licenseKeys } from "@/lib/db/schema";
import { getActorContext } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { generateKey, listKeysForAdmin, normalizeHwid } from "@/lib/license/service";

export const dynamic = "force-dynamic";

async function requirePlatformAdmin() {
  const actor = await getActorContext();
  if (!actor || !hasPermission(actor.permissions, "tenants.manage")) return null;
  return actor;
}

export async function GET() {
  if (!(await requirePlatformAdmin())) {
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  }
  return NextResponse.json({ ok: true, keys: listKeysForAdmin() });
}

export async function POST(req: Request) {
  if (!(await requirePlatformAdmin())) {
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    // body rỗng
  }
  const count = Math.max(1, Math.min(100, Number(body.count) || 1));
  const isTest = String(body.mode ?? "") === "test";
  const days = isTest ? 7 : Math.max(0, Number(body.days ?? 365));
  const hwid = isTest ? "" : normalizeHwid(body.hwid);
  const note = String(body.note ?? "").slice(0, 200) || (isTest ? "Key test 7 ngày" : "");
  if (!isTest && !hwid) {
    return NextResponse.json({
      ok: false,
      error:
        "Cần nhập HWID (máy khách) — lấy ở màn hình nhập key của app (nút Sao chép). " +
        "Muốn tạo key dùng thử không khóa máy, bấm “Tạo key test 7 ngày”.",
    });
  }

  const db = getDb();
  const expiresAt = days > 0 ? new Date(Date.now() + days * 86400000) : null;
  const codeExists = (code: string) =>
    !!db.select({ id: licenseKeys.id }).from(licenseKeys).where(eq(licenseKeys.code, code)).get();

  const codes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    let code = generateKey();
    while (codeExists(code)) code = generateKey();
    db.insert(licenseKeys)
      .values({
        id: crypto.randomUUID(),
        code,
        hwid,
        note,
        plan: "lifetime",
        expiresAt,
        isTest,
      })
      .run();
    codes.push(code);
  }
  return NextResponse.json({ ok: true, codes });
}
