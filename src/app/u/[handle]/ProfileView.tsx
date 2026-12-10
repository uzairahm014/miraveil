"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Award, Flag, Lock, MessageSquare, Pencil, ShieldBan, UserCheck, UserPlus, X } from "lucide-react";
import type { FeedPost, ProfileData } from "@/lib/community";
import type { PublicUser } from "@/lib/types";
import PostCard from "@/app/community/PostCard";
import { ACHIEVEMENTS, apiJson, Avatar, BodyText, formatDate, timeAgo } from "@/app/community/format";
import { uploadJson } from "@/lib/client-upload";

type AnimeHit = { id: number; title: string; cover: string | null; year: number | null };

export default function ProfileView({ data, viewer }: { data: ProfileData; viewer: PublicUser | null }) {
  const router = useRouter();
  const [posts, setPosts] = useState<FeedPost[]>(data.posts);
  const [editing, setEditing] = useState(false);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const user = data.user;

  useEffect(() => {
    setPosts(data.posts);
  }, [data.posts]);

  async function follow() {
    if (!viewer) {
      router.push("/login");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await apiJson("/api/community/follow", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ handle: user.handle }),
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the follow.");
    } finally {
      setBusy(false);
    }
  }

  async function block() {
    if (!viewer) return;
    setMenu(false);
    if (!window.confirm(`Block @${user.handle}? They cannot follow you or message you.`)) return;
    try {
      await apiJson("/api/community/block", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ handle: user.handle, blocked: !data.isBlocked }),
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the block.");
    }
  }

  async function report() {
    if (!viewer) return;
    setMenu(false);
    const reason = window.prompt(`Why are you reporting @${user.handle}?`, "Inappropriate content");
    if (reason === null) return;
    try {
      await apiJson("/api/community/report", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ handle: user.handle, reason }),
      });
      setNotice("Report sent to the Miraveil team.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the report.");
    }
  }

  return (
    <div className="pb-10">
      <div className="relative -mx-1 overflow-hidden rounded-2xl border border-white/[0.08]">
        <div
          className="h-36 sm:h-52"
          style={{
            background: user.bannerUrl
              ? `url(${user.bannerUrl}) center/cover`
              : "linear-gradient(120deg, color-mix(in srgb, var(--t-accent) 55%, #0a0a12), color-mix(in srgb, var(--t-accent-2) 35%, #0a0a12))",
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#07080e] via-transparent to-transparent" />
      </div>

      <div className="relative -mt-12 px-4 sm:-mt-14 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-end gap-4">
            <span className="rounded-full border-4 border-[#07080e] bg-[#07080e]">
              <Avatar src={user.avatarUrl} name={user.displayName} size={92} />
            </span>
            <div className="pb-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="display text-[clamp(1.5rem,3vw,2.1rem)]">{user.displayName}</h1>
                {user.handle === "miraveil" && <span className="chip chip-accent">Official</span>}
              </div>
              <p className="mt-0.5 text-[0.8rem] text-[#8b8b9e]">@{user.handle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pb-1">
            {data.isOwn ? (
              <button className="btn btn-sm" onClick={() => setEditing(true)}>
                <Pencil size={13} /> Edit profile
              </button>
            ) : (
              <>
                {viewer ? (
                  <button className={`btn btn-sm ${data.isFollowing ? "" : "btn-primary"}`} onClick={follow} disabled={busy}>
                    {data.isFollowing ? <UserCheck size={13} /> : <UserPlus size={13} />}
                    {data.isFollowing ? "Following" : "Follow"}
                  </button>
                ) : (
                  <Link href="/login" className="btn btn-primary btn-sm">
                    <UserPlus size={13} /> Follow
                  </Link>
                )}
                <Link href={`/messages?to=${user.handle}`} className="btn btn-sm" aria-disabled={!viewer}>
                  <MessageSquare size={13} /> Message
                </Link>
              </>
            )}
            {viewer && !data.isOwn && (
              <div className="relative">
                <button className="icon-btn h-8 w-8" onClick={() => setMenu((open) => !open)} aria-label="Profile menu">
                  <span className="text-lg leading-none">···</span>
                </button>
                {menu && (
                  <div className="absolute right-0 top-9 z-30 w-44 overflow-hidden rounded-xl border border-white/10 bg-[#0d0e16] py-1 text-[0.78rem] shadow-2xl">
                    <button className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-white/[0.06]" onClick={block}>
                      <ShieldBan size={13} /> {data.isBlocked ? "Unblock account" : "Block account"}
                    </button>
                    <button className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-white/[0.06]" onClick={report}>
                      <Flag size={13} /> Report profile
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">
            {user.bio && <BodyText text={user.bio} className="max-w-2xl" />}
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[0.72rem] text-[#8b8b9e]">
              <span className="chip">
                <Award size={11} /> {user.points} points
              </span>
              <span>{data.counts.followers} followers</span>
              <span>·</span>
              <span>{data.counts.following} following</span>
              <span>·</span>
              <span>Joined {formatDate(user.createdAt)}</span>
            </div>
            {(data.isBlocked || data.messagesBlocked) && (
              <p className="mt-3 flex items-center gap-2 text-[0.75rem] text-rose-300">
                <ShieldBan size={13} /> This account is blocked. Posts and messages are hidden between you.
              </p>
            )}
            {error && <p className="mt-2 text-[0.74rem] text-rose-300">{error}</p>}
            {notice && <p className="mt-2 text-[0.74rem] text-emerald-300">{notice}</p>}

            <section className="mt-7">
              <div className="section-head">
                <h2>Posts</h2>
                <span className="text-[0.72rem] text-[#717286]">{data.counts.posts} published</span>
              </div>
              {!data.canViewPosts ? (
                <div className="panel flex flex-col items-center gap-2 px-6 py-12 text-center">
                  <Lock size={20} className="text-[#8b8b9e]" />
                  <p className="display text-lg">This profile is private</p>
                  <p className="max-w-sm text-[0.8rem] leading-relaxed text-[#8b8b9e]">
                    Follow @{user.handle} to see their posts. Privacy hides posts from people who do not follow this account.
                  </p>
                </div>
              ) : posts.length === 0 ? (
                <div className="panel px-6 py-10 text-center text-[0.8rem] text-[#8b8b9e]">No posts yet.</div>
              ) : (
                <div className="space-y-4">
                  {posts.map((post) => (
                    <PostCard
                      key={post.id}
                      post={post}
                      viewer={viewer}
                      onChange={(updated) => setPosts((current) => current.map((item) => (item.id === updated.id ? updated : item)))}
                      onDeleted={(id) => setPosts((current) => current.filter((item) => item.id !== id))}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>

          <aside className="space-y-4">
            <section className="panel p-4">
              <p className="eyebrow">Favourite anime</p>
              {data.favouriteAnime ? (
                <Link href={`/anime/${data.favouriteAnime.id}`} className="mt-2.5 flex items-center gap-3 hover:opacity-90">
                  {data.favouriteAnime.cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={data.favouriteAnime.cover} alt="" className="h-16 w-12 rounded-lg object-cover" loading="lazy" />
                  ) : (
                    <span className="h-16 w-12 rounded-lg bg-white/10" />
                  )}
                  <span>
                    <span className="block text-[0.8rem]">{data.favouriteAnime.title}</span>
                    <span className="block text-[0.68rem] text-[#8b8b9e]">{data.favouriteAnime.year ?? ""}</span>
                  </span>
                </Link>
              ) : (
                <p className="mt-2 text-[0.74rem] text-[#717286]">
                  {data.isOwn ? "Add one from Edit profile." : "Not chosen yet."}
                </p>
              )}
            </section>

            <section className="panel p-4">
              <p className="eyebrow">Achievements</p>
              <div className="mt-2.5 grid gap-2">
                {data.achievements.map((achievement) => {
                  const meta = ACHIEVEMENTS[achievement.key];
                  return (
                    <div key={achievement.key} className="rounded-lg border border-white/[0.06] px-2.5 py-2">
                      <p className="text-[0.75rem]">{meta?.label ?? achievement.key}</p>
                      <p className="text-[0.66rem] text-[#8b8b9e]">{meta?.description ?? "Unlocked"}</p>
                    </div>
                  );
                })}
                {data.achievements.length === 0 && <p className="text-[0.72rem] text-[#717286]">No achievements yet.</p>}
              </div>
            </section>

            <section className="panel p-4">
              <div className="flex items-center justify-between">
                <p className="eyebrow">Rewards ledger</p>
                <span className="text-[0.72rem] text-[#8b8b9e]">{user.points} pts</span>
              </div>
              <div className="mt-2 space-y-1.5">
                {data.ledger.map((entry) => (
                  <div key={entry.id} className="flex items-start justify-between gap-2 text-[0.68rem]">
                    <span className="min-w-0">
                      <span className="block truncate text-[#a9a9bb]">{entry.note ?? entry.kind}</span>
                      <span className="text-[0.6rem] text-[#61627a]">{timeAgo(entry.createdAt)}</span>
                    </span>
                    <span className={entry.points >= 0 ? "text-emerald-300" : "text-rose-300"}>
                      {entry.points > 0 ? "+" : ""}
                      {entry.points}
                    </span>
                  </div>
                ))}
                {data.ledger.length === 0 && <p className="text-[0.72rem] text-[#717286]">No entries yet.</p>}
              </div>
              <p className="mt-3 text-[0.62rem] leading-relaxed text-[#5f6074]">
                Points are awarded by the server for unique, genuine actions. Duplicate actions and self-likes do not count.
              </p>
            </section>

            <section className="panel p-4">
              <div className="flex items-center justify-between">
                <p className="eyebrow">People</p>
                <Link href={`/u/${user.handle}/followers`} className="text-[0.68rem] text-[#8b8b9e] hover:text-white">
                  See all
                </Link>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {data.followers.slice(0, 8).map((person) => (
                  <Link key={person.id} href={`/u/${person.handle}`} title={person.displayName}>
                    <Avatar src={person.avatarUrl} name={person.displayName} size={30} />
                  </Link>
                ))}
                {data.followers.length === 0 && <p className="text-[0.72rem] text-[#717286]">No followers yet.</p>}
              </div>
            </section>
          </aside>
        </div>
      </div>

      {editing && (
        <EditProfileModal
          initial={{
            displayName: user.displayName,
            bio: user.bio,
            avatarUrl: user.avatarUrl,
            bannerUrl: user.bannerUrl,
            private: data.isPrivate,
            favouriteAnimeId: data.favouriteAnime?.id ?? null,
            favouriteTitle: data.favouriteAnime?.title ?? "",
          }}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function EditProfileModal({
  initial,
  onClose,
  onSaved,
}: {
  initial: {
    displayName: string;
    bio: string;
    avatarUrl: string | null;
    bannerUrl: string | null;
    private: boolean;
    favouriteAnimeId: number | null;
    favouriteTitle: string;
  };
  onClose: () => void;
  onSaved: () => void;
}) {
  const [displayName, setDisplayName] = useState(initial.displayName);
  const [bio, setBio] = useState(initial.bio);
  const [avatarUrl, setAvatarUrl] = useState(initial.avatarUrl ?? "");
  const [bannerUrl, setBannerUrl] = useState(initial.bannerUrl ?? "");
  const [isPrivate, setIsPrivate] = useState(initial.private);
  const [favouriteId, setFavouriteId] = useState<number | null>(initial.favouriteAnimeId);
  const [favouriteTitle, setFavouriteTitle] = useState(initial.favouriteTitle);
  const [animeQuery, setAnimeQuery] = useState("");
  const [animeHits, setAnimeHits] = useState<AnimeHit[]>([]);
  const [busy, setBusy] = useState<"idle" | "save" | "upload">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    if (animeQuery.trim().length < 2) {
      setAnimeHits([]);
      return;
    }
    const timer = setTimeout(() => {
      apiJson<{ anime: AnimeHit[] }>(`/api/community/anime?q=${encodeURIComponent(animeQuery.trim())}`)
        .then((data) => setAnimeHits(data.anime))
        .catch(() => setAnimeHits([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [animeQuery]);

  async function upload(kind: "avatar" | "banner", file: File) {
    setBusy("upload");
    setError("");
    if (file.size > 2 * 1024 * 1024) {
      setError("Images up to 2 MB. Choose a smaller image.");
      setBusy("idle");
      return;
    }
    try {
      const data = await uploadJson<{ url: string }>("/api/community/upload", file, { scope: kind });
      if (kind === "avatar") setAvatarUrl(data.url);
      else setBannerUrl(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload the image.");
    } finally {
      setBusy("idle");
    }
  }

  async function save() {
    setBusy("save");
    setError("");
    try {
      await apiJson("/api/community/profile", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          displayName,
          bio,
          avatarUrl: avatarUrl || null,
          bannerUrl: bannerUrl || null,
          private: isPrivate,
          favouriteAnimeId: favouriteId,
        }),
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the profile.");
    } finally {
      setBusy("idle");
    }
  }

  return (
    <div className="fixed inset-0 z-[85] flex items-start justify-center overflow-y-auto px-4 py-10">
      <button className="fixed inset-0 bg-black/75 backdrop-blur-sm" aria-label="Close editor" onClick={onClose} />
      <div className="glass relative z-10 w-full max-w-xl rounded-2xl p-5">
        <div className="flex items-center justify-between">
          <h2 className="display text-xl">Edit profile</h2>
          <button className="icon-btn h-8 w-8" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <label htmlFor="display-name">Display name</label>
            <input id="display-name" className="input mt-1" value={displayName} onChange={(e) => setDisplayName(e.target.value.slice(0, 40))} />
          </div>
          <div>
            <label htmlFor="bio">Bio</label>
            <textarea id="bio" className="input mt-1 resize-y" rows={3} value={bio} onChange={(e) => setBio(e.target.value.slice(0, 300))} />
            <p className="mt-1 text-right text-[0.65rem] text-[#61627a]">{bio.length}/300</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="avatar-url">Avatar URL <span className="text-[0.62rem] text-[#61627a]">· images up to 2 MB</span></label>
              <input id="avatar-url" className="input mt-1" value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} placeholder="/uploads/avatars/…" />
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="mt-1.5 block w-full text-[0.7rem] text-[#8b8b9e]"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void upload("avatar", file);
                }}
                aria-label="Upload avatar"
              />
            </div>
            <div>
              <label htmlFor="banner-url">Banner URL <span className="text-[0.62rem] text-[#61627a]">· images up to 2 MB</span></label>
              <input id="banner-url" className="input mt-1" value={bannerUrl} onChange={(e) => setBannerUrl(e.target.value)} placeholder="https://…" />
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="mt-1.5 block w-full text-[0.7rem] text-[#8b8b9e]"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void upload("banner", file);
                }}
                aria-label="Upload banner"
              />
            </div>
          </div>

          <div>
            <label htmlFor="anime-search">Favourite anime</label>
            <input
              id="anime-search"
              className="input mt-1"
              value={animeQuery}
              onChange={(e) => setAnimeQuery(e.target.value)}
              placeholder={favouriteTitle || "Search the catalogue"}
            />
            {favouriteTitle && (
              <div className="mt-1.5 flex items-center gap-2 text-[0.72rem] text-[#a9a9bb]">
                <span>Selected: {favouriteTitle}</span>
                <button
                  className="text-[#8b8b9e] hover:text-white"
                  onClick={() => {
                    setFavouriteId(null);
                    setFavouriteTitle("");
                  }}
                >
                  Clear
                </button>
              </div>
            )}
            {animeHits.length > 0 && (
              <div className="mt-1.5 max-h-40 overflow-y-auto rounded-lg border border-white/10 bg-[#0b0c12] p-1">
                {animeHits.map((anime) => (
                  <button
                    key={anime.id}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[0.75rem] hover:bg-white/[0.06]"
                    onClick={() => {
                      setFavouriteId(anime.id);
                      setFavouriteTitle(anime.title);
                      setAnimeHits([]);
                      setAnimeQuery("");
                    }}
                  >
                    {anime.cover && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={anime.cover} alt="" className="h-8 w-6 rounded object-cover" loading="lazy" />
                    )}
                    <span className="min-w-0 truncate">{anime.title}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-[0.78rem] text-[#c9c9d8]">
            <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
            Private profile — hide my posts from people who do not follow me
          </label>

          {error && <p className="text-[0.74rem] text-rose-300">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button className="btn btn-sm" onClick={onClose}>
              Cancel
            </button>
            <button className="btn btn-primary btn-sm" onClick={save} disabled={busy !== "idle"}>
              {busy === "save" ? "Saving…" : busy === "upload" ? "Uploading…" : "Save profile"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
