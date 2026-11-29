import { driveErrorResponse, readJsonBody } from "@/lib/drive/http";
import { driveStateResponse, resolveDrivePublicAccess } from "@/lib/drive/public-access";
import { ValidationError } from "@/lib/errors";
import { assertSameOrigin } from "@/lib/http/security";
import { editDriveVideoComment, listDriveVideoComments } from "@/lib/services/drive-video-comments";

export const dynamic = "force-dynamic";

async function handle(request: Request): Promise<Response> {
  try {
    const readOnly = request.method === "GET";
    if (!readOnly) assertSameOrigin(request);
    const input = readOnly
      ? Object.fromEntries(new URL(request.url).searchParams)
      : await readJsonBody(request, 4096);
    const { slug, videoId } = input;
    if (typeof slug !== "string" || typeof videoId !== "string") {
      throw new ValidationError("Thiếu thông tin video.");
    }
    const { db, state, share } = await resolveDrivePublicAccess(slug);
    if (state !== "ok" || !share) return driveStateResponse(state);
    const comments = readOnly
      ? listDriveVideoComments(db, share, videoId)
      : editDriveVideoComment(db, share, videoId, {
        atSeconds: input.atSeconds, body: input.body, commentId: input.commentId,
      }, request.method === "DELETE");
    return Response.json({ comments }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return driveErrorResponse(error);
  }
}

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
