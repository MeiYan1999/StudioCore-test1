import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { licenseContacts, licenseDevices, licenseKeys } from "@/lib/db/schema";
import { getActorContext } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { normalizeHwid } from "@/lib/license/service";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function requirePlatformAdmin() {
  const actor = await getActorContext();
  if (!actor || !hasPermission(actor.permissions, "tenants.manage")) return null;
  return actor;
}

export async function PATCH(req: Request, ctx: Ctx) {
  if (!(await requirePlatformAdmin())) {
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  }
  const { id } = await ctx.params;
  const db = getDb();
  const row = db.select().from(licenseKeys).where(eq(licenseKeys.id, id)).get();
  if (!row) return NextResponse.json({ ok: false, error: "Không tìm thấy key" }, { status: 404 });

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    // body rỗng
  }
  const action = String(body.action ?? "");

  if (action === "extend") {
    const days = Math.max(1, Math.min(3650, Number(body.days) || 30));
    const now = Date.now();
    const base = row.expiresAt ? Math.max(now, row.expiresAt.getTime()) : now;
    db.update(licenseKeys)
      .set({ expiresAt: new Date(base + days * 86400000), updatedAt: new Date() })
      .where(eq(licenseKeys.id, id))
      .run();
    return NextResponse.json({ ok: true });
  }

  if (action === "set_expiry") {
    const raw = String(body.date ?? "").trim();
    if (raw === "") {
      db.update(licenseKeys)
        .set({ expiresAt: null, updatedAt: new Date() })
        .where(eq(licenseKeys.id, id))
        .run();
      return NextResponse.json({ ok: true });
    }
    const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return NextResponse.json({ ok: false, error: "Ngày dạng YYYY-MM-DD" });
    const endOfDay = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59));
    db.update(licenseKeys)
      .set({ expiresAt: endOfDay, updatedAt: new Date() })
      .where(eq(licenseKeys.id, id))
      .run();
    return NextResponse.json({ ok: true });
  }

  if (action === "set_hwid") {
    const hwid = normalizeHwid(body.hwid);
    if (!hwid) return NextResponse.json({ ok: false, error: "HWID trống" });
    db.update(licenseKeys)
      .set({ hwid, updatedAt: new Date() })
      .where(eq(licenseKeys.id, id))
      .run();
    db.delete(licenseDevices).where(eq(licenseDevices.keyId, id)).run();
    return NextResponse.json({ ok: true });
  }

  if (action === "toggle") {
    db.update(licenseKeys)
      .set({ active: !row.active, updatedAt: new Date() })
      .where(eq(licenseKeys.id, id))
      .run();
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: false, error: "action không hợp lệ" });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  if (!(await requirePlatformAdmin())) {
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  }
  const { id } = await ctx.params;
  const db = getDb();
  db.delete(licenseDevices).where(eq(licenseDevices.keyId, id)).run();
  db.delete(licenseContacts).where(eq(licenseContacts.keyId, id)).run();
  db.delete(licenseKeys).where(eq(licenseKeys.id, id)).run();
  return NextResponse.json({ ok: true });
}
