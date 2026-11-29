import { notFound } from "next/navigation";
import { WebsiteRenderer } from "@/components/website/website-renderer";
import { defaultWebsiteConfig } from "@/lib/website/config";
import {
  applyWebsiteTemplate,
  WEBSITE_TEMPLATES,
} from "@/lib/website/templates";
import type { WebsitePublicData } from "@/lib/services/website-service";

export const dynamic = "force-dynamic";

export default async function WebsiteTemplatePreviewPage({
  params,
}: {
  params: Promise<{ templateId: string }>;
}) {
  const { templateId } = await params;
  const template = WEBSITE_TEMPLATES.find((item) => item.id === templateId);
  if (!template) notFound();
  const config = applyWebsiteTemplate(defaultWebsiteConfig(), template.id);
  const data: WebsitePublicData = {
    services: [],
    albums: [
      { id: "sample-album-1", title: "Một ngày đáng nhớ", coverUrl: null },
      { id: "sample-album-2", title: "Câu chuyện của chúng tôi", coverUrl: null },
      { id: "sample-album-3", title: "Khoảnh khắc thân thương", coverUrl: null },
    ],
    photos: [],
    availability: [],
  };

  return (
    <WebsiteRenderer
      config={config}
      data={data}
      slug={template.id}
      studioName={template.name}
      demo
    />
  );
}
