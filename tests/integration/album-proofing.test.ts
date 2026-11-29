import { beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { POST as annotate } from "@/app/api/g/annotate/route";
import { DELETE, GET, POST } from "@/app/api/g/video-comment/route";
import { authenticate } from "@/lib/auth/login-service";
import { getActorFromToken } from "@/lib/auth/session-core";
import { getDb } from "@/lib/db/client";
import { albums, driveVideoComments } from "@/lib/db/schema";
import { DEMO_ALBUM } from "@/lib/demo-album";
import { driveAccessCookieName } from "@/lib/drive/public-access";
import {
  authenticateDriveDevice,
  createDrivePairingCode,
  createDriveShare,
  driveSharePinVersion,
  getDrivePhotoCodesForActor,
  getDrivePicksForActor,
  getDriveShareFileForActor,
  listDrivePublicFiles,
  pairDriveDevice,
  replaceDriveShareFiles,
  setDrivePick,
} from "@/lib/services/drive-service";
import { evaluateShareAccess, getShareGalleryPage, updateSharePhotoSelection } from "@/lib/services/share-service";
import { signShareAccess } from "@/lib/share/access";
import { createTestDb } from "../helpers/test-db";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

const db = createTestDb();
const base = "http://localhost/api/g";
const movie = { key: "file-video", name: "Film.mp4", kind: "video" as const, size: 100 };
const image = { key: "file-image", name: "IMG_001.JPG", kind: "image" as const, size: 100 };
const strokes = [{ c: "#ef4444", w: 0.01, p: [[0.1, 0.2], [0.5, 0.7]] }];

function request(route: string, method: "POST" | "DELETE", data: unknown) {
  return new Request(`${base}/${route}`, { method, body: JSON.stringify(data) });
}

function videoRequest(slug: string, videoId: string) {
  return new Request(`${base}/video-comment?${new URLSearchParams({ slug, videoId })}`);
}

async function deviceFor(email: string, ip: string) {
  const result = await authenticate(db, { mode: "password", identifier: email, secret: "Demo@123" }, { ip, userAgent: "proofing" });
  if (!result.ok) throw new Error(result.error);
  const actor = await getActorFromToken(db, result.token);
  if (!actor) throw new Error("Không dựng actor");
  const { code } = createDrivePairingCode(db, actor);
  const { deviceToken } = pairDriveDevice(db, { code, name: "Proofing", platform: "linux", appVersion: "" });
  return { actor, device: authenticateDriveDevice(db, deviceToken) };
}

beforeAll(() => vi.mocked(getDb).mockReturnValue(db));

describe("Album proofing routes", () => {
  it("requires the Drive PIN, isolates videos by share, and persists comments until deleted or the video is removed", async () => {
    const { actor, device } = await deviceFor("owner@studiocore.demo", "192.0.2.42");
    const other = await deviceFor("owner@studiobinhminh.demo", "192.0.2.43");
    const share = createDriveShare(db, device, { title: "Proofing", kind: "select", pin: "1234", files: [movie, image] });
    const otherShare = createDriveShare(db, other.device, { title: "Other", kind: "deliver", files: [movie] });
    const [video, photo] = listDrivePublicFiles(db, share.id);
    const [otherVideo] = listDrivePublicFiles(db, otherShare.id);
    const comment = { slug: share.slug, videoId: video.id, atSeconds: 2.5, body: "Sửa đoạn này" };
    const send = (data: typeof comment) => POST(request("video-comment", "POST", data));
    const annotatePhoto = () => annotate(request("annotate", "POST", { slug: share.slug, photoId: photo.id, strokes }));
    vi.mocked(cookies).mockResolvedValue({ get: () => undefined } as unknown as Awaited<ReturnType<typeof cookies>>);
    expect((await send(comment)).status).toBe(401);
    expect((await annotatePhoto()).status).toBe(401);

    const cookieName = driveAccessCookieName(share.id);
    const value = await signShareAccess(share.id, driveSharePinVersion(share), 60);
    vi.mocked(cookies).mockResolvedValue({
      get: (name: string) => name === cookieName ? { value } : undefined,
    } as unknown as Awaited<ReturnType<typeof cookies>>);
    expect((await send({ ...comment, videoId: otherVideo.id })).status).toBe(404);
    expect((await send({ ...comment, videoId: photo.id })).status).toBe(404);
    expect((await send({ ...comment, atSeconds: -1 })).status).toBe(400);
    expect((await send(comment)).status).toBe(200);
    expect((await send({ ...comment, atSeconds: 1 })).status).toBe(200);
    const response = await GET(videoRequest(share.slug, video.id));
    const { comments } = await response.json();
    expect(comments).toMatchObject([{ atSeconds: 1 }, { atSeconds: 2.5, body: "Sửa đoạn này" }]);
    expect((await DELETE(request("video-comment", "DELETE", { ...comment, slug: otherShare.slug }))).status).toBe(404);
    const removed = await DELETE(request("video-comment", "DELETE", { ...comment, commentId: comments[1].id }));
    expect(await removed.json()).toMatchObject({ comments: [{ atSeconds: 1 }] });
    expect(await (await annotatePhoto()).json()).toMatchObject({ picked: true, markup: { strokes } });
    setDrivePick(db, share, video.id, { picked: true });
    expect(getDrivePhotoCodesForActor(db, actor, share.id)).toEqual(["IMG_001"]);
    expect(getDrivePicksForActor(db, actor, share.id).find((pick) => pick.markup)?.id).toBe(photo.id);
    expect(getDriveShareFileForActor(db, actor, share.id, photo.id).file.id).toBe(photo.id);
    expect(() => getDriveShareFileForActor(db, other.actor, share.id, photo.id)).toThrow();
    expect(() => getDriveShareFileForActor(db, actor, share.id, otherVideo.id)).toThrow();

    replaceDriveShareFiles(db, device, share.id, [image]);
    expect((await GET(videoRequest(share.slug, video.id))).status).toBe(404);
    expect(db.select().from(driveVideoComments).where(eq(driveVideoComments.videoId, video.id)).all()).toEqual([]);
  });

  it("keeps PhotoShare drawings independent of picks and honors the album's feedback settings", async () => {
    const token = DEMO_ALBUM.token;
    const access = evaluateShareAccess(db, token, false);
    if (!access.ok) throw new Error("Không mở được album demo");
    const { id } = getShareGalleryPage(db, access, {}).photos[0];
    const save = (photoId: string, nextStrokes: unknown = strokes) =>
      annotate(request("annotate", "POST", { slug: token, photoId, strokes: nextStrokes }));

    expect((await save("not-in-this-album")).status).toBe(404);
    expect((await save(id, [{ c: "bad" }])).status).toBe(400);
    expect(await (await save(id)).json()).toMatchObject({ markup: { strokes } });
    updateSharePhotoSelection(db, token, false, id, { selected: false, favorite: false, note: "" });
    expect(getShareGalleryPage(db, access, { tab: "notes" }).photos).toContainEqual(
      expect.objectContaining({ id, selected: false, markup: expect.objectContaining({ strokes }) }),
    );
    expect(await (await save(id, [])).json()).toMatchObject({ markup: null });
    db.update(albums).set({ allowNotes: false }).where(eq(albums.id, access.album.id)).run();
    expect((await save(id)).status).toBe(400);
  });
});
