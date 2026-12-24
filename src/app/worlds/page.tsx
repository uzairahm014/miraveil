import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Award, Camera, Check, Compass, Gamepad2, Home, ListChecks, MapPin, Moon, Play, Settings, Sparkles, Trophy, Users } from "lucide-react";
import WorldResources from "./WorldResources";
import { FURNITURE_CATALOG, FURNITURE_SLOTS } from "./lib/furniture";

export const metadata: Metadata = {
  title: "Miraveil Worlds",
  description:
    "Miraveil Worlds: step into interactive 3D anime places. Neon Downtown, Sakura District and Rooftop Loft are playable districts, and Kisetsu Ward is an open-world district. Avatars, furniture, daily missions, mini-games, photo mode and a real leaderboard.",
  alternates: { canonical: "/worlds" },
};

const districts = [
  {
    slug: "neon-downtown",
    name: "Neon Downtown",
    jp: "ネオン・ダウンタウン",
    tag: "District 01 · Playable now",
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
    tag: "District 03 · Playable now",
    art: "/worlds/rooftop-loft-ingame.jpg",
    text: "Your own sky-high apartment and terrace. Hang out in the loft lounge, place and rotate furniture from the Decor Studio, cook at the Loft Kitchen, swim past the poolside bar and photograph the skyline. Six rooftop stars are hidden around the deck.",
    playable: true,
    mood: "Private room · Furniture · Skyline",
  },
];

const inside = [
  { icon: Gamepad2, title: "Walk as your avatar", text: "Five CC0 VRM characters with their original outfits and real bones: walking, sprinting, jumping, blinking and idle breathing. Switch at the Holo Gallery, Yukata Gallery or the loft's Wardrobe Corner." },
  { icon: MapPin, title: "3 districts and 1 open ward", text: "Neon Downtown, Sakura District and Rooftop Loft each have six places and six collectibles. Kisetsu Ward is an open-world district with residents, a main quest, a shop and a cat." },
  { icon: Home, title: "An apartment you can change", text: `The Rooftop Loft has ${FURNITURE_SLOTS.length} floor spots and ${FURNITURE_CATALOG.length} furniture pieces — sofa, kotatsu, bookshelf, arcade cab, day bed, plants, lamps and more. Place, rotate and remove them; the layout is saved to your account and rebuilt in 3D when you return.` },
  { icon: Sparkles, title: "Hangouts and real games", text: "Hang out at the loft lounge (rest, lo-fi, cat nap, route planning), play High / Low cards and Neon Reflex in Neon Arcade, draw omikuji fortunes at the shrine, and chill at the poolside bar." },
  { icon: ListChecks, title: "Daily missions", text: "Three missions per district, the same for every player each day. Finish all three and claim one aura badge. Progress is saved and resets at local midnight." },
  { icon: Trophy, title: "A real leaderboard", text: "Every district has a leaderboard built only from stored player saves: shards, arcade streak, reflex best, aura badges, play time and score." },
  { icon: Camera, title: "Photo mode + cinematic camera", text: "Hide the HUD, ride a sweeping camera, then capture and download a clean JPEG of your shot." },
  { icon: Settings, title: "Runs on your device", text: "Low, Medium, High and Ultra profiles change resolution, bloom, weather and shadows live. Touch stick and buttons on phones." },
  { icon: Users, title: "Progress that stays", text: "Auto-save to your Miraveil account when signed in, with a browser save as backup. Each place keeps its own progress." },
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
          <h1 className="mt-4 max-w-4xl text-4xl font-extrabold leading-[1.02] tracking-tight text-white sm:text-6xl">
            The night city. The lantern lane. Your own loft. The open ward.
          </h1>
          <div className="mt-2 text-sm font-semibold uppercase tracking-[0.4em] text-cyan-300/90">ネオン・ダウンタウン ／ 桜地区 ／ 屋上ロフト ／ 季節ワード</div>
          <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-zinc-300">
            Miraveil Worlds is a growing collection of interactive 3D anime places. <b className="text-white">Neon Downtown</b>,{" "}
            <b className="text-white">Sakura District</b> and <b className="text-white">Rooftop Loft</b> are playable districts, and{" "}
            <b className="text-white">Kisetsu Ward</b> is an open-world district. Walk as your own anime avatar, hang out, place furniture,
            play mini-games, finish daily missions, take photos and climb the real leaderboard.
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
            <Link
              href="/worlds/rooftop-loft"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-300 via-orange-300 to-rose-300 px-6 py-3.5 text-sm font-extrabold text-[#1d0b06] shadow-[0_16px_50px_-12px_rgba(251,191,36,0.6)] transition hover:brightness-110"
            >
              <Home className="h-4 w-4" /> Enter Rooftop Loft
            </Link>
            <Link
              href="/worlds/kisetsu-ward"
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-5 py-3.5 text-sm font-bold text-white/90 transition hover:border-cyan-300/50 hover:bg-cyan-400/10"
            >
              <Gamepad2 className="h-4 w-4" /> Enter Kisetsu Ward
            </Link>
            <a
              href="#districts"
              className="inline-flex items-center gap-2 rounded-xl px-3 py-3.5 text-sm font-bold text-cyan-200 transition hover:text-white"
            >
              See all places <ArrowRight className="h-4 w-4" />
            </a>
          </div>
          <div className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">
            <span className="inline-flex items-center gap-2"><Moon className="h-3.5 w-3.5 text-cyan-300" /> Real-time Three.js</span>
            <span className="inline-flex items-center gap-2"><Check className="h-3.5 w-3.5 text-emerald-300" /> 3 playable districts + 1 open ward</span>
            <span className="inline-flex items-center gap-2"><Check className="h-3.5 w-3.5 text-emerald-300" /> Furniture + hangouts</span>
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
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Choose a district</h2>
          </div>
          <p className="max-w-xl text-xs leading-relaxed text-zinc-500">
            Every place below is playable now. Rooftop Loft left development and joins Neon Downtown and Sakura District with its own
            save, daily missions, collectibles and furniture system.
          </p>
        </div>

        <div className="mt-6 grid gap-5 lg:grid-cols-3">
          {districts.map((d) => (
            <article
              key={d.slug}
              className="group relative overflow-hidden rounded-3xl border border-cyan-300/25 bg-[#0a0916] shadow-[0_30px_90px_-40px_rgba(56,189,248,0.5)]"
              data-testid={`worlds-card-${d.slug}`}
            >
              <div className="relative aspect-[16/10] overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={d.art}
                  alt={`In-game capture of ${d.name}`}
                  className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.04]"
                />
                <div className="absolute inset-0 bg-[linear-gradient(0deg,#0a0916_4%,transparent_58%)]" />
                <span className="absolute left-4 top-4 rounded-full bg-cyan-300 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#04121a]">
                  {d.tag}
                </span>
              </div>
              <div className="relative -mt-8 px-5 pb-6">
                <div className="text-[11px] font-semibold uppercase tracking-[0.3em] text-cyan-300/80">{d.jp}</div>
                <h3 className="mt-1 text-2xl font-extrabold tracking-tight text-white">{d.name}</h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">{d.text}</p>
                <div className="mt-4 flex items-center justify-between gap-3">
                  <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-500">{d.mood}</span>
                  <Link
                    href={`/worlds/${d.slug}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-extrabold text-[#07060f] transition hover:bg-cyan-200"
                  >
                    <Play className="h-3.5 w-3.5" /> Enter district
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>

        {/* Kisetsu Ward: the open-world district */}
        <article
          id="kisetsu-ward"
          className="mt-6 grid overflow-hidden rounded-3xl border border-amber-300/25 bg-[#0d0a14] shadow-[0_30px_90px_-45px_rgba(251,191,36,0.45)] lg:grid-cols-[1.15fr_1fr]"
          data-testid="worlds-card-kisetsu-ward"
        >
          <div className="relative min-h-[240px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/worlds/kisetsu-ward-ingame.jpg" alt="In-game capture of Kisetsu Ward at night" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-[linear-gradient(0deg,rgba(13,10,20,0.75),transparent_55%)]" />
            <span className="absolute left-4 top-4 rounded-full bg-amber-300 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#1d1203]">
              Open-world district · Playable now
            </span>
          </div>
          <div className="p-6 sm:p-8">
            <div className="text-[11px] font-semibold uppercase tracking-[0.3em] text-amber-300/80">季節ワード · キセツ</div>
            <h3 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Kisetsu Ward</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              The former Nightfall game now lives inside Miraveil Worlds as its open-world district. Walk a rain-lit neon ward with seven
              residents who keep daily routines, take the main quest, find Sora&apos;s parcel, buy dinner, keep a cat and make the last
              train. Build your own runner or wear your Worlds anime avatar. It is a playable vertical slice, not a finished AAA game.
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-[11px] font-semibold text-amber-100">
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1">NPC routines</span>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1">Main quest</span>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1">Shop + pet cat</span>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1">Day / night + weather</span>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1">Account saves</span>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link
                href="/worlds/kisetsu-ward"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-300 via-orange-300 to-rose-300 px-5 py-3 text-sm font-extrabold text-[#1d0b06] transition hover:brightness-110"
              >
                <Play className="h-4 w-4" /> Enter Kisetsu Ward
              </Link>
              <span className="text-[11px] text-zinc-500">Old /games/nightfall links open this page now.</span>
            </div>
          </div>
        </article>
      </section>

      {/* inside the districts */}
      <section className="mx-auto max-w-[1560px] pt-16">
        <div className="rounded-3xl border border-white/[0.07] bg-[linear-gradient(160deg,rgba(139,92,246,0.1),rgba(9,9,20,0.6)_38%,rgba(34,211,238,0.07))] p-6 sm:p-9">
          <div className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-cyan-300">Inside the worlds</div>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">What you can do in Miraveil Worlds</h2>
          <div className="mt-7 grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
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
              href="/worlds/rooftop-loft"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-300 via-orange-300 to-rose-300 px-6 py-3.5 text-sm font-extrabold text-[#1d0b06] transition hover:brightness-110"
            >
              <Home className="h-4 w-4" /> Open Rooftop Loft
            </Link>
            <Link href="/worlds/leaderboard" className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-5 py-3.5 text-sm font-bold text-white/90 transition hover:border-cyan-300/50 hover:bg-cyan-400/10">
              <Award className="h-4 w-4" /> Worlds leaderboard
            </Link>
            <span className="text-xs text-zinc-500">Sign in to enter and sync your save. Sound starts after you press Enter.</span>
          </div>
        </div>
      </section>

      {/* resources, desktop app and large-download notice */}
      <WorldResources />

      {/* honest roadmap */}
      <section className="mx-auto max-w-[1560px] pt-12">
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-6">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-pink-300" />
            <h2 className="text-sm font-extrabold uppercase tracking-[0.16em] text-white">The world is getting bigger</h2>
          </div>
          <p className="mt-2 max-w-4xl text-[13px] leading-relaxed text-zinc-400">
            Playable today: three districts (Neon Downtown, Sakura District, Rooftop Loft) and the Kisetsu Ward open world, each with its own
            save, six district spots and six collectibles, daily missions, mini-games, the loft furniture system, photo mode and a real
            leaderboard. The world is still growing: it is not endless and the graphics are not AAA. More districts, a larger apartment
            system, live visits with friends, seasonal events and more arcade games come next and nothing on this page pretends they are
            built yet. See the <Link href="/updates" className="text-cyan-300 underline-offset-2 hover:underline">Updates</Link> page for
            what shipped in each version.
          </p>
        </div>
      </section>
    </div>
  );
}
