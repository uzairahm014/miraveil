import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import NotificationSettingsClient from "@/components/settings/NotificationSettingsClient";

export const dynamic = "force-dynamic";

export default async function NotificationSettingsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/settings/notifications");
  return <NotificationSettingsClient />;
}
