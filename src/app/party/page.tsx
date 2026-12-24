import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import PartyHub from "./PartyHub";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Watch Party",
  description:
    "Start a watch party, watch an anime episode in sync with friends and talk on a browser voice call.",
  alternates: { canonical: "/party" },
};

export default async function PartyPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/party");
  return (
    <div className="pt-4">
      <PartyHub displayName={user.display_name || user.handle} />
    </div>
  );
}
