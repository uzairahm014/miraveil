import type { Metadata } from "next";
import WorldClient from "../lib/WorldClient";
import "../worlds.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Rooftop Loft · Miraveil Worlds",
  description:
    "Enter Rooftop Loft: your own sky-high apartment and terrace in real-time 3D. Hang out in the loft lounge, place and rotate real furniture, cook a late-night snack, cross the pool deck and photo the skyline.",
};

export default function RooftopLoftPage() {
  return <WorldClient district="rooftop-loft" />;
}
