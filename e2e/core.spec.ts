import { test, expect } from "@playwright/test";

async function login(page: import("@playwright/test").Page, email: string, password = "Demo@123") {
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Đăng nhập với mật khẩu", exact: true }).click();
}

test.describe("app thật và vai trò", () => {
  test("owner xem các route chính", async ({ page }) => {
    await login(page, "owner@studiocore.demo");
    await page.waitForURL("**/manage/dashboard");
    const routes: [string, string][] = [
      ["/manage/dashboard", "Tổng quan"],
      ["/manage/customers", "Khách hàng"],
      ["/manage/orders", "Đơn hàng"],
      ["/manage/calendar", "Lịch chụp"],
      ["/manage/photos", "Album ảnh"],
      ["/manage/finance", "Sổ quỹ"],
      ["/manage/tasks", "Công việc"],
      ["/manage/payroll", "Bảng lương"],
      ["/manage/reports", "Báo cáo"],
      ["/manage/settings/studio", "Cài đặt studio"],
    ];
    for (const [route, heading] of routes) {
      const response = await page.goto(route);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole("heading", { name: heading, exact: true }).first()).toBeVisible();
    }
  });

  test("owner gói Pro không có quyền xem nhật ký hoạt động", async ({ page }) => {
    await login(page, "owner@studiocore.demo");
    await page.waitForURL("**/manage/dashboard");
    await page.goto("/manage/activity-log");
    await expect(page.getByRole("heading", { name: "403 — Không có quyền truy cập" })).toBeVisible();
    await expect(page.getByText("Vai trò của bạn không có quyền xem nhật ký.")).toBeVisible();
  });

  test("smoke toàn bộ route chính", async ({ page }) => {
    test.setTimeout(150_000);
    await login(page, "owner@studiocore.demo");
    await page.waitForURL("**/manage/dashboard");
    const routes = [
      "/manage/dashboard",
      "/manage/customers",
      "/manage/customers/customer-demo-01",
      "/manage/orders",
      "/manage/orders/order-demo-01",
      "/manage/orders/order-demo-01/contract",
      "/manage/orders/order-demo-01/receipt",
      "/manage/services",
      "/manage/vouchers",
      "/manage/products",
      "/manage/calendar",
      "/manage/calendar/appointment-demo-01",
      "/manage/settings/rooms",
      "/manage/photos",
      "/manage/photos/albums/new",
      "/manage/photos/filter",
      "/manage/albums/album-demo-01",
      "/manage/albums/album-demo-01/filter",
      "/manage/albums/album-demo-01/notes",
      "/manage/wardrobe",
      "/manage/wardrobe/wardrobe-demo-01",
      "/manage/wardrobe/rentals",
      "/manage/equipment",
      "/manage/equipment/equipment-demo-camera",
      "/manage/finance",
      "/manage/finance/invoices",
      "/manage/finance/debts",
      "/manage/finance/commissions",
      "/manage/payroll",
      "/manage/reports",
      "/manage/reports/invoices/invoice-demo-01/print",
      "/manage/reports/tax/print",
      "/manage/tasks",
      "/manage/documents",
      "/manage/campaigns",
      "/manage/inbox",
      "/manage/staff",
      "/manage/staff/attendance",
      "/manage/staff/leave",
      "/manage/settings/studio",
      "/manage/settings/branches",
      "/manage/settings/payments/sandbox",
      "/manage/settings/ai",
      "/manage/settings/integrations",
      "/manage/settings/users",
      "/manage/settings/roles",
      "/manage/settings/sessions",
      "/manage/activity-log",
      "/share/demo-share-album-01",
    ];
    for (const route of routes) {
      const response = await page.goto(route);
      expect(response?.status(), `${route} phải trả 200`).toBe(200);
    }
  });
  test("PhotoShare public và demo read-only", async ({ page }) => {
    await page.goto("/share/demo-share-album-01");
    await expect(page.getByRole("heading", { name: "Album Cưới Demo" })).toBeVisible();
    await expect(page.getByText("Đây là môi trường demo.")).toBeVisible();
    await expect(page.locator("article")).toHaveCount(12);
    await page.goto("/demo");
    await page.waitForURL("**/manage/dashboard?demo=1");
    await expect(page.getByText("Đây là dữ liệu demo. Chế độ chỉ xem")).toBeVisible();
    await expect(page.getByRole("link", { name: "Người dùng" })).toHaveCount(0);
    await page.getByRole("button", { name: "Mở menu tài khoản" }).click();
    await expect(page.getByRole("menuitem", { name: "Đổi mật khẩu" })).toHaveCount(0);
    await page.goto("/change-password");
    await expect(page.getByText("Không thể đổi mật khẩu trong phiên demo chỉ xem.")).toBeVisible();
  });

  test("PhotoShare so sánh đúng hai ảnh cạnh nhau", async ({ page }) => {
    await page.goto("/a/demo-share-album-01");
    const compare = page.getByRole("button", { name: /^So sánh \(\d\/2\)$/ });
    const candidates = page.getByRole("button", { name: /^So sánh .*\.jpg$/i });
    await expect(compare).toBeDisabled();
    const labels = await Promise.all([candidates.nth(0).getAttribute("aria-label"), candidates.nth(1).getAttribute("aria-label")]);
    await candidates.nth(0).click();
    await expect(compare).toBeDisabled();
    await candidates.nth(1).click();
    await compare.click();
    const dialog = page.getByRole("dialog", { name: "So sánh 2 ảnh" });
    await expect(dialog.getByRole("img")).toHaveCount(2);
    for (const label of labels) {
      await expect(dialog.getByRole("img", { name: label?.replace("So sánh ", ""), exact: true })).toBeVisible();
    }
    const images = dialog.getByRole("img");
    await expect.poll(() => images.evaluateAll((elements) => elements.every((element) =>
      element instanceof HTMLImageElement && element.complete && element.naturalWidth > 0,
    ))).toBe(true);
    const first = await images.nth(0).boundingBox();
    const second = await images.nth(1).boundingBox();
    expect(first!.x + first!.width).toBeLessThanOrEqual(second!.x);
    await dialog.getByRole("button", { name: "Đóng" }).click();
    await page.getByRole("button", { name: "Bỏ so sánh" }).click();
    await expect(compare).toBeDisabled();
  });

  test("platform admin vào /platform, không vào dữ liệu tenant", async ({ page }) => {
    await login(page, "platform@studiocore.demo");
    await page.waitForURL("**/platform");
    await expect(page.getByRole("heading", { name: "Quản lý Studio Khách hàng & Gói cước" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Đổi mật khẩu" })).toHaveCount(0);
    await page.goto("/change-password");
    await expect(page.getByText("Không thể đổi mật khẩu của tài khoản demo dùng chung.")).toBeVisible();
    await page.getByRole("link", { name: "Quay lại" }).click();
    await page.waitForURL("**/platform");
    await page.goto("/manage/customers");
    await expect(page.getByText("403 — Không có quyền truy cập")).toBeVisible();
  });

  test("chủ studio đổi mật khẩu và đăng nhập lại bằng mật khẩu mới", async ({ page }) => {
    const email = `password-change-${crypto.randomUUID()}@example.test`;
    const currentPassword = "Test-original-123!";
    const newPassword = "Test-changed-456!";

    await page.goto("/change-password");
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/register");
    await page.getByLabel("Tên studio").fill("Studio kiểm thử đổi mật khẩu");
    await page.getByLabel("Tên chủ studio").fill("Người dùng kiểm thử");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Mật khẩu", { exact: true }).fill(currentPassword);
    await page.getByLabel("Xác nhận mật khẩu").fill(currentPassword);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Tạo tài khoản dùng thử" }).click();
    await page.waitForURL("**/manage/settings/mode?welcome=1");

    await page.goto("/manage/customers?q=Studio");
    await page.getByRole("button", { name: "Mở menu tài khoản" }).click();
    await page.getByRole("menuitem", { name: "Đổi mật khẩu" }).click();
    await page.getByRole("link", { name: "Quay lại" }).click();
    await expect(page).toHaveURL(/\/manage\/customers\?q=Studio$/);

    await page.getByRole("button", { name: "Mở menu tài khoản" }).click();
    await page.getByRole("menuitem", { name: "Đổi mật khẩu" }).click();
    await page.getByLabel("Mật khẩu hiện tại").fill(currentPassword);
    await page.getByLabel("Mật khẩu mới", { exact: true }).fill(newPassword);
    await page.getByLabel("Xác nhận mật khẩu mới").fill(newPassword);
    await page.getByRole("button", { name: "Đổi mật khẩu", exact: true }).click();
    await expect(page.getByText("Đã đổi mật khẩu. Vui lòng đăng nhập lại bằng mật khẩu mới.")).toBeVisible();
    await login(page, email, currentPassword);
    await expect(page.getByText("Thông tin đăng nhập không đúng.")).toBeVisible();
    await login(page, email, newPassword);
    await page.waitForURL("**/manage/dashboard");
  });
});
