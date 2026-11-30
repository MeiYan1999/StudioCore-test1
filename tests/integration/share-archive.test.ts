import { PassThrough, Readable } from "node:stream";
import { eq } from "drizzle-orm";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/share/[token]/download/route";
import SharePage from "@/app/share/[token]/page";
import { getDb } from "@/lib/db/client";
import { albums, photos } from "@/lib/db/schema";
import { DEMO_ALBUM } from "@/lib/demo-album";
import { signShareAccess, signShareArchiveCsrf } from "@/lib/share/access";
import { createTestDb } from "../helpers/test-db";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));
const { getCookie, openReadStream } = vi.hoisted(() => ({ getCookie: vi.fn(), openReadStream: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: getCookie }) }));
vi.mock("@/lib/adapters/storage", () => ({ getStorageAdapter: () => ({ openReadStream }) }));

const db = createTestDb();
vi.mocked(getDb).mockReturnValue(db);

function download(signal?: AbortSignal) {
  return POST(new Request(`https://studio.test/api/share/${DEMO_ALBUM.token}/download`, {
    method: "POST",
    headers: { "sec-fetch-site": "same-origin" },
    signal,
  }), { params: Promise.resolve({ token: DEMO_ALBUM.token }) });
}

function downloadCount() {
  return db.select({ count: albums.downloadCount }).from(albums).where(eq(albums.id, DEMO_ALBUM.id)).get()?.count;
}

function downloadWithCsrf(csrf: string, headers: HeadersInit = {}) {
  return POST(new Request(`http://studio.test/api/share/${DEMO_ALBUM.token}/download`, {
    method: "POST",
    headers: { origin: "null", host: "studio.test", ...headers },
    body: new URLSearchParams({ csrf }),
  }), { params: Promise.resolve({ token: DEMO_ALBUM.token }) });
}

describe("Share archive route", () => {
  it("shows the gallery's ZIP form only when the album has ready photos", async () => {
    const props = { params: Promise.resolve({ token: DEMO_ALBUM.token }) };
    expect(renderToStaticMarkup(await SharePage(props))).toContain("Tải về toàn bộ ảnh");

    const emptyDb = createTestDb();
    emptyDb.update(photos).set({ status: "missing" }).where(eq(photos.albumId, DEMO_ALBUM.id)).run();
    vi.mocked(getDb).mockReturnValue(emptyDb);
    try {
      const html = renderToStaticMarkup(await SharePage(props));
      expect(html).toContain(DEMO_ALBUM.title);
      expect(html).not.toContain("Tải về toàn bộ ảnh");
    } finally {
      vi.mocked(getDb).mockReturnValue(db);
    }
  });

  it.each([
    [{ "sec-fetch-site": "cross-site", origin: "https://studio.test" }, 403],
    [{ "sec-fetch-site": "same-site" }, 403],
    [{ "sec-fetch-site": "same-origin" }, 404],
    [{ origin: "https://studio.test" }, 404],
    [{ origin: "https://other.test" }, 403],
    [{ origin: "http://studio.test" }, 403],
    [{}, 403],
  ] as const)("validates the request origin before looking up the album: %j", async (headers, status) => {
    vi.mocked(getDb).mockClear();
    const response = await POST(new Request("https://studio.test/api/share/invalid/download", {
      method: "POST",
      headers: { host: "studio.test", ...headers },
    }), { params: Promise.resolve({ token: "invalid" }) });
    expect(response.status).toBe(status);
    expect(getDb).toHaveBeenCalledTimes(status === 403 ? 0 : 1);
  });

  it("accepts Origin: null using the gallery token for a share without a password", async () => {
    db.update(albums).set({ downloadCount: 0, downloadLimit: 1 }).where(eq(albums.id, DEMO_ALBUM.id)).run();
    openReadStream.mockImplementation(async () => Readable.from([Buffer.from("original")]));
    const response = await downloadWithCsrf(signShareArchiveCsrf(DEMO_ALBUM.id, null));
    expect(response.status).toBe(200);
    await response.arrayBuffer();
    expect(downloadCount()).toBe(1);
  });

  it("accepts Origin: null only with a valid token bound to the verified share cookie", async () => {
    db.update(albums).set({ downloadCount: 0, downloadLimit: 1, passwordHash: "protected" })
      .where(eq(albums.id, DEMO_ALBUM.id)).run();
    const album = db.select({ token: albums.token }).from(albums).where(eq(albums.id, DEMO_ALBUM.id)).get()!;
    const cookie = await signShareAccess(DEMO_ALBUM.id, album.token, 60);
    const otherCookie = await signShareAccess(DEMO_ALBUM.id, album.token, 120);
    const csrf = signShareArchiveCsrf(DEMO_ALBUM.id, cookie);
    getCookie.mockReturnValue({ value: cookie });
    try {
      expect((await downloadWithCsrf("0".repeat(64))).status).toBe(403);
      expect((await downloadWithCsrf(signShareArchiveCsrf(DEMO_ALBUM.id, otherCookie))).status).toBe(403);
      expect((await downloadWithCsrf(csrf, { "sec-fetch-site": "cross-site" })).status).toBe(403);
      expect(downloadCount()).toBe(0);
      openReadStream.mockImplementation(async () => Readable.from([Buffer.from("original")]));
      const response = await downloadWithCsrf(csrf);
      expect(response.status).toBe(200);
      await response.arrayBuffer();
      expect(downloadCount()).toBe(1);
    } finally {
      getCookie.mockReset();
      db.update(albums).set({ passwordHash: null }).where(eq(albums.id, DEMO_ALBUM.id)).run();
    }
  });

  it("allows retry after a failed ZIP even with legacy downloads disabled and capped", async () => {
    db.update(albums).set({ downloadCount: 0, downloadLimit: 1, allowDownloads: false }).where(eq(albums.id, DEMO_ALBUM.id)).run();
    openReadStream.mockRejectedValueOnce(new Error("original failed"));
    const failed = await download();
    expect(failed.status).toBe(200);
    expect(downloadCount()).toBe(1);
    await expect(failed.arrayBuffer()).rejects.toThrow("original failed");
    expect(downloadCount()).toBe(1);

    openReadStream.mockImplementation(async () => Readable.from([Buffer.from("original")]));
    const retried = await download();
    expect(retried.status).toBe(200);
    await expect(retried.arrayBuffer()).resolves.toBeInstanceOf(ArrayBuffer);
    expect(downloadCount()).toBe(2);
    db.update(albums).set({ allowDownloads: true }).where(eq(albums.id, DEMO_ALBUM.id)).run();
  });

  it("propagates a mid-stream failure without blocking another ZIP download", async () => {
    db.update(albums).set({ downloadCount: 0, downloadLimit: 1 }).where(eq(albums.id, DEMO_ALBUM.id)).run();
    const original = new PassThrough();
    openReadStream.mockResolvedValueOnce(original);
    const response = await download();
    const reader = response.body!.getReader();
    original.write("partial original");
    let received = "";
    while (!received.includes("partial original")) {
      const { done, value } = await reader.read();
      expect(done).toBe(false);
      received += Buffer.from(value!).toString();
    }
    original.destroy(new Error("original failed"));
    await expect(reader.read()).rejects.toThrow("original failed");
    expect(downloadCount()).toBe(1);
    openReadStream.mockImplementation(async () => Readable.from([Buffer.from("original")]));
    const retried = await download();
    expect(retried.status).toBe(200);
    await retried.arrayBuffer();
    expect(downloadCount()).toBe(2);
  });

  it("allows the client to cancel the response cleanly", async () => {
    db.update(albums).set({ downloadCount: 0, downloadLimit: 1 }).where(eq(albums.id, DEMO_ALBUM.id)).run();
    openReadStream.mockImplementation(async () => new Readable({ read() {} }));
    const response = await download();
    expect(response.status).toBe(200);
    await response.body?.cancel(new Error("client cancelled"));
    expect(downloadCount()).toBe(1);
  });
});
