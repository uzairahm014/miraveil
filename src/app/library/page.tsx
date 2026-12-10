import type { Metadata } from "next";
import Link from "next/link";
import { Bookmark, BookOpen, Clock3, Heart, History, LibraryBig, LogIn, Star } from "lucide-react";
import { all } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { rowToAnime } from "@/lib/media";
import type { Anime } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Library", description: "Your anime list, watch history, reading progress and saved items." };

const TABS = [
  { key: "watching", label: "Watching", icon: Clock3 },
  { key: "plan", label: "Plan to watch", icon: Bookmark },
  { key: "completed", label: "Completed", icon: Star },
  { key: "favourites", label: "Favourites", icon: Heart },
  { key: "history", label: "History", icon: History },
  { key: "manga", label: "Manga", icon: BookOpen },
  { key: "saved", label: "Saved", icon: LibraryBig },
];

function AnimeRow({
  anime,
  meta,
  progress,
  href,
}: {
  anime: Anime;
  meta?: string;
  progress?: number;
  href?: string;
}) {
  return (
    <Link href={href ?? `/anime/${anime.id}`} className="flex items-center gap-3 rounded-xl border border-white/[0.06] p-2.5 transition-colors hover:border-white/20">
      {anime.cover && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={anime.cover} alt="" loading="lazy" className="h-16 w-11 shrink-0 rounded-lg object-cover" />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[0.84rem]">{anime.title_english || anime.title}</p>
        <p className="mt-0.5 text-[0.65rem] text-[#8b8b9e]">{meta ?? [anime.year, anime.format?.replaceAll("_", " ")].filter(Boolean).join(" · ")}</p>
        {progress !== undefined && progress > 0 && (
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full" style={{ width: `${Math.min(100, progress)}%`, background: "var(--t-accent-2)" }} />
          </div>
        )}
      </div>
    </Link>
  );
}

export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const tab = String(Array.isArray(sp.tab) ? sp.tab[0] : sp.tab ?? "watching");
  const user = await getSessionUser();

  if (!user) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <LibraryBig size={26} className="mx-auto text-[#6f7083]" />
        <h1 className="display mt-4 text-4xl">Your night, kept.</h1>
        <p className="mt-3 text-[0.85rem] leading-relaxed text-[#8b8b9e]">
          Sign in to keep your anime list, resume points, manga chapters, favourites and saved posts across every device.
          Guest progress stays in this browser.
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Link href="/login?next=/library" className="btn btn-primary"><LogIn size={14} /> Sign in</Link>
          <Link href="/signup" className="btn">Create an account</Link>
        </div>
        <p className="mt-4 text-[0.68rem] text-[#61627a]">Free while Miraveil grows to 800,000 members.</p>
      </div>
    );
  }

  const [watchRows, favourites, progressRows, mangaProgressRows, saved] = await Promise.all([
    all<{ anime_id: number; status: string; score: number | null; updated_at: string }>(
      "SELECT anime_id, status, score, updated_at FROM watchlist WHERE user_id = ? ORDER BY updated_at DESC",
      user.id,
    ),
    all<{ ref: string; created_at: string }>(
      "SELECT ref, created_at FROM favourites WHERE user_id = ? AND kind = 'anime' ORDER BY created_at DESC",
      user.id,
    ),
    all<{ ref: string; label: string | null; position: number; duration: number; updated_at: string }>(
      "SELECT ref, label, position, duration, updated_at FROM progress WHERE user_id = ? AND kind = 'episode' ORDER BY updated_at DESC LIMIT 40",
      user.id,
    ),
    all<{ manga_id: number; chapter: string | null; page: number; updated_at: string }>(
      "SELECT manga_id, chapter, page, updated_at FROM manga_progress WHERE user_id = ? ORDER BY updated_at DESC LIMIT 24",
      user.id,
    ),
    all<{ kind: string; ref: string; title: string | null; meta: string | null; created_at: string }>(
      "SELECT kind, ref, title, meta, created_at FROM library_items WHERE user_id = ? ORDER BY created_at DESC LIMIT 40",
      user.id,
    ),
  ]);

  const animeIds = [
    ...new Set([
      ...watchRows.map((row) => Number(row.anime_id)),
      ...favourites.map((fav) => Number(fav.ref)),
      ...progressRows.map((row) => Number(row.ref.split(":")[0])),
    ]),
  ].filter((id) => Number.isFinite(id) && id > 0);
  const animeRows = animeIds.length
    ? await all("SELECT * FROM anime WHERE published = 1 AND id IN (" + animeIds.map(() => "?").join(",") + ")", ...animeIds)
    : [];
  const animeById = new Map<number, Anime>(animeRows.map((row) => [Number(row.id), rowToAnime(row)]));

  const progress = progressRows
    .map((item) => ({ ...item, anime: animeById.get(Number(item.ref.split(":")[0])) ?? null }))
    .filter((item): item is typeof item & { anime: Anime } => Boolean(item.anime));

  const mangaIds = [...new Set(mangaProgressRows.map((item) => Number(item.manga_id)))].filter((id) =>
    Number.isFinite(id),
  );
  const mangaRows = mangaIds.length
    ? await all<{ id: number; title: string; title_english: string | null; cover: string | null }>(
        "SELECT id, title, title_english, cover FROM manga WHERE published = 1 AND id IN (" + mangaIds.map(() => "?").join(",") + ")",
        ...mangaIds,
      )
    : [];
  const mangaById = new Map(mangaRows.map((row) => [Number(row.id), row]));
  const mangaProgress = mangaProgressRows
    .map((item) => {
      const manga = mangaById.get(Number(item.manga_id));
      return manga ? { ...item, manga } : null;
    })
    .filter(
      (item): item is {
        manga_id: number;
        chapter: string | null;
        page: number;
        updated_at: string;
        manga: { id: number; title: string; title_english: string | null; cover: string | null };
      } => Boolean(item && item.manga),
    );

  const byStatus = (status: string) => watchRows.filter((row) => row.status === status);
  const counts: Record<string, number> = {
    watching: byStatus("watching").length,
    plan: byStatus("plan").length,
    completed: byStatus("completed").length,
    favourites: favourites.length,
    history: progress.length,
    manga: mangaProgress.length,
    saved: saved.length,
  };

  return (
    <div className="pb-10">
      <header className="pt-6 sm:pt-9">
        <p className="eyebrow flex items-center gap-2"><LibraryBig size={12} /> Your library</p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <h1 className="display text-[clamp(2.3rem,6vw,4.4rem)]">
            Kept for you,
            <span className="serif text-gradient"> after dark.</span>
          </h1>
          <div className="flex flex-wrap gap-2 text-[0.7rem] text-[#8b8b9e]">
            <span className="chip">{counts.watching} watching</span>
            <span className="chip">{counts.plan} planned</span>
            <span className="chip">{counts.completed} completed</span>
            <span className="chip">{user.points} points</span>
          </div>
        </div>
      </header>

      <nav className="mt-6 flex flex-wrap gap-1.5" aria-label="Library sections">
        {TABS.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.key}
              href={`/library?tab=${item.key}`}
              className={`chip ${tab === item.key ? "chip-accent" : ""}`}
            >
              <Icon size={11} /> {item.label} <span className="text-[0.6rem] opacity-70">{counts[item.key] ?? 0}</span>
            </Link>
          );
        })}
      </nav>

      {tab === "history" ? (
        <section className="mt-6">
          <div className="section-head"><h2>Watch history</h2><span className="text-[0.68rem] text-[#61627a]">{progress.length} saved positions</span></div>
          {progress.length === 0 ? (
            <p className="panel p-5 text-[0.8rem] text-[#8b8b9e]">Nothing watched yet. <Link href="/anime" className="text-white underline">Find something for tonight.</Link></p>
          ) : (
            <div className="grid gap-2 lg:grid-cols-2">
              {progress.map((item) => {
                const ep = item.ref.split(":")[1] ?? "1";
                return (
                  <AnimeRow
                    key={item.ref}
                    anime={item.anime}
                    meta={`Episode ${ep} · ${Math.floor(item.position / 60)} min in · ${new Date(item.updated_at).toLocaleDateString("en-GB")}`}
                    progress={item.duration ? (item.position / item.duration) * 100 : 0}
                    href={`/anime/${item.anime.id}/watch?ep=${ep}`}
                  />
                );
              })}
            </div>
          )}
        </section>
      ) : tab === "manga" ? (
        <section className="mt-6">
          <div className="section-head"><h2>Manga progress</h2><Link href="/manga" className="text-[0.72rem] text-[#8b8b9e] hover:text-white">Browse manga</Link></div>
          {mangaProgress.length === 0 ? (
            <p className="panel p-5 text-[0.8rem] text-[#8b8b9e]">No chapters opened yet.</p>
          ) : (
            <div className="grid gap-2 lg:grid-cols-2">
              {mangaProgress.map((item) => (
                <Link key={item.manga_id} href={`/manga/${item.manga_id}`} className="flex items-center gap-3 rounded-xl border border-white/[0.06] p-2.5 hover:border-white/20">
                  {item.manga.cover && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.manga.cover} alt="" className="h-16 w-11 rounded-lg object-cover" />
                  )}
                  <div>
                    <p className="text-[0.84rem]">{item.manga.title_english || item.manga.title}</p>
                    <p className="mt-0.5 text-[0.65rem] text-[#8b8b9e]">
                      {item.chapter ? `Chapter ${item.chapter}` : "Chapter"} · page {item.page + 1}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      ) : tab === "saved" ? (
        <section className="mt-6">
          <div className="section-head"><h2>Saved from Miraveil</h2><Link href="/clips" className="text-[0.72rem] text-[#8b8b9e] hover:text-white">Clip library</Link></div>
          {saved.length === 0 ? (
            <p className="panel p-5 text-[0.8rem] text-[#8b8b9e]">Save clips, posts and assets and they land here.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {saved.map((item) => (
                <div key={`${item.kind}-${item.ref}`} className="panel flex items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-[0.8rem]">{item.title || item.ref}</p>
                    <p className="text-[0.62rem] text-[#71728a]">{item.kind} · {new Date(item.created_at).toLocaleDateString("en-GB")}</p>
                  </div>
                  <Link href={item.kind === "clip" ? "/clips" : item.kind === "post" ? "/community" : "/library"} className="btn btn-sm shrink-0">Open</Link>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="mt-6">
          <div className="section-head">
            <h2>{tab === "favourites" ? "Favourite anime" : TABS.find((item) => item.key === tab)?.label ?? "Your list"}</h2>
            <Link href="/anime" className="text-[0.72rem] text-[#8b8b9e] hover:text-white">Add more</Link>
          </div>
          {tab === "favourites" ? (
            favourites.length === 0 ? (
              <p className="panel p-5 text-[0.8rem] text-[#8b8b9e]">No favourites yet. Open an anime and press Favourite.</p>
            ) : (
              <div className="grid gap-2 lg:grid-cols-2">
                {favourites.map((fav) => {
                  const anime = animeById.get(Number(fav.ref));
                  return anime ? <AnimeRow key={fav.ref} anime={anime} meta="Favourite" /> : null;
                })}
              </div>
            )
          ) : (
            (() => {
              const list = byStatus(tab);
              if (!list.length) {
                return <p className="panel p-5 text-[0.8rem] text-[#8b8b9e]">This list is empty. <Link href="/anime" className="text-white underline">Browse the catalogue.</Link></p>;
              }
              return (
                <div className="grid gap-2 lg:grid-cols-2">
                  {list.map((row) => {
                    const anime = animeById.get(row.anime_id);
                    if (!anime) return null;
                    const latest = progress.find((item) => Number(item.ref.split(":")[0]) === anime.id);
                    return (
                      <AnimeRow
                        key={row.anime_id}
                        anime={anime}
                        meta={[row.score ? `Your score ${row.score}%` : null, latest ? `Episode ${latest.ref.split(":")[1]}` : null]
                          .filter(Boolean)
                          .join(" · ")}
                        progress={latest && latest.duration ? (latest.position / latest.duration) * 100 : undefined}
                        href={latest ? `/anime/${anime.id}/watch?ep=${latest.ref.split(":")[1]}` : `/anime/${anime.id}`}
                      />
                    );
                  })}
                </div>
              );
            })()
          )}
        </section>
      )}
    </div>
  );
}
