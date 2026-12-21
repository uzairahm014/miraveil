import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BookOpen, Calendar, ExternalLink, Library, Star, Upload } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { get } from "@/lib/db";
import { formatCount, mangaTitle, statusLabel } from "@/lib/manga";
import { getManga, listManga } from "../queries";
import { mangaChapters } from "@/lib/series-content";
import MangaFollowButton from "@/components/manga/MangaFollowButton";
import TitleComments from "@/components/TitleComments";

export const dynamic = "force-dynamic";

type Params = { id: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { id } = await params;
  const manga = await getManga(Number(id));
  if (!manga) return { title: "Manga not found" };
  if (manga.origin !== "anilist" && !manga.published) {
    const user = await getSessionUser();
    const owner = user
      ? await get<{ owner_id: string | null }>("SELECT owner_id FROM manga WHERE id = ?", manga.id)
      : undefined;
    if (!owner || owner.owner_id !== user?.id) notFound();
  }
  const title = mangaTitle(manga);
  const description = (manga.description ?? "").slice(0, 155);
  return {
    title,
    description,
    alternates: { canonical: `/manga/${manga.id}` },
    openGraph: {
      title: `${title} · Miraveil`,
      description,
      type: "website",
      siteName: "Miraveil",
      url: `/manga/${manga.id}`,
      images: [{ url: `/manga/${manga.id}/opengraph-image`, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} · Miraveil`,
      description,
      images: [`/manga/${manga.id}/opengraph-image`],
    },
  };
}

export default async function MangaDetailPage({ params }: { params: Promise<Params> }) {
  const { id } = await params;
  const mangaId = Number.parseInt(id, 10);
  if (!Number.isFinite(mangaId)) notFound();
  const manga = await getManga(mangaId);
  if (!manga) notFound();

  const user = await getSessionUser();
  const access = await get<{ origin: string; published: number; owner_id: string | null }>(
    "SELECT origin, published, owner_id FROM manga WHERE id = ?",
    manga.id,
  );
  const isHosted = access?.origin === "admin" || access?.origin === "community";
  const isCommunity = access?.origin === "community";
  const isOwner = Boolean(user && access?.owner_id === user.id);
  if (isHosted && Number(access?.published ?? 1) !== 1 && !isOwner) notFound();
  const chapters = isHosted ? await mangaChapters(manga.id, isOwner) : [];
  const firstChapter = chapters.find((chapter) => chapter.published) ?? chapters[0] ?? null;
  const author = isCommunity && access?.owner_id
    ? await get<{ handle: string; display_name: string }>("SELECT handle, display_name FROM users WHERE id = ?", access.owner_id)
    : null;
  const chapterHref = (chapter: { id: string }) =>
    isCommunity
      ? `/manga/${manga.id}/chapter/${chapter.id}`
      : `/manga/read?mangaId=${manga.id}&chapterId=${chapter.id}&title=${encodeURIComponent(mangaTitle(manga))}`;

  const followingChapters = user
    ? Boolean(
        await get(
          "SELECT 1 AS x FROM favourites WHERE user_id = ? AND kind = 'manga' AND ref = ?",
          user.id,
          String(manga.id),
        ),
      )
    : false;
  const progress = user
    ? await get<{ chapter: string | null; page: number; updated_at: string }>(
        "SELECT chapter, page, updated_at FROM manga_progress WHERE user_id = ? AND manga_id = ?",
        user.id,
        manga.id,
      )
    : undefined;

  const similar = (
    await listManga({ q: "", genre: manga.genres[0] ?? "", status: "", sort: "popular", page: 1, publicOnly: !user })
  ).items
    .filter((item) => item.id !== manga.id)
    .slice(0, 6);

  const readerHref = firstChapter
    ? chapterHref(firstChapter)
    : `/manga/read?mangaId=${manga.id}&title=${encodeURIComponent(mangaTitle(manga))}`;

  return (
    <div className="pt-2">
      <Link href="/manga" className="btn btn-ghost btn-sm -ml-3 mb-2 text-[#8b8b9e]">
        <ArrowLeft size={14} /> Manga library
      </Link>

      <section className="relative overflow-hidden rounded-[26px] border border-white/10">
        <div className="absolute inset-0">
          {manga.banner ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={manga.banner} alt="" className="h-full w-full object-cover opacity-40" />
          ) : manga.cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={manga.cover} alt="" className="h-full w-full object-cover opacity-25 blur-2xl" />
          ) : null}
          <div className="absolute inset-0" style={{ background: "linear-gradient(to top, #08090f 4%, rgba(8,9,15,.62) 55%, rgba(8,9,15,.3))" }} />
        </div>

        <div className="relative flex flex-col gap-6 px-5 pb-8 pt-10 sm:px-9 md:flex-row md:items-end">
          <div className="w-[150px] shrink-0 overflow-hidden rounded-xl border border-white/15 shadow-2xl sm:w-[190px]">
            {manga.cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={manga.cover} alt={`Cover of ${mangaTitle(manga)}`} className="h-full w-full object-cover" />
            ) : (
              <div className="grid aspect-[2/3] place-items-center bg-[#12131b] text-xs text-[#61627a]">No cover</div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <p className="eyebrow">
              {isCommunity ? "Community manga" : isHosted ? "Miraveil original" : "Manga"} · {manga.format ?? "Series"}
              {author ? ` · by @${author.handle}` : ""}
            </p>
            <h1 className="display mt-2 max-w-3xl text-[clamp(1.9rem,4.6vw,3.6rem)]">{mangaTitle(manga)}</h1>
            {manga.title_english && manga.title !== manga.title_english && (
              <p className="mt-1 text-sm text-[#8b8b9e]">{manga.title}</p>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="chip">
                <Star size={11} className="text-[#fbbf24]" fill="currentColor" />
                {manga.score ? `${(manga.score / 10).toFixed(1)} / 10` : "No score"}
              </span>
              <span className="chip">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: manga.status === "RELEASING" ? "#34d399" : "#8b8b9e" }} />
                {statusLabel(manga.status)}
              </span>
              {manga.year && (
                <span className="chip">
                  <Calendar size={11} /> {manga.year}
                </span>
              )}
              <span className="chip">
                <BookOpen size={11} /> {manga.chapters ? `${manga.chapters} chapters` : "Chapters ongoing"}
              </span>
              {manga.volumes ? <span className="chip">{manga.volumes} volumes</span> : null}
              <span className="chip">{formatCount(manga.popularity)} readers</span>
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              {isHosted ? (
                firstChapter ? (
                  <Link href={readerHref} className="btn btn-primary"><BookOpen size={14} /> Read chapter 1</Link>
                ) : (
                  <span className="btn btn-primary opacity-50"><BookOpen size={14} /> No chapters yet</span>
                )
              ) : (
                <Link href={readerHref} className="btn btn-primary">
                  <Upload size={14} /> Read my file
                </Link>
              )}
              <MangaFollowButton mangaId={manga.id} signedIn={Boolean(user)} initialFollowing={followingChapters} />
              {manga.site_url && (
                <a href={manga.site_url} target="_blank" rel="noreferrer noopener" className="btn">
                  <ExternalLink size={14} /> AniList page
                </a>
              )}
              <Link href="/library" className="btn btn-ghost">
                <Library size={14} /> My library
              </Link>
            </div>

            {progress && (
              <p className="mt-3 text-[0.76rem] text-[#b9b9c9]">
                Continue: page {progress.page + 1}
                {progress.chapter ? ` · ${progress.chapter}` : ""}
                <span className="text-[#61627a]"> · saved {new Date(progress.updated_at).toLocaleDateString()}</span>
              </p>
            )}
          </div>
        </div>
      </section>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          <section className="panel p-5 sm:p-6">
            <h2 className="display text-lg">Synopsis</h2>
            <p className="mt-3 whitespace-pre-line text-[0.86rem] leading-[1.75] text-[#b9b9c9]">
              {manga.description || "No synopsis is available for this title yet."}
            </p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {manga.genres.map((genre) => (
                <Link key={genre} href={`/manga?genre=${encodeURIComponent(genre)}`} className="chip hover:border-white/25">
                  {genre}
                </Link>
              ))}
            </div>
          </section>

          {isHosted ? (
            <section className="panel mt-4 p-5 sm:p-6" data-testid="manga-chapters">
              <h2 className="display text-lg">Chapters</h2>
              <p className="mt-2 text-[0.83rem] leading-relaxed text-[#8b8b9e]">
                {isCommunity
                  ? "This series is made and owned by a Miraveil member. The creator controls the pages and can edit or remove them."
                  : "Published chapters open in the Miraveil reader. The owner uploaded each CBZ or ZIP archive and holds the rights to it."}
              </p>
              {chapters.length > 0 ? (
                <div className="mt-4 grid gap-2">
                  {chapters.map((chapter) => (
                    <Link
                      key={chapter.id}
                      href={chapterHref(chapter)}
                      className="flex items-center gap-3 rounded-lg border border-white/[0.07] px-3 py-2.5 text-[0.8rem] hover:border-white/25"
                    >
                      <BookOpen size={14} className="text-[#8b8b9e]" />
                      <span>Ch. {chapter.number} · {chapter.title}</span>
                      {!chapter.published && <span className="chip !px-2 !py-0.5 text-[0.58rem] text-[#fbbf24]">draft</span>}
                      <span className="ml-auto text-[0.66rem] text-[#61627a]">{chapter.pageCount} pages</span>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-[0.76rem] text-[#8b8b9e]">The owner has not added a chapter yet.</p>
              )}
            </section>
          ) : (
            <section className="panel mt-4 p-5 sm:p-6">
              <h2 className="display text-lg">Read your own copy</h2>
              <p className="mt-2 text-[0.83rem] leading-relaxed text-[#8b8b9e]">
                Miraveil does not host manga. Import a CBZ or ZIP file you own and the reader keeps it in this browser.
                Pages stay on your device unless you save progress, which stores only the page number.
              </p>
              <ul className="mt-4 grid gap-2 text-[0.8rem] text-[#b9b9c9] sm:grid-cols-2">
                <li className="rounded-lg border border-white/[0.07] px-3 py-2">CBZ and ZIP: supported</li>
                <li className="rounded-lg border border-white/[0.07] px-3 py-2">Image folders: supported</li>
                <li className="rounded-lg border border-white/[0.07] px-3 py-2 text-[#8b8b9e]">CBR (RAR): not supported yet</li>
                <li className="rounded-lg border border-white/[0.07] px-3 py-2 text-[#8b8b9e]">PDF: not supported yet</li>
              </ul>
              <Link href={readerHref} className="btn btn-primary btn-sm mt-4">
                <Upload size={13} /> Open reader
              </Link>
            </section>
          )}

          <section className="panel mt-4 p-5 sm:p-6">
            <h2 className="display text-lg">{isCommunity ? "About this creator" : "Where to read officially"}</h2>
            <p className="mt-2 text-[0.82rem] text-[#8b8b9e]">
              {isCommunity
                ? `This series belongs to @${author?.handle ?? "a Miraveil member"}. The pages are published by the creator, not by Miraveil.`
                : "Availability depends on your region and the publisher. These are official places to look, not direct reading links from Miraveil."}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {isCommunity && (
                <Link href={`/u/${author?.handle ?? ""}`} className="btn btn-sm">
                  Creator profile
                </Link>
              )}
              {manga.site_url && (
                <a href={manga.site_url} target="_blank" rel="noreferrer noopener" className="btn btn-sm">
                  AniList <ExternalLink size={12} />
                </a>
              )}
              {!isCommunity && manga.official_links?.map((provider) => (
                <a
                  key={`${provider.site}:${provider.url}`}
                  href={provider.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="btn btn-sm"
                >
                  {provider.site} <ExternalLink size={12} />
                </a>
              ))}
              {!isCommunity && (
                <>
                  <a href="https://mangaplus.shueisha.co.jp/" target="_blank" rel="noreferrer noopener" className="btn btn-sm">
                    Manga Plus <ExternalLink size={12} />
                  </a>
                  <a href="https://www.viz.com/" target="_blank" rel="noreferrer noopener" className="btn btn-sm">
                    Viz Media <ExternalLink size={12} />
                  </a>
                </>
              )}
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="panel p-5">
            <h2 className="eyebrow">Details</h2>
            <dl className="mt-3 space-y-2 text-[0.78rem]">
              {[
                ["Format", manga.format ?? "Unknown"],
                ["Status", statusLabel(manga.status)],
                ["Started", manga.year ? String(manga.year) : "Unknown"],
                ["Chapters", manga.chapters ? String(manga.chapters) : "Ongoing"],
                ["Volumes", manga.volumes ? String(manga.volumes) : "Unknown"],
                ["Popularity", formatCount(manga.popularity)],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-3 border-b border-white/[0.05] pb-2 last:border-0 last:pb-0">
                  <dt className="text-[#61627a]">{label}</dt>
                  <dd className="text-right text-[#c9c9d8]">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="panel p-5">
            <h2 className="eyebrow">{isCommunity ? "Creator" : "Metadata"}</h2>
            <p className="mt-2 text-[0.75rem] leading-relaxed text-[#8b8b9e">
              {isCommunity
                ? `${author?.display_name ?? "A Miraveil member"} writes and owns this series. Only the creator can edit it.`
                : "Title, synopsis, score and art come from AniList. All rights stay with the creators and publishers."}
            </p>
            {isCommunity ? (
              <Link href={`/u/${author?.handle ?? ""}`} className="mt-3 inline-flex items-center gap-1 text-[0.73rem] text-[#22d3ee] hover:underline">
                View @{author?.handle ?? "creator"}
              </Link>
            ) : (
              <a
                href={`https://anilist.co/manga/${manga.id}`}
                target="_blank"
                rel="noreferrer noopener"
                className="mt-3 inline-flex items-center gap-1 text-[0.73rem] text-[#22d3ee] hover:underline"
              >
                Source on AniList <ExternalLink size={11} />
              </a>
            )}
          </section>
        </aside>
      </div>

      {similar.length > 0 && (
        <section className="mt-10">
          <div className="section-head">
            <h2>More {manga.genres[0] ?? "manga"}</h2>
            <Link href={`/manga?genre=${encodeURIComponent(manga.genres[0] ?? "")}`} className="text-[0.72rem] text-[#8b8b9e] hover:text-white">
              See all
            </Link>
          </div>
          <div className="scroll-row">
            {similar.map((item) => (
              <Link key={item.id} href={`/manga/${item.id}`} className="media-card">
                <div className="poster">
                  {item.cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.cover} alt={`Cover of ${mangaTitle(item)}`} loading="lazy" />
                  ) : null}
                  <div className="poster-meta">
                    <p className="line-clamp-2 text-[0.8rem] font-medium">{mangaTitle(item)}</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <TitleComments kind="manga" titleId={mangaId} signedIn={!!user} />
    </div>
  );
}
