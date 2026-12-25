# MIRAVEIL — DEVELOPMENT STATUS

Last updated: 2026-12-25
Baseline release: **2.9.3** (commit `2e5610e`, live at https://miraveil.vercel.app)
Current stage: **Stage 1 (audit) complete. Stage 2 (design) drafted below. No Stage 3+ code started.**
Owner of this file: every stage below updates it (completed stages, files changed, decisions, tests, problems).

Working copy: `C:/Users/uzair/AppData/Local/Temp/mv-build/base` (clone of `github.com/uzairahm014/miraveil`, branch `main`).
The Freebuff workspace root on this machine is a different project (Aurora), so Miraveil work happens in that clone.
Build/test logs and probes live in `C:/Users/uzair/AppData/Local/Temp/mv-build/`.

---

## 1. STAGE 1 — AUDIT OF THE EXISTING WEBSITE (done 2026-12-25)

### 1.1 Architecture

| Item | What exists |
| --- | --- |
| Framework | Next.js 16.5.1 (App Router), React 19.3.1, TypeScript 7.0.2, Node >= 22 (local 26.13.0) |
| Size | 403 `.ts`/`.tsx` files, 62 `page.tsx` routes, 128 `route.ts` API handlers |
| 3D | Three.js 0.187 + `@pixiv/three-vrm` 3.6.1. `@babylonjs/core` 8.56.2 is installed and used only by `src/app/arena/arena-engine.ts` |
| Database | PostgreSQL through `pg` (hosted `DATABASE_URL`/`POSTGRES_URL`), embedded PGlite locally (`C:\MiraVeilMedia\database`). 65 tables in `db/schema.pg.sql`, schema version 21 |
| Data layer | `src/lib/db.ts` (`get`, `all`, `run`, `transaction`, `ensureReady`). Parameterised SQL only |
| Auth | `src/lib/auth.ts`: scrypt password hashes, random session tokens in the `sessions` table, `ah_session` cookie (httpOnly, SameSite=Lax, 30 days), roles `member`/`owner` |
| Storage | `@aws-sdk/client-s3` plus a local storage node (`scripts/storage-node.mjs`) and the `uploads` table. Docs state uploads are ephemeral on Vercel |
| Deploy | Vercel CLI production deploy from the clone, alias `https://miraveil.vercel.app`. `vercel.json` has one cron (`/api/growth/tick`). `next.config.ts` sets `/games` → `/worlds` and `/games/nightfall` → `/worlds/kisetsu-ward` redirects, and `outputFileTracingExcludes` to stay inside the Vercel Hobby 12-function limit |
| Repo / CI | GitHub `uzairahm014/miraveil`; `.github/workflows` has `ci.yml`, desktop, iOS and release jobs |
| Other deliverables | `desktop/` (Electron shell), `ios/` (iOS app sources), `game/` (Blender + Unreal folders) |

### 1.2 Existing features (do not duplicate or break)

Status words: Verified = seen working in this repo or its release logs; Existing = code/docs present, not re-tested in this stage.

| Area | Route(s) | Status | Notes |
| --- | --- | --- | --- |
| Home / shell / search | `/`, shell, `SearchDialog` | Verified (docs + code) | Aurora glass UI, mobile tabs, search |
| Auth | `/login`, `/signup`, `/api/auth/*` | Verified | Session cookie, member counter |
| Anime catalogue + detail | `/anime`, `/anime/[id]` | Existing | 140 seeded titles, AniList cache, official links, local/HLS player |
| Manga + reader + studio | `/manga`, `/studio/manga`, `/api/manga/*` | Existing | Reader, creator studio, uploads |
| Editor | `/editor` | Existing | Multi-track timeline, presets; optical flow labelled not done |
| Wallpapers / themes | `/wallpapers`, `/api/theme` | Existing | 4 original stills, 1,794 CSV live-wallpaper index, theme editor |
| Community | `/community`, `/u/[handle]` | Existing | Posts, likes, comments, follows, reports, blocks |
| Messages / calls | `/messages`, `/api/messages/*`, `/api/calls/*` | Existing | DMs, groups, polling, signaling |
| Watch parties | `/party`, `/api/watch-together/*` | Existing | Polling-based sync for owner-supplied episodes |
| Labs apps | `/apps`, `/apps/[slug]` (16 apps) | Existing | Quiz arcade, briefing, theory lab, etc. |
| Companion | `/ai/companion` | Existing | Three.js VRM stage (7 CC0 VRMs), garments, rooms, needs, memory; AI chat needs the user's model endpoint |
| Arena | `/arena` | Existing | Babylon.js scene; not audited in detail |
| Worlds (4 districts) | `/worlds/neon-downtown`, `/sakura-district`, `/rooftop-loft`, `/aetherveil` | Verified 2.9.3 | Three.js districts, residents, interiors, daily missions, leaderboard |
| Kisetsu Ward ("Nightfall") | `/worlds/kisetsu-ward` (old `/games/nightfall` redirects here) | Existing | See 1.4 |
| Updates log | `/updates`, `/api/updates` | Verified | Latest 2.9.3, 14 entries |
| Downloads, desktop, iOS | `/download`, `desktop/`, `ios/` | Not audited in detail | Built by CI workflows |

### 1.3 Miraveil Worlds — current state (verified 2.9.3)

- Four playable districts, each one continuous Three.js street/terrace built procedurally in `src/app/worlds/lib/city-*.ts`:
  Neon Downtown (x ±11.4, z −102..102), Sakura District (±10.6, −58..66), Rooftop Loft (±11.2, −37.2..39.2), Aetherveil (±9.2, −86..90).
- Per district: 6–9 points of interest, 6 collectible shards, photo mode, minimap, 4 quality presets, local-clock schedule, daily missions (3 of a 7-item pool per day), leaderboard (`/api/worlds/leaderboard`), cloud save (`/api/worlds/save`, `WorldSave` validated server-side), daily badge claims (`/api/worlds/daily`).
- 8 walk-in interiors (2 per district) as separate rooms built at x = 420, entered through a door spot and left through an exit pad.
- 19 residents (`npc-data.ts`): 4 schedule slots on local hour, 3 chat lines, 1 daily activity, relationship points and 6 levels, one favourite gift that gives +4 (others +2) once per day, and street walking to the next spot when the hour changes. Gift count and dates save to the account.
- Player characters: `WORLD_CHARACTERS` = 5 CC0 VRM avatars (Shibu, Shino, Cat Eye, Lady Koi, Cool Heart) plus the 7 Aetherveil cast figures, which are procedural figures built from primitives (`cast.ts`), not VRM/GLB models.
- Animation: the engine rotates bones procedurally (walk, sprint, jump, idle, blink). There are no animation clips and no AnimationMixer.
- Vehicles: static and moving meshes only (traffic, parked cars, ASV-9 supercar). Not drivable.
- Audio: procedural Web Audio ambience per district (`audio.ts`). No music/SFX files in Worlds.
- Gaps against the new brief: no character creator beyond 12 presets, no apartment ownership system (only the Loft lounge furniture placement with a catalog), no drivable vehicles, no jobs or currency, no day/night cycle or weather change (fixed per district), no sitting/crouching/swimming/climbing, residents do not path-find or talk to each other or sit, no multiplayer in the 3D world.

### 1.4 Nightfall / Kisetsu Ward — current state

The name Nightfall has been retired as a separate route: `next.config.ts` redirects `/games/nightfall` to `/worlds/kisetsu-ward`, which renders `src/app/games/nightfall/NightfallGame.tsx` (1,276 lines UI) on top of `src/game/` (4,248 lines: `engine.ts`, `world.ts`, `character.ts`, `data.ts`, `state.ts`, `vrmRig.ts`, `types.ts`).

What exists today:
- One Three.js district (street x ±28, z ±45) with 3 interiors (Mira Café, Lumen Apartments lobby, Akari Mart 24H) as zones, day/time clock, rain weather, stamina, money (starts at 35), shop items (fish, energy, noodles, charm), inventory, 7 NPCs with schedules and dialogue, relationships.
- One quest chain ("Chapter One · The Last Train"): talk to Sora → check/open locker 09 → deliver parcel → reward 120. Cat companion Nori can be fed and followed. Metro travel, rest until morning.
- Character: CC0 VRM avatar or the colour-customisable procedural runner; hair styles, colour swatches, toggles; saved locally and to the account through `/api/game/save` (`game_saves` table, `sanitiseSave`).
- Controls: keyboard/mouse, touch stick, 3 quality levels; Web Audio background/ambience (`setupAudio`).

What the brief asks for that does **not** exist in Nightfall today: any combat (attacks, combos, dodge, parry, abilities, hit detection, lock-on), enemies, bosses, character levels/skills/equipment/weapons, a mission journal beyond the one quest, replayable modes/leaderboards for Nightfall, cinematic boss intros, a dedicated Nightfall landing page, and real animation clips (movement is procedural bone rotation).

### 1.5 3D asset pipeline and audio (what is on disk)

- Blender 5.3 is installed at `C:/Program Files/Blender Foundation/Blender 5.3/blender.exe`; ffmpeg is available.
- `game/blender/build_assets.py` runs headless and produces `game/assets/nightfall_assets.glb` (~907 KB) and `.blend` (~324 KB): a modular building shell, street props and a stylised character base with separate hair/jacket/limbs. Per `docs/BLENDER_PIPELINE.md` it has **no rig weights, blendshapes or animation cycles**, and no painted textures.
- `public/models`: 7 CC0 VRM avatars (14–18 MB each), 19 garment GLBs in `public/models/garments` (16k–47k polygons each, ~1–3 MB), thumbnails and licence file. `public/models/original` holds Shibu, Shino, Vita, Vivi.
- `public/game/textures`: 24 Poly Haven CC0 JPG maps (8 materials × diffuse/normal/roughness: asphalt, brick, concrete, metal, plaster, roof, tile, wood). No AO map, no packed metallic map, no KTX2 compression, no bundled HDRI (environment is generated procedurally).
- Audio: `public/music` (5 original MP3s, 2.4 MB), `public/clips` (8 original MP4s), Worlds and Kisetsu ambience are generated in Web Audio. No game SFX library.
- `public/` total: 203 MB (models 158 MB, game 25 MB, clips 14 MB).

### 1.6 Performance observations (code review only — nothing was profiled)

- Large VRM files (14–18 MB each) load raw with no texture compression (KTX2) and no LODs.
- District city builders create many meshes; shadows are on for high/ultra; rain/petal/firefly particle loops run every frame. No profiling or draw-call count was taken.
- Three.js is bundled on the Worlds route (static import in `WorldClient.tsx`) and dynamically imported for Kisetsu Ward. Babylon is bundled only where `arena-engine.ts` is loaded.
- Vercel Hobby's 12-function limit shapes the current routing (redirects, `outputFileTracingExcludes`). Any new server route must fit that limit or be merged into an existing one.

### 1.7 Existing code that can be reused

- Auth/session helpers, `db.ts`, `rate.ts`, upload/storage helpers.
- `WorldSave` + `useWorldSave` + `/api/worlds/save` validation pattern (`normalizeNpcs`, `cleanDaily`); `/api/game/save` + `sanitiseSave` for Nightfall.
- Worlds engine: renderer/bloom/grade pipeline, VRM loader + procedural bone animation, `cast.ts` figure rig, interiors builder, POI/interaction pattern, procedural audio, mission rotation, leaderboard.
- Companion stack: `VrmStage.tsx` (expressions, idle, procedural garments), `vrmStore.ts`, `companionCatalog.ts`, `companion.ts` (personalities, rooms, outfits, memory).
- Existing docs: `docs/ARCHITECTURE.md`, `docs/AETHERVEIL_VISUAL_DIRECTION.md`, `docs/BLENDER_PIPELINE.md`, `docs/FEATURE_TRACKER.md`, `docs/KNOWN_ISSUES.md`.
- Test approach: Playwright probes in `mv-build/` (e.g. `probe-worlds-293.mjs`, 165 checks) and `scripts/smoke.mjs`.

---

## 2. STAGE 2 — DESIGN PLAN

### 2.1 Decision D1 — engine split (needs the user's agreement)

The brief says to use Babylon.js primarily for playable game environments. The four working districts and Kisetsu Ward are Three.js. Rewriting them now would put working, tested releases at risk for no visible gain.

Proposal:
- **Three.js** keeps: the four Worlds districts, character viewers, the companion, and the existing Kisetsu Ward.
- **Babylon.js** builds: the new **Nightfall action game** (new route, physics, combat, enemies, bosses) and any future new gameplay that needs physics.
- If the user insists on a full Babylon rewrite of the existing districts, it is done as a **new parallel page** (not a replacement) after the Nightfall slice ships.

### 2.2 Miraveil Worlds — design plan (flagship: Neon Downtown)

- **Visual identity:** rain-soaked neon Tokyo night. Palette: night navy `#070912`, cyan `#67e8f9`, pink `#ff4fd8`, violet `#a78bfa`, amber `#ffb347`. Glass HUD already in `worlds.css`; keep fonts and brand lockup.
- **Character standard:** player = existing CC0 VRM avatars; new humanoid assets only when they meet the bar (rigged, skinned, textured GLB/VRM with clips). Key residents should move from procedural figures to the same rigged pipeline one by one. A character without an approved asset stays as is; no primitive "placeholder" swap is presented as final.
- **Animation standard:** clip-based AnimationMixer on the VRM humanoid (idle, walk, run, sprint-start/stop, jump, land, turn-in-place, talk, sit, emote). Stride length tied to move speed to remove foot sliding; transitions 0.12–0.25 s; root motion off for locomotion, on for sit/land. State machine: idle ↔ walk ↔ run ↔ air ↔ sit ↔ interact.
- **Gameplay loop (first polished loop):** walk Neon → chat/gift residents → do a short job shift (e.g. Midnight Ramen counter shift: serve 3 correct orders from the resident panel minigame) → earn credits → buy an outfit item or a ramen bowl → daily missions/photo → leaderboard. Every loop step gives a visible reward and is saved.
- **Systems to add in order (Stage 6):** animation state machine → character creator (VRM + garment/colour presets saved to account) → currency + one job → apartment ownership (Loft as first owned unit: styles, wall/floor colours, furniture, lighting, save) → one drivable vehicle with sound and camera → daily rotation extension → social (visits/leaderboards) → eval multiplayer only with real backend.
- **Save additions (server-validated):** `wallet`, `inventory`, `jobProgress`, `apartment {style,wall,floor,furniture[]}`, `vehicle {owned,paint}`, `looks`. Extend `cleanSave` in `/api/worlds/save` per field, never trust the client for currency/score.
- **Audio:** keep procedural district ambience; add short original Web Audio SFX (footsteps, UI, door, arcade) and one original loop per interior.
- **Performance targets:** 60 fps at 1440p on the user's RTX 5070 Ti on High/Ultra; auto-detect default preset; add resolution scale, shadow quality, reflection toggle, view distance to the existing 4 quality presets.

### 2.3 Nightfall — design plan (new dedicated action game on Babylon.js)

- **Identity:** "Nightfall — Chapter One: The Last Train". Rain-soaked ward at night, same cast as Kisetsu Ward (Sora, Aiko, Ren, Mei, Kaito, Yuna, Taro) and same lore, but a focused action experience. Palette: midnight indigo `#0b0d1a`, neon violet `#8b5cf6`, cyan `#22d3ee`, warning amber `#fbbf24`, rose `#fb7185`.
- **Route plan:** new landing page `/nightfall` (art, real gameplay screenshots, device info, launch button) and playable page `/nightfall/play`. Keep `/worlds/kisetsu-ward` and the existing redirect intact.
- **Player character:** CC0 VRM avatar with clip-based locomotion + combat animation clips (attack light 1-2-3, heavy, dodge, parry, hit, skill, ultimate, death); fallback procedural runner is not shown as final.
- **Combat loop:** light combo (3 hits), heavy (stagger), dodge with i-frames, perfect dodge slow-mo bonus, block/parry, one skill, one ultimate charged by hits. Lock-on toggle, camera orbit, controller + keyboard/mouse mapping. Hit-stop 40–70 ms on heavy hits, hit flash, knockback, enemy stagger meter.
- **Enemies:** Shade Walker (basic), Blade Husk (fast flanker), Lantern Wisp (ranged), Iron Brute (heavy, shield break), plus elite variants. One boss: **The Conductor** — two phases, telegraphed lane sweep, lantern rain and platform dash, intro cinematic card, distinct reward.
- **First complete mission:** "Chapter One: The Last Train" — enter platform → 2 street encounters → mini-boss on the platform → boss. Objectives, checkpoints, fail/retry, clear state, reward, journal entry. Side trial: 3-wave combat trial; daily seed trial; boss rematch; time trial. All results saved.
- **Progression:** level 1→20 from XP, 3 skill nodes with real effects (combo finisher damage, dodge window, ultimate charge), weapon upgrade tiers with collected shards (visible model tint/stats applied in combat). No fake stat buttons.
- **Save:** extend `game_saves` payload with `nightfall` block, validated on the server (`sanitiseSave`), local fallback like today.
- **Audio:** Web Audio procedural SFX (blade, impact, dodge, parry, boss music layer) plus optional original loops; no copyrighted audio.
- **Wireframes (text):**
  ```
  /nightfall (landing) -> [Launch Nightfall] -> /nightfall/play
      |                                   |
      |  hero art, real screenshots,      +-- Title / Continue / New Game
      |  features actually built,         +-- Settings (quality, keybinds, audio, sensitivity)
      |  device requirements              +-- Journal (missions, trials, boss rematch)
      +-- back to Miraveil Worlds         +-- HUD: HP, stamina, ultimate, lock-on marker, objective
  Combat screen: camera third-person -> lock-on -> light/heavy/dodge/parry/skill/ultimate
  Boss intro: letterbox card + name plate (3 s, skippable) -> fight -> result (rank, XP, loot) -> save
  ```
- **Performance:** quality presets low/medium/high/ultra, resolution scale, shadows, post FX, target 60 fps on RTX 5070 Ti.

### 2.4 Entry, navigation, save and return (both experiences)

- Entry: Worlds via `/worlds` cards; Nightfall via `/nightfall`; every world page has a clear brand link back to `/worlds` and to Miraveil.
- Settings: existing Worlds `SettingsPanel`; Nightfall gets its own settings drawer with the same quality wording.
- Save: autosave debounce + 15 s interval, flush on page hide, unless errors; on load, newest of local/cloud wins.
- Return: "back to Miraveil" links in the top bar on every page.

---

## 3. STAGES 3–11 — PLAN AND STATUS

| Stage | Deliverable | Status |
| --- | --- | --- |
| 1 | This audit and plan | **Complete (2026-12-25)** |
| 2 | Design lock (this section; confirm D1) | Drafted; awaiting user go-ahead |
| 3 | Asset pipeline: Blender headless character export with armature, skin weights and 4 animation clips; texture maps (AO/metallic), glTF validation; one approved hero character | Not started |
| 4 | Character foundation: one character with clip-based locomotion tested from 4 angles and in motion | Not started |
| 5 | One finished district upgrade (Neon): lighting/weather pass, pedestrian clips, sitting café NPCs, no missing textures | Not started |
| 6 | Worlds gameplay systems one at a time (animation, creator, currency, job, apartment, vehicle, daily, social) | Not started |
| 7 | Nightfall (Babylon): slice → combat → enemies → boss → mission → progression → replay | Not started |
| 8 | Companion polish reusing Stage 3 rig | Not started |
| 9 | Backend saves/leaderboards for every new persistent field, server validation | Not started |
| 10 | Performance pass with measurements | Not started |
| 11 | QA checklist against the brief | Not started |

Quality gate for every stage: typecheck + production build pass; one focused browser probe passes; screenshots viewed; this file updated before moving on.

---

## 4. FEASIBILITY AND HONEST LIMITS (decision input for the user)

1. **AAA character/world art cannot come from code alone.** The only licensed models on disk are CC0 VRM samples and garment GLBs. Blender can be scripted to build original rigged characters, but script-made characters will not match Wuthering Waves/Ananta hand-sculpted art. Options: (a) the user supplies/commissions licensed high-quality GLB/VRM assets; (b) we build original characters in Blender to a clear, lower "high stylised" bar and say so plainly; (c) keep existing CC0 VRMs and invest in animation, lighting and gameplay.
2. **Real multiplayer** in the 3D worlds needs a realtime server (WebSocket/WebRTC data). Vercel serverless routes with polling (as used by watch parties) are not suitable for fast shared-world movement. I will not add fake players.
3. **Vercel Hobby limits:** 12 server functions and the file-trace exclusions. New backend work must reuse or consolidate routes.
4. **No copyrighted characters, music or anime video.** Anything visual/audio will be original or CC0/licensed.
5. **Time/rounds:** this brief is multi-release work. Each release will ship a tested increment and state exactly what it does not include yet. Nothing in this file claims a feature is done before its check passes.

---

## 5. FILES CHANGED IN STAGE 1

- Added `MIRAVEIL_DEVELOPMENT_STATUS.md` (this file).
- No application code, assets, schema or config were changed in Stage 1.

---

## 6. TESTING RESULTS

Stage 1 (2026-12-25): audit only — read-only commands over the repository and the live site (`/api/updates` latest 2.9.3, `/worlds` and `/ai/companion` return 307 to sign-in as expected). No build or browser test was run because no code changed.

Last verified release (2.9.3, 2026-12-25, logs in `mv-build/`):
- `npx tsc --noEmit` clean; `next build` exit 0.
- Local Playwright probe `probe-worlds-293.mjs`: 165 pass / 0 fail, no bad requests, no console errors.
- Live probe against https://miraveil.vercel.app with the production test account: 165 pass / 0 fail; `/api/updates` latest 2.9.3.
- Screenshots viewed: Midnight Ramen with 3 residents inside, Wardrobe Atelier with Emi inside, resident gift panel, Mika walking.
- Not checked: phone touch layout, Safari, sit/sleep poses; no browser E2E test for Kisetsu Ward was run in 2.9.3.

---

## 7. OUTSTANDING PROBLEMS (carried into the new work)

- Kisetsu Ward/Nightfall has no combat, enemies, bosses, progression or replayable modes (see 1.4).
- Worlds characters and NPC movement use procedural bone rotation, not animation clips; walking NPCs do not avoid props.
- Interiors are separate rooms, not cut into street buildings; street ambience continues inside.
- No drivable vehicles, no jobs/currency, no apartment ownership system, no character creator beyond presets.
- No day/night or weather cycle; each district has a fixed sky/light palette.
- Large uncompressed models (14–18 MB VRM) and no LOD/KTX2; no profiling data yet.
- Blender character script has no rig weights, clips or textures.
- Phone touch layout, Safari and sit/sleep poses have not been visually checked.

---

## 8. NEXT STEP (when the user says go)

1. Confirm or change **D1** (Three.js keeps existing Worlds; Babylon.js builds the new Nightfall action game).
2. Stage 2 sign-off: lock the Worlds first loop (Neon job + credits + apartment) and Nightfall first mission/boss.
3. Stage 3 spike: headless Blender script that exports one rigged character with 4 animation clips and PBR maps, loaded and inspected in engine; report honestly whether it meets the bar.
4. Stage 4/5: build the first playable increment only after the character passes Stage 4.
