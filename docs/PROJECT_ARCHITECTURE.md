# Project architecture decision record

## Chosen stack

Next.js 16 App Router + React 19 + TypeScript + Tailwind v4 + SQLite (`node:sqlite`) on a single Node server.

## Why

- One codebase covers the site, API, server rendering and route-level code splitting.
- `node:sqlite` is built into Node 26: no native module install, no external account for local development, real durable storage on a normal host.
- A single process keeps auth, community, messages and progress simple and transactional.
- Three.js and MediaRecorder cover the game and editor without desktop-only runtimes.

## Rejected

- **Serverless-only database via Vercel KV/Postgres**: would work, but requires an external account and a full async data-layer rewrite. The local build prioritises a working product.
- **Supabase**: available credentials exist in the machine environment from another project, but using another project's database without explicit permission would be unsafe. Not used.
- **MongoDB/Firebase**: weaker relational guarantees for lists, messages, follows and ledgers.
- **A native Electron-first editor**: browser export is real and portable; native encoding can be added later.

## Risks

1. SQLite is single-host. Horizontal scaling needs Postgres and object storage.
2. Media uploads on a read-only serverless filesystem fail. Use object storage.
3. MediaRecorder formats vary. The export UI reports what the browser supports.
4. Third-party anime APIs can rate-limit. Detail requests use a disk cache and local fallback.
5. Third-party wallpaper links rot. The UI does not claim all links were re-verified.

## Security model

- scrypt password hashing, HTTP-only cookies, server-side session rows.
- Parameterised SQL everywhere.
- Rate limits on login, registration and generation.
- Ownership checks on projects, uploads, messages, posts and saves.
- Upload MIME/size validation and generated names.
- AI keys encrypted at rest and never returned.
- PC theme changes are a user-run script, not remote control.
