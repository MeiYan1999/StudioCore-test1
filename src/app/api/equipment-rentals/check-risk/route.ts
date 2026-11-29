import { NextResponse } from "next/server";
import { getActorContext } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import { checkRentalRisk } from "@/lib/services/equipment-rental-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function errorResponse(error: unknown): Response {
  if (error instanceof AuthorizationError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  if (error instanceof ValidationError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (error instanceof NotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  return NextResponse.json({ error: "Không thể thực hiện thao tác." }, { status: 500 });
}

export async function GET(request: Request): Promise<Response> {
  const actor = await getActorContext();
  if (!actor) return NextResponse.json({ error: "Phiên đăng nhập đã hết hạn." }, { status: 401 });
  try {
    const phone = new URL(request.url).searchParams.get("phone") ?? "";
    return NextResponse.json(checkRentalRisk(getDb(), actor, phone), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
