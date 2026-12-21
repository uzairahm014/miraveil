# Delivery status — 2026-12-13

## Local SSD database verification — latest

- Added an embedded PostgreSQL fallback for local Windows runs. It persists under `C:\MiraVeilMedia\database` by default and can be moved with `MIRAVEIL_LOCAL_DB_PATH`. Vercel still requires a hosted `DATABASE_URL`/`POSTGRES_URL`; the local database is not shared with a remote deployment.
- Verified persistence after restarting the production server: `/api/members` returned HTTP 200 with `available: true`, and `/api/auth/me` returned HTTP 200.
- Exercised real signup, login and account deletion through the API using a disposable test account, removed the account, and verified the member count returned to zero.
- Exercised the watch-party API with two disposable accounts and a temporary owner-supplied episode: host create, guest join, member count, host playback update, and guest polling all passed; the guest received position `123` and `playing: true`. Removed the test anime, episode, party and both accounts afterward.
- Exercised the direct-message video-call signaling API with two disposable accounts: DM creation, call, acceptance, offer delivery/polling and hangup passed. Removed both test accounts; the public member count returned to zero. This verifies signaling, not a camera-to-camera media session on an external network.
- Exercised the website upload route end to end: signup, 1×1 PNG upload to the SSD node (`storage: local`), signed-in byte-range read (HTTP 206, 16 bytes), storage-node deletion and account deletion all passed. The member count returned to zero.
- Exercised Manga Studio end to end with disposable accounts: created a series and chapter, uploaded a page to the SSD, saved and published it, rendered the published page for a second signed-in member, and saved a bookmark. The temporary series, accounts and SSD file were removed afterward.
- Exercised the local reader with a synthetic two-page CBZ in Chromium: archive unpacking, page ordering and rendering, single-page navigation, and IndexedDB persistence after reload passed. The imported file stayed in that browser profile.
- Exercised live AniList manga search and detail rendering with an empty local catalogue. A title result opened a detail page and the local-reader entry point returned HTTP 200.
- Added `/games` and `/games/nightfall` to the public route list so visitors can reach the existing browser game without an account. Unauthenticated production requests to both routes returned HTTP 200.
- `npm run typecheck` and `npm run build` passed after this change. Build-time warnings about missing hosted database variables are expected because this package has no remote database configured.

## What is included in this frontend package

- The supplied MiraVeil project is preserved, including its existing `/games/nightfall` Three.js game route.
- Four distinct supplied Aetherveil key art images are included under `public/game/aetherveil/` and shown in the Games page as concept-art references. The duplicate input image was included once.
- The anime player only labels SUB/DUB when the source contains the corresponding language information. Owner-supplied episode sources receive one bounded fallback attempt each after a fatal playback error. User-provided HLS manifest URLs are validated and fatal HLS playback errors have explicit recovery paths.
- Published owner-supplied episodes can be shared in a signed-in watch party. The host's play, pause and seek state syncs to up to 16 viewers; season-specific links preserve the selected episode when numbering restarts. Provider pages are not controlled. The local database/API path passed a two-member smoke test; a hosted deployment still needs its own database.
- Local Windows runs use the embedded database when no hosted PostgreSQL URL is set. Hosted deployments need a configured `DATABASE_URL`/`POSTGRES_URL`.

## Checks run

- `npm ci`: passed; 0 reported vulnerabilities.
- `npm run typecheck`: passed.
- `npm run build`: passed with exit code 0.
- `npm run typecheck`: passed on 2026-12-13 after the HLS input and recovery update.
- `npm run typecheck`: passed after adding season-specific episode selection and progress keys.
- `npm run build`: passed after the season-aware episode selection and watch-party changes. Next.js logged the expected missing-`DATABASE_URL` setup warnings; database-backed routes were not runtime-verifiable here.
- Local SSD storage node: authenticated upload, read, byte-range read, and delete passed against `C:/MiraVeilMedia/uploads`; unauthenticated file access returned HTTP 401. App upload round-trip still requires PostgreSQL metadata.
- Production server: `/`, `/about`, and `/login` returned HTTP 200; `/api/members` returned HTTP 503 while `DATABASE_URL` was absent; `/games` and `/games/nightfall` returned HTTP 307 to the existing sign-in gate.
- Edge browser: the local homepage rendered the database setup state.
- The source ZIP was kept intact. The deliverable package excludes installed dependencies and generated `.next` build output.

## Requirements that still need project access or external services

- **Aetherveil game:** the supplied ZIP contains Nightfall's web-game source and no Aetherveil Unity/Unreal project. Unity 6000.7 and Web Build Support are installed on this PC, but the Unity Hub's registered `MIRAVEEIL` path no longer exists. No Aetherveil WebGL build or full AAA open-world game is claimed.
- **Playable game verification:** the existing Nightfall page is public and returned HTTP 200. Its actual WebGL scene and gameplay were not browser-verified as part of this delivery.
- **Anime streaming:** the site uses official provider links and plays user-owned/owner-supplied files or HLS sources. No licensed embeddable provider API credentials or four verified free stream APIs were supplied. The app does not scrape or proxy unlicensed anime. HLS playback requires a permitted URL and the source host's CORS support; provider ads/access rules are not bypassed.
- **Calls:** one-to-one WebRTC voice/video calls use the existing authenticated signaling API. TURN can be configured through `.env.local`; this workspace has no TURN credentials, and calls cannot be verified across restrictive networks here. Group watch sync does not include group voice/video calls.
- **PC storage:** `npm run storage:node` runs the local storage node on `127.0.0.1:4510` and writes to `C:/MiraVeilMedia/uploads` when a private `MEDIA_NODE_TOKEN` is configured in `.env.local`. The deployed Vercel app cannot reach this PC without a secure tunnel. No tunnel or production deployment was started; `scripts/storage-boot.mjs` would publish a tunnel and change Vercel production settings.
- **Hosted database-backed features:** a deployed site needs its own PostgreSQL `DATABASE_URL`/`POSTGRES_URL`. A local Windows run uses its embedded database on `C:\MiraVeilMedia\database`; that local database is not bundled or shared with a deployment.
- **Manga catalog and reading:** AniList provides manga metadata, not manga page files. The reader supports CBZ/ZIP archives and image files supplied by the reader; Manga Studio publishes creator-uploaded pages. It does not contain or fetch every copyrighted manga. Community chapters and their uploaded pages require a signed-in account.
- **Remaining feature gaps:** see `KNOWN_ISSUES.md` and `FEATURE_TRACKER.md` for the editor's true optical-flow limit, 8K recorder limitation, game scope, unverified areas, and other outstanding dependencies.

## Run locally

1. Install Node.js 22 or later.
2. Run `npm ci` and `npm run dev` on Windows. The embedded database is created at `C:\MiraVeilMedia\database` on the first request.
3. Open `http://127.0.0.1:4310` and create an account.
4. Hosted deployments need `DATABASE_URL`/`POSTGRES_URL` and a separately configured durable media store.

To store uploads on the SSD node, set `MEDIA_NODE_URL=http://127.0.0.1:4510`, a private random `MEDIA_NODE_TOKEN`, and `MEDIA_NODE_ROOT=C:/MiraVeilMedia/uploads` in `.env.local`, then run `npm run storage:node` in another terminal. Local account and upload metadata persist in the embedded database; a hosted deployment needs its own database and cannot reach this PC unless you deliberately configure a secure tunnel.

For hosted deployments, keep the local database and storage node credentials private. They are not included in the source ZIP.
