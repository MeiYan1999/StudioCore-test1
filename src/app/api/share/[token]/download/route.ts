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
import { authorizeShareArchive, getShareAlbumByToken, refundShareArchive } from "@/lib/services/share-service";
import { shareAccessCookieName, verifyShareAccess, verifyShareArchiveCsrf } from "@/lib/share/access";
import { isSafeStorageKey } from "@/lib/storage/file-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const demoKeys = new Set(DEMO_ALBUM.photos.map((photo) => demoPhotoStorageKey(photo.folder, photo.filename)));

function originMatchesHost(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  return Boolean(host && origin === `${new URL(request.url).protocol}//${host}`);
}

async function readArchiveCsrf(request: Request): Promise<string | null> {
  if (!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let body = "";
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 512) {
        await reader.cancel();
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
    return new URLSearchParams(body + decoder.decode()).get("csrf");
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

function forbiddenDownload(): Response {
  return new Response("Yêu cầu tải album không hợp lệ.", { status: 403 });
}

function archiveBody(output: Readable): ReadableStream<Uint8Array> {
  const chunks = output.iterator();
  let cancelled = false;
  return new ReadableStream({
    async pull(controller) {
      try {
        const chunk = await chunks.next();
        if (cancelled) return;
        if (chunk.done) controller.close();
        else controller.enqueue(chunk.value);
      } catch (error) {
        if (!cancelled) controller.error(error);
      }
    },
    cancel() {
      cancelled = true;
      output.destroy();
    },
  });
}

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const site = request.headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin") return forbiddenDownload();
  const needsCsrf = site === null && !originMatchesHost(request);
  const csrf = needsCsrf ? await readArchiveCsrf(request) : null;
  if (needsCsrf && !csrf) return forbiddenDownload();
  const { token } = await params;
  const db = getDb();
  const album = getShareAlbumByToken(db, token);
  if (!album) return new Response("Không tìm thấy album.", { status: 404 });
  const cookieStore = await cookies();
  const cookieValue = cookieStore.get(shareAccessCookieName(album.id))?.value ?? null;
  if (csrf && !verifyShareArchiveCsrf(csrf, album.id, cookieValue)) return forbiddenDownload();
  const verified = await verifyShareAccess(cookieValue, album.id, album.token);

  let refundOnSetupFailure: (() => void) | undefined;
  try {
    const storage = getStorageAdapter();
    const zip = new ZipFile();
    const output = zip.outputStream as Readable;
    const archive = authorizeShareArchive(db, token, verified);
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, request.signal]);
    let active: Readable | undefined;
    let refunded = false;
    let entryDataStarted = false;
    const refund = () => {
      if (refunded || entryDataStarted || request.signal.aborted || output.destroyed) return;
      refunded = true;
      try {
        refundShareArchive(db, archive.album);
      } catch {
        console.error("Failed to refund share archive download.");
      }
    };
    refundOnSetupFailure = () => {
      refund();
      output.destroy();
    };
    const fail = (error: Error) => {
      refund();
      output.destroy(error);
    };
    const onAbort = () => output.destroy();
    request.signal.addEventListener("abort", onAbort, { once: true });
    output.once("close", () => {
      request.signal.removeEventListener("abort", onAbort);
      controller.abort();
      active?.destroy();
    });
    if (request.signal.aborted) onAbort();
    zip.on("error", fail);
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
          if (signal.aborted || output.destroyed) {
            stream.destroy();
            output.destroy();
            return;
          }
          active = stream;
          stream.once("data", () => { entryDataStarted = true; });
          stream.once("error", fail);
          stream.once("close", () => {
            if (!stream.readableEnded && !signal.aborted && !output.destroyed) {
              fail(new Error("Luồng tải ảnh gốc bị ngắt."));
            }
          });
          done(null, stream);
        }, fail);
      });
    }
    zip.end();
    return new Response(archiveBody(output), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": attachmentHeader(`${archive.album.title}.zip`),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    refundOnSetupFailure?.();
    if (error instanceof AuthorizationError || error instanceof ValidationError) {
      return new Response(error.message, { status: 403 });
    }
    return new Response("Không thể tải album.", { status: 500 });
  }
}
