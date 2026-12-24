"use client";

import type { LabSlug } from "@/lib/labs-catalog";
import { CreateApp } from "./CreateApps";
import { ExploreApp } from "./ExploreApps";
import { MediaApp } from "./MediaApps";
import { PlayApp } from "./PlayApps";
import { WorkspaceApp } from "./WorkspaceApp";

/** One client entry point for the 16 Miraveil Apps. */
export default function LabApp({ slug }: { slug: LabSlug }) {
  if (
    slug === "universe-explorer" ||
    slug === "daily-briefing" ||
    slug === "watch-companion" ||
    slug === "timeline-lore" ||
    slug === "industry-insider"
  ) {
    return <ExploreApp slug={slug} />;
  }
  if (slug === "theory-lab" || slug === "creator-studio" || slug === "power-system-lab" || slug === "debate-arena") {
    return <CreateApp slug={slug} />;
  }
  if (slug === "challenge-arcade" || slug === "personality-lab" || slug === "world-simulator" || slug === "learning-academy") {
    return <PlayApp slug={slug} />;
  }
  if (slug === "voice-experience" || slug === "image-understanding") {
    return <MediaApp slug={slug} />;
  }
  return <WorkspaceApp />;
}
