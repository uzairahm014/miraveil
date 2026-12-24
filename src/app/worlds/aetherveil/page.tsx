import type { Metadata } from "next";
import WorldClient from "../lib/WorldClient";
import "../worlds.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Aetherveil · Miraveil Worlds",
  description:
    "Enter Aetherveil: a rooftop sky terrace above a floating-ring city in real-time 3D. Play as one of seven original Aetherveil cast figures or a CC0 avatar, see the ASV-9 supercar and dropships, recover six aether shards and photograph the skyline.",
};

export default function AetherveilPage() {
  return <WorldClient district="aetherveil" />;
}
