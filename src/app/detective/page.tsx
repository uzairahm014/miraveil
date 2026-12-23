import type { Metadata } from "next";
import { getSessionUser } from "@/lib/auth";
import DetectiveApp from "./DetectiveApp";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Anime Detective",
  description: "Describe a scene, character or fight you remember and let Miraveil Anime Detective identify the anime.",
  alternates: { canonical: "/detective" },
};

export default async function DetectivePage() {
  const user = await getSessionUser();
  return (
    <div className="pt-4">
      <DetectiveApp signedIn={Boolean(user)} />
    </div>
  );
}
