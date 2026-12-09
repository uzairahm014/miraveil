# Unreal setup

**Status: blocked.** The Epic Games Launcher is installed on this machine, but no Unreal Engine 5.x editor was found. No `.uproject` was created and no Unreal build exists. Do not expect one in this release.

The playable game in this release is the Three.js vertical slice at `/games/nightfall`.

## Planned Unreal path

1. Install Unreal Engine 5.8 (or the current stable 5.x) with the Epic Launcher.
2. Create a blank C++ project named `Nightfall`.
3. Enable: Lumen, Nanite, Virtual Shadow Maps, World Partition and MetaSounds.
4. Import `game/assets/nightfall_assets.glb` through the Interchange glTF importer. Enable "Combine Meshes" off, so props stay separate.
5. Build a modular kit from the generated building shell: replace the simple windows with emissive master materials and add decals.
6. Use a Third Person template, then replace the mannequin with a proper rigged character. The Blender base mesh has no facial rig yet; add ARKit/Unreal face blendshapes before cinematic dialogue.
7. Create a small city block with World Partition, a day/night cycle and a rain particle system.
8. Add NPC schedules with StateTree and a dialogue DataTable.
9. Package a Windows Development build and test on the RTX 5070 Ti.

## Honest limits

- This is a plan, not a claim.
- The browser slice and the Unreal project would share lore, names and layout, not code.
- No copyrighted models, textures or audio are used.
