import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Award, Gamepad2, Medal, Play, Sparkles, Trophy } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { getLeaderboard, isLeaderboardWorld, LEADERBOARD_LIMIT, type LeaderRow } from "@/lib/worlds-leaderboard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Worlds Leaderboard · Miraveil Worlds",
  description: "Real Miraveil Worlds leaderboard: shards recovered, arcade streaks, aura badges and play time from stored district saves.",
  alternates: { canonical: "/worlds/leaderboard" },
};

const TABS = [
  { id: "neon-downtown", name: "Neon Downtown", jp: "ネオン・ダウンタウン" },
  { id: "sakura-district", name: "Sakura District", jp: "桜地区" },
  { id: "rooftop-loft", name: "Rooftop Loft", jp: "屋上ロフト" },
  { id: "aetherveil", name: "Aetherveil", jp: "アエターヴェイル" },
] as const;

function clock(sec: number): string {
  const m = Math.floor(sec / 60);
  const h = Math.floor(m / 60);
  return h > 0 ? `${h}h ${String(m % 60).padStart(2, "0")}m` : `${m}m`;
}

function Row({ row }: { row: LeaderRow }) {
  const medal = row.rank === 1 ? "text-amber-300" : row.rank === 2 ? "text-zinc-200" : row.rank === 3 ? "text-orange-300" : "text-zinc-500";
  return (
    <tr className={row.isMe ? "bg-cyan-400/[0.08]" : undefined} data-leader-row={row.handle}>
      <td className={`px-3 py-3 font-mono text-sm font-bold ${medal}`}>#{row.rank}</td>
      <td className="px-3 py-3">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 flex-none place-items-center rounded-xl border border-white/10 bg-white/[0.05] text-xs font-extrabold text-cyan-200">
            {row.name.slice(0, 2).toUpperCase()}
          </span>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold text-white">
              {row.name}
              {row.isMe && <span className="ml-2 rounded-full bg-cyan-300 px-2 py-0.5 text-[10px] font-extrabold text-[#04121a]">YOU</span>}
            </div>
            <div className="truncate text-[11px] text-zinc-500">@{row.handle}</div>
          </div>
        </div>
      </td>
      <td className="px-3 py-3 text-sm font-bold text-pink-200">
        {row.shards}<span className="text-zinc-500">/6</span>
      </td>
      <td className="px-3 py-3 text-sm font-bold text-violet-200">{row.arcadeBest}</td>
      <td className="px-3 py-3 text-sm font-bold text-emerald-200">{row.reflexBest > 0 ? `${row.reflexBest} ms` : "—"}</td>
      <td className="px-3 py-3 text-sm font-bold text-amber-200">{row.badges}</td>
      <td className="px-3 py-3 text-sm text-zinc-400">{clock(row.playtimeSec)}</td>
      <td className="px-3 py-3 text-right font-mono text-sm font-extrabold text-white">{row.score}</td>
    </tr>
  );
}

export default async function WorldsLeaderboardPage({ searchParams }: { searchParams: Promise<{ world?: string }> }) {
  const [user, sp] = await Promise.all([getSessionUser(), searchParams]);
  const world = isLeaderboardWorld(sp.world) ? sp.world : "neon-downtown";
  const data = user ? await getLeaderboard(world, user.id) : { players: [], me: null, total: 0 };
  const tab = TABS.find((t) => t.id === world) ?? TABS[0];

  return (
    <div className="mx-auto max-w-[1200px] pb-16">
      <Link href="/worlds" className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-cyan-300 transition hover:text-cyan-200">
        <ArrowLeft className="h-3.5 w-3.5" /> Miraveil Worlds
      </Link>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-amber-400/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-amber-200">
            <Trophy className="h-3.5 w-3.5" /> Worlds Leaderboard
          </div>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-white sm:text-5xl">Top runners of {tab.name}</h1>
          <div className="mt-1 text-xs font-semibold uppercase tracking-[0.34em] text-cyan-300/80">{tab.jp}</div>
        </div>
        <Link
          href={`/worlds/${world}`}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 via-sky-400 to-cyan-300 px-5 py-3 text-sm font-extrabold text-[#060614] transition hover:brightness-110"
        >
          <Play className="h-4 w-4" /> Play {tab.name}
        </Link>
      </div>

      {/* district tabs */}
      <div className="mt-6 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/worlds/leaderboard?world=${t.id}`}
            className={`rounded-xl border px-4 py-2.5 text-sm font-bold transition ${
              t.id === world
                ? "border-cyan-300/50 bg-cyan-400/15 text-cyan-100"
                : "border-white/10 bg-white/[0.03] text-zinc-400 hover:border-white/25 hover:text-white"
            }`}
          >
            {t.name}
          </Link>
        ))}
        <span className="ml-auto self-center text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
          {data.total} {data.total === 1 ? "runner" : "runners"} saved in this district
        </span>
      </div>

      {/* me */}
      {data.me && (
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl border border-cyan-300/25 bg-cyan-400/[0.06] px-5 py-4">
          <div className="flex items-center gap-2 text-sm font-extrabold text-white">
            <Award className="h-4 w-4 text-cyan-300" /> Your best in {tab.name}
          </div>
          <span className="text-sm text-zinc-300">Rank <b className="text-white">#{data.me.rank}</b> of {data.total}</span>
          <span className="text-sm text-zinc-300">Score <b className="text-white">{data.me.score}</b></span>
          <span className="text-sm text-zinc-300">Shards <b className="text-pink-200">{data.me.shards}/6</b></span>
          <span className="text-sm text-zinc-300">Aura badges <b className="text-amber-200">{data.me.badges}</b></span>
          {data.me.rank > LEADERBOARD_LIMIT && <span className="text-xs text-zinc-500">Outside the top {LEADERBOARD_LIMIT} shown below.</span>}
        </div>
      )}

      {/* table */}
      <div className="mt-5 overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0a0916]">
        {data.players.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
            <Sparkles className="h-8 w-8 text-cyan-300" />
            <h2 className="text-xl font-extrabold text-white">No runs saved yet</h2>
            <p className="max-w-md text-sm text-zinc-400">
              The board shows real saves only, so it starts empty. Enter {tab.name}, recover a shard or finish a daily mission, and your run appears here on the next save.
            </p>
            <Link href={`/worlds/${world}`} className="mt-2 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-extrabold text-[#07060f] transition hover:bg-cyan-200">
              <Gamepad2 className="h-4 w-4" /> Enter {tab.name}
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="border-b border-white/[0.07] text-[10px] font-extrabold uppercase tracking-[0.16em] text-zinc-500">
                  <th className="px-3 py-3">Rank</th>
                  <th className="px-3 py-3">Runner</th>
                  <th className="px-3 py-3">Shards</th>
                  <th className="px-3 py-3">Arcade best</th>
                  <th className="px-3 py-3">Reflex best</th>
                  <th className="px-3 py-3">Badges</th>
                  <th className="px-3 py-3">Play time</th>
                  <th className="px-3 py-3 text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {data.players.map((row) => (
                  <Row key={`${row.rank}-${row.handle}`} row={row} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-start gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5 text-[13px] leading-relaxed text-zinc-400">
        <Medal className="mt-0.5 h-4 w-4 flex-none text-amber-300" />
        <p className="max-w-4xl">
          <b className="text-white">How the score works:</b> each shard or petal is worth 100 points, each aura badge 30, each best arcade streak step 15, and every minute of play time adds 1 point (capped at 120 minutes). Daily missions reset at local midnight and give one aura badge when all three are done. The board is built only from saves stored in Miraveil accounts.
        </p>
      </div>
    </div>
  );
}
