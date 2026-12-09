# Build status

Build date: 2026-12-09. Environment: Windows 11, Node 26.13.0, Next.js 16.5.1, npm 11.20.0. Database: Neon Postgres.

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
| VRM companion | **Pass** visually: 3D-only tab and signed-out preview with four bundled CC0 characters, textured 3D room with city loft / night garden / arcade palettes, upright full-body render with arms down (Vivi and Shibu), ribbon and glasses accessories, hair/eye/outfit tint, Happy expression, cheek blush, scripted chat reply labelled honestly; idle bone animation is implemented but motion was not recorded |
| Settings | **Pass** visually: signed in, live wallpaper played and persisted; theme upload returned 201 and theme save 200 |
| Library and community at desktop width | **Pass** visually; signed-in states render |
| ZIP download | **Pass**, valid ZIP built from originals and clips |
| Auth register/session | **Pass** |
| AniList detail | **Pass** (page 200; live request with cache and fallback) |
| Image generation | **Pass** at module level (HTTP 200 JPEG); not re-run in the final smoke |
| Editor export | **Not run** — no MediaRecorder interaction in this pass |
| Game rendering | **Not run** — route returns 200; WebGL gameplay not exercised |
| Audio playback | **Not run** |
| Upload round-trip | **Pass** for theme upload (JPEG 201, theme save 200, delete 200); files are still ephemeral on Vercel |
| Windows EXE / macOS DMG | **Built by GitHub Actions** in release v0.1.0: portable EXE, setup EXE, arm64 DMG |
| iOS IPA | **Built by GitHub Actions** in release v0.1.0; unsigned, needs an Apple certificate to install |
| Vercel production | **Live** at <https://miraveil.vercel.app> on the Neon database; the 3D-only companion and all four bundled VRM files return 200 |
| Production write test | **Pass**: register 201, session 200, counter 1, theme 200; test account removed and counter returned to 0 |
| Production pages and feed | **Pass**: 8 pages and the feed API returned 200 with no database errors. The 800k deployment returns milestone 800000 and no `100,000` copy |
| Serverless persistence | **Durable database**; uploaded files are not durable without object storage |
| GitHub CI | **Pass** on `b30c25a` (50 s): Postgres 16 service, schema and catalogue seed, build, server start, 41/41 smoke |

## Routes built

Home, anime catalogue, anime detail, watch/player, manga, manga detail, manga reader, wallpapers, live wallpapers, editor dashboard, editor project, clips, music, games, Nightfall, community, messages, profiles, AI Studio, companion, Creator Studio, Create an Anime, library, downloads, settings, pricing, login, signup, profile redirect, 404.

## API surface

Auth, growth, search, theme, wallpapers, watchlist, progress, favourites, downloads, account export/delete, community, messages, editor projects, manga progress, game save, AI connections/chat/companion, image generation. See `API_DOCUMENTATION.md`.

## Data

- Schema: `db/schema.pg.sql`, applied by `scripts/migrate.mjs` and on first query by `ensureReady`.
- Seed: `db/catalogue.json` (140 anime, 96 manga, 1,794 live wallpapers), loaded by `npm run db:seed`.
- Production: Neon Postgres connected through Vercel (`DATABASE_URL` for Production, Preview and Development).
- Official content: one `miraveil` team account and two team posts. No seeded members, likes or sessions.
