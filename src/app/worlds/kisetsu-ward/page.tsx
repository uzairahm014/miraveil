import type { Metadata } from "next";
import { getSessionUser } from "@/lib/auth";
import NightfallGame from "@/app/games/nightfall/NightfallGame";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kisetsu Ward · Miraveil Worlds",
  description:
    "Enter Kisetsu Ward, the open-world district of Miraveil Worlds: walk a neon ward with residents who keep daily routines, take the main quest, buy dinner, keep a cat and wear your Worlds anime avatar.",
};

export default async function KisetsuWardPage() {
  const user = await getSessionUser();
  return <NightfallGame signedIn={Boolean(user)} />;
}
