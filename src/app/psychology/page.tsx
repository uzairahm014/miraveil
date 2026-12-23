import type { Metadata } from "next";
import { getSessionUser } from "@/lib/auth";
import PsychologyApp from "./PsychologyApp";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Character Psychology Lab",
  description:
    "Analyse anime characters: personality, motivations, relationships, decisions, growth, comparisons and clearly labelled what-if scenarios, with spoiler protection.",
  alternates: { canonical: "/psychology" },
};

export default async function PsychologyPage() {
  const user = await getSessionUser();
  return (
    <div className="pt-4">
      <PsychologyApp signedIn={Boolean(user)} />
    </div>
  );
}
