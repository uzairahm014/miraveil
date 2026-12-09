# Feature tracker

Status words: **Complete and tested**, **Implemented, not fully tested**, **In progress**, **Blocked**, **Coming soon**.

| Area | Requirement | Status | Notes |
| --- | --- | --- | --- |
| Brand | New identity, logo, icon, favicon, colours, type, guidelines | Complete and tested | `docs/BRAND.md`; formal trademark clearance still required |
| Design | Dark cinematic responsive UI, motion, reduced-motion, mobile nav | Complete and tested | Layout checked in preview; all breakpoints use the same shell |
| Navigation | 18 sections, global search | Complete and tested | All 24 routes returned 200 in the smoke test |
| Anime catalogue | Trending, airing, films, genres, year, season, status, format, sort, pagination | Complete and tested | 140 AniList titles seeded |
| Anime detail | Characters, Japanese cast, related, recommendations, official links | Complete and tested | Live AniList fetch + disk cache + fallback to local data |
| Anime playback | Official links, local-file player, HLS, subtitles, speed, PiP, skip, resume | Implemented, not fully tested | Player never streams unlicensed content; browser playback not exercised |
| Anime streams | Licensed provider architecture and health handling | In progress | Official links only; no embeddable licensed API was available |
| Personal anime | Lists, scores, favourites, history, progress, continue watching | Complete and tested at API level | API smoke test passed; UI reads the same rows |
| Downloads | Batch ZIP for originals, user files, clips, music | Complete and tested | 702,829-byte ZIP verified (`PK` header) |
| Anime episode downloads | Batch episodes/movies | Blocked | Not authorised; links point to provider offline options |
| Manga | Catalogue, filters, details, official links | Complete and tested at SQL level | 96 titles |
| Manga reader | CBZ/ZIP, vertical/single/double, RTL/LTR, zoom, progress | Implemented, not fully tested | CBR/PDF clearly unsupported |
| Editor | Multi-track timeline, trim/split/ripple, keyframes, effects, presets, export | Implemented, not fully tested | Typecheck and unit-style tests by the editor module; MediaRecorder not run here |
| Editor | Optical flow / Twixtor-style frame generation | In progress | Speed curves + frame blending are real; true optical flow is not implemented and is labelled as such |
| Clips | Original transition/overlay library, preview, download | Implemented, not fully tested | 8 real generated MP4s; download path tested via ZIP |
| Static wallpapers | Library, uploads, filters, downloads | Complete and tested at API level | 4 original stills; older 880-entry static CSV was not supplied |
| Live wallpapers | 1,790 CSV records, preview, categories, upload, Lively export | Complete and tested at API/SQL level | Third-party files are not rehosted; 4 sampled URLs returned 206 |
| Themes | Home-screen theme editor, custom colours, image/video background | Implemented, not fully tested | Persists locally and to the signed-in account |
| PC themes | Windows wallpaper + accent pack | Implemented, not fully tested | Real PowerShell + ZIP export; not executed on Windows here |
| Community | Posts, likes, comments, follows, saves, reports, blocks | Implemented, not fully tested | SQL smoke tests passed; browser flow not fully exercised |
| Messages | DMs, groups, polling, typing, receipts, attachments | Implemented, not fully tested | No WebSocket dependency |
| Rewards | Points ledger, daily caps, achievements, anti-farming | Implemented, not fully tested | Server-side only; no fake engagement |
| Music | 5 original tracks, persistent player, playlists, queue | Implemented, not fully tested | MP3 files generated; playback not browser-tested |
| AI Studio | OpenAI-compatible connections, encrypted keys, health, streaming, agents | Implemented, not fully tested | Needs the user's model endpoint; no fake answers |
| Image generation | Free safe-mode generation, daily quota | Implemented, not fully tested | Real Pollinations request returned a JPEG during development |
| Uncensored generation | — | Not offered | Safety filters stay on; the UI says so |
| AI companion | Creation, SVG character, needs, routine, chat, persistence, relationship, outfits, accessories, idle questions | Implemented, not fully tested | Scripted lines labelled when no model is connected |
| AI companion | 3D VRM library and import | Implemented, not fully tested | Local IndexedDB library, drag/zoom, blink and six expressions; one sample VRM loaded earlier, but the final camera/framing and CSS blush were not visually confirmed in this pass |
| SEO | Sitemap, robots, canonical metadata, generated share image | Complete and tested | `/sitemap.xml`, `/robots.txt`, `/opengraph-image` return 200; Search Console verification and ad budget still need the owner |
| Computer control | Approved local commands | In progress | Local CLI with allowlist only; no browser control of the OS |
| Create your own anime | Pipeline design | Coming soon | No fake generate buttons |
| Nightfall game | City, character, NPCs, quests, shop, pet, saves | Implemented, not fully tested | Three.js vertical slice; not a AAA game |
| Game | Unreal project | Blocked | UE5 was not installed; Blender pipeline and GLB produced |
| Windows EXE | Installer/portable | In progress | Electron source + CI workflow; no EXE built in this run |
| macOS DMG | App bundle | In progress | CI workflow needs a macOS runner; not built here |
| iOS IPA | Unsigned build | In progress | SwiftUI WebView source + XcodeGen + CI; not built here |
| GitHub | Repository, CI, releases | In progress | Source and workflows included |
| Vercel | Live deployment | Live at miraveil.vercel.app | Serverless filesystem cannot persist SQLite; reads work, writes reset |
| Free until 100k | Counter + automatic phase switch | Complete and tested | The entitlement layer, counter API and daily cron all count real users; tested on a 100,002-user copy, which set `launch_phase=premium`, a timestamp and a notice. No charge without checkout. |
