# Test report

Run: 2026-12-09, Windows 11, Node 26.13.0.

## Passed

| Check | Command | Result |
| --- | --- | --- |
| TypeScript | `npx tsc --noEmit` | 0 errors |
| Production build | `npm run build` | Success; all routes compiled |
| Server start | `npm start` | Ready in 230 ms on 127.0.0.1:4310 |
| Route smoke | `node scripts/smoke.mjs` | 38/38 passed |
| Account creation | POST `/api/auth/register` | 201, session cookie set |
| Session read | GET `/api/auth/me` | 200 |
| Watchlist write | POST `/api/watchlist` | 200 |
| Progress write | POST `/api/progress` | 200 |
| Data export | GET `/api/account/export` | 200 JSON attachment |
| Theme save | POST `/api/theme` | 200 |
| Global search | GET `/api/search?q=one` | 200, real anime hits |
| Growth counter | GET `/api/growth` | 200, real count, phase `free` |
| Growth tick | GET `/api/growth/tick` | 200, no premature switch |
| Batch ZIP | POST `/api/downloads/zip` | 200, 702,829 bytes, `PK` magic |
| Static originals | GET `/wallpapers?kind=static` | 4 originals rendered |
| AniList detail cache | GET `/anime/21` | 200 |
| 404 | GET `/does-not-exist` | 404 page |
| Local browser view | Chromium at 127.0.0.1:4310 | Styled homepage, counter `1`, navigation and hero rendered; earlier blank view was a stale server process, fixed by restarting |
| Vercel home | GET `https://miraveil.vercel.app/` | 200 |
| Vercel anime, wallpapers, game | GET each route | 200 |
| Vercel growth API | GET `/api/growth` | 200, count 1, phase `free` |
| GitHub CI | `.github/workflows/ci.yml` | Pass after fixing the fresh-database wallpaper import |
| Release package workflow | `.github/workflows/release.yml` | Pass; source ZIP and checksums verified |
| Windows desktop build | `.github/workflows/desktop.yml` | Pass; portable EXE and setup EXE produced |
| macOS desktop build | `.github/workflows/desktop.yml` | Pass; arm64 DMG produced |
| iOS build | `.github/workflows/ios.yml` | Pass on the Intel macOS runner; unsigned IPA produced |

All 24 page routes returned 200 (except the intentional 404): `/`, `/anime`, `/manga`, `/wallpapers`, `/wallpapers/live`, `/clips`, `/music`, `/editor`, `/games`, `/games/nightfall`, `/community`, `/messages`, `/ai`, `/ai/companion`, `/settings`, `/pricing`, `/library`, `/downloads`, `/studio`, `/studio/anime`, `/login`, `/signup`, anime detail, anime watch.

## Module-level checks reported by the build agents

- Wallpapers: 1,790 live rows in SQL, four sampled media URLs returned HTTP 206 with correct MIME; importer repaired.
- Manga: CBZ parser test with a real ZIP returned three images in natural order; PDF/CBR refused.
- Editor: keyframe easing, speed curves, 14 presets, template round-trip, project SQL CRUD.
- Community: 10 SQLite permission and points checks passed.
- AI: real Pollinations image returned JPEG; CLI allowlist and path-traversal refusal exercised.
- Game: save round-trip and validation passed; GLB header checked; Blender 5.3 ran the asset script headless (907 KB GLB).

## Latest verification after the premium and VRM changes

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | Pass, 0 errors |
| `npm run build` | Pass |
| `node scripts/smoke.mjs` | Pass, 38/38 |
| Automatic 100k switch | Pass: temporary copy with 100,002 users; `/api/growth` returned phase `premium`; `launch_phase_changed_at` and `launch_notice` written |
| Signed-in `/settings` and `/ai/companion` | Pass by HTTP with a real session cookie (200, full server HTML) |
| VRM viewer final framing and blush | Not visually confirmed. The browser tab was hidden and stayed on the loading fallback, so no screenshot review was possible. |
| Audit fixes | VRM 0.x rotation now uses `VRMUtils.rotateVRM0`; idle questions focus the reply box instead of sending the question; companion reset also clears the chat thread. Typecheck, build and the 38-check smoke pass again. |
| Seed cleanliness | After cleaning the test accounts, the local counter returned 1 (official account only). Production was rebuilt with that clean seed. |

## Failed

None in the final smoke run.

## Not tested (honest gaps)

- Browser interaction for the editor export, game rendering/input, audio playback, DM polling, upload round-trip, and every mobile breakpoint.
- Login was exercised by code review and the register/session pair; a separate login request was not run in the final smoke.
- The PC PowerShell script was generated but not executed on Windows in this run.
- Windows EXE and macOS DMG were built on GitHub runners, not on this machine. The iOS IPA was still queued at the end of this run.
- Vercel reads were validated. Writes were not, and they are not durable on the serverless preview.
- The latest companion 3D view and blush overlay were not visually reviewed. The model loaded in an earlier build; the final camera and CSS overlay still need a human look.

## How to repeat

```bash
cd afterhour
npm run seed && npm run import:wallpapers && node scripts/import-originals.mjs
npm run build
npm start &
node scripts/smoke.mjs
```

The smoke test creates one account with a random handle in the local database. It does not delete that account. Remove `data/afterhour.db` to reset local data, then re-run the seeds.
