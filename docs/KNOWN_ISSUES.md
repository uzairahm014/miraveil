# Known issues

1. **Object storage needs a bucket key.** Accounts, sessions, posts, messages, progress and the member counter are stored in Neon Postgres and survive cold starts. Uploads now use an S3-compatible adapter when `S3_BUCKET` and `S3_PUBLIC_URL` are set (with the existing AWS endpoint and keys). Without those two values, production uploads return 503 instead of writing to the Vercel filesystem. The bucket was not created in this pass.
2. **No anime streams are hosted.** Official provider links are used. There is no embeddable licensed API in this build, so in-page playback works only for files and HLS URLs the user has the rights to use.
3. **No batch episode downloads.** Anime episodes and films cannot be redistributed. The downloads pipeline covers originals, clips, music, generated images and user uploads.
4. **Static wallpaper CSV absent.** The older ~880-entry static dataset was not supplied. Four original stills were created for this build. The live CSV was imported in full (1,794 unique rows).
5. **Third-party wallpaper URLs are not all verified.** Four sampled live URLs returned HTTP 206. The CSV's verification flag is preserved; no claim is made that all 1,794 files still resolve.
6. **Manga reader formats.** CBZ and ZIP work. CBR (RAR) and PDF are not supported and the reader says so.
7. **Editor optical flow.** Speed curves and frame blending are implemented. True optical-flow interpolation and generated frames are not. The UI and docs label this difference.
8. **Editor export.** Uses the browser's MediaRecorder. A real 1080p MP4 and a 120 fps MP4 encoded in Chromium. The 8K option is offered when a 7680×4320 canvas exists, but the 8K export failed with a recorder error on this machine. 120 fps is a request; the browser records at the rate the device can sustain.
9. **AI chat needs a model.** There is no bundled model. Ollama/LM Studio/llama.cpp or an OpenAI-compatible cloud endpoint must be connected. The app never fakes an answer.
10. **Image generation safety.** Safe mode always applies. "Uncensored" generation is not offered.
11. **AI computer control** is a local allowlisted CLI, not an OS-level GUI agent. The web UI cannot click your desktop or capture your screen.
12. **Game scope.** Nightfall is a vertical slice with a compact district, not a full AAA open world. Full-city streaming, vehicles, families and a long campaign are roadmap items. Unreal Engine 5 was not installed; the Blender pipeline and GLB assets are included.
13. **Desktop and iOS builds are web wrappers.** The Windows EXE, macOS DMG and unsigned IPA wrap the live site; they are not offline applications. The IPA needs an Apple certificate to install.
14. **Payments.** No charge flow is enabled. The £3 plan opens automatically and visibly at 800,000 members; taking money requires Stripe keys and an explicit checkout action.
15. **Moderation.** Reports and blocks exist. A full human moderation queue is not built.
16. **Test coverage.** 41 route/API smoke checks and the 16-check 800k test pass on the hosted database. Theme upload, live-wallpaper playback, editor 1080p/120 fps export, 8K failure, phone width 390 and the companion states were tested in Chromium. Tablet width, Nightfall WebGL gameplay, audio playback, group DMs/attachments and every button on every page remain untested.
17. **Brand clearance.** Preliminary name checks only. Formal UKIPO/WIPO clearance and domain purchase are still required.
18. **Companion movement.** A blended state machine now moves the avatar through idle, walk, sit, sleep, eat, window, phone and wave, with a state label and fitting expression. The poses are procedural bone rotations, not motion-capture clips. The wave raises the arm to the side rather than a full hand wave, and the sleep pose lies on the bed but the blanket is not deformed.
19. **VRM library is small.** Four CC0 VRoid characters are bundled (Vivi, Shibu, Shino, Vita). A large licensed anime-character library cannot be redistributed. Users import their own `.vrm`, stored in that browser's IndexedDB.
20. **Community gaps.** Feed, posts, likes and persistence were browser-tested. Group chat, attachments, typing indicators and read receipts were not fully exercised.
21. **Vercel cold start not directly observed.** Durability was verified by restarting a Node server against the same hosted database. The connection string is shared by all Vercel instances.
22. **Google visibility.** Sitemap, robots and share image are live. Search Console verification, indexing requests and any ad campaign need the owner's account and budget.
