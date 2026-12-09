# GitHub Actions

| Workflow | Runner | What it does |
| --- | --- | --- |
| `.github/workflows/ci.yml` | ubuntu-latest | npm ci, seed AniList + wallpapers, typecheck, build, start server, smoke test |
| `.github/workflows/desktop.yml` | windows-latest, macos-latest | Builds the Electron shell installer (NSIS/portable on Windows, DMG on macOS) |
| `.github/workflows/ios.yml` | macos-15 | XcodeGen, unsigned iOS build, package as `.ipa`, upload artifact |
| `.github/workflows/release.yml` | ubuntu-latest | Source ZIP, SHA-256 checksums, artifact upload |

Notes:

- Secrets are never printed. `CRON_SECRET` and `AFTERHOUR_SECRET` are optional repository secrets.
- The IPA is unsigned. It installs only after signing with an Apple certificate and provisioning profile.
- The desktop app is a shell around the Miraveil web app. Set `MIRAVEIL_URL` at build time or in the app settings file. It is not an offline bundle.
- GitHub free minutes are not unlimited. macOS jobs consume the most. The workflows are manual or tag-triggered to avoid waste.
- The Windows EXE, macOS DMG and iOS IPA have not been built in this workspace. The workflows are the reproducible build path.
