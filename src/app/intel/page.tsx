import type { Metadata } from "next";
import { getSessionUser } from "@/lib/auth";
import IntelApp from "./IntelApp";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Anime Intelligence",
  description:
    "A deep anime analysis workspace with real spoiler protection, grounded AniList data, saved analyses and follow-up questions.",
  alternates: { canonical: "/intel" },
};

export default async function IntelPage() {
  const user = await getSessionUser();
  return (
    <div className="pt-4">
      <IntelApp signedIn={Boolean(user)} />
    </div>
  );
}
