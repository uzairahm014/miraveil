import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Camera, Check, Compass, Gamepad2, MapPin, Moon, Play, Settings, Sparkles, Users } from "lucide-react";

export const metadata: Metadata = {
  title: "Miraveil Worlds",
  description:
    "Miraveil Worlds: step into interactive 3D anime districts. Neon Downtown is playable now with a full third-person avatar, six spots, collectibles and photo mode.",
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
    tag: "District 02 · In development",
    art: "/worlds/sakura-district.jpg",
    text: "A quieter quarter of petals, lanterns and shrines. Concept art only — this district cannot be entered yet.",
    playable: false,
    mood: "Spring night · Petals · Lanterns",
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
  { icon: Gamepad2, title: "Walk as your avatar", text: "Five CC0 VRM characters with their original outfits and real bones: walking, sprinting, jumping, blinking and idle breathing. Switch at the Holo Gallery." },
  { icon: MapPin, title: "Six places to stop", text: "Midnight Ramen, Neon Arcade (High / Low card game), Loop Line Station fast travel, Skyline Viewpoint, Smart Vending and the Holo Gallery." },
  { icon: Sparkles, title: "Six neon shards", text: "Hidden along the street and near the far gates. Your shard count, position, outfits and best arcade streak are saved." },
  { icon: Camera, title: "Photo mode + cinematic camera", text: "Hide the HUD, ride a sweeping skyline camera, then capture and download a clean JPEG of your shot." },
  { icon: Settings, title: "Runs on your device", text: "Low, Medium, High and Ultra graphics profiles change resolution, bloom, rain and shadows live. Touch stick and buttons on phones." },
  { icon: Users, title: "Progress that stays", text: "Auto-save to your Miraveil account when signed in, with a browser save as backup. Pick up where you left off." },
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
            Step inside the night city.
          </h1>
          <div className="mt-2 text-sm font-semibold uppercase tracking-[0.4em] text-cyan-300/90">ネオン・ダウンタウン</div>
          <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-zinc-300">
            Miraveil Worlds is a collection of interactive 3D anime districts. The first district, <b className="text-white">Neon Downtown</b>, is playable
            now: a full third-person avatar, a rain-soaked neon street, six interactive spots, hidden shards, photo mode and saved progress.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="/worlds/neon-downtown"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 via-sky-400 to-cyan-300 px-6 py-3.5 text-sm font-extrabold text-[#060614] shadow-[0_16px_50px_-12px_rgba(56,189,248,0.65)] transition hover:brightness-110"
            >
              <Play className="h-4 w-4" /> Enter Neon Downtown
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
            Built in stages. District 01 is a finished, playable slice. Districts 02 and 03 are shown as concept art only and are marked so you always know what is real.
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
                  alt={d.playable ? "In-game capture of Neon Downtown: a runner on a rain-soaked neon street" : `${d.name} concept art`}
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
                      href="/worlds/neon-downtown"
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

      {/* inside Neon Downtown */}
      <section className="mx-auto max-w-[1560px] pt-16">
        <div className="rounded-3xl border border-white/[0.07] bg-[linear-gradient(160deg,rgba(139,92,246,0.1),rgba(9,9,20,0.6)_38%,rgba(34,211,238,0.07))] p-6 sm:p-9">
          <div className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-cyan-300">Inside District 01</div>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">What you can do in Neon Downtown</h2>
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
              href="/worlds/neon-downtown"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 via-sky-400 to-cyan-300 px-6 py-3.5 text-sm font-extrabold text-[#060614] transition hover:brightness-110"
            >
              <Play className="h-4 w-4" /> Play Neon Downtown
            </Link>
            <span className="text-xs text-zinc-500">Sign in to enter and sync your save. Sound starts after you press Enter.</span>
          </div>
        </div>
      </section>

      {/* honest roadmap */}
      <section className="mx-auto max-w-[1560px] pt-12">
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-6">
          <h2 className="text-sm font-extrabold uppercase tracking-[0.16em] text-white">What comes next for Worlds</h2>
          <p className="mt-2 max-w-4xl text-[13px] leading-relaxed text-zinc-400">
            Neon Downtown is district one. Next planned stages: more explorable areas inside it (café interior, station platform, arcade floor),
            then Sakura District, a customisable rooftop apartment with saved furniture, and friend visits. Those stages are not built yet and
            nothing on this page pretends they are. See the <Link href="/updates" className="text-cyan-300 underline-offset-2 hover:underline">Updates</Link> page
            for what shipped in each version.
          </p>
        </div>
      </section>
    </div>
  );
}
