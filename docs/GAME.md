# Nightfall — original Miraveil game

**Route:** `/games/nightfall`
**Engine:** Three.js (WebGL 2), plain `three` — no extra game packages
**Build:** playable browser vertical slice, chapter one: *The Last Train*
**Setting:** Kisetsu Ward, an original rain-lit anime-inspired city block

Nightfall is an original game. It uses no anime characters, names, models, music or
other third-party assets. The player character, every NPC, the signs, street layout,
dialogue and music are made for this project.

---

## Status

| Area | Classification | Notes |
| --- | --- | --- |
| Third-person controller | Implemented, not browser-tested here | WASD/arrows, sprint with stamina, jump, drag look, wheel zoom, collision, camera obstruction handling |
| Player character | Implemented, not browser-tested here | Procedural stylized humanoid: head, face, eyes, blink, six hairstyles, jacket, trim, backpack, headphones, articulated arms/legs, walk/run/jump/sit/sleep poses, toon material and outline. No imported mesh. |
| City block | Implemented, not browser-tested here | 4 zones: street, Mira Café, Lumen Apartments lobby, Akari Mart. Buildings with emissive window textures, original neon signs, wet-road `Reflector`, park, station, vending machine, ramen cart, rain, day/night cycle, bloom |
| NPCs | Implemented, not browser-tested here | 7 named characters: Aiko, Ren, Mei, Kaito, Sora, Yuna, Taro. Distinct looks, roles, schedules, activities, wander, sleep states, branching dialogue, per-day relationship gain |
| Main quest | Implemented, not browser-tested here | *The Last Train*: talk to Sora → open locker 09 at the station → return the parcel → reward 120 credits. Quest markers and stage-aware dialogue |
| Side activities | Implemented, not browser-tested here | Nori the cat (buy fish, feed, follows you), coffee at Mira Café, ramen cart, vending machine, resting in the lobby, talking to the same NPCs on later days |
| Economy and inventory | Implemented, not browser-tested here | Credits, five purchasable items, quest parcel, inventory HUD, stamina |
| Save and load | Implemented, not browser-tested here | Server save through `/api/game/save` (table `game_saves`) for signed-in users, `localStorage` for guests and as a fallback, autosave each in-game hour, save on interaction, save on pause, beforeunload snapshot |
| HUD | Implemented, not browser-tested here | Cinematic start screen, zone/clock/weather/FPS, credits, stamina, quest log, satchel, minimap, interaction prompt, toasts, dialogue sheet, pause menu, settings, help |
| Settings | Implemented, not browser-tested here | Low/medium/high quality (pixel ratio, shadows, rain count, bloom), look sensitivity, rain auto/on/off, mute, FPS display, fullscreen |
| Input | Implemented, not browser-tested here | Keyboard, mouse, gamepad (left stick, buttons), touch joystick and TALK/JUMP/SPRINT. Touch UI appears on coarse pointers. |
| Audio | Implemented, not browser-tested here | Procedural rain noise and low city hum through Web Audio, started on the first user gesture; mute toggle |
| Blender asset kit | Complete and executed | `game/blender/build_assets.py` ran in Blender 5.3 headless and wrote a 907 KB GLB and a 324 KB `.blend`: 69 building meshes, 12 props, 22 character parts |
| Unreal Engine project | Blocked | Unreal is not installed (only the Epic Games Launcher). No `.uproject` and no packaged build is claimed. See `game/unreal/README.md`. |
| Full city, vehicles, combat, families | Coming soon | Not in this slice and not claimed. |

---

## Run it

```bash
cd afterhour
npm install
npm run seed          # only needed on a fresh database
npm run dev           # http://127.0.0.1:4310/games/nightfall
```

The game is a full-screen layer above the app shell. The back control returns to `/games`.
A mouse and keyboard give the best result. On a phone the touch controls appear after
the intro.

## Controls

| Input | Action |
| --- | --- |
| `W A S D` / arrows | Move |
| `Shift` | Sprint (drains stamina) |
| `Space` | Jump |
| `E` | Interact / talk |
| Drag pointer | Orbit camera |
| Mouse wheel | Zoom camera |
| `Esc` | Close dialogue / pause |
| `M` | Mute |
| Gamepad | Left stick move, A jump, B/X interact, RB/RT sprint |

## The story

Sora, a courier, is stranded. A parcel is locked in locker 09 on the south platform of
Kisetsu Station. The last train leaves at 00:40. Find the locker, carry the parcel back,
and decide what the night is for. Aiko, Ren, Mei, Kaito, Yuna and Taro each have their
own schedules and opinions about the ward; talking to them on later days changes what
they say and how much they trust you.

## Save format

`GameSave` version 1 (`src/game/types.ts`), validated by `sanitiseSave()` in
`src/game/state.ts` before it touches storage. It holds position, zone, clock, day,
money, inventory, quest stage, relationships, flags, settings and a timestamp.

- Signed in: `GET/POST /api/game/save`; one row per user in `game_saves`, ownership by
  session only.
- Guest: `localStorage["miraveil.nightfall.save"]`.
- The API rejects invalid JSON, non-version-1 saves and bodies over 220 KB.
- A save made while signed out stays local; signing in does not silently upload it until
  you press Save.

## Performance

- Pixel ratio is capped (1.65 on high, 1.25 medium, 1.0 low × 0.8 scale).
- Shadow maps switch off on low. Bloom strength drops. Rain count is 900/1,800/3,000.
- The wet-road reflector is disabled on low; it mirrors a 13.8 × 94 m piece of road, not
  the whole scene.
- Geometry and materials are disposed on unmount; the animation loop stops.
- The world is one compact block, so there is no streaming or LOD system yet. This is a
  vertical slice, not an open-world streaming implementation.

## What was actually tested

1. `npx tsc --noEmit` — no errors in `src/game/**`, `src/app/games/nightfall/**` or
   `src/app/api/game/**`. The repository-wide typecheck still fails in other modules
   owned by other agents; none of those errors are in this module.
2. Blender 5.3 headless run of `game/blender/build_assets.py` — exit 0, GLB and `.blend`
   written. This is real execution, not a plan.
3. Save logic executed, not only reviewed: `src/game/state.ts` and `src/game/data.ts`
   were compiled to a temporary CommonJS folder and run under Node with assertions.
   The test covered a new save, a JSON round-trip, rejection of version 2 and `null`,
   clamping of out-of-range x/z/money/minutes/quest stage/zone, `acceptQuest`, and
   `restUntilMorning`. Result: `SAVE_LOGIC_OK`. The temporary folder was deleted.
4. The glTF output starts with the `glTF` magic bytes. The three.js example imports
   used by the engine resolve from the installed `three` package.
5. **Not tested in a browser here.** The shared workspace rule for this parallel build
   forbids starting a dev server or build, so no frame was rendered, no key was pressed,
   no save round-trip was exercised through HTTP, and the audio path was not heard. The parent build must load `/games/nightfall` in a browser and confirm rendering, input,
dialogue and save/load. The `/games` hub page itself is owned by the lead; this module
only owns the `/games/nightfall` route.

## Known limits

- One city block, not a full open world. Four named zones, no beach, school, cinema,
  hospital, hotel or driving.
- No combat, vehicles, climbing, families or NPC-to-NPC relationships yet.
- NPC schedules move them between fixed points; they do not pathfind around obstacles.
- The procedural character is stylized and deliberate, not a AAA skinned character.
- The Blender humanoid is unrigged and untextured. It is a kit-bash base for a real
  rigged asset, not a finished character.
- No Unreal build. No macOS/Windows game package.
- Rain is a particle field, not a fluid simulation. Reflections use a planar reflector,
  not ray tracing.

## Asset pipeline

### Blender

```bash
"C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --python game/blender/build_assets.py
```

Output:

- `game/assets/nightfall_assets.glb` (glTF 2.0, metres, Y-up)
- `game/assets/nightfall_assets.blend`

The script creates a modular corner building (shopfront, window grid, blade sign,
rooftop units), street props (lamp, vending machine, bench, planter, tree) and a stylized
humanoid base with separate materials. It applies bevels and best-effort smart UVs.
It has no armature; rigging is a separate task.

### Unreal

`game/unreal/README.md` contains the honest import plan and blockers. Unreal is not
installed, so there is no project to open and no packaged game to run. Do not present
that folder as a built game.

## Licensing

All Nightfall code, names, dialogue, city layout, character designs and generated Blender
geometry are original work made for Miraveil. The game music is the original Miraveil
Studio catalogue (`/music`), also generated for this project. No copyrighted anime
assets are used.
