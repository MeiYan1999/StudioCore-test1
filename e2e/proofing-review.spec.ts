import { test, expect, type APIRequestContext, type Page } from "@playwright/test";

const slug = "demo-share-album-01";
const red = "#ef4444";
const redStroke = { c: red, w: 0.02, p: [[0.5, 0.5]] };

async function annotate(
  request: APIRequestContext,
  code: string,
  strokes: typeof redStroke[],
  notes: Record<string, string> = {},
) {
  const response = await request.post("/api/g/annotate", {
    data: { slug, photoId: `photo-demo-${code.toLowerCase()}`, strokes, notes },
  });
  expect(response.ok()).toBe(true);
}

async function openPhoto(page: Page, code: string) {
  await page.getByRole("button", { name: `Xem ảnh ${code}`, exact: true }).click();
  return page.getByRole("dialog", { name: `Ảnh ${code}`, exact: true });
}

async function clickDrawingCenter(page: Page) {
  await page.locator("[data-drive-markup-editor] svg[viewBox='0 0 1 1']").click();
}

test("PhotoShare restores page scrolling when the last annotation is cleared from the notes tab", async ({ page, request }) => {
  const code = "ANH-001";
  await annotate(request, code, [redStroke]);
  try {
    await page.goto(`/share/${slug}`);
    await page.getByRole("button", { name: /^Ghi chú \(\d+\)$/ }).click();
    const dialog = await openPhoto(page, code);
    await expect(page.locator("body")).toHaveCSS("overflow", "hidden");
    await dialog.getByRole("button", { name: "Bút vẽ" }).click();
    await dialog.getByRole("button", { name: "Tẩy", exact: true }).click();
    await clickDrawingCenter(page);
    await dialog.getByRole("button", { name: "Lưu", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
  } finally {
    await annotate(request, code, []);
  }
});
