import { NextResponse } from "next/server";
import { getActorContext } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { driveErrorResponse } from "@/lib/drive/http";
import { getCachedDriveThumb, requestDriveFile } from "@/lib/drive/relay";
import { getDriveShareFileForActor, isDriveDeviceOnline } from "@/lib/services/drive-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SAFE_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; sandbox",
  "Cache-Control": "private, max-age=600",
};

/** Ảnh xem trước cho nhân viên studio (đã đăng nhập) để đối chiếu nét khách vẽ. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; fileId: string }> },
): Promise<Response> {
  try {
    const actor = await getActorContext();
    if (!actor) return NextResponse.json({ error: "Phiên đăng nhập đã hết hạn." }, { status: 401 });
    const { id, fileId } = await params;
    const { share, file, device } = getDriveShareFileForActor(getDb(), actor, id, fileId);
    if (file.kind !== "image" && file.kind !== "raw") {
      return new Response("Tệp không phải ảnh.", { status: 400 });
    }

    if (isDriveDeviceOnline(device)) {
      const result = await requestDriveFile(device.id, {
        shareId: share.id,
        fileKey: file.fileKey,
        variant: "preview",
        range: null,
      });
      if (result.body && result.status === 200) {
        const headers = new Headers({ ...SAFE_HEADERS, "Content-Type": result.contentType });
        if (result.contentLength && /^\d+$/.test(result.contentLength)) headers.set("Content-Length", result.contentLength);
        return new Response(result.body, { headers });
      }
    }
    const cached = getCachedDriveThumb(share.id, file.fileKey);
    if (cached) {
      return new Response(cached.data.slice().buffer, {
        headers: { ...SAFE_HEADERS, "Content-Type": cached.type, "Content-Length": String(cached.data.byteLength) },
      });
    }
    return new Response("Máy studio đang ngoại tuyến.", { status: 503, headers: { "Retry-After": "30" } });
  } catch (error) {
    return driveErrorResponse(error);
  }
}
