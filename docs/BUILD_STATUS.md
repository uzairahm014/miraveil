# Build status

Build date: 2026-12-09. Environment: Windows 11, Node 26.13.0, Next.js 16.5.1, npm 11.20.0.

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | **Pass**, 0 errors |
| `npm run build` | **Pass**, production build completed |
| `npm start` on 127.0.0.1:4310 | **Pass**, ready in 230 ms |
| `node scripts/smoke.mjs` | **Pass**, 38/38 checks (re-run after the VRM and entitlement changes) |
| Automatic 100k switch | **Pass** on a copy with 100,002 users: `/api/growth` returned `phase: premium`, and the timestamp and notice were written |
| Signed-in server render | **Pass** by HTTP: `/settings` and `/ai/companion` returned 200 with a real session cookie |
| VRM viewer | **Not visually confirmed** after the last camera/framing patch; one sample VRM did render earlier |
| Database seed | **Pass**, 140 anime, 96 manga, 1,790 live wallpapers + 4 original stills; production seed has one official account and no test sessions |
| ZIP download | **Pass**, 702,829 bytes, valid ZIP magic |
| Auth register/login/me | **Pass** for register and session; login route smoke-tested by code path, not separately |
| AniList live detail | **Pass** (page 200; response served) |
| Image generation | **Pass** in module testing (HTTP 200 JPEG); not re-run in the final smoke |
| Editor export | **Not run** — no browser interaction in this pass |
| Game rendering | **Not run** — route returns 200; WebGL not exercised |
| Audio playback | **Not run** |
| Mobile layouts | **Not run** at each breakpoint; responsive CSS is present |
| Windows EXE / macOS DMG | **Built by GitHub Actions** — portable EXE, setup EXE and arm64 DMG downloaded and checksummed |
| iOS IPA | **Built by GitHub Actions** — unsigned IPA (176 KB); needs signing to install |
| Vercel production | **Live** at <https://miraveil.vercel.app>; home, anime, wallpapers, game and growth API returned 200 |
| Serverless persistence | **Not durable** — database resets on cold start; see `KNOWN_ISSUES.md` |
| Local visual check | **Pass earlier** — styled homepage viewed at 1440px and a 660px-wide panel. The latest companion/settings pages were not visually reviewed in this pass. |

## Routes built

Home, anime catalogue, anime detail, watch/player, manga, manga detail, manga reader, wallpapers, live wallpapers, editor dashboard, editor project, clips, music, games, Nightfall, community, messages, profiles, AI Studio, companion, Creator Studio, Create an Anime, library, downloads, settings, pricing, login, signup, profile redirect, 404.

## API surface

Auth, growth, search, theme, wallpapers, watchlist, progress, favourites, downloads, account export/delete, community, messages, editor projects, manga progress, game save, AI connections/chat/companion, image generation. See `API_DOCUMENTATION.md`.
