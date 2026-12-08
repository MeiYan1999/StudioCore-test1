import { NextResponse } from "next/server";
import { hasPermission } from "@/lib/auth/permissions";
import { getActorContext } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { getGoogleSyncStatus } from "@/lib/services/google-calendar-sync-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const actor = await getActorContext();
  if (!actor) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!hasPermission(actor.permissions, "lichchup.xem")) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  return NextResponse.json(getGoogleSyncStatus(getDb(), actor.tenantId), { headers: { "Cache-Control": "no-store" } });
}
