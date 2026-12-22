# Test report

## 2026-12-22 — UI revamp check

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass, 0 errors |
| `npm run build` | Pass |
| Local smoke `npm run smoke` | Pass, 49/49 (includes gate redirects, signup, session, watchlist, progress, theme, ZIP) |
| Desktop Playwright 1440×900, 12 routes | 200 on every route, no horizontal overflow. No page errors, except four pre-existing 400 responses from `/_next/image` for the Aetherveil art on `/games` |
| Phone Playwright 390×844, 8 routes | 200 on every route, no horizontal overflow, no page errors |
| Login + signup UI | Screenshots reviewed; hint text and link sit on one line; password show/hide button present |
| Hero, bento grid, spotlight | Screenshots reviewed on desktop and phone |
| Anime search on phone | Icon no longer overlaps the placeholder (padding 36px) |
| Anivexa API `https://anivexa-api.vercel.app/` | HTTP 402 `DEPLOYMENT_DISABLED` — not usable |
| Audit fixes | Page transition no longer traps fixed overlays (editor, Nightfall, readers, dialogs fill the viewport); top bar sticks on scroll; mobile drawer traps focus and restores it on close |

Run: 2026-12-09, Windows 11, Node 26.13.0. Database: hosted Neon Postgres (schema v3).

## Final automated checks

| Check | Command | Result |
| --- | --- | --- |
| TypeScript | `npx tsc --noEmit` (after removing `tsconfig.tsbuildinfo`) | 0 errors |
| Production build | `npm run build` | Success; all routes compiled |
| Server start | `npm start` | Ready on 127.0.0.1:4310 |
| Route and API smoke | `node scripts/smoke.mjs` | **41/41 passed** |
| Automatic 800k switch | `node scripts/test-launch-switch.mjs --allow-production` | **16/16 passed** on the hosted database |
| Test-data cleanup | `node scripts/clean-tests.mjs` | 1 official account, 0 sessions, 2 official posts, 0 threads, 0 messages |
| Member counter | `GET /api/growth` after cleanup | count 0, phase `free`, milestone 800000 |
| GitHub CI | `.github/workflows/ci.yml` on `ef56f29` | Pass: Postgres 16 service, `db:seed`, build, server start, 41/41 smoke |

The smoke test now reads every page body and fails on PostgreSQL error text (`column ... does not exist`, `relation ... does not exist`, syntax errors, invalid input, missing `DATABASE_URL`). It covers 41 checks including `/community` trending and following tabs, `/u/miraveil`, search, growth, growth tick, register, session, watchlist, progress, library, account export, theme, community feed, batch ZIP and static originals.

## Database durability

| Check | Result |
| --- | --- |
| Hosted schema applied | Pass: `meta` schema version 3 |
| Catalogue seeded | Pass: 140 anime, 96 manga, 1,794 live wallpapers |
| Real members after cleanup | 0 (official `miraveil` team account is excluded from the public count) |
| Session survives server restart | Pass: `/api/auth/me` returned the same user after stopping and restarting the Node server against the hosted database |
| Account, watchlist, progress and theme writes | Pass against the hosted database |
| Community like write and read | Pass: count and `liked` state persisted after reload |
| DM create, send and read | Pass: thread `201`, message `201`, thread GET returned the message with the sender |

## Production checks (Vercel + Neon)

After `npx vercel --prod` aliased <https://miraveil.vercel.app>:

| Check | Result |
| --- | --- |
| Register a temporary account on production | 201 |
| `/api/auth/me` with the production cookie | 200, same user returned |
| Member counter while the account existed | 1 |
| `POST /api/theme` on production | 200 |
| Pages `/`, `/anime`, `/community`, `/messages`, `/library`, `/pricing`, `/ai/companion`, `/settings` | 200, no database error text |
| Public feed API | 200 with the two official team posts |
| Cleanup | 1 test account removed; counter returned to 0, phase `free` |
| 800k deployment (`77bd8c5`) | `/api/growth` milestone `800000`, count 0, phase `free`; `/`, `/pricing`, `/settings`, `/ai/companion`, `/anime` and `/community` returned 200 with no `100,000` copy; `/settings` lists the Lynette live wallpaper |
| 0.2.0 production (`f1da02c`) | `/`, `/ai/companion`, `/editor`, `/anime`, `/manga` and `/downloads` returned 200; `/api/growth` returned milestone 800000, count 0, phase `free`; the companion canvas rendered at phone width with no sideways scroll |
| 3D companion deployment (`b30c25a`) | `/ai/companion` returned 200 with the 3D preview; `/models/Vivi.vrm`, `Sendagaya_Shibu.vrm`, `Sendagaya_Shino.vrm` and `Vita.vrm` all returned 200; the signed-out preview rendered Vivi in the 3D room |

## Batch 2 browser checks (2026-12-09)

| Check | Result |
| --- | --- |
| Companion state labels | Pass: `sitting`, `on the phone`, `waving`, `sleeping` shown in the UI |
| Companion state poses | Pass visually: sit on the chair, phone at the hand, wave arm out, lie down on the bed; arms are not in a T-pose |
| Editor 8K option | Offered: `8K UHD · 7680×4320`; the device reported 32 CPU threads and 32 GB memory |
| Editor 8K export | **Failed**: the recorder stopped with an error. The UI reported the failure; no file was claimed |
| Editor 1080p export | **Pass**: real MP4, H.264, 1920×1080, 12 s, 312,341 bytes (`C:/tmp/miraveil-export-1080.webm`, extension label in the test script was wrong; the file is MP4) |
| Editor 120 fps export | **Pass**: real MP4, 1920×1080, 12 s, 296 KB, requested 120 fps; the browser records at the rate the device can sustain |
| Phone width 390×844 | Pass: `scrollWidth` 390, device class `phone`, no sideways scroll |
| Phone editor | Pass: media, inspector and timeline controls all present and reachable |
| Cloud storage adapter | Code added: S3-compatible uploads when `S3_BUCKET` and `S3_PUBLIC_URL` are set; production refuses the Vercel filesystem without them |

## 800k switch test

`node scripts/test-launch-switch.mjs --allow-production` inserts 800,000 temporary member rows on the hosted database, checks the switch, and removes them.

| Check | Result |
| --- | --- |
| 800,000 members inserted | Pass (8.5 s) |
| Counter after insert | 800,001 (includes the test member) |
| Phase | `premium` |
| Switch timestamp and notice | Stored |
| Founding account image quota | 120/day |
| New account image quota | 10/day |
| Founding account batch ZIP | 200 |
| New account batch ZIP | 402 |
| Cleanup | Phase `free`, real count 0, no test sessions or companions |

Nothing is charged. The switch only changes the advertised daily allowance and ZIP access after 800,000 real members.

## Browser checks (Chromium, local production server)

| Page or action | Result |
| --- | --- |
| Home | Rendered; live member counter showed the hosted count; no console errors |
| Signup through the form | Account created and redirected home |
| Settings signed in | Rendered; "Neon Tokyo" theme changed the accent to `#f472b6`; `POST /api/theme` returned 200 |
| Live wallpaper theme | Selected a live wallpaper; the MP4 returned HTTP 206 and played, `POST /api/theme` returned 200, and it was still applied after reload |
| Theme upload | JPEG upload returned 201 and appeared in the account's uploads; `POST /api/theme` saved the background (200) |
| AI companion, 3D VRM | The companion opens on a bundled CC0 character, not 2D art. Vivi and Shibu loaded upright and full-body in the textured 3D room (city window, desk, bed, rug); the Night garden setting changed the room to green walls, garden window and string lights; the ribbon and glasses accessories rendered on the character; arms rest down, not in a T-pose; hair, eye and outfit colours tint the VRM materials; idle bone animation implemented (screenshots confirm the room and poses; motion was not recorded); Happy expression rendered; blush sprites appeared on both cheeks |
| Signed-out companion preview | 3D Shibu rendered in the room with the saved hair/outfit tint; no 2D art is shown |
| Companion chat | "hello Yoru" returned a reply labelled `SCRIPTED LINE — NOT AI-GENERATED`; no model was connected |
| Companion action | Eat button posted to `/api/ai/companion` (200) and the needs view updated |
| Community feed | Team posts appeared; the earlier `column "likes" does not exist` banner is gone |
| Community like | Like toggled 0 → 1 → 0 in place and persisted after reload |
| Messages | Existing DM appeared, opened in the two-pane desktop layout and showed the sent message; no console errors |
| Library | Signed-in empty state and tabs rendered at desktop width |
| Mobile companion and community | Rendered at ~660 px with bottom navigation; companion idle question and routine strip no longer overlap |
| 800k copy | Sidebar badge shows `800k`; `/api/growth` returns milestone 800000 |

## Fixes made in this pass

- Moved the whole data layer from `node:sqlite` to async PostgreSQL (`pg` Pool), including accounts, sessions, community, messages, editor projects, AI, companion, game saves and the member counter.
- Added `db/schema.pg.sql` (v3) and `scripts/migrate.mjs` with `--seed` and `--clean-tests`.
- Fixed PostgreSQL `ORDER BY` aliases in the community trending query (aliases are not visible inside an expression).
- Disabled client caching for community API reads so likes and counts are fresh after navigation.
- Awaited `ensureTeamAccount()` on the community page.
- Moved the companion idle question and routine strip into normal flow to stop overlap.
- Replaced the DOM blush overlay with 3D sprites anchored to the head bone.
- Extended `clean-tests.mjs` to remove `verify_*` accounts and threads with fewer than two members.
- Raised the automatic switch from 100,000 to 800,000 members and re-ran the hosted test with 800,000 temporary rows.
- Added live wallpapers and external video URLs as selectable theme backgrounds, and allowed saved themes to reference HTTPS media.
- Built a textured 3D companion room and added idle arm, shoulder, hip and eye-contact animation to imported VRMs.

## Failed

None in the final automated runs.

## Not tested (honest gaps)

- Editor export via MediaRecorder, and importing real media into a project.
- Nightfall WebGL gameplay, input, quests and saves in the browser (saves are API-tested).
- Music and clip playback in the browser.
- Upload round-trip through the UI and object storage; uploads remain local-filesystem only.
- Group DMs, message attachments, typing indicators and read receipts in the browser.
- Every mobile breakpoint and tablet layout; only ~660 px and desktop widths were viewed.
- The Windows PowerShell theme pack was generated but not executed.
- Vercel cold-start behaviour was not directly observed; durability was verified by restarting a Node server against the same hosted database.
- Google Search Console verification, indexing requests and advertising need the owner's account and budget.

## How to repeat

```bash
cd afterhour
# .env.local must contain DATABASE_URL (Neon or local Postgres)
npm run db:seed
npm run build
npm start
node scripts/smoke.mjs
node scripts/test-launch-switch.mjs --allow-production
node scripts/clean-tests.mjs
```

The smoke test creates one `tester_*` account; `clean-tests.mjs` removes it, all `verify_*`/`persist_*`/`switch_*`/`stress_*` accounts and empty threads.
