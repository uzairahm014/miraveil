# Project master plan

## Audit of this machine (2026-12-09)

- Windows 11, Node 26.13.0, npm 11.20.0, Git 2.56.0, Bun 1.4.2.
- 184 GB free disk.
- Blender 5.3 installed at `C:/Program Files/Blender Foundation/Blender 5.3`.
- Epic Games Launcher installed; **Unreal Engine 5.8 itself was not found**.
- GitHub CLI authenticated as `uzairahm014`; Vercel CLI authenticated.
- ffmpeg 9.1 available (used for original music and clips).
- Existing workspace contains an unrelated Aurora iOS project at the root. It was not modified. The new product lives in `afterhour/`.
- No previous AnimeVault archives were found in this workspace.
- Supplied dataset: one live-wallpaper CSV (1,790 data rows). The older static dataset (~880 entries) and the `[WALLPAPER_CSV_DIRECTORY]` were not supplied.

## Phases

1. **Audit** — complete (above).
2. **Architecture** — Next.js + hosted PostgreSQL (Neon); see `ARCHITECTURE.md`.
3. **Brand and UI** — complete; see `BRAND.md`.
4. **Core website** — anime, manga, wallpapers, library, downloads, settings, auth: built and smoke-tested.
5. **Editor** — built; export not browser-tested.
6. **Community** — built; feed and likes browser-tested, hosted-DB queries pass.
7. **AI** — built; needs the user's model endpoint.
8. **Game** — playable Three.js vertical slice; Blender assets generated; Unreal blocked.
9. **Applications** — source and CI workflows; EXE, DMG and unsigned IPA built by GitHub Actions.
10. **Testing** — typecheck, build, 41 route/API checks, 16-check hosted 100k test, browser review of the VRM companion and signed-in pages.
11. **Release** — source ZIP, checksums, GitHub push, Vercel production deploy.

## Scope decisions

- Official streaming links only. No unlicensed episode hosting or downloads.
- The supplied live-wallpaper CSV is an index; third-party files are linked, not rehosted.
- All features are free during growth. The 100,000-member switch is public and automatic, not hidden.
- "Uncensored" image generation is not offered. Safety filters stay on.
- Production uses Neon Postgres. Uploaded media still needs object storage and is stated as ephemeral on Vercel.
