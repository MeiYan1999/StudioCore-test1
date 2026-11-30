import { Readable } from "node:stream";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import { cookies } from "next/headers";
import { ZipFile } from "yazl";
import { getDb } from "@/lib/db/client";
import { getStorageAdapter } from "@/lib/adapters/storage";
import { DEMO_ALBUM, demoPhotoStorageKey } from "@/lib/demo-album";
import { AuthorizationError, ValidationError } from "@/lib/errors";
import { attachmentHeader } from "@/lib/http/download";
import { openGoogleFile } from "@/lib/services/drive-connection-service";
import { authorizeShareArchive, getShareAlbumByToken } from "@/lib/services/share-service";
import { shareAccessCookieName, verifyShareAccess } from "@/lib/share/access";
import { isSafeStorageKey } from "@/lib/storage/file-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const demoKeys = new Set(DEMO_ALBUM.photos.map((photo) => demoPhotoStorageKey(photo.folder, photo.filename)));

function isSameOrigin(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site !== null) return site === "same-origin";
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  return Boolean(host && origin === `${new URL(request.url).protocol}//${host}`);
}

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!isSameOrigin(request)) return new Response("Yêu cầu tải album không hợp lệ.", { status: 403 });
  const { token } = await params;
  const db = getDb();
  const album = getShareAlbumByToken(db, token);
  if (!album) return new Response("Không tìm thấy album.", { status: 404 });
  const cookieStore = await cookies();
  const verified = await verifyShareAccess(cookieStore.get(shareAccessCookieName(album.id))?.value ?? null, album.id, album.token);

  try {
    const archive = authorizeShareArchive(db, token, verified);
    const storage = getStorageAdapter();
    const zip = new ZipFile();
    const output = zip.outputStream as Readable;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, request.signal]);
    let active: Readable | undefined;
    output.once("close", () => {
      controller.abort();
      active?.destroy();
    });
    zip.on("error", (error: Error) => output.destroy(error));
    for (const [index, photo] of archive.photos.entries()) {
      const filename = photo.filename.replace(/[\\/:\x00-\x1f\x7f]/g, "_").slice(-180);
      zip.addReadStreamLazy(`${index + 1}-${filename}`, { compress: false }, (done) => {
        const open = async () => {
          const drive = /^https:\/\/drive\.google\.com\/uc\?id=([\w-]+)&export=download$/.exec(photo.storageKey);
          if (drive) {
            const body = await openGoogleFile(db, archive.album.tenantId, drive[1], signal);
            return Readable.fromWeb(body as unknown as NodeReadableStream<Uint8Array>);
          }
          if (!storage.openReadStream || !isSafeStorageKey(photo.storageKey) ||
            !(photo.storageKey.startsWith(`${archive.album.tenantId}/${archive.album.id}/`) || demoKeys.has(photo.storageKey))) {
            throw new Error("Không đọc được ảnh gốc.");
          }
          return storage.openReadStream(photo.storageKey, signal);
        };
        void open().then((stream) => {
          if (signal.aborted) {
            stream.destroy();
            output.destroy();
            return;
          }
          active = stream;
          stream.once("error", (error) => output.destroy(error));
          done(null, stream);
        }, (error: Error) => output.destroy(error));
      });
    }
    zip.end();
    return new Response(Readable.toWeb(output) as ReadableStream, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": attachmentHeader(`${archive.album.title}.zip`),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof AuthorizationError || error instanceof ValidationError) {
      return new Response(error.message, { status: 403 });
    }
    return new Response("Không thể tải album.", { status: 500 });
  }
}
