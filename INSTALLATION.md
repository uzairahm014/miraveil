# Installation

## Requirements

- Node.js 22 or newer. Tested on Node 26.13.
- npm 10+.
- ffmpeg on PATH only if you want to regenerate the original music and clips. They are already included.
- Network access for the AniList seed and image generation.
- Blender 5.3 only for the optional game asset script.

## Steps

```bash
cd afterhour
npm install
npm run seed
npm run import:wallpapers
node scripts/import-originals.mjs
npm run music
node scripts/make-clips.mjs
npm run build
npm start
```

Open <http://127.0.0.1:4310>.

The seed commands are idempotent. `npm run seed -- --force` refreshes the AniList catalogue. The wallpaper importer reads `data/wallpapers-live.csv`, which is the supplied dataset copied into the project.

## Reset local data

Stop the server, delete `data/afterhour.db*`, then run the seed commands again. This removes all accounts and user content.

## First account

Open `/signup`. The first real account is the start of the member counter. Use a handle of 3–20 letters, numbers or underscores and a password of at least 8 characters.

## AI model (optional)

1. Install Ollama, LM Studio or llama.cpp.
2. Pull a small model, for example `ollama pull llama3.2:3b`.
3. Start the server (`ollama serve` normally runs it).
4. In Miraveil, open `/ai` → Connections → add `http://127.0.0.1:11434/v1` and the model id.
5. Press Test. Chat streams only after a real health check.

Cloud endpoints work if they are OpenAI-compatible. A key is encrypted at rest. Never use an endpoint you do not trust: the server can call it.

## Desktop and mobile builds

See `desktop/README.md`, `ios/README.md` and `.github/workflows/`. The binaries are built on GitHub runners, not on this machine. The IPA is unsigned and needs an Apple certificate to install.
