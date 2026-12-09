"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getActorContext } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import {
  canManageGoogleCalendar,
  disconnectGoogleCalendar,
  setShareExternalEvents,
  getGoogleCalendarConfig,
  GOOGLE_CALENDAR_STATE_COOKIE,
  GOOGLE_CALENDAR_STATE_TTL,
  startGoogleCalendarOAuth,
} from "@/lib/services/google-calendar-service";
import { queueGoogleCalendarSync, stopChannel } from "@/lib/services/google-calendar-sync-service";

export async function connectGoogleCalendarAction(form: FormData) {
  const actor = await getActorContext();
  if (!canManageGoogleCalendar(actor)) redirect("/manage/calendar");
  if (!getGoogleCalendarConfig()) redirect("/manage/calendar?googleCalendar=unconfigured");
  const config = getGoogleCalendarConfig(await headers());
  if (!config) redirect("/manage/calendar?googleCalendar=host");
  const flow = startGoogleCalendarOAuth(config, actor, {
    branchId: form.get("branchId"), calendarId: form.get("calendarId"),
  });
  if (!flow) redirect("/manage/calendar?googleCalendar=invalid");
  const store = await cookies();
  store.set(GOOGLE_CALENDAR_STATE_COOKIE, flow.cookieValue, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.redirectUri.protocol === "https:",
    path: config.redirectUri.pathname,
    maxAge: GOOGLE_CALENDAR_STATE_TTL,
  });
  redirect(flow.url.toString());
}

export async function disconnectGoogleCalendarAction(filterQuery: string) {
  const actor = await getActorContext();
  if (!canManageGoogleCalendar(actor)) redirect("/manage/calendar");
  const config = getGoogleCalendarConfig();
  disconnectGoogleCalendar(getDb(), actor.tenantId, (connection) => {
    if (config) void stopChannel(config, connection);
  });
  if (config) {
    const store = await cookies();
    store.set(GOOGLE_CALENDAR_STATE_COOKIE, "", {
      path: config.redirectUri.pathname,
      maxAge: 0,
    });
  }
  const query = new URLSearchParams(filterQuery);
  query.set("googleCalendar", "disconnected");
  redirect(`/manage/calendar?${query}`);
}

export async function retryGoogleCalendarSyncAction(filterQuery: string) {
  const actor = await getActorContext();
  if (!canManageGoogleCalendar(actor)) redirect("/manage/calendar");
  queueGoogleCalendarSync(actor.tenantId);
  redirect(`/manage/calendar${filterQuery ? `?${filterQuery}` : ""}`);
}

export async function setShareExternalEventsAction(filterQuery: string, formData: FormData) {
  const actor = await getActorContext();
  if (!canManageGoogleCalendar(actor)) redirect("/manage/calendar");
  setShareExternalEvents(getDb(), actor, formData.get("share") === "on");
  redirect(`/manage/calendar${filterQuery ? `?${filterQuery}` : ""}`);
}
