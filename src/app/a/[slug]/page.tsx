import { redirect } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { getDriveShareBySlug } from "@/lib/services/drive-service";

export default async function ProofingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { share } = getDriveShareBySlug(getDb(), slug);
  redirect(`/${share ? "drive" : "share"}/${encodeURIComponent(slug)}`);
}
