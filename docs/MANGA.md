# Manga — catalogue and local reader

Status date: 9 December 2026.

## Routes

| Route | What it does |
| --- | --- |
| `/manga` | Discovery from the real 96-row AniList manga table. Search, genre, status, sort, pagination. |
| `/manga/[id]` | Synopsis, metadata, genres, score, progress, official-source panel, similar titles. |
| `/manga/read` | Local reader. Opens from the detail page with `mangaId` and `title`, or as a standalone local library. |
| `GET/POST /api/manga/progress` | Reads and writes `manga_progress` for the signed-in user. |

## Data

- 96 manga records seeded from the AniList GraphQL API into the `manga` table by `scripts/seed.mjs`.
- Genres are stored as a JSON array and filtered with a quoted `LIKE`, not a fake client filter.
- Attribution to AniList appears on the catalogue footer, the detail sidebar and the official-source panel.
- No manga pages are stored, scraped or proxied. The detail page links to AniList, Manga Plus and Viz Media for
  official availability. The reader only opens files the user selects.

## Catalogue filters

- Search: title and English title, server-side.
- Genre: any genre with counts from the live table (Action = 62, for example).
- Status: Releasing and Finished — the only two statuses in this snapshot.
- Sort: popularity, score, newest, chapter count, title.
- 24 per page, with clamped pagination.
- The filter bar is URL-driven, so a filtered view can be shared.

## Reader

Supported:

- CBZ and ZIP, unzipped in the browser with `fflate`.
- Multiple image files at once, treated as one loose chapter.
- Multiple archives at once, each treated as a chapter.
- Modes: vertical scroll, single page, double page.
- Reading direction: right-to-left (default) and left-to-right.
- Zoom from 50% to 200%, available on mobile and desktop.
- Brightness from 0.4 to 1.25.
- Fullscreen (`F`), page keys, space to advance, `M` to cycle modes.
- Page slider, page counter, chapter selector.
- Drag and drop onto the reader or the stage.
- Local library panel with open and delete.
- Progress saved to `localStorage` per book on every page change, debounced.
- Signed-in progress also posted to `manga_progress` when the book is linked to a catalogue title.
- The detail page shows the last synced page and chapter.

Not supported yet, and said plainly in the UI:

- CBR/RAR archives. The importer refuses them and asks for CBZ/ZIP.
- PDF files. The importer refuses them and suggests image export.
- Any online manga reading. Miraveil has no licensed online reader.

## Local storage

- Files live in IndexedDB (`miraveil-manga`, store `books`) in this browser only.
- Deleting a book removes it from IndexedDB after a confirmation.
- A corrupted archive shows a readable error; it does not crash the page.
- Files over 220 MB are refused.
- Object URLs are created for the open chapter and revoked when pages change or the component unmounts.

## Status

| Item | Status |
| --- | --- |
| Catalogue, filters, pagination | Complete. SQL verified against the real database (96 total, Action 62, “chainsaw” 1, Releasing 58). |
| Detail page, similar titles, official links | Implemented. Typecheck passes. Not viewed in a browser from this module. |
| CBZ/ZIP import and reader | Implemented. Typecheck passes. The parser was exercised under Node with a real ZIP: 3 images came back in natural order, `.txt` and `__MACOSX` entries were excluded, and CBR/PDF were refused. The UI was not exercised in a browser here (shared workspace; no dev server per the build contract). |
| Image folder import | Implemented. Natural image ordering was unit-checked (1.jpg, 2.jpg, 10.jpg). UI not exercised in a browser. |
| Progress sync API | Implemented, validates manga ID and page. Not exercised over HTTP here. |
| CBR/RAR/PDF | Blocked on a RAR and PDF parsing dependency. Explicit refusal in the UI. |
| Online manga | Not offered. No licensed source. |

## How to verify by hand

1. Run `npm run dev` in `afterhour/`.
2. Open `/manga`, filter by genre and search for “chainsaw”.
3. Open a title, press **Read my file**, and import a CBZ or a set of images.
4. Change mode, direction, zoom and brightness. Reload the page and confirm the book and page reopen.
5. Sign in first to see “progress synced” and the last page on the detail page.

## Known issues

- Double-page mode assumes uniform page widths; a wide spread can still fit but may letterbox.
- All page object URLs for a chapter are held at once. Very large chapters use more memory.
- Local files do not move between browsers or devices. Only the page number syncs.
- The reader does not extract a chapter list from the archive folders; each imported file is one chapter.
