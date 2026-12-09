import { NextResponse, type NextRequest } from "next/server";
import { getActorContext } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { getEnv } from "@/lib/env";
import {
  canManageGoogleCalendar,
  getGoogleCalendarConfig,
  getGoogleCalendarConnection,
  GOOGLE_CALENDAR_STATE_COOKIE,
  GOOGLE_CALENDAR_STATE_TTL,
  startGoogleCalendarOAuth,
} from "@/lib/services/google-calendar-service";

export const dynamic = "force-dynamic";

/** Owner onboarding: send the fresh owner straight to the Google consent screen for the calendar scope. */
export async function GET(request: NextRequest) {
  const config = getGoogleCalendarConfig(request.headers);
  const origin = config?.redirectUri.origin ?? getEnv().NEXT_PUBLIC_SITE_URL;
  const welcome = new URL("/manage/settings/mode?welcome=1", origin);
  const actor = await getActorContext();
  if (!actor) return NextResponse.redirect(new URL("/login", origin));
  if (!config || !canManageGoogleCalendar(actor) || !actor.branches[0]) return NextResponse.redirect(welcome);
  const reconsent = request.nextUrl.searchParams.get("reconsent") === "1";
  const existing = reconsent ? getGoogleCalendarConnection(getDb(), actor.tenantId) : undefined;
  const flow = startGoogleCalendarOAuth(config, actor, {
    calendarId: existing?.calendarId ?? "primary",
    branchId: existing?.branchId ?? actor.branches[0].id,
    onboarding: !reconsent,
  });
  if (!flow) return NextResponse.redirect(welcome);
  const response = NextResponse.redirect(flow.url);
  response.cookies.set(GOOGLE_CALENDAR_STATE_COOKIE, flow.cookieValue, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.redirectUri.protocol === "https:",
    path: config.redirectUri.pathname,
    maxAge: GOOGLE_CALENDAR_STATE_TTL,
  });
  return response;
}
