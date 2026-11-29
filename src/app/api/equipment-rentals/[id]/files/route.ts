import { NextResponse } from "next/server";
import { assertPermission } from "@/lib/auth/permissions";
import { getActorContext } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import { assertSameOrigin } from "@/lib/http/security";
import { listRentalFiles, uploadRentalFile } from "@/lib/services/equipment-rental-file-service";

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

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const actor = await getActorContext();
  if (!actor) return NextResponse.json({ error: "Phiên đăng nhập đã hết hạn." }, { status: 401 });
  try {
    const { id } = await params;
    return NextResponse.json(
      { files: listRentalFiles(getDb(), actor, id) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const actor = await getActorContext();
  if (!actor) return NextResponse.json({ error: "Phiên đăng nhập đã hết hạn." }, { status: 401 });
  try {
    assertSameOrigin(request);
    // Reject before the body is parsed into memory.
    assertPermission(actor, "schedule.manage");
    if (Number(request.headers.get("content-length") ?? 0) > 9 * 1024 * 1024) {
      throw new ValidationError("Ảnh vượt quá 8MB.");
    }
    const { id } = await params;
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Chưa chọn ảnh." }, { status: 400 });
    }
    const fileId = await uploadRentalFile(getDb(), actor, {
      rentalId: id,
      kind: String(formData.get("kind") ?? ""),
      buffer: Buffer.from(await file.arrayBuffer()),
    });
    return NextResponse.json({ id: fileId });
  } catch (error) {
    return errorResponse(error);
  }
}
