"""
Nightfall · Blender asset generator (original assets, no third-party models).

Run headless:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --python game/blender/build_assets.py

Output:
  game/assets/nightfall_assets.glb   (GLB, glTF 2.0)
  game/assets/nightfall_assets.blend

This is a kit-bash base for the Unreal pipeline: a modular corner building,
street props and a stylized humanoid base. It is not a rigged, textured,
final-quality character. The browser game builds its character procedurally in
`src/game/character.ts`; this file exists so the Unreal/Blender pipeline starts
from real, editable geometry instead of an empty scene.
"""

import math
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets")
os.makedirs(OUT, exist_ok=True)


# --------------------------------------------------------------------------- #
# helpers
# --------------------------------------------------------------------------- #

def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, colour, metallic=0.0, roughness=0.5, emission=None, strength=2.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf is None:
        return mat
    bsdf.inputs["Base Color"].default_value = (*colour, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        elif "Emission" in bsdf.inputs:
            bsdf.inputs["Emission"].default_value = (*emission, 1.0)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = strength
    return mat


def cube(name, location, scale, mat, bevel=0.0, rotation=(0.0, 0.0, 0.0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0:
        mod = obj.modifiers.new("soft-edges", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.materials.append(mat)
    return obj


def cylinder(name, location, radius, depth, mat, vertices=16, rotation=(0.0, 0.0, 0.0)):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices, radius=radius, depth=depth, location=location, rotation=rotation
    )
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def sphere(name, location, scale, mat, segments=24, rings=16):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=1.0, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    return obj


def cone(name, location, radius1, radius2, depth, mat, vertices=12):
    bpy.ops.mesh.primitive_cone_add(
        vertices=vertices, radius1=radius1, radius2=radius2, depth=depth, location=location
    )
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def text_mesh(name, body, location, size, mat, rotation=(math.pi / 2, 0.0, 0.0)):
    curve = bpy.data.curves.new(name, type="FONT")
    curve.body = body
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    curve.size = size
    curve.extrude = 0.02
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = rotation
    obj.data.materials.append(mat)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    try:
        bpy.ops.object.convert(target="MESH")
    except Exception:
        pass
    obj.select_set(False)
    return obj


def uv_unwrap(objects):
    """Best-effort UVs so the kit is usable immediately in Unreal or Blender."""
    for obj in objects:
        if obj.type != "MESH":
            continue
        try:
            bpy.context.view_layer.objects.active = obj
            obj.select_set(True)
            bpy.ops.object.mode_set(mode="EDIT")
            bpy.ops.mesh.select_all(action="SELECT")
            bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.02)
            bpy.ops.object.mode_set(mode="OBJECT")
            obj.select_set(False)
        except Exception as exc:  # noqa: BLE001 - report and continue
            print(f"  UV unwrap skipped for {obj.name}: {exc}")
            try:
                bpy.ops.object.mode_set(mode="OBJECT")
            except Exception:
                pass


# --------------------------------------------------------------------------- #
# materials
# --------------------------------------------------------------------------- #

reset_scene()

mat_concrete = material("NF_Concrete", (0.055, 0.062, 0.082), roughness=0.82, metallic=0.05)
mat_panel = material("NF_Panel", (0.035, 0.040, 0.056), roughness=0.6, metallic=0.35)
mat_glass = material("NF_WindowGlass", (0.02, 0.09, 0.14), roughness=0.08, metallic=0.7)
mat_window_lit = material("NF_WindowLit", (1.0, 0.72, 0.38), roughness=0.4, emission=(1.0, 0.55, 0.22), strength=4.0)
mat_cyan = material("NF_NeonCyan", (0.1, 0.9, 1.0), roughness=0.3, emission=(0.08, 0.85, 1.0), strength=9.0)
mat_purple = material("NF_NeonViolet", (0.55, 0.28, 1.0), roughness=0.3, emission=(0.5, 0.2, 1.0), strength=8.0)
mat_metal = material("NF_Metal", (0.09, 0.1, 0.12), metallic=0.85, roughness=0.32)
mat_asphalt = material("NF_Asphalt", (0.022, 0.025, 0.034), roughness=0.95)
mat_leaf = material("NF_Leaf", (0.03, 0.16, 0.09), roughness=0.8)
mat_bark = material("NF_Bark", (0.09, 0.06, 0.045), roughness=0.9)

# character palette
mat_skin = material("NF_Skin", (0.63, 0.42, 0.30), roughness=0.62)
mat_hair = material("NF_Hair", (0.018, 0.021, 0.032), roughness=0.42)
mat_jacket = material("NF_Jacket", (0.055, 0.075, 0.16), roughness=0.55)
mat_pants = material("NF_Pants", (0.03, 0.035, 0.055), roughness=0.72)
mat_shoe = material("NF_Shoe", (0.012, 0.014, 0.02), roughness=0.4, metallic=0.2)
mat_accent = material("NF_Accent", (0.05, 0.6, 0.85), roughness=0.35, emission=(0.05, 0.65, 0.9), strength=3.0)

# --------------------------------------------------------------------------- #
# 1. modular corner building (Kisetsu Ward kit)
# --------------------------------------------------------------------------- #

building_objects = []
W, D, H = 14.0, 10.0, 26.0

building_objects.append(cube("NF_Building_Shell", (0, 0, H / 2), (W, D, H), mat_concrete, bevel=0.08))
building_objects.append(cube("NF_Building_Base", (0, 0, 1.6), (W + 0.5, D + 0.5, 3.2), mat_panel, bevel=0.06))
building_objects.append(cube("NF_Building_Crown", (0, 0, H + 0.28), (W + 0.7, D + 0.7, 0.5), mat_panel, bevel=0.05))

# street-facing window grid on the +Y side (the game street runs along it)
for floor in range(2, 8):
    for column in range(-2, 3):
        x = column * 2.35
        z = 3.2 + floor * 2.7
        if z > H - 1:
            continue
        lit = (floor + column) % 3 != 0
        pane = cube(
            f"NF_Window_{floor}_{column}",
            (x, -D / 2 - 0.03, z),
            (1.55, 0.08, 1.35),
            mat_window_lit if lit else mat_glass,
        )
        building_objects.append(pane)
        frame = cube(
            f"NF_WindowFrame_{floor}_{column}",
            (x, -D / 2 - 0.02, z),
            (1.75, 0.05, 1.55),
            mat_metal,
        )
        building_objects.append(frame)

# ground-floor shopfront
building_objects.append(cube("NF_ShopGlass", (0, -D / 2 - 0.06, 1.35), (9.4, 0.08, 2.3), mat_glass))
building_objects.append(cube("NF_ShopAwning", (0, -D / 2 - 0.8, 2.9), (10.4, 1.8, 0.18), mat_metal, bevel=0.03))

text_mesh("NF_Sign_Kisetsu", "KISETSU", (0, -D / 2 - 0.35, 5.2), 1.6, mat_cyan)
text_mesh("NF_Sign_Night", "NIGHT COURT", (0, -D / 2 - 0.35, 7.0), 1.0, mat_purple)

# vertical neon blade sign on the corner
building_objects.append(cube("NF_BladeBacking", (W / 2 + 0.35, -D / 2 + 1.4, 8.2), (0.25, 1.3, 10.5), mat_panel))
for index, letter in enumerate("NIGHTSHIFT"):
    text_mesh(
        f"NF_Blade_{index}",
        letter,
        (W / 2 + 0.52, -D / 2 + 1.4, 12.8 - index * 1.05),
        0.72,
        mat_cyan if index % 2 == 0 else mat_purple,
        rotation=(math.pi / 2, 0.0, math.pi / 2),
    )

# rooftop units
building_objects.append(cube("NF_RooftopUnit", (3.4, 1.2, H + 1.1), (2.6, 2.4, 1.6), mat_panel, bevel=0.05))
building_objects.append(cylinder("NF_RooftopFan", (3.4, 1.2, H + 2.0), 0.7, 0.18, mat_metal))
building_objects.append(cylinder("NF_Antenna", (-4.2, 2.8, H + 2.1), 0.09, 4.0, mat_metal))

# --------------------------------------------------------------------------- #
# 2. street props
# --------------------------------------------------------------------------- #

prop_objects = []

# street lamp
prop_objects.append(cylinder("NF_LampPole", (0, 0, 2.4), 0.09, 4.8, mat_metal))
prop_objects.append(cylinder("NF_LampArm", (0.55, 0, 4.75), 0.06, 1.2, mat_metal, rotation=(0, math.pi / 2, 0)))
prop_objects.append(sphere("NF_LampGlow", (1.1, 0, 4.65), (0.24, 0.24, 0.24), mat_window_lit))
prop_objects[-1].location = (1.1, 0, 4.65)

# vending machine
prop_objects.append(cube("NF_VendingBody", (4.2, 0, 1.1), (1.0, 0.75, 2.2), mat_panel, bevel=0.04))
prop_objects.append(cube("NF_VendingFace", (4.2, -0.39, 1.25), (0.82, 0.04, 1.6), mat_cyan))
prop_objects.append(cube("NF_VendingSlot", (4.2, -0.42, 0.4), (0.42, 0.04, 0.2), mat_metal))

# bench
prop_objects.append(cube("NF_BenchSeat", (-3.4, 0, 0.46), (2.3, 0.6, 0.1), mat_bark, bevel=0.02))
for x in (-4.35, -2.45):
    prop_objects.append(cube(f"NF_BenchLeg_{x}", (x, 0, 0.23), (0.1, 0.5, 0.46), mat_metal))

# planter and tree
prop_objects.append(cube("NF_Planter", (-6.4, 0, 0.3), (1.4, 1.4, 0.6), mat_concrete, bevel=0.05))
prop_objects.append(cylinder("NF_TreeTrunk", (-6.4, 0, 1.8), 0.16, 3.0, mat_bark))
prop_objects.append(sphere("NF_TreeCanopy", (-6.4, 0, 4.0), (1.9, 1.9, 1.4), mat_leaf))

# --------------------------------------------------------------------------- #
# 3. stylized humanoid base
# --------------------------------------------------------------------------- #

character_objects = []
character_root = bpy.data.objects.new("NF_CharacterBase_Root", None)
bpy.context.collection.objects.link(character_root)

# head and face
head = sphere("NF_Chr_Head", (0, 0, 1.58), (0.17, 0.185, 0.2), mat_skin)
hair = sphere("NF_Chr_Hair", (0, 0.02, 1.64), (0.185, 0.19, 0.185), mat_hair)
hair.scale.z = 1.05
neck = cylinder("NF_Chr_Neck", (0, 0, 1.38), 0.055, 0.1, mat_skin)
torso = cube("NF_Chr_Torso", (0, 0, 1.1), (0.42, 0.24, 0.52), mat_jacket, bevel=0.06)
hips = cube("NF_Chr_Hips", (0, 0, 0.84), (0.35, 0.22, 0.2), mat_pants, bevel=0.04)
character_objects += [head, hair, neck, torso, hips]

for side, x in (("L", -0.26), ("R", 0.26)):
    shoulder = sphere(f"NF_Chr_Shoulder_{side}", (x, 0, 1.28), (0.1, 0.1, 0.1), mat_jacket)
    upper = cylinder(f"NF_Chr_UpperArm_{side}", (x - 0.01 * (1 if x > 0 else -1), 0, 1.06), 0.06, 0.34, mat_jacket)
    fore = cylinder(f"NF_Chr_Forearm_{side}", (x, 0, 0.76), 0.052, 0.3, mat_jacket)
    hand = sphere(f"NF_Chr_Hand_{side}", (x, 0, 0.58), (0.055, 0.05, 0.07), mat_skin)
    character_objects += [shoulder, upper, fore, hand]

for side, x in (("L", -0.12), ("R", 0.12)):
    thigh = cylinder(f"NF_Chr_Thigh_{side}", (x, 0, 0.62), 0.085, 0.46, mat_pants)
    shin = cylinder(f"NF_Chr_Shin_{side}", (x, 0, 0.26), 0.067, 0.36, mat_pants)
    foot = cube(f"NF_Chr_Foot_{side}", (x, -0.055, 0.055), (0.13, 0.27, 0.1), mat_shoe, bevel=0.03)
    character_objects += [thigh, shin, foot]

# eyes and accent trim
for side, x in (("L", -0.062), ("R", 0.062)):
    eye = sphere(f"NF_Chr_Eye_{side}", (x, 0.172, 1.6), (0.026, 0.016, 0.03), mat_glass, segments=16, rings=10)
    character_objects.append(eye)
character_objects.append(cube("NF_Chr_JacketTrim", (0, -0.128, 1.12), (0.03, 0.012, 0.4), mat_accent))

for obj in character_objects:
    obj.parent = character_root

uv_unwrap([obj for obj in character_objects if obj.type == "MESH"])

# --------------------------------------------------------------------------- #
# 4. layout for export
# --------------------------------------------------------------------------- #

# Building sits at the origin. Props in a neat row to the east. Character to the west.
for obj in prop_objects:
    obj.location.x += 24.0
character_root.location = (-12.0, 0.0, 0.0)

# Add a ground plane so the export has a scale reference.
bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, 0))
ground = bpy.context.object
ground.name = "NF_Ground_ScaleRef"
ground.data.materials.append(mat_asphalt)

# --------------------------------------------------------------------------- #
# 5. export
# --------------------------------------------------------------------------- #

glb_path = os.path.join(OUT, "nightfall_assets.glb")
blend_path = os.path.join(OUT, "nightfall_assets.blend")

try:
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=False,
        export_apply=True,
        export_yup=True,
    )
except TypeError:
    bpy.ops.export_scene.gltf(filepath=glb_path, export_format="GLB")
except Exception as exc:  # noqa: BLE001
    print(f"GLB export failed: {exc}")
    sys.exit(1)

bpy.ops.wm.save_as_mainfile(filepath=blend_path)

print("Nightfall Blender kit built.")
print(f"  GLB:   {glb_path}")
print(f"  Blend: {blend_path}")
print(f"  Building meshes: {len(building_objects)} | props: {len(prop_objects)} | character parts: {len(character_objects)}")
print("  Note: the humanoid is a kit-bash base. It has no armature or facial rig.")
