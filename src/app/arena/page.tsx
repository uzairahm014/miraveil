import type { Metadata } from "next";
import { getSessionUser } from "@/lib/auth";
import ArenaClient from "./ArenaClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Neon Arena · Miraveil",
  description:
    "Neon Arena is an original Babylon.js 3D combat game inside Miraveil: dash, chain blade combos, fire a Nova ultimate, beat waves and bosses, and save your best score and upgrades to your account.",
  alternates: { canonical: "/arena" },
};

export default async function ArenaPage() {
  const user = await getSessionUser();
  return <ArenaClient signedIn={Boolean(user)} />;
}
