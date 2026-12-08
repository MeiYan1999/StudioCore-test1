import { expect, test } from "@playwright/test";

test("đặt hoa hồng riêng 10% cho một nhân sự", async ({ page }) => {
  await page.goto("/login");
  await page.locator("#email").fill("owner@studiocore.demo");
  await page.locator("#password").fill("Demo@123");
  await page.getByRole("button", { name: "Đăng nhập với mật khẩu", exact: true }).click();
  await page.waitForURL("**/manage/**");

  await page.goto("/manage/staff");
  const row = page.getByRole("row").filter({ hasText: "SC-PHOTO" }).first();
  await row.getByRole("button", { name: /Sửa lương & hoa hồng/ }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText("Lương & hoa hồng —")).toBeVisible();
  await sheet.getByLabel("Phần trăm giá trị đơn").check();
  await sheet.getByLabel("Phần trăm (1–100)").fill("10");
  await sheet.getByRole("button", { name: "Lưu hoa hồng" }).click();
  await expect(page.getByRole("row").filter({ hasText: "SC-PHOTO" }).first().getByText("10%")).toBeVisible();

  await page.goto("/manage/finance/commissions");
  await expect(page.getByRole("heading", { name: "Mức riêng theo nhân sự" })).toBeVisible();
  await expect(page.getByText("10%").first()).toBeVisible();
});
