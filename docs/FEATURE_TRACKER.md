# Feature tracker

Status words: **Complete and tested**, **Implemented, not fully tested**, **In progress**, **Blocked**, **Coming soon**.

| Area | Requirement | Status | Notes |
| --- | --- | --- | --- |
| Brand | New identity, logo, icon, favicon, colours, type, guidelines | Complete and tested | `docs/BRAND.md`; formal trademark clearance still required |
| Design | Dark cinematic responsive UI, motion, reduced-motion, mobile nav | Complete and tested | Layout checked in preview; all breakpoints use the same shell |
| Navigation | 18 sections, global search | Complete and tested | Every route in the smoke suite returned 200 (the intentional 404 returns 404) |
| Anime catalogue | Trending, airing, films, genres, year, season, status, format, sort, pagination | Complete and tested | 140 AniList titles seeded |
| Anime detail | Characters, Japanese cast, related, recommendations, official links | Complete and tested | Live AniList fetch + disk cache + fallback to local data |
| Anime playback | Official links, local-file player, HLS, subtitles, speed, PiP, skip, resume | Implemented; language selection and HLS recovery updated | Local/HLS audio choices require explicit track metadata; SUB also requires English subtitles. Pasted HLS manifests are limited to HTTPS `.m3u8` URLs (or same-site HTTP during local development); retry uses hls.js recovery. Cross-origin sources still need working CORS. Official-provider playback remains on provider sites. |
| Watch together | Shared playback for invited viewers | Implemented; database/network path not end-to-end tested here | Host-synchronized play, pause and seek for published owner supplied episodes only; signed-in invite link, maximum 16 viewers, 12-hour room. External licensed-provider pages cannot be controlled by MiraVeil. |
| Anime streams | Licensed provider architecture and health handling | In progress | Official links only; no embeddable licensed API was available |
| Personal anime | Lists, scores, favourites, history, progress, continue watching | Complete and tested at API level | API smoke test passed; UI reads the same rows |
| Downloads | Batch ZIP for originals, user files, clips, music | Complete and tested | Valid ZIP verified in the final smoke (about 1.9 MB, `PK` header) |
| Anime episode downloads | Batch episodes/movies | Blocked | Not authorised; links point to provider offline options |
| Manga | Live AniList metadata search, filters, detail pages and official links | Implemented and tested live | AniList supplies searchable metadata and publisher links, not manga page files; community originals appear separately |
| Manga reader and creator studio | CBZ/ZIP, images, vertical/single/double, RTL/LTR, zoom, progress, bookmarks, uploads and publishing | Complete and tested live | Two-page local CBZ persistence and creator upload/publish/two-member chapter reading passed; CBR/PDF are not supported |
| Editor | Multi-track timeline, trim/split/ripple, keyframes, effects, presets, export | Complete and tested live | 720p, 1080p, 1440p and 4K presets tested; 8K gated honestly |
| Editor | Optical flow / Twixtor-style frame generation | In progress | Speed curves + frame blending are real; true optical flow is not implemented and is labelled as such |
| Clips | Original transition/overlay library, preview, download | Implemented, not fully tested | 8 real generated MP4s; download path tested via ZIP |
| Static wallpapers | Library, uploads, filters, downloads | Complete and tested at API level | 4 original stills; older 880-entry static CSV was not supplied |
| Live wallpapers | 1,790 CSV records, preview, categories, upload, Lively export | Complete and tested at API/SQL level | Third-party files are not rehosted; 4 sampled URLs returned 206 |
| Themes | Home-screen theme editor, custom colours, own image/video upload, live wallpapers as themes | Complete and tested | Live wallpaper applied and played (HTTP 206), `POST /api/theme` 200 and persisted after reload; JPEG upload 200 and saved |
| PC themes | Windows wallpaper + accent pack | Implemented, not fully tested | Real PowerShell + ZIP export; not executed on Windows here |
| Community | Posts, likes, comments, follows, saves, reports, blocks | Implemented, partially tested live | Feed, likes, comments and follows tested; groups/attachments not fully exercised |
| Messages | DMs, groups, polling, typing, receipts, attachments, one-to-one calls | Implemented, partially tested live | DMs, attachments, one-to-one voice/video calls and notifications tested previously; groups/read receipts not fully exercised. TURN settings are optional for networks that block direct connections. |
| Rewards | Points ledger, daily caps, achievements, anti-farming | Implemented, not fully tested | Server-side only; no fake engagement |
| Music | 5 original tracks, persistent player, playlists, queue | Implemented, not fully tested | MP3 files generated; playback not browser-tested |
| AI Studio | OpenAI-compatible connections, encrypted keys, health, streaming, agents | Implemented, not fully tested | Needs the user's model endpoint; no fake answers |
| Image generation | Free safe-mode generation, daily quota | Implemented, not fully tested | Real Pollinations request returned a JPEG during development |
| Uncensored generation | — | Not offered | Safety filters stay on; the UI says so |
| AI companion | 3D VRM creation, needs, routine, chat, persistence, relationship, outfits, accessories, idle questions | Complete and tested visually | Scripted lines labelled when no model is connected |
| AI companion | 3D VRM library and import | Complete and tested visually | The tab is 3D-only: four bundled CC0 VRoid characters (Vivi, Shibu, Shino, Vita) plus a local IndexedDB import library. Textured 3D room with window city, desk, bed and rug; city loft, night garden and arcade palettes; glasses, headphones and ribbon 3D accessories; hair, eye and outfit colours tint the VRM materials; blended idle/walk/sit/sleep/eat/window/phone/wave state machine with a live label; idle arm, shoulder and hip animation; pointer eye contact; six expressions, Happy and cheek blush verified. VRM 0.x models receive the standard 180° rotation. Poses are procedural, not motion capture |
| SEO | Sitemap, robots, canonical metadata, generated share image | Complete and tested | `/sitemap.xml`, `/robots.txt`, `/opengraph-image` return 200; Search Console verification and ad budget still need the owner |
| Computer control | Approved local commands | In progress | Local CLI with allowlist only; no browser control of the OS |
| Create your own anime | Pipeline design | Coming soon | No fake generate buttons |
| Nightfall game | City, character, NPCs, quests, shop, pet, saves | In progress | Three.js vertical slice; not a AAA game |
| Game | Unreal project | Blocked | UE5 was not installed; Blender pipeline and GLB produced |
| Windows EXE | Installer/portable | Complete and tested by CI | Portable EXE, setup EXE and arm64 DMG built by GitHub Actions in release v0.1.0; the app is a web wrapper around the live site |
| macOS DMG | App bundle | Complete and tested by CI | arm64 DMG built by GitHub Actions in release v0.1.0 |
| iOS IPA | Unsigned build | Complete and tested by CI | Unsigned IPA built by GitHub Actions in release v0.1.0; needs an Apple certificate to install |
| GitHub | Repository, CI, releases | Complete | Source, workflows and release assets published at `uzairahm014/miraveil` |
| Vercel | Live deployment | Live at miraveil.vercel.app | Neon Postgres backs accounts, sessions, posts and the counter. Production register, session, theme write, counter and pages were verified; the test account was removed. Uploads use Postgres/S3 |
| Data durability | Accounts, sessions, counter, progress | Complete and tested | Hosted Postgres (schema v3); sessions survived a server restart against the same database; 41/41 smoke checks pass |
| Free until 800k | Counter + automatic phase switch | Complete and tested | 16/16 checks on the hosted database with 800,000 temporary members: counter 800,001, phase `premium`, timestamp and notice stored, quotas switched, founding accounts keep 120 images/day and ZIP, new accounts get 10/day and no ZIP. Cleanup returned the real count to 0. No charge. |
