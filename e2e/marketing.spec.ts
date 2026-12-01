import { test, expect } from "@playwright/test";

test.describe("landing và public website", () => {
  test("landing đủ section, tabs, FAQ, pricing và responsive", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.getByRole("heading", { name: /Vận hành Studio Tinh gọn/ })).toBeVisible();
    for (const text of [
      "Từ thủ công rời rạc đến hệ thống tự động thông minh.",
      "Bắt đầu vận hành trong 4 bước đơn giản.",
      "Thiết kế chuẩn mực cho Studio Việt Nam.",
      "Một nền tảng. Mọi hoạt động.",
      "Trực quan, tinh gọn & dễ làm quen.",
      "Gói cước linh hoạt cho mọi quy mô studio.",
      "Studio nói gì về StudioCore?",
      "Câu hỏi thường gặp.",
      "Tài liệu hướng dẫn chi tiết.",
      "Bắt đầu nâng tầm studio ngay hôm nay.",
    ]) {
      await expect(page.getByText(text, { exact: false }).first()).toBeVisible();
    }

    await page.getByRole("tab", { name: "Đơn hàng" }).click();
    await expect(page.getByRole("img", { name: "Quản lý đơn hàng" }).first()).toBeVisible();
    await page.getByRole("button", { name: "Tôi có thể thanh toán theo hình thức nào?" }).click();
    await expect(page.getByText("Hệ thống hỗ trợ thanh toán linh hoạt")).toBeVisible();
    await page.getByRole("button", { name: "Theo năm (tiết kiệm 2 tháng)" }).click();
    await expect(page.getByText("4.990.000 ₫", { exact: false }).first()).toBeVisible();

    const broken = await page.evaluate(() =>
      [...document.images]
        .filter((image) => image.complete && image.naturalWidth === 0)
        .map((image) => image.src),
    );
    expect(broken).toEqual([]);
  });

  test("mobile menu và public pages", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto("/");
    await page.getByRole("button", { name: "Mở menu" }).click();
    await expect(page.getByRole("dialog").getByRole("link", { name: "Tính năng" })).toBeVisible();
    await page.keyboard.press("Escape");
    for (const route of [
      "/phan-mem-quan-ly-studio",
      "/crm-studio-chup-anh",
      "/pricing",
      "/guide",
      "/blog",
      "/blog/checklist-van-hanh-studio-chup-anh",
      "/terms",
      "/privacy",
      "/data-deletion",
      "/contact",
    ]) {
      const response = await page.goto(route);
      expect(response?.status()).toBe(200);
      await expect(page.locator("h1")).toHaveCount(1);
    }
  });

  test("SEO, JSON-LD, sitemap và robots", async ({ page, request }) => {
    await page.goto("/");
    const jsonLd = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(jsonLd.length).toBeGreaterThanOrEqual(3);
    const types = jsonLd.map((value) => JSON.parse(value)["@type"]);
    expect(types).toEqual(expect.arrayContaining(["Organization", "SoftwareApplication", "FAQPage"]));
    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    expect(await sitemap.text()).toContain("/pricing");
    const robots = await request.get("/robots.txt");
    expect(await robots.text()).toContain("Sitemap:");
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
  });

  test("đăng ký nhận dùng thử Doanh nghiệp 6 tháng và mở thanh toán theo năm", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Tên studio", { exact: true }).fill("Studio kiểm thử gói cước");
    await page.getByLabel("Tên chủ studio").fill("Chủ Studio QA");
    await page.getByLabel("Email", { exact: true }).fill(`billing-${Date.now()}@example.test`);
    await page.getByLabel("Mật khẩu", { exact: true }).fill("LocalBilling9307");
    await page.getByLabel("Xác nhận mật khẩu").fill("LocalBilling9307");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Tạo tài khoản dùng thử" }).click();
    await expect(page.getByText(/gói Doanh nghiệp trong 6 tháng với đầy đủ tính năng/)).toBeVisible();

    await page.goto("/manage/settings/billing?plan=enterprise&cycle=yearly");
    await expect(page.getByRole("heading", { name: "Dùng thử Doanh nghiệp 6 tháng" })).toBeVisible();
    await expect(page.getByText(/Còn \d+ ngày/)).toBeVisible();
    await expect(page.getByRole("button", { name: /Theo năm/ })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("6.990.000 ₫")).toBeVisible();
    await page.getByRole("button", { name: "Chọn gói Doanh nghiệp" }).click();
    const checkout = page.getByRole("dialog", { name: "Thanh toán gói Doanh nghiệp" });
    await expect(checkout).toBeVisible();
    await expect(checkout.getByText("6.990.000 ₫")).toBeVisible();
  });
});
