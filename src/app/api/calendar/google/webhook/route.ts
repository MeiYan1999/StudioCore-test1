import { getDb } from "@/lib/db/client";
import { handleGoogleCalendarWebhook } from "@/lib/services/google-calendar-sync-service";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const { status } = await handleGoogleCalendarWebhook(getDb(), request.headers);
  return new Response(null, { status });
}
