import { SettingsFrame } from "@/components/shared/settings-frame";
import { requireActor } from "@/lib/auth/session";
import { buildSettingsGroups } from "@/lib/ui/sections";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireActor();
  return <SettingsFrame groups={buildSettingsGroups(actor)}>{children}</SettingsFrame>;
}
