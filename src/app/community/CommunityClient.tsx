"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bell,
  Check,
  Flame,
  Gift,
  Hash,
  Loader2,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Trophy,
  Users,
  X,
} from "lucide-react";
import type { FeedPost } from "@/lib/community";
import type { PublicUser } from "@/lib/types";
import Composer from "./Composer";
import PostCard from "./PostCard";
import { ACHIEVEMENTS, apiJson, Avatar, timeAgo } from "./format";

type Rewards = {
  points: number;
  claimedToday: boolean;
  ledger: { id: string; kind: string; points: number; note: string | null; createdAt: string }[];
  achievements: { key: string; createdAt: string }[];
};
type Notification = { id: string; kind: string; body: string; href: string | null; readAt: string | null; createdAt: string };
type Creator = {
  id: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  plan: string;
  followers: number;
  posts: number;
  following: boolean;
};
type TagCount = { tag: string; count: number };

const TABS = [
  { id: "trending", label: "Trending", icon: Flame },
  { id: "new", label: "New", icon: Sparkles },
  { id: "following", label: "Following", icon: Users },
  { id: "edits", label: "Edits", icon: MessageSquare },
] as const;
type TabId = (typeof TABS)[number]["id"];

export default function CommunityClient({
  viewer,
  focusPost,
  initialTag,
}: {
  viewer: PublicUser | null;
  focusPost: string | null;
  initialTag: string;
}) {
  const [tab, setTab] = useState<TabId>("trending");
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [tag, setTag] = useState(initialTag);
  const [focused, setFocused] = useState<FeedPost | null>(null);
  const [rewards, setRewards] = useState<Rewards | null>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [creators, setCreators] = useState<Creator[]>([]);
  const [following, setFollowing] = useState<Record<string, boolean>>({});
  const [tags, setTags] = useState<TagCount[]>([]);
  const [checkingIn, setCheckingIn] = useState(false);
  const requestRef = useRef(0);

  const loadFeed = useCallback(
    async (nextTab: TabId, offset = 0, append = false) => {
      const request = ++requestRef.current;
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams({ tab: nextTab, offset: String(offset), limit: "20" });
        if (tag) params.set("tag", tag);
        const data = await apiJson<{ posts: FeedPost[]; next: number | null; tags?: TagCount[] }>(`/api/community/feed?${params}`);
        if (request !== requestRef.current) return;
        setPosts((current) => (append ? [...current, ...data.posts] : data.posts));
        setNext(data.next);
        if (data.tags) setTags(data.tags);
      } catch (err) {
        if (request === requestRef.current) setError(err instanceof Error ? err.message : "Could not load the feed.");
      } finally {
        if (request === requestRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [tag],
  );

  const loadSide = useCallback(async () => {
    try {
      const [suggested, tagData] = await Promise.all([
        apiJson<{ creators: Creator[] }>("/api/community/suggested"),
        apiJson<{ tags: TagCount[] }>("/api/community/tags"),
      ]);
      setCreators(suggested.creators);
      setFollowing(Object.fromEntries(suggested.creators.map((creator) => [creator.handle, creator.following])));
      setTags(tagData.tags);
    } catch {
      /* side panels are optional */
    }
    if (!viewer) return;
    try {
      const [me, notifs] = await Promise.all([
        apiJson<{ rewards: Rewards | null }>("/api/community/me"),
        apiJson<{ notifications: Notification[]; unread: number }>("/api/community/notifications"),
      ]);
      if (me.rewards) setRewards(me.rewards);
      setNotifications(notifs.notifications);
      setUnread(notifs.unread);
    } catch {
      /* the signed-in user can still use the feed */
    }
  }, [viewer]);

  useEffect(() => {
    void loadFeed(tab);
  }, [tab, loadFeed]);

  useEffect(() => {
    void loadSide();
  }, [loadSide]);

  useEffect(() => {
    if (initialTag) setTag(initialTag);
  }, [initialTag]);

  useEffect(() => {
    if (!focusPost) return;
    apiJson<{ post: FeedPost }>(`/api/community/posts/${focusPost}`)
      .then((data) => setFocused(data.post))
      .catch(() => undefined);
  }, [focusPost]);

  function changeTab(nextTab: TabId) {
    if (nextTab === "following" && !viewer) {
      setError("Sign in to see the people you follow.");
      return;
    }
    setTag("");
    setTab(nextTab);
  }

  function onPosted(post: FeedPost) {
    setPosts((current) => [post, ...current]);
    setTab("new");
    void loadSide();
  }

  function onChanged(updated: FeedPost) {
    setPosts((current) => current.map((post) => (post.id === updated.id ? updated : post)));
    if (focused?.id === updated.id) setFocused(updated);
  }

  function onDeleted(id: string) {
    setPosts((current) => current.filter((post) => post.id !== id));
    if (focused?.id === id) setFocused(null);
    void loadSide();
  }

  async function follow(handle: string) {
    if (!viewer) {
      window.location.href = "/login";
      return;
    }
    try {
      const data = await apiJson<{ following: boolean; counts: { followers: number } }>("/api/community/follow", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ handle }),
      });
      setFollowing((current) => ({ ...current, [handle]: data.following }));
      setCreators((current) =>
        current.map((creator) =>
          creator.handle === handle
            ? { ...creator, followers: data.counts.followers, following: data.following }
            : creator,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not follow this account.");
    }
  }

  async function claimDaily() {
    setCheckingIn(true);
    try {
      const data = await apiJson<{ awarded: boolean; rewards: Rewards }>("/api/community/checkin", { method: "POST" });
      setRewards(data.rewards);
      await loadSide();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not claim the check-in.");
    } finally {
      setCheckingIn(false);
    }
  }

  async function markNotificationsRead() {
    try {
      await apiJson("/api/community/notifications", { method: "POST" });
      setUnread(0);
      setNotifications((current) => current.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })));
    } catch {
      /* no change if the request failed */
    }
  }

  return (
    <div className="pb-8">
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Community</p>
          <h1 className="display mt-1.5 text-[clamp(1.8rem,4vw,2.8rem)]">
            The night is louder <span className="serif text-[color:var(--t-accent-2)]">together.</span>
          </h1>
          <p className="mt-2 max-w-xl text-[0.84rem] leading-relaxed text-[#8b8b9e]">
            Real posts, real edits, real counts. Points come from genuine actions and appear on a public ledger.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {viewer ? (
            <>
              <button className="btn btn-sm relative" onClick={() => setNotifOpen(true)}>
                <Bell size={14} /> Notifications
                {unread > 0 && (
                  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[color:var(--t-accent)] px-1 text-[0.6rem] font-semibold text-[#07070c]">
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </button>
              <Link href="/messages" className="btn btn-sm">
                <MessageSquare size={14} /> Messages
              </Link>
            </>
          ) : (
            <>
              <Link href="/login" className="btn btn-sm">
                Sign in
              </Link>
              <Link href="/signup" className="btn btn-primary btn-sm">
                Create an account
              </Link>
            </>
          )}
        </div>
      </header>

      {error && (
        <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-[0.78rem] text-rose-200">
          <span>{error}</span>
          <button onClick={() => setError("")} aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_330px]">
        <div className="min-w-0">
          {viewer ? (
            <Composer viewer={viewer} onPosted={onPosted} />
          ) : (
            <section className="panel flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="display text-lg">Join the conversation</h2>
                <p className="mt-1 text-[0.8rem] text-[#8b8b9e]">Sign in to post edits, comment and earn creator points.</p>
              </div>
              <div className="flex gap-2">
                <Link href="/login" className="btn btn-sm">
                  Sign in
                </Link>
                <Link href="/signup" className="btn btn-primary btn-sm">
                  Join Miraveil
                </Link>
              </div>
            </section>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-1.5">
            {TABS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => changeTab(item.id)}
                  className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.76rem] transition-colors"
                  style={{
                    background: active ? "color-mix(in srgb, var(--t-accent) 18%, transparent)" : "rgba(255,255,255,0.035)",
                    color: active ? "white" : "#9a9ab0",
                    border: active ? "1px solid color-mix(in srgb, var(--t-accent) 45%, transparent)" : "1px solid rgba(255,255,255,0.08)",
                  }}
                  aria-pressed={active}
                >
                  <Icon size={13} /> {item.label}
                </button>
              );
            })}
            <button
              onClick={() => void loadFeed(tab)}
              className="icon-btn ml-auto h-8 w-8"
              aria-label="Refresh feed"
              title="Refresh feed"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            </button>
          </div>

          {tag && (
            <div className="mt-3 flex items-center gap-2">
              <span className="chip chip-accent">
                <Hash size={11} /> {tag}
                <button
                  onClick={() => {
                    setTag("");
                    void loadFeed(tab);
                  }}
                  aria-label="Clear tag filter"
                >
                  <X size={11} />
                </button>
              </span>
              <span className="text-[0.7rem] text-[#717286]">Filtering the loaded feed by this tag.</span>
            </div>
          )}

          <div className="mt-4 space-y-4">
            {focused && (
              <div>
                <p className="eyebrow mb-2">Shared post</p>
                <PostCard post={focused} viewer={viewer} onChange={onChanged} onDeleted={onDeleted} />
              </div>
            )}

            {loading ? (
              <div className="space-y-4">
                {[0, 1, 2].map((key) => (
                  <div key={key} className="panel p-5">
                    <div className="flex items-center gap-3">
                      <div className="skeleton h-10 w-10 rounded-full" />
                      <div className="flex-1 space-y-2">
                        <div className="skeleton h-3 w-32" />
                        <div className="skeleton h-2.5 w-20" />
                      </div>
                    </div>
                    <div className="mt-4 space-y-2">
                      <div className="skeleton h-3 w-full" />
                      <div className="skeleton h-3 w-4/5" />
                    </div>
                  </div>
                ))}
              </div>
            ) : posts.length === 0 ? (
              <div className="panel px-5 py-10 text-center">
                <p className="display text-lg">Nothing here yet.</p>
                <p className="mx-auto mt-2 max-w-sm text-[0.8rem] leading-relaxed text-[#8b8b9e]">
                  {tab === "following"
                    ? "Your following feed is empty. Follow a creator from the suggestions to fill it."
                    : tab === "edits"
                      ? "No edits have been published yet. Be the first to share one from the editor."
                      : "No posts yet. Publish the first one."}
                </p>
              </div>
            ) : (
              posts
                .filter((post) => !focused || post.id !== focused.id)
                .map((post) => (
                  <PostCard key={post.id} post={post} viewer={viewer} onChange={onChanged} onDeleted={onDeleted} />
                ))
            )}

            {next !== null && (
              <button
                className="btn w-full"
                onClick={() => void loadFeed(tab, next, true)}
                disabled={loadingMore}
              >
                {loadingMore ? <Loader2 size={14} className="animate-spin" /> : null}
                {loadingMore ? "Loading" : "Load more"}
              </button>
            )}
          </div>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-[88px] xl:self-start">
          {viewer && rewards && (
            <section className="panel p-4">
              <div className="flex items-center justify-between">
                <p className="eyebrow">Creator rewards</p>
                <Trophy size={14} className="text-[color:var(--t-accent-2)]" />
              </div>
              <div className="mt-3 flex items-end justify-between">
                <div>
                  <span className="display text-3xl">{rewards.points}</span>
                  <span className="ml-1.5 text-[0.72rem] text-[#8b8b9e]">points</span>
                </div>
                <Link href={`/u/${viewer.handle}`} className="text-[0.7rem] text-[#8b8b9e] hover:text-white">
                  View profile
                </Link>
              </div>
              <button className="btn btn-sm mt-3 w-full" onClick={claimDaily} disabled={rewards.claimedToday || checkingIn}>
                {rewards.claimedToday ? (
                  <>
                    <Check size={13} /> Checked in today
                  </>
                ) : checkingIn ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <>
                    <Gift size={13} /> Daily check-in +5
                  </>
                )}
              </button>
              <div className="mt-3 space-y-1.5">
                {rewards.ledger.slice(0, 5).map((entry) => (
                  <div key={entry.id} className="flex items-start justify-between gap-2 text-[0.68rem]">
                    <span className="min-w-0 truncate text-[#8b8b9e]">{entry.note || entry.kind}</span>
                    <span className={entry.points >= 0 ? "text-emerald-300" : "text-rose-300"}>
                      {entry.points > 0 ? "+" : ""}
                      {entry.points}
                    </span>
                  </div>
                ))}
                {rewards.ledger.length === 0 && <p className="text-[0.7rem] text-[#717286]">No ledger entries yet.</p>}
              </div>
              {rewards.achievements.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {rewards.achievements.map((achievement) => (
                    <span key={achievement.key} className="chip" title={ACHIEVEMENTS[achievement.key]?.description}>
                      {ACHIEVEMENTS[achievement.key]?.label ?? achievement.key}
                    </span>
                  ))}
                </div>
              )}
              <p className="mt-3 text-[0.63rem] leading-relaxed text-[#5f6074]">
                The ledger is server-side. Likes from the post author, duplicate likes and deleted-post awards are excluded or reversed.
              </p>
            </section>
          )}

          {viewer && (
            <section className="panel p-4">
              <div className="flex items-center justify-between">
                <p className="eyebrow">Notifications</p>
                {unread > 0 && <span className="chip chip-accent">{unread} new</span>}
              </div>
              <div className="mt-2 space-y-2">
                {notifications.slice(0, 4).map((item) => (
                  <Link
                    key={item.id}
                    href={item.href || "/community"}
                    className="block rounded-lg border border-white/[0.05] p-2.5 hover:bg-white/[0.04]"
                  >
                    <p className="text-[0.73rem] leading-snug text-[#d5d5e2]">{item.body}</p>
                    <p className="mt-1 text-[0.62rem] text-[#6f7083]">{timeAgo(item.createdAt)}</p>
                  </Link>
                ))}
                {notifications.length === 0 && <p className="text-[0.7rem] text-[#717286]">No notifications yet.</p>}
              </div>
              {notifications.length > 0 && (
                <button className="btn btn-ghost btn-sm mt-2 w-full" onClick={() => setNotifOpen(true)}>
                  Open all
                </button>
              )}
            </section>
          )}

          <section className="panel p-4">
            <p className="eyebrow">Creators to follow</p>
            <div className="mt-3 space-y-2.5">
              {creators.map((creator) => {
                const isFollowingCreator = following[creator.handle];
                return (
                  <div key={creator.handle} className="flex items-center gap-2.5">
                    <Link href={`/u/${creator.handle}`}>
                      <Avatar src={creator.avatarUrl} name={creator.displayName} size={32} />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link href={`/u/${creator.handle}`} className="block truncate text-[0.76rem] hover:underline">
                        {creator.displayName}
                      </Link>
                      <p className="text-[0.63rem] text-[#717286]">
                        {creator.followers} followers · {creator.posts} posts
                      </p>
                    </div>
                    {viewer && creator.handle !== viewer.handle ? (
                      <button
                        className={`btn btn-sm ${isFollowingCreator ? "" : "btn-primary"}`}
                        onClick={() => follow(creator.handle)}
                      >
                        {isFollowingCreator ? "Following" : "Follow"}
                      </button>
                    ) : !viewer ? (
                      <Link href="/login" className="btn btn-sm">
                        Follow
                      </Link>
                    ) : null}
                  </div>
                );
              })}
              {creators.length === 0 && <p className="text-[0.7rem] text-[#717286]">No other accounts yet.</p>}
            </div>
          </section>

          <section className="panel p-4">
            <p className="eyebrow">Trending tags</p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {tags.map((item) => (
                <button
                  key={item.tag}
                  className="chip"
                  onClick={() => {
                    setTag(item.tag);
                    setTab("trending");
                  }}
                >
                  <Hash size={10} /> {item.tag}
                  <span className="text-[#6f7083]">{item.count}</span>
                </button>
              ))}
              {tags.length === 0 && <p className="text-[0.7rem] text-[#717286]">Tags appear when posts use them.</p>}
            </div>
          </section>

          <p className="px-1 text-[0.64rem] leading-relaxed text-[#55566a]">
            Miraveil does not seed likes, comments or followers. Report content you think breaks the rules. Blocked accounts cannot interact with you.
          </p>
        </aside>
      </div>

      {notifOpen && (
        <div className="fixed inset-0 z-[80] flex items-start justify-center px-4 pt-[10vh]">
          <button className="absolute inset-0 bg-black/75 backdrop-blur-sm" aria-label="Close notifications" onClick={() => setNotifOpen(false)} />
          <div className="glass relative z-10 max-h-[70vh] w-full max-w-lg overflow-y-auto rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <h2 className="display text-lg">Notifications</h2>
              <div className="flex items-center gap-2">
                {unread > 0 && (
                  <button className="btn btn-sm" onClick={markNotificationsRead}>
                    Mark all read
                  </button>
                )}
                <button className="icon-btn h-8 w-8" onClick={() => setNotifOpen(false)} aria-label="Close">
                  <X size={15} />
                </button>
              </div>
            </div>
            <div className="mt-3 space-y-2">
              {notifications.map((item) => (
                <Link
                  key={item.id}
                  href={item.href || "/community"}
                  onClick={() => setNotifOpen(false)}
                  className="flex items-start gap-3 rounded-xl border border-white/[0.06] p-3 hover:bg-white/[0.04]"
                >
                  <span
                    className="mt-1 h-2 w-2 shrink-0 rounded-full"
                    style={{ background: item.readAt ? "#3a3b4a" : "var(--t-accent-2)" }}
                  />
                  <span className="min-w-0">
                    <span className="block text-[0.8rem] text-[#d5d5e2]">{item.body}</span>
                    <span className="mt-1 block text-[0.65rem] text-[#6f7083]">{timeAgo(item.createdAt)}</span>
                  </span>
                </Link>
              ))}
              {notifications.length === 0 && <p className="py-6 text-center text-[0.8rem] text-[#8b8b9e]">Nothing yet.</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
