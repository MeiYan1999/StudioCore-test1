import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/marketing/content";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/manage/", "/crm/", "/api/", "/share/", "/khach/", "/de-xuat/", "/demo", "/reset-password"],
      },
    ],
    sitemap: `${siteUrl()}/sitemap.xml`,
    host: siteUrl(),
  };
}
