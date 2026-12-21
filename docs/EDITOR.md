# Miraveil Editor

The editor is a real browser video editor, not a trimmer demo. It lives at `/editor` and the full-screen workspace lives at `/editor/[id]`. Everything is free; there is no paywall in this module.

## What is here

| Area | Status |
| --- | --- |
| Project dashboard: create, rename, duplicate, delete, templates, local guest projects | Complete |
| Full-screen workspace: media bin, preview, inspector, timeline, autosave | Complete |
| Multi-track timeline: video, overlay, titles, audio, add/remove tracks (12 max) | Complete |
| Drag, trim, split, ripple delete, snapping, zoom, fit, frame seek | Complete |
| Track lock, mute and hide | Complete |
| Undo / redo (60 steps), keyboard shortcuts | Complete |
| Media import: video, audio, image, font (200 MB per file) | Complete |
| IndexedDB media persistence, account project JSON, recovery copy | Complete |
| Keyframes: position, scale, rotation, opacity, blur, volume, brightness, saturation, glow | Complete |
| Easing: linear, ease in, ease out, ease in-out, cubic bezier with editable control points | Complete |
| Effects: blur, glow, RGB split, glitch slices, grain, vignette, shake, brightness, contrast, saturation | Complete |
| Transitions: fade, dissolve, slide, zoom push, wipe and flash | Complete |
| AI Edit: apply prompt-directed speed, transition, color and movement to visual clips | Complete when a model is connected in AI Studio; model sees names/timings, not media pixels |
| Text: custom fonts, size, weight, colour, tracking, line height, outline, shadow, four animations | Complete |
| Time remapping: two-point speed curve, numeric integration, frame echo | Complete (approximate, see limits) |
| Presets: 14 usable looks, speed ramps, text and format presets | Complete |
| Templates: export text clips, tracks and format as `.miraveil.json`; import on any device | Complete |
| Export: WebM (VP8/VP9), MP4 only if the browser reports support, real progress, cancel, real file | Complete, browser-dependent |
| Still-frame PNG export with the current image/video/text effects | Complete |
| Publish an exported edit to Community so viewers can play it | Complete; signed-in account and upload storage required, 200 MB limit |
| Audio export: mixed with OfflineAudioContext at clip volume and fades | Complete, codec-dependent |
| 4K, 1080p, 720p, vertical and square export sizes; 4–24 Mbps | Complete |
| Responsive panels and touch-friendly timeline | Implemented, not device-tested |

## Files

- `src/editor/types.ts` — project model, keyframe sampling, speed integration.
- `src/editor/render.ts` — canvas compositor used by preview, thumbnails and export.
- `src/editor/export.ts` — MediaRecorder pipeline and audio mix.
- `src/editor/ExportDialog.tsx` — export UI.
- `src/editor/EditorWorkspace.tsx` — workspace state, media, playback, save.
- `src/editor/Timeline.tsx` — timeline interactions.
- `src/editor/Inspector.tsx` — properties, effects, text, keyframes, presets, tracks.
- `src/editor/MediaPanel.tsx` — import bin.
- `src/editor/PreviewStage.tsx` — monitor and transport.
- `src/editor/EditorDashboard.tsx` — projects and template import/export.
- `src/editor/templates.ts` — template envelope and hardened import validation.
- `src/editor/presets.ts` — presets and three starter templates.
- `src/editor/idb.ts` — local file blobs.
- `src/editor/local.ts` — local project index and recovery copy.

Server routes:

- `GET/POST /api/editor/projects`
- `GET/PUT/DELETE/POST /api/editor/projects/[id]` (POST duplicates)

All routes require a signed-in user, check ownership, cap project JSON at 3 MB and thumbnails at 60 KB. Guest projects never leave the browser.

## Export, honestly

1. The editor renders the project to an offscreen canvas with the same renderer as the preview.
2. `canvas.captureStream(fps)` feeds `MediaRecorder`.
3. Audio is decoded and mixed in an `OfflineAudioContext`, then added as a stream track.
4. Recording runs in real time for the full timeline. Keep the tab visible. There is no fake progress and no "export complete" message before the Blob exists.
5. Available formats come from `MediaRecorder.isTypeSupported`. Chrome/Edge usually report WebM; MP4 appears only when the browser claims support. If the browser reports no format, export is blocked with an explanation.
6. Cancel aborts the recorder and discards the partial data.
7. Output is a real Blob, downloaded by the user. The dialog shows byte size, MIME type, duration and whether audio is included.

Speed-ramp audio uses the average speed as a constant playback rate. Picture time remapping is sample-accurate enough for editing but not a dedicated audio time-stretcher.

## Known limits (kept visible in the UI)

- **Frame blending is a temporal echo, not optical flow.** The same frame is drawn again with a blur and offset. There is no motion estimation or frame generation. The editor says this in the export panel and inspector.
- **No LUT import, masks, crop controls, displacement maps, nested compositions, project folders or H.265 selection.** These need a native or server render pipeline (folders are a dashboard feature, not a render feature).
- **Media does not sync to the account.** Projects sync as JSON; source files stay in this browser (IndexedDB). A missing file shows a re-import warning, and the timeline data stays intact.
- **Templates contain text clips, tracks and format settings, not video files.** Media is intentionally excluded to keep templates portable.
- **Export is real-time.** A 10-minute timeline takes about 10 minutes. A server-side render queue is not included.
- **Undo after removing an asset** restores its clips, but the file must be imported again.
- **Mobile**: panels become drawers and the timeline works with touch, but a desktop browser is the supported editing target.
- **MP4/H.264** depends on the browser build, not on this code.
- **Published edits** are playable in the Community feed when the configured upload storage is reachable. They are user-provided files; rights remain with the uploader.

## Keyboard

| Key | Action |
| --- | --- |
| Space | Play / pause |
| S | Split at playhead |
| Delete | Remove clip |
| Shift + Delete | Ripple delete |
| Ctrl/Cmd + Z | Undo |
| Ctrl/Cmd + Shift + Z or Ctrl/Cmd + Y | Redo |
| Ctrl/Cmd + S | Save now |
| Left / Right | One frame (Shift = one second) |
| Home / End | Start / end |
| J / L | Back / forward one second |
| Escape | Clear selection |

## Verification done here

- `npx tsc --noEmit` filtered to `src/editor`, `src/app/editor`, `src/app/api/editor`: **clean**.
- Compiled and ran pure editor logic in Node:
  - keyframe interpolation and ease-out midpoint;
  - speed-curve integration and average speed;
  - all 14 presets return a valid project;
  - all 3 starter templates build valid projects;
  - template envelope export/import and malformed-template hardening (clamping, defaults, track remap).
- The Postgres schema includes `editor_projects` with the same columns. Project CRUD was exercised in earlier SQLite tests; it was not re-run against Postgres or in the browser in the final pass.
- Checked for premium/paywall strings in the editor: **none**.

**Not tested:** the workspace UI, drag interactions and an actual MediaRecorder export in a browser. The shared workspace contract for this task forbids running `next dev` or `next build`, so those need one manual pass: open `/editor`, import a short MP4, add a title and export. The code refuses to claim success if the browser cannot record.
