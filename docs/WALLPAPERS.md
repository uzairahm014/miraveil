# Miraveil — Wallpapers and Live Wallpapers

Owner: wallpaper module. Routes: `/wallpapers` and `/wallpapers/live`.

## What exists

| Feature | Status | Notes |
| --- | --- | --- |
| Live wallpaper index | Complete and tested (data layer) | 1,790 rows in `wallpapers` from the supplied CSV. Server-side pagination, search, filters, sort. |
| Masonry gallery | Implemented, not viewed in a browser | CSS columns: 2 → 5 columns. Hover preview only for the card under the pointer. |
| Real video preview | Implemented, not fully tested | MP4/WebM streams directly from the third-party source. Sample media returned HTTP 206. Some hosts may block hotlinking. |
| Preview modal | Implemented, not viewed | Play, mute, like, copy link, source link, honest third-party notice. Escape and scroll lock. |
| Likes/favourites | Implemented; SQL checked, API not exercised | `wallpaper_likes` + counter. Signed-in only. No imported like totals (all were 0). |
| Filtering | Implemented, not viewed | Search, collection, series, orientation, resolution, sort. URL driven, shareable. |
| Downloads | Implemented; permission logic checked by review, API not exercised | Only local uploads/originals download from Miraveil. Third-party items open at the source. Download counter increments only for our files. |
| Premium gating | Implemented; payments not connected | Live download and Lively export require `plan = 'premium'`. Server returns 402. Preview is free. |
| Own uploads | Implemented, not round-trip tested | MP4/WebM/MOV/JPEG/PNG/WebP, 40 MB, content sniffing, extension whitelist, 100-file cap. List and delete own files. |
| Lively playlist | Implemented, not tested in Lively | `GET /api/wallpapers/lively?ids=…`, valid `LivelyInfoModel` array, only local live files. |
| Static wallpapers | Blocked by missing dataset | The older ~880-row static CSV was not in the workspace. No substitute was invented. Original rows appear in the same table with `origin='miraveil-original'`. |
| PC theme link | Complete | Links to `/settings?tab=appearance`. Miraveil does not change desktop settings itself. |
| Third-party URL checks | Partially tested | Four sampled thumbnails/videos answered HTTP 206 with the expected content types. All 1,790 were not rechecked. |

## Data audit

- Source file: `data/wallpapers-live.csv`, an exact copy of the supplied attachment. The original attachment is untouched.
- Parsed 1,790 data rows, 1,790 unique ids, all `kind = 'live'`.
- Collections: Anime 424, Demon Slayer 298, Genshin Impact 204, Dragon Ball 173, Chainsaw Man 124, Arknights 92, Fate Series 65, Blue Archive 62, Bleach 57, Attack on Titan 47, plus smaller sets.
- One CSV row contained an extra `|` in its title, which shifted its columns. Record `mtd3y2e01grx2` was repaired by hand from its own media URL: title "Gugu Gaga (Arknights: Endfield)", category/anime "Arknights: Endfield", thumbnail derived from the known MotionBGs pattern, source page `https://motionbgs.com/gugu-gaga-arknights-endfield`.
- The shared importer `scripts/import-wallpapers.mjs` (owned by the lead) fails on some rows because `Number("")`/non-numeric `likes` and `downloads` become NaN and violate `NOT NULL`. A first run stopped after 498 rows. The full 1,790 were inserted with a one-off Node command that coerces invalid numbers to 0. **The shared importer still needs the same fix**; it was not edited by this module.
- Imported likes and downloads were all zero, so the gallery shows honest Miraveil engagement counts, not inherited numbers.
- `mature` is 0 for every row, so the public gallery shows all records.

## Rights policy

- Third-party rows (`origin='lively-csv'`) are an index. The card, preview and buttons stream from or link to the creator's server. Miraveil does not proxy, cache or rehost those files.
- The modal says the link was not rechecked by this build.
- Only rows with `origin='upload'` or `origin='miraveil-original'` can download from `/uploads/...` or be exported to Lively.
- Uploads are the user's responsibility. The UI says: only upload work you own or may share.
- Lively Wallpaper is a separate open-source app. Miraveil links to it and never installs it.

## Files

```
src/app/wallpapers/page.tsx                 all / static / live gallery
src/app/wallpapers/live/page.tsx            live-only cinematic page
src/components/wallpapers/WallpaperGrid.tsx masonry, hover video, load more, likes
src/components/wallpapers/WallpaperPreview.tsx
src/components/wallpapers/WallpaperFilters.tsx
src/components/wallpapers/UploadPanel.tsx
src/components/wallpapers/LivelyExport.tsx
src/components/wallpapers/LiveHero.tsx
src/components/wallpapers/CategoryRail.tsx
src/components/wallpapers/PcThemeCta.tsx
src/components/wallpapers/types.ts
src/lib/wallpapers.ts                       server queries, facets, permissions
src/app/api/wallpapers/list/route.ts
src/app/api/wallpapers/like/route.ts
src/app/api/wallpapers/download/route.ts
src/app/api/wallpapers/upload/route.ts      GET list, POST upload, DELETE own
src/app/api/wallpapers/lively/route.ts
public/uploads/wallpapers/                  runtime uploads (not committed)
```

## API

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/api/wallpapers/list?q=&kind=&category=&anime=&orientation=&style=&sort=&page=&pageSize=` | optional | Paginated cards, includes `liked` when signed in. Max page size 60. |
| POST | `/api/wallpapers/like` `{id}` | required | Toggle a favourite. Returns the real count. |
| POST | `/api/wallpapers/download` `{id}` | required for live | Premium check for live. Increments downloads only for Miraveil-hosted files. Returns `{url}` or `{external, sourceOnly}`. |
| GET | `/api/wallpapers/upload` | optional | Your 60 newest uploads. Empty for guests. |
| POST | `/api/wallpapers/upload` | required | Multipart `file` + `title`. Sniffs contents, validates extension and 40 MB limit, stores in `public/uploads/wallpapers/`. Returns 201 with the card. |
| DELETE | `/api/wallpapers/upload?id=` | required | Deletes only your own upload and its file. |
| GET | `/api/wallpapers/lively?ids=a,b` | premium | Downloads a `LivelyInfoModel[]` JSON playlist for local live items only. 422 if none qualify. |

## Security and limits

- Uploaded names are generated (`wp_<random>.<detected-ext>`). Paths are resolved and must stay inside `public/uploads/wallpapers/` before deletion.
- Contents must match JPEG, PNG, WebP, MP4/MOV (`ftyp`) or WebM (EBML) magic bytes. A renamed executable is rejected.
- Limit: 40 MB per file, 100 uploads per account, 60 returned in the management list.
- Remote media is never fetched server-side, so there is no SSRF path.
- The Lively URL is built from the request origin and local paths only.
- No API returns another user's uploads or private data.
- Downloads of live files are refused for free plans at the API, not only in the UI. The current plan field is set by the billing module; no payment is processed by this module.

## Manual test steps (needs a running app)

1. `npm run dev`, open `/wallpapers`. Confirm 1,790 live records, tabs, counts and masonry.
2. Search `zenitsu`, filter Demon Slayer and 4K. Confirm URL updates and Load more appends without duplicates.
3. Open a preview: video plays, mute toggles, note appears for third-party files, Copy link works.
4. Sign in, like a card, reload, confirm the count and filled heart persist in PostgreSQL.
5. Upload a small PNG and a short MP4. Confirm they appear under Your uploads, play/download, then delete each.
6. With a free account, press a live download: the UI offers `/pricing`; call the API directly and confirm 402.
7. Set a test user's plan to `premium`, export a Lively playlist for an own live upload, open the JSON and check the fields.
8. Check `/wallpapers/live` on a 390 px viewport: 2 columns, filters collapse, no horizontal scroll.

## Verification done here

- `npx tsc --noEmit`, filtered to this module: no errors. The full project typecheck fails on other modules still being built by the lead; those errors are outside this ownership.
- SQL checks against the real database: search `demon` returns 305 matches; facets and rail queries return the expected collections; live count is 1,790.
- HTTP range checks on four sampled media URLs (three thumbnails, one live MP4): all returned `206` with `image/jpeg` or `video/mp4`.
- No browser run and no dev server, by the shared-workspace rule. UI layout, video playback in a browser, upload round-trip and Lively import remain unverified.

## Known issues / not done

- The shared CSV importer (`scripts/import-wallpapers.mjs`) still crashes on non-numeric `likes`/`downloads`. Fix is lead-owned.
- No static wallpaper dataset was supplied. The Static tab is honest and empty until uploads or originals exist.
- URL validity, hotlink policy and codec support vary by host. The UI reports a failed video rather than hiding it.
- `.mov` playback depends on the browser codec; Lively supports more formats than browsers.
- Lively's import of an absolute-URL playlist was not tested. The export only includes files Miraveil is allowed to host.
- Uploads live on the local filesystem and are not in version control. A serverless deploy needs object storage (lead-owned infrastructure).
- There is no bulk download ZIP for wallpapers; the existing Downloads pipeline belongs to the lead.
- If Miraveil original static rows are added, use local paths under `/wallpapers/...` (and set `origin='miraveil-original'`) so the download action works. Absolute remote URLs are treated as source-only.
