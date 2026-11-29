import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { readJsonBody } from "@/lib/drive/http";
import { assertSameOrigin } from "@/lib/http/security";
import {
  getPublicWebsite,
  recordWebsiteEvent,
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
    const body = await readJsonBody(request, 1024);
    if (body.type !== "contact_click") {
      return NextResponse.json(
        { error: "Sự kiện website không hợp lệ." },
        { status: 400 },
      );
    }
    const db = getDb();
    const website = getPublicWebsite(db, slug);
    if (!website) {
      return NextResponse.json(
        { error: "Website không khả dụng." },
        { status: 404 },
      );
    }
    recordWebsiteEvent(db, website.tenantId, "contact_click");
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Không thể ghi nhận sự kiện." },
      { status: 400 },
    );
  }
}
