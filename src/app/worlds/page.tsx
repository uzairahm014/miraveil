import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Award, Camera, Check, Compass, Gamepad2, ListChecks, MapPin, Moon, Play, Settings, Sparkles, Trophy, Users } from "lucide-react";

export const metadata: Metadata = {
  title: "Miraveil Worlds",
  description:
    "Miraveil Worlds: step into interactive 3D anime districts. Neon Downtown and Sakura District are playable now with a full third-person avatar, daily missions, mini-games, photo mode and a real leaderboard.",
  alternates: { canonical: "/worlds" },
};

const districts = [
  {
    slug: "neon-downtown",
    name: "Neon Downtown",
    jp: "ネオン・ダウンタウン",
    tag: "District 01 · Playable now",
    // Real in-game capture (not the hero key art) so the landing page never repeats the same picture.
    art: "/worlds/neon-downtown-ingame.jpg",
    text: "A rain-soaked Japanese night district. Neon signs, wet streets, an elevated loop train, six places to stop and six hidden shards.",
    playable: true,
    mood: "Rain · Neon · 23:40",
  },
  {
    slug: "sakura-district",
    name: "Sakura District",
    jp: "桜地区",
    tag: "District 02 · Playable now",
    art: "/worlds/sakura-district-ingame.jpg",
    text: "A warm spring dusk under the cherry trees. Cross the vermilion bridge over the koi stream, visit the dango stall, tea house, yukata gallery, rickshaw stand and omikuji shrine, and recover six sakura petals.",
    playable: true,
    mood: "Dusk · Petals · Lanterns",
  },
  {
    slug: "rooftop-loft",
    name: "Rooftop Loft",
    jp: "屋上ロフト",
    tag: "District 03 · In development",
    art: "/worlds/rooftop-loft.jpg",
    text: "A private sky-high room above the city. Concept art only — furniture placement and visits are planned, not built yet.",
    playable: false,
    mood: "Private room · Skyline · Lo-fi",
  },
];

const inside = [
  { icon: Gamepad2, title: "Walk as your avatar", text: "Five CC0 VRM characters with their original outfits and real bones: walking, sprinting, jumping, blinking and idle breathing. Switch at the Holo Gallery or Yukata Gallery." },
  { icon: MapPin, title: "Two districts, twelve places", text: "Neon Downtown: Midnight Ramen, Neon Arcade, Loop Line Station, Skyline Viewpoint, Smart Vending, Holo Gallery. Sakura District: Hanami Dango Stall, Sakura Tea House, Vermilion Bridge, Yukata Gallery, Rickshaw Stand, Omikuji Shrine." },
  { icon: Gamepad2, title: "Two real mini-games", text: "High / Low card game in Neon Arcade and Neon Reflex, a reaction game. Best streak and fastest reaction are saved. Draw omikuji fortunes at the Sakura shrine." },
  { icon: ListChecks, title: "Daily missions", text: "Three missions per district, the same for every player each day. Finish all three and claim one aura badge. Progress is saved and resets at local midnight." },
  { icon: Trophy, title: "A real leaderboard", text: "Every district has a leaderboard built only from stored player saves: shards, arcade streak, reflex best, aura badges, play time and score." },
  { icon: Camera, title: "Photo mode + cinematic camera", text: "Hide the HUD, ride a sweeping camera, then capture and download a clean JPEG of your shot." },
  { icon: Settings, title: "Runs on your device", text: "Low, Medium, High and Ultra profiles change resolution, bloom, weather and shadows live. Touch stick and buttons on phones." },
  { icon: Users, title: "Progress that stays", text: "Auto-save to your Miraveil account when signed in, with a browser save as backup. Each district keeps its own progress." },
];

const fresh = [
  { icon: ListChecks, title: "Daily missions", text: "Open the Daily button in a district. Recover shards or petals, order food, play a game, take a photo or draw a fortune. All three done gives one aura badge.", href: "/worlds/neon-downtown", cta: "Try in a district" },
  { icon: Gamepad2, title: "Neon Reflex", text: "A second game inside Neon Arcade: tap when the pad turns green. Your fastest reaction is saved and counts for a daily mission when it is 500 ms or faster.", href: "/worlds/neon-downtown", cta: "Open Neon Arcade" },
  { icon: Trophy, title: "Worlds leaderboard", text: "See every runner's real saved progress in each district, and your own rank. No demo rows: the board starts empty and fills as players save.", href: "/worlds/leaderboard", cta: "View leaderboard" },
];

export default function WorldsPage() {
  return (
    <div className="pb-14">
      {/* hero */}
      <section className="relative -mx-[clamp(1rem,3vw,2.5rem)] overflow-hidden border-b border-white/[0.06]">
        <div className="absolute inset-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/worlds/neon-downtown.jpg" alt="" className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,#05050a_4%,rgba(5,5,10,0.86)_44%,rgba(5,5,10,0.22)),linear-gradient(0deg,#05050a,transparent_62%)]" />
        </div>
        <div className="relative mx-auto max-w-[1560px] px-[clamp(1rem,3vw,2.5rem)] py-16 sm:py-24">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-300/30 bg-cyan-400/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-cyan-200">
            <Compass className="h-3.5 w-3.5" /> Miraveil Worlds
          </div>
          <h1 className="mt-4 max-w-3xl text-4xl font-extrabold leading-[1.02] tracking-tight text-white sm:text-6xl">
            Step inside the night city. Or the lantern lane.
          </h1>
          <div className="mt-2 text-sm font-semibold uppercase tracking-[0.4em] text-cyan-300/90">ネオン・ダウンタウン ／ 桜地区</div>
          <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-zinc-300">
            Miraveil Worlds is a collection of interactive 3D anime districts. <b className="text-white">Neon Downtown</b> and <b className="text-white">Sakura District</b> are
            playable now: a full third-person avatar, twelve interactive spots, hidden shards and petals, mini-games, daily missions, photo mode, saved progress and a real leaderboard.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="/worlds/neon-downtown"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 via-sky-400 to-cyan-300 px-6 py-3.5 text-sm font-extrabold text-[#060614] shadow-[0_16px_50px_-12px_rgba(56,189,248,0.65)] transition hover:brightness-110"
            >
              <Play className="h-4 w-4" /> Enter Neon Downtown
            </Link>
            <Link
              href="/worlds/sakura-district"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-pink-400 via-rose-400 to-amber-300 px-6 py-3.5 text-sm font-extrabold text-[#200812] shadow-[0_16px_50px_-12px_rgba(251,113,133,0.6)] transition hover:brightness-110"
            >
              <Play className="h-4 w-4" /> Enter Sakura District
            </Link>
            <a
              href="#districts"
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-5 py-3.5 text-sm font-bold text-white/90 transition hover:border-cyan-300/50 hover:bg-cyan-400/10"
            >
              See all districts <ArrowRight className="h-4 w-4" />
            </a>
          </div>
          <div className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">
            <span className="inline-flex items-center gap-2"><Moon className="h-3.5 w-3.5 text-cyan-300" /> Real-time Three.js</span>
            <span className="inline-flex items-center gap-2"><Check className="h-3.5 w-3.5 text-emerald-300" /> 2 playable districts</span>
            <span className="inline-flex items-center gap-2"><Check className="h-3.5 w-3.5 text-emerald-300" /> 5 CC0 VRM avatars</span>
            <span className="inline-flex items-center gap-2"><Check className="h-3.5 w-3.5 text-emerald-300" /> Works on phone + desktop</span>
          </div>
        </div>
      </section>

      {/* districts */}
      <section id="districts" className="mx-auto max-w-[1560px] pt-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-cyan-300">Districts</div>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Choose a world</h2>
          </div>
          <p className="max-w-xl text-xs leading-relaxed text-zinc-500">
            Built in stages. District 01 (Neon Downtown) and District 02 (Sakura District) are finished, playable slices. District 03 is shown as concept art only and is marked so you always know what is real.
          </p>
        </div>

        <div className="mt-6 grid gap-5 lg:grid-cols-3">
          {districts.map((d) => (
            <article
              key={d.slug}
              className={`group relative overflow-hidden rounded-3xl border bg-[#0a0916] ${d.playable ? "border-cyan-300/30 shadow-[0_30px_90px_-40px_rgba(56,189,248,0.5)] lg:col-span-1" : "border-white/[0.07]"}`}
            >
              <div className="relative aspect-[16/10] overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={d.art}
                  alt={d.playable ? `In-game capture of ${d.name}` : `${d.name} concept art`}
                  className={`h-full w-full object-cover transition duration-700 ${d.playable ? "group-hover:scale-[1.04]" : "opacity-80"}`}
                />
                <div className="absolute inset-0 bg-[linear-gradient(0deg,#0a0916_4%,transparent_58%)]" />
                <span
                  className={`absolute left-4 top-4 rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] ${
                    d.playable ? "bg-cyan-300 text-[#04121a]" : "border border-white/20 bg-black/55 text-zinc-300"
                  }`}
                >
                  {d.tag}
                </span>
              </div>
              <div className="relative -mt-8 px-5 pb-6">
                <div className="text-[11px] font-semibold uppercase tracking-[0.3em] text-cyan-300/80">{d.jp}</div>
                <h3 className="mt-1 text-2xl font-extrabold tracking-tight text-white">{d.name}</h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">{d.text}</p>
                <div className="mt-4 flex items-center justify-between gap-3">
                  <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-500">{d.mood}</span>
                  {d.playable ? (
                    <Link
                      href={`/worlds/${d.slug}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-extrabold text-[#07060f] transition hover:bg-cyan-200"
                    >
                      <Play className="h-3.5 w-3.5" /> Enter district
                    </Link>
                  ) : (
                    <span className="rounded-lg border border-white/12 px-3 py-2 text-[11px] font-bold text-zinc-400" aria-disabled="true">
                      Not playable yet
                    </span>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* new in 2.3: games, missions, leaderboard */}
      <section className="mx-auto max-w-[1560px] pt-16">
        <div className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-pink-300">Games, missions and leaderboard</div>
        <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">More to do in every district</h2>
        <div className="mt-6 grid gap-5 lg:grid-cols-3">
          {fresh.map((f) => (
            <div key={f.title} className="flex flex-col rounded-3xl border border-white/[0.08] bg-[linear-gradient(165deg,rgba(244,114,182,0.1),rgba(10,9,22,0.7)_45%,rgba(251,191,36,0.07))] p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-pink-200">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-extrabold text-white">{f.title}</h3>
              <p className="mt-2 flex-1 text-[13px] leading-relaxed text-zinc-400">{f.text}</p>
              <Link href={f.href} className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-cyan-300 transition hover:text-cyan-200">
                {f.cta} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* inside the districts */}
      <section className="mx-auto max-w-[1560px] pt-16">
        <div className="rounded-3xl border border-white/[0.07] bg-[linear-gradient(160deg,rgba(139,92,246,0.1),rgba(9,9,20,0.6)_38%,rgba(34,211,238,0.07))] p-6 sm:p-9">
          <div className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-cyan-300">Inside the districts</div>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">What you can do in Miraveil Worlds</h2>
          <div className="mt-7 grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
            {inside.map((f) => (
              <div key={f.title} className="flex gap-3.5">
                <div className="flex h-10 w-10 flex-none items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-cyan-300">
                  <f.icon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-white">{f.title}</h3>
                  <p className="mt-1 text-[13px] leading-relaxed text-zinc-400">{f.text}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-9 flex flex-wrap items-center gap-4">
            <Link
              href="/worlds/neon-downtown"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 via-sky-400 to-cyan-300 px-6 py-3.5 text-sm font-extrabold text-[#060614] transition hover:brightness-110"
            >
              <Play className="h-4 w-4" /> Play Neon Downtown
            </Link>
            <Link
              href="/worlds/sakura-district"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-pink-400 via-rose-400 to-amber-300 px-6 py-3.5 text-sm font-extrabold text-[#200812] transition hover:brightness-110"
            >
              <Play className="h-4 w-4" /> Play Sakura District
            </Link>
            <Link href="/worlds/leaderboard" className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-5 py-3.5 text-sm font-bold text-white/90 transition hover:border-cyan-300/50 hover:bg-cyan-400/10">
              <Award className="h-4 w-4" /> Worlds leaderboard
            </Link>
            <span className="text-xs text-zinc-500">Sign in to enter and sync your save. Sound starts after you press Enter.</span>
          </div>
        </div>
      </section>

      {/* honest roadmap */}
      <section className="mx-auto max-w-[1560px] pt-12">
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-6">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-pink-300" />
            <h2 className="text-sm font-extrabold uppercase tracking-[0.16em] text-white">What comes next for Worlds</h2>
          </div>
          <p className="mt-2 max-w-4xl text-[13px] leading-relaxed text-zinc-400">
            Neon Downtown and Sakura District are the first two playable districts, each with its own save, six spots, six collectibles, daily missions and mini-games. Next planned stages:
            Rooftop Loft as a playable private room with saved furniture, interiors inside the existing districts, friend visits, more arcade games and seasonal events. Those stages are not
            built yet and nothing on this page pretends they are. See the <Link href="/updates" className="text-cyan-300 underline-offset-2 hover:underline">Updates</Link> page for what shipped in each version.
          </p>
        </div>
      </section>
    </div>
  );
}
