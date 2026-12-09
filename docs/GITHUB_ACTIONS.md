# GitHub Actions

| Workflow | Runner | What it does |
| --- | --- | --- |
| `.github/workflows/ci.yml` | ubuntu-latest | Postgres 16 service, npm ci, `db:seed` from the committed catalogue, typecheck, build, start server, 41-check smoke test |
| `.github/workflows/desktop.yml` | windows-latest, macos-latest | Builds the Electron shell installer (NSIS/portable on Windows, DMG on macOS) |
| `.github/workflows/ios.yml` | macos-15 | XcodeGen, unsigned iOS build, package as `.ipa`, upload artifact |
| `.github/workflows/release.yml` | ubuntu-latest | Source ZIP, SHA-256 checksums, artifact upload |

Notes:

- Secrets are never printed. `CRON_SECRET` and `AFTERHOUR_SECRET` are optional repository secrets.
- The IPA is unsigned. It installs only after signing with an Apple certificate and provisioning profile.
- The desktop app is a shell around the Miraveil web app. Set `MIRAVEIL_URL` at build time or in the app settings file. It is not an offline bundle.
- GitHub free minutes are not unlimited. macOS jobs consume the most. The workflows are manual or tag-triggered to avoid waste.
- CI needs a Postgres database. The workflow starts a `postgres:16` service and sets `DATABASE_URL`, so the smoke test exercises the same async data layer as production. The latest run on `ef56f29` passed all 41 checks.
- The Windows EXE, macOS DMG and unsigned IPA were built by these workflows and published in release `v0.1.0`.
