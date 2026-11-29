import { NextResponse } from "next/server";
import { readJsonBody } from "@/lib/drive/http";
import { getDb } from "@/lib/db/client";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { assertSameOrigin } from "@/lib/http/security";
import {
  createWebsiteLead,
  WebsiteRateLimitError,
} from "@/lib/services/website-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  try {
    assertSameOrigin(request);
    const { slug } = await params;
    const body = await readJsonBody(request, 8192);
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "127.0.0.1";
    const result = createWebsiteLead(getDb(), slug, body, ip);
    return NextResponse.json({ ok: true, id: result.id });
  } catch (error) {
    if (error instanceof WebsiteRateLimitError) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    if (error instanceof NotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Không thể gửi yêu cầu lúc này." },
      { status: 500 },
    );
  }
}
