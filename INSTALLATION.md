# Installation

## Requirements

- Node.js 22 or newer. Tested on Node 26.13.
- npm 10+.
- No separate database server is needed for a local Windows run; the app uses its embedded PostgreSQL database on the SSD.
- Hosted deployments need a PostgreSQL `DATABASE_URL` or `POSTGRES_URL`.
- ffmpeg on PATH only if you want to regenerate the original music and clips. They are already included.
- Network access for AI image generation and optional AniList refreshes.
- Blender 5.3 only for the optional game asset script.

## Steps

1. For a local Windows run, skip database setup. The database is created on the first request in `C:\MiraVeilMedia\database`. To use another folder, set `MIRAVEIL_LOCAL_DB_PATH` in `.env.local`.

   For a hosted deployment, create `.env.local` and set the hosted database URL:

   ```bash
   DATABASE_URL=postgresql://user:password@host/database?sslmode=require
   # Optional, for direct migrations:
   DATABASE_URL_UNPOOLED=postgresql://...
   ```

   With a linked Vercel project, `npx vercel env pull .env.local` fills the same variables.

2. Install and start locally:

   ```bash
   npm install
   npm run dev
   ```

   For a production build:

   ```bash
   npm run build
   npm start
   ```

3. Open <http://127.0.0.1:4310>.

The local database schema initializes automatically. Hosted database migrations use `npm run db:migrate`; `npm run db:seed` also adds the catalogue snapshot. `npm run db:export` regenerates `db/catalogue.json` from the current catalogue. The wallpaper importer reads `data/wallpapers-live.csv`, which is the supplied dataset copied into the project.

## Reset data

Local Windows data persists in `C:\MiraVeilMedia\database`; back it up before resetting it. Hosted data is managed by the configured PostgreSQL provider. To remove only test accounts and their content, run `npm run clean:tests` against the selected database.

## First account

Open `/signup`. The first real account is the start of the member counter. Use a handle of 3–20 letters, numbers or underscores and a password of at least 8 characters. The official `miraveil` team account is excluded from the public member count.

## AI model (optional)

1. Install Ollama, LM Studio or llama.cpp.
2. Pull a small model, for example `ollama pull llama3.2:3b`.
3. Start the server (`ollama serve` normally runs it).
4. In Miraveil, open `/ai` → Connections → add `http://127.0.0.1:11434/v1` and the model id.
5. Press Test. Chat streams only after a real health check.

Cloud endpoints work if they are OpenAI-compatible. A key is encrypted at rest. Never use an endpoint you do not trust: the server can call it.

## Vercel

The project is linked to Vercel. Production environment variables are `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `AFTERHOUR_SECRET` and `CRON_SECRET`. `vercel-build` runs the migration and seed before the Next build. Deploy with `npx vercel --prod`.

Uploaded media is stored on the local filesystem and is not durable on Vercel. Connect object storage before relying on uploads in production.

## Desktop and mobile builds

See `desktop/README.md`, `ios/README.md` and `.github/workflows/`. The binaries are built on GitHub runners, not on this machine. The IPA is unsigned and needs an Apple certificate to install.

