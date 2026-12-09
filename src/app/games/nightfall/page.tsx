import type { Metadata } from "next";
import { getSessionUser } from "@/lib/auth";
import NightfallGame from "./NightfallGame";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Nightfall — a Miraveil original",
  description:
    "Play Nightfall: an original anime-inspired open-city vertical slice. Walk Kisetsu Ward, meet its people, find Sora's parcel and make the last train.",
};

export default async function NightfallPage() {
  const user = await getSessionUser();
  return <NightfallGame signedIn={Boolean(user)} />;
}
