import type { Metadata } from "next";
import WorldClient from "../lib/WorldClient";
import "../worlds.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sakura District · Miraveil Worlds",
  description:
    "Enter Sakura District: a spring dusk lantern lane in real-time 3D. Cross the vermilion bridge over the koi stream, visit the tea house, dango stall, yukata gallery and omikuji shrine, and recover six sakura petals.",
};

export default function SakuraDistrictPage() {
  return <WorldClient district="sakura-district" />;
}
