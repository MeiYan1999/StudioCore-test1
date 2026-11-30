import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { createTestDb } from "../helpers/test-db";
import type { AppDb } from "@/lib/db/client";
import type { ActorContext } from "@/lib/auth/types";
import { DEMO_SECONDARY_TENANT } from "@/lib/demo-accounts";
import {
  openGoogleFile,
  resolveGoogleDriveAuth,
  scanGoogleDriveFolder,
} from "@/lib/services/drive-connection-service";
import { createAlbum, getAlbumDetail } from "@/lib/services/album-service";
import { driveConnections } from "@/lib/db/schema";
import { encryptSecret } from "@/lib/security/secret-crypto";
import { ValidationError } from "@/lib/errors";

describe("Google Drive Public & Connected Folder Scan", () => {
  let db: AppDb;
  const originalEnv = { ...process.env };
  const actor: ActorContext = {
    sessionId: "sess-test",
    staffId: "staff-sc-owner",
    tenantId: "tenant-demo",
    tenantName: "Demo Studio",
    tenantSlug: "demo-studio",
    tenantPlan: "pro",
    staffName: "Chủ Studio",
    staffCode: "SC-OWNER",
    staffEmail: "owner@studiocore.test",
    role: "owner",
    branches: [{ id: "branch-demo-q1", name: "Chi nhánh Q1" }],
    activeBranchId: "branch-demo-q1",
    readOnly: false,
    canChangePassword: false,
    permissions: ["album.tao", "album.dongbo", "album.xem"],
  };

  beforeEach(() => {
    db = createTestDb();
    delete process.env.GOOGLE_API_KEY;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("ưu tiên sử dụng GOOGLE_API_KEY khi biến môi trường được cấu hình", async () => {
    process.env.GOOGLE_API_KEY = "AIzaSyMockKeyForPublicFolder";
    const auth = await resolveGoogleDriveAuth(db, actor.tenantId);
    expect(auth.type).toBe("api_key");
    if (auth.type === "api_key") {
      expect(auth.key).toBe("AIzaSyMockKeyForPublicFolder");
    }
  });

  it("báo lỗi hướng dẫn rõ ràng khi chưa có API key và chưa có tài khoản nào kết nối", async () => {
    await expect(resolveGoogleDriveAuth(db, actor.tenantId)).rejects.toThrow(
      /Chưa cấu hình GOOGLE_API_KEY hoặc chưa kết nối Google Drive/,
    );
  });

  it("streams a public original without using another tenant's Drive connection", async () => {
    db.insert(driveConnections).values({
      id: "other-tenant-drive",
      tenantId: DEMO_SECONDARY_TENANT.id,
      provider: "google",
      status: "connected",
      refreshTokenEncrypted: encryptSecret("other-tenant-token"),
    }).run();
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(new Uint8Array([1, 2, 3])));
    const stream = await openGoogleFile(db, actor.tenantId, "file-123", new AbortController().signal);
    expect(new Uint8Array(await new Response(stream).arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      "https://drive.google.com/uc?id=file-123&export=download",
      { signal: expect.any(AbortSignal) },
    );
  });

  it("uses the fixed Google confirmation endpoint instead of trusting the interstitial HTML", async () => {
    const fetch = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response('<form action="https://other.test/"></form>', {
        headers: { "content-type": "text/html; charset=UTF-8" },
      }))
      .mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3])));
    const stream = await openGoogleFile(db, actor.tenantId, "file-123", new AbortController().signal);
    expect(new Uint8Array(await new Response(stream).arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      "https://drive.google.com/uc?id=file-123&export=download",
      "https://drive.usercontent.google.com/download?id=file-123&export=download&confirm=t",
    ]);
  });

  it("rejects another HTML page from the Drive confirmation endpoint", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      new Response("Not a photo", { headers: { "content-type": "text/html" } }));
    await expect(openGoogleFile(db, actor.tenantId, "file-123", new AbortController().signal))
      .rejects.toThrow("Không tải được file Google Drive công khai");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([true, false])("streams beyond 25 seconds while bytes arrive (API key: %s)", async (withApiKey) => {
    if (withApiKey) process.env.GOOGLE_API_KEY = "AIzaSyMockKey";
    vi.useFakeTimers();
    let upstream!: ReadableStreamDefaultController<Uint8Array>;
    let fetchSignal: AbortSignal | undefined;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_, init) => {
      fetchSignal = init?.signal ?? undefined;
      return new Response(new ReadableStream<Uint8Array>({
        start(controller) { upstream = controller; },
      }));
    });
    const stream = await openGoogleFile(db, actor.tenantId, "file-123", new AbortController().signal);
    const reader = stream.getReader();
    for (const byte of [1, 2]) {
      const chunk = reader.read();
      await vi.advanceTimersByTimeAsync(20_000);
      expect(fetchSignal?.aborted).toBe(false);
      upstream.enqueue(new Uint8Array([byte]));
      await expect(chunk).resolves.toEqual({ done: false, value: new Uint8Array([byte]) });
    }
    upstream.close();
    await expect(reader.read()).resolves.toMatchObject({ done: true });
  });

  it("cancels a stalled Drive body after 25 seconds without bytes", async () => {
    vi.useFakeTimers();
    const cancel = vi.fn();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(new ReadableStream({ cancel })));
    const stream = await openGoogleFile(db, actor.tenantId, "file-123", new AbortController().signal);
    const result = expect(stream.getReader().read()).rejects.toThrow("Quá thời gian chờ dữ liệu");
    await vi.advanceTimersByTimeAsync(25_000);
    await result;
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it("times out a public Drive request still waiting for headers", async () => {
    vi.useFakeTimers();
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_, init) => {
      const signal = init?.signal;
      return new Promise((_, reject) => {
        signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
      });
    });
    const result = expect(openGoogleFile(db, actor.tenantId, "file-123", new AbortController().signal))
      .rejects.toThrow("Quá thời gian chờ phản hồi");
    await vi.advanceTimersByTimeAsync(25_000);
    await result;
  });

  it("phát hiện link là tập tin đơn lẻ thay vì thư mục và báo lỗi dễ hiểu", async () => {
    process.env.GOOGLE_API_KEY = "AIzaSyMockKey";

    // Mock fetch to simulate Google Drive API returning a single file
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      const urlStr = url.toString();
      if (urlStr.includes("/files/file-id-123")) {
        return new Response(
          JSON.stringify({
            id: "file-id-123",
            name: "HinhCuoi_001.jpg",
            mimeType: "image/jpeg",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("Not found", { status: 404 });
    });

    await expect(
      scanGoogleDriveFolder(db, actor, "file-id-123", { force: true }),
    ).rejects.toThrow(/Link vừa nhập là tập tin có tên "HinhCuoi_001.jpg"/);
  });

  it("báo lỗi nhắc bật quyền xem khi thư mục trả về 403 / 404", async () => {
    process.env.GOOGLE_API_KEY = "AIzaSyMockKey";

    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      return new Response(
        JSON.stringify({
          error: {
            errors: [{ domain: "global", reason: "notFound", message: "File not found" }],
            code: 404,
            message: "File not found",
          },
        }),
        { status: 404, headers: { "Content-Type": "application/json" } },
      );
    });

    await expect(
      scanGoogleDriveFolder(db, actor, "folder-private-999", { force: true }),
    ).rejects.toThrow(/Không tìm thấy thư mục trên Google Drive/);
  });

  it("quét thành công thư mục Google Drive công khai và trả về danh sách ảnh với CDN thumbnail", async () => {
    process.env.GOOGLE_API_KEY = "AIzaSyMockKey";

    vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      const urlStr = url.toString();
      if (urlStr.includes("/files/folder-wedding-2026?")) {
        return new Response(
          JSON.stringify({
            id: "folder-wedding-2026",
            name: "Album Cưới Tuấn Lan",
            mimeType: "application/vnd.google-apps.folder",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (urlStr.includes("/files?")) {
        return new Response(
          JSON.stringify({
            files: [
              {
                id: "img-001",
                name: "IMG_0001.JPG",
                mimeType: "image/jpeg",
                size: "4500000",
                imageMediaMetadata: { width: 4000, height: 3000 },
              },
              {
                id: "img-002",
                name: "IMG_0002.CR3",
                mimeType: "image/x-canon-cr3",
                size: "28000000",
                imageMediaMetadata: { width: 6000, height: 4000 },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("Not found", { status: 404 });
    });

    const scan = await scanGoogleDriveFolder(db, actor, "folder-wedding-2026", {
      force: true,
    });
    expect(scan.folderName).toBe("Album Cưới Tuấn Lan");
    expect(scan.files.length).toBe(2);
    expect(scan.files[0]?.id).toBe("img-001");
    expect(scan.files[0]?.thumbnailLink).toBe(
      "https://drive.google.com/thumbnail?id=img-001&sz=w800",
    );
    expect(scan.files[1]?.name).toBe("IMG_0002.CR3");
  });

  it("tạo album thành công từ link Google Drive thật mà không cần download về máy chủ", async () => {
    process.env.GOOGLE_API_KEY = "AIzaSyMockKey";

    vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      const urlStr = url.toString();
      if (urlStr.includes("/files/folder-real-drive-1?")) {
        return new Response(
          JSON.stringify({
            id: "folder-real-drive-1",
            name: "Bộ Ảnh Cưới Sapa",
            mimeType: "application/vnd.google-apps.folder",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (urlStr.includes("/files?")) {
        return new Response(
          JSON.stringify({
            files: [
              {
                id: "drive-file-abc",
                name: "DSC01234.JPG",
                mimeType: "image/jpeg",
                size: "6000000",
                imageMediaMetadata: { width: 4000, height: 3000 },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("Not found", { status: 404 });
    });

    const album = await createAlbum(db, actor, {
      branchId: "branch-demo-q1",
      customerId: "customer-demo-02",
      orderId: "order-demo-02",
      title: "Album Cưới Sapa Tuyệt Đẹp",
      notes: "Tạo từ link Google Drive bất kỳ",
      sourceType: "drive",
      sourceUrl: "https://drive.google.com/drive/folders/folder-real-drive-1",
      sourceUrls: "",
      selectionLimit: 10,
      extraPhotoEnabled: false,
      extraPhotoPrice: 0,
      allowFavorites: true,
      allowNotes: true,
      allowDownloads: true,
      downloadLimit: null,
      password: "",
      expiresAt: "",
    });

    expect(album.albumId).toBeDefined();
    const detail = await getAlbumDetail(db, actor, album.albumId);
    expect(detail.photos.length).toBe(1);
    expect(detail.photos[0]?.code).toBe("DSC01234");
    expect(detail.photos[0]?.thumbnailUrl).toBe(
      "https://drive.google.com/thumbnail?id=drive-file-abc&sz=w800",
    );
    expect(detail.photos[0]?.previewUrl).toBe(
      "https://drive.google.com/thumbnail?id=drive-file-abc&sz=w1600",
    );
  });
});
