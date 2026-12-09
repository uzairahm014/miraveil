import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ProfileRedirect() {
  const user = await getSessionUser();
  if (user) redirect(`/u/${user.handle}`);
  redirect("/login?next=/profile");
}
