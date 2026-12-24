import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Clapperboard, BookOpen, Users, Sparkles, Gamepad2, Scissors } from "lucide-react";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "About",
  description:
    "Miraveil is a night-side entertainment platform for anime, manga, editing, wallpapers, community, music, an original game and an AI companion.",
  alternates: { canonical: "/about" },
  openGraph: {
    title: "About · Miraveil",
    description: "Anime, manga, editing, wallpapers, community and an original game in one place.",
    type: "website",
    siteName: "Miraveil",
    url: "/about",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Miraveil" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "About · Miraveil",
    description: "Anime, manga, editing, wallpapers, community and an original game in one place.",
    images: ["/opengraph-image"],
  },
};

const PILLARS = [
  { icon: Clapperboard, title: "Watch and read", text: "Anime and manga discovery, official provider links and a player for files and streams you have the rights to use." },
  { icon: Scissors, title: "Create", text: "A browser editor with a multi-track timeline, keyframes, effects, time remapping and real 4K export." },
  { icon: Users, title: "Belong", text: "Profiles, posts, edits, direct messages, voice and video calls, points and creator rewards." },
  { icon: Sparkles, title: "Companion", text: "A 3D anime companion with a room, moods, reactions and a routine that follows your local time." },
  { icon: BookOpen, title: "Read your way", text: "A reader for manga you own, with vertical and page modes, right-to-left reading and saved progress." },
  { icon: Gamepad2, title: "Play", text: "Miraveil Worlds: Neon Downtown, Sakura District, Rooftop Loft, Aetherveil and the Kisetsu Ward open-world district." },
];

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl pb-16">
      <div className="pt-10">
        <p className="eyebrow">About</p>
        <h1 className="display mt-3 text-4xl leading-tight sm:text-5xl">A night side for anime.</h1>
        <p className="mt-4 max-w-2xl text-[0.92rem] leading-relaxed text-[#a6a6b8]">
          Miraveil brings watching, reading, editing, wallpapers, community and an original game into one place.
          Everything is free while the platform grows. Your account keeps your progress, projects and messages in one home.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/anime" className="btn btn-primary">
            Browse anime <ArrowRight size={14} />
          </Link>
          <Link href="/download" className="btn">
            Get the app
          </Link>
        </div>
      </div>

      <div className="mt-10 grid gap-3 sm:grid-cols-2">
        {PILLARS.map((pillar) => (
          <section key={pillar.title} className="panel p-5">
            <pillar.icon size={18} className="text-[color:var(--t-accent-2)]" />
            <h2 className="mt-3 text-[0.95rem] font-medium">{pillar.title}</h2>
            <p className="mt-1.5 text-[0.8rem] leading-relaxed text-[#8b8b9e]">{pillar.text}</p>
          </section>
        ))}
      </div>

      <section className="panel mt-8 p-6">
        <h2 className="text-lg font-medium">Where the content comes from</h2>
        <p className="mt-2 text-[0.84rem] leading-relaxed text-[#a6a6b8]">
          Anime and manga details come from AniList. Playback uses official provider links, or a file or stream you own.
          Miraveil does not host unlicensed episodes or chapters. Community work belongs to the person who made it.
        </p>
        <p className="mt-3 text-[0.84rem] leading-relaxed text-[#a6a6b8]">
          The brand, the interface, the companion room and Kisetsu Ward are original work. Builds are unsigned unless
          the download page says otherwise.
        </p>
      </section>

      <p className="mt-8 text-[0.72rem] text-[#61627a]">
        Questions about the platform? Use the message button on the official <Link href="/u/miraveil" className="underline decoration-white/25 underline-offset-4">Miraveil profile</Link>.
      </p>
    </div>
  );
}
