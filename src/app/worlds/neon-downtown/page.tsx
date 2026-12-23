import type { Metadata } from "next";
import WorldClient from "../lib/WorldClient";
import "../worlds.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Neon Downtown · Miraveil Worlds",
  description:
    "Enter Neon Downtown: a rain-soaked Japanese night district in real-time 3D. Walk the street with your own anime avatar, recover neon shards, visit six spots and take skyline photos.",
};

export default function NeonDowntownPage() {
  return <WorldClient district="neon-downtown" />;
}
