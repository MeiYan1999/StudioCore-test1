import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WebsiteRenderer } from "@/components/website/website-renderer";
import { getActorContext } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import {
  getPublicWebsite,
  getWebsitePublicData,
  recordWebsiteEvent,
} from "@/lib/services/website-service";

export const dynamic = "force-dynamic";

type RouteProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview?: string }>;
};

export async function generateMetadata({
  params,
}: RouteProps): Promise<Metadata> {
  const { slug } = await params;
  const website = getPublicWebsite(getDb(), slug);
  if (!website) return { title: "Website Studio" };
  return {
    title:
      website.config.seo.title ||
      website.config.general.studioName ||
      website.tenantName,
    description: website.config.seo.description || website.config.general.slogan,
  };
}

export default async function WebsitePage({ params, searchParams }: RouteProps) {
  const { slug } = await params;
  const { preview } = await searchParams;
  const requestedPreview = preview === "1";
  const actor = requestedPreview ? await getActorContext() : null;
  const db = getDb();
  const website = getPublicWebsite(db, slug, actor?.tenantId);
  if (!website) notFound();

  const isPreview =
    requestedPreview && actor?.tenantId === website.tenantId;
  if (!isPreview) recordWebsiteEvent(db, website.tenantId, "view");

  return (
    <WebsiteRenderer
      config={website.config}
      data={getWebsitePublicData(db, website.tenantId, website.config)}
      slug={slug}
      studioName={website.tenantName}
      preview={isPreview}
    />
  );
}
