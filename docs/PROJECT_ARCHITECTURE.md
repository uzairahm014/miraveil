# Project architecture decision record

## Chosen stack

Next.js 16 App Router + React 19 + TypeScript + Tailwind v4 + PostgreSQL (`pg`), with Neon as the hosted database in production and Vercel for deployment.

## Why

- One codebase covers the site, API, server rendering and route-level code splitting.
- A hosted Postgres database removes the Vercel serverless disk limit. Accounts, sessions, posts, messages and the member counter survive cold starts and are shared by every instance.
- Neon's Vercel Marketplace integration supplies `DATABASE_URL` for Production, Preview and Development without a separate account setup step.
- A relational schema fits lists, messages, follows, ledgers and ownership checks.
- Three.js and MediaRecorder cover the game and editor without desktop-only runtimes.

## Rejected

- **SQLite on Vercel**: the filesystem is ephemeral and per-instance. It was the first local build, then replaced with Postgres for production.
- **Supabase**: available credentials exist in the machine environment from another project, but using another project's database without explicit permission would be unsafe. Not used.
- **MongoDB/Firebase**: weaker relational guarantees for lists, messages, follows and ledgers.
- **A native Electron-first editor**: browser export is real and portable; native encoding can be added later.

## Risks

1. Uploaded media still needs object storage. The database is durable; `public/uploads` and `public/generated` are not durable on Vercel.
2. MediaRecorder formats vary. The export UI reports what the browser supports.
3. Third-party anime APIs can rate-limit. Detail requests use a disk cache and local fallback.
4. Third-party wallpaper links rot. The UI does not claim all links were re-verified.
5. Cold starts open a new database connection; the pool is small and queries are parameterised.

## Security model

- scrypt password hashing, HTTP-only cookies, server-side session rows.
- Parameterised SQL everywhere.
- Rate limits on login, registration and generation.
- Ownership checks on projects, uploads, messages, posts and saves.
- Upload MIME/size validation and generated names.
- AI keys encrypted at rest and never returned.
- PC theme changes are a user-run script, not remote control.
