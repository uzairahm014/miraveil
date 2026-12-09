# Feature tracker

Status words: **Complete and tested**, **Implemented, not fully tested**, **In progress**, **Blocked**, **Coming soon**.

| Area | Requirement | Status | Notes |
| --- | --- | --- | --- |
| Brand | New identity, logo, icon, favicon, colours, type, guidelines | Complete and tested | `docs/BRAND.md`; formal trademark clearance still required |
| Design | Dark cinematic responsive UI, motion, reduced-motion, mobile nav | Complete and tested | Layout checked in preview; all breakpoints use the same shell |
| Navigation | 18 sections, global search | Complete and tested | Every route in the smoke suite returned 200 (the intentional 404 returns 404) |
| Anime catalogue | Trending, airing, films, genres, year, season, status, format, sort, pagination | Complete and tested | 140 AniList titles seeded |
| Anime detail | Characters, Japanese cast, related, recommendations, official links | Complete and tested | Live AniList fetch + disk cache + fallback to local data |
| Anime playback | Official links, local-file player, HLS, subtitles, speed, PiP, skip, resume | Implemented, not fully tested | Player never streams unlicensed content; browser playback not exercised |
| Anime streams | Licensed provider architecture and health handling | In progress | Official links only; no embeddable licensed API was available |
| Personal anime | Lists, scores, favourites, history, progress, continue watching | Complete and tested at API level | API smoke test passed; UI reads the same rows |
| Downloads | Batch ZIP for originals, user files, clips, music | Complete and tested | Valid ZIP verified in the final smoke (about 1.9 MB, `PK` header) |
| Anime episode downloads | Batch episodes/movies | Blocked | Not authorised; links point to provider offline options |
| Manga | Catalogue, filters, details, official links | Complete and tested at SQL level | 96 titles |
| Manga reader | CBZ/ZIP, vertical/single/double, RTL/LTR, zoom, progress | Implemented, not fully tested | CBR/PDF clearly unsupported |
| Editor | Multi-track timeline, trim/split/ripple, keyframes, effects, presets, export | Implemented, not fully tested | Typecheck and unit-style tests by the editor module; MediaRecorder not run here |
| Editor | Optical flow / Twixtor-style frame generation | In progress | Speed curves + frame blending are real; true optical flow is not implemented and is labelled as such |
| Clips | Original transition/overlay library, preview, download | Implemented, not fully tested | 8 real generated MP4s; download path tested via ZIP |
| Static wallpapers | Library, uploads, filters, downloads | Complete and tested at API level | 4 original stills; older 880-entry static CSV was not supplied |
| Live wallpapers | 1,790 CSV records, preview, categories, upload, Lively export | Complete and tested at API/SQL level | Third-party files are not rehosted; 4 sampled URLs returned 206 |
| Themes | Home-screen theme editor, custom colours, own image/video upload, live wallpapers as themes | Complete and tested | Live wallpaper applied and played (HTTP 206), `POST /api/theme` 200 and persisted after reload; JPEG upload 200 and saved |
| PC themes | Windows wallpaper + accent pack | Implemented, not fully tested | Real PowerShell + ZIP export; not executed on Windows here |
| Community | Posts, likes, comments, follows, saves, reports, blocks | Implemented, not fully tested | Feed, team posts, like toggle and persistence tested in the browser; groups/attachments not fully exercised |
| Messages | DMs, groups, polling, typing, receipts, attachments | Implemented, not fully tested | DM create, send and read tested through the API and the messages page; groups/attachments/polling not fully exercised |
| Rewards | Points ledger, daily caps, achievements, anti-farming | Implemented, not fully tested | Server-side only; no fake engagement |
| Music | 5 original tracks, persistent player, playlists, queue | Implemented, not fully tested | MP3 files generated; playback not browser-tested |
| AI Studio | OpenAI-compatible connections, encrypted keys, health, streaming, agents | Implemented, not fully tested | Needs the user's model endpoint; no fake answers |
| Image generation | Free safe-mode generation, daily quota | Implemented, not fully tested | Real Pollinations request returned a JPEG during development |
| Uncensored generation | — | Not offered | Safety filters stay on; the UI says so |
| AI companion | Creation, SVG character, needs, routine, chat, persistence, relationship, outfits, accessories, idle questions | Implemented, not fully tested | Scripted lines labelled when no model is connected |
| AI companion | 3D VRM library and import | Complete and tested visually | The tab is 3D-only: four bundled CC0 VRoid characters (Vivi, Shibu, Shino, Vita) plus a local IndexedDB import library. Textured 3D room with window city, desk, bed and rug; city loft, night garden and arcade palettes; glasses, headphones and ribbon 3D accessories; hair, eye and outfit colours tint the VRM materials; blended idle/walk/sit/sleep/eat/window/phone/wave state machine with a live label; idle arm, shoulder and hip animation (implemented; motion not recorded); pointer eye contact; six expressions, Happy and cheek blush verified. VRM 0.x models receive the standard 180° rotation. Walking/eating/sleeping body animation is not implemented |
| SEO | Sitemap, robots, canonical metadata, generated share image | Complete and tested | `/sitemap.xml`, `/robots.txt`, `/opengraph-image` return 200; Search Console verification and ad budget still need the owner |
| Computer control | Approved local commands | In progress | Local CLI with allowlist only; no browser control of the OS |
| Create your own anime | Pipeline design | Coming soon | No fake generate buttons |
| Nightfall game | City, character, NPCs, quests, shop, pet, saves | Implemented, not fully tested | Three.js vertical slice; not a AAA game |
| Game | Unreal project | Blocked | UE5 was not installed; Blender pipeline and GLB produced |
| Windows EXE | Installer/portable | Complete and tested by CI | Portable EXE, setup EXE and arm64 DMG built by GitHub Actions in release v0.1.0; the app is a web wrapper around the live site |
| macOS DMG | App bundle | Complete and tested by CI | arm64 DMG built by GitHub Actions in release v0.1.0 |
| iOS IPA | Unsigned build | Complete and tested by CI | Unsigned IPA built by GitHub Actions in release v0.1.0; needs an Apple certificate to install |
| GitHub | Repository, CI, releases | Complete | Source, workflows and release assets published at `uzairahm014/miraveil` |
| Vercel | Live deployment | Live at miraveil.vercel.app | Neon Postgres backs accounts, sessions, posts and the counter. Production register, session, theme write, counter and pages were verified; the test account was removed. Uploaded media is still ephemeral |
| Data durability | Accounts, sessions, counter, progress | Complete and tested | Hosted Postgres (schema v3); sessions survived a server restart against the same database; 41/41 smoke checks pass |
| Free until 800k | Counter + automatic phase switch | Complete and tested | 16/16 checks on the hosted database with 800,000 temporary members: counter 800,001, phase `premium`, timestamp and notice stored, quotas switched, founding accounts keep 120 images/day and ZIP, new accounts get 10/day and no ZIP. Cleanup returned the real count to 0. No charge. |
