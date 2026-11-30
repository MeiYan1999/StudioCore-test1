import { describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/share/[token]/download/route";
import { getDb } from "@/lib/db/client";
import { createTestDb } from "../helpers/test-db";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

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
});

vi.mocked(getDb).mockReturnValue(createTestDb());
