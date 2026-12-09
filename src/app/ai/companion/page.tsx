import type { Metadata } from "next";
import { getSessionUser } from "@/lib/auth";
import CompanionApp from "./CompanionApp";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "AI Companion",
  description: "Create an original anime-inspired companion with a room, a routine and a memory of your visits.",
};

export default async function CompanionPage() {
  const user = await getSessionUser();
  return (
    <div className="pt-4">
      <CompanionApp signedIn={Boolean(user)} />
    </div>
  );
}
