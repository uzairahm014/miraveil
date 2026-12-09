# Architecture

```
Browser (React 19 client components)
   │
   ├── Next.js 16 App Router server components
   │      ├── SQLite (node:sqlite) in data/afterhour.db
   │      ├── AniList GraphQL (catalogue detail, cached to data/cache)
   │      ├── Uploaded files in public/uploads and public/generated
   │      └── AI proxy → user's OpenAI-compatible endpoint
   │
   ├── Editor: canvas compositor + IndexedDB media + MediaRecorder export
   ├── Game: Three.js WebGL client, save API to SQLite
   └── Music: persistent audio element in the root provider
```

## Request flow

- `src/app/layout.tsx` reads the session (`getSessionUser`) and renders the shell. Every page is dynamic because it uses cookies or the database.
- Server components query SQLite directly through `src/lib/db.ts` (`all`, `get`, `run`).
- Mutations go through `/api/*` route handlers. Every mutation validates input, checks ownership and uses parameterised SQL.
- Auth: scrypt password hashes, random 32-byte session tokens, HTTP-only SameSite=Lax cookies, 30-day expiry. Sessions are rows in `sessions`.
- Growth: `src/lib/growth.ts` counts real `users` rows. `/api/growth` (on every request) and the daily `/api/growth/tick` call `advanceLaunchPhase()`, which flips `meta.launch_phase` once at 100,000 members. The switch is public and does not charge anyone.

## Database

`db/schema.sql` is the complete schema and is applied idempotently on first connection. Tables cover users, sessions, anime, manga, wallpapers, posts, comments, likes, follows, threads, messages, notifications, points, achievements, watchlist, progress, manga progress, favourites, editor projects, themes, AI connections/messages, companions, image jobs, library items, game saves, reports and blocks. Anime and manga use AniList IDs.

The seed scripts are idempotent:

- `scripts/seed.mjs` — 140 anime, 96 manga from AniList.
- `scripts/import-wallpapers.mjs` — the supplied 1,790-row live wallpaper CSV (preserved at `data/wallpapers-live.csv`).
- `scripts/import-originals.mjs` — four original still wallpapers.
- `scripts/make-music.mjs` — five original MP3 tracks.
- `scripts/make-clips.mjs` — eight original MP4 overlays.

## Frontend structure

```
src/app/            route segments (pages + API)
src/components/     shell, search, player, cards, wallpaper UI, settings
src/editor/         editor engine, timeline, inspector, export
src/game/           Nightfall engine, world, NPCs, state
src/lib/            db, auth, growth, rate limit, AniList, wallpapers, community, AI, companion
src/data/           music.json, clips.json
public/             brand, music, clips, wallpapers, uploads
```

Design tokens and utility classes live in `src/app/globals.css` (Tailwind v4 `@theme` plus custom layers). Theme changes set CSS variables on `document.documentElement`; server persistence is a row in `themes`.

## Streaming boundary

No anime video is hosted or proxied. Episode entries come from AniList `streamingEpisodes` and link to the provider. The in-page player is a real HTML5/HLS player for local files or authorised HLS URLs, with progress sync. This avoids DRM circumvention and mislabelling.

## Media pipeline

- Wallpaper CSV is treated as an index. Third-party files are linked, not copied. Only Miraveil originals and uploads are served from this host.
- Downloads are built server-side with `fflate` after an allowlist check (origin, ownership, path containment, size caps).
- Uploads validate MIME type and size and get generated names.

## Editor

Clips live in project JSON. Media blobs live in IndexedDB keyed by project. The preview is a canvas compositor; export uses `canvas.captureStream` + `MediaRecorder`, with browser-reported formats. Speed curves and frame blending are implemented; true optical flow is not and is labelled.

## Game

Nightfall is a client-side Three.js scene with a procedural city, a stylised humanoid, NPC schedules and a state machine. Saves are validated and stored in `game_saves` for signed-in users, with a localStorage fallback. A Blender script generated original GLB assets under `game/assets`.

## AI

Connections are stored server-side; API keys are AES-256-GCM encrypted with `AFTERHOUR_SECRET` (or a generated key file). Chat streams SSE from the user's endpoint. Image generation goes through a server proxy to Pollinations and stores files locally. No model is bundled and no answer is invented.

## Deployment

The app expects a single Node process with a writable `data/` directory. Vercel serverless functions do not provide that. A production deployment needs a hosted database and object storage, or a Node host with a persistent disk. See `KNOWN_ISSUES.md`.
