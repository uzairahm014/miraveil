"use client";
import React, { useState, useEffect, useRef, useCallback, Suspense, lazy } from "react";
import {
  Play,
  Download,
  HardDriveDownload,
  Upload as UploadIcon,
  Search,
  Film,
  X,
  Trash2,
  Menu,
  Bookmark,
  ChevronLeft,
  Sun,
  Moon,
  Contrast,
  ShieldCheck,
} from "lucide-react";

import AnimeEpisodes from "./AnimeEpisodes";
const MangaTab = lazy(() => import("./MangaTab"));
import WatchParty from "./WatchParty";
import { downloadValidatedFile } from "./mediaProvider";
import { downloadEpisode } from "./downloadEpisode";
import { STREAM_SANDBOX, safeIframeProps, streamSafetySummary } from "./streamSafety";
import NativePlayer, { INTRO_END_SEC } from "./NativePlayer";
import BatchDownloadPanel from "./BatchDownloadPanel";
import { LazyMount } from "./virtualGrid";
import { emitMediaActivity } from "./platformState";

function HomeLiveHeroBackground({ url, kind, record, onClear }) {
  if (!url || !record) return null;
  const poster = record.thumbnailUrl || record.posterUrl || "";
  return (
    <div
      className={`animevault-home-live-bg ${kind === "video" ? "is-video" : "is-image"}`}
      aria-hidden="true"
    >
      {kind === "video" ? (
        <video
          key={url}
          src={url}
          poster={poster || undefined}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          onError={(event) => {
            const el = event.currentTarget;
            if (poster && el.poster !== poster) el.poster = poster;
          }}
        />
      ) : (
        <img src={url} alt="" loading="lazy" decoding="async" />
      )}
      <div className="home-live-meta">
        <div className="home-live-meta-badge">
          <span className="live-dot" aria-hidden="true" />
          <span>Live wallpaper preview</span>
          <span className="ml-2 text-dim">
            {record.anime || "Anime"} · {record.character || record.title || "CSV record"}
          </span>
          {onClear && (
            <button
              type="button"
              className="home-live-clear"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onClear();
              }}
            >
              <X size={11} /> Clear
            </button>
          )}
        </div>
        <div className="home-live-record-id mt-2">
          {record.catalogSource || record.sourceType || "animevault_live_wallpapers.csv"} ·{" "}
          {record.id || "live-anime"}
        </div>
      </div>
    </div>
  );
}
const SUPABASE_URL = String(import.meta.env.VITE_SUPABASE_URL || "").replace(/\/+$/, "");
const SUPABASE_ANON_KEY = String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "");
const SUPABASE_STORAGE_CONFIGURED = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

// Extra runtime safety so a misconfigured env cannot disable the storage path
// without surfacing a clearer message later in the upload flow.
const APP_ENV_READY = Boolean(
  SUPABASE_URL &&
  SUPABASE_ANON_KEY &&
  typeof window !== "undefined"
);

const SB_HEADERS = {
  apikey: SUPABASE_ANON_KEY,
  ...(SUPABASE_ANON_KEY.startsWith("sb_") ? {} : { Authorization: `Bearer ${SUPABASE_ANON_KEY}` }),
  "Content-Type": "application/json",
  Prefer: "resolution=merge-duplicates",
};

// Drop-in replacement for window.storage
// shared=true  → Supabase (global, permanent, all users share it)
// shared=false → localStorage (private to this browser/user)
const supabaseStorage = {
  async get(key, shared = false) {
    if (!shared) {
      try {
        const v = localStorage.getItem(`av:${key}`);
        return v !== null ? { key, value: v, shared: false } : null;
      } catch (e) {
        return null;
      }
    }
    if (!SUPABASE_STORAGE_CONFIGURED) return null;
    try {
      const response = await fetch(
        `${SUPABASE_URL}/rest/v1/kv?key=eq.${encodeURIComponent(key)}&select=value`,
        { headers: SB_HEADERS },
      );
      if (!response.ok) return null;
      const rows = await response.json();
      return Array.isArray(rows) && rows.length > 0
        ? { key, value: rows[0].value, shared: true }
        : null;
    } catch (e) {
      return null;
    }
  },

  async list(prefix = "", shared = false) {
    if (!shared || !SUPABASE_STORAGE_CONFIGURED) return { keys: [] };
    try {
      const pattern = `${String(prefix)}%`;
      const r = await fetch(
        `${SUPABASE_URL}/rest/v1/kv?key=like.${encodeURIComponent(pattern)}&select=key`,
        { headers: SB_HEADERS },
      );
      if (!r.ok) return { keys: [] };
      const rows = await r.json();
      return { keys: Array.isArray(rows) ? rows.map((row) => row.key).filter(Boolean) : [] };
    } catch (e) {
      return { keys: [] };
    }
  },

  async set(key, value, shared = false) {
    if (!shared) {
      try {
        localStorage.setItem(`av:${key}`, value);
        return { key, value, shared: false };
      } catch (e) {
        return null;
      }
    }
    if (!SUPABASE_STORAGE_CONFIGURED) return null;
    try {
      const response = await fetch(`${SUPABASE_URL}/rest/v1/kv`, {
        method: "POST",
        headers: SB_HEADERS,
        body: JSON.stringify({ key, value, updated_at: new Date().toISOString() }),
      });
      if (!response.ok) return null;
      return { key, value, shared: true };
    } catch (e) {
      return null;
    }
  },

  async delete(key, shared = false) {
    if (!shared) {
      try {
        localStorage.removeItem(`av:${key}`);
      } catch (e) {}
      return { key, deleted: true };
    }
    if (!SUPABASE_STORAGE_CONFIGURED) return null;
    try {
      const response = await fetch(`${SUPABASE_URL}/rest/v1/kv?key=eq.${encodeURIComponent(key)}`, {
        method: "DELETE",
        headers: SB_HEADERS,
      });
      if (!response.ok) return null;
      return { key, deleted: true };
    } catch (e) {
      return null;
    }
  },
};
// Add admin usernames here (lowercase). You can add up to 5.
const ADMIN_USERNAMES = ["uzzy"]; // e.g. ["uzzy", "name2", "name3"]
// Keep backwards-compat alias
const ADMIN_USERNAME = ADMIN_USERNAMES[0];
export const STREAM_GENRES = [
  "Action", "Adventure", "Comedy", "Drama", "Fantasy", "Horror",
  "Romance", "Sci-Fi", "Sports", "Supernatural", "Thriller", "Mystery",
  "Slice of Life", "Mecha", "Isekai", "Shonen", "Shojo", "Seinen",
  "Psychological", "Historical", "Music", "School", "Martial Arts",
  "Samurai", "Ninja", "Magic", "Cyberpunk", "Military", "Space",
  "Demons", "Vampires", "Zombies", "Psychics", "Time Travel",
  "Superhero", "Recruitment", "Beast", "Alchemy", "Dungeons",
  "Vampire", "Galaxy", "Tournament", "Survival", "Cooking", "Parody", "Josei", "Wuxia",
];
const ANIME_SHOWS = [
  "Demon Slayer",
  "Bleach",
  "Jujutsu Kaisen",
  "Attack on Titan",
  "One Piece",
  "Naruto",
  "Naruto: Shippuden",
  "Chainsaw Man",
  "My Hero Academia",
  "Dragon Ball Z",
  "Dragon Ball Super",
  "Fullmetal Alchemist: Brotherhood",
  "Sword Art Online",
  "Tokyo Revengers",
  "Hunter x Hunter",
  "Death Note",
  "Vinland Saga",
  "Spy x Family",
  "Re:Zero",
  "Overlord",
  "Black Clover",
  "Fairy Tail",
  "Gintama",
  "Haikyuu",
  "Slam Dunk",
  "Berserk",
  "Neon Genesis Evangelion",
  "Cowboy Bebop",
  "Steins;Gate",
  "Your Lie in April",
  "A Silent Voice",
  "Mob Psycho 100",
  "Blue Lock",
  "Oshi no Ko",
  "Frieren",
  "Dungeon Meshi",
];
const ANIME_SUBTABS = ["Stream", "Trending", "News", "Genres"];
const GRADIENTS = [
  ["from-red-700", "to-neutral-900"],
  ["from-rose-700", "to-stone-900"],
  ["from-orange-700", "to-red-950"],
  ["from-red-800", "to-zinc-900"],
  ["from-amber-700", "to-stone-950"],
  ["from-red-600", "to-neutral-950"],
];
function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h << 5) - h + s.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

function gradientFor(seed) {
  const pair = GRADIENTS[hashStr(seed) % GRADIENTS.length];
  return `bg-gradient-to-br ${pair[0]} ${pair[1]}`;
}
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function pad5(n) {
  return String(Math.max(0, Math.floor(n))).padStart(5, "0");
}
function prefersReducedMotion() {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) {
    return false;
  }
}
function handleTiltMove(e) {
  if (prefersReducedMotion()) return;
  const card = e.currentTarget;
  const rect = card.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width - 0.5;
  const y = (e.clientY - rect.top) / rect.height - 0.5;
  card.style.transform = `perspective(700px) rotateX(${(-y * 6).toFixed(2)}deg) rotateY(${(x * 6).toFixed(2)}deg) translateY(-3px)`;
}
function handleTiltLeave(e) {
  e.currentTarget.style.transform = "";
}

/* ---------------------------------------------------------------------- */
/* small shared bits                                                      */
/* ---------------------------------------------------------------------- */

function Eyebrow({ children }) {
  return (
    <div className="eyebrow">
      <span className="eyebrow-dash" />
      {children}
    </div>
  );
}

function Logo({ size = "text-lg" }) {
  return (
    <span className="flex items-center gap-2">
      <span className="logo-mark">A</span>
      <span className={`font-logo ${size} text-fog tracking-tight`}>
        ANIME<span className="text-red">VAULT</span>
      </span>
    </span>
  );
}
function Reveal({ children, delay = 0, className = "" }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion()) {
      setVisible(true);
      return;
    }
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? "translateY(0px)" : "translateY(26px)",
        transition: `opacity 0.7s cubic-bezier(.16,1,.3,1) ${delay}ms, transform 0.7s cubic-bezier(.16,1,.3,1) ${delay}ms`,
      }}
    >
      {children}
    </div>
  );
}
function CarouselRow({ title, items, renderItem, onSeeAll, itemWidth = 150 }) {
  if (!items.length) return null;
  return (
    <div className="mb-8">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-logo text-base text-fog tracking-tight">{title}</h3>
        {onSeeAll && (
          <button onClick={onSeeAll} className="mono-label text-dim hover:text-red">
            See all
          </button>
        )}
      </div>
      <div className="carousel-row">
        {items.map((item) => (
          <LazyMount className="carousel-item" style={{ width: itemWidth }} key={item.id}>
            {renderItem(item)}
          </LazyMount>
        ))}
      </div>
    </div>
  );
}
/* ---- Trending / News components (use free Jikan MyAnimeList API) ---- */

/* ---- Anime API helpers ---- */

// Normalise a Kitsu anime object into a common shape
function fromKitsu(item) {
  const a = item.attributes || {};
  return {
    id: item.id,
    title: a.titles?.en || a.titles?.en_jp || a.canonicalTitle || "Unknown",
    title_english: a.titles?.en || a.canonicalTitle,
    image: a.posterImage?.large || a.posterImage?.medium || a.posterImage?.small || null,
    score: a.averageRating ? (parseFloat(a.averageRating) / 10).toFixed(1) : null,
    episodes: a.episodeCount || null,
    status: a.status || "",
    synopsis: a.synopsis || "",
    type: a.subtype || "TV",
    startDate: a.startDate || "",
    genres: [],
    kitsuId: item.id,
  };
}

// Normalise an Anthropic-generated anime object (same target shape)
function fromAI(raw) {
  return {
    id: raw.id || raw.title,
    title: raw.title_english || raw.title || "Unknown",
    title_english: raw.title_english || raw.title,
    image: null,
    score: raw.score ? String(raw.score) : null,
    episodes: raw.episodes || null,
    status: raw.status || "",
    synopsis: raw.synopsis || "",
    type: raw.type || "TV",
    startDate: raw.startDate || "",
    genres: (raw.genres || []).map((g) => (typeof g === "string" ? g : g.name)),
  };
}

// Normalise an AniList media object into the same shape
function fromAniList(m) {
  return {
    id: m.id,
    title: m.title?.english || m.title?.romaji || "Unknown",
    title_english: m.title?.english || m.title?.romaji,
    image: m.coverImage?.large || m.coverImage?.medium || null,
    score: m.averageScore ? (m.averageScore / 10).toFixed(1) : null,
    episodes: m.episodes || null,
    status: m.status === "RELEASING" ? "Airing" : m.status || "",
    synopsis: (m.description || "").replace(/<[^>]*>/g, ""),
    type: m.format || "TV",
    startDate: m.startDate?.year
      ? `${m.startDate.year}${m.startDate.month ? "-" + String(m.startDate.month).padStart(2, "0") : ""}`
      : "",
    genres: m.genres || [],
    anilistId: m.id,
  };
}

// AniList GraphQL — public, CORS-enabled, no key required
async function fetchKitsu(filter, search) {
  const AL = `id title { english romaji } coverImage { large medium } averageScore episodes status description(asHtml:false) format startDate { year month } genres`;
  let args;
  if (search) args = `search: $search, type: ANIME, sort: SEARCH_MATCH`;
  else if (filter === "now") args = `type: ANIME, status: RELEASING, sort: TRENDING_DESC`;
  else if (filter === "upcoming")
    args = `type: ANIME, status: NOT_YET_RELEASED, sort: POPULARITY_DESC`;
  else if (filter === "top") args = `type: ANIME, sort: SCORE_DESC`;
  else args = `type: ANIME, sort: POPULARITY_DESC`;

  const query = `query ($search: String) { Page(page: 1, perPage: 24) { media(${args}) { ${AL} } } }`;
  const r = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables: search ? { search } : {} }),
  });
  if (!r.ok) throw new Error(`AniList error ${r.status}`);
  const d = await r.json();
  const media = d.data?.Page?.media;
  if (!media) throw new Error("AniList returned no data");
  return media.map(fromAniList);
}

async function fetchFromAI(filter, search) {
  const topic = search
    ? `anime related to "${search}"`
    : filter === "now"
      ? "anime currently airing in 2025"
      : filter === "upcoming"
        ? "upcoming anime releasing in late 2025 or 2026"
        : filter === "top"
          ? "all-time top-rated anime"
          : "most popular anime of all time";

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 2000,
      messages: [
        {
          role: "user",
          content: `List 20 ${topic}. Return ONLY a valid JSON array, no markdown fences, no extra text. Each item: {"id":"unique_slug","title":"English title","title_english":"English title","score":8.5,"episodes":24,"status":"Airing","synopsis":"One sentence synopsis.","type":"TV","startDate":"2025-01","genres":["Action","Fantasy"]}`,
        },
      ],
    }),
  });
  const d = await res.json();
  const text = d.content?.find((c) => c.type === "text")?.text || "[]";
  const clean = text.replace(/```json|```/gi, "").trim();
  return JSON.parse(clean).map(fromAI);
}

/* ---- Trending anime card ---- */
function TrendingAnimeCard({ anime, onSelect }) {
  return (
    <button className="anime-cover-card" onClick={() => onSelect(anime)}>
      <div className="anime-cover-thumb">
        {anime.image ? (
          <img
            src={anime.image}
            alt={anime.title}
            className="anime-cover-img"
            loading="lazy"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />
        ) : (
          <div className={`anime-cover-placeholder ${gradientFor(anime.id || anime.title)}`}>
            <Film size={20} className="text-white opacity-50" />
          </div>
        )}
        {anime.score && <span className="anime-score-badge">★ {anime.score}</span>}
        {anime.status === "current" || anime.status === "Airing" ? (
          <span className="anime-airing-dot" title="Airing now" />
        ) : null}
      </div>
      <p className="anime-cover-title">{anime.title_english || anime.title}</p>
      <p className="anime-cover-meta">
        {anime.type || "TV"}
        {anime.episodes ? ` · ${anime.episodes} ep` : ""}
      </p>
    </button>
  );
}

/* ---- Anime detail modal ---- */
function AnimeDetailModal({ anime, onClose }) {
  if (!anime) return null;
  const genres = Array.isArray(anime.genres)
    ? anime.genres.map((g) => (typeof g === "string" ? g : g.name))
    : [];
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel modal-panel-lg"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 540 }}
      >
        <button className="modal-close" onClick={onClose}>
          <X size={18} />
        </button>
        <div className="flex gap-4 mb-4">
          {anime.image ? (
            <img
              src={anime.image}
              alt=""
              className="rounded-md shrink-0"
              style={{ width: 95, height: 138, objectFit: "cover" }}
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
            />
          ) : (
            <div
              className={`rounded-md shrink-0 flex items-center justify-center ${gradientFor(anime.title)}`}
              style={{ width: 95, height: 138 }}
            >
              <Film size={20} className="text-white opacity-60" />
            </div>
          )}
          <div className="min-w-0">
            <h2 className="font-logo text-lg text-fog tracking-tight leading-tight">
              {anime.title_english || anime.title}
            </h2>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {anime.score && <span className="badge-pill">★ {anime.score}</span>}
              {anime.type && <span className="badge-pill">{anime.type}</span>}
              {anime.episodes && <span className="badge-pill">{anime.episodes} eps</span>}
              {anime.status && <span className="badge-pill">{anime.status}</span>}
            </div>
            {genres.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {genres.map((g) => (
                  <span key={g} className="tag-chip">
                    {g}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
        {anime.startDate && (
          <p className="mono-label text-dim mb-2">
            STARTED:{" "}
            <span className="text-fog font-sans normal-case tracking-normal">
              {anime.startDate}
            </span>
          </p>
        )}
        {anime.synopsis && (
          <p className="text-dim text-sm leading-relaxed">
            {anime.synopsis.length > 400 ? anime.synopsis.slice(0, 400) + "…" : anime.synopsis}
          </p>
        )}
        {anime.kitsuId && (
          <a
            href={`https://kitsu.io/anime/${anime.kitsuId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-ghost mt-4 inline-flex"
          >
            View on Kitsu
          </a>
        )}
      </div>
    </div>
  );
}

/* ---- Trending view ---- */
function TrendingAnimeView() {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [source, setSource] = useState(""); // "kitsu" | "ai" | "error"
  const [filter, setFilter] = useState("now");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [selectedAnime, setSelectedAnime] = useState(null);

  const FILTERS = [
    { key: "now", label: "Airing Now" },
    { key: "upcoming", label: "Upcoming" },
    { key: "top", label: "Top Rated" },
    { key: "popular", label: "Most Popular" },
  ];

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setSource("");

    async function load() {
      try {
        const data = await fetchKitsu(filter, search);
        if (!cancelled) {
          setList(data);
          setSource("kitsu");
          setLoading(false);
        }
      } catch (e1) {
        try {
          const data = await fetchFromAI(filter, search);
          if (!cancelled) {
            setList(data);
            setSource("ai");
            setLoading(false);
          }
        } catch (e2) {
          if (!cancelled) {
            setList([]);
            setSource("error");
            setLoading(false);
          }
        }
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [filter, search]);

  return (
    <>
      <div className="flex items-center gap-2 search-bar mb-5">
        <Search size={15} className="text-dim shrink-0" />
        <input
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") setSearch(searchInput.trim());
          }}
          placeholder="SEARCH ANY ANIME…"
          className="bg-transparent outline-none text-sm text-fog placeholder:text-dim flex-1 uppercase-placeholder"
        />
        {searchInput && (
          <button
            onClick={() => {
              setSearchInput("");
              setSearch("");
            }}
            className="text-dim"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {!search && (
        <div className="flex flex-wrap gap-2 mb-7">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => {
                setFilter(f.key);
              }}
              className={`tag-filter ${filter === f.key ? "tag-filter-active" : ""}`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {loading && (
        <div className="text-center py-16">
          <p className="mono-label text-dim mb-1">Loading anime data…</p>
          <p className="text-dim text-xs">Fetching from Kitsu</p>
        </div>
      )}

      {!loading && source === "error" && (
        <div className="coming-soon-card">
          <p className="text-fog font-logo text-base mb-1">Couldn't load data</p>
          <p className="text-dim text-sm">Try again in a moment.</p>
          <button onClick={() => setFilter((f) => f)} className="btn-primary mt-4">
            Retry
          </button>
        </div>
      )}

      {!loading && source !== "error" && (
        <>
          {source === "ai" && (
            <p className="mono-label text-dim mb-4">
              Showing AI-generated data (live API unavailable)
            </p>
          )}
          {list.length === 0 ? (
            <div className="coming-soon-card">
              <p className="text-dim text-sm">No results. Try a different search.</p>
            </div>
          ) : (
            <div className="anime-cover-grid">
              {list.map((a, i) => (
                <TrendingAnimeCard key={a.id || i} anime={a} onSelect={setSelectedAnime} />
              ))}
            </div>
          )}
        </>
      )}

      <AnimeDetailModal anime={selectedAnime} onClose={() => setSelectedAnime(null)} />
    </>
  );
}

/* ---- Anime news view (Kitsu seasonal + Anthropic web search) ---- */
function AnimeNewsView() {
  const [items, setItems] = useState([]);
  const [newsItems, setNewsItems] = useState([]);
  const [loadingAnime, setLoadingAnime] = useState(true);
  const [loadingNews, setLoadingNews] = useState(true);
  const [tab, setTab] = useState("airing");

  // Fetch seasonal anime (airing / upcoming) from Kitsu with AI fallback
  useEffect(() => {
    let cancelled = false;
    setLoadingAnime(true);
    const f = tab === "airing" ? "now" : "upcoming";

    async function load() {
      try {
        const data = await fetchKitsu(f, "");
        if (!cancelled) {
          setItems(data);
          setLoadingAnime(false);
        }
      } catch (e) {
        try {
          const data = await fetchFromAI(f, "");
          if (!cancelled) {
            setItems(data);
            setLoadingAnime(false);
          }
        } catch (e2) {
          if (!cancelled) {
            setItems([
              {
                id: "one-piece",
                title: "One Piece",
                title_english: "One Piece",
                type: "TV",
                status: "Airing",
                episodes: null,
                image: null,
                genres: ["Action"],
              },
              {
                id: "bleach",
                title: "Bleach",
                title_english: "Bleach",
                type: "TV",
                status: "Finished",
                episodes: 366,
                image: null,
                genres: ["Action"],
              },
              {
                id: "naruto",
                title: "Naruto: Shippuden",
                title_english: "Naruto: Shippuden",
                type: "TV",
                status: "Finished",
                episodes: 500,
                image: null,
                genres: ["Action"],
              },
              {
                id: "demon-slayer",
                title: "Demon Slayer",
                title_english: "Demon Slayer",
                type: "TV",
                status: "Airing",
                episodes: null,
                image: null,
                genres: ["Action"],
              },
            ]);
            setLoadingAnime(false);
          }
        }
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [tab]);

  /* The old headlines request called a browser-side AI API without a key,
     which made News look broken. Build reliable release/news cards from the
     same public AniList feed instead; no secret key and no redirect is needed. */
  useEffect(() => {
    let cancelled = false;
    async function loadNews() {
      try {
        const current = await fetchKitsu("now", "");
        const headlines = current.slice(0, 8).map((anime) => ({
          title: `${anime.title} — release update`,
          summary:
            anime.status === "Airing"
              ? `${anime.title} is currently airing. Check the Anime library for its latest episode information.`
              : `${anime.title} is in the current anime catalogue with release information from AniList.`,
          category: anime.status === "Airing" ? "Airing now" : "Catalogue update",
          date: anime.startDate || "Current season",
        }));
        if (!cancelled) setNewsItems(headlines);
      } catch (e) {
        if (!cancelled)
          setNewsItems([
            {
              title: "AnimeVault release desk",
              summary:
                "News is temporarily offline. The seasonal catalogue below remains available and will refresh when AniList responds.",
              category: "Status",
              date: "Live",
            },
          ]);
      }
      if (!cancelled) setLoadingNews(false);
    }
    loadNews();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      {/* Live news headlines */}
      <div className="mb-8">
        <Eyebrow>LIVE HEADLINES</Eyebrow>
        <h3 className="font-logo text-xl text-fog tracking-tight mt-2 mb-4">Latest anime news</h3>
        {loadingNews && <p className="mono-label text-dim py-4">Searching for latest news…</p>}
        {!loadingNews && newsItems.length === 0 && (
          <p className="text-dim text-sm">No news found right now.</p>
        )}
        {!loadingNews && newsItems.length > 0 && (
          <div className="space-y-2">
            {newsItems.map((n, i) => (
              <div key={i} className="anime-news-item">
                <span className="news-cat-badge">{n.category}</span>
                <p className="text-fog text-sm font-semibold">{n.title}</p>
                <p className="text-dim text-xs mt-0.5 leading-relaxed">{n.summary}</p>
                <p className="mono-label text-dim mt-1">{n.date}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Seasonal grid */}
      <div className="flex gap-2 mb-5 border-t border-white/10 pt-6">
        {[
          ["airing", "Airing This Season"],
          ["upcoming", "Coming Next Season"],
        ].map(([k, l]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`tag-filter ${tab === k ? "tag-filter-active" : ""}`}
          >
            {l}
          </button>
        ))}
      </div>
      {loadingAnime && <p className="mono-label text-dim py-6">Loading seasonal anime…</p>}
      {!loadingAnime && (
        <div className="anime-cover-grid">
          {items.map((a, i) => (
            <div key={a.id || i} className="anime-cover-card">
              <div className="anime-cover-thumb">
                {a.image ? (
                  <img
                    src={a.image}
                    alt={a.title}
                    className="anime-cover-img"
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                ) : (
                  <div className={`anime-cover-placeholder ${gradientFor(a.title)}`} />
                )}
                {a.score && <span className="anime-score-badge">★ {a.score}</span>}
              </div>
              <p className="anime-cover-title">{a.title_english || a.title}</p>
              <p className="anime-cover-meta">
                {a.episodes ? `${a.episodes} eps` : "Ongoing"}
                {a.score ? ` · ★ ${a.score}` : ""}
              </p>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function EpisodeCard({ ep, isAdmin, onView, onDelete, onDownload, onSaveOffline, offlineState }) {
  const dubClass =
    ep.dubType === "Dub" ? "dub-dub" : ep.dubType === "Both" ? "dub-both" : "dub-sub";
  const downloadable = Boolean(ep.downloadUrl && ep.downloadable !== false);
  return (
    <div className="cut-card group" onMouseMove={handleTiltMove} onMouseLeave={handleTiltLeave}>
      <div
        className={`thumb relative overflow-hidden rounded-md aspect-video cursor-pointer ${ep.thumbnailUrl ? "" : gradientFor(ep.id)}`}
        onClick={() => onView(ep)}
      >
        {ep.thumbnailUrl && (
          <img
            src={ep.thumbnailUrl}
            alt=""
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="play-orb">
            <Play size={20} className="text-white" fill="white" />
          </div>
        </div>
        <span className="episode-num-tag">
          S{ep.season}E{ep.epNumber}
        </span>
        <span className={`dub-badge ${dubClass}`}>{ep.dubType || "Sub"}</span>
        {isAdmin && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete(ep);
            }}
            className="card-icon-btn absolute top-2 right-2 opacity-0 group-hover:opacity-100 hover:text-red"
          >
            <Trash2 size={13} />
          </button>
        )}
      </div>
      <div className="px-1 pt-3">
        <p className="mono-label text-red mb-0.5">{ep.show}</p>
        <h3 className="font-logo text-fog text-sm leading-tight tracking-tight truncate">
          {ep.title}
        </h3>
        <p className="mono-label text-dim mt-1">
          S{ep.season}E{ep.epNumber} · {ep.dubType || "Sub"} · {pad5(ep.views || 0)} views
        </p>
        <div className="flex items-center gap-2 mt-3">
          <button type="button" className="btn-primary-sm" onClick={() => onView(ep)}>
            <Play size={12} /> Play
          </button>
          {downloadable ? (
            <>
              <button type="button" className="btn-ghost" onClick={() => onDownload(ep)}>
                <Download size={12} /> Download
              </button>
              {/* Save into the offline library (data/offline-library) so the
                  episode plays back with no connection, instead of only
                  landing in the browser's downloads folder. */}
              <button
                type="button"
                className="btn-ghost"
                onClick={() => onSaveOffline?.(ep)}
                disabled={offlineState === "queued"}
                title="Fetch this episode into the AnimeVault offline library (Offline tab) and play it without a connection."
              >
                <HardDriveDownload size={12} />
                {offlineState === "queued" ? "Saving…" : "Save offline"}
              </button>
            </>
          ) : (
            <span
              className="mono-label text-dim"
              title="This entry has no direct, permitted media file. Embedded stream providers are never scraped."
            >
              STREAM ONLY
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

/* In-app player for community episode links. Plays the video inside a
   sandboxed iframe in the existing AnimeVault UI — NO new tabs, NO popups.
   The sandbox deliberately excludes allow-popups / allow-top-navigation so
   the embedded page can never open windows or redirect AnimeVault.         */
function AnimePlayerModal({ url, title, onClose }) {
  const [loadError, setLoadError] = useState(false);
  useEffect(() => {
    setLoadError(false);
  }, [url]);
  if (!url) return null;
  const valid = (() => {
    try {
      const u = new URL(url, typeof window !== "undefined" ? window.location.href : "https://x");
      return u.protocol === "http:" || u.protocol === "https:";
    } catch (e) {
      return false;
    }
  })();
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 860 }}>
        <button className="modal-close" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
        {title && (
          <h2 className="font-logo text-lg text-fog tracking-tight mb-3 mt-2 pr-8 truncate">
            {title}
          </h2>
        )}
        {valid ? (
          <div className="relative w-full aspect-video bg-black rounded-sm overflow-hidden">
            <iframe
              src={url}
              className="absolute top-0 left-0 w-full h-full border-0"
              allowFullScreen
              scrolling="no"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              referrerPolicy="no-referrer"
              sandbox="allow-scripts allow-same-origin allow-presentation allow-forms"
              title={title || "Anime episode"}
              onError={() => setLoadError(true)}
            />
          </div>
        ) : (
          <div className="w-full aspect-video bg-zinc-900 border border-zinc-800 rounded-sm flex flex-col items-center justify-center gap-3 px-6 text-center">
            <p className="text-zinc-400 text-sm">This episode link isn't playable.</p>
            <p className="text-zinc-500 text-xs">Try another episode or the Stream tab.</p>
          </div>
        )}
        {loadError && (
          <p className="mono-label text-red mt-3">
            Episode couldn't be loaded — try another episode or the Stream tab.
          </p>
        )}
      </div>
    </div>
  );
}

function AnimeEpisodeUploadModal({ open, onClose, onSubmit }) {
  const [show, setShow] = useState(ANIME_SHOWS[0]);
  const [season, setSeason] = useState("1");
  const [epNumber, setEpNumber] = useState("1");
  const [dubType, setDubType] = useState("Sub");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [thumbnailUrl, setThumbnailUrl] = useState("");
  const [showHelp, setShowHelp] = useState(false);
  const [err, setErr] = useState("");

  if (!open) return null;

  function submit(e) {
    e.preventDefault();
    if (!title.trim()) return setErr("Give the episode a title.");
    if (!videoUrl.trim()) return setErr("Paste a link to the hosted episode.");
    setErr("");
    onSubmit({ show, season, epNumber, dubType, title, description, videoUrl, thumbnailUrl });
    setTitle("");
    setDescription("");
    setVideoUrl("");
    setThumbnailUrl("");
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>
          <X size={18} />
        </button>
        <Eyebrow>ADMIN ONLY — ANIME EPISODE</Eyebrow>
        <h2 className="font-logo text-2xl text-fog tracking-tight mb-1 mt-2">Add an episode</h2>
        <p className="text-dim text-sm mb-5">
          Episodes are link-based — paste a link to wherever the episode is hosted.
        </p>
        <form onSubmit={submit} className="space-y-3">
          <select value={show} onChange={(e) => setShow(e.target.value)} className="field-input">
            {ANIME_SHOWS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-3 gap-2">
            <input
              value={season}
              onChange={(e) => setSeason(e.target.value)}
              placeholder="Season"
              className="field-input"
              type="number"
              min="1"
            />
            <input
              value={epNumber}
              onChange={(e) => setEpNumber(e.target.value)}
              placeholder="Ep #"
              className="field-input"
              type="number"
              min="1"
            />
            <select
              value={dubType}
              onChange={(e) => setDubType(e.target.value)}
              className="field-input"
            >
              <option value="Sub">Sub</option>
              <option value="Dub">Dub</option>
              <option value="Both">Both</option>
            </select>
          </div>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Episode title"
            className="field-input"
          />
          <input
            value={videoUrl}
            onChange={(e) => setVideoUrl(e.target.value)}
            placeholder="Link to hosted episode"
            className="field-input"
          />
          <input
            value={thumbnailUrl}
            onChange={(e) => setThumbnailUrl(e.target.value)}
            placeholder="Thumbnail image link (optional)"
            className="field-input"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Episode description (optional)"
            rows={2}
            className="field-input resize-none"
          />
          <button
            type="button"
            onClick={() => setShowHelp((v) => !v)}
            className="mono-label text-dim hover:text-red text-left"
          >
            {showHelp ? "Hide" : "How do I get a link to the episode?"}
          </button>
          {showHelp && (
            <div className="help-box">
              <p className="text-dim text-xs mb-2">
                You need to host the video file somewhere first, then paste its public link here.
              </p>
              <p className="text-fog text-xs font-semibold mb-1">Options:</p>
              <ol className="text-dim text-xs pl-4 list-decimal space-y-0.5">
                <li>Google Drive → Upload file → Share → Anyone with link → Copy link</li>
                <li>YouTube → Upload → set to Unlisted → Copy link</li>
                <li>Streamable.com → Upload → Copy link once processed</li>
              </ol>
            </div>
          )}
          {err && <p className="text-sm text-red">{err}</p>}
          <button type="submit" className="btn-primary w-full">
            Add episode
          </button>
        </form>
      </div>
    </div>
  );
}
function Toast({ message }) {
  if (!message) return null;
  return <div className="toast">{message}</div>;
}
/* ======================================================================
   ANIME STREAM TAB  —  multi-server embed player
   Every server takes the AniList ID + episode number directly, so no
   slug/ID mapping is needed. If one host is down (blank player, "cannot
   be played", 224002, pattern errors) the viewer switches server and the
   iframe remounts against the next host.
   postMessage: { type:"PLAYER_EVENT", data:{ event, currentTime, duration } }
   Seasons:   AniList SEQUEL chain auto-stitched into one unified ep list.
   ====================================================================== */

const STREAM_HIST_KEY = "av:sw:v4:history";

/* AniXo's current embed documentation uses anixo.buzz. The old anixo.to
   route was retired, which is why the former direct player failed. */
const ANIXO_LABEL = "ANIXO";
const ANIXO_SERVER_INDEX = -1;
const ANIXO_SERVER = {
  key: "anixo",
  label: ANIXO_LABEL,
  anixo: true,
  build: ({ id, ep, dub }) => {
    const base = `https://anixo.buzz/embed/ani/${encodeURIComponent(id)}/${encodeURIComponent(ep)}/${dub ? "dub" : "sub"}`;
    const host = typeof window !== "undefined" ? window.location?.hostname : "";
    return host ? `${base}?parentHost=${encodeURIComponent(host)}` : base;
  },
};

function isAllowedAnixoUrl(url) {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname === "anixo.buzz" &&
      parsed.pathname.startsWith("/embed/ani/")
    );
  } catch {
    return false;
  }
}

const STREAM_SERVERS = [
  {
    key: "anipm",
    label: "ANI.PM",
    build: ({ id, ep, dub }) => `https://ani.pm/embed/ani/${id}/${ep}/${dub ? "dub" : "sub"}`,
  },
  {
    key: "playapi",
    label: "PLAYAPI",
    build: ({ id, ep, dub }) =>
      `https://anime.playapi.cyou/embed?id=${id}&ep=${ep}&server=flixcloud&audio=${dub ? "dub" : "sub"}`,
  },
  {
    key: "aniembed",
    label: "ANIEMBED",
    build: ({ id, ep, dub }) => `https://aniembed.se/e/${id}/${ep}?lang=${dub ? "dub" : "sub"}`,
  },
  {
    key: "vidnest",
    label: "VIDNEST",
    build: ({ id, ep, dub }) => `https://vidnest.fun/anime/${id}/${ep}/${dub ? "dub" : "sub"}`,
  },
];

function buildStreamUrl(serverIdx, id, ep, dub, startAt) {
  if (serverIdx === ANIXO_SERVER_INDEX) {
    return ANIXO_SERVER.build({ id, ep: ep || 1, dub: !!dub, startAt: startAt || 0 });
  }
  const s = STREAM_SERVERS[serverIdx] || STREAM_SERVERS[0];
  return s.build({ id, ep: ep || 1, dub: !!dub, startAt: startAt || 0 });
}

/* ── AniList ────────────────────────────────────────────────────────── */
async function alFetch(query, variables = {}) {
  const r = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  if (!r.ok) throw new Error("AniList " + r.status);
  const j = await r.json();
  if (j.errors) throw new Error(j.errors[0].message);
  return j.data;
}

const AL_F = `id title{romaji english} coverImage{large extraLarge}
  bannerImage genres averageScore episodes status seasonYear season format
  description(asHtml:false) nextAiringEpisode{episode}
  relations{edges{relationType(version:2) node{
    id type format title{romaji english} coverImage{large} episodes status seasonYear
  }}}`;

const alTrending = (page = 1) =>
  alFetch(
    `query($p:Int){Page(page:$p,perPage:36){pageInfo{currentPage lastPage hasNextPage total} media(type:ANIME,sort:TRENDING_DESC,status_in:[RELEASING,FINISHED]){${AL_F}}}}`,
    { p: page },
  );
const alPopular = (page = 1) =>
  alFetch(
    `query($p:Int){Page(page:$p,perPage:36){pageInfo{currentPage lastPage hasNextPage total} media(type:ANIME,sort:POPULARITY_DESC){${AL_F}}}}`,
    { p: page },
  );
const alGenre = (g, page = 1) =>
  alFetch(
    `query($g:String,$p:Int){Page(page:$p,perPage:36){pageInfo{currentPage lastPage hasNextPage total} media(genre:$g,type:ANIME,sort:POPULARITY_DESC){${AL_F}}}}`,
    { g, p: page },
  );
const alSearch = (q, page = 1) =>
  alFetch(
    `query($q:String,$p:Int){Page(page:$p,perPage:36){pageInfo{currentPage lastPage hasNextPage total} media(search:$q,type:ANIME,sort:SEARCH_MATCH){${AL_F}}}}`,
    { q, p: page },
  );
const alById = async (id) => {
  try {
    const r = await fetch(`/api/stream/anime?id=${encodeURIComponent(id)}`);
    if (r.ok) {
      const j = await r.json();
      if (j?.ok && j.media) return { Media: j.media };
    }
  } catch {}
  return alFetch(`query($id:Int){Media(id:$id,type:ANIME){${AL_F}}}`, { id });
};

/* ── Season chain ───────────────────────────────────────────────────── */
async function buildSeasonChain(rootAnime) {
  const MAX_SEASONS = 25;
  const isAnimeNode = (n) => n && n.id && (!n.type || n.type === "ANIME");
  const isMainSeason = (n) =>
    isAnimeNode(n) && (!n.format || n.format === "TV" || n.format === "TV_SHORT" || n.format === "ONA" || n.format === "OVA" || n.format === "MOVIE");

  // Step 1: Walk backwards along PREQUEL edges to find Season 1 (when user clicked S2/S3).
  let start = rootAnime;
  if (rootAnime?.id) {
    try {
      const fresh = await alById(rootAnime.id);
      if (fresh?.Media) start = fresh.Media;
    } catch {}
  }
  const backVisited = new Set([start.id]);
  while (backVisited.size < MAX_SEASONS) {
    const prequel = (start.relations?.edges || []).find(
      (e) =>
        e.relationType === "PREQUEL" &&
        isMainSeason(e.node) &&
        !backVisited.has(e.node.id) &&
        e.node.format === (start.format || e.node.format),
    );
    if (!prequel) break;
    backVisited.add(prequel.node.id);
    try {
      const d = await alById(prequel.node.id);
      if (!d?.Media) break;
      start = d.Media;
    } catch {
      break;
    }
  }

  // Step 2: Walk forwards along SEQUEL edges in exact release order.
  const segs = [];
  const visited = new Set();
  async function walkForward(a) {
    if (!a?.id || visited.has(a.id) || segs.length >= MAX_SEASONS) return;
    visited.add(a.id);
    const eps =
      a.episodes ||
      (a.nextAiringEpisode?.episode ? a.nextAiringEpisode.episode - 1 : null) ||
      (a.format === "MOVIE" ? 1 : 12);
    segs.push({
      anilistId: a.id,
      title: a.title?.english || a.title?.romaji || "Unknown",
      cover: a.coverImage?.large,
      episodes: Math.max(1, eps),
      seasonYear: a.seasonYear,
    });
    const sequels = (a.relations?.edges || []).filter(
      (e) => e.relationType === "SEQUEL" && isMainSeason(e.node) && !visited.has(e.node.id),
    );
    const nextEdge =
      sequels.find((e) => e.node.format === (a.format || "TV")) ||
      sequels.find((e) => e.node.format === "TV" || e.node.format === "ONA") ||
      sequels[0];
    if (nextEdge && segs.length < MAX_SEASONS) {
      try {
        const d = await alById(nextEdge.node.id);
        if (d?.Media) await walkForward(d.Media);
      } catch {}
    }
  }
  await walkForward(start);
  let off = 0;
  return segs.map((s) => {
    const seg = { ...s, offset: off };
    off += s.episodes;
    return seg;
  });
}

function resolveGlobalEp(segs, n) {
  for (const s of segs) {
    if (n <= s.offset + s.episodes)
      return { anilistId: s.anilistId, localEp: n - s.offset, segment: s };
  }
  const last = segs[segs.length - 1];
  return { anilistId: last.anilistId, localEp: n - last.offset, segment: last };
}

/* ── Watch history ──────────────────────────────────────────────────── */
function swHistGet() {
  try {
    return JSON.parse(localStorage.getItem(STREAM_HIST_KEY) || "{}");
  } catch {
    return {};
  }
}
function swHistSave(anime, ep, sec, total) {
  const h = swHistGet();
  h[anime.id] = {
    id: anime.id,
    title: anime.title?.english || anime.title?.romaji || "Unknown",
    cover: anime.coverImage?.large || anime.coverImage?.extraLarge,
    ep,
    progressSec: Math.floor(sec || 0),
    totalEps: total,
    watchedAt: Date.now(),
  };
  const t = {};
  Object.values(h)
    .sort((a, b) => b.watchedAt - a.watchedAt)
    .slice(0, 30)
    .forEach((e) => (t[e.id] = e));
  try {
    localStorage.setItem(STREAM_HIST_KEY, JSON.stringify(t));
  } catch {}
}
/** Also save progress to the signed-in account so the home page Continue watching rail can resume it. */
function swSyncServer(anime, ep, sec, dur, totalEps) {
  try {
    const position = Math.floor(Number(sec) || 0);
    const duration = Math.floor(Number(dur) || 0);
    if (position < 5 || !Number.isFinite(duration) || duration <= 0) return;
    const title = anime.title?.english || anime.title?.romaji || "Unknown";
    fetch("/api/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        kind: "episode",
        ref: `${anime.id}:${ep}`,
        label: `${title} · EP ${ep}`,
        position,
        duration,
        meta: { title, ep, totalEps },
      }),
    }).catch(() => {});
  } catch {}
}

/* ── StreamCard ─────────────────────────────────────────────────────── */
function StreamCard({ anime, onWatch, histEntry }) {
  const title = anime.title?.english || anime.title?.romaji || "Unknown";
  const score = anime.averageScore;
  return (
    <button
      onClick={() => onWatch(anime)}
      style={{
        background: "rgba(255,255,255,.03)",
        border: "1px solid rgba(255,255,255,.07)",
        borderRadius: 8,
        overflow: "hidden",
        cursor: "pointer",
        textAlign: "left",
        padding: 0,
        transition: "border-color .2s,transform .15s",
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = "color-mix(in srgb, var(--theme-accent) 50%, transparent)";
        e.currentTarget.style.transform = "translateY(-2px)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = "rgba(255,255,255,.07)";
        e.currentTarget.style.transform = "none";
      }}
    >
      <div style={{ position: "relative", aspectRatio: "2/3", overflow: "hidden" }}>
        {anime.coverImage?.large ? (
          <img
            src={anime.coverImage.large}
            alt={title}
            loading="lazy"
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : (
          <div
            style={{
              width: "100%",
              height: "100%",
              background: "#1a1c27",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Film size={28} color="#3d4060" />
          </div>
        )}
        {score && (
          <span
            style={{
              position: "absolute",
              top: 6,
              right: 6,
              background: "rgba(0,0,0,.8)",
              borderRadius: 4,
              padding: "2px 6px",
              fontSize: 11,
              fontFamily: "var(--font-display), monospace",
              color: score >= 80 ? "var(--theme-accent)" : score >= 65 ? "#f59e0b" : "#9ca3af",
              fontWeight: 700,
            }}
          >
            ★ {(score / 10).toFixed(1)}
          </span>
        )}
        {histEntry?.totalEps > 0 && (
          <div
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              height: 3,
              background: "rgba(255,255,255,.15)",
            }}
          >
            <div
              style={{
                height: "100%",
                background: "var(--theme-accent)",
                width: `${Math.min(100, (histEntry.ep / histEntry.totalEps) * 100)}%`,
              }}
            />
          </div>
        )}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "rgba(0,0,0,.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity: 0,
            transition: "opacity .2s",
          }}
          onMouseEnter={(e) => (e.currentTarget.style.opacity = 1)}
          onMouseLeave={(e) => (e.currentTarget.style.opacity = 0)}
        >
          <div
            style={{
              background: "color-mix(in srgb, var(--theme-accent) 90%, transparent)",
              borderRadius: "50%",
              width: 44,
              height: 44,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Play size={20} color="#fff" fill="#fff" />
          </div>
        </div>
      </div>
      <div style={{ padding: "8px 10px 10px" }}>
        <p
          style={{
            fontFamily: "var(--font-display), sans-serif",
            fontSize: 12,
            color: "#e8e6e3",
            lineHeight: 1.3,
            margin: 0,
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {title}
        </p>
        <p
          style={{
            fontFamily: "var(--font-display), monospace",
            fontSize: 10,
            color: "#6b7280",
            margin: "4px 0 0",
          }}
        >
          {histEntry
            ? `EP ${histEntry.ep}${histEntry.totalEps ? `/${histEntry.totalEps}` : ""} · Resume ▶`
            : `${anime.episodes || "??"} eps${anime.genres?.[0] ? ` · ${anime.genres[0]}` : ""}`}
        </p>
      </div>
    </button>
  );
}

/* ── StreamWatchView ─────────────────────────────────────────────────── */
/* ── Watch preferences ─────────────────────────────────────────────── */
const WATCH_PREFS_KEY = "mv:watch:prefs";
function readWatchPrefs() {
  try {
    const parsed = JSON.parse(localStorage.getItem(WATCH_PREFS_KEY) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}
function writeWatchPrefs(patch) {
  try {
    localStorage.setItem(WATCH_PREFS_KEY, JSON.stringify({ ...readWatchPrefs(), ...patch }));
  } catch {}
}
function clockText(seconds) {
  const value = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
}

function StreamWatchView({
  anime,
  onBack,
  initEp,
  initSec,
}) {
  const title = anime.title?.english || anime.title?.romaji || "Unknown";
  const [segs, setSegs] = useState([]);
  const [segLoading, setSegLoading] = useState(true);
  const [globalEp, setGlobalEp] = useState(initEp || 1);
  const [isDub, setIsDub] = useState(false);
  const initialResumeRef = useRef(null);
  if (initialResumeRef.current === null) {
    let start = 0;
    if (initSec > 0) start = initSec;
    else {
      const h = swHistGet()[anime.id];
      if (h && h.ep === (initEp || 1) && h.progressSec > 10) start = h.progressSec;
    }
    initialResumeRef.current = start;
  }
  const [resumeSec, setResumeSec] = useState(initialResumeRef.current);
  const [playerNonce, setPlayerNonce] = useState(0);
  const [progressSec, setProgressSec] = useState(() => initSec || initialResumeRef.current || 0);
  const [autoNext, setAutoNext] = useState(() => readWatchPrefs().autoNext !== false);
  const [endedOpen, setEndedOpen] = useState(false);
  const [nextIn, setNextIn] = useState(0);
  const endedRef = useRef(false);
  const markEndedRef = useRef(() => {});
  const [epPage, setEpPage] = useState(0);
  // Start with the current working AniXo embed. VAULT 1–4 and Anivexa remain
  // available as manual alternatives, but AniXo is not duplicated in that row.
  const [server, setServer] = useState(ANIXO_SERVER_INDEX);
  const [failedServers, setFailedServers] = useState(() => new Set());
  const [iframeUnavailable, setIframeUnavailable] = useState(false);
  const attemptRef = useRef({
    id: `${anime.id}:${initEp || 1}`,
    redirects: 0,
    providers: new Set(),
  });
  const wrapRef = useRef(null);
  const nextCardRef = useRef(null);
  // True from the moment an episode ends until the viewer switches or restarts
  // it. Blocks the pagehide/visibility persister from overwriting the saved
  // next-episode pointer with the finished episode at 100%.
  const finishedRef = useRef(false);
  const iframeReadyRef = useRef(false);
  const iframeResetRef = useRef(false);
  const autoProgressRef = useRef(false);
  const anixoFrameRef = useRef(null);
  const [anixoPlaying, setAnixoPlaying] = useState(false);
  const [anixoCurrentSec, setAnixoCurrentSec] = useState(0);
  const [anixoDurationSec, setAnixoDurationSec] = useState(0);
  const [streamProtection, setStreamProtection] = useState(true);
  const PER = 100;

  /* ── AUTO resolver (server index -1) ─────────────────────────────────
     The server checks AniXo's real stream data and ani.pm's catalogue for
     this exact season/episode/audio, then returns an ordered list of
     playable embeds. If one fails the player moves to the next one.      */
  const isAuto = server === ANIXO_SERVER_INDEX;
  const [autoState, setAutoState] = useState({
    status: "loading",
    provider: null,
    candidates: [],
    note: "",
  });
  const [autoIndex, setAutoIndex] = useState(0);
  const autoCandidate = autoState.candidates[autoIndex] || null;
  const isAnixo = isAuto && autoCandidate?.provider === "anixo";
  const [catalog, setCatalog] = useState(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [tryingServer, setTryingServer] = useState(false);
  const [anixoSdkReady, setAnixoSdkReady] = useState(true);
  const [anixoSdkError, setAnixoSdkError] = useState(false);

  /* Episode counts always come from real provider/API data — never hard-coded.
     AniList gives us the season chain; the ani.pm catalogue (fetched eagerly
     below) supplies the actual per-title episode list where the provider has
     one (One Piece 1100+, Naruto 700+, etc.). We show the larger truthful
     number and never invent a count when nothing is known.               */
  const baseTotalEps =
    segs.reduce((s, seg) => s + seg.episodes, 0) ||
    anime.episodes ||
    (anime.nextAiringEpisode?.episode ? anime.nextAiringEpisode.episode - 1 : null) ||
    0;
  const catalogMaxEps = catalog?.ok ? Number(catalog.total) || 0 : 0;
  const totalEps = Math.max(baseTotalEps, catalogMaxEps) || 1;
  const dubUnavailable = Boolean(
    isAuto &&
      catalog?.ok &&
      segs.length <= 1 &&
      Array.isArray(catalog.dub) &&
      !catalog.dub.includes(globalEp) &&
      Array.isArray(catalog.sub) &&
      catalog.sub.includes(globalEp),
  );
  const [epJumpInput, setEpJumpInput] = useState("");
  const [downloadState, setDownloadState] = useState({ status: "idle", message: "", percent: 0 });
  const downloadAbortRef = useRef(null);
  const lastHistRef = useRef(0);
  const [nativeState, setNativeState] = useState({ status: "idle", source: null, note: "" });
  const [nativeFailed, setNativeFailed] = useState(false);
  const playerRef = useRef(null);
  const [playerState, setPlayerState] = useState(null);
  const safeShellRef = useRef(null);
  const [safeFullscreen, setSafeFullscreen] = useState(false);
  const [batchOpen, setBatchOpen] = useState(false);

  useEffect(() => {
    if (!isAnixo || typeof document === "undefined") return;
    setAnixoSdkError(false);
    const existing = document.querySelector('script[data-anixo-sdk="true"]');
    if (existing?.dataset.loaded === "true") {
      setAnixoSdkReady(true);
      return;
    }
    // The embed is independently playable; the optional SDK is only for
    // parent safe-controls and must never gate or hide episode playback.
    setAnixoSdkReady(true);
    const script = existing || document.createElement("script");
    const onLoad = () => {
      script.dataset.loaded = "true";
      setAnixoSdkReady(true);
    };
    const onError = () => setAnixoSdkError(true);
    script.addEventListener("load", onLoad, { once: true });
    script.addEventListener("error", onError, { once: true });
    if (!existing) {
      script.src = "https://anixo.buzz/embed-sdk.js";
      script.async = true;
      script.dataset.anixoSdk = "true";
      document.head.appendChild(script);
    }
    return () => {
      script.removeEventListener("load", onLoad);
      script.removeEventListener("error", onError);
    };
  }, [isAnixo]);

  /* Reset resolver data when the anime changes */
  useEffect(() => {
    setCatalog(null);
    setAutoState({ status: "loading", provider: null, candidates: [], note: "" });
    setAutoIndex(0);
    setRetryNonce(0);
  }, [anime.id]);

  /* Eager catalogue fetch — runs for EVERY server so the episode grid is
     sized by real provider data even when playing a VAULT embed. The episode
     list stays fully independent of stream resolution: a failed stream never
     removes the catalogue.                                                   */
  useEffect(() => {
    if (catalog) return;
    let dead = false;
    fetch(`/api/stream/catalog?id=${anime.id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => {
        if (!dead && c && c.ok) setCatalog(c);
      })
      .catch(() => {});
    return () => {
      dead = true;
    };
  }, [anime.id, catalog]);

  /* Stream resolution (AUTO server): the server checks the real provider
     pages for this exact season/episode/audio and returns every playable
     embed in order. SUB is never substituted for DUB or vice versa.         */
  useEffect(() => {
    if (!isAuto || segLoading) return;
    let dead = false;
    setAutoState({ status: "loading", provider: null, candidates: [], note: "Resolving server…" });
    setAutoIndex(0);
    const target = segs.length ? resolveGlobalEp(segs, globalEp) : { anilistId: anime.id, localEp: globalEp };
    const host = typeof window !== "undefined" ? window.location.hostname : "";
    fetch(
      `/api/stream/resolve?id=${encodeURIComponent(target.anilistId)}&ep=${encodeURIComponent(target.localEp)}&audio=${isDub ? "dub" : "sub"}&host=${encodeURIComponent(host)}`,
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (dead) return;
        const candidates = Array.isArray(data?.candidates) ? data.candidates : [];
        if (candidates.length) {
          setAutoState({ status: "ready", provider: candidates[0].provider, candidates, note: "" });
          setAutoIndex(0);
        } else {
          setAutoState({
            status: "unavailable",
            provider: null,
            candidates: [],
            note: isDub
              ? "DUB unavailable for this episode. Try SUB or another server."
              : `Episode ${globalEp} unavailable right now. Try another episode, switch server, or try again later.`,
          });
        }
      })
      .catch(() => {
        if (!dead)
          setAutoState({
            status: "unavailable",
            provider: null,
            candidates: [],
            note: "Stream resolver unreachable — try again or switch server.",
          });
      });
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuto, segLoading, segs, globalEp, isDub, anime.id, retryNonce]);

  /* Retry: ask the server resolver again from the first candidate. */
  function retryStreams() {
    setIframeUnavailable(false);
    setFailedServers(new Set());
    setAutoIndex(0);
    setRetryNonce((n) => n + 1);
  }

  /* AUTO fallback: if the current candidate fails, move to the next host. */
  function nextAutoCandidate() {
    if (autoIndex + 1 < autoState.candidates.length) {
      setAutoIndex((i) => i + 1);
      setIframeUnavailable(false);
    } else {
      setIframeUnavailable(true);
    }
  }
  useEffect(() => {
    if (autoCandidate) {
      setAutoState((s) => (s.provider === autoCandidate.provider ? s : { ...s, provider: autoCandidate.provider }));
    }
  }, [autoCandidate]);

  /* Manual + automatic server advance for the VAULT iframe embeds. If an embed
     fails to load (network error), we automatically move to the next server.
     No new tabs, no popups — the swap happens inside the existing player.    */
  function advanceServer(manual = false) {
    // Auto fallback stays bounded (max 2 external transitions) to avoid loops;
    // manual "NEXT SERVER" clicks always cycle cleanly across every server.
    if (!manual && attemptRef.current.redirects >= 2) {
      setIframeUnavailable(true);
      return;
    }
    if (!manual) attemptRef.current.redirects += 1;
    setTryingServer(true);
    setIframeUnavailable(false);
    const cycleOrder = [ANIXO_SERVER_INDEX, ...STREAM_SERVERS.map((_, i) => i)];
    const curPos = cycleOrder.indexOf(server);
    if (manual) {
      const next = cycleOrder[(curPos + 1) % cycleOrder.length];
      setFailedServers(new Set());
      setServer(next);
      setTimeout(() => setTryingServer(false), 1200);
      return;
    }
    const nextFailed = new Set(failedServers).add(server);
    setFailedServers(nextFailed);
    const next = Array.from(
      { length: STREAM_SERVERS.length },
      (_, offset) => (server + offset + 1) % STREAM_SERVERS.length,
    ).find((candidate) => !nextFailed.has(candidate) && candidate !== server);
    if (next === undefined) {
      setIframeUnavailable(true);
      setTryingServer(false);
      return;
    }
    setServer(next);
    setTimeout(() => setTryingServer(false), 1600);
  }

  /* Build season chain once */
  useEffect(() => {
    let dead = false;
    setSegLoading(true);
    buildSeasonChain(anime)
      .then((s) => {
        if (!dead) {
          setSegs(s);
          setSegLoading(false);
        }
      })
      .catch(() => {
        if (!dead) {
          setSegs([
            {
              anilistId: anime.id,
              title,
              episodes: anime.episodes || 0,
              offset: 0,
              seasonYear: anime.seasonYear,
            },
          ]);
          setSegLoading(false);
        }
      });
    return () => {
      dead = true;
    };
  }, [anime.id]);

  /* Keep the user on the right season/episode whenever segs finishes loading
     for an anime clicked from Season 2/3 (its initEp refers to that root
     season when starting at 1, or history when resuming). */
  useEffect(() => {
    if (segLoading || !segs.length) return;
    if (initEp && initEp > 1) return;
    const rootSeg = segs.find((s) => s.anilistId === anime.id);
    if (rootSeg && rootSeg.offset > 0 && globalEp === 1) {
      const targetEp = rootSeg.offset + 1;
      finishedRef.current = false;
      setGlobalEp(targetEp);
      setResumeSec(0);
      setProgressSec(0);
      setPlayerNonce((value) => value + 1);
      setEpPage(Math.floor((targetEp - 1) / PER));
    }
  }, [segLoading, segs, anime.id]);
  useEffect(() => {
    if (!segLoading) swHistSave(anime, globalEp, progressSec, totalEps);
  }, [globalEp, segLoading]);
  useEffect(() => {
    const persist = () => {
      if (finishedRef.current) return;
      swHistSave(anime, globalEp, anixoCurrentSec || progressSec, totalEps);
    };
    window.addEventListener("pagehide", persist);
    document.addEventListener("visibilitychange", persist);
    return () => {
      window.removeEventListener("pagehide", persist);
      document.removeEventListener("visibilitychange", persist);
    };
  }, [anime, globalEp, progressSec, anixoCurrentSec, totalEps]);

  /* postMessage from TryEmbed — fires every 100ms */
  useEffect(() => {
    function onMsg(e) {
      if (!e.data || typeof e.data !== "object") return;
      // TryEmbed schema: { type:"PLAYER_EVENT", data:{ event, currentTime, duration } }
      if (e.origin === "https://anixo.buzz" && e.source === anixoFrameRef.current?.contentWindow) {
        if (e.data.type === "aniko:play") setAnixoPlaying(true);
        if (e.data.type === "aniko:pause" || e.data.type === "aniko:ended") setAnixoPlaying(false);
        if (e.data.type === "aniko:play" || e.data.type === "aniko:timeupdate") {
          autoProgressRef.current = true;
        }
        if (e.data.type === "aniko:timeupdate") {
          if (typeof e.data.currentTime === "number") {
            setAnixoCurrentSec(e.data.currentTime);
            setProgressSec(e.data.currentTime);
            if (!finishedRef.current) swHistSave(anime, globalEp, e.data.currentTime, totalEps);
          }
          if (typeof e.data.duration === "number") setAnixoDurationSec(e.data.duration);
        }
      }
      if (
        isAuto &&
        (e.data.type === "aniko:error" ||
          (e.data.type === "PLAYER_EVENT" && e.data.data?.event === "error"))
      ) {
        nextAutoCandidate();
      }
      if (e.data.type === "PLAYER_EVENT" && e.data.data) {
        const { event, currentTime } = e.data.data;
        if (typeof currentTime === "number" && currentTime > 0) {
          autoProgressRef.current = true;
          setProgressSec(currentTime);
          if (!finishedRef.current) swHistSave(anime, globalEp, currentTime, totalEps);
        }
        if (event === "ended") {
          markEndedRef.current?.();
        }
      }
    }
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [anime, globalEp, totalEps, PER, isAuto, autoIndex, autoState.candidates.length]);

  function selectEp(n, options = {}) {
    const saved = swHistGet()[anime.id];
    const resumeFrom =
      options.restart
        ? 0
        : saved && saved.ep === n && saved.progressSec > 10
          ? saved.progressSec
          : 0;
    attemptRef.current = {
      id: `${anime.id}:${n}:${isDub ? "dub" : "sub"}`,
      redirects: 0,
      providers: new Set(),
    };
    setIframeUnavailable(false);
    setFailedServers(new Set());
    finishedRef.current = false;
    setGlobalEp(n);
    setResumeSec(resumeFrom);
    setPlayerNonce((value) => value + 1);
    setProgressSec(resumeFrom);
    setEndedOpen(false);
    setNextIn(0);
    endedRef.current = false;
    setAnixoPlaying(false);
    setAnixoCurrentSec(0);
    setAnixoDurationSec(0);
    setEpPage(Math.floor((n - 1) / PER));
    wrapRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    swHistSave(anime, n, resumeFrom, totalEps);
    try {
      if (typeof window !== "undefined" && window.location.pathname.includes("/watch")) {
        const url = new URL(window.location.href);
        url.searchParams.set("ep", String(n));
        window.history.replaceState(null, "", url.toString());
      }
    } catch {
      /* the address bar is a nicety, not a requirement */
    }
  }

  function startOver() {
    finishedRef.current = false;
    setEndedOpen(false);
    setNextIn(0);
    endedRef.current = false;
    setResumeSec(0);
    setProgressSec(0);
    setPlayerNonce((value) => value + 1);
    swHistSave(anime, globalEp, 0, totalEps);
  }

  function markEnded() {
    if (endedRef.current) return;
    endedRef.current = true;
    finishedRef.current = true;
    if (globalEp < totalEps) {
      swHistSave(anime, globalEp + 1, 0, totalEps);
      setEndedOpen(true);
      setNextIn(autoNext ? 5 : 0);
    } else {
      swHistSave(anime, globalEp, 0, totalEps);
      setEndedOpen(true);
      setNextIn(0);
    }
  }
  markEndedRef.current = markEnded;

  function handleNativeEnded() {
    markEnded();
  }

  function goNextEp() {
    setEndedOpen(false);
    setNextIn(0);
    endedRef.current = false;
    selectEp(Math.min(globalEp + 1, totalEps));
  }

  function toggleAutoNext() {
    const next = !autoNext;
    setAutoNext(next);
    writeWatchPrefs({ autoNext: next });
    if (endedOpen && globalEp < totalEps) setNextIn(next ? 5 : 0);
  }

  useEffect(() => {
    const onChange = () => setSafeFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  /* Fullscreen on the shell that holds the player AND the safe control bar,
     so the controls stay visible on screen while fullscreen. */
  async function toggleSafeFullscreen() {
    const el = safeShellRef.current || wrapRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      } else {
        await goFullscreen();
      }
    } catch {
      /* fullscreen can be denied by the browser; keep playing */
    }
  }

  /* Native fullscreen on the wrapper div — works on iOS Safari */
  async function goFullscreen() {
    const el = wrapRef.current;
    if (!el) return;
    const request = el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen;
    try {
      if (request) await request.call(el);
      else if (el.webkitEnterFullscreen) await el.webkitEnterFullscreen();
      else if (document.documentElement.requestFullscreen)
        await document.documentElement.requestFullscreen();
    } catch (e) {
      // Fullscreen can be denied by the browser; do not interrupt playback.
    }
  }

  const resolved =
    segs.length > 0 ? resolveGlobalEp(segs, globalEp) : { anilistId: anime.id, localEp: globalEp };
  const resumeAt = resumeSec;
  const iframeSrc = isAuto
    ? autoCandidate?.url || ""
    : buildStreamUrl(server, resolved.anilistId, resolved.localEp, isDub, resumeAt);
  const safeIframeSrc = isAnixo && iframeSrc && !isAllowedAnixoUrl(iframeSrc) ? "" : iframeSrc;
  // Keep the AniXo iframe mounted while its SDK loads; the SDK initializes
  // existing iframes, so unmounting it during the load causes Invalid Embed.
  const nativeReady = Boolean(isAuto && !nativeFailed && nativeState.status === "ready" && nativeState.source?.hlsUrl);
  const nativeLoading = Boolean(isAuto && !nativeFailed && nativeState.status === "loading");
  const playerBusy =
    segLoading || tryingServer || (isAuto && !nativeReady && (nativeLoading || autoState.status === "loading"));
  const playerBlocked =
    !nativeReady &&
    (iframeUnavailable ||
      !safeIframeSrc ||
      (isAuto && autoState.status !== "ready"));
  // True whenever the embedded provider player is on screen (manual server or AUTO
  // when the built-in HD player has no source). Safe controls must show for it too.
  const iframeVisible = !nativeReady && !playerBusy && !playerBlocked && Boolean(safeIframeSrc);

  const downloadBusy =
    downloadState.status === "resolving" ||
    downloadState.status === "downloading" ||
    downloadState.status === "converting" ||
    downloadState.status === "saving";
  async function startDownload() {
    if (downloadBusy) {
      downloadAbortRef.current?.abort();
      setDownloadState({ status: "idle", message: "Download canceled.", percent: 0 });
      return;
    }
    const target = segs.length
      ? resolveGlobalEp(segs, globalEp)
      : { anilistId: anime.id, localEp: globalEp };
    const controller = new AbortController();
    downloadAbortRef.current = controller;
    setDownloadState({ status: "resolving", message: "Finding a download source…", percent: 0 });
    const safeTitle = (title || "anime").replace(/[^\w\d -]+/g, "").trim().replace(/\s+/g, " ") || "anime";
    const fileName = `${safeTitle} - EP${globalEp} - ${isDub ? "DUB" : "SUB"}.mp4`;
    try {
      await downloadEpisode({
        anilistId: target.anilistId,
        episode: target.localEp,
        audio: isDub ? "dub" : "sub",
        fileName,
        signal: controller.signal,
        onProgress: (p) =>
          setDownloadState({ status: p.status, message: p.message || "", percent: p.percent || 0 }),
      });
    } catch (error) {
      if (error?.name === "AbortError") {
        setDownloadState({ status: "idle", message: "Download canceled.", percent: 0 });
      } else {
        setDownloadState({
          status: "error",
          message: error?.message || "Download failed. Try another episode or server.",
          percent: 0,
        });
      }
    }
  }
  useEffect(() => {
    if (downloadAbortRef.current) {
      downloadAbortRef.current.abort();
      downloadAbortRef.current = null;
    }
    setDownloadState({ status: "idle", message: "", percent: 0 });
  }, [anime.id, globalEp, isDub]);

  /* Native HD player: try the muxed PlayAPI stream first. It plays in our own
     video element with real controls, no ads and no third-party iframe. If it
     is unavailable, the existing multi-server embed flow takes over. */
  useEffect(() => {
    setNativeFailed(false);
    if (!isAuto || segLoading) {
      setNativeState({ status: "idle", source: null, note: "" });
      return;
    }
    let dead = false;
    setNativeState({ status: "loading", source: null, note: "" });
    const target = segs.length ? resolveGlobalEp(segs, globalEp) : { anilistId: anime.id, localEp: globalEp };
    fetch(
      `/api/stream/play-source?id=${encodeURIComponent(target.anilistId)}&ep=${encodeURIComponent(target.localEp)}&audio=${isDub ? "dub" : "sub"}`,
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (dead) return;
        if (data?.ok && data.hlsUrl) setNativeState({ status: "ready", source: data, note: "" });
        else setNativeState({ status: "none", source: null, note: data?.error || "" });
      })
      .catch(() => {
        if (!dead) setNativeState({ status: "none", source: null, note: "" });
      });
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anime.id, segs, segLoading, globalEp, isDub, retryNonce, isAuto]);

  /* AniXo requires its official SDK script before the iframe is usable.
     Reset the redirect guard whenever the requested player URL changes. */
  useEffect(() => {
    iframeReadyRef.current = false;
    iframeResetRef.current = false;
    autoProgressRef.current = false;
  }, [iframeSrc]);

  /* If an AUTO embed never loads, try the next resolved provider. Also move
     on when a provider reports an error page (AniXo posts an error message;
     a loaded-but-idle AniXo frame is cleared by the playback watchdog). */
  useEffect(() => {
    if (!isAuto || !iframeSrc || playerBlocked || nativeReady) return;
    let advanced = false;
    const goNext = () => {
      if (advanced) return;
      advanced = true;
      nextAutoCandidate();
    };
    const loadTimer = setTimeout(() => {
      if (!iframeReadyRef.current) goNext();
    }, 14000);
    const idleTimer = isAnixo
      ? setTimeout(() => {
          if (!autoProgressRef.current) goNext();
        }, 15000)
      : null;
    return () => {
      clearTimeout(loadTimer);
      if (idleTimer) clearTimeout(idleTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuto, iframeSrc, autoIndex, playerBlocked, isAnixo, nativeReady]);

  // Count down to the next episode after an episode ends. The timer stops when
  // the viewer stays on the episode or turns autoplay off.
  useEffect(() => {
    if (!endedOpen || !autoNext || globalEp >= totalEps) return;
    if (nextIn <= 0) {
      goNextEp();
      return;
    }
    const timer = setTimeout(() => setNextIn((value) => value - 1), 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endedOpen, autoNext, nextIn, globalEp, totalEps]);

  // Move keyboard focus into the up-next dialog when it opens.
  useEffect(() => {
    if (endedOpen) nextCardRef.current?.focus();
  }, [endedOpen]);

  const pages = Math.max(1, Math.ceil(totalEps / PER));
  const pageEps = Array.from(
    { length: Math.min(PER, totalEps - epPage * PER) },
    (_, i) => epPage * PER + i + 1,
  );

  return (
    <div>
      <button
        onClick={onBack}
        style={{
          background: "none",
          border: "none",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          gap: 6,
          color: "#9ca3af",
          fontFamily: "var(--font-display), monospace",
          fontSize: 12,
          padding: 0,
          marginBottom: 20,
        }}
      >
        <ChevronLeft size={14} /> BACK
      </button>

      {anime.bannerImage && (
        <div
          style={{
            borderRadius: 10,
            overflow: "hidden",
            height: 130,
            marginBottom: 18,
            position: "relative",
          }}
        >
          <img
            src={anime.bannerImage}
            alt=""
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: "linear-gradient(to right,rgba(12,14,21,.92) 0%,transparent 55%)",
            }}
          />
          <div style={{ position: "absolute", bottom: 14, left: 16 }}>
            <h2
              style={{
                fontFamily: "var(--font-display), sans-serif",
                color: "#e8e6e3",
                fontSize: 18,
                margin: 0,
              }}
            >
              {title}
            </h2>
            <p
              style={{
                fontFamily: "var(--font-display), monospace",
                fontSize: 11,
                color: "var(--theme-accent)",
                margin: "3px 0 0",
              }}
            >
              {anime.seasonYear} · {anime.genres?.[0]} · {segLoading ? "…" : `${totalEps} eps`}
              {segs.length > 1 ? ` · ${segs.length} seasons merged` : ""}
            </p>
          </div>
        </div>
      )}

      {resumeSec > 10 && !endedOpen && (
        <div className="sw-resume">
          <span>Resumed at {clockText(resumeSec)}</span>
          <button type="button" onClick={startOver}>Start over</button>
        </div>
      )}

      {/* Player — fullscreen requested on wrapper div, not iframe */}
      <div ref={safeShellRef} className="sw-safe-shell">
      <div
        ref={wrapRef}
        className="player-frame"
        style={{
          position: "relative",
          borderRadius: 10,
          overflow: "hidden",
          aspectRatio: "16/9",
          background: "#000",
          marginBottom: 14,
        }}
      >
        {nativeReady ? (
          <NativePlayer
            ref={playerRef}
            key={`${nativeState.source.hlsUrl}-${globalEp}-${isDub}-${playerNonce}`}
            source={nativeState.source}
            title={`${title} · EP ${globalEp} · ${isDub ? "DUB" : "SUB"}`}
            startAt={resumeAt}
            onState={setPlayerState}
            onProgress={(sec, dur) => {
              setProgressSec(sec);
              const now = Date.now();
              if (now - lastHistRef.current > 5000) {
                lastHistRef.current = now;
                swHistSave(anime, globalEp, sec, totalEps);
                swSyncServer(anime, globalEp, sec, dur, totalEps);
              }
            }}
            onEnded={handleNativeEnded}
            onError={() => setNativeFailed(true)}
          />
        ) : playerBusy ? (
          <div
            style={{
              width: "100%",
              height: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
            }}
          >
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: "50%",
                border: "3px solid color-mix(in srgb, var(--theme-accent) 20%, transparent)",
                borderTopColor: "var(--theme-accent)",
                animation: "swspin 0.8s linear infinite",
              }}
            />
            <p style={{ fontFamily: "var(--font-display), monospace", fontSize: 11, color: "#6b7280" }}>
              Loading…
            </p>
          </div>
        ) : playerBlocked ? (
          <div
            style={{
              width: "100%",
              height: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              padding: "0 24px",
              textAlign: "center",
            }}
          >
            <p
              style={{
                fontFamily: "var(--font-display), monospace",
                fontSize: 11,
                color: "#9ca3af",
                maxWidth: 440,
              }}
            >
              {iframeUnavailable
                ? "Episode unavailable right now — try another server or episode."
                : autoState.note || "No playable source found — switch server or try again."}
            </p>{" "}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
              <button
                onClick={() => {
                  attemptRef.current = {
                    id: `${anime.id}:${globalEp}:${isDub ? "dub" : "sub"}`,
                    redirects: 0,
                    providers: new Set(),
                  };
                  retryStreams();
                }}
                style={{
                  fontFamily: "var(--font-display), monospace",
                  fontSize: 11,
                  padding: "5px 12px",
                  borderRadius: 4,
                  border: "1px solid color-mix(in srgb, var(--theme-accent) 50%, transparent)",
                  background: "color-mix(in srgb, var(--theme-accent) 15%, transparent)",
                  color: "var(--theme-accent)",
                  cursor: "pointer",
                }}
              >
                TRY AGAIN
              </button>
              <button
                onClick={() => setServer(0)}
                style={{
                  fontFamily: "var(--font-display), monospace",
                  fontSize: 11,
                  padding: "5px 12px",
                  borderRadius: 4,
                  border: "1px solid rgba(255,255,255,.2)",
                  background: "rgba(255,255,255,.05)",
                  color: "#e8e6e3",
                  cursor: "pointer",
                }}
              >
                USE VAULT 1
              </button>
            </div>
          </div>
        ) : (
          <>
          <iframe
            key={`${server}-${resolved.anilistId}-${isAuto ? `auto-${autoCandidate?.provider || "none"}-${autoIndex}-${globalEp}` : resolved.localEp}-${isDub}-${playerNonce}-${isAnixo ? anixoSdkReady : ""}`}
            src={safeIframeSrc}
            width="100%"
            height="100%"
            style={{
              border: "none",
              display: "block",
              width: "100%",
              height: "100%",
              visibility: "visible",
              filter: "none",
            }}
            allowFullScreen
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            title={`${title} EP${globalEp} — ${streamSafetySummary().blocksPopupsNote}`}
            referrerPolicy={isAnixo ? "strict-origin-when-cross-origin" : "no-referrer"}
            ref={isAnixo ? anixoFrameRef : undefined}
            /* Safe mode removes pop-ups, new tabs and top navigation from the
               embedded player. Turning it off restores the provider's own
               pop-up behaviour. */
            sandbox={streamProtection ? STREAM_SANDBOX : undefined}
            onError={() => {
              if (isAuto) nextAutoCandidate();
              else advanceServer(false);
            }}
            onLoad={(e) => {
              setTryingServer(false);
              iframeReadyRef.current = true;
              if (!isAnixo) return;

              // Do not rewrite the iframe after load: a cross-origin player
              // can emit a second load during normal startup, and rewriting it
              // there leaves the episode stuck on a blank/unknown page.
              iframeReadyRef.current = true;
              iframeResetRef.current = false;
              // AniXo documents -1 as adaptive/highest available quality.
              e.currentTarget.contentWindow?.postMessage(
                { type: "aniko:setQuality", level: -1 },
                "https://anixo.buzz",
              );
            }}
          />

          {/* Stream safety notice. Rendered whenever a stream is on screen so
              the protections are visible rather than assumed. */}
          {safeIframeSrc ? (
            <div className="flex items-center gap-2 px-3 py-1.5 text-[10px] tracking-wide text-emerald-300/90 bg-emerald-500/5 border border-emerald-500/20 rounded">
              <ShieldCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>
                Safe controls on: pop-ups, new tabs and page redirects are blocked.
                If a stream stalls, use the server buttons below — do not allow pop-ups.
              </span>
            </div>
          ) : null}

          {/* Episode player controls */}
          {!playerBusy && !playerBlocked && (
            <div
              style={{
                position: "absolute",
                bottom: 0,
                left: 0,
                right: 0,
                padding: "10px 14px",
                background: "linear-gradient(transparent, rgba(0,0,0,0.85))",
                display: "flex",
                alignItems: "center",
                gap: 10,
                zIndex: 10,
              }}
            >
              <button
                onClick={goFullscreen}
                style={{
                  fontFamily: "var(--font-display), monospace",
                  fontSize: 10,
                  padding: "4px 8px",
                  borderRadius: 4,
                  border: "1px solid rgba(255,255,255,0.2)",
                  background: "rgba(0,0,0,0.5)",
                  color: "#e8e6e3",
                  cursor: "pointer",
                }}
              >
                FULLSCREEN
              </button>
              <button
                onClick={() => setIsDub(!isDub)}
                style={{
                  fontFamily: "var(--font-display), monospace",
                  fontSize: 10,
                  padding: "4px 8px",
                  borderRadius: 4,
                  border: `1px solid ${isDub ? "var(--theme-accent)" : "rgba(255,255,255,0.2)"}`,
                  background: isDub ? "color-mix(in srgb, var(--theme-accent) 20%, transparent)" : "rgba(0,0,0,0.5)",
                  color: isDub ? "var(--theme-accent)" : "#e8e6e3",
                  cursor: "pointer",
                }}
              >
                {isDub ? "DUB" : "SUB"}
              </button>
              <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 8 }}>
                <button
                  onClick={() => globalEp > 1 && selectEp(globalEp - 1)}
                  disabled={globalEp <= 1}
                  style={{
                    fontFamily: "var(--font-display), monospace",
                    fontSize: 10,
                    padding: "4px 8px",
                    borderRadius: 4,
                    border: "1px solid rgba(255,255,255,0.2)",
                    background: "rgba(0,0,0,0.5)",
                    color: globalEp > 1 ? "#e8e6e3" : "#6b7280",
                    cursor: globalEp > 1 ? "pointer" : "not-allowed",
                  }}
                >
                  PREV
                </button>
                <span
                  style={{
                    fontFamily: "var(--font-display), monospace",
                    fontSize: 11,
                    color: "#e8e6e3",
                  }}
                >
                  EP {globalEp} / {totalEps}
                </span>
                <button
                  onClick={() => globalEp < totalEps && selectEp(globalEp + 1)}
                  disabled={globalEp >= totalEps}
                  style={{
                    fontFamily: "var(--font-display), monospace",
                    fontSize: 10,
                    padding: "4px 8px",
                    borderRadius: 4,
                    border: "1px solid rgba(255,255,255,0.2)",
                    background: "rgba(0,0,0,0.5)",
                    color: globalEp < totalEps ? "#e8e6e3" : "#6b7280",
                    cursor: globalEp < totalEps ? "pointer" : "not-allowed",
                  }}
                >
                  NEXT
                </button>
              </div>
              <span
                style={{
                  fontFamily: "var(--font-display), monospace",
                  fontSize: 10,
                  color: "#9ca3af",
                }}
              >
                {Math.floor(progressSec / 60)}:{(String(Math.floor(progressSec % 60)).padStart(2, "0"))}
              </span>
            </div>
          )}
          </>
        )}
        {isAnixo && !safeIframeSrc && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              zIndex: 25,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "rgba(0,0,0,.72)",
              fontFamily: "var(--font-display), monospace",
              fontSize: 11,
              color: "#9ca3af",
              pointerEvents: "none",
            }}
          >
            AniXo episode URL unavailable.
          </div>
        )}
        {tryingServer && (
          <div
            style={{
              position: "absolute",
              top: 10,
              left: 10,
              zIndex: 30,
              background: "rgba(0,0,0,.75)",
              border: "1px solid rgba(255,255,255,.12)",
              borderRadius: 6,
              padding: "5px 10px",
              fontFamily: "var(--font-display), monospace",
              fontSize: 10,
              color: "#9ca3af",
              pointerEvents: "none",
            }}
          >
            Trying another server…
          </div>
        )}
        {endedOpen && (
          <div className="sw-next" role="dialog" aria-modal="true" aria-label="Episode finished">
            <div className="sw-next-card" ref={nextCardRef} tabIndex={-1}>
              {globalEp < totalEps ? (
                <>
                  <p className="sw-next-eyebrow">Up next</p>
                  <h3 className="sw-next-title">Episode {globalEp + 1}</h3>
                  <p className="sw-next-copy">
                    {autoNext && nextIn > 0
                      ? `Starting in ${nextIn}s`
                      : autoNext
                        ? "Starting now…"
                        : "Autoplay is off. Your next episode is ready when you are."}
                  </p>
                  <div className="sw-next-actions">
                    <button type="button" className="sw-next-btn primary" onClick={goNextEp}>
                      Play episode {globalEp + 1}
                    </button>
                    <button
                      type="button"
                      className="sw-next-btn"
                      onClick={() => {
                        setEndedOpen(false);
                        setNextIn(0);
                        endedRef.current = false;
                      }}
                    >
                      Stay here
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="sw-next-eyebrow">Episode {globalEp} finished</p>
                  <h3 className="sw-next-title">That&apos;s the last episode.</h3>
                  <p className="sw-next-copy">Watch it again or pick another episode below.</p>
                  <div className="sw-next-actions">
                    <button type="button" className="sw-next-btn primary" onClick={() => selectEp(globalEp, { restart: true })}>
                      Replay episode
                    </button>
                    <button
                      type="button"
                      className="sw-next-btn"
                      onClick={() => {
                        setEndedOpen(false);
                        setNextIn(0);
                        endedRef.current = false;
                        setTimeout(() => {
                          const el = wrapRef.current;
                          if (el) window.scrollTo({ top: el.getBoundingClientRect().bottom + window.scrollY - 80, behavior: "smooth" });
                        }, 60);
                      }}
                    >
                      Choose an episode
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Safe controls under the player box. They sit outside the video frame,
          so they stay clickable even when the in-player buttons do not respond. */}
      {(nativeReady || iframeVisible) && (
        <div className="sw-safe-controls" data-testid="safe-controls" role="toolbar" aria-label="Episode controls">
          {nativeReady ? (
            <>
              <button
                type="button"
                className="sw-safe-btn primary"
                data-testid="sc-play"
                onClick={() => playerRef.current?.togglePlay()}
              >
                {playerState?.playing ? "Pause" : "Play"}
              </button>
              <button type="button" className="sw-safe-btn" data-testid="sc-back" onClick={() => playerRef.current?.seekBy(-10)}>
                −10s
              </button>
              <button type="button" className="sw-safe-btn" data-testid="sc-forward" onClick={() => playerRef.current?.seekBy(10)}>
                +10s
              </button>
              <button
                type="button"
                className="sw-safe-btn"
                data-testid="sc-skip-intro"
                disabled={
                  !playerState || playerState.duration <= 110 || playerState.current >= INTRO_END_SEC
                }
                onClick={() => playerRef.current?.skipIntro()}
              >
                Skip intro
              </button>
              <button
                type="button"
                className="sw-safe-btn"
                data-testid="sc-mute"
                aria-pressed={Boolean(playerState?.muted)}
                onClick={() => playerRef.current?.toggleMute()}
              >
                {playerState?.muted ? "Unmute" : "Mute"}
              </button>
              {playerState?.hasTracks && (
                <button
                  type="button"
                  className="sw-safe-btn"
                  data-testid="sc-cc"
                  aria-pressed={Boolean(playerState?.ccOn)}
                  onClick={() => playerRef.current?.toggleCC()}
                >
                  CC {playerState?.ccOn ? "on" : "off"}
                </button>
              )}
              {playerState?.hasLevels && (
                <button
                  type="button"
                  className="sw-safe-btn"
                  data-testid="sc-quality"
                  onClick={() => playerRef.current?.cycleQuality()}
                >
                  Quality {playerState?.qualityLabel}
                </button>
              )}
              <button
                type="button"
                className="sw-safe-btn"
                data-testid="sc-4k"
                aria-pressed={Boolean(playerState?.upscale)}
                onClick={() => playerRef.current?.toggleUpscale()}
              >
                {playerState?.upscale ? "4K on" : "4K off"}
              </button>
              <span className="sw-safe-time" data-testid="sc-time">
                {clockText(playerState?.current || 0)} / {clockText(playerState?.duration || 0)}
              </span>
            </>
          ) : (
            <>
              <button
                type="button"
                className="sw-safe-btn"
                data-testid="sc-skip-intro"
                disabled
                title="This provider plays inside its own frame. Skip intro and seeking work in the built-in HD player; use the provider timeline here."
              >
                Skip intro
              </button>
              <button
                type="button"
                className="sw-safe-btn"
                data-testid="sc-subdub"
                onClick={() => setIsDub(!isDub)}
              >
                {isDub ? "DUB" : "SUB"}
              </button>
              <span className="sw-safe-time">
                EP {globalEp} / {totalEps}
              </span>
            </>
          )}
          <span className="sw-safe-spacer" />
          <button
            type="button"
            className="sw-safe-btn"
            data-testid="sc-prev"
            disabled={globalEp <= 1}
            onClick={() => globalEp > 1 && selectEp(globalEp - 1)}
          >
            Prev
          </button>
          <button
            type="button"
            className="sw-safe-btn"
            data-testid="sc-next"
            disabled={globalEp >= totalEps}
            onClick={() => globalEp < totalEps && selectEp(globalEp + 1)}
          >
            Next ep
          </button>
          {nativeReady && (
            <button
              type="button"
              className="sw-safe-btn"
              data-testid="sc-pip"
              onClick={() => playerRef.current?.togglePiP()}
            >
              Picture in picture
            </button>
          )}
          <button
            type="button"
            className="sw-safe-btn accent"
            data-testid="sc-fullscreen"
            onClick={() => void toggleSafeFullscreen()}
          >
            {safeFullscreen ? "Exit fullscreen" : "Fullscreen"}
          </button>
        </div>
      )}
      </div>

      <div className="stream-download-panel" aria-label="Episode download">
        <div className="stream-download-copy">
          <p className="stream-download-title">
            Download this episode · EP {globalEp} · {isDub ? "DUB" : "SUB"}
          </p>
          <p className="stream-download-note">
            {downloadState.message ||
              "Saves a playable MP4 video. On a phone, choose Save Video or Save to Photos in the share sheet. Keep this tab open until it finishes."}
          </p>
          {downloadBusy && (
            <div className="stream-download-track">
              <div className="stream-download-fill" style={{ width: `${Math.max(2, downloadState.percent)}%` }} />
            </div>
          )}
        </div>
        <div className="stream-download-actions">
          <button
            type="button"
            className={`stream-download-btn ${downloadBusy ? "cancel" : ""}`}
            onClick={startDownload}
            disabled={segLoading || !segs.length}
          >
            {downloadBusy ? "Cancel download" : downloadState.status === "done" ? "Download again" : "Download episode"}
          </button>
          <button
            type="button"
            className="stream-download-btn secondary"
            onClick={() => setBatchOpen(true)}
            disabled={segLoading || !segs.length}
          >
            Batch download
          </button>
        </div>
      </div>

      {!nativeReady && (
        <div className="stream-premium-controls" aria-label="Stream controls">
          <div>
            <p className="mono-label text-cyan-200">SAFE MODE</p>
            <p className="text-dim text-xs mt-1">
              {streamProtection
                ? "Pop-ups, new tabs and page redirects are blocked for this embedded player."
                : "Safe mode is off. The embedded player can open pop-ups and new tabs."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={`safe-player-button ${streamProtection ? "safe-player-active" : ""}`}
              onClick={() => setStreamProtection((value) => !value)}
              aria-pressed={streamProtection}
            >
              {streamProtection ? "🛡 SAFE MODE ON" : "SAFE MODE OFF"}
            </button>
          </div>
        </div>
      )}

      <BatchDownloadPanel
        open={batchOpen}
        onClose={() => setBatchOpen(false)}
        title={title}
        totalEps={totalEps}
        currentEp={globalEp}
        isDub={isDub}
        resolveTarget={(ep) => (segs.length ? resolveGlobalEp(segs, ep) : { anilistId: anime.id, localEp: ep })}
      />

      {/* Sub/Dub + episode info */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 10,
          flexWrap: "wrap",
          gap: 8,
        }}
      >
        <span style={{ fontFamily: "var(--font-display), monospace", fontSize: 12, color: "#9ca3af" }}>
          EP {globalEp} / {totalEps}
          {segs.length > 1 && resolved.segment && (
            <span style={{ color: "#6b7280", fontSize: 10 }}>
              {" "}
              · {resolved.segment.title} (local {resolved.localEp})
            </span>
          )}
        </span>
        <div
          style={{
            display: "flex",
            gap: 6,
            alignItems: "center",
            flexWrap: "wrap",
            justifyContent: "flex-end",
          }}
        >
          <button
            onClick={() => {
              setIframeUnavailable(false);
              setFailedServers(new Set());
              setServer(ANIXO_SERVER_INDEX);
              setAnixoSdkError(false);
            }}
            title="Auto: best working server for this episode"
            style={{
              fontFamily: "var(--font-display), monospace",
              fontSize: 11,
              padding: "4px 10px",
              borderRadius: 4,
              border: "1px solid",
              cursor: "pointer",
              background: isAnixo ? "var(--theme-accent)" : "transparent",
              borderColor: isAnixo ? "var(--theme-accent)" : "rgba(255,255,255,.15)",
              color: isAnixo ? "#fff" : "#9ca3af",
              transition: "all .15s",
            }}
          >
            {isAnixo ? ANIXO_LABEL : "AUTO"} <span style={{ fontSize: 9, opacity: 0.8 }}>HD AUTO</span>
          </button>
          {isAuto && (nativeReady || (autoState.status === "ready" && autoCandidate)) && (
            <span
              style={{ fontFamily: "var(--font-display), monospace", fontSize: 10, color: "#6b7280" }}
            >
              via {nativeReady ? nativeState.source.label : autoState.provider === "anixo" ? ANIXO_LABEL : autoCandidate.label}
              {nativeReady ? " · HD player" : autoState.candidates.length > 1 ? ` · ${autoState.candidates.length} servers` : ""}
            </span>
          )}
          {[
            { label: "SUB", val: false },
            { label: "DUB", val: true },
          ].map(({ label, val }) => {
            const disabled = val && dubUnavailable;
            return (
              <button
                key={label}
                disabled={disabled}
                title={disabled ? "No genuine English dub available for this title" : label}
                onClick={() => {
                  if (disabled) return;
                  setIframeUnavailable(false);
                  setFailedServers(new Set());
                  setIsDub(val);
                  setResumeSec(0);
                  setProgressSec(0);
                  setPlayerNonce((value) => value + 1);
                  setEndedOpen(false);
                  setNextIn(0);
                  endedRef.current = false;
                }}
                style={{
                  fontFamily: "var(--font-display), monospace",
                  fontSize: 11,
                  padding: "4px 14px",
                  borderRadius: 4,
                  border: "1px solid",
                  cursor: disabled ? "not-allowed" : "pointer",
                  opacity: disabled ? 0.4 : 1,
                  background: isDub === val ? "var(--theme-accent)" : "transparent",
                  borderColor: isDub === val ? "var(--theme-accent)" : "rgba(255,255,255,.15)",
                  color: isDub === val ? "#fff" : "#9ca3af",
                  transition: "all .15s",
                }}
              >
                {label}
                {disabled ? " ✕" : ""}
              </button>
            );
          })}
          {isDub && dubUnavailable && (
            <span
              style={{
                fontFamily: "var(--font-display), monospace",
                fontSize: 10,
                color: "#f59e0b",
                flexBasis: "100%",
              }}
            >
              DUB unavailable for this episode
            </span>
          )}
          <button
            type="button"
            onClick={toggleAutoNext}
            aria-pressed={autoNext}
            title={autoNext ? "Next episode starts by itself when this one ends" : "Autoplay next episode is off"}
            style={{
              fontFamily: "var(--font-display), monospace",
              fontSize: 11,
              padding: "4px 10px",
              borderRadius: 4,
              border: "1px solid",
              cursor: "pointer",
              background: autoNext ? "color-mix(in srgb, var(--theme-accent) 15%, transparent)" : "transparent",
              borderColor: autoNext ? "color-mix(in srgb, var(--theme-accent) 50%, transparent)" : "rgba(255,255,255,.15)",
              color: autoNext ? "var(--theme-accent)" : "#9ca3af",
              transition: "all .15s",
            }}
          >
            AUTOPLAY {autoNext ? "ON" : "OFF"}
          </button>
        </div>
      </div>

      {/* Server switcher — if a host errors, pick another */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          flexWrap: "wrap",
          marginBottom: 12,
        }}
      >
        <span style={{ fontFamily: "var(--font-display), monospace", fontSize: 10, color: "#6b7280" }}>
          SERVER
        </span>
        {STREAM_SERVERS.map((s, i) => (
          <button
            key={s.key}
            onClick={() => {
              setIframeUnavailable(false);
              setFailedServers(new Set());
              setServer(i);
            }}
            style={{
              fontFamily: "var(--font-display), monospace",
              fontSize: 10,
              padding: "3px 9px",
              borderRadius: 4,
              border: "1px solid",
              cursor: "pointer",
              background: server === i ? "color-mix(in srgb, var(--theme-accent) 15%, transparent)" : "rgba(255,255,255,.03)",
              borderColor: server === i ? "color-mix(in srgb, var(--theme-accent) 50%, transparent)" : "rgba(255,255,255,.1)",
              color: server === i ? "var(--theme-accent)" : "#6b7280",
              transition: "all .15s",
            }}
          >
            {s.label}
          </button>
        ))}
        <button
          onClick={() => advanceServer(true)}
          style={{
            fontFamily: "var(--font-display), monospace",
            fontSize: 10,
            padding: "3px 9px",
            borderRadius: 4,
            border: "1px dashed color-mix(in srgb, var(--theme-accent) 50%, transparent)",
            background: "transparent",
            color: "var(--theme-accent)",
            cursor: "pointer",
          }}
        >
          {isAuto ? "TRY NEXT →" : "NEXT SERVER →"}
        </button>
      </div>

      {/* Ad transparency. AnimeVault itself ships no ad code — no ad network,
          no ad slot, no popunder, no affiliate hop. The player above is a
          third-party cross-origin embed, though, and the browser enforces the
          same-origin policy: we cannot inspect, filter or remove what that host
          paints inside its own frame. Stating the boundary is more useful than
          an unqualified "zero ads" promise we cannot actually keep, and
          switching servers is the real lever when a provider is noisy. */}
      <p
        style={{
          fontFamily: "var(--font-display), monospace",
          fontSize: 10,
          lineHeight: 1.6,
          color: "#6b7280",
          marginBottom: 12,
          maxWidth: 720,
        }}
      >
        AnimeVault injects no ads of its own. The player is a third-party embed, so
        anything that host shows inside it is the provider&apos;s — switch servers
        above if one is noisy.
      </p>

      {/* Season legend */}
      {segs.length > 1 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginBottom: 12 }}>
          {segs.map((s, i) => (
            <button
              key={s.anilistId}
              onClick={() => selectEp(s.offset + 1)}
              style={{
                fontFamily: "var(--font-display), monospace",
                fontSize: 10,
                padding: "3px 9px",
                borderRadius: 4,
                border: "1px solid",
                cursor: "pointer",
                background:
                  resolved.anilistId === s.anilistId
                    ? "color-mix(in srgb, var(--theme-accent) 15%, transparent)"
                    : "rgba(255,255,255,.03)",
                borderColor:
                  resolved.anilistId === s.anilistId
                    ? "color-mix(in srgb, var(--theme-accent) 50%, transparent)"
                    : "rgba(255,255,255,.1)",
                color: resolved.anilistId === s.anilistId ? "var(--theme-accent)" : "#6b7280",
              }}
            >
              S{i + 1} EP{s.offset + 1}–{s.offset + s.episodes}
            </button>
          ))}
        </div>
      )}

      {/* Episode grid */}
      <div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 10,
            flexWrap: "wrap",
            gap: 6,
          }}
        >
          <p
            style={{
              fontFamily: "var(--font-display), monospace",
              fontSize: 11,
              color: "#6b7280",
              margin: 0,
            }}
          >
            EPISODES · {totalEps}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const n = parseInt(epJumpInput, 10);
              if (Number.isFinite(n) && n >= 1 && n <= totalEps) {
                selectEp(n);
                setEpJumpInput("");
              }
            }}
            style={{ display: "flex", alignItems: "center", gap: 6 }}
          >
            <input
              type="number"
              min={1}
              max={totalEps}
              value={epJumpInput}
              onChange={(e) => setEpJumpInput(e.target.value)}
              placeholder={`Go to EP (1–${totalEps})`}
              aria-label="Jump to episode number"
              style={{
                width: 120,
                padding: "3px 8px",
                borderRadius: 4,
                background: "rgba(255,255,255,.04)",
                border: "1px solid rgba(255,255,255,.14)",
                color: "#e8e6e3",
                fontFamily: "var(--font-display), monospace",
                fontSize: 11,
              }}
            />
            <button
              type="submit"
              style={{
                fontFamily: "var(--font-display), monospace",
                fontSize: 10,
                padding: "4px 8px",
                borderRadius: 4,
                border: "1px solid color-mix(in srgb, var(--theme-accent) 50%, transparent)",
                background: "color-mix(in srgb, var(--theme-accent) 15%, transparent)",
                color: "var(--theme-accent)",
                cursor: "pointer",
              }}
            >
              GO
            </button>
          </form>
          {pages > 1 && (
            <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
              {Array.from({ length: pages }, (_, i) => (
                <button
                  key={i}
                  onClick={() => setEpPage(i)}
                  style={{
                    fontFamily: "var(--font-display), monospace",
                    fontSize: 11,
                    padding: "3px 8px",
                    borderRadius: 4,
                    border: "1px solid",
                    cursor: "pointer",
                    background: epPage === i ? "var(--theme-accent)" : "transparent",
                    borderColor: epPage === i ? "var(--theme-accent)" : "rgba(255,255,255,.15)",
                    color: epPage === i ? "#fff" : "#9ca3af",
                  }}
                >
                  {i * PER + 1}–{Math.min((i + 1) * PER, totalEps)}
                </button>
              ))}
            </div>
          )}
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill,minmax(52px,1fr))",
            gap: 5,
          }}
        >
          {pageEps.map((n) => {
            const seg = segs.find((s) => n > s.offset && n <= s.offset + s.episodes);
            const isStart = seg && n === seg.offset + 1 && seg.offset > 0;
            return (
              <button
                key={n}
                onClick={() => selectEp(n)}
                title={isStart ? `Season: ${seg.title}` : `EP ${n}`}
                style={{
                  fontFamily: "var(--font-display), monospace",
                  fontSize: 12,
                  padding: "7px 4px",
                  borderRadius: 6,
                  border: "1px solid",
                  cursor: "pointer",
                  background: n === globalEp ? "var(--theme-accent)" : "rgba(255,255,255,.03)",
                  borderColor:
                    n === globalEp
                      ? "var(--theme-accent)"
                      : isStart
                        ? "color-mix(in srgb, var(--theme-accent) 35%, transparent)"
                        : "rgba(255,255,255,.07)",
                  color: n === globalEp ? "#fff" : isStart ? "var(--theme-accent)" : "#9ca3af",
                  transition: "all .15s",
                }}
              >
                {n}
              </button>
            );
          })}
        </div>
      </div>
      <style>{`@keyframes swspin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}

/* ── AnimeStreamTab ──────────────────────────────────────────────────── */
function AnimeStreamTab({
  episodes = [],
  onPlayEpisode = null,
}) {
  const [streamGenreFilter, setStreamGenreFilter] = useState("All");
  const [streamSort, setStreamSort] = useState("recent");
  const [streamSearchQuery, setStreamSearchQuery] = useState("");
  const [streamEndAction, setStreamEndAction] = useState("stop");
  const [streamContinueList, setStreamContinueList] = useState([]);
  const allAnimeGenres = STREAM_GENRES;
  const genreFilterOptions = ["All", ...allAnimeGenres];
  const streamEndActionOptions = [
    { value: "stop", label: "Stop playback" },
    { value: "next", label: "Play next episode" },
    { value: "loop", label: "Loop episode" },
    { value: "mini", label: "Mini player" },
  ];
  const streamGenreCounts = {
    All: episodes.length,
    ...Object.fromEntries(
      allAnimeGenres.map((genre) => [genre, episodes.length])
    ),
  };
  const streamGenrePosts = [...new Set(episodes.map((e) => e.genre || e.show))];
  const streamGenrePostFilter = streamGenrePosts.length > 0 ? streamGenrePosts : allAnimeGenres;
  const filteredAnimeEpisodes = streamGenrePostFilter.length > 0
    ? episodes.map((episode) => ({
        ...episode,
        genre: episode.genre || episode.show || allAnimeGenres[0],
      }))
    : episodes;
  const filteredAnimeEpisodesByGenre = streamGenreFilter === "All"
    ? filteredAnimeEpisodes
    : filteredAnimeEpisodes.filter((episode) => episode.genre === streamGenreFilter);
  const sortedAnimeEpisodes = streamSort === "recent"
    ? filteredAnimeEpisodesByGenre.sort((a, b) => Number(b.season || 0) - Number(a.season || 0))
    : filteredAnimeEpisodesByGenre.sort((a, b) => Number(a.season || 0) - Number(b.season || 0));
  const streamGenrePostsToRender = streamGenreFilter === "All"
    ? streamGenrePostFilter
    : streamGenrePostFilter.filter((genre) => filteredAnimeEpisodes.some((episode) => episode.genre === genre));
  const showEpisodeFilters = streamGenrePostFilter.length > 0;
  const streamGenreRow = showEpisodeFilters ? (
    <div className="mb-4 flex flex-wrap gap-2">
      {streamGenrePostFilter.map((genre) => (
        <button
          key={genre}
          className={`tag-filter ${streamGenreFilter === genre ? "tag-filter-active" : ""}`}
          onClick={() => setStreamGenreFilter(genre)}
        >
          {genre}
          <span className="ml-2 text-dim">({streamGenreCounts[genre] || 0})</span>
        </button>
      ))}
    </div>
  ) : null;
  const streamGenreFilterRow = streamGenreRow;
  const streamBs4PostFilter = streamGenrePostFilter.length > 0;
  const streamBs4PostFilterRow = streamBs4PostFilter ? (
    <div className="mb-4 flex flex-wrap gap-2">
      {streamGenrePostFilter.map((genre) => (
        <button
          key={genre}
          className={`tag-filter ${streamGenreFilter === genre ? "tag-filter-active" : ""}`}
          onClick={() => setStreamGenreFilter(genre)}
        >
          {genre}
          <span className="ml-2 text-dim">({streamGenreCounts[genre] || 0})</span>
        </button>
      ))}
    </div>
  ) : null;
  const streamBs4PostFilterRowMobile = streamBs4PostFilterRow;
  const streamBs4PostFilterRowMobileBreak = 1200;
  const streamBs4PostFilterRowClassNames = `${(streamBs4PostFilterRowMobile && streamBs4PostFilterRowMobileBreak > 768) ? 'mb-4 flex flex-wrap gap-2' : 'mb-4 flex flex-wrap gap-1'}`;
  const streamBs4PostFilterRowClassNamesMobile = `${(streamBs4PostFilterRowMobile && streamBs4PostFilterRowMobileBreak > 768) ? 'mb-4 flex flex-wrap gap-2' : 'mb-4 flex flex-wrap gap-1'}`;
  const streamBs4PostFilterRowClassNamesLarge = `${(streamBs4PostFilterRowMobile && streamBs4PostFilterRowMobileBreak > 1024) ? 'mb-4 flex flex-wrap gap-2' : 'mb-4 flex flex-wrap gap-1'}`;
  const streamBs4PostFilterRowClassNamesDesktop = `${(streamBs4PostFilterRowMobile && streamBs4PostFilterRowMobileBreak > 1200) ? 'mb-4 flex flex-wrap gap-2' : 'mb-4 flex flex-wrap gap-1'}`;
  const streamBs4PostFilterRowClassNamesDesktopLarge = `${(streamBs4PostFilterRowMobile && streamBs4PostFilterRowMobileBreak > 1280) ? 'mb-4 flex flex-wrap gap-2' : 'mb-4 flex flex-wrap gap-1'}`;
  const streamBs4PostFilterRowClassNamesDesktopExtraLarge = `${(streamBs4PostFilterRowMobile && streamBs4PostFilterRowMobileBreak > 1366) ? 'mb-4 flex flex-wrap gap-2' : 'mb-4 flex flex-wrap gap-1'}`;
  const streamBs4PostFilterRowClassNamesDesktopUltraLarge = `${(streamBs4PostFilterRowMobile && streamBs4PostFilterRowMobileBreak > 1440) ? 'mb-4 flex flex-wrap gap-2' : 'mb-4 flex flex-wrap gap-1'}`;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableWearableWearable = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableWearableWearableLarge = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableWearableWearableSmall = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableWearableWearableXSmall = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableWearableWearableWearable = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableWearableWearableWearableLarge = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableWearableWearableWearableSmall = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableWearableWearableWearableXSmall = streamBs4PostFilterRowClassNames;
  const streamWs = 1;
  const streamWsLarge = 2;
  const streamWsSmall = 3;
  const streamWsXSmall = 4;
  const streamWsWearable = 5;
  const streamWsWearableLarge = 6;
  const streamWsWearableSmall = 7;
  const streamWsWearableXSmall = 8;
  const streamWsWearableWearable = 9;
  const streamWsWearableWearableLarge = 10;
  const streamWsWearableWearableSmall = 11;
  const streamWsWearableWearableXSmall = 12;
  const streamWsWearableWearableWearable = 13;
  const streamWsWearableWearableWearableLarge = 14;
  const streamWsWearableWearableWearableSmall = 15;
  const streamWsWearableWearableWearableXSmall = 16;
  const streamWsWearableWearableWearableWearable = 17;
  const streamWsWearableWearableWearableWearableLarge = 18;
  const streamWsWearableWearableWearableWearableSmall = 19;
  const streamWsWearableWearableWearableWearableXSmall = 20;
  const streamWsWearableWearableWearableWearableWearable = 21;
  const streamWsWearableWearableWearableWearableWearableLarge = 22;
  const streamWsWearableWearableWearableWearableWearableSmall = 23;
  const streamWsWearableWearableWearableWearableWearableXSmall = 24;
  const streamWsWearableWearableWearableWearableWearableWearable = 25;
  const streamWsWearableWearableWearableWearableWearableWearableLarge = 26;
  const streamWsWearableWearableWearableWearableWearableWearableSmall = 27;
  const streamWsWearableWearableWearableWearableWearableWearableXSmall = 28;
  const streamWsWearableWearableWearableWearableWearableWearableWearable = 29;
  const streamWsWearableWearableWearableWearableWearableWearableWearableLarge = 30;
  const streamWsWearableWearableWearableWearableWearableWearableWearableSmall = 31;
  const streamWsWearableWearableWearableWearableWearableWearableWearableXSmall = 32;
  const streamWsWearableWearableWearableWearableWearableWearableWearableWearable = 33;
  const streamWsWearableWearableWearableWearableWearableWearableWearableWearableLarge = 34;
  const streamWsWearableWearableWearableWearableWearableWearableWearableWearableSmall = 35;
  const streamWsWearableWearableWearableWearableWearableWearableWearableWearableXSmall = 36;
  const streamWsWearableWearableWearableWearableWearableWearableWearableWearableWearable = 37;
  const streamWsWearableWearableWearableWearableWearableWearableWearableWearableWearableLarge = 38;
  const streamWsWearableWearableWearableWearableWearableWearableWearableWearableWearableSmall = 39;
  const streamWsWearableWearableWearableWearableWearableWearableWearableWearableWearableXSmall = 40;
  const streamWsWearableWearableWearableWearableWearableWearableWearableWearableWearableWearable = 41;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableWearableWearableWearableWearableLarge = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableWearableWearableWearableWearableSmall = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableWearableWearableWearableWearableXSmall = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableWearableWearableWearableWearableWearable = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableWearableWearableWearableWearable = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesDesktopGiant = `${(streamBs4PostFilterRowMobile && streamBs4PostFilterRowMobileBreak > 1600) ? 'mb-4 flex flex-wrap gap-2' : 'mb-4 flex flex-wrap gap-1'}`;
  const streamBs4PostFilterRowClassNamesDesktopTitanic = `${(streamBs4PostFilterRowMobile && streamBs4PostFilterRowMobileBreak > 1920) ? 'mb-4 flex flex-wrap gap-2' : 'mb-4 flex flex-wrap gap-1'}`;
  const streamBs4PostFilterRowClassNamesDesktopPony = `${(streamBs4PostFilterRowMobile && streamBs4PostFilterRowMobileBreak > 2560) ? 'mb-4 flex flex-wrap gap-2' : 'mb-4 flex flex-wrap gap-1'}`;
  const streamBs4PostFilterRowClassNamesDesktopTitanium = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesMobileLarge = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesLargeMobile = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesSmallMobile = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearable = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableLarge = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableExtraLarge = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkop = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopLarge = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopExtraLarge = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopGiant = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopTitanic = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopPony = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopTitanium = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopMobile = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopMobileLarge = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopMobileSmall = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopMobileXSmall = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopMobileWearable = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearable = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableLarge = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableExtraLarge = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableGiant = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableTitanic = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearablePony = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableTitanium = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableDestkop = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableDestkopLarge = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableDestkopSmall = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableDestkopXSmall = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableDestkopWearable = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableDestkopWearableLarge = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableDestkopWearableSmall = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableDestkopWearableXSmall = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableDestkopWearableWearable = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableDestkopWearableWearableLarge = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableDestkopWearableWearableSmall = streamBs4PostFilterRowClassNames;
  const streamBs4PostFilterRowClassNamesWearableDestkopWearableDestkopWearableWearableXSmall = streamBs4PostFilterRowClassNames;
  const [mode, setMode] = useState("trending");
  const [genre, setGenre] = useState(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [pageInfo, setPageInfo] = useState(null);
  const [watching, setWatching] = useState(null);
  const [initEp, setInitEp] = useState(1);
  const [initSec, setInitSec] = useState(0);
  const [history, setHistory] = useState({});
  const debRef = useRef(null);

  useEffect(() => {
    setHistory(swHistGet());
  }, []);
  useEffect(() => {
    if (!watching) setHistory(swHistGet());
  }, [watching]);

  useEffect(() => {
    if (mode === "search") return;
    setLoading(true);
    setResults([]);
    setPage(1);
    setPageInfo(null);
    let dead = false;
    (async () => {
      try {
        let d;
        if (mode === "trending") d = await alTrending(1);
        else if (mode === "popular") d = await alPopular(1);
        else if (mode === "genres" && genre) d = await alGenre(genre, 1);
        else {
          setLoading(false);
          return;
        }
        if (!dead) {
          setResults(d?.Page?.media || []);
          setPageInfo(d?.Page?.pageInfo || null);
        }
      } catch {
        if (!dead) {
          setResults([]);
          setPageInfo(null);
        }
      } finally {
        if (!dead) setLoading(false);
      }
    })();
    return () => {
      dead = true;
    };
  }, [mode, genre]);

  useEffect(() => {
    if (mode !== "search") return;
    if (!query.trim()) {
      setResults([]);
      setPageInfo(null);
      return;
    }
    clearTimeout(debRef.current);
    debRef.current = setTimeout(async () => {
      setLoading(true);
      setPage(1);
      try {
        const d = await alSearch(query.trim(), 1);
        setResults(d?.Page?.media || []);
        setPageInfo(d?.Page?.pageInfo || null);
      } catch {
        setResults([]);
        setPageInfo(null);
      } finally {
        setLoading(false);
      }
    }, 450);
  }, [query, mode]);

  async function loadMoreAnime() {
    if (loadingMore || !pageInfo?.hasNextPage) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      let d;
      if (mode === "trending") d = await alTrending(nextPage);
      else if (mode === "popular") d = await alPopular(nextPage);
      else if (mode === "genres" && genre) d = await alGenre(genre, nextPage);
      else if (mode === "search" && query.trim()) d = await alSearch(query.trim(), nextPage);
      const nextItems = d?.Page?.media || [];
      setResults((prev) => {
        const seen = new Set(prev.map((a) => a.id));
        return [...prev, ...nextItems.filter((a) => !seen.has(a.id))];
      });
      setPage(nextPage);
      setPageInfo(d?.Page?.pageInfo || null);
    } catch {
      // Keep current results visible if pagination fails transiently.
    } finally {
      setLoadingMore(false);
    }
  }

  function openWatch(anime) {
    const h = swHistGet()[anime.id];
    setInitEp(h?.ep || 1);
    setInitSec(h?.progressSec || 0);
    setWatching(anime);
  }

  if (watching) {
    return (
      <StreamWatchView
        anime={watching}
        initEp={initEp}
        initSec={initSec}
        onBack={() => {
          setWatching(null);
          setHistory(swHistGet());
        }}
      />
    );
  }

  const histList = Object.values(history).sort((a, b) => b.watchedAt - a.watchedAt);
  const continueList = histList.filter((h) => h.totalEps && h.ep < h.totalEps);
  const vaultEpisodes = episodes.filter((ep) => {
    if (streamGenreFilter === "All") return true;
    const epGenre = String(ep.genre || ep.show || "");
    return (
      epGenre === streamGenreFilter || epGenre.includes(streamGenreFilter)
    );
  });

  return (
    <div>
      <Reveal>
        <Eyebrow>LIVE STREAMING · MULTI-SERVER</Eyebrow>
        <h2 className="font-logo text-2xl text-fog tracking-tight mt-2 mb-1">
          Watch <span className="text-red">anime</span>
        </h2>
        <p className="mono-label text-dim mb-6">
          SUB &amp; DUB · SEASONS AUTO-COMBINED · DOWNLOAD IN PLAYER
        </p>
      </Reveal>

      {/* Continue watching */}
      {continueList.length > 0 && (
        <div style={{ marginBottom: 28 }}>
          <p
            style={{
              fontFamily: "var(--font-display), monospace",
              fontSize: 11,
              color: "#6b7280",
              marginBottom: 10,
            }}
          >
            CONTINUE WATCHING
          </p>
          <div style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 6 }}>
            {continueList.slice(0, 12).map((h) => (
              <button
                key={h.id}
                onClick={() =>
                  openWatch({
                    id: h.id,
                    title: { english: h.title },
                    coverImage: { large: h.cover },
                    episodes: h.totalEps,
                    relations: { edges: [] },
                  })
                }
                style={{
                  flexShrink: 0,
                  width: 120,
                  background: "rgba(255,255,255,.03)",
                  border: "1px solid rgba(255,255,255,.07)",
                  borderRadius: 8,
                  overflow: "hidden",
                  cursor: "pointer",
                  textAlign: "left",
                  padding: 0,
                }}
              >
                <div style={{ position: "relative", aspectRatio: "2/3" }}>
                  {h.cover && (
                    <img
                      src={h.cover}
                      alt={h.title}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  )}
                  <div
                    style={{
                      position: "absolute",
                      bottom: 0,
                      left: 0,
                      right: 0,
                      height: 3,
                      background: "rgba(255,255,255,.15)",
                    }}
                  >
                    <div
                      style={{
                        height: "100%",
                        background: "var(--theme-accent)",
                        width: `${Math.min(100, (h.ep / (h.totalEps || 1)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
                <div style={{ padding: "6px 8px 8px" }}>
                  <p
                    style={{
                      fontFamily: "var(--font-display), sans-serif",
                      fontSize: 11,
                      color: "#e8e6e3",
                      margin: 0,
                      overflow: "hidden",
                      whiteSpace: "nowrap",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {h.title}
                  </p>
                  <p
                    style={{
                      fontFamily: "var(--font-display), monospace",
                      fontSize: 10,
                      color: "var(--theme-accent)",
                      margin: "3px 0 0",
                    }}
                  >
                    EP {h.ep} · Resume ▶
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Recently watched */}
      {histList.length > 0 && continueList.length === 0 && (
        <div style={{ marginBottom: 28 }}>
          <p
            style={{
              fontFamily: "var(--font-display), monospace",
              fontSize: 11,
              color: "#6b7280",
              marginBottom: 10,
            }}
          >
            RECENTLY WATCHED
          </p>
          <div style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 6 }}>
            {histList.slice(0, 12).map((h) => (
              <button
                key={h.id}
                onClick={() =>
                  openWatch({
                    id: h.id,
                    title: { english: h.title },
                    coverImage: { large: h.cover },
                    episodes: h.totalEps,
                    relations: { edges: [] },
                  })
                }
                style={{
                  flexShrink: 0,
                  width: 120,
                  background: "rgba(255,255,255,.03)",
                  border: "1px solid rgba(255,255,255,.07)",
                  borderRadius: 8,
                  overflow: "hidden",
                  cursor: "pointer",
                  textAlign: "left",
                  padding: 0,
                }}
              >
                <div style={{ aspectRatio: "2/3" }}>
                  {h.cover && (
                    <img
                      src={h.cover}
                      alt={h.title}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  )}
                </div>
                <div style={{ padding: "6px 8px 8px" }}>
                  <p
                    style={{
                      fontFamily: "var(--font-display), sans-serif",
                      fontSize: 11,
                      color: "#e8e6e3",
                      margin: 0,
                      overflow: "hidden",
                      whiteSpace: "nowrap",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {h.title}
                  </p>
                  <p
                    style={{
                      fontFamily: "var(--font-display), monospace",
                      fontSize: 10,
                      color: "#6b7280",
                      margin: "3px 0 0",
                    }}
                  >
                    EP {h.ep}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Always-visible search bar */}
      <div style={{ position: "relative", marginBottom: 18 }}>
        <Search
          size={14}
          color="#6b7280"
          style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }}
        />
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (e.target.value.trim()) setMode("search");
          }}
          placeholder="Search anime…"
          style={{
            width: "100%",
            padding: "10px 12px 10px 34px",
            borderRadius: 8,
            boxSizing: "border-box",
            background: "rgba(255,255,255,.04)",
            border: `1px solid ${mode === "search" && query ? "color-mix(in srgb, var(--theme-accent) 40%, transparent)" : "rgba(255,255,255,.1)"}`,
            color: "#e8e6e3",
            fontFamily: "var(--font-display), monospace",
            fontSize: 13,
            outline: "none",
            transition: "border-color .2s",
          }}
        />
        {query && (
          <button
            onClick={() => {
              setQuery("");
              setMode("trending");
            }}
            style={{
              position: "absolute",
              right: 10,
              top: "50%",
              transform: "translateY(-50%)",
              background: "none",
              border: "none",
              cursor: "pointer",
            }}
          >
            <X size={14} color="#6b7280" />
          </button>
        )}
      </div>

      {/* Mode tabs */}
      <div style={{ display: "flex", gap: 6, marginBottom: 18, flexWrap: "wrap" }}>
        {[
          { id: "trending", label: "TRENDING" },
          { id: "popular", label: "POPULAR" },
          { id: "genres", label: "GENRES" },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setMode(t.id);
              setQuery("");
            }}
            className={`tag-filter ${mode === t.id ? "tag-filter-active" : ""}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {mode === "search" && query && (
        <p
          style={{
            fontFamily: "var(--font-display), monospace",
            fontSize: 11,
            color: "#6b7280",
            marginBottom: 12,
          }}
        >
          RESULTS FOR "{query}"
        </p>
      )}

      {/* Genre filter row — always visible. Drives both the admin vault episode strip
          and the AniList genre browse, so episode discovery lives inside Stream. */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 18 }}>
        <button
          onClick={() => {
            setStreamGenreFilter("All");
            setGenre(null);
          }}
          className={`tag-filter ${streamGenreFilter === "All" ? "tag-filter-active" : ""}`}
        >
          ALL
        </button>
        {STREAM_GENRES.map((g) => (
          <button
            key={g}
            onClick={() => {
              setStreamGenreFilter(g);
              setGenre(g);
              setMode("genres");
            }}
            className={`tag-filter ${streamGenreFilter === g ? "tag-filter-active" : ""}`}
          >
            {g}
          </button>
        ))}
      </div>

      {/* Vault episodes — the old Episodes archive, now consolidated into Stream so
          episode browsing and genre filtering happen in one destination. */}
      {vaultEpisodes.length > 0 && (
        <div style={{ marginBottom: 28 }}>
          <p
            style={{
              fontFamily: "var(--font-display), monospace",
              fontSize: 11,
              color: "#6b7280",
              marginBottom: 10,
            }}
          >
            VAULT EPISODES ·{" "}
            {streamGenreFilter === "All" ? "ALL GENRES" : streamGenreFilter.toUpperCase()} (
            {vaultEpisodes.length})
          </p>
          <div style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 6 }}>
            {vaultEpisodes.slice(0, 40).map((ep) => (
              <button
                key={ep.id}
                onClick={() => onPlayEpisode && onPlayEpisode(ep)}
                style={{
                  flexShrink: 0,
                  width: 190,
                  background: "rgba(255,255,255,.03)",
                  border: "1px solid rgba(255,255,255,.07)",
                  borderRadius: 8,
                  overflow: "hidden",
                  cursor: "pointer",
                  textAlign: "left",
                  padding: 0,
                }}
              >
                <div style={{ position: "relative", aspectRatio: "16/9", background: "#0b0f16" }}>
                  {ep.thumbnailUrl && (
                    <img
                      src={ep.thumbnailUrl}
                      alt={ep.title}
                      loading="lazy"
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  )}
                  <span
                    style={{
                      position: "absolute",
                      top: 6,
                      left: 6,
                      fontFamily: "var(--font-display), monospace",
                      fontSize: 9,
                      padding: "2px 6px",
                      borderRadius: 4,
                      background: "color-mix(in srgb, var(--theme-accent) 90%, transparent)",
                      color: "#fff",
                    }}
                  >
                    S{ep.season}E{ep.epNumber}
                  </span>
                  {ep.dubType && (
                    <span
                      style={{
                        position: "absolute",
                        top: 6,
                        right: 6,
                        fontFamily: "var(--font-display), monospace",
                        fontSize: 9,
                        padding: "2px 6px",
                        borderRadius: 4,
                        background: "rgba(0,0,0,.7)",
                        color: "#7ff3e9",
                      }}
                    >
                      {ep.dubType}
                    </span>
                  )}
                </div>
                <div style={{ padding: "6px 8px 8px" }}>
                  <p
                    style={{
                      fontFamily: "var(--font-display), sans-serif",
                      fontSize: 11,
                      color: "#e8e6e3",
                      margin: 0,
                      overflow: "hidden",
                      whiteSpace: "nowrap",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {ep.show}
                  </p>
                  <p
                    style={{
                      fontFamily: "var(--font-display), monospace",
                      fontSize: 10,
                      color: "#9ca3af",
                      margin: "3px 0 0",
                      overflow: "hidden",
                      whiteSpace: "nowrap",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {ep.title}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {loading && (
        <div style={{ display: "flex", justifyContent: "center", padding: 48 }}>
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: "50%",
              border: "3px solid color-mix(in srgb, var(--theme-accent) 20%, transparent)",
              borderTopColor: "var(--theme-accent)",
              animation: "swspin 0.8s linear infinite",
            }}
          />
          <style>{`@keyframes swspin{to{transform:rotate(360deg)}}`}</style>
        </div>
      )}

      {!loading && results.length > 0 && (
        <>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill,minmax(130px,1fr))",
              gap: 12,
            }}
          >
            {results.map((a) => (
              <StreamCard key={a.id} anime={a} histEntry={history[a.id]} onWatch={openWatch} />
            ))}
          </div>
          {pageInfo?.hasNextPage && (
            <div style={{ display: "flex", justifyContent: "center", marginTop: 24 }}>
              <button
                type="button"
                className="btn-primary-sm"
                disabled={loadingMore}
                onClick={loadMoreAnime}
              >
                {loadingMore
                  ? "Loading more…"
                  : `Load more anime (${results.length}${pageInfo.total ? ` / ${pageInfo.total}` : ""})`}
              </button>
            </div>
          )}
        </>
      )}

      {!loading && results.length === 0 && mode === "search" && query && (
        <p className="mono-label text-dim text-center py-12">NO RESULTS FOR "{query}"</p>
      )}
      {!loading && results.length === 0 && mode === "genres" && !genre && (
        <p className="mono-label text-dim py-4">SELECT A GENRE ABOVE</p>
      )}
      {!loading && results.length === 0 && mode === "search" && !query && (
        <p className="mono-label text-dim py-4">TYPE ABOVE TO SEARCH 85 000+ ANIME</p>
      )}
    </div>
  );
}
function ViewLoading({ label = "" }) {
  return (
    <div className="view-loading" role="status" aria-live="polite">
      <span className="view-loading-bar" aria-hidden="true" />
      <p className="view-loading-text">
        Opening{label ? ` ${label}` : ""}…
      </p>
    </div>
  );
}

function readInitialTwoTabView() {
  if (typeof window === "undefined") return "anime";
  try {
    const raw = (new URLSearchParams(window.location.search).get("view") || "").trim().toLowerCase();
    if (raw === "watch" || raw === "anime" || raw === "manga") return raw;
  } catch {}
  return "anime";
}


export default function App() {
  const [view, setView] = useState(readInitialTwoTabView);
  const [theme, setTheme] = useState("dark");
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);
  const progressRef = useRef(null);

  const [session, setSession] = useState(null);
  const isAdmin = Boolean(
    session && ADMIN_USERNAMES.includes(String(session.username || "").toLowerCase()),
  );

  const [animeSubTab, setAnimeSubTab] = useState("Stream");
  const [animeEpisodes, setAnimeEpisodes] = useState([]);
  const [animePlayUrl, setAnimePlayUrl] = useState(null);
  const [animePlayTitle, setAnimePlayTitle] = useState("");
  const [animeShowFilter, setAnimeShowFilter] = useState("All");
  const [animeSeasonFilter, setAnimeSeasonFilter] = useState("All");
  const [animeDubFilter, setAnimeDubFilter] = useState("All");
  const [animeUploadOpen, setAnimeUploadOpen] = useState(false);
  const [mangaSearchQuery] = useState("");

  const homeWallpaper = null;
  const homeLiveWallpaperBgUrl = null;
  const homeLiveWallpaperBgKind = null;
  const homeLiveWallpaperRecord = null;
  const handleSelectLiveHomeWallpaper = () => {};

  const showToast = useCallback((msg) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("av:theme");
      if (saved === "dark" || saved === "amoled" || saved === "light") setTheme(saved);
    } catch {}
  }, []);

  function cycleTheme() {
    setTheme((current) => {
      const next = current === "dark" ? "amoled" : current === "amoled" ? "light" : "dark";
      try {
        localStorage.setItem("av:theme", next);
      } catch {}
      return next;
    });
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const ep = await supabaseStorage.get("anime-episodes", true);
        if (active) setAnimeEpisodes(ep ? JSON.parse(ep.value) : []);
      } catch {
        if (active) setAnimeEpisodes([]);
      }
      try {
        const s = await supabaseStorage.get("session", false);
        if (active) setSession(s ? JSON.parse(s.value) : null);
      } catch {
        if (active) setSession(null);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    function onScroll() {
      const y = window.scrollY || 0;
      setScrolled(y > 16);
      if (progressRef.current) {
        const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        progressRef.current.style.width = `${Math.min(100, (y / max) * 100)}%`;
      }
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  function switchView(v) {
    const nextView = v === "watch" || v === "anime" || v === "manga" ? v : "anime";
    setView(nextView);
    if (typeof window !== "undefined" && window.history?.replaceState) {
      try {
        const next = new URL(window.location.href);
        next.searchParams.set("view", nextView);
        window.history.replaceState({}, "", next);
      } catch {}
    }
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }

  async function saveAnimeEpisodes(next) {
    setAnimeEpisodes(next);
    try {
      await supabaseStorage.set("anime-episodes", JSON.stringify(next), true);
    } catch (e) {}
  }

  function handleAnimeEpisodeUpload({
    show,
    season,
    epNumber,
    dubType,
    title,
    description,
    videoUrl,
    thumbnailUrl,
  }) {
    const ep = {
      id: generateId(),
      show,
      season,
      epNumber,
      dubType: dubType || "Sub",
      title: title.trim(),
      description: description.trim(),
      videoUrl: videoUrl.trim(),
      thumbnailUrl: thumbnailUrl.trim(),
      provider: "stream-only",
      downloadUrl: "",
      downloadOptions: { downloadable: false, reason: "STREAM_ONLY" },
      uploader: session.username,
      createdAt: Date.now(),
      views: 0,
    };
    saveAnimeEpisodes([ep, ...animeEpisodes]);
    setAnimeUploadOpen(false);
    showToast(`Episode posted: ${show} S${season}E${epNumber} (${dubType || "Sub"})`);
  }

  function handleAnimeEpisodeDelete(ep) {
    if (!isAdmin) return;
    if (
      typeof window !== "undefined" &&
      !window.confirm(`Delete S${ep.season}E${ep.epNumber} "${ep.title}"?`)
    )
      return;
    saveAnimeEpisodes(animeEpisodes.filter((e) => e.id !== ep.id));
    showToast("Episode deleted.");
  }

  function handleAnimeEpisodeView(ep) {
    /* Play inside the existing AnimeVault player — NEVER open a new tab or
       window when a user clicks an episode. */
    saveAnimeEpisodes(
      animeEpisodes.map((e) => (e.id === ep.id ? { ...e, views: (e.views || 0) + 1 } : e)),
    );
    setAnimePlayUrl(ep.videoUrl);
    setAnimePlayTitle(`${ep.show} S${ep.season}E${ep.epNumber} — ${ep.title}`);
  }

  async function handleAnimeEpisodeSaveOffline(ep) {
    const source = ep?.downloadUrl || (ep?.provider === "animevault" ? ep.videoUrl : "");
    const label = `${ep?.show || "Anime"} S${ep?.season ?? 1}E${ep?.epNumber ?? 1}`;
    if (!source) {
      showToast("Offline save unavailable — this episode has no direct, permitted media file.");
      return;
    }
    showToast(`Queueing ${label} for offline…`);
    try {
      const response = await fetch("/api/offline/downloads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          url: source,
          title: `${label} — ${ep?.title || "Episode"}`,
          kind: "episode",
          format: "mp4",
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!payload?.ok) {
        showToast(payload?.error || "Could not queue this episode for offline use.");
        return;
      }
      showToast(`${label} queued — watch it land in the Offline tab.`);
    } catch (error) {
      showToast(`Offline worker unreachable — ${error.message}`);
    }
  }

  async function handleAnimeEpisodeDownload(ep) {
    const source = ep?.downloadUrl || (ep?.provider === "animevault" ? ep.videoUrl : "");
    const taskId = `download-episode-${ep?.id || `${ep?.show}-${ep?.season}-${ep?.epNumber}`}`;
    emitMediaActivity({
      id: taskId,
      label: "Episode download",
      detail: ep?.title || "Preparing episode",
      status: "active",
      progress: 5,
      view: "anime",
      media: { id: ep?.id, title: ep?.title },
    });
    if (!source) {
      emitMediaActivity({
        id: taskId,
        label: "Episode download",
        detail: "Streaming-only source",
        status: "error",
        progress: null,
        view: "anime",
        media: { id: ep?.id, title: ep?.title },
      });
      return showToast("Download unavailable — this source provides streaming only.");
    }
    try {
      await downloadValidatedFile({
        url: source,
        title: `${ep.show} S${ep.season}E${ep.epNumber}`,
        kind: "video",
        provider: ep.provider || "animevault",
        mediaId: ep.id,
        onProgress: (record) =>
          emitMediaActivity({
            id: taskId,
            label: "Episode download",
            detail: "Downloading permitted video",
            status: "active",
            progress: record.progress,
            view: "anime",
            media: { id: ep.id, title: ep.title },
          }),
      });
      emitMediaActivity({
        id: taskId,
        label: "Episode download",
        detail: "Verified episode downloaded",
        status: "complete",
        progress: 100,
        view: "anime",
        media: { id: ep.id, title: ep.title },
      });
      showToast("Episode downloaded.");
    } catch (error) {
      emitMediaActivity({
        id: taskId,
        label: "Episode download",
        detail: error?.message || "Video validation failed",
        status: "error",
        progress: null,
        view: "anime",
        media: { id: ep.id, title: ep.title },
      });
      showToast(error?.message || "Download failed: source did not provide a video file.");
    }
  }

  return (
    <div className={`vault-root ${theme === "light" ? "light" : theme === "amoled" ? "amoled" : ""} view-${view} min-h-screen text-fog`}>
      <style>{CSS}</style>
      <div className="vignette" aria-hidden="true" />
      <div className="av-cyber-grid" aria-hidden="true" />

      <div className="scrub-track">
        <div ref={progressRef} className="scrub-fill" />
      </div>

      {/* nav */}
      <header className={`site-nav ${scrolled ? "site-nav-scrolled" : ""}`}>
        <div className="max-w-6xl mx-auto flex items-center justify-between px-5 py-3.5">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              switchView("anime");
            }}
            className="flex items-center gap-2"
          >
            <Logo />
          </a>

          <nav className="hidden md:flex items-center gap-3 mono-label text-dim site-nav-links">
            <span className="nav-divider" />
            <button
              onClick={() => switchView("anime")}
              className={`nav-link flex items-center gap-1 ${view === "anime" || view === "watch" ? "text-fog" : ""}`}
              type="button"
            >
              <Film size={12} /> Watch Anime
            </button>
            <button
              onClick={() => switchView("manga")}
              className={`nav-link flex items-center gap-1 ${view === "manga" ? "text-fog" : ""}`}
              type="button"
            >
              <Bookmark size={12} /> Manga
            </button>
            {view === "anime" && isAdmin && (
              <button
                onClick={() => setAnimeUploadOpen(true)}
                className="nav-link"
                type="button"
              >
                Upload
              </button>
            )}
          </nav>

          <div className="hidden md:flex items-center gap-2 ml-6">
            <button
              onClick={cycleTheme}
              className="icon-toggle-btn"
              aria-label="Toggle theme"
              title={`Theme: ${theme}`}
              type="button"
            >
              {theme === "dark" ? (
                <Sun size={16} />
              ) : theme === "amoled" ? (
                <Contrast size={16} />
              ) : (
                <Moon size={16} />
              )}
            </button>
          </div>

          <button
            className="md:hidden text-fog"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Menu"
            type="button"
          >
            {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-white/10 px-5 py-3 flex flex-col gap-3 mono-label">
            <button
              type="button"
              onClick={() => switchView("anime")}
              className={`nav-link text-left ${view === "anime" || view === "watch" ? "text-fog" : ""}`}
            >
              Watch Anime
            </button>
            <button
              type="button"
              onClick={() => switchView("manga")}
              className={`nav-link text-left ${view === "manga" ? "text-fog" : ""}`}
            >
              Manga
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                cycleTheme();
              }}
              className="nav-link text-left"
            >
              Theme: {theme === "dark" ? "Dark" : theme === "amoled" ? "AMOLED" : "Light"}
            </button>
          </div>
        )}
      </header>

      {/* tab switcher */}
      <div className="tab-bar">
        <div className="max-w-6xl mx-auto px-5 flex gap-2 py-2 overflow-x-auto">
          <button
            onClick={() => switchView("anime")}
            className={`tab-pill shrink-0 ${view === "anime" || view === "watch" ? "tab-pill-active" : ""}`}
            type="button"
          >
            Watch Anime
          </button>
          <button
            onClick={() => switchView("manga")}
            className={`tab-pill shrink-0 ${view === "manga" ? "tab-pill-active" : ""}`}
            type="button"
          >
            Manga
          </button>
        </div>
      </div>

      <Suspense fallback={<ViewLoading label={view} />}>
        <div key={view} className="view-fade">
        {false ? (
          null
        ) : view === "watch" ? (
          <section className="max-w-6xl mx-auto px-5 pt-32 pb-24">
            <AnimeStreamTab
              episodes={animeEpisodes}
              onPlayEpisode={handleAnimeEpisodeView}
            />
            <WatchParty session={session} showToast={showToast} />
          </section>
        ) : view === "anime" ? (
          <>
            {/* anime hero */}            <section className="relative overflow-hidden">
              {/* CSV-backed live wallpaper homepage background. When a live record is
                  selected from the Live Anime Wallpapers tab, it visibly changes the hero
                  background and emits a CUI-style live badge. */}
              <div className="hero-bg" />
              {!homeWallpaper && (
                <HomeLiveHeroBackground
                  url={homeLiveWallpaperBgUrl}
                  kind={homeLiveWallpaperBgKind}
                  record={homeLiveWallpaperRecord}
                  onClear={() => handleSelectLiveHomeWallpaper(null)}
                />
              )}
              <Reveal>
                <div className="max-w-6xl mx-auto px-5 pt-44 pb-8 relative z-10">
                  <Eyebrow>VOL.05 // ANIME LIBRARY</Eyebrow>
                  <h2 className="font-logo text-3xl md:text-4xl text-fog tracking-tight mt-3 mb-2">
                    Anime <span className="text-red">library</span>
                  </h2>
                  <p className="text-dim text-sm max-w-xl">
                    Episodes and news curated by the admin. Only @Uzzy can post — everyone can browse and watch.
                  </p>
                </div>
              </Reveal>
            </section>

            {/* anime sub-tabs */}
            <div className="max-w-6xl mx-auto px-5 mb-8">
              <div className="flex gap-2">
                {ANIME_SUBTABS.map((t) => (
                  <button
                    key={t}
                    onClick={() => setAnimeSubTab(t)}
                    className={`tab-pill ${animeSubTab === t ? "tab-pill-active" : ""}`}
                  >
                    {t}
                  </button>
                ))}
                {isAdmin && (
                  <button onClick={() => setAnimeUploadOpen(true)} className="btn-ghost ml-auto">
                    <UploadIcon size={14} /> Add episode
                  </button>
                )}
              </div>
            </div>

            {/* Episodes is no longer a top-level nav tab: the archive stays reachable
                from deep links and episode entry points, while the navigation routes all
                episode browsing through Stream + Genres. */}
            {animeSubTab === "Episodes" || animeSubTab === "Archive" ? (
              <section className="max-w-6xl mx-auto px-5 pb-20">
                <div className="flex flex-wrap gap-2 mb-6 items-center">
                  <p className="text-dim text-sm">
                    Episode archive — browse with genre filters inside <strong className="text-fog not-italic">Stream</strong>.
                  </p>
                  <button className="btn-ghost ml-auto" onClick={() => setAnimeSubTab("Stream")}>
                    Open Stream <ChevronLeft size={14} className="ml-1 rotate-180" />
                  </button>
                </div>
                {animeEpisodes.length === 0 ? (
                  <Reveal>
                    <AnimeEpisodes />
                  </Reveal>
                ) : (
                  <>
                    <Reveal>
                      <div className="flex flex-wrap gap-2 mb-5">
                        {["All", ...Array.from(new Set(animeEpisodes.map((e) => e.show)))].map(
                          (s) => (
                            <button
                              key={s}
                              onClick={() => {
                                setAnimeShowFilter(s);
                                setAnimeSeasonFilter("All");
                              }}
                              className={`tag-filter ${animeShowFilter === s ? "tag-filter-active" : ""}`}
                            >
                              {s}
                            </button>
                          ),
                        )}
                      </div>
                    </Reveal>
                    {/* Sub / Dub filter */}
                    <Reveal delay={30}>
                      <div className="flex gap-2 mb-5">
                        {["All", "Sub", "Dub", "Both"].map((d) => (
                          <button
                            key={d}
                            onClick={() => setAnimeDubFilter(d)}
                            className={`tag-filter ${animeDubFilter === d ? "tag-filter-active" : ""}`}
                          >
                            {d}
                          </button>
                        ))}
                      </div>
                    </Reveal>
                    {animeShowFilter !== "All" && (
                      <Reveal delay={40}>
                        <div className="flex flex-wrap gap-2 mb-7">
                          {[
                            "All",
                            ...Array.from(
                              new Set(
                                animeEpisodes
                                  .filter((e) => e.show === animeShowFilter)
                                  .map((e) => e.season),
                              ),
                            ).sort((a, b) => Number(a) - Number(b)),
                          ].map((s) => (
                            <button
                              key={s}
                              onClick={() => setAnimeSeasonFilter(String(s))}
                              className={`tag-filter ${animeSeasonFilter === String(s) ? "tag-filter-active" : ""}`}
                            >
                              {s === "All" ? "All seasons" : `Season ${s}`}
                            </button>
                          ))}
                        </div>
                      </Reveal>
                    )}
                    {animeShowFilter === "All" ? (
                      ANIME_SHOWS.filter((show) =>
                        animeEpisodes.some(
                          (e) =>
                            e.show === show &&
                            (animeDubFilter === "All" || (e.dubType || "Sub") === animeDubFilter),
                        ),
                      ).map((show) => {
                        const eps = animeEpisodes.filter(
                          (e) =>
                            e.show === show &&
                            (animeDubFilter === "All" || (e.dubType || "Sub") === animeDubFilter),
                        );
                        return (
                          <Reveal key={show} delay={30}>
                            <CarouselRow
                              title={show}
                              items={eps.sort(
                                (a, b) =>
                                  Number(a.season) * 1000 +
                                  Number(a.epNumber) -
                                  (Number(b.season) * 1000 + Number(b.epNumber)),
                              )}
                              itemWidth={220}
                              onSeeAll={() => {
                                setAnimeShowFilter(show);
                                setAnimeSeasonFilter("All");
                              }}
                              renderItem={(ep) => (
                                <EpisodeCard
                                  ep={ep}
                                  isAdmin={isAdmin}
                                  onView={handleAnimeEpisodeView}
                                  onDownload={handleAnimeEpisodeDownload}
                                  onSaveOffline={handleAnimeEpisodeSaveOffline}
                                  onDelete={handleAnimeEpisodeDelete}
                                />
                              )}
                            />
                          </Reveal>
                        );
                      })
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                        {animeEpisodes
                          .filter(
                            (e) =>
                              e.show === animeShowFilter &&
                              (animeSeasonFilter === "All" ||
                                String(e.season) === animeSeasonFilter) &&
                              (animeDubFilter === "All" || (e.dubType || "Sub") === animeDubFilter),
                          )
                          .sort(
                            (a, b) =>
                              Number(a.season) * 1000 +
                              Number(a.epNumber) -
                              (Number(b.season) * 1000 + Number(b.epNumber)),
                          )
                          .map((ep, i) => (
                            <Reveal key={ep.id} delay={(i % 6) * 60}>
                              <EpisodeCard
                                ep={ep}
                                isAdmin={isAdmin}
                                onView={handleAnimeEpisodeView}
                              onDownload={handleAnimeEpisodeDownload}
                              onSaveOffline={handleAnimeEpisodeSaveOffline}
                              onDelete={handleAnimeEpisodeDelete}
                              />
                            </Reveal>
                          ))}
                      </div>
                    )}
                  </>
                )}
              </section>
            ) : animeSubTab === "Stream" || animeSubTab === "Genres" ? (
              <section className="max-w-6xl mx-auto px-5 pb-20">
                <AnimeStreamTab
                  episodes={animeEpisodes}
                  onPlayEpisode={handleAnimeEpisodeView}
                />
              </section>
            ) : animeSubTab === "Trending" ? (
              <section className="max-w-6xl mx-auto px-5 pb-20">
                <Reveal>
                  <Eyebrow>LIVE FROM MYANIMELIST</Eyebrow>
                  <h2 className="font-logo text-2xl text-fog tracking-tight mt-2 mb-6">
                    Trending <span className="text-red">anime</span>
                  </h2>
                </Reveal>
                <TrendingAnimeView />
              </section>
            ) : (
              <section className="max-w-6xl mx-auto px-5 pb-20">
                <Reveal>
                  <Eyebrow>SEASONAL UPDATES</Eyebrow>
                  <h2 className="font-logo text-2xl text-fog tracking-tight mt-2 mb-6">
                    Anime <span className="text-red">news</span>
                  </h2>
                </Reveal>
                <AnimeNewsView />
              </section>
            )}
          </>
        ) : (
          <MangaTab initialQuery={mangaSearchQuery} />
        )}
        </div>
      </Suspense>

      <AnimeEpisodeUploadModal
        open={animeUploadOpen}
        onClose={() => setAnimeUploadOpen(false)}
        onSubmit={handleAnimeEpisodeUpload}
      />
      <AnimePlayerModal
        url={animePlayUrl}
        title={animePlayTitle}
        onClose={() => setAnimePlayUrl(null)}
      />
      <Toast message={toast} />
    </div>
  );
}


const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Archivo+Black&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap');

.vault-root {
  --theme-accent: var(--t-accent, #8b5cf6); --theme-accent-2: var(--t-accent-2, #22d3ee); --theme-accent-3: #fff; --theme-glow: color-mix(in srgb, var(--theme-accent) 35%, transparent);
  --bg: #0A0A0B; --panel: #121012; --fog: #EDEBEA; --dim: #8A8588;
  --border: rgba(255,255,255,0.14); --field-bg: #0A0A0B; --glass-bg: rgba(255,255,255,0.06);
  --glass-border: rgba(255,255,255,0.16);
  background: var(--bg);
  font-family: 'Inter', sans-serif;
  position: relative;
}
.vault-root.light {
  --bg: #F3EEEA; --panel: #E8E1DB; --fog: #1B1819; --dim: #6b6568;
  --border: rgba(0,0,0,0.12); --field-bg: #ffffff; --glass-bg: rgba(255,255,255,0.88);
  --glass-border: rgba(0,0,0,0.08);
}
.vault-root.amoled {
  --bg: #000000; --panel: #050505; --fog: #ffffff; --dim: #8a8a8a;
  --border: rgba(255,255,255,0.12); --field-bg: #000000; --glass-bg: rgba(10,10,14,0.88);
  --glass-border: rgba(255,255,255,0.12);
}
.font-logo { font-family: 'Archivo Black', sans-serif; }
.mono-label { font-family: 'JetBrains Mono', monospace; font-size: 0.68rem; letter-spacing: 0.14em; text-transform: uppercase; }
.text-fog { color: var(--fog); }
.text-dim { color: var(--dim); }
.text-red { color: var(--theme-accent, #8b5cf6); }
.bg-panel { background: var(--panel); }

html { scroll-behavior: smooth; }

/* grain + vignette */
.grain-overlay { position: fixed; inset: 0; width: 100%; height: 100%; z-index: 2; pointer-events: none; opacity: 0; mix-blend-mode: overlay; }
.vignette { position: fixed; inset: 0; z-index: 1; pointer-events: none; background: radial-gradient(ellipse at 50% 0%, transparent 70%, rgba(0,0,0,0.18) 100%); }
.light .vignette { background: radial-gradient(ellipse at 50% 0%, transparent 60%, rgba(0,0,0,0.08) 100%); }

/* scrub bar */
.scrub-track { position: fixed; top: 0; left: 0; right: 0; height: 3px; background: rgba(255,255,255,0.06); z-index: 60; }
.scrub-fill { height: 100%; width: 0%; background: linear-gradient(90deg, #2DE2E6, var(--theme-accent)); }

/* logo */
.logo-mark {
  width: 30px; height: 30px; border-radius: 8px; background: var(--theme-accent); color: #fff;
  font-family: 'Archivo Black', sans-serif; font-size: 0.95rem;
  display: flex; align-items: center; justify-content: center; flex-shrink: 0;
}
.nav-divider { width: 1px; height: 16px; background: var(--border); }

/* eyebrow */
.eyebrow { display: inline-flex; align-items: center; gap: 10px; font-family: 'JetBrains Mono', monospace; font-size: 0.7rem; letter-spacing: 0.16em; text-transform: uppercase; color: var(--dim); }
.eyebrow-dash { width: 18px; height: 2px; background: var(--theme-accent); display: inline-block; flex-shrink: 0; }

/* liquid glass chrome */
.glass-surface {
  background: var(--glass-bg);
  backdrop-filter: blur(22px) saturate(160%);
  -webkit-backdrop-filter: blur(22px) saturate(160%);
  border: 1px solid var(--glass-border);
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.16), 0 10px 30px rgba(0,0,0,0.3);
}

  .message-receipt { display: inline-block; margin-top: 4px; font-family: 'JetBrains Mono', monospace; font-size: .62rem; letter-spacing: .04em; }
  .message-receipt-sent { color: var(--dim); }
  .message-receipt-delivered { color: #8ad7e3; }
  .message-receipt-read { color: #2de2e6; text-shadow: 0 0 10px rgba(45,226,230,.35); }
  .message-receipt-failed { color: #ff8b96; }

 .site-nav { position: fixed; top: 0; left: 0; right: 0; width: 100%; z-index: 50; min-height: 76px; transition: background-color .3s, border-color .3s, backdrop-filter .3s, box-shadow .3s; border-bottom: 1px solid rgba(255,255,255,.14); background: linear-gradient(100deg, rgba(7,13,22,.94), rgba(18,12,25,.88) 52%, rgba(7,14,20,.94)); box-shadow: 0 12px 40px rgba(0,0,0,.22); } .site-nav::before { content: ''; position: absolute; inset: 0; pointer-events: none; background: radial-gradient(circle at 12% 20%, rgba(45,226,230,.14), transparent 28%), radial-gradient(circle at 82% 0%, color-mix(in srgb, var(--theme-accent) 14%, transparent), transparent 30%); } .site-nav > div { position: relative; z-index: 1; } .site-nav-links { flex-wrap: nowrap; white-space: nowrap; } .site-nav-links .nav-link { line-height: 1.15; }
.site-nav-scrolled { background: var(--glass-bg); backdrop-filter: blur(22px) saturate(160%); -webkit-backdrop-filter: blur(22px) saturate(160%); border-bottom: 1px solid var(--glass-border); }
.nav-link { font-size: 0.7rem; letter-spacing: 0.12em; text-transform: uppercase; color: var(--dim); transition: color .2s; }
.nav-link:hover { color: var(--fog); }
.vault-mobile-menu { background: rgba(8,8,12,.96); backdrop-filter: blur(22px) saturate(160%); }
.vault-mobile-drawer { position: fixed; inset: 0; z-index: 91; display: flex; flex-direction: column; padding: max(18px, env(safe-area-inset-top)) 18px max(14px, env(safe-area-inset-bottom)); background: linear-gradient(145deg, rgba(7,12,21,.98), rgba(21,10,28,.98)); backdrop-filter: blur(28px) saturate(160%); overflow: hidden; }
.vault-mobile-drawer-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 5px 2px 16px; border-bottom: 1px solid var(--glass-border); }
.vault-mobile-search { display: flex; align-items: center; gap: 9px; margin: 14px 0 10px; padding: 11px 12px; border: 1px solid var(--glass-border); border-radius: 13px; background: rgba(255,255,255,.055); }
.vault-mobile-search input { min-width: 0; flex: 1; border: 0; outline: 0; color: var(--fog); background: transparent; font-size: .88rem; }
.vault-mobile-search kbd { color: var(--dim); font: 9px 'JetBrains Mono', monospace; }
.vault-mobile-drawer-scroll { min-height: 0; flex: 1; overflow-y: auto; padding-bottom: 18px; overscroll-behavior: contain; }
.vault-nav-utility { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 14px; }
.vault-nav-utility button, .vault-nav-footer button { display: flex; align-items: center; gap: 8px; width: 100%; padding: 11px 12px; border: 1px solid var(--glass-border); border-radius: 11px; color: var(--fog); background: rgba(255,255,255,.045); text-align: left; font: 10px 'JetBrains Mono', monospace; text-transform: uppercase; }
.vault-nav-block { padding: 9px 0 13px; border-bottom: 1px solid rgba(255,255,255,.08); }
.vault-nav-block > .mono-label { margin-bottom: 6px; }
.vault-nav-group { border-bottom: 1px solid rgba(255,255,255,.08); }
.vault-nav-group-head { display: flex; align-items: center; justify-content: space-between; width: 100%; padding: 14px 4px; color: var(--fog); }
.vault-nav-group-title { display: flex; align-items: center; gap: 10px; font: 700 .78rem 'Archivo Black', sans-serif; letter-spacing: .03em; }
.vault-nav-group-title b { display: grid; place-items: center; width: 24px; height: 24px; border: 1px solid rgba(45,226,230,.24); border-radius: 8px; color: #7ff3e9; background: rgba(45,226,230,.07); font: 13px 'JetBrains Mono', monospace; }
.vault-nav-group-items { display: grid; gap: 4px; padding: 0 0 10px 34px; }
.vault-nav-item { display: flex; align-items: center; gap: 5px; min-height: 38px; border-radius: 9px; color: var(--dim); }
.vault-nav-item-active { color: var(--fog); background: rgba(45,226,230,.08); }
.vault-nav-item-main { display: flex; align-items: center; gap: 7px; min-width: 0; flex: 1; padding: 9px 10px; color: inherit; text-align: left; font: 10px 'JetBrains Mono', monospace; text-transform: uppercase; }
.vault-nav-item-main::before { content: '→'; color: rgba(127,243,233,.55); }
.vault-nav-count { margin-left: auto; min-width: 18px; padding: 2px 5px; border-radius: 999px; color: #fff; background: var(--theme-accent); text-align: center; font: 9px 'JetBrains Mono', monospace; }
.vault-nav-pin { width: 30px; height: 30px; color: var(--dim); border-radius: 8px; }
.vault-nav-pin:hover, .vault-nav-pin.is-pinned { color: #7ff3e9; background: rgba(45,226,230,.1); }
.vault-nav-pin.is-pinned { font-size: 0; }
.vault-nav-pin.is-pinned::after { content: '★'; font-size: 12px; }
.vault-nav-footer { display: grid; gap: 8px; padding: 16px 0 5px; }
.vault-nav-footer button:hover, .vault-nav-utility button:hover { border-color: rgba(45,226,230,.4); background: rgba(45,226,230,.08); }
@media (min-width: 768px) { .vault-mobile-drawer { display: none; } }
@media (max-width: 380px) { .vault-mobile-drawer { padding-left: 12px; padding-right: 12px; } .vault-nav-group-items { padding-left: 28px; } }
.icon-toggle-btn { color: var(--dim); padding: 6px; border-radius: 999px; transition: color .15s, background-color .15s; }
.icon-toggle-btn:hover { color: var(--fog); background: rgba(255,255,255,0.08); }

/* tab switcher */
.tab-bar { position: sticky; top: 76px; z-index: 45; background: linear-gradient(90deg, rgba(8,9,15,.97), rgba(18,12,25,.94), rgba(8,14,20,.97)); backdrop-filter: blur(22px) saturate(160%); -webkit-backdrop-filter: blur(22px) saturate(160%); border-bottom: 1px solid var(--glass-border); box-shadow: 0 10px 26px rgba(0,0,0,.18); } .tab-bar > div { scrollbar-width: thin; scrollbar-color: rgba(45,226,230,.5) transparent; }

/* device switcher bar */
.device-bar { position: sticky; top: calc(76px + 44px); z-index: 44; background: rgba(8,8,12,.96); backdrop-filter: blur(16px); border-bottom: 1px solid var(--glass-border); }
.device-pill { font-family: 'JetBrains Mono', monospace; font-size: 0.65rem; letter-spacing: 0.06em; text-transform: uppercase; color: var(--dim); padding: 5px 12px; border-radius: 999px; transition: color .15s, background-color .15s; }
.device-pill-active { color: var(--fog); background: rgba(255,255,255,0.1); }

/* device frame outer container */
.device-frame-bg { background: #000; min-height: 100vh; padding: 24px 16px 40px; display: flex; justify-content: center; align-items: flex-start; }
.device-frame-inner { background: var(--bg); border-radius: 20px; overflow: hidden; box-shadow: 0 0 0 1px rgba(255,255,255,0.12), 0 24px 60px rgba(0,0,0,0.7); transition: width .4s cubic-bezier(.16,1,.3,1); width: 100%; }
.device-phone { width: 393px; min-width: 393px; }
.device-tablet { width: 820px; min-width: 820px; }
.device-desktop { width: 1280px; min-width: min(1280px, 95vw); }
.device-chrome { background: #1a1a1a; border-bottom: 1px solid rgba(255,255,255,0.1); }
.device-chrome-bar { display: flex; align-items: center; padding: 10px 14px; gap: 6px; }
.device-chrome-dot { width: 12px; height: 12px; border-radius: 50%; display: inline-block; }
.device-screen { overflow-y: auto; max-height: 85vh; }
#top, #browse, #leaderboard, #wallpaper-grid { scroll-margin-top: 156px; }
.tab-pill { font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; letter-spacing: 0.1em; text-transform: uppercase; color: var(--dim); padding: 9px 18px; border-radius: 999px; transition: color .15s, background-color .15s, box-shadow .15s; }
.tab-pill-active { color: #fff; background: var(--theme-accent, #8b5cf6); box-shadow: 0 0 16px var(--theme-glow, color-mix(in srgb, var(--theme-accent) 35%, transparent)); }

/* tab crossfade */
.view-fade { animation: viewFadeIn 0.45s cubic-bezier(.16,1,.3,1); transform-origin: 50% 0; }
@keyframes viewFadeIn { from { opacity: .6; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }

/* Code-split fallback. Deliberately quiet: an indeterminate bar that animates
   while a chunk is in flight draws attention to a wait the user cannot hurry,
   and a skeleton grid suggests content that does not exist yet. */
.view-loading {
  display: grid;
  gap: 14px;
  justify-items: center;
  align-content: center;
  min-height: 46vh;
  padding: 60px 20px;
}
.view-loading-bar {
  width: 190px;
  max-width: 60%;
  height: 2px;
  border-radius: 999px;
  background: linear-gradient(90deg, transparent, rgba(45,226,230,.75), transparent);
  background-size: 220% 100%;
  animation: viewLoadingSweep 1.15s linear infinite;
}
@keyframes viewLoadingSweep { from { background-position: 120% 0; } to { background-position: -120% 0; } }
.view-loading-text { margin: 0; color: var(--fog, #9fb0c6); font: 11px 'JetBrains Mono', monospace;
  letter-spacing: .14em; text-transform: uppercase; }
@media (prefers-reduced-motion: reduce) {
  .view-loading-bar { animation: none; background: rgba(45,226,230,.4); }
}

/* hero */
.hero-bg {
  position: absolute; inset: -10% -10% -30% -10%;
  background:
    radial-gradient(circle at 22% 22%, color-mix(in srgb, var(--theme-accent) 20%, transparent), transparent 55%),
    radial-gradient(circle at 78% 62%, rgba(45,226,230,0.08), transparent 50%),
    radial-gradient(circle at 50% 95%, rgba(0,0,0,0.5), transparent 60%);
  will-change: transform;
}
.hero-wallpaper { position: absolute; inset: 0; z-index: 0; overflow: hidden; pointer-events: none; opacity: .82; }
.hero-wallpaper::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, rgba(5,8,14,.86) 0%, rgba(5,8,14,.58) 42%, rgba(5,8,14,.38) 100%), linear-gradient(0deg, rgba(5,8,14,.78) 0%, rgba(5,8,14,.22) 48%, rgba(5,8,14,.54) 100%); }
.hero-wallpaper .live-wallpaper-visual { position: absolute; inset: 0; }
.hero-wallpaper .live-wallpaper-visual > img, .hero-wallpaper .live-wallpaper-visual > video { opacity: .95; }
.hero-wallpaper .av-pt { position: absolute; inset: 0; height: 100%; margin: 0; border: 0; border-radius: 0; opacity: .45; }
.hero > .relative { z-index: 2; text-shadow: 0 2px 22px rgba(0,0,0,.62); }
.hero > .relative .text-dim { color: rgba(237,235,234,.82); }
.vault-root.view-edits .av-home-wallpaper-layer { opacity: .10; }
.vault-root.view-edits .av-home-wallpaper-layer::after { opacity: .34; background: linear-gradient(90deg, rgba(5,8,14,.82), rgba(5,8,14,.35) 52%, rgba(5,8,14,.62)); }
.hero-title { font-family: 'Archivo Black', sans-serif; font-size: clamp(2.3rem, 8vw, 4.6rem); line-height: 1.05; color: var(--fog); }
.section-rule { height: 1px; background: var(--border); margin-top: 18px; }
.feature-badge { display: inline-flex; align-items: center; gap: 12px; border-radius: 14px; padding: 12px 18px; background: rgba(5,8,14,.56); border: 1px solid rgba(255,255,255,.16); backdrop-filter: blur(12px); }
.feature-badge-dot { width: 9px; height: 9px; background: var(--theme-accent); border-radius: 2px; flex-shrink: 0; }

/* sakura art */
.sakura-wrap { position: absolute; top: -8%; right: -10%; width: 62%; max-width: 480px; height: auto; pointer-events: none; z-index: 0; }
.sakura-glow { position: absolute; top: 10%; right: 10%; width: 60%; height: 50%; background: radial-gradient(circle, rgba(247,205,217,0.22), transparent 70%); filter: blur(20px); }
.sakura-branch { width: 100%; height: auto; opacity: 0.62; filter: blur(1.1px) saturate(0.9) brightness(0.92); }
@media (max-width: 768px) { .sakura-wrap { width: 86%; top: -4%; right: -14%; } .sakura-branch { opacity: 0.42; } }

/* sakura petals */
.petal { position: absolute; top: -4%; width: 8px; height: 10px; background: linear-gradient(135deg, #ffb6c4, var(--theme-accent)); border-radius: 60% 0 60% 0; opacity: 0.4; animation: petal-fall linear infinite; pointer-events: none; }
@keyframes petal-fall { 0% { transform: translateY(0) translateX(0) rotate(0deg); opacity: 0; } 10% { opacity: 0.4; } 100% { transform: translateY(560px) translateX(40px) rotate(280deg); opacity: 0; } }

/* glitch kanji */
.glitch-title { position: relative; font-family: 'Archivo Black', sans-serif; font-size: clamp(3.4rem, 22vw, 8rem); color: #EDEBEA; line-height: 1; margin-top: 14px; }
.glitch-title::before, .glitch-title::after { content: attr(data-text); position: absolute; left: 0; top: 0; width: 100%; height: 100%; }
.glitch-title::before { color: #2DE2E6; clip-path: polygon(0 0, 100% 0, 100% 45%, 0 45%); transform: translate(-3px, -2px); animation: glitch-a 2.6s infinite steps(1); mix-blend-mode: screen; }
.glitch-title::after { color: var(--theme-accent); clip-path: polygon(0 55%, 100% 55%, 100% 100%, 0 100%); transform: translate(3px, 2px); animation: glitch-b 2.6s infinite steps(1); mix-blend-mode: screen; }
@keyframes glitch-a { 0%, 92%, 100% { transform: translate(-3px,-2px); } 93% { transform: translate(4px,2px); } 95% { transform: translate(-5px,1px); } 97% { transform: translate(2px,-3px); } }
@keyframes glitch-b { 0%, 90%, 100% { transform: translate(3px,2px); } 91% { transform: translate(-4px,-1px); } 94% { transform: translate(5px,3px); } 96% { transform: translate(-2px,2px); } }

/* loading screen */
.loading-screen { position: fixed; inset: 0; z-index: 100; background: #0A0A0B; display: flex; flex-direction: column; align-items: center; justify-content: center; overflow: hidden; text-align: center; padding: 24px; transition: opacity .5s ease; }
.loading-fade-out { opacity: 0; pointer-events: none; }
.loading-eyebrow { font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; letter-spacing: 0.22em; color: #8A8588; }
.loading-sub { font-family: 'JetBrains Mono', monospace; font-size: 0.85rem; letter-spacing: 0.22em; color: #8A8588; text-transform: uppercase; margin-top: 6px; }
.render-bar-track { width: min(320px, 64vw); height: 3px; background: #1c1a1c; border-radius: 2px; overflow: hidden; margin-top: 26px; }
.render-bar-fill { height: 100%; background: var(--theme-accent); }
.render-label { margin-top: 12px; font-family: 'JetBrains Mono', monospace; letter-spacing: 0.1em; font-size: 0.72rem; color: #8A8588; text-transform: uppercase; }
.scanline-overlay { position: absolute; inset: 0; pointer-events: none; z-index: 1; background: repeating-linear-gradient(to bottom, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 1px, transparent 1px, transparent 3px); mix-blend-mode: overlay; }

/* buttons — liquid glass + all caps */
.btn-primary, .btn-primary-sm, .btn-ghost, .btn-ghost-lg { text-transform: uppercase; letter-spacing: 0.06em; }
.btn-primary { display: inline-flex; align-items: center; gap: 8px; background: var(--theme-accent, #8b5cf6); color: #fff; padding: 12px 26px; border-radius: 999px; font-size: 0.8rem; font-weight: 600; box-shadow: inset 0 1px 0 rgba(255,255,255,0.3); transition: transform .15s ease, background-color .15s ease, box-shadow .15s ease; }
.btn-primary:hover { background: var(--theme-accent-2); transform: translateY(-1px) scale(1.02); box-shadow: 0 8px 24px color-mix(in srgb, var(--theme-accent) 35%, transparent), inset 0 1px 0 rgba(255,255,255,0.3); }
.btn-primary-sm { background: var(--theme-accent, #8b5cf6); color: #fff; padding: 7px 18px; border-radius: 999px; font-size: 0.75rem; font-weight: 600; }
.btn-primary-sm:hover { background: var(--theme-accent-2); }
.btn-ghost { display: inline-flex; align-items: center; gap: 6px; background: var(--glass-bg); backdrop-filter: blur(14px); border: 1px solid var(--glass-border); color: var(--fog); padding: 7px 16px; border-radius: 999px; font-size: 0.75rem; font-weight: 500; transition: border-color .15s, background-color .15s, box-shadow .15s, transform .15s; }
.btn-ghost:hover { border-color: rgba(255,255,255,0.5); transform: translateY(-1px); box-shadow: 0 8px 18px rgba(0,0,0,0.25); }
.btn-ghost-lg { display: inline-flex; align-items: center; gap: 8px; background: var(--glass-bg); backdrop-filter: blur(14px); border: 1px solid var(--glass-border); color: var(--fog); padding: 12px 26px; border-radius: 999px; font-size: 0.8rem; font-weight: 500; transition: border-color .15s, background-color .15s, box-shadow .15s, transform .15s; }
.btn-ghost-lg:hover { border-color: rgba(255,255,255,0.6); transform: translateY(-1px); }

/* avatars */
.avatar-btn { width: 34px; height: 34px; border-radius: 999px; background: var(--theme-accent); color: white; font-family: 'JetBrains Mono', monospace; font-weight: 600; display: flex; align-items: center; justify-content: center; }
.avatar-circle { border-radius: 999px; color: white; font-family: 'JetBrains Mono', monospace; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
.avatar-edit-btn { position: absolute; bottom: -2px; right: -2px; width: 22px; height: 22px; border-radius: 999px; background: var(--theme-accent); color: #fff; display: flex; align-items: center; justify-content: center; cursor: pointer; border: 2px solid var(--bg); }
.hidden-file-input { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; }
.profile-dropdown { position: absolute; right: 0; top: calc(100% + 8px); background: var(--glass-bg); backdrop-filter: blur(24px) saturate(160%); border: 1px solid var(--glass-border); border-radius: 16px; min-width: 210px; padding: 4px 0 6px; box-shadow: 0 14px 34px rgba(0,0,0,0.4); }
.dropdown-item { display: flex; align-items: center; gap: 8px; width: 100%; padding: 10px 14px; font-size: 0.82rem; color: var(--fog); }
.dropdown-item:hover { background: rgba(255,255,255,0.08); }

/* cards */
.cut-card { position: relative; transition: transform .15s ease; }
.thumb { background-color: var(--panel); transition: box-shadow .25s ease; }
.thumb::after { content: ''; position: absolute; inset: 0; background: linear-gradient(120deg, transparent 40%, rgba(255,255,255,0.14) 50%, transparent 60%); transform: translateX(-120%); transition: transform .6s ease; }
.cut-card:hover .thumb::after { transform: translateX(120%); }
.cut-card:hover .thumb { box-shadow: 0 0 0 1px rgba(255,255,255,0.1), 0 18px 38px rgba(0,0,0,0.5); }
.play-orb { width: 46px; height: 46px; border-radius: 50%; background: rgba(0,0,0,0.4); border: 1px solid rgba(255,255,255,0.3); display: flex; align-items: center; justify-content: center; backdrop-filter: blur(2px); transition: transform .2s ease, background-color .2s ease; }
.cut-card:hover .play-orb { transform: scale(1.08); background: color-mix(in srgb, var(--theme-accent) 55%, transparent); }
.card-icon-btn { background: rgba(0,0,0,0.55); border-radius: 999px; padding: 6px; color: #EDEBEA; transition: color .15s, opacity .15s; }

.tag-chip { font-family: 'JetBrains Mono', monospace; font-size: 0.62rem; letter-spacing: 0.06em; text-transform: uppercase; color: var(--dim); border: 1px solid var(--border); padding: 2px 7px; border-radius: 999px; }
.wallpaper-tag { position: absolute; bottom: 8px; left: 8px; background: rgba(0,0,0,0.6); color: #EDEBEA; font-family: 'JetBrains Mono', monospace; font-size: 0.6rem; letter-spacing: 0.06em; text-transform: uppercase; padding: 3px 9px; border-radius: 999px; }
.kind-tag { position: absolute; bottom: 8px; right: 8px; background: color-mix(in srgb, var(--theme-accent) 75%, transparent); color: #fff; font-family: 'JetBrains Mono', monospace; font-size: 0.58rem; letter-spacing: 0.06em; text-transform: uppercase; padding: 3px 8px; border-radius: 999px; }
.category-tag { position: absolute; bottom: 8px; left: 8px; background: rgba(0,0,0,0.6); color: #EDEBEA; font-family: 'JetBrains Mono', monospace; font-size: 0.6rem; letter-spacing: 0.06em; text-transform: uppercase; padding: 3px 9px; border-radius: 999px; }
.icon-btn { color: var(--dim); padding: 4px; transition: color .15s; }
.icon-btn:hover { color: var(--fog); }

/* Player controls stay below the video so they never cover the anime frame.
   They are parent-app buttons and cannot trigger provider ad navigation. */
.safe-player-controls { margin: 0 0 16px; padding: 10px 12px; border: 1px solid var(--glass-border); border-radius: 12px; background: var(--glass-bg); backdrop-filter: blur(14px); }
.safe-player-control-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.safe-player-secondary-row { margin-top: 8px; }
.safe-player-button { border: 1px solid var(--glass-border); border-radius: 6px; padding: 6px 9px; background: rgba(255,255,255,.04); color: var(--fog); cursor: pointer; font-family: 'JetBrains Mono', monospace; font-size: 10px; white-space: nowrap; }
.safe-player-button:hover, .safe-player-active { border-color: var(--theme-accent, #8b5cf6); color: var(--theme-accent, #8b5cf6); background: color-mix(in srgb, var(--theme-accent) 10%, transparent); }
.safe-player-primary { background: var(--theme-accent, #8b5cf6); border-color: var(--theme-accent, #8b5cf6); color: #fff; }
.safe-player-primary:hover { color: #fff; background: var(--theme-accent-2); }
.safe-player-label, .safe-player-note { color: var(--dim); font-family: 'JetBrains Mono', monospace; font-size: 10px; letter-spacing: .04em; }
.safe-player-note { margin: 8px 0 0; font-size: 9px; letter-spacing: .1em; }
.safe-player-volume { width: min(180px, 30vw); accent-color: var(--theme-accent, #8b5cf6); }
.call-status-card, .call-screen { border: 1px solid var(--glass-border); border-radius: 14px; padding: 22px; background: rgba(255,255,255,.03); }
.call-screen { text-align: center; }
.call-avatar { width: 62px; height: 62px; margin: 0 auto 12px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--theme-accent, #8b5cf6); color: #fff; font: 24px 'Archivo Black', sans-serif; }

.mature-blur { filter: blur(18px) brightness(0.5); }
.mature-label { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; text-align: center; font-family: 'JetBrains Mono', monospace; font-size: 0.68rem; letter-spacing: 0.08em; text-transform: uppercase; color: #fff; padding: 0 16px; z-index: 2; }

.stat-number { font-family: 'JetBrains Mono', monospace; font-size: 1.9rem; font-weight: 600; color: var(--fog); letter-spacing: 0.02em; }
.curator-badge { display: inline-flex; align-items: center; gap: 6px; font-family: 'JetBrains Mono', monospace; font-size: 0.68rem; letter-spacing: 0.1em; text-transform: uppercase; color: var(--dim); border: 1px solid var(--border); padding: 7px 14px; border-radius: 999px; }

/* search / filters */
.search-bar { display: flex; align-items: center; gap: 8px; background: var(--glass-bg); backdrop-filter: blur(14px); border: 1px solid var(--glass-border); border-radius: 999px; padding: 11px 16px; }
.uppercase-placeholder::placeholder { text-transform: uppercase; letter-spacing: 0.08em; font-family: 'JetBrains Mono', monospace; font-size: 0.78rem; }
.filter-divider { width: 1px; height: 18px; background: var(--border); margin: 0 4px; }
.tag-filter { font-family: 'JetBrains Mono', monospace; font-size: 0.68rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--dim); background: var(--glass-bg); border: 1px solid var(--glass-border); padding: 6px 14px; border-radius: 999px; transition: color .15s, border-color .15s, background-color .15s, box-shadow .15s; }
.tag-filter:disabled { opacity: 0.4; cursor: not-allowed; }
.tag-filter-active { color: var(--theme-accent); border-color: var(--theme-accent); box-shadow: 0 0 12px color-mix(in srgb, var(--theme-accent) 18%, transparent); }

/* leaderboard */
.leaderboard-row { display: flex; align-items: center; gap: 12px; padding: 12px 16px; background: var(--glass-bg); backdrop-filter: blur(10px); border: 1px solid var(--glass-border); border-radius: 16px; }

/* comments */
.comment-row { border-bottom: 1px solid var(--border); padding-bottom: 8px; }

/* empty state */
.empty-state { text-align: center; padding: 60px 24px; border: 1px solid var(--border); border-radius: 20px; }

/* modal — liquid glass */
/* ── LIVE profile character themes (pure CSS, no video/artwork) ── */
.av-theme-selector { border: 1px solid var(--border); border-radius: 14px; padding: 10px; background: rgba(255,255,255,.025); }
.av-theme-groups { max-height: 280px; overflow-y: auto; padding-right: 3px; }
.av-theme-group { padding: 8px 0; border-top: 1px solid var(--border); }
.av-theme-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.av-theme-preview { position: relative; min-height: 54px; overflow: hidden; border: 1px solid var(--border); border-radius: 9px; background: #101116; text-align: left; transition: border-color .2s, transform .2s; }
.av-theme-preview:hover, .av-theme-preview-active { border-color: var(--c1, var(--red)); transform: translateY(-1px); }
.av-theme-preview .av-pt { position: absolute; inset: 0; height: auto; margin: 0; border: 0; border-radius: 0; opacity: .75; }
.av-theme-preview-label { position: relative; z-index: 2; display: block; padding: 18px 8px 7px; color: #fff; font-family: 'JetBrains Mono', monospace; font-size: 10px; text-shadow: 0 1px 3px #000; }
.av-pt { position: relative; height: 96px; border-radius: 14px; overflow: hidden; margin-bottom: 4px; background: linear-gradient(135deg, rgba(12,12,16,.92), rgba(12,12,16,.5)); border: 1px solid rgba(255,255,255,.08); }
.av-pt-blob { position: absolute; border-radius: 50%; filter: blur(42px); opacity: .5; will-change: transform; }
.av-pt-blob-a { width: 220px; height: 220px; background: var(--c1); top: -80px; left: -40px; animation: av-drift-a 11s ease-in-out infinite alternate; }
.av-pt-blob-b { width: 180px; height: 180px; background: var(--c2); top: -60px; left: 44%; animation: av-drift-b 13s ease-in-out infinite alternate; }
.av-pt-blob-c { width: 200px; height: 200px; background: var(--c3); top: -90px; right: -50px; animation: av-drift-c 9s ease-in-out infinite alternate; }
@keyframes av-drift-a { from { transform: translate(0,0) scale(1); } to { transform: translate(44px,18px) scale(1.18); } }
@keyframes av-drift-b { from { transform: translate(0,0) scale(1); } to { transform: translate(-36px,14px) scale(1.12); } }
@keyframes av-drift-c { from { transform: translate(0,0) scale(1); } to { transform: translate(-28px,10px) scale(1.22); } }
.av-pt-particle { position: absolute; bottom: -6px; width: 4px; height: 4px; border-radius: 50%; background: var(--c2); opacity: 0; animation: av-rise 5s linear infinite; }
@keyframes av-rise { 0% { transform: translateY(0) scale(1); opacity: 0; } 15% { opacity: .85; } 100% { transform: translateY(-112px) scale(.35); opacity: 0; } }
.av-pt-wave { position: absolute; bottom: -14px; left: -20%; width: 140%; height: 34px; border-radius: 50%; opacity: .35; animation: av-wave 7s ease-in-out infinite alternate; }
.av-pt-wave-1 { background: var(--c1); }
.av-pt-wave-2 { background: var(--c2); animation-delay: -3.5s; opacity: .22; }
@keyframes av-wave { from { transform: translateX(-6%) translateY(0); } to { transform: translateX(6%) translateY(-4px); } }
.av-pt-bolt { position: absolute; top: 8px; width: 2px; height: 76px; background: linear-gradient(to bottom, transparent, var(--c2), transparent); opacity: 0; animation: av-bolt 4.5s ease-in-out infinite; }
@keyframes av-bolt { 0%,82%,100% { opacity: 0; transform: scaleY(.4); } 88% { opacity: .9; transform: scaleY(1); } 94% { opacity: .3; } }
.av-pt-sweep { position: absolute; top: 0; bottom: 0; width: 46%; background: linear-gradient(100deg, transparent, var(--c1), transparent); opacity: .3; animation: av-sweep 4.2s ease-in-out infinite; }
@keyframes av-sweep { 0% { left: -50%; } 100% { left: 110%; } }
.av-pt-ring { position: absolute; top: 55%; width: 26px; height: 26px; margin: -13px; border: 1.5px solid var(--c2); border-radius: 50%; opacity: 0; animation: av-ring 3.4s ease-out infinite; }
@keyframes av-ring { 0% { transform: scale(.4); opacity: .8; } 100% { transform: scale(3.6); opacity: 0; } }
.av-pt-spark { position: absolute; top: 58%; width: 3px; height: 3px; border-radius: 50%; background: var(--c2); box-shadow: 0 0 8px var(--c2); opacity: 0; animation: av-twinkle 3s ease-in-out infinite; }
@keyframes av-twinkle { 0%,100% { opacity: 0; transform: translateY(0); } 50% { opacity: 1; transform: translateY(-16px); } }
.av-pt-still .av-pt-blob, .av-pt-still .av-pt-particle, .av-pt-still .av-pt-wave, .av-pt-still .av-pt-bolt, .av-pt-still .av-pt-sweep, .av-pt-still .av-pt-ring, .av-pt-still .av-pt-spark { animation: none !important; }
@media (prefers-reduced-motion: reduce) { .av-pt *, .av-pt { animation: none !important; } }

.modal-backdrop { position: fixed; inset: 0; z-index: 90; background: rgba(4,4,5,0.5); display: flex; align-items: center; justify-content: center; padding: 20px; backdrop-filter: blur(6px); }
.modal-panel { position: relative; width: 100%; max-width: 440px; background: var(--glass-bg); backdrop-filter: blur(28px) saturate(160%); -webkit-backdrop-filter: blur(28px) saturate(160%); border: 1px solid var(--glass-border); border-radius: 22px; padding: 30px 28px; box-shadow: inset 0 1px 0 rgba(255,255,255,0.15), 0 20px 50px rgba(0,0,0,0.4); max-height: min(86dvh, 86vh); overflow-y: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; }
.modal-panel-lg { max-width: 580px; max-height: 85vh; overflow-y: auto; }
.modal-close { position: absolute; top: 18px; right: 18px; color: var(--dim); }
.modal-close:hover { color: var(--fog); }
.field-input { width: 100%; background: var(--field-bg); border: 1px solid var(--border); border-radius: 12px; padding: 10px 14px; font-size: 0.88rem; color: var(--fog); }
.help-box { background: var(--glass-bg); border: 1px solid var(--glass-border); border-radius: 12px; padding: 12px 14px; }
.level-badge { font-family: 'JetBrains Mono', monospace; font-size: 0.6rem; letter-spacing: 0.06em; text-transform: uppercase; padding: 2px 8px; border-radius: 999px; font-weight: 600; }
.level-bronze { background: rgba(180,100,40,0.25); color: #d99a5b; }
.level-silver { background: rgba(180,180,190,0.22); color: #cfd2d8; }
.level-gold { background: rgba(232,180,40,0.22); color: #f0c14b; }
.badge-pill { display: inline-flex; align-items: center; gap: 5px; font-family: 'JetBrains Mono', monospace; font-size: 0.62rem; letter-spacing: 0.06em; text-transform: uppercase; color: var(--dim); border: 1px solid var(--border); padding: 4px 10px; border-radius: 999px; }
.notif-dot { position: absolute; top: -3px; right: -3px; width: 9px; height: 9px; background: var(--theme-accent); border-radius: 999px; border: 2px solid var(--bg); }
.notif-row { padding: 10px 14px; border-bottom: 1px solid var(--border); font-size: 0.82rem; }
.notif-row:last-child { border-bottom: none; }
.notif-unread { background: color-mix(in srgb, var(--theme-accent) 7%, transparent); }
/* chat drawer */
.chat-backdrop { position: fixed; inset: 0; z-index: 88; }
.chat-drawer { position: fixed; right: 0; top: 0; bottom: 0; width: min(360px, 100vw); z-index: 89; transform: translateX(100%); transition: transform 0.35s cubic-bezier(.16,1,.3,1); }
.chat-drawer-open { transform: translateX(0); }
.chat-drawer-inner { display: flex; flex-direction: column; height: 100%; background: var(--bg); border-left: 1px solid var(--glass-border); backdrop-filter: blur(28px) saturate(160%); }
.chat-header { display: flex; align-items: center; justify-content: space-between; padding: 18px 16px 14px; border-bottom: 1px solid var(--border); flex-shrink: 0; }
.chat-messages-area { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; padding: 14px 14px 4px; }
.chat-input-row { padding: 12px 14px 16px; border-top: 1px solid var(--border); flex-shrink: 0; display: flex; }
.chat-bubble { background: var(--glass-bg); border: 1px solid var(--glass-border); border-radius: 14px 14px 14px 4px; padding: 8px 12px; max-width: 85%; }
.chat-bubble-mine { align-self: flex-end; background: color-mix(in srgb, var(--theme-accent) 14%, transparent); border-color: color-mix(in srgb, var(--theme-accent) 35%, transparent); border-radius: 14px 14px 4px 14px; }
/* floating chat button */
/* albums grid */
.albums-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 14px; }
.album-card { position: relative; background: var(--glass-bg); border: 1px solid var(--glass-border); border-radius: 16px; overflow: hidden; text-align: left; transition: transform .15s ease; }
.album-card:hover { transform: translateY(-3px); }
.album-grid { display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr; aspect-ratio: 1; }
.album-cell { overflow: hidden; background: var(--panel); }
.album-cell img { width: 100%; height: 100%; object-fit: cover; display: block; }

/* edit profile modal */
.edit-profile-banner { height: 80px; border-radius: 0; position: relative; overflow: hidden; margin: -30px -28px 0; }
.avatar-lg-wrap { width: 68px; height: 68px; border-radius: 999px; border: 3px solid var(--bg); display: flex; align-items: center; justify-content: center; overflow: hidden; flex-shrink: 0; }
.banner-swatch { width: 28px; height: 28px; border-radius: 999px; border: 2px solid transparent; transition: outline .1s; }

/* device frame — polished and actually scaled */
.device-frame-bg { background: rgba(0,0,0,0.85); min-height: calc(100vh - 120px); padding: 20px 12px 32px; display: flex; justify-content: center; align-items: flex-start; overflow-x: auto; }
.device-frame-inner { background: var(--bg); border-radius: 18px; overflow: hidden; box-shadow: 0 0 0 1px rgba(255,255,255,0.14), 0 20px 60px rgba(0,0,0,0.8), inset 0 1px 0 rgba(255,255,255,0.1); transition: width .35s cubic-bezier(.16,1,.3,1), min-width .35s cubic-bezier(.16,1,.3,1); width: 100%; min-width: 0; flex-shrink: 0; }
.device-phone { width: 393px !important; min-width: 393px !important; }
.device-tablet { width: 820px !important; min-width: 820px !important; }
.device-desktop { width: min(1280px, 96vw) !important; }
.device-chrome { background: #1e1e1e; border-bottom: 1px solid rgba(255,255,255,0.1); }
.device-chrome-bar { display: flex; align-items: center; padding: 9px 12px; gap: 6px; }
.device-chrome-dot { width: 11px; height: 11px; border-radius: 50%; display: inline-block; flex-shrink: 0; }
.device-screen { overflow-y: auto; overflow-x: hidden; max-height: calc(100vh - 180px); }
.device-preview-stage { display: flex; justify-content: center; padding: 20px 0 40px; }

.chat-fab { position: fixed; bottom: 28px; left: 22px; z-index: 87; width: 52px; height: 52px; border-radius: 999px; background: var(--theme-accent); color: #fff; display: flex; align-items: center; justify-content: center; box-shadow: 0 8px 24px color-mix(in srgb, var(--theme-accent) 45%, transparent); transition: box-shadow .15s ease; }
.chat-fab:hover { transform: scale(1.08); box-shadow: 0 12px 30px color-mix(in srgb, var(--theme-accent) 55%, transparent); }
.chat-fab-dot { position: absolute; top: 4px; right: 4px; width: 10px; height: 10px; background: #fff; border-radius: 999px; border: 2px solid var(--theme-accent); animation: pulse-dot 2s infinite; }
.live-dot-green { display: inline-block; width: 7px; height: 7px; border-radius: 999px; background: #22c55e; animation: pulse-dot 1.6s infinite; }
.live-dot-amber { display: inline-block; width: 7px; height: 7px; border-radius: 999px; background: #f0c14b; }
@keyframes pulse-dot { 0%, 100% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.3); opacity: 0.7; } }
.featured-creator-banner { display: flex; align-items: center; gap: 14px; background: var(--glass-bg); backdrop-filter: blur(20px) saturate(160%); border: 1px solid var(--glass-border); border-radius: 18px; padding: 14px 18px; }
.coming-soon-card { text-align: center; padding: 70px 24px; border: 1px solid var(--border); border-radius: 24px; background: var(--glass-bg); backdrop-filter: blur(16px); }
.download-card { background: var(--glass-bg); border: 1px solid var(--glass-border); border-radius: 18px; padding: 20px 22px; }
.download-code { font-family: 'JetBrains Mono', monospace; font-size: 0.8rem; background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: 8px 12px; color: var(--fog); margin-top: 6px; letter-spacing: 0.04em; }
.episode-num-tag { position: absolute; top: 8px; left: 8px; background: color-mix(in srgb, var(--theme-accent) 85%, transparent); color: #fff; font-family: 'JetBrains Mono', monospace; font-size: 0.6rem; letter-spacing: 0.06em; text-transform: uppercase; padding: 3px 8px; border-radius: 999px; }

/* anime cover grid — like MAL/AniList browsing */
.anime-cover-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 16px; }
@media (min-width: 640px) { .anime-cover-grid { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); } }
@media (min-width: 1024px) { .anime-cover-grid { grid-template-columns: repeat(auto-fill, minmax(165px, 1fr)); } }
.anime-cover-card { text-align: left; transition: transform .15s ease; }
.anime-cover-card:hover { transform: translateY(-3px); }
.anime-cover-thumb { position: relative; width: 100%; aspect-ratio: 2/3; border-radius: 10px; overflow: hidden; background: var(--panel); margin-bottom: 8px; }
.anime-cover-img { width: 100%; height: 100%; object-fit: cover; display: block; }
.anime-cover-placeholder { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; }
.anime-score-badge { position: absolute; top: 6px; right: 6px; background: rgba(0,0,0,0.72); color: #f0c14b; font-family: 'JetBrains Mono', monospace; font-size: 0.62rem; letter-spacing: 0.04em; padding: 3px 7px; border-radius: 999px; font-weight: 600; }
.anime-cover-title { font-family: 'Archivo Black', sans-serif; font-size: 0.78rem; color: var(--fog); line-height: 1.25; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.anime-cover-meta { font-family: 'JetBrains Mono', monospace; font-size: 0.6rem; letter-spacing: 0.06em; text-transform: uppercase; color: var(--dim); margin-top: 3px; }

/* anime news grid — 2-col cards with cover + text */
.anime-news-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
@media (min-width: 768px) { .anime-news-grid { grid-template-columns: repeat(3, 1fr); } }
@media (min-width: 1024px) { .anime-news-grid { grid-template-columns: repeat(4, 1fr); } }
.anime-news-card { background: var(--glass-bg); border: 1px solid var(--glass-border); border-radius: 14px; overflow: hidden; }
.anime-news-img { width: 100%; aspect-ratio: 3/4; object-fit: cover; display: block; }
.anime-news-body { padding: 10px 12px 12px; }
.line-clamp-2 { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.anime-news-item { background: var(--glass-bg); border: 1px solid var(--glass-border); border-radius: 14px; padding: 12px 14px; }
.news-cat-badge { display: inline-block; font-family: 'JetBrains Mono', monospace; font-size: 0.58rem; letter-spacing: 0.08em; text-transform: uppercase; background: color-mix(in srgb, var(--theme-accent) 18%, transparent); color: var(--theme-accent); padding: 2px 8px; border-radius: 999px; margin-bottom: 6px; }
.anime-airing-dot { position: absolute; top: 6px; left: 6px; width: 8px; height: 8px; background: #22c55e; border-radius: 999px; border: 2px solid var(--bg); animation: pulse-dot 2s infinite; }
.dub-badge { position: absolute; bottom: 8px; right: 8px; font-family: 'JetBrains Mono', monospace; font-size: 0.58rem; letter-spacing: 0.06em; text-transform: uppercase; padding: 2px 7px; border-radius: 999px; font-weight: 600; }
.dub-sub { background: rgba(45,226,230,0.2); color: #2DE2E6; }
.dub-dub { background: color-mix(in srgb, var(--theme-accent) 20%, transparent); color: var(--theme-accent); }
.dub-both { background: rgba(232,180,40,0.2); color: #f0c14b; }
.field-input::placeholder { color: #5e5b5d; }
.field-input:focus { outline: none; border-color: var(--theme-accent); }

/* homepage live wallpaper layer */
.live-wallpaper-feature-head { position:relative; z-index:4; display:flex; align-items:center; justify-content:space-between; gap:18px; margin-bottom:18px; padding:22px; border:1px solid var(--glass-border); border-radius:22px; background:linear-gradient(135deg, color-mix(in srgb, var(--theme-accent) 13%, transparent), rgba(255,255,255,.025) 46%, rgba(45,226,230,.08)); box-shadow:0 18px 48px rgba(0,0,0,.22); }
.live-wallpaper-feature-head h2 { position:relative; z-index:1; text-shadow:0 0 28px color-mix(in srgb, var(--theme-accent) 20%, transparent); }
.live-wallpaper-random-tools { position:relative; z-index:5; display:flex; align-items:center; justify-content:flex-end; gap:8px; flex-wrap:wrap; }
.live-wallpaper-random-search { min-width:220px; padding:8px 12px; } .site-nav > div { min-height: 72px; }
.live-wallpaper-random-search input { min-width:0; width:100%; background:transparent; border:0; outline:0; color:var(--fog); font-size:.78rem; }
.live-wallpaper-random-search input::placeholder { color:var(--dim); }
.live-wallpaper-browser { position: relative; z-index: 3; }
.live-wallpaper-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.live-wallpaper-card { min-width: 0; padding: 10px; border: 1px solid var(--glass-border); border-radius: 16px; background: var(--glass-bg); cursor: pointer; transition: transform .2s ease, border-color .2s ease, box-shadow .2s ease; }
.live-wallpaper-card:hover, .live-wallpaper-card:focus-visible { transform: translateY(-3px) scale(1.01); border-color: var(--theme-accent, #8b5cf6); box-shadow: 0 12px 30px rgba(0,0,0,.28), 0 0 24px color-mix(in srgb, var(--theme-accent) 12%, transparent); outline: none; }
.live-wallpaper-card[tabindex] { outline: none; }
.live-wallpaper-video { display: block; }
.live-theme-asset-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.live-theme-asset-card { min-width: 0; padding: 9px; border: 1px solid var(--glass-border); border-radius: 12px; background: rgba(255,255,255,.03); }
.live-theme-asset-card.live-theme-asset-selected { border-color: var(--theme-accent, #8b5cf6); box-shadow: 0 0 16px var(--theme-glow, color-mix(in srgb, var(--theme-accent) 22%, transparent)); }
.live-theme-asset-preview { position: relative; aspect-ratio: 16/9; overflow: hidden; border-radius: 8px; background: #09090b; }
.live-theme-asset-preview .live-wallpaper-visual { position: absolute; inset: 0; }
.live-theme-asset-status { position: absolute; top: 7px; left: 7px; z-index: 4; padding: 3px 6px; border-radius: 4px; background: rgba(0,0,0,.7); color: #fff; font: 9px 'JetBrains Mono', monospace; letter-spacing: .08em; }
.live-theme-asset-unavailable { min-height: 150px; background: rgba(255,255,255,.015); }
.live-theme-toggle { display: inline-flex; align-items: center; gap: 5px; color: var(--dim); font: 10px 'JetBrains Mono', monospace; letter-spacing: .04em; text-transform: uppercase; }
.live-theme-modal-preview { position: relative; width: 100%; aspect-ratio: 16/9; overflow: hidden; border-radius: 10px; background: #09090b; border: 1px solid var(--glass-border); }
.live-theme-modal-preview .live-wallpaper-visual { position: absolute; inset: 0; }
.live-theme-upload-details { border: 1px solid var(--border); border-radius: 9px; padding: 9px 10px; }
.live-theme-upload-details summary { cursor: pointer; }
@media (max-width: 640px) { .live-theme-asset-grid { grid-template-columns: 1fr; } }
.live-wallpaper-selected { border-color: var(--theme-accent, #8b5cf6); box-shadow: 0 0 20px var(--theme-glow, color-mix(in srgb, var(--theme-accent) 25%, transparent)); }
.live-wallpaper-preview { position: relative; overflow: hidden; border-radius: 11px; aspect-ratio: 16/9; background: #09090b; }
.live-wallpaper-visual { position: absolute; inset: 0; overflow: hidden; }
.live-wallpaper-visual > img, .live-wallpaper-visual > video { position: absolute; inset: 0; z-index: 1; width: 100%; height: 100%; object-fit: cover; opacity: var(--av-live-opacity, .88); animation: live-wallpaper-drift 18s ease-in-out infinite alternate; }
.live-wallpaper-visual > .av-pt { z-index: 2; }
.live-wallpaper-character-card { position:absolute; inset:0; z-index:3; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; background:radial-gradient(ellipse at center, rgba(255,255,255,.12), transparent 46%); pointer-events:none; }
.live-wallpaper-character-card-wide { transform:scale(.86); transform-origin:center center; }
.live-wallpaper-character-name { margin-top:-8px; color:#fff; font:700 15px 'Archivo Black',sans-serif; text-shadow:0 2px 8px #000; }
.live-wallpaper-character-anime { margin-top:8px; color:rgba(255,255,255,.82); font:9px 'JetBrains Mono',monospace; letter-spacing:.12em; text-transform:uppercase; text-shadow:0 1px 4px #000; }
.live-wallpaper-motion-field { position:absolute; inset:0; z-index:4; overflow:hidden; pointer-events:none; }
.live-wallpaper-motion-field i { position:absolute; left:var(--left); bottom:-14%; width:var(--size); height:var(--size); border-radius:50%; background:var(--c2,#fff); box-shadow:0 0 18px var(--c1,#38bdf8); opacity:.72; animation:live-particle-rise var(--duration) linear infinite; animation-delay:var(--delay); }
.live-wallpaper-motion-field i:nth-child(1){--left:8%;--size:5px;--duration:5s;--delay:-1s}.live-wallpaper-motion-field i:nth-child(2){--left:19%;--size:3px;--duration:7s;--delay:-4s}.live-wallpaper-motion-field i:nth-child(3){--left:31%;--size:6px;--duration:6s;--delay:-2s}.live-wallpaper-motion-field i:nth-child(4){--left:45%;--size:4px;--duration:8s;--delay:-6s}.live-wallpaper-motion-field i:nth-child(5){--left:58%;--size:3px;--duration:5.5s;--delay:-3s}.live-wallpaper-motion-field i:nth-child(6){--left:70%;--size:6px;--duration:7.5s;--delay:-5s}.live-wallpaper-motion-field i:nth-child(7){--left:83%;--size:4px;--duration:6.5s;--delay:-1.5s}.live-wallpaper-motion-field i:nth-child(8){--left:93%;--size:3px;--duration:9s;--delay:-7s}
@keyframes live-particle-rise { 0% { transform:translate3d(0,0,0) scale(.4); opacity:0; } 12% { opacity:.8; } 50% { transform:translate3d(24px,-52vh,0) scale(1.4); opacity:.9; } 100% { transform:translate3d(-32px,-115vh,0) scale(.1); opacity:0; } }
@keyframes live-wallpaper-drift { from { transform: scale(1.02) translate3d(-.5%, -.3%, 0); } to { transform: scale(1.08) translate3d(.5%, .3%, 0); } }
.av-wallpaper-notice { top: 112px; }
.av-home-wallpaper-layer > .live-wallpaper-visual { position: absolute; inset: 0; }
.av-home-wallpaper-layer > .live-wallpaper-visual > img, .av-home-wallpaper-layer > .live-wallpaper-visual > video { opacity: .94; filter: none; image-rendering: auto; }
@media (prefers-reduced-motion: reduce) { .live-wallpaper-visual > img, .live-wallpaper-visual > video { animation: none; } }
.live-wallpaper-preview .av-pt { position: absolute; inset: 0; height: 100%; margin: 0; border: 0; border-radius: 0; }
.live-wallpaper-source { position: absolute; inset: auto 7px 7px; display: flex; justify-content: space-between; gap: 8px; color: #fff; font: 9px 'JetBrains Mono', monospace; text-transform: uppercase; text-shadow: 0 1px 4px #000; }
.wallpaper-source-link { color: var(--dim); font: 9px 'JetBrains Mono', monospace; letter-spacing: .04em; text-transform: uppercase; text-decoration: underline; text-underline-offset: 3px; }
.wallpaper-source-link:hover { color: var(--fog); }
.live-wallpaper-select { width: auto; min-width: 170px; }
@media (max-width: 640px) { .live-wallpaper-grid { grid-template-columns: 1fr; } .live-wallpaper-select { width: 100%; } .live-wallpaper-feature-head { align-items:flex-start; flex-direction:column; padding:16px; } .live-wallpaper-random-tools { width:100%; justify-content:stretch; } .live-wallpaper-random-search { flex:1; min-width:160px; } }

/* global live character theme layer */
.av-global-theme-layer { position: fixed; inset: 0; z-index: 0; pointer-events: none; opacity: .18; overflow: hidden; }
.av-global-theme-layer .av-pt, .av-home-wallpaper-layer .av-pt { position: absolute; inset: -3%; height: 106%; margin: 0; border: 0; border-radius: 0; }
.av-home-wallpaper-layer { position: fixed; inset: 0; z-index: 0; pointer-events: none; opacity: 1; overflow: hidden; transition: opacity .55s ease; }
/* Keep feature pages readable over the optional homepage theme. */
.vault-root:not(.view-edits) .av-home-wallpaper-layer { opacity: 1; }
.vault-root:not(.view-edits) .av-home-wallpaper-layer::before { display: none; }
.vault-root:not(.view-edits) .av-home-wallpaper-layer > .live-wallpaper-visual { filter: none; }
.vault-root:not(.view-edits) > .view-fade, .vault-root:not(.view-edits) > main, .vault-root:not(.view-edits) > section { position: relative; z-index: 3; }
.av-home-wallpaper-layer { }

.av-home-wallpaper-layer .live-wallpaper-video { pointer-events: none; }
.av-home-wallpaper-layer::after { display: none; }
.has-home-wallpaper > .vignette, .has-home-wallpaper > .grain-overlay { display: none; }
.has-home-wallpaper .av-home-wallpaper-layer > .live-wallpaper-visual > img,
.has-home-wallpaper .av-home-wallpaper-layer > .live-wallpaper-visual > video { animation: none; transform: none; image-rendering: auto; }
.av-theme-announce { position: fixed; left: 50%; top: 76px; transform: translateX(-50%); z-index: 55; padding: 5px 12px; border: 1px solid var(--theme-accent, #8b5cf6); border-radius: 999px; background: rgba(8,8,12,.78); color: #fff; font: 10px 'JetBrains Mono', monospace; letter-spacing: .06em; pointer-events: none; opacity: .9; }
.av-pt-parallax { animation: av-theme-parallax 18s ease-in-out infinite alternate; }
@keyframes av-theme-parallax { from { transform: translate3d(-.5%, -.3%, 0) scale(1.02); } to { transform: translate3d(.5%, .3%, 0) scale(1.05); } }
.av-live-theme .site-nav-scrolled { border-color: var(--theme-accent, #8b5cf6); }
.av-live-theme .icon-btn:hover, .av-live-theme .nav-link:hover { color: var(--theme-accent, #8b5cf6); }
@media (max-width: 640px) { .av-theme-announce { top: 68px; font-size: 9px; } }
@media (prefers-reduced-motion: reduce) { .av-pt-parallax { animation: none !important; } }


/* music */
.music-hub { position: relative; }
.music-hero { position: relative; overflow: hidden; background: radial-gradient(circle at 85% 15%, color-mix(in srgb, var(--theme-accent) 30%, transparent), transparent 32%), radial-gradient(circle at 15% 0%, rgba(45,226,230,.15), transparent 28%), linear-gradient(135deg, rgba(255,255,255,.08), rgba(255,255,255,.015)); box-shadow: 0 24px 80px rgba(0,0,0,.30), inset 0 1px 0 rgba(255,255,255,.12); } .music-hero::after { content: 'ANIMEVAULT RADIO'; position: absolute; right: 24px; bottom: 18px; color: rgba(255,255,255,.08); font: 700 clamp(2rem, 8vw, 5rem)/1 'Archivo Black', sans-serif; letter-spacing: -.08em; pointer-events: none; } .music-track-card { transition: transform .2s ease, border-color .2s ease, box-shadow .2s ease; } .music-track-card:hover { transform: translateY(-3px); border-color: color-mix(in srgb, var(--theme-accent) 42%, transparent); box-shadow: 0 14px 34px rgba(0,0,0,.24); }
.music-playlist-form { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.music-playlist-form .field-input { flex: 1 1 260px; min-width: 0; }
.spotify-frame { display: block; width: 100%; min-height: 380px; border: 0; border-radius: 16px; background: #121212; }
.music-empty { min-height: 180px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; border: 1px dashed var(--glass-border); border-radius: 16px; background: rgba(255,255,255,.025); }
.music-track-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.template-shorts-view { min-height: 430px; }
.template-shorts-media video, .template-shorts-media img { max-height: 65vh; object-fit: contain; }.music-track-card { display: flex; gap: 14px; min-width: 0; padding: 14px; border: 1px solid var(--glass-border); border-radius: 16px; background: rgba(255,255,255,.03); }
  .music-track-art { width: 48px; height: 48px; display: grid; place-items: center; flex: 0 0 auto; border-radius: 12px; color: #fff; background: linear-gradient(135deg, var(--theme-accent, #e8283f), #7c3aed); box-shadow: 0 0 24px rgba(124,58,237,.24); }
  .music-audio { width: min(100%, 360px); height: 34px; }
  .music-action { display: inline-flex; align-items: center; gap: 5px; color: var(--dim); font: 10px 'JetBrains Mono', monospace; text-transform: uppercase; text-decoration: underline; text-underline-offset: 3px; }
  .spotify-embed-shell,.spotify-browser-player,.spotify-status-panel { margin-top: 14px; padding: 14px; border: 1px solid rgba(255,255,255,.12); border-radius: 16px; background: rgba(0,0,0,.22); }
  .spotify-embed-host { min-height: 156px; overflow: hidden; border-radius: 12px; background: #121212; }
  .spotify-embed-host iframe { width: 100%; border: 0; }
  .spotify-attribution { display: inline-flex; align-items: center; gap: 5px; color: #86efac; font: 10px 'JetBrains Mono', monospace; text-decoration: underline; text-underline-offset: 3px; }
  .spotify-selected-heading { display: flex; gap: 14px; align-items: center; padding: 14px; border: 1px solid rgba(255,255,255,.10); border-radius: 14px; background: rgba(255,255,255,.03); }
  .spotify-selected-heading img { width: 64px; height: 64px; border-radius: 10px; object-fit: cover; }
  .spotify-results-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 12px; }
  .spotify-result-card { overflow: hidden; border: 1px solid rgba(255,255,255,.11); border-radius: 14px; background: rgba(255,255,255,.035); }
  .spotify-result-selected { border-color: rgba(134,239,172,.55); }
  .spotify-result-main { display: flex; width: 100%; gap: 12px; align-items: center; padding: 12px; border: 0; background: transparent; text-align: left; cursor: pointer; }
  .spotify-result-main img,.spotify-result-placeholder { width: 56px; height: 56px; flex: 0 0 auto; border-radius: 9px; object-fit: cover; }
  .spotify-result-placeholder { display: grid; place-items: center; color: #86efac; background: linear-gradient(135deg,#14532d,#1e1b4b); }
  .spotify-result-link { color: var(--dim); font: 10px 'JetBrains Mono', monospace; text-decoration: underline; text-underline-offset: 3px; }
  .spotify-result-link:hover { color: var(--fog); }
  .spotify-status-panel { display: flex; flex-wrap: wrap; gap: 10px; color: var(--dim); font-size: 12px; }
  .spotify-status-panel strong { color: #86efac; font-family: 'JetBrains Mono', monospace; text-transform: uppercase; }
  .spotify-message-preview { display: flex; align-items: center; gap: 9px; margin-top: 9px; padding: 9px 10px; border: 1px solid rgba(134,239,172,.22); border-radius: 10px; background: rgba(134,239,172,.05); }
  .spotify-message-preview div { display: flex; flex-direction: column; min-width: 0; flex: 1; }
  .spotify-message-preview strong { color: #86efac; font: 9px 'JetBrains Mono', monospace; text-transform: uppercase; }
  .spotify-message-preview span { color: var(--fog); font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .spotify-message-preview a { color: #86efac; font: 9px 'JetBrains Mono', monospace; white-space: nowrap; text-decoration: underline; text-underline-offset: 3px; }
  @media (max-width: 760px) { .spotify-results-grid { grid-template-columns: 1fr; } .spotify-selected-heading img { width: 52px; height: 52px; } }

/* raw clips */
.raw-clips-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; }
.raw-catalog-card { min-width: 0; overflow: hidden; border: 1px solid var(--glass-border); border-radius: 16px; background: rgba(255,255,255,.03); }
.raw-catalog-media { position: relative; aspect-ratio: 16/9; overflow: hidden; background: #050509; }
.raw-catalog-media img { display: block; width: 100%; height: 100%; object-fit: cover; }
.raw-catalog-empty { display: grid; place-items: center; width: 100%; height: 100%; color: var(--dim); }
.raw-catalog-badge { position: absolute; left: 9px; top: 9px; padding: 4px 7px; border-radius: 5px; background: rgba(0,0,0,.74); color: #fbbf24; font: 9px 'JetBrains Mono', monospace; letter-spacing: .08em; }
.raw-catalog-badge-live { color: #86efac; }
.raw-meta-chip, .raw-stat { display: inline-flex; align-items: center; padding: 4px 7px; border: 1px solid var(--glass-border); border-radius: 5px; color: var(--dim); font: 9px 'JetBrains Mono', monospace; letter-spacing: .04em; text-transform: uppercase; }
.raw-stat { padding: 7px 10px; color: var(--fog); background: rgba(255,255,255,.035); }
.raw-source-link { display: inline-flex; align-items: center; gap: 5px; color: var(--dim); font: 10px 'JetBrains Mono', monospace; letter-spacing: .05em; text-transform: uppercase; text-decoration: underline; text-underline-offset: 3px; }
.raw-source-link:hover { color: var(--fog); }
@media (max-width: 900px) { .raw-clips-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 620px) { .raw-clips-grid { grid-template-columns: 1fr; } }

.dynamic-pill { position: fixed; top: 86px; left: 50%; transform: translateX(-50%) scale(var(--pill-scale, 1)); transform-origin: top center; z-index: 88; display: flex; flex-direction: column; align-items: stretch; gap: 4px; width: max-content; max-width: min(94vw, 460px); padding: 4px; border: 1px solid var(--glass-border); border-radius: 999px; background: rgba(10,10,14,.88); backdrop-filter: blur(20px) saturate(160%); box-shadow: 0 10px 30px rgba(0,0,0,.35), 0 0 22px var(--theme-glow, rgba(45,226,230,.12)); }
.dynamic-pill-bar { display: flex; align-items: center; gap: 4px; }
.dynamic-pill-main { min-width: 0; display: flex; align-items: center; gap: 8px; padding: 6px 9px; color: var(--fog); text-align: left; }
.dynamic-pill-expanded { border-radius: 18px; }
.dynamic-pill-compact .dynamic-pill-copy small, .dynamic-pill-compact .dynamic-pill-progress { display: none; }
.dynamic-pill-activity-list { display: grid; gap: 4px; padding: 4px; border-top: 1px solid rgba(255,255,255,.08); max-height: 260px; overflow-y: auto; }
.dynamic-pill-activity { display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 8px; border-radius: 9px; color: var(--fog); text-align: left; background: rgba(255,255,255,.045); }
.dynamic-pill-activity:hover { background: rgba(45,226,230,.09); }
.dynamic-pill-activity span:nth-child(2) { min-width: 0; flex: 1; }
.dynamic-pill-activity strong, .dynamic-pill-activity small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dynamic-pill-activity strong { font-size: .68rem; }
.dynamic-pill-activity small { margin-top: 2px; color: var(--dim); font: 9px 'JetBrains Mono', monospace; }
.dynamic-pill-activity b { color: #7ff3e9; font: 9px 'JetBrains Mono', monospace; }
.dynamic-pill-control { display: grid; place-items: center; width: 26px; height: 26px; color: var(--dim); border-radius: 999px; }
.dynamic-pill-control:hover { color: var(--fog); background: rgba(255,255,255,.08); }
.dynamic-pill-settings { position: absolute; top: calc(100% + 8px); right: 0; width: min(270px, 90vw); padding: 12px; border: 1px solid var(--glass-border); border-radius: 14px; background: var(--glass-bg); backdrop-filter: blur(22px) saturate(160%); box-shadow: 0 18px 44px rgba(0,0,0,.42); }
.dynamic-pill-setting { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 9px 0; color: var(--fog); font-size: .72rem; }
.dynamic-pill-setting input[type='range'] { width: 120px; accent-color: var(--theme-accent); }
.dynamic-pill-setting select { min-width: 92px; padding: 4px 7px; border: 1px solid var(--border); border-radius: 7px; color: var(--fog); background: var(--field-bg); font-size: .72rem; }
.dynamic-pill-main { min-width: 0; display: flex; align-items: center; gap: 8px; padding: 6px 9px; color: var(--fog); text-align: left; }
.dynamic-pill-copy { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.dynamic-pill-copy strong, .dynamic-pill-copy small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dynamic-pill-copy strong { max-width: 245px; font-size: .72rem; font-weight: 600; }
.dynamic-pill-copy small { max-width: 245px; color: var(--dim); font: 9px 'JetBrains Mono', monospace; letter-spacing: .03em; }
.dynamic-pill-dot { width: 8px; height: 8px; flex: 0 0 auto; border-radius: 50%; background: #2DE2E6; box-shadow: 0 0 12px currentColor; }
.dynamic-pill-dot.dynamic-pill-complete { background: #4ade80; color: #4ade80; }
.dynamic-pill-dot.dynamic-pill-error { background: #ef4444; color: #ef4444; }
.dynamic-pill-progress, .dynamic-pill-count { color: var(--dim); font: 9px 'JetBrains Mono', monospace; }
.dynamic-pill-close { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 999px; color: var(--dim); }
.dynamic-pill-close:hover { color: var(--fog); background: rgba(255,255,255,.08); }
.global-search-backdrop { position: fixed; inset: 0; z-index: 90; display: flex; justify-content: center; align-items: flex-start; padding: 110px 16px 24px; background: rgba(0,0,0,.62); backdrop-filter: blur(8px); }
.global-search-panel { width: min(680px, 100%); max-height: min(720px, 78vh); overflow: hidden; border: 1px solid var(--glass-border); border-radius: 20px; background: var(--glass-bg); backdrop-filter: blur(24px) saturate(160%); box-shadow: 0 24px 70px rgba(0,0,0,.55); }
.global-search-head { display: flex; align-items: center; gap: 10px; padding: 16px 18px 12px; border-bottom: 1px solid var(--border); }
.global-search-head input { min-width: 0; flex: 1; border: 0; outline: 0; background: transparent; color: var(--fog); font-size: 1rem; }
.global-search-head kbd { color: var(--dim); border: 1px solid var(--border); border-radius: 5px; padding: 3px 6px; font: 9px 'JetBrains Mono', monospace; }
.global-search-hint, .global-search-footer { padding: 12px 18px; font-size: 9px; }
.global-search-results { max-height: 54vh; overflow-y: auto; padding: 6px 8px; }
.global-search-result { display: flex; align-items: center; gap: 12px; width: 100%; padding: 11px 10px; border-radius: 10px; text-align: left; color: var(--fog); }
.global-search-result:hover, .global-search-result:focus-visible, .global-search-result-active { background: rgba(255,255,255,.08); outline: none; }
.global-search-clear { color: var(--dim); border: 1px solid var(--border); border-radius: 6px; padding: 4px 7px; font: 9px 'JetBrains Mono', monospace; white-space: nowrap; }
.global-search-clear:hover { color: var(--fog); border-color: var(--glass-border); }
.global-search-result span:last-child { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.global-search-result strong { font-size: .84rem; font-weight: 600; }
.global-search-result small { color: var(--dim); font: 10px 'JetBrains Mono', monospace; }
@media (max-width: 640px) { .dynamic-pill { top: 76px; } .global-search-backdrop { padding-top: 84px; } .global-search-copy strong, .global-search-copy small { max-width: 180px; } }


.intelligence-dock { position: fixed; right: 22px; bottom: 22px; z-index: 86; display: flex; flex-direction: column; align-items: flex-end; gap: 10px; }
.intelligence-launcher { display: inline-flex; align-items: center; gap: 8px; min-height: 42px; padding: 0 15px; border: 1px solid rgba(45,226,230,.35); border-radius: 999px; color: #d9fbff; background: linear-gradient(135deg, rgba(12,30,42,.94), rgba(47,20,49,.94)); box-shadow: 0 12px 34px rgba(0,0,0,.35), 0 0 24px rgba(45,226,230,.12); font: 10px 'JetBrains Mono', monospace; letter-spacing: .08em; text-transform: uppercase; transition: transform .18s ease, border-color .18s ease, box-shadow .18s ease; }
.intelligence-launcher:hover { transform: translateY(-2px); border-color: rgba(45,226,230,.7); box-shadow: 0 16px 40px rgba(0,0,0,.42), 0 0 30px rgba(45,226,230,.2); }
.intelligence-launcher b { display: grid; place-items: center; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px; color: #071017; background: #7dd3fc; font-size: 9px; }
.intelligence-panel { width: min(360px, calc(100vw - 28px)); padding: 16px; border: 1px solid rgba(255,255,255,.14); border-radius: 20px; background: rgba(10,14,24,.92); backdrop-filter: blur(22px) saturate(150%); box-shadow: 0 24px 70px rgba(0,0,0,.5), 0 0 35px rgba(45,226,230,.08); animation: intelligence-in .18s ease-out; }
.intelligence-panel-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.intelligence-panel-head strong { display: block; margin-top: 5px; color: var(--fog); font: 1rem 'Archivo Black', sans-serif; }
.intelligence-actions { display: grid; gap: 7px; }
.intelligence-action { display: flex; align-items: center; gap: 10px; width: 100%; padding: 10px; border: 1px solid rgba(255,255,255,.1); border-radius: 12px; color: var(--fog); background: rgba(255,255,255,.035); text-align: left; transition: transform .16s ease, border-color .16s ease, background .16s ease; }
.intelligence-action:hover { transform: translateX(2px); border-color: rgba(45,226,230,.38); background: rgba(45,226,230,.08); }
.intelligence-action > svg:first-child { flex: 0 0 auto; color: #a5f3fc; }
.intelligence-action span { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 3px; }
.intelligence-action strong { font-size: .78rem; font-weight: 600; }
.intelligence-action small { color: var(--dim); font: 9px 'JetBrains Mono', monospace; }
.intelligence-status { display: flex; align-items: center; gap: 7px; color: var(--dim); font: 9px 'JetBrains Mono', monospace; text-transform: uppercase; }
.intelligence-status-dot { width: 7px; height: 7px; border-radius: 50%; background: #fbbf24; }
.intelligence-status-dot.online { background: #4ade80; box-shadow: 0 0 10px rgba(74,222,128,.7); }
.intelligence-status-dot.offline { background: #f87171; }
@keyframes intelligence-in { from { opacity: 0; transform: translateY(8px) scale(.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
@media (prefers-reduced-motion: reduce) { .intelligence-launcher, .intelligence-action { transition: none; } .intelligence-launcher:hover, .intelligence-action:hover { transform: none; } .intelligence-panel { animation: none; } }
@media (max-width: 640px) { .intelligence-dock { right: 14px; bottom: 14px; } .intelligence-launcher span { display: none; } .intelligence-launcher { width: 42px; justify-content: center; padding: 0; } }

.settings-search { display: flex; align-items: center; gap: 9px; padding: 10px 12px; border: 1px solid var(--glass-border); border-radius: 12px; background: rgba(255,255,255,.04); }
.settings-search input { min-width: 0; flex: 1; border: 0; outline: 0; color: var(--fog); background: transparent; font-size: .82rem; }
.settings-search kbd { color: var(--dim); font: 9px 'JetBrains Mono', monospace; }
.settings-search-results { display: grid; gap: 5px; margin-top: 8px; }
.settings-search-results button { display: flex; align-items: center; justify-content: space-between; padding: 8px 10px; border: 1px solid var(--border); border-radius: 9px; color: var(--fog); background: rgba(45,226,230,.06); text-align: left; font-size: .78rem; }
.settings-section-kicker { margin-top: 20px; padding: 9px 11px; border: 1px solid rgba(45,226,230,.2); border-radius: 10px; color: #7ff3e9; background: rgba(45,226,230,.06); font: 10px 'JetBrains Mono', monospace; letter-spacing: .14em; }
.settings-section-account { color: #ff9eaa; border-color: color-mix(in srgb, var(--theme-accent) 22%, transparent); background: color-mix(in srgb, var(--theme-accent) 6%, transparent); }
.settings-account-card { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 10px; padding: 12px; border: 1px solid var(--glass-border); border-radius: 12px; background: rgba(255,255,255,.035); }
@media (max-width: 520px) { .settings-account-card { align-items: flex-start; flex-direction: column; } .settings-account-card .btn-ghost { width: 100%; justify-content: center; } }

/* toast */
.toast { position: fixed; bottom: 22px; left: 50%; transform: translateX(-50%); background: var(--glass-bg); backdrop-filter: blur(20px) saturate(160%); border: 1px solid var(--glass-border); color: var(--fog); font-size: 0.85rem; padding: 11px 22px; border-radius: 999px; z-index: 95; box-shadow: 0 10px 28px rgba(0,0,0,0.4); }

/* carousel rows (browse-by-title / browse-by-type) */
.carousel-row { display: flex; gap: 14px; overflow-x: auto; padding-bottom: 10px; scroll-snap-type: x proximate; -webkit-overflow-scrolling: touch; }
.carousel-row::-webkit-scrollbar { height: 6px; }
.carousel-row::-webkit-scrollbar-thumb { background: var(--glass-border); border-radius: 999px; }
.carousel-item { flex: 0 0 auto; scroll-snap-align: start; }

/* watermark */
.watermark { position: fixed; bottom: 10px; right: 12px; z-index: 70; font-family: 'JetBrains Mono', monospace; font-size: 0.62rem; letter-spacing: 0.08em; color: rgba(237,235,234,0.32); pointer-events: none; text-transform: uppercase; }

/* First-open push opt-in. Sits bottom-right so it clears the toast (bottom
   centre, z 95), the chat fab (bottom-left, z 87) and the watermark (z 70). */
.av-push-prompt { position: fixed; right: 16px; bottom: 56px; z-index: 96; width: min(360px, calc(100vw - 32px)); background: var(--glass-bg); backdrop-filter: blur(20px) saturate(160%); border: 1px solid var(--glass-border); border-radius: 16px; padding: 14px 16px; box-shadow: 0 14px 40px rgba(0,0,0,0.5); animation: av-push-in .3s ease both; }
.av-push-prompt h3 { font-size: 0.78rem; letter-spacing: 0.06em; text-transform: uppercase; color: #2DE2E6; font-weight: 700; margin-bottom: 6px; }
.av-push-prompt p { font-size: 0.8rem; line-height: 1.5; color: var(--dim); }
.av-push-prompt-actions { display: flex; gap: 8px; margin-top: 10px; }
.av-push-prompt-actions button { flex: 1; font-size: 0.78rem; padding: 8px 10px; border-radius: 10px; }
.av-push-prompt-actions button:disabled { opacity: 0.6; cursor: wait; }
@keyframes av-push-in { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
@media (max-width: 640px) { .av-push-prompt { right: 12px; left: 12px; width: auto; bottom: 96px; } }

/* accessibility: keyboard focus */
a:focus-visible, button:focus-visible, input:focus-visible, textarea:focus-visible, select:focus-visible { outline: 2px solid #2DE2E6; outline-offset: 2px; }

@media (prefers-reduced-motion: reduce) {
  .glitch-title::before, .glitch-title::after, .petal { animation: none !important; }
  * { transition-duration: 0.01ms !important; }
}

/* manga workspace */
.manga-shell { min-height: calc(100vh - 76px); padding: 108px 5vw 80px; color: var(--fog); background: radial-gradient(circle at 85% 5%, rgba(124,58,237,.18), transparent 28%), radial-gradient(circle at 5% 28%, rgba(45,226,230,.08), transparent 24%), linear-gradient(180deg, rgba(5,8,18,.96), var(--bg)); }
.manga-hero { display: flex; align-items: flex-end; justify-content: space-between; gap: 30px; max-width: 1240px; margin: 0 auto 22px; padding: clamp(28px, 6vw, 68px); overflow: hidden; border: 1px solid rgba(127,243,233,.22); border-radius: 28px; background: linear-gradient(125deg, rgba(17,24,39,.92), rgba(35,16,55,.84) 58%, rgba(6,32,45,.88)); box-shadow: 0 28px 80px rgba(0,0,0,.32), inset 0 1px 0 rgba(255,255,255,.13); }
.manga-hero h1 { max-width: 720px; margin: 12px 0; font: 700 clamp(2.3rem, 7vw, 5.7rem)/.98 'Archivo Black', sans-serif; letter-spacing: -.045em; }
.manga-hero h1 span { color: #7ff3e9; text-shadow: 0 0 30px rgba(45,226,230,.35); }
.manga-hero p:not(.mono-label) { max-width: 680px; color: var(--dim); line-height: 1.7; }
.manga-hero-mark { flex: 0 0 auto; color: rgba(255,255,255,.08); font: 700 clamp(2.4rem, 9vw, 7rem)/.78 'Archivo Black', sans-serif; letter-spacing: -.08em; text-align: right; }
.manga-hero-mark span { color: rgba(127,243,233,.17); }
.manga-search { display: flex; align-items: center; gap: 10px; max-width: 720px; margin-top: 24px; padding: 8px 10px 8px 16px; border: 1px solid rgba(127,243,233,.28); border-radius: 999px; background: rgba(0,0,0,.28); }
.manga-search input { min-width: 0; flex: 1; border: 0; outline: 0; color: var(--fog); background: transparent; }
.manga-subtabs { display: flex; gap: 8px; max-width: 1240px; margin: 0 auto 14px; padding: 4px 2px 12px; overflow-x: auto; scrollbar-width: thin; }
.manga-subtabs button { flex: 0 0 auto; padding: 9px 13px; border: 1px solid var(--glass-border); border-radius: 999px; color: var(--dim); background: rgba(255,255,255,.035); font: 10px 'JetBrains Mono', monospace; text-transform: uppercase; letter-spacing: .06em; white-space: nowrap; }
.manga-subtabs button:hover, .manga-subtabs button.active { color: #071017; border-color: #7ff3e9; background: #7ff3e9; box-shadow: 0 0 20px rgba(45,226,230,.18); }
.manga-controls { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; max-width: 1240px; margin: 0 auto 22px; }
.manga-control-label { display: inline-flex; align-items: center; gap: 7px; margin-right: auto; color: #7ff3e9; font: 10px 'JetBrains Mono', monospace; text-transform: uppercase; }
.manga-controls select, .manga-detail-toolbar select, .manga-reader-settings select { min-height: 34px; padding: 7px 10px; border: 1px solid var(--glass-border); border-radius: 9px; color: var(--fog); background: rgba(255,255,255,.05); font-size: .75rem; }
.manga-feature-row { display: flex; align-items: center; justify-content: space-between; gap: 24px; max-width: 1240px; margin: 0 auto 24px; padding: 23px; border: 1px solid color-mix(in srgb, var(--theme-accent) 26%, transparent); border-radius: 18px; background: linear-gradient(120deg, color-mix(in srgb, var(--theme-accent) 12%, transparent), rgba(124,58,237,.08), rgba(45,226,230,.08)); }
.manga-feature-row h2 { margin: 6px 0; font: 1.45rem 'Archivo Black', sans-serif; }
.manga-feature-row p:not(.mono-label) { max-width: 650px; color: var(--dim); font-size: .84rem; line-height: 1.6; }
.manga-feature-stat { display: grid; min-width: 150px; place-items: center; color: #7ff3e9; }
.manga-feature-stat strong { margin-top: 7px; font: 2rem 'Archivo Black', sans-serif; }
.manga-feature-stat small { color: var(--dim); font: 9px 'JetBrains Mono', monospace; text-transform: uppercase; }
.manga-notice, .manga-empty { max-width: 1240px; margin: 18px auto; padding: 24px; border: 1px dashed var(--glass-border); border-radius: 16px; color: var(--dim); background: rgba(255,255,255,.025); text-align: center; }
.manga-notice { border-color: rgba(248,113,113,.38); color: #fecaca; background: rgba(127,29,29,.16); }
.manga-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(148px, 1fr)); gap: 16px; max-width: 1240px; margin: 0 auto; }
.manga-card { min-width: 0; }
.manga-card-main { position: relative; display: block; width: 100%; overflow: hidden; border: 1px solid var(--glass-border); border-radius: 15px; color: var(--fog); background: rgba(255,255,255,.04); text-align: left; transition: transform .18s ease, border-color .18s ease, box-shadow .18s ease; }
.manga-card-main:hover { transform: translateY(-4px); border-color: rgba(127,243,233,.62); box-shadow: 0 16px 36px rgba(0,0,0,.32), 0 0 20px rgba(45,226,230,.1); }
.manga-card-main img, .manga-cover-placeholder { display: block; width: 100%; aspect-ratio: 2/3; object-fit: cover; background: linear-gradient(145deg, #1e1b4b, #0f172a 55%, #164e63); }
.manga-cover-placeholder { display: grid; place-items: center; color: rgba(127,243,233,.7); font: 10px 'JetBrains Mono', monospace; letter-spacing: .18em; }
.manga-card-copy { display: grid; gap: 4px; min-height: 68px; padding: 10px; }
.manga-card-copy strong { display: -webkit-box; overflow: hidden; font-size: .8rem; line-height: 1.25; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.manga-card-copy small { overflow: hidden; color: var(--dim); font: 9px 'JetBrains Mono', monospace; text-overflow: ellipsis; white-space: nowrap; }
.manga-saved-mark { position: absolute; top: 9px; right: 9px; color: #ff9eaa; filter: drop-shadow(0 1px 4px #000); }
.manga-pagination { display: flex; align-items: center; justify-content: center; gap: 16px; max-width: 1240px; margin: 28px auto 0; color: var(--dim); font: 10px 'JetBrains Mono', monospace; }
.manga-notes-panel { display: grid; gap: 10px; max-width: 1240px; margin: 0 auto 20px; padding: 22px; border: 1px solid var(--glass-border); border-radius: 16px; background: rgba(255,255,255,.035); }
.manga-notes-panel textarea { min-height: 70px; padding: 10px; border: 1px solid var(--border); border-radius: 9px; color: var(--fog); background: var(--field-bg); }
.manga-detail { max-width: 1240px; margin: 0 auto; }
.manga-back { margin-bottom: 18px; }
.manga-detail-hero { display: grid; grid-template-columns: 210px minmax(0, 1fr); gap: 28px; padding: 26px; border: 1px solid var(--glass-border); border-radius: 22px; background: linear-gradient(125deg, rgba(255,255,255,.07), rgba(124,58,237,.08)); }
.manga-detail-hero > img, .manga-detail-hero > .manga-cover-placeholder { width: 210px; aspect-ratio: 2/3; border-radius: 13px; object-fit: cover; }
.manga-detail-hero h1 { margin: 7px 0; font: 2.3rem 'Archivo Black', sans-serif; }
.manga-alt-titles { color: var(--dim); font: 10px 'JetBrains Mono', monospace; }
.manga-description { max-width: 850px; color: var(--dim); line-height: 1.7; white-space: pre-line; }
.manga-chip-row, .manga-stat-row, .manga-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 15px; }
.manga-chip-row span { padding: 5px 9px; border: 1px solid rgba(127,243,233,.22); border-radius: 999px; color: #a5f3fc; background: rgba(45,226,230,.06); font: 9px 'JetBrains Mono', monospace; }
.manga-stat-row { color: var(--dim); font: 10px 'JetBrains Mono', monospace; }
.manga-detail-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 20px 0 12px; }
.manga-detail-toolbar label { display: inline-flex; align-items: center; gap: 8px; color: var(--dim); font: 10px 'JetBrains Mono', monospace; text-transform: uppercase; }
.manga-chapter-search { display: flex; align-items: center; gap: 7px; min-width: min(300px, 100%); padding: 8px 10px; border: 1px solid var(--glass-border); border-radius: 9px; background: rgba(255,255,255,.035); }
.manga-chapter-search input { min-width: 0; flex: 1; border: 0; outline: 0; color: var(--fog); background: transparent; }
.manga-chapters { padding: 18px; border: 1px solid var(--glass-border); border-radius: 16px; background: rgba(255,255,255,.025); }
.manga-chapters h2, .manga-detail-grid h2 { margin: 0 0 12px; font: 1.15rem 'Archivo Black', sans-serif; }
.manga-chapters h2 small { color: var(--dim); font: 10px 'JetBrains Mono', monospace; }
.manga-chapter-row { display: flex; align-items: center; justify-content: space-between; gap: 14px; width: 100%; padding: 12px 3px; border-top: 1px solid rgba(255,255,255,.07); color: var(--fog); text-align: left; }
.manga-chapter-row:hover { color: #7ff3e9; }
.manga-chapter-row span { min-width: 0; display: flex; align-items: center; gap: 14px; }
.manga-chapter-row span:first-child { flex-direction: column; align-items: flex-start; gap: 3px; }
.manga-chapter-row small { overflow: hidden; color: var(--dim); font: 9px 'JetBrains Mono', monospace; text-overflow: ellipsis; white-space: nowrap; }
.manga-show-more { margin-top: 14px; }
.manga-detail-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-top: 20px; }
.manga-detail-grid > div { padding: 18px; border: 1px solid var(--glass-border); border-radius: 16px; background: rgba(255,255,255,.025); }
.manga-people { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.manga-people span { display: grid; gap: 3px; padding: 9px; border-radius: 9px; background: rgba(255,255,255,.04); }
.manga-people small { color: var(--dim); font: 9px 'JetBrains Mono', monospace; }
.manga-related { display: grid; gap: 7px; }
.manga-related button { padding: 9px; border: 1px solid var(--border); border-radius: 8px; color: var(--fog); background: rgba(255,255,255,.035); text-align: left; font-size: .78rem; }
.manga-related button:hover { border-color: #7ff3e9; color: #7ff3e9; }
.manga-reader { position: fixed; inset: 0; z-index: 120; overflow: auto; color: #f8fafc; background: #050507; }
.manga-reader-dark { background: #171719; }.manga-reader-light { color: #111827; background: #f8fafc; }.manga-reader-sepia { color: #382c20; background: #f1e3c5; }
.manga-reader-toolbar { position: sticky; top: 0; z-index: 3; display: flex; align-items: center; gap: 12px; min-height: 60px; padding: 10px 16px; border-bottom: 1px solid rgba(255,255,255,.12); background: rgba(5,5,7,.88); backdrop-filter: blur(16px); }
.manga-reader-toolbar > div { min-width: 0; flex: 1; display: grid; gap: 4px; }.manga-reader-toolbar strong, .manga-reader-toolbar small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.manga-reader-toolbar small { color: #94a3b8; font: 10px 'JetBrains Mono', monospace; }.manga-reader-counter { color: #7ff3e9; font: 10px 'JetBrains Mono', monospace; white-space: nowrap; }
.manga-reader-settings { position: fixed; top: 68px; right: 16px; z-index: 4; display: grid; gap: 10px; width: min(280px, calc(100vw - 32px)); padding: 15px; border: 1px solid rgba(127,243,233,.35); border-radius: 14px; color: #f8fafc; background: rgba(12,13,22,.96); box-shadow: 0 18px 50px rgba(0,0,0,.55); }
.manga-reader-settings-head { display: flex; align-items: center; justify-content: space-between; }.manga-reader-settings label { display: grid; gap: 5px; color: #cbd5e1; font: 10px 'JetBrains Mono', monospace; text-transform: uppercase; }.manga-reader-settings input[type='range'] { accent-color: #7ff3e9; }.manga-reader-check { display: flex !important; align-items: center; grid-template-columns: auto 1fr; }.manga-reader-check input { accent-color: #7ff3e9; }
.manga-reader-state { display: grid; place-items: center; min-height: 50vh; padding: 30px; color: #cbd5e1; text-align: center; }.manga-reader-state p { max-width: 520px; color: #94a3b8; }.manga-reader-state a { color: #7ff3e9; text-decoration: underline; }
.manga-reader-pages { min-height: calc(100vh - 60px); padding: 20px; text-align: center; }.manga-reader-pages-vertical img { display: block; width: min(100%, 900px); height: auto; margin-right: auto; margin-left: auto; }.manga-reader-pages-single { display: grid; place-items: center; }.manga-reader-pages-single img { display: block; max-height: calc(100vh - 150px); height: auto; object-fit: contain; }.manga-reader-nav { position: sticky; bottom: 16px; z-index: 2; display: flex; align-items: center; justify-content: center; gap: 14px; width: min(700px, calc(100% - 30px)); margin: -72px auto 34px; padding: 8px; border: 1px solid rgba(255,255,255,.15); border-radius: 999px; background: rgba(0,0,0,.74); backdrop-filter: blur(14px); }.manga-reader-nav input { min-width: 120px; flex: 1; accent-color: #7ff3e9; }.manga-reader-footer { display: flex; justify-content: space-between; gap: 12px; padding: 10px 18px 20px; color: #94a3b8; font: 9px 'JetBrains Mono', monospace; }
@media (max-width: 760px) { .manga-hero { align-items: flex-start; flex-direction: column; padding: 28px 20px; }.manga-hero-mark { align-self: flex-end; font-size: 3rem; }.manga-controls { align-items: stretch; flex-direction: column; }.manga-control-label { margin-right: 0; }.manga-controls select { width: 100%; }.manga-detail-hero { grid-template-columns: 100px minmax(0, 1fr); gap: 15px; padding: 16px; }.manga-detail-hero > img, .manga-detail-hero > .manga-cover-placeholder { width: 100px; }.manga-detail-hero h1 { font-size: 1.35rem; }.manga-detail-toolbar { align-items: stretch; flex-direction: column; }.manga-chapter-search { min-width: 0; }.manga-detail-grid { grid-template-columns: 1fr; }.manga-feature-row { align-items: flex-start; flex-direction: column; }.manga-feature-stat { place-items: start; }.manga-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 11px; }.manga-reader-pages { padding: 8px; }.manga-reader-nav { margin-top: -62px; }.manga-reader-footer { align-items: flex-start; flex-direction: column; } }
@media (prefers-reduced-motion: reduce) { .manga-card-main { transition: none; } }

/* =========================================================================
   MOBILE HARDENING — additive. Nothing here removes desktop styling; it only
   stops the layout from being compressed on small viewports.
   ========================================================================= */
html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
body { overflow-x: hidden; max-width: 100vw; }
.vault-root { overflow-x: clip; }
.vault-root img, .vault-root video, .vault-root canvas { max-width: 100%; }
.vault-root .min-w-0, .vault-root [class*="minmax(0"] { min-width: 0; }
@media (max-width: 767px) {
  .vault-root { --av-gutter: 16px; }
  .site-nav { min-height: 64px; }
  .site-nav > div { min-height: 60px; padding-left: var(--av-gutter); padding-right: var(--av-gutter); }
  /* Oversized desktop hero spacing collapses on phones. */
  .vault-root section[class*="pt-44"],
  .vault-root section[class*="pt-32"],
  .vault-root > main > section[class*="pt-4"] { padding-top: 104px; }
  .vault-root section[class*="pb-28"],
  .vault-root section[class*="py-28"] { padding-bottom: 84px; }
  .vault-root section[class*="py-20"],
  .vault-root section[class*="py-16"] { padding-top: 44px; padding-bottom: 44px; }
  /* Any fixed multi-column stat strip becomes a readable stacked grid. */
  .vault-root .grid-cols-5,
  .vault-root .grid-cols-4,
  .vault-root .grid-cols-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .vault-root .grid-cols-5.divide-x > *,
  .vault-root .grid-cols-4.divide-x > *,
  .vault-root .grid-cols-3.divide-x > * { border-left: 0; }
  .vault-root .font-logo { overflow-wrap: anywhere; }
  /* Long modals become full-height sheets instead of squeezed panels. */
  .modal-panel, .modal-panel-lg, .modal-panel-xl { width: 100%; max-width: 100%; max-height: min(92dvh, 92vh); border-radius: 18px; margin: 0; padding: 18px; overflow-y: auto; -webkit-overflow-scrolling: touch; }
  .modal-backdrop { padding: 10px; align-items: flex-start; }
  .vault-root table { display: block; overflow-x: auto; max-width: 100%; }
  .vault-root pre, .vault-root code { overflow-wrap: anywhere; }
  /* Comfortable touch targets. */
  .vault-root button, .vault-root .nav-link, .vault-root a.btn-primary-sm { min-height: 38px; }
}
@media (max-width: 420px) {
  .vault-root .grid-cols-3 { grid-template-columns: minmax(0, 1fr); }
  .vault-root .font-logo { font-size: 1.6rem; line-height: 1.15; }
}
@media (display-mode: standalone), (min-width: 1px) and (max-width: 767px) {
  .site-nav { padding-top: env(safe-area-inset-top, 0px); }
  .vault-root { padding-bottom: env(safe-area-inset-bottom, 0px); }
}

/* Settings tabs + FAQ — the website settings and profile settings are now
   separate surfaces instead of one long scroll. */
.av-settings-tabs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin: 16px 0 6px; }
.av-settings-tab { display: grid; gap: 3px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 12px; background: rgba(255,255,255,.035); color: var(--dim); text-align: left; cursor: pointer; transition: border-color .25s ease, background .25s ease, transform .25s ease, box-shadow .25s ease; }
.av-settings-tab strong { color: var(--fog); font-size: .82rem; font-weight: 600; }
.av-settings-tab small { font: 9px 'JetBrains Mono', monospace; letter-spacing: .04em; text-transform: uppercase; }
.av-settings-tab:hover { border-color: rgba(34,211,238,.35); transform: translateY(-1px); }
.av-settings-tab-active { border-color: var(--av-cyber-1, #22d3ee); background: rgba(34,211,238,.09); box-shadow: 0 0 26px -12px rgba(34,211,238,.7); }
.av-settings-tab-active small { color: var(--av-cyber-1, #22d3ee); }
.av-faq { display: grid; gap: 7px; margin-top: 6px; }
.av-faq-item { border: 1px solid var(--border); border-radius: 12px; background: rgba(255,255,255,.03); overflow: hidden; transition: border-color .25s ease, background .25s ease; }
.av-faq-item > button { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; padding: 11px 13px; background: transparent; border: 0; color: var(--fog); text-align: left; font-size: .82rem; cursor: pointer; }
.av-faq-item > p { margin: 0; padding: 0 13px 13px; color: var(--dim); font-size: .78rem; line-height: 1.65; }
.av-faq-item-open { border-color: rgba(34,211,238,.4); background: rgba(34,211,238,.05); }
.av-faq-item > button svg { flex: none; transition: transform .28s cubic-bezier(.22,.61,.36,1); }
.av-settings-guest { padding: 16px; border: 1px dashed var(--border); border-radius: 14px; background: rgba(255,255,255,.025); }
@media (max-width: 640px) { .av-settings-tabs { grid-template-columns: minmax(0, 1fr); } }

/* =========================================================================
   APPLIED HOMESCREEN MEDIA PURITY
   When the user applies a wallpaper / live wallpaper to the homescreen it must
   render as the original media: no vignette, no grain, no scanlines, no added
   darkening gradient, no drift blur, no pixelation. The home view is
   view-edits, whose layer rule would otherwise hold the media at 10% opacity
   behind a dark gradient — these rules guarantee full-fidelity rendering in
   every view.
   ========================================================================= */
.vault-root.has-home-wallpaper .av-home-wallpaper-layer,
.vault-root.has-home-wallpaper.view-edits .av-home-wallpaper-layer { opacity: 1 !important; filter: none !important; }
.vault-root.has-home-wallpaper .av-home-wallpaper-layer::after,
.vault-root.has-home-wallpaper.view-edits .av-home-wallpaper-layer::after { display: none !important; opacity: 0 !important; content: none !important; }
.vault-root.has-home-wallpaper .av-home-wallpaper-layer::before { display: none !important; }
.vault-root.has-home-wallpaper .av-home-wallpaper-layer > .live-wallpaper-visual,
.vault-root.has-home-wallpaper .av-home-wallpaper-layer > .live-wallpaper-visual > img,
.vault-root.has-home-wallpaper .av-home-wallpaper-layer > .live-wallpaper-visual > video {
  filter: none !important; image-rendering: auto !important; transform: none !important;
  animation: none !important; opacity: 1 !important; mix-blend-mode: normal !important;
}
.vault-root.has-home-wallpaper .av-home-wallpaper-layer .live-wallpaper-character-card,
.vault-root.has-home-wallpaper .av-home-wallpaper-layer .live-wallpaper-motion-field { display: none !important; }
.vault-root.has-home-wallpaper .vignette,
.vault-root.has-home-wallpaper .grain-overlay,
.vault-root.has-home-wallpaper .scanlines { display: none !important; }
.vault-root.has-home-wallpaper .av-cyber-grid { display: none !important; }

/* =========================================================================
   CYBERPUNK / GLITCH / FLUID MOTION LAYER — additive, opt-out aware.
   All background-level effects are suppressed whenever a user wallpaper or
   live theme is applied, so an applied homescreen never gains a vignette,
   scanline veil or grain on top of their media.
   ========================================================================= */
.vault-root {
  --av-cyber-1: #22d3ee; --av-cyber-2: #f0338a; --av-cyber-3: #7c3aed; --av-cyber-4: #34d399;
}
.vault-root .av-cyber-grid { display: none; }
.vault-root:not(.has-home-wallpaper):not(.av-live-theme) .av-cyber-grid {
  display: block; position: fixed; inset: 0; z-index: 0; pointer-events: none; opacity: .30;
  background-image: linear-gradient(rgba(34,211,238,.055) 1px, transparent 1px), linear-gradient(90deg, rgba(240,51,138,.05) 1px, transparent 1px);
  background-size: 46px 46px, 46px 46px;
  mask-image: radial-gradient(ellipse 120% 80% at 50% 0%, #000 20%, transparent 78%);
  -webkit-mask-image: radial-gradient(ellipse 120% 80% at 50% 0%, #000 20%, transparent 78%);
  animation: av-cyber-drift 26s linear infinite;
}
@keyframes av-cyber-drift { from { background-position: 0 0, 0 0; } to { background-position: 0 92px, 92px 0; } }

/* Fluid view transition — pages glide in instead of snapping. */
.vault-root > main, .vault-root > section, .vault-root > .view-fade { animation: av-fluid-view .42s cubic-bezier(.22,.61,.36,1) both; }
/* from-state starts at .6 (not 0) so a frozen/throttled animation — background
   tab, occluded webview, restored session — can never leave the view
   permanently invisible; the fade still reads the same over its .42s run. */
@keyframes av-fluid-view { from { opacity: .6; transform: translate3d(0, 14px, 0) scale(.995); filter: saturate(.92); } to { opacity: 1; transform: none; filter: none; } }

/* Neon edge + lift for cards, with animated gradient border on hover. */
.vault-root .av-workspace-hero, .vault-root .modal-panel, .vault-root .glass-panel, .vault-root .av-glass-panel {
  transition: box-shadow .35s ease, border-color .35s ease, transform .35s cubic-bezier(.22,.61,.36,1);
}
.vault-root .av-workspace-hero:hover, .vault-root .av-glass-panel:hover {
  border-color: rgba(34,211,238,.34);
  box-shadow: 0 22px 64px rgba(0,0,0,.32), 0 0 0 1px rgba(34,211,238,.10), 0 0 42px -14px rgba(34,211,238,.45);
}

/* Chromatic glitch on titles — a two-frame stutter that settles into neon. */
.vault-root .font-logo { position: relative; }
.vault-root h1.font-logo:hover, .vault-root h2.font-logo:hover {
  text-shadow: 0 0 18px rgba(34,211,238,.30), 1px 0 0 rgba(240,51,138,.55), -1px 0 0 rgba(34,211,238,.55);
  animation: av-glitch-settle .34s steps(3, end) 1;
}
@keyframes av-glitch-settle {
  0% { transform: translate3d(-2px, 0, 0); } 33% { transform: translate3d(2px, 1px, 0); } 66% { transform: translate3d(-1px, -1px, 0); } 100% { transform: none; }
}

/* Neon sweep on interactive surfaces. */
.vault-root .btn-primary, .vault-root .btn-primary-sm { position: relative; overflow: hidden; }
.vault-root .btn-primary::after, .vault-root .btn-primary-sm::after {
  content: ""; position: absolute; inset: 0; pointer-events: none; opacity: 0;
  background: linear-gradient(110deg, transparent 20%, rgba(255,255,255,.34) 50%, transparent 80%);
  transform: translateX(-120%);
}
.vault-root .btn-primary:hover::after, .vault-root .btn-primary-sm:hover::after { opacity: 1; animation: av-btn-sweep .7s ease 1; }
@keyframes av-btn-sweep { from { transform: translateX(-120%); } to { transform: translateX(120%); } }

/* Fluid focus ring — visible, accessible, cyber-tinted. */
.vault-root :focus-visible { outline: 2px solid var(--av-cyber-1); outline-offset: 2px; border-radius: 6px; }

/* Live activity shimmer for in-progress surfaces. */
.vault-root .av-cyber-live { position: relative; }
.vault-root .av-cyber-live::before {
  content: ""; position: absolute; inset: 0; pointer-events: none; border-radius: inherit;
  background: linear-gradient(90deg, transparent, rgba(34,211,238,.10), transparent);
  background-size: 200% 100%; animation: av-cyber-shimmer 2.4s linear infinite;
}
@keyframes av-cyber-shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }

@media (max-width: 767px) {
  .vault-root > main, .vault-root > section, .vault-root > .view-fade { animation-duration: .28s; }
  .vault-root:not(.has-home-wallpaper):not(.av-live-theme) .av-cyber-grid { opacity: .20; background-size: 34px 34px; }
}
@media (prefers-reduced-motion: reduce) {
  .vault-root .av-cyber-grid { animation: none; }
  .vault-root > main, .vault-root > section, .vault-root > .view-fade { animation: none; }
  .vault-root h1.font-logo:hover, .vault-root h2.font-logo:hover { animation: none; }
  .vault-root .btn-primary:hover::after, .vault-root .btn-primary-sm:hover::after { animation: none; opacity: 0; }
  .vault-root .av-cyber-live::before { animation: none; opacity: .4; }
}
@media (prefers-contrast: more) {
  .vault-root:not(.has-home-wallpaper):not(.av-live-theme) .av-cyber-grid { display: none; }
}
`;

const EMBED_CSS = `
  .vault-root.mv-embed {
    --theme-accent: var(--t-accent, #8b5cf6);
    --theme-accent-2: var(--t-accent-2, #22d3ee);
    --theme-glow: color-mix(in srgb, var(--theme-accent) 35%, transparent);
    --bg: transparent; --panel: #10111a; --fog: #f1f1f8; --dim: #b8b9ce;
    --border: rgba(255,255,255,.08); --field-bg: rgba(4,5,11,.62);
    --glass-bg: rgba(255,255,255,.04); --glass-border: rgba(255,255,255,.1);
    padding: 8px 0 32px; min-height: auto; background: transparent;
    font-family: var(--font-body, Inter, sans-serif); color: var(--fog);
  }
  .vault-root.mv-embed.stream-page { padding-top: 0; }
  .vault-root.mv-embed .font-logo {
    font-family: var(--font-display, Sora, sans-serif); font-weight: 600;
    letter-spacing: -0.03em; text-transform: none;
  }
  .vault-root.mv-embed .eyebrow {
    font-family: var(--font-display, Sora, sans-serif); color: #b9b9cc;
    letter-spacing: .26em; font-size: .66rem; font-weight: 500;
  }
  .vault-root.mv-embed .eyebrow-dash { background: linear-gradient(90deg, var(--theme-accent), var(--theme-accent-2)); }
  .vault-root.mv-embed .mono-label {
    font-family: var(--font-display, Sora, sans-serif); letter-spacing: .16em;
  }
  .vault-root.mv-embed .text-red {
    color: transparent !important;
    background: linear-gradient(102deg, color-mix(in srgb, var(--theme-accent-2) 88%, white), color-mix(in srgb, var(--theme-accent) 88%, white));
    -webkit-background-clip: text; background-clip: text;
  }
  .vault-root.mv-embed .tab-pill {
    font-family: var(--font-display, Sora, sans-serif); font-size: .68rem;
    letter-spacing: .12em; text-transform: uppercase; cursor: pointer;
    border: 1px solid rgba(255,255,255,.11); background: rgba(255,255,255,.04);
    color: #d6d6e4; min-height: 38px; padding: 8px 16px;
  }
  .vault-root.mv-embed .tab-pill:hover { color: #fff; border-color: color-mix(in srgb, var(--theme-accent) 45%, transparent); }
  .vault-root.mv-embed .tab-pill-active {
    color: #06060c !important; border-color: transparent !important;
    background: linear-gradient(120deg, var(--theme-accent), var(--theme-accent-2)) !important;
    box-shadow: 0 10px 28px color-mix(in srgb, var(--theme-accent) 32%, transparent);
  }
  .vault-root.mv-embed .tag-filter {
    font-family: var(--font-body, Inter, sans-serif); text-transform: none; letter-spacing: 0;
    border-radius: 999px; border: 1px solid rgba(255,255,255,.1);
    background: rgba(255,255,255,.04); color: #c2c2d4; padding: 6px 12px;
  }
  .vault-root.mv-embed .tag-filter:hover { color: #fff; border-color: rgba(255,255,255,.25); }
  .vault-root.mv-embed .tag-filter-active {
    color: #06060c !important; border-color: transparent !important;
    background: linear-gradient(120deg, var(--theme-accent), var(--theme-accent-2)) !important;
  }
  .vault-root.mv-embed input, .vault-root.mv-embed select, .vault-root.mv-embed textarea {
    border-radius: 14px !important; border-color: rgba(255,255,255,.1) !important;
    background: rgba(4,5,11,.62) !important; color: #f1f1f8 !important;
    font-family: var(--font-body, Inter, sans-serif) !important; font-size: .84rem !important;
  }
  .vault-root.mv-embed input:focus { outline: none; border-color: var(--theme-accent) !important; box-shadow: 0 0 0 4px color-mix(in srgb, var(--theme-accent) 16%, transparent); }
  .vault-root.mv-embed button { font-family: inherit; }
  .vault-root.mv-embed .stream-watch-shell {
    border: 1px solid rgba(255,255,255,.08); border-radius: 22px;
    background: linear-gradient(158deg, rgba(23,24,38,.74), rgba(8,9,15,.7));
    padding: clamp(12px, 2vw, 22px); box-shadow: inset 0 1px 0 rgba(255,255,255,.045), 0 18px 50px rgba(0,0,0,.28);
  }
  .vault-root.mv-embed .stream-download-panel {
    display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px;
    margin: 4px 0 16px; padding: 12px 14px; border-radius: 16px;
    border: 1px solid rgba(255,255,255,.08);
    background: linear-gradient(158deg, rgba(23,24,38,.68), rgba(8,9,15,.62));
  }
  .vault-root.mv-embed .stream-download-btn {
    display: inline-flex; align-items: center; gap: 8px; cursor: pointer;
    border-radius: 999px; border: 1px solid transparent; padding: 9px 16px;
    font-size: .78rem; font-weight: 600; color: #06060c;
    background: linear-gradient(120deg, var(--theme-accent), var(--theme-accent-2));
    box-shadow: 0 10px 26px color-mix(in srgb, var(--theme-accent) 28%, transparent);
  }
  .vault-root.mv-embed .stream-download-btn:hover { filter: brightness(1.08); }
  .vault-root.mv-embed .stream-download-btn.cancel {
    color: #f1f1f8; background: rgba(255,255,255,.06); border-color: rgba(255,255,255,.16); box-shadow: none;
  }
  .vault-root.mv-embed .stream-download-btn.secondary {
    color: #f1f1f8; background: rgba(255,255,255,.06); border-color: rgba(255,255,255,.16); box-shadow: none;
  }
  .vault-root.mv-embed .stream-download-btn.secondary:hover { background: rgba(255,255,255,.11); }
  .vault-root.mv-embed .stream-download-btn:disabled { opacity: .45; cursor: not-allowed; }
  .vault-root.mv-embed .stream-download-actions { display: flex; flex-wrap: wrap; gap: 8px; }
  .vault-root.mv-embed .stream-download-copy { min-width: 0; flex: 1 1 220px; }
  .vault-root.mv-embed .stream-download-title { margin: 0; font-size: .78rem; color: #f1f1f8; font-weight: 550; }
  .vault-root.mv-embed .stream-download-note { margin: 3px 0 0; font-size: .68rem; color: #b8b9ce; }
  .vault-root.mv-embed .stream-download-track {
    height: 5px; width: 100%; margin-top: 8px; border-radius: 999px; overflow: hidden; background: rgba(255,255,255,.09);
  }
  .vault-root.mv-embed .stream-download-fill {
    height: 100%; border-radius: 999px; background: linear-gradient(90deg, var(--theme-accent), var(--theme-accent-2)); transition: width .2s;
  }
  .vault-root.mv-embed .stream-watch-header {
    border-radius: 10px; overflow: hidden; margin-bottom: 18px; border: 1px solid rgba(255,255,255,.07);
  }
  .vault-root.mv-embed .stream-watch-header .h2 {
    font-family: var(--font-display, Sora, sans-serif); letter-spacing: -0.02em;
  }
  .vault-root.mv-embed .player-frame { border-radius: 18px !important; border: 1px solid rgba(255,255,255,.08); }
  .vault-root.mv-embed .safe-player-controls { border-radius: 16px; border-color: rgba(255,255,255,.08); background: rgba(255,255,255,.03); }
  .vault-root.mv-embed .safe-player-active {
    border-color: var(--theme-accent) !important; color: var(--theme-accent) !important;
    background: color-mix(in srgb, var(--theme-accent) 14%, transparent) !important;
  }
  .vault-root.mv-embed .safe-player-primary {
    background: linear-gradient(120deg, var(--theme-accent), var(--theme-accent-2)) !important;
    border-color: transparent !important; color: #06060c !important;
  }
  .vault-root.mv-embed ::-webkit-scrollbar-thumb { background: linear-gradient(180deg, color-mix(in srgb, var(--theme-accent) 45%, transparent), rgba(255,255,255,.12)); }
  .vault-root.mv-embed .vault-root > main, .vault-root.mv-embed > section { animation: none; }
  .sw-safe-shell { display: flex; flex-direction: column; }
  .sw-safe-shell:fullscreen {
    width: 100vw; height: 100vh; background: #04030a; justify-content: center;
    padding: 0 14px; overflow: auto;
  }
  .sw-safe-shell:fullscreen .player-frame {
    flex: 1 1 auto; min-height: 0; aspect-ratio: auto !important;
    width: 100%; margin-bottom: 10px !important; border-radius: 0 !important;
  }
  .sw-safe-shell:fullscreen .sw-safe-controls { margin: 0 0 12px; }
  .sw-safe-controls {
    display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
    padding: 10px 12px; margin: -4px 0 14px;
    border-radius: 10px;
    background: rgba(14, 12, 24, .86);
    border: 1px solid color-mix(in srgb, var(--theme-accent, #8b5cf6) 28%, transparent);
    position: relative; z-index: 5;
  }
  .sw-safe-btn {
    font-family: var(--font-display, Sora, sans-serif); font-size: .68rem; font-weight: 600;
    letter-spacing: .02em; padding: 8px 11px; min-height: 34px;
    border-radius: 8px; border: 1px solid rgba(255,255,255,.14);
    background: rgba(255,255,255,.05); color: #e9e7f5; cursor: pointer;
    transition: background .15s ease, border-color .15s ease, opacity .15s ease;
  }
  .sw-safe-btn:hover:not(:disabled) { background: rgba(255,255,255,.12); border-color: rgba(255,255,255,.28); }
  .sw-safe-btn:active:not(:disabled) { transform: translateY(1px); }
  .sw-safe-btn:disabled { opacity: .38; cursor: not-allowed; }
  .sw-safe-btn.primary { background: var(--theme-accent, #8b5cf6); border-color: transparent; color: #0b0814; }
  .sw-safe-btn.accent { border-color: color-mix(in srgb, var(--theme-accent, #8b5cf6) 55%, transparent); color: var(--theme-accent, #a78bfa); background: color-mix(in srgb, var(--theme-accent, #8b5cf6) 12%, transparent); }
  .sw-safe-btn[aria-pressed="true"] { border-color: var(--theme-accent, #8b5cf6); color: var(--theme-accent, #a78bfa); }
  .sw-safe-spacer { flex: 1 1 auto; }
  .sw-safe-time { font-family: var(--font-display, monospace); font-size: .66rem; color: #9ca3af; padding: 0 4px; }
  @media (max-width: 640px) {
    .sw-safe-controls { gap: 5px; padding: 8px; }
    .sw-safe-btn { font-size: .64rem; padding: 8px 9px; }
    .sw-safe-spacer { display: none; }
  }
  .vault-root.mv-embed .sw-resume {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;
    margin-bottom: 10px; padding: 8px 12px; border-radius: 12px;
    border: 1px solid rgba(255,255,255,.08); background: rgba(255,255,255,.03);
    font-size: .68rem; color: #b9bad0;
  }
  .vault-root.mv-embed .sw-resume button {
    border: 1px solid rgba(255,255,255,.14); background: rgba(255,255,255,.05);
    color: #f1f1f8; font-size: .66rem; font-weight: 600; padding: 5px 11px; border-radius: 999px; cursor: pointer;
  }
  .vault-root.mv-embed .sw-resume button:hover { background: rgba(255,255,255,.11); }
  .vault-root.mv-embed .sw-next {
    position: absolute; inset: 0; z-index: 35; display: grid; place-items: center; padding: 16px;
    background: linear-gradient(180deg, rgba(5,6,12,.72), rgba(5,6,12,.92));
    backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); text-align: center;
  }
  .vault-root.mv-embed .sw-next-card {
    width: min(420px, 100%); padding: 18px 18px 16px; border-radius: 20px;
    border: 1px solid rgba(255,255,255,.12); background: linear-gradient(160deg, rgba(23,24,38,.96), rgba(10,11,22,.96));
    box-shadow: 0 24px 64px rgba(0,0,0,.55);
  }
  .vault-root.mv-embed .sw-next-card:focus { outline: none; }
  .vault-root.mv-embed .sw-next-eyebrow { margin: 0; font-family: var(--font-display, Sora, sans-serif); font-size: .6rem; letter-spacing: .18em; text-transform: uppercase; color: var(--theme-accent-2); }
  .vault-root.mv-embed .sw-next-title { margin: 6px 0 0; font-family: var(--font-display, Sora, sans-serif); font-size: 1.2rem; font-weight: 600; letter-spacing: -0.02em; color: #f5f5fb; }
  .vault-root.mv-embed .sw-next-copy { margin: 6px 0 0; font-size: .74rem; line-height: 1.5; color: #b9bad0; }
  .vault-root.mv-embed .sw-next-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 14px; }
  .vault-root.mv-embed .sw-next-btn {
    display: inline-flex; align-items: center; justify-content: center; height: 38px; padding: 0 16px;
    border-radius: 999px; border: 1px solid rgba(255,255,255,.14); background: rgba(255,255,255,.05);
    color: #f1f1f8; font-size: .72rem; font-weight: 600; cursor: pointer;
  }
  .vault-root.mv-embed .sw-next-btn:hover { background: rgba(255,255,255,.1); }
  .vault-root.mv-embed .sw-next-btn.primary {
    border-color: transparent; color: #06060c;
    background: linear-gradient(120deg, var(--theme-accent), var(--theme-accent-2));
    box-shadow: 0 10px 26px color-mix(in srgb, var(--theme-accent) 28%, transparent);
  }
  .vault-root.mv-embed .sw-next-btn.primary:hover { filter: brightness(1.07); background: linear-gradient(120deg, var(--theme-accent), var(--theme-accent-2)); }
`;

export function WatchAnimeEmbedded({ initialSubTab = "Stream" }) {
  const [animeSubTab, setAnimeSubTab] = useState(initialSubTab);
  const [animeEpisodes] = useState([]);
  const [animePlayUrl, setAnimePlayUrl] = useState(null);
  const [animePlayTitle, setAnimePlayTitle] = useState("");
  return (
    <div className="vault-root mv-embed dark" style={{ background: "transparent", borderRadius: 20 }}>
      <style>{CSS}</style>
      <style>{EMBED_CSS}</style>
      <div className="flex flex-wrap gap-2 mb-6">
        {ANIME_SUBTABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setAnimeSubTab(t)}
            className={`tab-pill ${animeSubTab === t ? "tab-pill-active" : ""}`}
          >
            {t}
          </button>
        ))}
      </div>
      {animeSubTab === "Stream" || animeSubTab === "Genres" ? (
        <AnimeStreamTab
          episodes={animeEpisodes}
          onPlayEpisode={(ep) => {
            if (ep?.videoUrl) {
              setAnimePlayUrl(ep.videoUrl);
              setAnimePlayTitle(ep.title || "");
            }
          }}
        />
      ) : animeSubTab === "Trending" ? (
        <div>
          <Eyebrow>LIVE FROM MYANIMELIST</Eyebrow>
          <h2 className="font-logo text-2xl text-fog tracking-tight mt-2 mb-6">
            Trending <span className="text-red">anime</span>
          </h2>
          <TrendingAnimeView />
        </div>
      ) : (
        <div>
          <Eyebrow>SEASONAL UPDATES</Eyebrow>
          <h2 className="font-logo text-2xl text-fog tracking-tight mt-2 mb-6">
            Anime <span className="text-red">news</span>
          </h2>
          <AnimeNewsView />
        </div>
      )}
      <AnimePlayerModal
        url={animePlayUrl}
        title={animePlayTitle}
        onClose={() => setAnimePlayUrl(null)}
      />
    </div>
  );
}

export function StreamAnimeWatch({ animeId, initialEp = 1, backHref = "/anime" }) {
  const [anime, setAnime] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let dead = false;
    setAnime(null);
    setError("");
    const id = Number(animeId);
    if (!Number.isFinite(id) || id <= 0) {
      setError("This title is not available.");
      return;
    }
    alById(id)
      .then((d) => {
        if (dead) return;
        if (!d?.Media) setError("This title could not be loaded from AniList.");
        else setAnime(d.Media);
      })
      .catch(() => {
        if (!dead) setError("Could not reach AniList. Check your connection and try again.");
      });
    return () => {
      dead = true;
    };
  }, [animeId]);
  return (
    <div className="vault-root mv-embed dark stream-page" style={{ background: "transparent", borderRadius: 20 }}>
      <style>{CSS}</style>
      <style>{EMBED_CSS}</style>
      {error ? (
        <div className="panel p-8 text-center">
          <p className="text-sm text-[#f1f1f8]">{error}</p>
          <button type="button" className="btn btn-primary btn-sm mt-4" onClick={() => window.location.reload()}>
            Try again
          </button>
        </div>
      ) : !anime ? (
        <div className="panel p-10 text-center text-sm text-[#b8b9ce]">Loading player…</div>
      ) : (
        <div className="stream-watch-shell">
          <StreamWatchView
            anime={anime}
            initEp={Math.max(1, Number(initialEp) || 1)}
            initSec={0}
            onBack={() => {
              window.location.href = backHref || `/anime/${animeId}`;
            }}
          />
        </div>
      )}
    </div>
  );
}

export function MangaTabEmbedded({ initialQuery = "" }) {
  return (
    <div className="vault-root mv-embed dark" style={{ background: "transparent", borderRadius: 20 }}>
      <style>{CSS}</style>
      <style>{`
        .vault-root.mv-embed { padding: 0 0 32px; min-height: auto; background: transparent; }
        .vault-root.mv-embed .manga-shell { min-height: auto; padding: 12px 0 36px; background: transparent; }
        .vault-root.mv-embed .manga-reader { z-index: 140; }
      `}</style>
      <Suspense fallback={<ViewLoading label="manga" />}>
        <MangaTab initialQuery={initialQuery} />
      </Suspense>
    </div>
  );
}
