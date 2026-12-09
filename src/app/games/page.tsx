import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Box, Cloud, Gamepad2, MapPin, Moon, Play, Save, Sparkles, Users } from "lucide-react";

export const metadata: Metadata = { title: "Games", description: "Nightfall, an original browser open-world vertical slice." };

export default function GamesPage() {
  return (
    <div className="pb-12">
      <section className="relative -mx-[clamp(1rem,3vw,2.5rem)] overflow-hidden border-b border-white/[0.06]">
        <div className="absolute inset-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/wallpapers/static/neon-street.jpg" alt="" className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,#05050a_2%,rgba(5,5,10,0.88)_42%,rgba(5,5,10,0.25)),linear-gradient(0deg,#05050a,transparent_60%)]" />
        </div>
        <div className="relative mx-auto max-w-[1560px] px-[clamp(1rem,3vw,2.5rem)] py-16 sm:py-24">
          <p className="eyebrow flex items-center gap-2"><Gamepad2 size={12} /> Miraveil Games</p>
          <h1 className="display mt-4 text-[clamp(3rem,9vw,7rem)] leading-[0.88]">
            Nightfall
            <span className="serif block text-[0.32em] text-[color:var(--t-accent-2)]">a city that keeps its own hours.</span>
          </h1>
          <p className="mt-5 max-w-xl text-[0.9rem] leading-relaxed text-[#b9b9c9]">
            An original third-person open-world vertical slice in a neon district. Explore, talk to residents with daily
            routines, take the main quest, buy dinner and keep a cat. Runs in the browser on WebGL.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/games/nightfall" className="btn btn-primary btn-lg"><Play size={16} /> Play now</Link>
            <a href="#about" className="btn btn-lg">What is in the slice <ArrowRight size={14} /></a>
          </div>
          <div className="mt-6 flex flex-wrap gap-2 text-[0.66rem] text-[#a6a6b8]">
            <span className="chip">Three.js</span>
            <span className="chip">Day / night</span>
            <span className="chip">NPC schedules</span>
            <span className="chip">Save / load</span>
            <span className="chip">Blender asset pipeline</span>
          </div>
        </div>
      </section>

      <section id="about" className="mt-10 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="panel p-5 sm:p-6">
          <p className="eyebrow">The vertical slice</p>
          <h2 className="display mt-2 text-3xl">Built to be played, not watched.</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {[
              { icon: MapPin, title: "A real district", body: "Wet streets, emissive windows, invented neon signs, a cafe, a lobby and a station." },
              { icon: Users, title: "Residents", body: "Six named NPCs with schedules, routes, dialogue and relationship values." },
              { icon: Moon, title: "Time and weather", body: "A moving clock changes light, rain and where everyone is." },
              { icon: Save, title: "Persistent saves", body: "Signed-in saves live in hosted Postgres. Guests save to this browser." },
              { icon: Sparkles, title: "Quests and money", body: "One main quest, side activities, a shop, inventory and a pet cat." },
              { icon: Box, title: "Original assets", body: "A Blender script builds original props and a character base. No copied game assets." },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="rounded-xl border border-white/[0.07] p-3">
                  <Icon size={15} className="text-[color:var(--t-accent-2)]" />
                  <p className="mt-2 text-[0.8rem] font-medium">{item.title}</p>
                  <p className="mt-1 text-[0.68rem] leading-relaxed text-[#8b8b9e]">{item.body}</p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          <div className="panel p-5">
            <p className="eyebrow flex items-center gap-2"><Cloud size={12} /> Platform integration</p>
            <ul className="mt-2 space-y-1.5 text-[0.75rem] text-[#a6a6b8]">
              <li>· Sign in from the same Miraveil account</li>
              <li>· Saves sync to your profile</li>
              <li>· Game progress appears in the platform API</li>
              <li>· Standalone play works without an account</li>
            </ul>
          </div>
          <div className="panel p-5">
            <p className="eyebrow">Status</p>
            <p className="mt-2 text-[0.78rem] leading-relaxed text-[#a6a6b8]">
              Vertical slice. It is not a finished AAA game and does not claim to be. The full city, vehicles, families,
              romance and a long campaign remain on the roadmap. Unreal and Blender pipelines are documented in the
              repository.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <span className="chip chip-accent">Playable</span>
              <span className="chip">Vertical slice</span>
              <span className="chip">Roadmap: full city</span>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-8 panel p-5 sm:p-6">
        <div className="section-head"><h2>Roadmap</h2><span className="text-[0.68rem] text-[#61627a]">Honest, in order</span></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { title: "Now", items: "District, NPCs, quest, saves, pet, shop, weather" },
            { title: "Next", items: "More interiors, vehicles, combat, relationships" },
            { title: "Then", items: "City streaming, LOD, procedural districts, events" },
            { title: "Later", items: "Unreal build, consoles, full story campaign" },
          ].map((stage, index) => (
            <div key={stage.title} className="rounded-xl border border-white/[0.07] p-3">
              <span className="text-[0.6rem] text-[#61627a]">0{index + 1}</span>
              <p className="mt-1 text-[0.82rem] font-medium">{stage.title}</p>
              <p className="mt-1 text-[0.68rem] leading-relaxed text-[#8b8b9e]">{stage.items}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
