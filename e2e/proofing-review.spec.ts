import { test, expect, type APIRequestContext, type Page } from "@playwright/test";
import Database from "better-sqlite3";
import { resolveDbFilename } from "../src/lib/db/client";

const slug = "demo-share-album-01";
const red = "#ef4444";
const blue = "#3b82f6";
const redStroke = { c: red, w: 0.02, p: [[0.5, 0.5]] };
const blueStroke = { c: blue, w: 0.02, p: [[0.2, 0.2]] };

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

test("PhotoShare displays saved color notes when selections are locked", async ({ page, request }) => {
  const code = "ANH-002";
  const note = "Làm sáng vùng được tô đỏ";
  await annotate(request, code, [redStroke], { [red]: note });
  const db = new Database(resolveDbFilename(process.env.DATABASE_URL ?? "./data/studiocore.db"), { fileMustExist: true });
  const albumId = "album-demo-01";
  const { selection_status: previousStatus } = db.prepare("SELECT selection_status FROM albums WHERE id = ?").get(albumId) as { selection_status: string };
  const setStatus = db.prepare("UPDATE albums SET selection_status = ? WHERE id = ?");
  try {
    setStatus.run("locked", albumId);
    await page.goto(`/share/${slug}`);
    const dialog = await openPhoto(page, code);
    await expect(dialog.getByRole("button", { name: "Bút vẽ" })).toHaveCount(0);
    await expect(dialog.getByText(note, { exact: true })).toBeVisible();
  } finally {
    setStatus.run(previousStatus, albumId);
    db.close();
    await annotate(request, code, []);
  }
});

test("PhotoShare does not restore a deleted color note when drawing that color again after saving", async ({ page, request }) => {
  const code = "ANH-003";
  await annotate(request, code, [redStroke, blueStroke], { [red]: "Ghi chú đã xóa" });
  try {
    await page.goto(`/share/${slug}`);
    const dialog = await openPhoto(page, code);
    await dialog.getByRole("button", { name: "Bút vẽ" }).click();
    await dialog.getByRole("button", { name: "Tẩy", exact: true }).click();
    await clickDrawingCenter(page);
    await expect(dialog.getByRole("textbox", { name: "Ghi chú cho màu đỏ" })).toHaveCount(0);
    await dialog.getByRole("button", { name: "Lưu", exact: true }).click();
    await dialog.getByRole("button", { name: "Bút vẽ" }).click();
    await dialog.getByRole("button", { name: "Màu đỏ", exact: true }).click();
    await clickDrawingCenter(page);
    await expect(dialog.getByRole("textbox", { name: "Ghi chú cho màu đỏ" })).toHaveValue("");
  } finally {
    await annotate(request, code, []);
  }
});
