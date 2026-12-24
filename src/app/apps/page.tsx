import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Boxes, Sparkles } from "lucide-react";
import { EXISTING_APPS, LAB_APPS, OTHER_TOOLS } from "@/lib/labs-catalog";

export const metadata: Metadata = {
  title: "Miraveil Apps",
  description:
    "Twenty Miraveil apps: Anime Intelligence, Anime Detective, Scene Explainer, Character Psychology Lab and sixteen new apps for exploring, creating, playing and learning.",
  alternates: { canonical: "/apps" },
};

export default function AppsHubPage() {
  return (
    <div className="mx-auto max-w-[1320px] pb-16 pt-4" data-testid="apps-hub">
      <header className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-[linear-gradient(150deg,rgba(139,92,246,0.16),rgba(9,9,20,0.75)_45%,rgba(34,211,238,0.1))] p-6 sm:p-9">
        <div className="inline-flex items-center gap-2 rounded-full border border-cyan-300/30 bg-cyan-400/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-cyan-200">
          <Boxes className="h-3.5 w-3.5" /> Miraveil Apps
        </div>
        <h1 className="display mt-4 max-w-3xl text-[clamp(2.2rem,5.5vw,3.8rem)] leading-[0.98]">
          Twenty apps that do real work.
        </h1>
        <p className="mt-4 max-w-2xl text-[0.9rem] leading-relaxed text-[#c2c2d4]">
          Four intelligence apps are joined by sixteen new lab apps for exploring anime, building stories and worlds,
          playing quiz rounds, running debates and learning. Everything saves to your Miraveil account.
        </p>
        <div className="mt-5 flex flex-wrap gap-2 text-[0.68rem] text-[#a6a6b8]">
          <span className="chip">4 earlier apps</span>
          <span className="chip chip-accent">16 new apps</span>
          <span className="chip">Account saves</span>
          <span className="chip">No demo rows or fake counters</span>
        </div>
      </header>

      <section className="mt-8" aria-labelledby="apps-new-title">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="eyebrow text-[color:var(--t-accent-2)]">New in this release · 16 apps</p>
            <h2 id="apps-new-title" className="display mt-1 text-2xl sm:text-3xl">The Labs</h2>
          </div>
          <p className="max-w-xl text-[0.72rem] leading-relaxed text-[#8b8b9e]">
            Each app below opens at its own page. Data-driven apps show their source; AI buttons only work when a model
            answers, and show the real error when none does.
          </p>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="apps-grid">
          {LAB_APPS.map((app) => (
            <Link
              key={app.slug}
              href={`/apps/${app.slug}`}
              data-testid={`app-link-${app.slug}`}
              className="panel panel-hover group flex flex-col p-4"
            >
              <div className="flex items-center justify-between">
                <span
                  className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 text-base"
                  style={{ color: app.accent, background: "rgba(255,255,255,0.04)" }}
                  aria-hidden="true"
                >
                  {app.glyph}
                </span>
                <span className="rounded-full border border-cyan-300/30 bg-cyan-400/10 px-2 py-0.5 text-[0.58rem] font-extrabold uppercase tracking-[0.12em] text-cyan-200">
                  New
                </span>
              </div>
              <h3 className="mt-3 text-[1rem] font-semibold leading-tight text-white">{app.name}</h3>
              <p className="mt-1.5 flex-1 text-[0.74rem] leading-relaxed text-[#9a9ab0]">{app.tagline}</p>
              <span className="mt-3 inline-flex items-center gap-1 text-[0.7rem] font-bold text-cyan-300 transition group-hover:text-cyan-200">
                Open app <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-10" aria-labelledby="apps-existing-title">
        <p className="eyebrow text-pink-300">Built earlier · 4 apps</p>
        <h2 id="apps-existing-title" className="display mt-1 text-2xl sm:text-3xl">The intelligence desk</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {EXISTING_APPS.map((app) => (
            <Link key={app.href} href={app.href} className="panel panel-hover flex flex-col p-4">
              <span className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-base text-pink-200" aria-hidden="true">
                {app.glyph}
              </span>
              <h3 className="mt-3 text-[1rem] font-semibold leading-tight text-white">{app.name}</h3>
              <p className="mt-1.5 flex-1 text-[0.74rem] leading-relaxed text-[#9a9ab0]">{app.tagline}</p>
              <span className="mt-3 inline-flex items-center gap-1 text-[0.7rem] font-bold text-cyan-300">
                Open app <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-10" aria-labelledby="apps-tools-title">
        <div className="rounded-3xl border border-white/[0.07] bg-white/[0.02] p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-cyan-300" />
            <h2 id="apps-tools-title" className="text-sm font-extrabold uppercase tracking-[0.16em] text-white">
              More built tools on Miraveil
            </h2>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {OTHER_TOOLS.map((tool) => (
              <Link key={tool.href} href={tool.href} className="rounded-xl border border-white/10 bg-white/[0.03] p-3 transition hover:border-cyan-300/40">
                <span className="block text-[0.8rem] font-semibold text-white">{tool.name}</span>
                <span className="mt-1 block text-[0.68rem] leading-relaxed text-[#8b8b9e]">{tool.note}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="mt-6 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5 text-[0.74rem] leading-relaxed text-[#9a9ab0]">
        <b className="text-white">What is real here:</b> anime titles, relations, quiz questions and industry numbers come
        from AniList. The Daily Briefing reads your own watchlist, progress, Worlds saves and notifications. Voice Experience
        uses your browser voices. Image Understanding reads pixels on your device only. AI buttons in Theory Lab, AI
        Creator Studio, Power System Lab and Debate Arena call the Miraveil free model or your connected model; the rest of
        the app works without AI. Miraveil is not affiliated with AniList.
      </section>
    </div>
  );
}
