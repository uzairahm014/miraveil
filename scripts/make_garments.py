"""Build 11 fitted garment GLBs for Miraveil.

Run:
  blender --background --python scripts/make_garments.py

The script builds a body proxy, shapes each garment around it, applies
Solidify + Subdivision, unwraps UVs, assigns a generated fabric texture and
exports one GLB per asset. It is deterministic.
"""

import bpy
import bmesh
import json
import math
import os
import random
from mathutils import Vector
from mathutils.kdtree import KDTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "models", "garments")
TEX = os.path.join(OUT, "textures")
BODY = None
FACE = None
ARMATURE = None
os.makedirs(OUT, exist_ok=True)
os.makedirs(TEX, exist_ok=True)
random.seed(7)

# --------------------------------------------------------------------------
# scene helpers
# --------------------------------------------------------------------------


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.images):
        for block in list(datablocks):
            if block.users == 0:
                datablocks.remove(block)


def activate(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def apply_modifier(obj, kind, **props):
    activate(obj)
    mod = obj.modifiers.new(kind.title(), kind)
    for key, value in props.items():
        setattr(mod, key, value)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    obj.data.name = name
    return obj


def shade_smooth(obj):
    activate(obj)
    bpy.ops.object.shade_smooth()


def uv_unwrap(obj):
    activate(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")


def finish(obj, material, thickness=0.008, subdiv=1):
    apply_modifier(obj, "SOLIDIFY", thickness=thickness, offset=0)
    if subdiv:
        apply_modifier(obj, "SUBSURF", levels=subdiv, render_levels=subdiv)
    uv_unwrap(obj)
    shade_smooth(obj)
    obj.data.materials.append(material)
    # The Vivi body is 1.29 m tall in its rest pose. Compress the garment
    # height to that body, then copy the body weights and bind the armature.
    activate(obj)
    obj.scale.z = 0.8
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    skin(obj)
    return obj


def loft(name, rings, segments=32, cap_bottom=True, cap_top=True, gap=0.0, pleat=0.0, pleat_count=12, gap_center=-math.pi / 2):
    """rings: list of (z, rx, ry, cx, cy). gap is a front opening in radians."""
    verts = []
    faces = []
    closed = gap <= 0.0001
    count = segments if closed else segments + 1
    for z, rx, ry, cx, cy in rings:
        for i in range(count):
            t = i / segments
            angle = (2 * math.pi * t) if closed else (gap_center + gap / 2 + (2 * math.pi - gap) * t)
            r = 1.0 + (math.cos(angle * pleat_count) * pleat if pleat else 0.0)
            verts.append((cx + rx * r * math.cos(angle), cy + ry * r * math.sin(angle), z))
    for row in range(len(rings) - 1):
        for i in range(segments if closed else segments):
            a = row * count + i
            b = row * count + (i + 1) % count if closed else row * count + i + 1
            c = (row + 1) * count + (i + 1) % count if closed else (row + 1) * count + i + 1
            d = (row + 1) * count + i
            faces.append((a, b, c, d))
    if cap_bottom:
        faces.append(tuple(range(count - 1, -1, -1)))
    if cap_top:
        base = (len(rings) - 1) * count
        faces.append(tuple(base + i for i in range(count)))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def tube(name, a, b, r1, r2, segments=16, caps=True):
    a = Vector(a)
    b = Vector(b)
    axis = (b - a).normalized()
    up = Vector((0, 0, 1))
    if abs(axis.dot(up)) > 0.95:
        up = Vector((0, 1, 0))
    u = axis.cross(up).normalized()
    v = axis.cross(u).normalized()
    verts = []
    for t, r in ((0, r1), (1, r2)):
        center = a.lerp(b, t)
        for i in range(segments):
            angle = 2 * math.pi * i / segments
            verts.append(tuple(center + u * (math.cos(angle) * r) + v * (math.sin(angle) * r)))
    faces = []
    for i in range(segments):
        faces.append((i, (i + 1) % segments, segments + (i + 1) % segments, segments + i))
    if caps:
        faces.append(tuple(range(segments - 1, -1, -1)))
        faces.append(tuple(segments + i for i in range(segments)))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def torus(name, major, minor, location, rotation=(0, 0, 0), major_segments=32, minor_segments=8):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major,
        minor_radius=minor,
        major_segments=major_segments,
        minor_segments=minor_segments,
        location=location,
        rotation=rotation,
    )
    obj = bpy.context.object
    obj.name = name
    return obj


def sphere(name, location, scale, segments=24, rings=16):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return obj


def box(name, location, scale, bevel=0.01):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        apply_modifier(obj, "BEVEL", width=bevel, segments=2)
    return obj


def strand(name, points, radius=0.012, taper=0.35):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 2
    curve.bevel_depth = radius
    curve.bevel_resolution = 2
    spline = curve.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for i, point in enumerate(points):
        bp = spline.bezier_points[i]
        bp.co = point
        bp.handle_left_type = "AUTO"
        bp.handle_right_type = "AUTO"
        bp.radius = 1.0 - taper * (i / max(1, len(points) - 1))
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    activate(obj)
    bpy.ops.object.convert(target="MESH")
    return bpy.context.object


# --------------------------------------------------------------------------
# textures and materials
# --------------------------------------------------------------------------


def make_texture(name, base, kind):
    size = 256
    image = bpy.data.images.new(name, width=size, height=size, alpha=False)
    pixels = []
    for y in range(size):
        for x in range(size):
            n = random.random() * 0.06 - 0.03
            if kind == "denim":
                n += 0.045 if (x + y) % 7 < 2 else -0.015
            elif kind == "knit":
                n += 0.035 if (x % 8 < 2 or y % 8 < 2) else -0.01
            elif kind == "leather":
                n += 0.02 * math.sin(x * 0.13) * math.cos(y * 0.17)
            elif kind == "hair":
                n += 0.06 * math.sin(x * 0.55) + 0.02 * math.sin(y * 0.08)
            elif kind == "pleat":
                n += 0.03 * math.sin(x * 0.2)
            r = max(0, min(1, base[0] + n))
            g = max(0, min(1, base[1] + n))
            b = max(0, min(1, base[2] + n))
            pixels.extend((r, g, b, 1.0))
    image.pixels = pixels
    path = os.path.join(TEX, f"{name}.png")
    image.filepath_raw = path
    image.file_format = "PNG"
    image.save()
    image.pack()
    return image


def make_material(name, image, roughness=0.8, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    output = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = image
    tex.interpolation = "Linear"
    links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(bsdf.outputs["BSDF"], output.inputs["Surface"])
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


# --------------------------------------------------------------------------
# body proxy
# --------------------------------------------------------------------------


def make_body():
    global BODY, FACE, ARMATURE
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "public", "models", "Vivi.vrm"))
    BODY = bpy.data.objects.get("Body")
    FACE = bpy.data.objects.get("Face")
    ARMATURE = next((obj for obj in bpy.data.objects if obj.type == "ARMATURE"), None)
    if not BODY or not ARMATURE:
        raise RuntimeError("Vivi body or armature did not import")
    ARMATURE.data.pose_position = "REST"
    for obj in (BODY, FACE):
        if obj:
            obj.hide_render = True
            obj.hide_set(True)
    return BODY


def skin(obj):
    """Copy the nearest body vertex weights onto every garment vertex."""
    targets = [target for target in (BODY, FACE) if target]
    points = []
    owners = []
    for target in targets:
        for vertex in target.data.vertices:
            points.append(target.matrix_world @ vertex.co)
            owners.append((target, vertex))
    tree = KDTree(len(points))
    for index, point in enumerate(points):
        tree.insert(point, index)
    tree.balance()
    groups = {}
    for target in targets:
        for group in target.vertex_groups:
            groups[group.name] = obj.vertex_groups.get(group.name) or obj.vertex_groups.new(name=group.name)
    for vertex in obj.data.vertices:
        _, index, _ = tree.find(obj.matrix_world @ vertex.co)
        target, source = owners[index]
        for assignment in source.groups:
            name = target.vertex_groups[assignment.group].name
            groups[name].add([vertex.index], assignment.weight, "REPLACE")
        # The torso and hair must not pick up arm weights from the nearest
        # shoulder vertex, or the cloth puffs out when the arms lower.
        if abs(vertex.co.x) < 0.16:
            for assignment in list(vertex.groups):
                name = obj.vertex_groups[assignment.group].name
                if any(token in name for token in ("Arm", "Hand", "Shoulder")):
                    obj.vertex_groups[assignment.group].remove([vertex.index])
            total = sum(item.weight for item in vertex.groups)
            if total > 0:
                for item in vertex.groups:
                    obj.vertex_groups[item.group].add([vertex.index], item.weight / total, "REPLACE")
    modifier = obj.modifiers.new("Armature", "ARMATURE")
    modifier.object = ARMATURE
    obj.parent = ARMATURE
    obj.matrix_parent_inverse = ARMATURE.matrix_world.inverted()


def shrink(obj, body, offset=0.006):
    activate(obj)
    mod = obj.modifiers.new("Fit", "SHRINKWRAP")
    mod.target = body
    mod.wrap_method = "NEAREST_SURFACEPOINT"
    mod.offset = offset
    bpy.ops.object.modifier_apply(modifier=mod.name)


# --------------------------------------------------------------------------
# garment builders
# --------------------------------------------------------------------------


def build_tee(body, mat):
    torso = loft(
        "tee_body",
        [
            (0.85, 0.1, 0.08, 0, 0),
            (0.95, 0.1, 0.08, 0, 0),
            (1.08, 0.12, 0.09, 0, 0),
            (1.16, 0.14, 0.1, 0, 0),
            (1.24, 0.17, 0.12, 0, 0),
            (1.3, 0.18, 0.13, 0, 0),
            (1.36, 0.17, 0.125, 0, 0),
            (1.4, 0.14, 0.11, 0, 0),
            (1.42, 0.09, 0.085, 0, 0),
        ],
        segments=40,
    )
    parts = [torso]
    for side in (-1, 1):
        sleeve = tube(f"tee_sleeve_{side}", (side * 0.17, 0, 1.35), (side * 0.32, 0, 1.35), 0.07, 0.05, 18)
        parts.append(sleeve)
        parts.append(torus(f"tee_cuff_{side}", 0.06, 0.012, (side * 0.32, 0, 1.35), (0, math.pi / 2, 0), 24, 6))
    parts.append(torus("tee_collar", 0.075, 0.012, (0, 0, 1.42), (0, 0, 0), 32, 7))
    obj = join(parts, "top-tee")
    return finish(obj, mat, 0.004, 1)


def build_hoodie(body, mat):
    torso = loft(
        "hoodie_body",
        [
            (0.85, 0.13, 0.1, 0, 0),
            (0.95, 0.14, 0.1, 0, 0),
            (1.08, 0.15, 0.11, 0, 0),
            (1.16, 0.17, 0.12, 0, 0),
            (1.24, 0.19, 0.13, 0, 0),
            (1.3, 0.2, 0.14, 0, 0),
            (1.38, 0.19, 0.13, 0, 0),
            (1.43, 0.14, 0.12, 0, 0),
            (1.46, 0.09, 0.085, 0, 0),
        ],
        segments=40,
    )
    parts = [torso]
    for side in (-1, 1):
        sleeve = tube(f"hoodie_sleeve_{side}", (side * 0.18, 0, 1.36), (side * 0.55, 0, 1.36), 0.08, 0.058, 18)
        parts.append(sleeve)
        parts.append(torus(f"hoodie_cuff_{side}", 0.068, 0.014, (side * 0.55, 0, 1.36), (0, math.pi / 2, 0), 24, 6))
    hood = sphere("hoodie_hood", (0, 0.13, 1.42), (0.16, 0.13, 0.15))
    parts.append(hood)
    parts.append(box("hoodie_pocket", (0, -0.17, 1.02), (0.24, 0.025, 0.12), 0.02))
    for side in (-1, 1):
        parts.append(tube(f"hoodie_string_{side}", (side * 0.04, -0.14, 1.4), (side * 0.05, -0.16, 1.2), 0.006, 0.004, 8))
    obj = join(parts, "top-hoodie")
    return finish(obj, mat, 0.006, 1)


def build_jacket(body, mat):
    torso = loft(
        "jacket_body",
        [
            (0.85, 0.11, 0.09, 0, 0),
            (0.95, 0.12, 0.09, 0, 0),
            (1.08, 0.13, 0.1, 0, 0),
            (1.14, 0.15, 0.11, 0, 0),
            (1.2, 0.17, 0.12, 0, 0),
            (1.26, 0.18, 0.13, 0, 0),
            (1.34, 0.18, 0.13, 0, 0),
            (1.4, 0.14, 0.11, 0, 0),
            (1.43, 0.095, 0.09, 0, 0),
        ],
        segments=40,
        gap=0.08,
        cap_bottom=False,
        cap_top=False,
    )
    parts = [torso]
    for side in (-1, 1):
        sleeve = tube(f"jacket_sleeve_{side}", (side * 0.17, 0, 1.36), (side * 0.55, 0, 1.36), 0.07, 0.055, 18)
        parts.append(sleeve)
        parts.append(torus(f"jacket_cuff_{side}", 0.06, 0.012, (side * 0.55, 0, 1.36), (0, math.pi / 2, 0), 24, 6))
    for side in (-1, 1):
        parts.append(box(f"jacket_lapel_{side}", (side * 0.075, -0.13, 1.3), (0.055, 0.012, 0.16), 0.01))
    parts.append(box("jacket_zip", (0, -0.135, 1.18), (0.012, 0.012, 0.2), 0.004))
    parts.append(box("jacket_placket", (0, -0.115, 1.16), (0.07, 0.018, 0.26), 0.01))
    obj = join(parts, "top-jacket")
    return finish(obj, mat, 0.006, 1)


def build_jeans(body, mat):
    pelvis = loft(
        "jeans_pelvis",
        [
            (0.78, 0.18, 0.13, 0, 0),
            (0.86, 0.19, 0.135, 0, 0),
            (0.96, 0.185, 0.13, 0, 0),
            (1.04, 0.18, 0.13, 0, 0),
            (1.08, 0.18, 0.13, 0, 0),
        ],
        segments=32,
    )
    parts = [pelvis]
    for side in (-1, 1):
        leg = loft(
            f"jeans_leg_{side}",
            [
                (0.08, 0.07, 0.07, side * 0.075, 0),
                (0.2, 0.075, 0.075, side * 0.075, 0),
                (0.35, 0.08, 0.08, side * 0.075, 0),
                (0.5, 0.085, 0.085, side * 0.075, 0),
                (0.65, 0.09, 0.09, side * 0.075, 0),
                (0.82, 0.095, 0.095, side * 0.075, 0),
            ],
            segments=24,
        )
        parts.append(leg)
        parts.append(torus(f"jeans_cuff_{side}", 0.07, 0.01, (side * 0.075, 0, 0.08), (0, 0, 0), 24, 6))
    parts.append(torus("jeans_waist", 0.18, 0.02, (0, 0, 1.08), (0, 0, 0), 32, 7))
    parts.append(box("jeans_inner_front", (0, -0.18, 0.65), (0.12, 0.02, 0.4), 0.01))
    parts.append(box("jeans_inner_back", (0, 0.18, 0.65), (0.12, 0.02, 0.4), 0.01))


    for side in (-1, 1):
        parts.append(box(f"jeans_pocket_{side}", (side * 0.12, -0.12, 0.92), (0.055, 0.012, 0.06), 0.01))
    obj = join(parts, "bottom-jeans")
    return finish(obj, mat, 0.006, 1)


def build_skirt(body, mat):
    rings = []
    for i in range(12):
        t = i / 11
        z = 1.08 - 0.46 * t
        r = 0.18 + 0.16 * t
        rings.append((z, r, r * 0.72, 0, 0))
    skirt = loft("skirt_body", rings, segments=64, pleat=0.018, pleat_count=14)
    parts = [skirt]
    parts.append(torus("skirt_hem", 0.34, 0.01, (0, 0, 0.62), (0, 0, 0), 64, 6))
    for i in range(14):
        angle = (i / 14) * math.pi * 2
        top = (0.19 * math.cos(angle), 0.19 * 0.72 * math.sin(angle), 1.06)
        bottom = (0.34 * math.cos(angle), 0.34 * 0.72 * math.sin(angle), 0.63)
        parts.append(tube(f"skirt_pleat_{i}", top, bottom, 0.008, 0.012, 6))
    obj = join(parts, "bottom-skirt")
    return finish(obj, mat, 0.004, 1)


def build_dress(body, mat):
    bodice = loft(
        "dress_bodice",
        [
            (0.9, 0.18, 0.125, 0, 0),
            (0.98, 0.18, 0.125, 0, 0),
            (1.06, 0.18, 0.125, 0, 0),
            (1.06, 0.175, 0.12, 0, 0),
            (1.16, 0.18, 0.125, 0, 0),
            (1.26, 0.19, 0.13, 0, 0),
            (1.34, 0.18, 0.125, 0, 0),
            (1.4, 0.13, 0.105, 0, 0),
            (1.43, 0.085, 0.08, 0, 0),
        ],
        segments=40,
    )
    rings = []
    for i in range(12):
        t = i / 11
        rings.append((1.06 - 0.44 * t, 0.18 + 0.16 * t, (0.18 + 0.16 * t) * 0.72, 0, 0))
    skirt = loft("dress_skirt", rings, segments=64, pleat=0.012, pleat_count=14)
    parts = [bodice, skirt]
    for side in (-1, 1):
        sleeve = tube(f"dress_sleeve_{side}", (side * 0.16, 0, 1.36), (side * 0.32, 0, 1.36), 0.06, 0.05, 16)
        parts.append(sleeve)
    parts.append(torus("dress_neck", 0.075, 0.01, (0, 0, 1.43), (0, 0, 0), 32, 6))
    parts.append(torus("dress_hem", 0.34, 0.01, (0, 0, 0.62), (0, 0, 0), 64, 6))
    obj = join(parts, "dress")
    return finish(obj, mat, 0.004, 1)


def build_shoe(side, mat, boot=False):
    x = side * 0.06
    parts = []
    sole = box(f"sole_{side}", (x, -0.06, 0.035), (0.1, 0.28, 0.04), 0.02)
    parts.append(sole)
    upper = sphere(f"upper_{side}", (x, -0.08, 0.09), (0.08, 0.14, 0.07))
    parts.append(upper)
    toe = sphere(f"toe_{side}", (x, -0.19, 0.075), (0.07, 0.07, 0.055))
    parts.append(toe)
    shaft_top = 0.78 if boot else 0.72
    shaft = tube(f"shaft_{side}", (x, -0.02, 0.08), (x, -0.02, shaft_top), 0.1, 0.09, 18)
    parts.append(shaft)
    parts.append(torus(f"cuff_{side}", 0.095, 0.012, (x, -0.02, shaft_top), (0, 0, 0), 24, 6))
    for i in range(4 if boot else 3):
        z = 0.14 + i * 0.075
        parts.append(tube(f"lace_{side}_{i}", (x - 0.045, -0.18, z), (x + 0.045, -0.18, z + 0.03), 0.006, 0.006, 8))
        parts.append(tube(f"lace2_{side}_{i}", (x + 0.045, -0.18, z), (x - 0.045, -0.18, z + 0.03), 0.006, 0.006, 8))
        for ex in (-0.045, 0.045):
            parts.append(torus(f"eyelet_{side}_{i}_{ex}", 0.009, 0.003, (x + ex, -0.18, z), (math.pi / 2, 0, 0), 12, 5))
    obj = join(parts, "shoes-boots" if boot else "shoes-sneakers")
    return finish(obj, mat, 0.006, 1)


def build_hair_long(mat):
    parts = []
    cap = loft(
        "hair_cap",
        [
            (1.52, 0.125, 0.125, 0, 0),
            (1.5, 0.14, 0.14, 0, 0),
            (1.56, 0.14, 0.14, 0, 0),
            (1.62, 0.115, 0.12, 0, 0),
            (1.68, 0.12, 0.12, 0, 0),
        ],
        segments=32,
        cap_bottom=False,
        gap=1.15,
    )
    parts.append(cap)
    parts.append(sphere("hair_crown", (0, 0, 1.66), (0.14, 0.14, 0.1)))
    back = loft(
        "hair_back",
        [
            (1.5, 0.13, 0.1, 0, 0.03),
            (1.42, 0.15, 0.11, 0, 0.04),
            (1.3, 0.16, 0.1, 0, 0.05),
            (1.18, 0.14, 0.08, 0, 0.05),
        ],
        segments=28,
        cap_bottom=False,
        cap_top=False,
    )
    parts.append(back)
    for i in range(9):
        x = -0.12 + i * 0.03
        parts.append(strand(f"long_strand_{i}", [(x, 0.08, 1.58), (x * 1.2, 0.12, 1.4), (x * 1.3, 0.1, 1.18), (x * 1.2, 0.06, 1.08)], 0.014, 0.5))
    for i in range(5):
        x = -0.08 + i * 0.04
        parts.append(strand(f"long_fringe_{i}", [(x, -0.11, 1.62), (x * 1.1, -0.14, 1.58), (x * 1.2, -0.13, 1.58)], 0.012, 0.45))
    for side in (-1, 1):
        parts.append(strand(f"long_side_{side}", [(side * 0.12, -0.08, 1.6), (side * 0.15, -0.1, 1.5), (side * 0.16, -0.06, 1.38)], 0.014, 0.4))
    obj = join(parts, "hair-long")
    return finish(obj, mat, 0.006, 1)


def build_hair_bob(mat):
    parts = []
    cap = loft(
        "bob_cap",
        [
            (1.52, 0.13, 0.13, 0, 0),
            (1.5, 0.145, 0.145, 0, 0),
            (1.56, 0.145, 0.145, 0, 0),
            (1.62, 0.12, 0.125, 0, 0),
            (1.68, 0.12, 0.12, 0, 0),
        ],
        segments=32,
        cap_bottom=False,
        gap=1.15,
    )
    parts.append(cap)
    parts.append(sphere("hair_crown", (0, 0, 1.66), (0.14, 0.14, 0.1)))
    back = loft(
        "bob_back",
        [
            (1.52, 0.13, 0.1, 0, 0.035),
            (1.46, 0.14, 0.1, 0, 0.04),
            (1.4, 0.13, 0.09, 0, 0.045),
            (1.35, 0.1, 0.07, 0, 0.04),
        ],
        segments=28,
        cap_bottom=False,
        cap_top=False,
    )
    parts.append(back)
    for i in range(5):
        x = -0.1 + i * 0.05
        end = 1.6 - abs(x) * 0.35
        parts.append(strand(f"bob_fringe_{i}", [(x, -0.12, 1.62), (x * 1.05, -0.15, 1.58), (x * 1.15, -0.14, end)], 0.012, 0.4))
    for side in (-1, 1):
        parts.append(strand(f"bob_side_{side}", [(side * 0.12, -0.06, 1.6), (side * 0.15, -0.07, 1.48), (side * 0.14, -0.04, 1.36)], 0.014, 0.4))
    obj = join(parts, "hair-bob")
    return finish(obj, mat, 0.006, 1)


def build_hair_twin(mat):
    parts = []
    cap = loft(
        "twin_cap",
        [
            (1.52, 0.125, 0.125, 0, 0),
            (1.5, 0.14, 0.14, 0, 0),
            (1.56, 0.14, 0.14, 0, 0),
            (1.62, 0.115, 0.12, 0, 0),
            (1.68, 0.12, 0.12, 0, 0),
        ],
        segments=32,
        cap_bottom=False,
        gap=1.15,
    )
    parts.append(cap)
    parts.append(sphere("hair_crown", (0, 0, 1.66), (0.14, 0.14, 0.1)))
    for side in (-1, 1):
        base = (side * 0.17, 0.02, 1.52)
        parts.append(torus(f"twin_tie_{side}", 0.04, 0.014, base, (0, math.pi / 2, 0), 20, 6))
        parts.append(strand(f"twin_tail_{side}", [base, (side * 0.25, 0.02, 1.4), (side * 0.28, 0.0, 1.22), (side * 0.24, -0.03, 1.08)], 0.045, 0.55))
        for i in range(3):
            parts.append(strand(f"twin_strand_{side}_{i}", [(side * 0.18, 0.02, 1.5), (side * (0.25 + i * 0.01), 0.0, 1.32), (side * 0.26, -0.03, 1.14)], 0.012, 0.5))
    for i in range(5):
        x = -0.08 + i * 0.04
        end = 1.6 - abs(x) * 0.3
        parts.append(strand(f"twin_fringe_{i}", [(x, -0.11, 1.62), (x * 1.05, -0.14, 1.58), (x * 1.15, -0.13, end)], 0.012, 0.45))
    obj = join(parts, "hair-twin")
    return finish(obj, mat, 0.006, 1)


# --------------------------------------------------------------------------
# export
# --------------------------------------------------------------------------


def export_asset(obj, slug, manifest):
    activate(obj)
    if ARMATURE:
        ARMATURE.select_set(True)
    obj.name = slug
    obj.data.name = slug
    path = os.path.join(OUT, f"{slug}.glb")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
    )
    manifest.append(
        {
            "name": slug,
            "file": f"/models/garments/{slug}.glb",
            "polygons": len(obj.data.polygons),
            "vertices": len(obj.data.vertices),
            "bytes": os.path.getsize(path),
        }
    )
    print(f"EXPORTED {slug}: {len(obj.data.polygons)} polygons, {os.path.getsize(path)} bytes")


def main():
    clear_scene()
    body = make_body()
    textures = {
        "tee": make_texture("fabric-tee", (0.22, 0.2, 0.3), "plain"),
        "hoodie": make_texture("fabric-hoodie", (0.16, 0.14, 0.22), "plain"),
        "jacket": make_texture("fabric-jacket", (0.24, 0.18, 0.14), "leather"),
        "jeans": make_texture("fabric-denim", (0.16, 0.22, 0.38), "denim"),
        "skirt": make_texture("fabric-skirt", (0.3, 0.14, 0.24), "pleat"),
        "dress": make_texture("fabric-dress", (0.3, 0.16, 0.26), "pleat"),
        "sneakers": make_texture("fabric-sneakers", (0.72, 0.7, 0.78), "knit"),
        "boots": make_texture("fabric-boots", (0.08, 0.06, 0.08), "leather"),
        "hair": make_texture("fabric-hair", (0.12, 0.08, 0.06), "hair"),
    }
    mats = {
        "tee": make_material("Tee fabric", textures["tee"], 0.85),
        "hoodie": make_material("Hoodie fabric", textures["hoodie"], 0.9),
        "jacket": make_material("Jacket leather", textures["jacket"], 0.55),
        "jeans": make_material("Denim", textures["jeans"], 0.9),
        "skirt": make_material("Skirt fabric", textures["skirt"], 0.8),
        "dress": make_material("Dress fabric", textures["dress"], 0.8),
        "sneakers": make_material("Sneaker fabric", textures["sneakers"], 0.7),
        "boots": make_material("Boot leather", textures["boots"], 0.45),
        "hair": make_material("Hair", textures["hair"], 0.55),
    }
    manifest = []
    builders = [
        ("top-tee", lambda: build_tee(body, mats["tee"])),
        ("top-hoodie", lambda: build_hoodie(body, mats["hoodie"])),
        ("top-jacket", lambda: build_jacket(body, mats["jacket"])),
        ("bottom-jeans", lambda: build_jeans(body, mats["jeans"])),
        ("bottom-skirt", lambda: build_skirt(body, mats["skirt"])),
        ("dress", lambda: build_dress(body, mats["dress"])),
        ("shoes-sneakers", lambda: build_shoe(-1, mats["sneakers"], False)),
        ("shoes-boots", lambda: build_shoe(-1, mats["boots"], True)),
        ("hair-long", lambda: build_hair_long(mats["hair"])),
        ("hair-bob", lambda: build_hair_bob(mats["hair"])),
        ("hair-twin", lambda: build_hair_twin(mats["hair"])),
    ]
    for slug, builder in builders:
        obj = builder()
        if slug.startswith("shoes-"):
            # Build both feet and join them into one asset.
            other = build_shoe(1, mats["sneakers"] if slug == "shoes-sneakers" else mats["boots"], slug == "shoes-boots")
            obj = join([obj, other], slug)
        export_asset(obj, slug, manifest)
        bpy.data.objects.remove(obj, do_unlink=True)
    with open(os.path.join(OUT, "manifest.json"), "w", encoding="utf-8") as handle:
        json.dump(manifest, handle, indent=2)
    print("MANIFEST", json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main()
