import type { Metadata } from "next";
import { getSessionUser } from "@/lib/auth";
import SceneApp from "./SceneApp";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Anime Scene Explainer",
  description:
    "Describe an anime scene, paste the dialogue or add a screenshot and get a spoiler-safe explanation of what happens, why it matters and what it calls back to.",
  alternates: { canonical: "/scene" },
};

export default async function ScenePage() {
  const user = await getSessionUser();
  return (
    <div className="pt-4">
      <SceneApp signedIn={Boolean(user)} />
    </div>
  );
}
