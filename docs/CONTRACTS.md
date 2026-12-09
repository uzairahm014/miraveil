# Miraveil build contracts

Codename folder: `afterhour/`. Product name: **Miraveil**. Never use AnimeVault or AfterHour in the UI.

## Stack

- Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS v4.
- PostgreSQL through `pg`. Use the async `src/lib/db.ts` helpers: `all`, `get`, `run`, `transaction`, `json`, `uid` (await every call).
- Auth through `src/lib/auth.ts`: `getSessionUser()`, `requireUser()` (throws `Unauthorized`), `publicUser()`, `imageQuota()`.
- Design system in `src/app/globals.css`. Use the existing classes: `panel`, `glass`, `btn`, `btn-primary`, `chip`, `eyebrow`, `display`, `serif`, `poster`, `section-head`, `page`, `input`, `select`.
- Icons: `lucide-react`.
- Music: `usePlayer()` from `@/components/Providers`. Themes: `useTheme()`, `THEME_PRESETS`.

## Rules

1. Own only the files and folders in your brief. Never edit another module's files, `package.json`, `src/app/globals.css`, `src/lib/db.ts`, `src/lib/auth.ts`, `src/app/layout.tsx`, `src/components/Shell.tsx`, `src/lib/brand.ts`, `db/schema.sql`.
2. You may add new tables only with `CREATE TABLE IF NOT EXISTS` inside your own server module (no edits to `schema.pg.sql`), or use existing tables.
3. Next 16: `params` and `searchParams` are Promises. Server pages that read the DB need `export const dynamic = "force-dynamic"`.
4. Do not run `next build` or `next dev` — other agents share this workspace. Run `npx tsc --noEmit` only, and report the result. Do not run `npm install`.
5. No fake data, no fake counts, no fake success messages, no fake AI answers, no placeholder buttons that claim a feature works. If a feature cannot work, label it "Coming soon" or "Blocked" and explain.
6. Never stream or redistribute copyrighted anime or manga. Show official provider links instead. Never label SUB as DUB.
7. Keep every page responsive with the existing classes. Mobile bottom navigation and top bar are already in the shell.
8. Use plain `<img loading="lazy">` for remote artwork (Next image hosts are limited).
9. Write the docs file named in your brief with an honest status table: Complete and tested / Implemented, not fully tested / In progress / Blocked / Coming soon.
10. Test in code, not claims: run a build-free typecheck. If you add an API, also exercise it with a Node fetch against a temporary dev server only if no other agent is building. Prefer a small unit-style script with `node` for pure logic.

## Database facts

- `anime` holds 140 records from AniList; `manga` holds 96. `wallpapers` holds 1,794 live wallpapers from the supplied CSV (third-party sources; link out, do not rehost).
- The hosted database currently has one official `miraveil` team account, two team posts, no real members and no sessions. Do not seed fake members, likes or engagement.
- `users`, `sessions`, `posts`, `comments`, `post_likes`, `follows`, `messages`, `threads`, `notifications`, `points_ledger`, `achievements` exist.
- `editor_projects`, `themes`, `ai_connections`, `ai_messages`, `companions`, `image_jobs`, `library_items`, `game_saves`, `watchlist`, `progress`, `manga_progress`, `favourites`, `reports`, `blocks` exist.

## Env

- `DATABASE_URL` is the PostgreSQL connection string. `DATABASE_URL_UNPOOLED` is optional for direct migrations.
- `AFTERHOUR_SECRET` encrypts AI endpoint keys; `CRON_SECRET` protects the public milestone tick.
- `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, `STRIPE_WEBHOOK_SECRET` are optional; billing is off without them.
- AI connections are stored server-side. API keys are never returned to the browser.

## PostgreSQL notes

- The schema lives in `db/schema.pg.sql` (version 3). `npm run db:migrate` applies it; `ensureReady` also applies it on first query.
- `EXISTS` returns a boolean. Use `Number(value) === 1` for flags and `COUNT(*)::int` when a number is required.
- A SELECT alias cannot be reused inside an `ORDER BY` expression; repeat the subquery or wrap the query.
- Use `ILIKE` for case-insensitive search and ISO strings for timestamps.

## Public APIs already present

- `GET /api/search?q=` — grouped results.
- `GET/POST /api/theme` — per-user theme.
- Auth and billing endpoints are built by the lead (see `docs/`).
