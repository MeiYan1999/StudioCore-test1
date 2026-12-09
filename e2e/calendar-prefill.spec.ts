import { expect, test } from "@playwright/test";

test("mở form xếp lịch từ liên kết có giờ điền sẵn rồi lưu được", async ({ page }) => {
  await page.goto("/login");
  await page.locator("#email").fill("owner@studiocore.demo");
  await page.locator("#password").fill("Demo@123");
  await page.getByRole("button", { name: "Đăng nhập với mật khẩu", exact: true }).click();
  await page.waitForURL("**/manage/**");

  await page.goto("/manage/calendar?date=2026-12-12&prefillStart=2026-12-12T10:00&prefillEnd=2026-12-12T12:00");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Xếp lịch chụp" })).toBeVisible();
  await expect(dialog.locator("#booking-start")).toHaveValue("2026-12-12T10:00");
  await expect(dialog.locator("#booking-end")).toHaveValue("2026-12-12T12:00");
  await dialog.locator("#booking-order").selectOption({ label: /DH-20261106-0006/ as unknown as string }).catch(async () => {
    const option = dialog.locator("#booking-order option", { hasText: "DH-20261106-0006" });
    await dialog.locator("#booking-order").selectOption(await option.getAttribute("value") ?? "");
  });
  await dialog.getByRole("button", { name: "Xếp lịch", exact: true }).click();
  await page.waitForURL("**/manage/calendar/*");
  await expect(page.getByText(/10:00 12\/12\/2026/).first()).toBeVisible();
});
