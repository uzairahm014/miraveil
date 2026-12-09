# Nightfall · Unreal Engine 5 pipeline

## Status

**No Unreal project is included or claimed.** Unreal Engine is not installed on the build
machine (only the Epic Games Launcher is present), so this folder is a plan, not a built
game. The playable game in this repository is the Three.js vertical slice at
`/games/nightfall` (`src/game/**`). Do not describe the Unreal folder as a working build.

## What is here

- `../blender/build_assets.py` — a runnable Blender 5.3 script that generates an original
  modular building, street props and a stylized humanoid base, with UVs and materials,
  then exports `game/assets/nightfall_assets.glb` and a `.blend`.
- `../assets/` — the output of that script when it has been run.

## Planned target

- Unreal Engine 5.4+ (5.8 when available), Lumen GI, Nanite for the static city kit,
  virtual shadow maps, temporal super resolution, DLSS/FSR where supported.
- Third-person character with a skeletal mesh, control rig, IK feet, facial morphs and
  layered idle/walk/run/turn animations. The browser slice uses a procedural rig; the
  Unreal build needs a real skinned mesh and animation set.
- World Partition for the ward, data layers for night/rain, a day-night cycle driven by
  a sky and post-process material, and audio zones.
- NPC schedule data driven by a DataTable exported from `src/game/data.ts` (same names,
  same activities) so the two builds describe the same city.

## Import steps (when UE is installed)

1. Run the Blender generator:
   `"C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --python game/blender/build_assets.py`
2. Create a blank UE5 Third Person project named `Nightfall` outside this repository, or
   add a `Nightfall.uproject` here when you are ready to commit binary assets.
3. Import `game/assets/nightfall_assets.glb` with **Import Into Level**. Set the scale to
   1.0 (the kit is in metres), generate lightmap UVs, and create simple collision.
4. Replace the character mesh on the UE mannequin with a skinned version of the generated
   base. The generated humanoid has no armature, so it cannot animate yet. Rig it in
   Blender with Rigify or a custom skeleton, skin it, and import as a skeletal mesh.
5. Create a `BP_NightfallCharacter` with third-person movement, sprint stamina, jump, and
   interaction traces. Mirror the values in `src/game/engine.ts` if you want parity.
6. Build the modular city from the kit: 3 building variants, shopfront, props. Use
   World Partition and HLOD. Do not ship empty shells: each important building needs an
   interior, matching the café, lobby and konbini in the browser slice.
7. Add the NPC DataTable and a simple schedule controller. The browser game is the
   design reference for times, names and dialogue.
8. Package a Windows build with `UnrealBuildTool` and test on the RTX 5070 Ti machine.
   Profile with Unreal Insights; target 60 fps at 1440p.

## What would block a full UE build

- No UE installation, no licence acceptance, no compiled shaders/derived data cache.
- No rigged/animated character set yet; the Blender base is unrigged.
- No final PBR texture set (the kit uses flat materials).
- No audio design or voice work.
- Packaging a UE build is tens of gigabytes and cannot be produced honestly in this
  session.

## Rules for the Unreal build

- Original assets only. No ripped anime models, textures, music or UI.
- Keep the platform integration optional: the standalone game must run without Miraveil.
- Do not publish a low-quality build to satisfy a checklist. The browser slice is the
  current milestone; the Unreal build starts only when the content pipeline is ready.
