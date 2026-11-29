import { hasPermission } from "./permissions";
import type { Permission } from "./roles";
import type { ActorContext } from "./types";

const localOrigin = "https://studiocore.invalid";

const studioDestinations: [Permission, string][] = [
  ["dashboard.view", "/manage/dashboard"],
  ["khachhang.xem", "/manage/customers"],
  ["orders.view", "/manage/orders"],
  ["lichchup.xem", "/manage/calendar"],
  ["tasks.view", "/manage/tasks"],
  ["staff.view", "/manage/staff"],
  ["soquy.xem", "/crm/so-quy"],
  ["luong.xem", "/manage/payroll"],
  ["reports.view", "/manage/reports"],
  ["album.xem", "/manage/photos"],
  ["nhatky.xem", "/manage/activity-log"],
  ["settings.view", "/manage/settings"],
  ["settings.manage", "/manage/settings"],
];

export function passwordChangeReturnTo(
  actor: Pick<ActorContext, "role" | "permissions">,
  returnTo?: string,
): string {
  if (actor.role === "platform_admin" && hasPermission(actor.permissions, "tenants.manage")) {
    return "/platform";
  }

  if (
    returnTo?.startsWith("/manage/") ||
    returnTo?.startsWith("/crm/so-quy") ||
    returnTo?.startsWith("/website-studio")
  ) {
    const url = new URL(returnTo, localOrigin);
    if (
      url.origin === localOrigin &&
      (url.pathname.startsWith("/manage/") || url.pathname === "/crm/so-quy" || url.pathname === "/website-studio")
    ) {
      return url.pathname + url.search;
    }
  }

  return studioDestinations.find(([permission]) => hasPermission(actor.permissions, permission))?.[1] ?? "/";
}
