import { Readable } from "node:stream";
import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/share/[token]/download/route";
import { getDb } from "@/lib/db/client";
import { albums } from "@/lib/db/schema";
import { DEMO_ALBUM } from "@/lib/demo-album";
import { createTestDb } from "../helpers/test-db";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
const { openReadStream } = vi.hoisted(() => ({ openReadStream: vi.fn() }));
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

describe("Share archive route", () => {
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

  it("refunds the last available download if an original errors mid-stream", async () => {
    db.update(albums).set({ downloadCount: 0, downloadLimit: 1 }).where(eq(albums.id, DEMO_ALBUM.id)).run();
    openReadStream.mockImplementationOnce(async () => Readable.from((async function* () {
      yield Buffer.from("partial original");
      throw new Error("original failed");
    })()));
    const failed = await download();
    expect(failed.status).toBe(200);
    expect(downloadCount()).toBe(1);
    await expect(failed.arrayBuffer()).rejects.toThrow("original failed");
    expect(downloadCount()).toBe(0);

    openReadStream.mockImplementation(async () => Readable.from([Buffer.from("original")]));
    const retried = await download();
    expect(retried.status).toBe(200);
    await expect(retried.arrayBuffer()).resolves.toBeInstanceOf(ArrayBuffer);
    expect(downloadCount()).toBe(1);
  });

  it("does not refund when the client cancels the response", async () => {
    db.update(albums).set({ downloadCount: 0, downloadLimit: 1 }).where(eq(albums.id, DEMO_ALBUM.id)).run();
    openReadStream.mockImplementation(async () => new Readable({ read() {} }));
    const response = await download();
    expect(response.status).toBe(200);
    await response.body?.cancel(new Error("client cancelled"));
    expect(downloadCount()).toBe(1);
  });
});
