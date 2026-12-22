# Build status

## UI revamp and provider check — 2026-12-22

- Shared design system rebuilt in `src/app/globals.css`: slow aurora beam, glass panels, gradient primary buttons with a sheen hover, card lift on hover, glass mobile tab dock and a page-enter transition. All existing class names stay valid.
- `src/components/Shell.tsx`: new brand lockup, glass search pill, avatar chip, glass drawer and floating mobile tabs. Every nav route, link and `data-testid` is unchanged.
- `src/components/AuthForm.tsx`: split-screen sign-in and sign-up. The anime city hero art fills the desktop panel and a compact strip on phones. Glass form card, password show/hide button. Same endpoints, fields and redirect logic.
- `src/app/page.tsx`: new hero with spotlight card, stats row and an 8-tile feature bento grid.
- Fixed `.input` padding overriding Tailwind `pl-9`/`pr-9`; the anime search icon overlapped its placeholder on phones. Base input padding now sits in `@layer base`.
- Streaming provider audit: `https://anivexa-api.vercel.app/` returned HTTP 402 `DEPLOYMENT_DISABLED` on 2026-12-22. The existing `/anime` Stream tab is left intact, but it has no working authorised provider. No unlicensed embed host was added.
- Checks: `npm run typecheck` pass; `npm run build` pass; local smoke 49/49; Playwright screenshots at 1440×900 and 390×844 for 12 desktop and 8 phone routes. No horizontal overflow and no page errors on those routes, except four pre-existing 400 responses from `/_next/image` for the Aetherveil art on `/games`.
- Audit fixes in the same pass: the page transition is now opacity-only with no lingering transform or filter, so fixed overlays (editor, Nightfall game, readers, dialogs) fill the viewport again. `body` uses `overflow-x: clip`, so the top bar sticks while scrolling. The mobile drawer now traps Tab focus and returns focus to the menu button on close.

## Supplied archive update — 2026-12-12

- `npm ci`: passed; 118 packages installed, 0 reported vulnerabilities.
- `npm run typecheck`: passed after the follow-up changes, with no TypeScript errors.
- `npm run build`: passed with exit code 0. Next.js compiled, type-checked and generated the route manifest. With no `DATABASE_URL`, dynamic routes log that database-backed content is unavailable; the public home page renders a setup screen instead of a server error.
- The `/games` hub now includes the supplied Aetherveil key art as a labeled reference gallery and keeps its existing Play Now link to `/games/nightfall`.
- The root shell tolerates an unavailable database without inventing member totals, and `/api/members` returns a structured 503 response.
- The owner-supplied episode player tries each configured source at most once after a fatal media error, preserves the playback position when possible, and reports when it switches sources.
- The anime player exposes SUB/DUB controls only when source metadata supports those labels. Playback against a real multilingual HLS source was not exercised in this pass.
- A real Edge browser rendered the local homepage. HTTP checks returned 200 for `/`, `/about` and `/login`, 503 for `/api/members`, and 307 to sign-in for `/games` and `/games/nightfall`.
- Nightfall remains the playable web game at `/games/nightfall`. Its actual WebGL gameplay could not be opened in this local run because this workspace has no database/session. The supplied archive has no Unity or Unreal project. Unity Web Build Support is installed, but the Unity Hub's `MIRAVEEIL` project entry points to a path that does not exist; no Aetherveil Unity build was produced.

Build date: 2026-12-12. Environment: Windows 11, Node 26.13.0, Next.js 16.5.1, npm 11.20.0. Database: not configured in this extracted workspace; production uses Neon Postgres.

## HLS player follow-up — 2026-12-13

- Pasted HLS manifest URLs are validated before loading: HTTPS `.m3u8` only, with same-site HTTP allowed for local development. Invalid input now shows an in-player message.
- HLS retry now calls `startLoad()` for network failures, `recoverMediaError()` for decoder failures, and recreates the player after other fatal HLS errors.
- `npm run typecheck`: passed after the player changes. A licensed anime stream was not available for end-to-end playback verification; user-owned HLS URLs still depend on the host allowing browser CORS requests.
- `npm run build`: passed after the player changes. Chromium also parsed the hls.js documentation sample manifest and began playback (5 quality levels); this checks the HLS library/runtime only, not an anime provider.

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | **Pass**, 0 errors |
| `npm run build` | **Pass**, production build completed |
| `npm start` on 127.0.0.1:4310 | **Pass** |
| `node scripts/smoke.mjs` | **Pass**, 41/41 checks against the hosted database |
| `node scripts/test-launch-switch.mjs --allow-production` | **Pass**, 16/16 checks with 800,000 temporary members |
| `node scripts/clean-tests.mjs` | **Pass**, 1 official account, 0 sessions, 2 official posts, 0 threads, 0 messages |
| Member counter after cleanup | **Pass**, count 0, phase `free` |
| Database durability | **Pass**, accounts and sessions survive a Node server restart against the hosted database |
| 800k automatic switch | **Pass**, phase `premium`, quotas change, ZIP blocked for new accounts, founding accounts keep full access; no charge |
| Community | **Pass** in the browser: feed, team posts, like toggle and persistence; trending SQL fixed |
| Messages | **Pass**: DM create, send and read through the API and the messages page |
| VRM companion | **Pass** visually: 3D-only tab and signed-out preview with four bundled CC0 characters, textured 3D room with city loft / night garden / arcade palettes, upright full-body render with arms down (Vivi and Shibu), ribbon and glasses accessories, hair/eye/outfit tint, Happy expression, cheek blush. A state machine now blends idle, walk, sit, sleep, eat, window, phone and wave; the labels and poses were checked in the browser |
| Settings | **Pass** visually: signed in, live wallpaper played and persisted; theme upload returned 201 and theme save 200 |
| Library and community at desktop width | **Pass** visually; signed-in states render |
| ZIP download | **Pass**, valid ZIP built from originals and clips |
| Auth register/session | **Pass** |
| AniList detail | **Pass** (page 200; live request with cache and fallback) |
| Image generation | **Pass** at module level (HTTP 200 JPEG); not re-run in the final smoke |
| Editor export | **Pass at 1080p and 120 fps** (real MP4 files); **8K failed** in headless Chromium with a recorder error. The 8K option is offered only when a 7680×4320 canvas is available |
| Game rendering | **Not run** — route returns 200; WebGL gameplay not exercised |
| Audio playback | **Not run** |
| Upload round-trip | **Pass** locally for theme upload; production now uses an S3-compatible adapter and returns 503 until `S3_BUCKET` and `S3_PUBLIC_URL` are set |
| Windows EXE / macOS DMG | **Built by GitHub Actions** in release v0.2.0: portable EXE, setup EXE, arm64 DMG; unsigned |
| iOS IPA | **Built by GitHub Actions** in release v0.2.0; unsigned, needs an Apple certificate and provisioning profile to install |
| Vercel production | **Live** at <https://miraveil.vercel.app> on the Neon database, deployed from `f1da02c`; the 3D-only companion, all four bundled VRM files and the editor return 200 |
| Production write test | **Pass**: register 201, session 200, counter 1, theme 200; test account removed and counter returned to 0 |
| Production pages and feed | **Pass**: 8 pages and the feed API returned 200 with no database errors. The 800k deployment returns milestone 800000 and no `100,000` copy |
| Serverless persistence | **Durable database**; uploads use S3-compatible storage when `S3_BUCKET` and `S3_PUBLIC_URL` are set. Without them, production uploads are refused instead of written to the Vercel filesystem |
| GitHub CI | **Pass** on `f1da02c` (52 s): Postgres 16 service, schema and catalogue seed, build, server start, 41/41 smoke |

## Routes built

Home, anime catalogue, anime detail, watch/player, manga, manga detail, manga reader, wallpapers, live wallpapers, editor dashboard, editor project, clips, music, games, Nightfall, community, messages, profiles, AI Studio, companion, Creator Studio, Create an Anime, library, downloads, settings, pricing, login, signup, profile redirect, 404.

## API surface

Auth, growth, search, theme, wallpapers, watchlist, progress, favourites, downloads, account export/delete, community, messages, editor projects, manga progress, game save, AI connections/chat/companion, image generation. See `API_DOCUMENTATION.md`.

## Data

- Schema: `db/schema.pg.sql`, applied by `scripts/migrate.mjs` and on first query by `ensureReady`.
- Seed: `db/catalogue.json` (140 anime, 96 manga, 1,794 live wallpapers), loaded by `npm run db:seed`.
- Production: Neon Postgres connected through Vercel (`DATABASE_URL` for Production, Preview and Development).
- Official content: one `miraveil` team account and two team posts. No seeded members, likes or sessions.
