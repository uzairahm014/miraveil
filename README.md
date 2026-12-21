# Miraveil

**Your world after dark.** A night-side entertainment platform: anime catalogue and player, manga library, professional browser editor, wallpaper and live-wallpaper libraries, community, messages, original music, a playable 3D game and an AI workspace.

- Product name: **Miraveil** (development folder: `afterhour/`).
- Stack: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, embedded PostgreSQL through PGlite for local Windows use, and PostgreSQL through `pg` for hosted deployments.
- Data: local Windows accounts and app data persist in the embedded database on the SSD. Hosted deployments use their own PostgreSQL connection. Uploaded media can use local disk, this PC's SSD storage node, or S3.
- Default local URL: <http://127.0.0.1:4310>
- Live preview: <https://miraveil.vercel.app>. Uploads stay on the PC's SSD while the storage node runs; without it they fall back to Postgres or S3.
- Release downloads: <https://github.com/uzairahm014/miraveil/releases/tag/v0.1.0>
- Everything is free. A public counter tracks real members. The 800,000 switch remains an internal phase flag; no charge flow is enabled.

## Quick start

```bash
npm install
npm run dev
```

Open <http://127.0.0.1:4310>. The schema and local database initialize automatically on the first request. The app is login-first: a signed-out visitor goes to `/login` and must sign in or join with email before the app opens, so the member counter only counts real accounts. Set `MIRAVEIL_PUBLIC_BROWSE=1` to allow guest browsing instead. Run `npm run db:seed:local` once to load the 140 anime, 96 manga and 1,794 live-wallpaper catalogue rows into the local database. Register an account to use lists, progress, uploads, community, manga publishing and messages. AniList supplies live anime and manga metadata; manga pages are files you own or pages uploaded by creators. The AI Studio needs your own model endpoint. Image generation uses Pollinations and needs a network connection. Hosted deployments need `DATABASE_URL` and `npm run db:migrate`.

Environment variables (see `.env.example`). `DATABASE_URL` is required for hosted deployments and optional for local Windows runs.

| Name | Purpose |
| --- | --- |
| `DATABASE_URL` | Hosted PostgreSQL connection string. Local Windows runs use the embedded database when this is empty. |
| `DATABASE_URL_UNPOOLED` | Optional direct (non-pooled) URL for migrations. |
| `AFTERHOUR_SECRET` | Key used to encrypt AI endpoint API keys at rest. |
| `CRON_SECRET` | Protects `/api/growth/tick` on a public deployment. |
| `NEXT_PUBLIC_SITE_URL` | Absolute site URL for metadata and Lively exports. |
| `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, `STRIPE_WEBHOOK_SECRET` | Only for the future paid plan. Billing is not implemented as a charge flow in this build. |
| `UPLOAD_DIR` | Folder on this PC for uploads when the app runs on the PC. Defaults to `.data/uploads` in development. |
| `MEDIA_NODE_URL` | Address of the storage node, for example `http://127.0.0.1:4510`. Set it on Vercel to the tunnel address to store live uploads on this PC. |
| `MEDIA_NODE_TOKEN` | Shared secret for the storage node. Use the same value on the node and the app. |
| `MEDIA_NODE_ROOT` | Node-side SSD folder, for example `C:/MiraVeilMedia/uploads`. |

## Store uploads on this PC's SSD

The storage node writes every upload to a folder on this PC. The app keeps the access rules and streams the file back through the signed-in route, so the SSD is not a public file server.

```bash
MEDIA_NODE_TOKEN=make-a-long-secret MEDIA_NODE_ROOT=C:/MiraVeilMedia/uploads node scripts/storage-node.mjs
# in another terminal, start the app with the same token:
MEDIA_NODE_URL=http://127.0.0.1:4510 MEDIA_NODE_TOKEN=make-a-long-secret npm start
```

The owner panel at `/admin` shows the active store, the folder and the stored size. The live site can use this PC only while the node is reachable: run a private tunnel such as Cloudflare Tunnel, then set `MEDIA_NODE_URL` and `MEDIA_NODE_TOKEN` in Vercel. The PC must stay on. Owner episode videos support resumable uploads up to 30 GB when an SSD node or S3-compatible bucket is configured; without durable media storage, the server keeps its 200 MB fallback limit. Other user uploads remain capped at 200 MB.

`node scripts/storage-boot.mjs` keeps this working after a restart. It starts the node and a Cloudflare quick tunnel, then updates `MEDIA_NODE_URL` in Vercel and redeploys when the free tunnel address changes. The Windows Startup shortcut `miraveil-storage.cmd` runs it at logon. A free quick tunnel gets a new address after each restart, so each boot triggers one redeploy. For a stable address, enable Tailscale Funnel and set `MEDIA_NODE_URL` to the Funnel host once.

## What is real

| Area | Status |
| --- | --- |
| Brand, design system, 18-section navigation, global search | Complete and tested |
| Anime catalogue (140 real AniList titles), filters, pagination | Complete and tested |
| Anime detail: characters, cast, related, recommendations, official links | Complete and tested; live AniList request with disk cache and fallback |
| Player: local files, HLS, subtitles, speed, PiP, fullscreen, resume, skip, keyboard | Implemented and tested live: MP4, HLS, subtitles, quality, resume and fullscreen |
| Anime streaming | AniList catalogue metadata, official provider links, and admin-published episodes from media the site has rights to distribute. Uploaded MP4/WebM/MOV and authorized HLS play in the site player; episode pages support VTT/SRT subtitles and a separate dub audio track. The admin publishes the catalog once; viewers do not have to upload files. |
| Manga catalogue and reader | Live AniList metadata search and detail pages, owner-supplied CBZ/ZIP reader, and creator-published page chapters. Upload and two-member reading flow tested. CBR and PDF are not supported. |
| Editor: multi-track timeline, keyframes, effects, presets, AI Edit, export | Implemented: guest projects persist in that browser; signed-in projects persist on the account. AI Edit applies prompt-directed changes to existing visual clips when a model is connected in AI Studio. Tested live: 720p, 1080p, 1440p and 4K presets; 8K is gated honestly |
| Wallpapers: 1,790 live records, 4 original stills, uploads, likes | Complete and tested at the API and SQL level; visual layout checked in preview |
| Theme editor, own image/video uploads, live wallpapers as themes, PC PowerShell pack | Tested: upload 200, live video 206 and playing, theme persisted after reload. The Windows PowerShell pack was generated but not run on this machine* |
| Community: posts, comments, likes, follows, profiles, DMs, notifications, points | Feed, likes, comments, follows and persistence tested live; group chat, attachments and moderation flows are not fully exercised |
| Messages | DMs, attachments, calls and notifications tested live; group chat and read receipts are not fully exercised |
| AI Studio | Real OpenAI-compatible proxy and real Pollinations image generation; needs your endpoint for chat |
| AI companion | 3D VRM companion with four bundled characters, room, wardrobe, expressions, state machine and scripted fallback. |
| 3D VRM avatars | The companion opens as a 3D character in a textured 3D room, never as 2D art. Four CC0 VRoid characters are bundled (Vivi, Shibu, Shino, Vita); import your own `.vrm` into the browser-local library. The room palette changes for the city loft, night garden and arcade settings. Glasses, headphones and a ribbon are real 3D accessories on the character. The companion walks, sits, sleeps, eats, looks out of the window, uses a phone and waves on its own timing, with a state label and blended poses.

The editor offers 8K and 120 fps when the browser and device support them. A real 1080p MP4 and a 120 fps MP4 were encoded in Chromium; 8K failed on the test machine and the UI reports the failure. Uploads use an S3-compatible bucket when `S3_BUCKET` and `S3_PUBLIC_URL` are set; without them, production refuses the Vercel filesystem. Visually verified: upright full-body render, idle arm/shoulder/hip animation (implemented; not recorded as a video), pointer eye contact, six facial expressions, Happy and cheek blush. Licences are in `public/models/LICENSE.md`. |
| Music and mini-player | 5 original tracks; playback not browser-tested in this run |
| Nightfall game | Playable Three.js vertical slice; not a AAA game. WebGL gameplay is not fully browser-tested. |
| Downloads | Real server-built ZIP for originals, clips, music and user-owned files; tested (702 KB archive) |
| Auth | Real scrypt passwords, HTTP-only session cookies; tested |
| Member counter and 800k switch | Tested on the hosted database with 800,000 inserted members: counter 800,001, phase `premium`, timestamp and notice stored, founding accounts keep 120 images/day and ZIP, new accounts get 10/day and no ZIP. No charge. Cleanup returned the real count to 0. |
| Windows EXE / macOS DMG | **Built** by GitHub Actions: portable EXE, setup EXE and arm64 DMG in `dist/` and the GitHub release |
| iOS IPA | **Built** unsigned by GitHub Actions; an Apple certificate is needed to install it |
| Vercel | **Live** at <https://miraveil.vercel.app>; the app reads and writes the Neon Postgres database, so accounts, sessions and the counter survive cold starts. Production register, session, theme writes and the 800k counter were verified, then the test account was removed. Uploaded media uses Postgres/S3. |

\* The PC pack script is generated by the browser. The user runs it. Miraveil does not change system settings by itself.

## Legal position

Miraveil links to licensed anime providers. It does not redistribute anime episodes, manga chapters or third-party wallpapers. The four bundled companion characters are CC0 VRoid samples; see `public/models/LICENSE.md`. The wallpaper CSV is an index; third-party files open on their creators' pages. Original art, music, clips, the Nightfall game and the Blender assets were made for this project.

## Documentation

`docs/PROJECT_MASTER_PLAN.md`, `docs/PROJECT_ARCHITECTURE.md`, `docs/ARCHITECTURE.md`, `docs/API_DOCUMENTATION.md`, `docs/FEATURE_TRACKER.md`, `docs/BUILD_STATUS.md`, `docs/KNOWN_ISSUES.md`, `docs/TEST_REPORT.md`, `docs/BRAND.md`, `docs/EDITOR.md`, `docs/MEDIA_HOSTING.md`, `docs/GAME.md`, `docs/AETHERVEIL_VISUAL_DIRECTION.md`, `docs/WALLPAPERS.md`, `docs/COMMUNITY.md`, `docs/MANGA.md`, `docs/CLIPS_MUSIC.md`, `docs/AI.md`, `docs/AI_SETUP.md`, `docs/GITHUB_ACTIONS.md`, `docs/BLENDER_PIPELINE.md`, `docs/UNREAL_SETUP.md`, `docs/SEO.md`, `INSTALLATION.md`, `DEVELOPMENT.md`.

## Search

`/sitemap.xml`, `/robots.txt` and `/opengraph-image` are generated by the app. Google Search Console verification, indexing requests and any paid advertising need the owner's Google account and a budget; see `docs/SEO.md`.

## Known limits

- SUB/DUB: admin-published videos can include VTT/SRT subtitles and a separate dub audio file. Track choice is available in the player for supported browser codecs. Official-provider audio choices stay on the provider's own player. Catalog metadata and official links do not supply full episode files.
