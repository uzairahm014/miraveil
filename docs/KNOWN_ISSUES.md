# Known issues

1. **Vercel + SQLite.** Vercel serverless functions have no durable disk. The app is live at <https://miraveil.vercel.app> and copies a seeded database to `/tmp` per instance, so browsing and the counter work. Accounts, sessions, uploads, posts and progress made there are **not durable** and reset on a cold start or a different instance. A production deployment needs a hosted database (Postgres/Neon/Supabase) and an object store, or a Node host with a persistent disk. The code is written for a single Node server.
2. **No anime streams are hosted.** Official provider links are used. There is no embeddable licensed API in this build, so in-page playback works only for files and HLS URLs the user has the rights to use.
3. **No batch episode downloads.** Anime episodes and films cannot be redistributed. The downloads pipeline covers originals, clips, music, generated images and user uploads.
4. **Static wallpaper CSV absent.** The older ~880-entry static dataset was not supplied. Four original stills were created for this build. The live CSV was imported in full (1,790 unique rows).
5. **Third-party wallpaper URLs are not all verified.** Four sampled live URLs returned HTTP 206. The CSV's verification flag is preserved; no claim is made that all 1,790 files still resolve.
6. **Manga reader formats.** CBZ and ZIP work. CBR (RAR) and PDF are not supported and the reader says so.
7. **Editor optical flow.** Speed curves and frame blending are implemented. True optical-flow interpolation and generated frames are not. The UI and docs label this difference.
8. **Editor export** uses the browser's MediaRecorder. WebM is the reliable format; MP4 depends on the browser. Export was not exercised in the final test pass.
9. **AI chat needs a model.** There is no bundled model. Ollama/LM Studio/llama.cpp or an OpenAI-compatible cloud endpoint must be connected. The app never fakes an answer.
10. **Image generation safety.** Safe mode always applies. "Uncensored" generation is not offered.
11. **AI computer control** is a local allowlisted CLI, not an OS-level GUI agent. The web UI cannot click your desktop or capture your screen.
12. **Game scope.** Nightfall is a vertical slice with a compact district, not a full AAA open world. Full-city streaming, vehicles, families and a long campaign are roadmap items.
13. **Desktop/iOS binaries** were not built on this machine. Electron and SwiftUI sources plus GitHub Actions are provided. The IPA will be unsigned and needs an Apple certificate to install.
14. **Payments.** No charge flow is enabled. The £3 plan opens automatically and visibly at 100,000 members; taking money requires Stripe keys and an explicit checkout action.
15. **Deployment storage for uploads.** Uploads go to `public/uploads`, which works on a normal Node host but not on a serverless read-only filesystem. Use object storage for production.
16. **Moderation.** Reports and blocks exist. A full human moderation queue is not built.
17. **Test coverage.** 38 route/API smoke checks passed. Real browser interaction for the editor export, game WebGL, audio, DM, uploads and mobile breakpoints remains untested.
18. **Brand clearance.** Preliminary name checks only. Formal UKIPO/WIPO clearance and domain purchase are still required.
19. **VRM visual state.** One sample VRM rendered, then an orientation/camera change left the viewer blank. The latest patch centres the model and uses `VRMUtils.rotateVRM0` so VRM 0.x faces the camera, but the final view and the CSS blush overlay were not visually confirmed. Imported VRMs live in IndexedDB for one browser only.
20. **No bundled VRM library.** A large licensed character library cannot be redistributed. The app ships no third-party character files; users import their own `.vrm`.
21. **Companion movement.** The 3D avatar blinks, sways and changes expression. It does not walk, eat, sleep or sit on a windowsill as an animation. Those states are shown by the routine and needs, not by skeletal animation.
