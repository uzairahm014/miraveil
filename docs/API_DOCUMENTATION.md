# API documentation

All routes are JSON unless stated. Mutations require the session cookie. Errors return `{ "error": "..." }` with 400/401/403/404/409/413/415/422/429/500.

## Account and growth

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | no | Create account. Body: email, handle, displayName, password (8+). Sets session cookie. |
| POST | `/api/auth/login` | no | Email + password. Rate limited. |
| POST | `/api/auth/logout` | session | Delete session. |
| GET | `/api/auth/me` | optional | Current user + live growth data. |
| GET | `/api/growth` | no | `{count, milestone, remaining, percent, phase, premiumEnabled}`. Also checks the milestone. |
| GET | `/api/growth/tick` | cron | Daily Vercel cron (Hobby limit). Every counter request also checks the milestone. Uses `CRON_SECRET` when set. |
| GET | `/api/account/export` | session | Full personal data export as a JSON attachment. |
| DELETE | `/api/account` | session | Delete the account. Body: password. Cascades related rows. |

## Search and theme

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/api/search?q=` | no | Grouped anime, manga, wallpapers, creators and posts. |
| GET | `/api/theme` | optional | Stored theme for the current user. |
| POST | `/api/theme` | optional | Upsert theme JSON; validated colours. |
| POST | `/api/theme/upload` | session | Multipart `file` (JPEG/PNG/WebP/MP4/WebM/MOV, 40 MB). Returns local URL and kind. |

## Anime

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/api/watchlist` | session | Body: animeId, status (`plan`, `watching`, `completed`, `on_hold`, `dropped`, `favourite`), optional score 1–100, or `remove:true`. |
| GET | `/api/progress?kind=episode` | optional | Last 100 progress rows for the user. |
| POST | `/api/progress` | optional | Body: kind, ref, label, position, duration. Stored only for sessions. |
| POST | `/api/favourites` | session | Body: kind, ref. Toggles. |
| POST | `/api/watch-together` | session | Body: `episodeId`. Creates a 12-hour party for a published owner supplied episode with a playable source. |
| POST | `/api/watch-together/:id/join` | session | Body: `episodeId`. Joins the matching party; up to 16 signed in viewers. |
| GET | `/api/watch-together/:id` | party member | Read synced play state and viewer count. |
| PATCH | `/api/watch-together/:id` | host | Update synced time/play state or end the party. |

## Manga

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/api/manga/progress` | optional | Reading position and chapter (local fallback in the reader). |

## Downloads

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/api/downloads/zip` | optional | Body `{ids}`. Allowed: `wallpaper:miraveil-original`, `upload:<owned>` (signed in), `generated:<owned>`, `clip:<id>`, `music:<id>`. Returns a ZIP; skips unpermitted items; 90 MB cap. |

## Wallpapers

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/api/wallpapers/list` | optional | Paged, filtered list. |
| POST | `/api/wallpapers/like` | session | Toggle a like. |
| POST | `/api/wallpapers/download` | optional | Counts and returns a local file URL, or the third-party source. |
| POST | `/api/wallpapers/upload` | session | Multipart upload (40 MB). |
| GET | `/api/wallpapers/upload` | session | Own uploads. |
| DELETE | `/api/wallpapers/upload` | session | Delete an own upload. |
| GET | `/api/wallpapers/lively?ids=` | no | Lively playlist JSON for owned/exportable live files only. |

## Community and messages

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/api/community/posts` | session | Create a post. The community feed is server-rendered; there is no public GET list. |
| GET/DELETE | `/api/community/posts/[id]` | optional/session | Post detail or owner delete. |
| POST | `/api/community/posts/[id]/like` | session | Toggle like (no self-like, unique row, points). |
| GET/POST | `/api/community/posts/[id]/comments` | optional/session | List or add a comment/reply. |
| POST | `/api/community/posts/[id]/save` | session | Save/unsave to library. |
| POST | `/api/community/posts/[id]/report` | session | Report a post. |
| POST | `/api/community/follow` | session | Follow/unfollow. |
| GET | `/api/community/profile?handle=` | optional | Public profile data. |
| POST | `/api/community/profile` | session | Update bio, avatar, banner, privacy. |
| GET | `/api/community/notifications` | session | Notifications. |
| POST | `/api/community/notifications` | session | Mark read. |
| GET | `/api/community/suggested` | optional | Suggested creators. |
| GET | `/api/community/tags` | no | Trending tags. |
| POST | `/api/community/upload` | session | Post media upload. |
| GET/POST | `/api/messages/threads` | session | List or create threads. |
| GET/POST | `/api/messages/threads/[id]` | session | Read/send messages. |
| DELETE | `/api/messages/messages/[id]` | session | Delete an own message. |
| POST | `/api/messages/typing` | session | Typing indicator. |
| POST | `/api/messages/report` | session | Report a user/message. |
| POST | `/api/messages/upload` | session | Attachment upload. |

## Editor and game

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET/POST | `/api/editor/projects` | optional | List/create projects (guest projects stay local). |
| GET/PUT/DELETE | `/api/editor/projects/[id]` | session | Load, save, delete an owned project. |
| GET/POST | `/api/game/save` | optional | Nightfall save for the signed-in user. localStorage fallback in the client. |

## AI

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET/POST | `/api/ai/connections` | session | List/add encrypted OpenAI-compatible connections. |
| POST | `/api/ai/connections/[id]/test` | session | Real `/models` health check. |
| DELETE | `/api/ai/connections/[id]` | session | Remove a connection. |
| POST | `/api/ai/chat` | session | Streaming SSE chat through the configured endpoint. |
| POST | `/api/ai/tasks` | session | Plan and run a real task against the model. |
| POST | `/api/ai/companion` | optional | Companion chat/actions; scripted fallback without a model. |
| POST | `/api/images/generate` | session | Pollinations image generation, saved locally, daily quota and safety blocklist. |

Exact request bodies for module endpoints are in each module's documentation and route source; this is the contract index, not a substitute for reading validation code.
