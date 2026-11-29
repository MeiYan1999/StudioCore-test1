import { randomUUID } from "node:crypto";
import { and, asc, count, eq } from "drizzle-orm";
import type { AppDb } from "@/lib/db/client";
import { driveShareFiles, driveVideoComments, type DriveShareRow } from "@/lib/db/schema";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { getDriveShareFile } from "@/lib/services/drive-service";

export type DriveVideoComment = { id: string; atSeconds: number; body: string };

const fields = {
  id: driveVideoComments.id,
  atSeconds: driveVideoComments.atSeconds,
  body: driveVideoComments.body,
};

function videoScope(db: AppDb, share: DriveShareRow, videoId: string) {
  if (getDriveShareFile(db, share.id, videoId)?.kind !== "video") {
    throw new NotFoundError("Không tìm thấy video.");
  }
  return and(eq(driveVideoComments.videoId, videoId), eq(driveVideoComments.tenantId, share.tenantId));
}

export function listDriveVideoComments(db: AppDb, share: DriveShareRow, videoId: string): DriveVideoComment[] {
  return db.select(fields).from(driveVideoComments).where(videoScope(db, share, videoId))
    .orderBy(asc(driveVideoComments.atSeconds), asc(driveVideoComments.id)).all();
}

export function listDriveShareVideoComments(db: AppDb, share: DriveShareRow) {
  return db.select({ ...fields, filename: driveShareFiles.name })
    .from(driveVideoComments)
    .innerJoin(driveShareFiles, eq(driveShareFiles.id, driveVideoComments.videoId))
    .where(and(
      eq(driveVideoComments.tenantId, share.tenantId),
      eq(driveShareFiles.shareId, share.id),
      eq(driveShareFiles.kind, "video"),
    ))
    .orderBy(asc(driveShareFiles.sortIndex), asc(driveVideoComments.atSeconds), asc(driveVideoComments.id))
    .all();
}

export function editDriveVideoComment(
  db: AppDb,
  share: DriveShareRow,
  videoId: string,
  input: { atSeconds: unknown; body: unknown; commentId?: unknown },
  remove: boolean,
): DriveVideoComment[] {
  const atSeconds = input.atSeconds;
  const body = typeof input.body === "string" ? input.body.trim() : "";
  if (typeof atSeconds !== "number" || !Number.isFinite(atSeconds) || atSeconds < 0 || !body || body.length > 500) {
    throw new ValidationError("Cần thời điểm hợp lệ và bình luận từ 1 đến 500 ký tự.");
  }
  const scope = videoScope(db, share, videoId);
  if (remove) {
    const match = and(scope, eq(driveVideoComments.atSeconds, atSeconds), eq(driveVideoComments.body, body),
      typeof input.commentId === "string" ? eq(driveVideoComments.id, input.commentId) : undefined);
    const comment = db.select({ id: driveVideoComments.id }).from(driveVideoComments).where(match)
      .orderBy(asc(driveVideoComments.id)).get();
    if (!comment) throw new NotFoundError("Không tìm thấy bình luận.");
    db.delete(driveVideoComments).where(and(scope, eq(driveVideoComments.id, comment.id))).run();
  } else {
    const total = db.select({ value: count() }).from(driveVideoComments).where(scope).get()?.value ?? 0;
    if (total >= 200) throw new ValidationError("Video đã có tối đa 200 bình luận.");
    db.insert(driveVideoComments).values({ id: randomUUID(), tenantId: share.tenantId, videoId, atSeconds, body }).run();
  }
  return listDriveVideoComments(db, share, videoId);
}
