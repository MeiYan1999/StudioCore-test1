import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { WebsiteRenderer } from "@/components/website/website-renderer";
import { parseWebsiteConfig } from "@/lib/website/config";

vi.mock("@/lib/website/fonts", () => ({
  websiteFontVariables: "",
  websiteFontFamily: () => "serif",
}));

describe("website block renderer", () => {
  it("renders enabled blocks in saved order with their data on the public site", () => {
    const config = parseWebsiteConfig({
      theme: { styleId: "suong-som-dalat" },
      blogPosts: [
        { id: "studio-post", title: "Kinh nghiệm ngoại cảnh", content: "Hẹn nhau trước giờ vàng." },
        { id: "draft-body", title: "", content: "Nội dung chỉ có trong bản nháp" },
        { id: "draft-title", title: "Tiêu đề chỉ có trong bản nháp", content: "" },
      ],
      pageBlocks: [
        { id: "stats", type: "custom_stats", data: { items: [{ title: "48 giờ", subtitle: "Chọn ảnh" }] } },
        { id: "blog", type: "blog" },
        { id: "steps", type: "custom_steps", data: { items: [{ title: "Chuẩn bị bối cảnh", subtitle: "" }] } },
        { id: "cta", type: "custom_cta", data: { heading: "Tư vấn riêng", buttonLabel: "Bắt đầu", buttonHref: "#dat-lich" } },
        { id: "text", type: "custom_text", data: { body: "Câu chuyện của studio" } },
        { id: "hidden-text", type: "custom_text", enabled: false, data: { body: "Nội dung bị ẩn" } },
      ],
    });
    const html = renderToStaticMarkup(createElement(WebsiteRenderer, {
      config,
      data: { services: [], albums: [], photos: [], availability: [] },
      studioName: "Studio",
      slug: "test-studio",
    }));

    const copy = ["48 giờ", "Kinh nghiệm ngoại cảnh", "Chuẩn bị bối cảnh", "Tư vấn riêng", "Câu chuyện của studio"];
    expect(copy.every((entry) => html.includes(entry))).toBe(true);
    expect(copy.map((entry) => html.indexOf(entry))).toEqual(copy.map((entry) => html.indexOf(entry)).sort((a, b) => a - b));
    expect(html).toContain("Hẹn nhau trước giờ vàng.");
    expect(html).toMatch(/href="#dat-lich"[^>]*>Bắt đầu/);
    expect(html).not.toContain("Nội dung bị ẩn");
    expect(html).not.toContain("Nội dung chỉ có trong bản nháp");
    expect(html).not.toContain("Tiêu đề chỉ có trong bản nháp");
    expect(html).toContain("lg:grid-cols-[13rem_minmax(0,1fr)]");
  });
});
