# Community, messages and creator rewards

Everything in this module is free. There is no premium gate, no paid post and no hidden limit above the documented anti-abuse limits.

## Routes

| Route | What it does |
| --- | --- |
| `/community` | Feed with Trending, New, Following and Edits tabs, composer, notifications, rewards, suggested creators and trending tags. Supports `?post=` and `?tag=`. |
| `/u/[handle]` | Public profile: banner, avatar, bio, join date, points, favourite anime, posts, achievements, transparent rewards ledger, followers, following, privacy state, block and report. |
| `/u/[handle]/followers` | Followers and following list with a tab switch. |
| `/messages` | One-to-one and group conversations, polling, typing, presence, read receipts, attachments, delete, block and report. Supports `?to=` and `?thread=`. |

The top navigation and mobile navigation are owned by the app shell. Notifications and messages are reachable from the community header.

## API

All mutations require a signed-in session. Inputs are trimmed, length-limited and validated. SQL is parameterised.

| Endpoint | Methods | Notes |
| --- | --- | --- |
| `/api/community/feed` | GET | Public read. Tabs, pagination, tag filter, real counts only. |
| `/api/community/posts` | POST | 5 posts per 10 minutes. Text, image, video or edit. Media must come from the Miraveil upload endpoint. |
| `/api/community/posts/[id]` | GET, DELETE | Delete is owner-only and reverses the post-created points. |
| `/api/community/posts/[id]/like` | POST | Unique like per user, self-like refused, blocked accounts refused, private posts hidden. |
| `/api/community/posts/[id]/comments` | GET, POST | One reply level; a reply to a reply attaches to the root. Visibility is checked, so private posts do not leak their comments. |
| `/api/community/posts/[id]/save` | POST | Toggles save and writes to `library_items`. |
| `/api/community/posts/[id]/report` | POST | Writes to `reports`. |
| `/api/community/follow` | POST | Follow or unfollow. +2 points once per follower. |
| `/api/community/block` | POST | Blocks in both directions for interaction, removes follows. |
| `/api/community/report` | POST | Profile report. |
| `/api/community/profile` | POST | Display name, bio, avatar, banner, privacy and favourite anime. |
| `/api/community/upload` | POST | JPG, PNG, WebP, GIF up to 8 MB; MP4, WebM, MOV up to 120 MB. Magic-byte check. |
| `/api/community/notifications` | GET, POST | List with unread count; mark all read. |
| `/api/community/me` | GET | Viewer, rewards and unread count. |
| `/api/community/checkin` | POST | +5 once per UTC day. |
| `/api/community/suggested`, `/tags`, `/anime` | GET | Side panels and favourite-anime search. |
| `/api/messages/threads` | GET, POST | Thread list. Create a DM or a group of up to 10 people. |
| `/api/messages/threads/[id]` | GET, POST | Member-only history and send. Read receipt is updated on read. |
| `/api/messages/typing` | GET, POST | In-memory typing state with a 6 second expiry. |
| `/api/messages/upload` | POST | Image or video attachment. |
| `/api/messages/messages/[id]` | DELETE | Sender-only soft delete. |
| `/api/messages/report` | POST | Member-only conversation report. |

## Data

The module uses the existing `users`, `posts`, `post_likes`, `comments`, `follows`, `threads`, `thread_members`, `messages`, `notifications`, `points_ledger`, `achievements`, `library_items`, `reports` and `blocks` tables. It adds two tables with `CREATE TABLE IF NOT EXISTS` and one nullable column when needed:

- `profile_settings (user_id, private, favourite_anime_id, updated_at)`
- `post_saves (post_id, user_id, created_at)`
- `comments.parent_id` (one reply level)

The schema setup is idempotent and runs on the first social request.

## Team account and content

If `@miraveil` is missing, the first social request creates it with a random password, the Miraveil mark as avatar and the bio "Official Miraveil account". Two welcome posts by the team are created once, clearly authored by the team. They have no seeded likes, comments or followers. Nothing else is seeded.

## Rewards ledger

Points are server-side and visible on the profile ledger.

| Action | Points | Guard |
| --- | --- | --- |
| Publish a post | +10 | 50 per UTC day; post must be stored first |
| First like from a unique account | +1 | Self-likes refused; duplicate likes impossible; unlike reverses once |
| New follower | +2 | Self-follow refused; unique follower row; re-follow does not pay again |
| Daily check-in | +5 | One per UTC day by ledger reference |

Deleting a post reverses the points it earned. Unliking reverses the like point once. Unfollowing does not remove earned follower points; a repeat follow does not pay again. The ledger is the source of truth and is shown in full on the profile (latest 12 entries).

Achievements: first post, 10 posts, first follower, 10 genuine likes, a night post, and 5 saved posts. They unlock from real counts only.

## Privacy and safety

- Private profiles hide posts from non-followers. Feed, post fetch, likes and comments all check visibility.
- Blocks hide posts and stop follows, messages, likes and comments in both directions.
- Messages are readable only by thread members. Attachments are validated server-side.
- Uploads use an extension allowlist, a MIME allowlist, a byte-signature check and per-user rate limits.
- Post, comment, follow, report, check-in, upload and message endpoints are rate-limited per user.
- React escapes all user text. Links for mentions and tags are internal routes.
- Reports are recorded for review. There is no moderation admin UI yet; reports need manual inspection in SQLite.

## Honest status

| Item | Status |
| --- | --- |
| Feed, tabs, pagination, tag filter | Complete; SQL checked, browser not run in this scoped build |
| Composer, upload validation, image/video posts | Complete; typechecked, browser not run |
| Likes, comments/replies, saves, shares | Complete; typechecked, browser not run |
| Profiles, inline edit, privacy, favourite anime | Complete; typechecked, browser not run |
| Followers/following, achievements, ledger | Complete; typechecked |
| Notifications and unread count | Complete; typechecked |
| DMs and groups, polling, typing, presence, receipts, attachments, delete | Complete; typechecked; typing and presence are per-process |
| Block, report | Complete; typechecked |
| Points anti-abuse and reversal | Complete in code; DB constraints and SQL smoke-tested |
| Browser end-to-end test | Not run, by the build contract that forbids starting a dev server |
| Realtime WebSocket updates | Not implemented; polling every 4–5 seconds is used |
| Comment editing/deletion | Not implemented |
| Admin moderation screen | Not implemented |
| Reposts | Not implemented; share copies a link only |

## Known limitations

- Presence and typing are stored in memory, so they are per Node process. A multi-instance deployment needs Redis or a database-backed presence table.
- Polling costs one request per open thread every 4 seconds; it is intentional for a single-server build.
- People lists show the latest 24 entries while the counts show the true totals.
- Group chats are capped at 10 people including the creator.
- Attachments are images and videos only. General file attachments are not exposed publicly.
- Uploads are written to local disk under `public/uploads`. A serverless or multi-instance deployment needs object storage and a shared presence store.
- The team account password is random and not shown; it is not a login account.

## Run it

```bash
cd afterhour
npm run dev
```

Open `http://127.0.0.1:4310/community`, `/messages` and `/u/miraveil`.

## Test evidence

The module typechecks with `npx tsc --noEmit --incremental false` (no errors in community, messages, profile or `src/lib/community.ts`). A SQLite smoke test confirmed the schema additions, feed visibility parameters, profile post query, suggested-creator query, comment reply column and the unique-like constraint. That test does not replace a browser test; the end-to-end flows were not run here.
