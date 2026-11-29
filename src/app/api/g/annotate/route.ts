import { cookies } from "next/headers";
import { driveErrorResponse, readJsonBody } from "@/lib/drive/http";
import { parseDriveMarkup } from "@/lib/drive/markup";
import { driveStateResponse, resolveDrivePublicAccess } from "@/lib/drive/public-access";
import { ValidationError } from "@/lib/errors";
import { assertSameOrigin } from "@/lib/http/security";
import { getDriveShareFile, setDrivePick } from "@/lib/services/drive-service";
import { getShareAlbumByToken, updateSharePhotoSelection } from "@/lib/services/share-service";
import { shareAccessCookieName, verifyShareAccess } from "@/lib/share/access";

export async function POST(request: Request): Promise<Response> {
  try {
    assertSameOrigin(request);
    const { slug, photoId, strokes, notes } = await readJsonBody(request, 80_000);
    if (typeof slug !== "string" || typeof photoId !== "string" || !Array.isArray(strokes)) {
      throw new ValidationError("Thiếu thông tin ảnh hoặc nét vẽ.");
    }
    const markup = parseDriveMarkup({ v: 1, strokes, notes: notes ?? {} });
    const { db, state, share } = await resolveDrivePublicAccess(slug);
    if (share) {
      if (state !== "ok") return driveStateResponse(state);
      const file = getDriveShareFile(db, share.id, photoId);
      if (file && file.kind !== "image" && file.kind !== "raw") {
        throw new ValidationError("Chỉ có thể vẽ ghi chú trên ảnh.");
      }
      return Response.json(setDrivePick(db, share, photoId, { markup }));
    }
    const album = getShareAlbumByToken(db, slug);
    if (!album) return driveStateResponse("not_found");
    const cookieStore = await cookies();
    const verified = await verifyShareAccess(cookieStore.get(shareAccessCookieName(album.id))?.value ?? null, album.id, album.token);
    const summary = updateSharePhotoSelection(db, slug, verified, photoId, { markup });
    return Response.json({ markup, summary });
  } catch (error) {
    return driveErrorResponse(error);
  }
}
