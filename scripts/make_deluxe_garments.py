"""Rebuild the jacket and lace boots, then add four body-copy outfits.

Run:
  "/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python scripts/make_deluxe_garments.py

Every garment starts from Vivi's body surface, so the weights come from the
body that will wear it. The jacket and boots use the same method. Secondary
materials are painted on copied surface faces; no floating boxes are added.
"""

import bpy
import bmesh
import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import make_six_garments as base  # noqa: E402

OUT = base.OUT
TEX = base.TEX


def texture(name):
    return base.image(name)


def mat(name, file, roughness=0.8, color=(1, 1, 1, 1)):
    image = texture(file) if file else None
    return base.material(name, image, roughness, color)


def solidify_copy(name, predicate, offset=0.012, material_index=None):
    return base.copy_skin(name, predicate, offset, material_index)


def paint(obj, material, predicate):
    base.add_surface_material(obj, material, predicate)


def loft(name, rings, segments=32):
    """A closed, smooth body-fitted tube for the underlayer of a garment."""
    verts = []
    faces = []
    for z, rx, ry, cx, cy in rings:
        for i in range(segments):
            angle = 2 * math.pi * i / segments
            verts.append((cx + rx * math.cos(angle), cy + ry * math.sin(angle), z))
    for row in range(len(rings) - 1):
        for i in range(segments):
            a = row * segments + i
            b = row * segments + (i + 1) % segments
            c = (row + 1) * segments + (i + 1) % segments
            d = (row + 1) * segments + i
            faces.append((a, b, c, d))
    faces.append(tuple(range(segments - 1, -1, -1)))
    base = (len(rings) - 1) * segments
    faces.append(tuple(base + i for i in range(segments)))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def copy_body(name, predicate, offset=0.012):
    """Copy every body face in a region, not only the skin material.

    Vivi's body mesh stores the chest and hips in separate clothing material
    groups. Copying only skin faces leaves holes. A full surface shell is still
    a body copy: it keeps the body UVs and weights, and it closes the garment.
    """
    body = base.BODY
    selected = [poly for poly in body.data.polygons if predicate(poly.center)]
    vmap = {}
    verts = []
    faces = []
    for poly in selected:
        face = []
        for index in poly.vertices:
            if index not in vmap:
                vmap[index] = len(verts)
                verts.append(body.data.vertices[index].co.copy())
            face.append(vmap[index])
        faces.append(face)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    uv_src = body.data.uv_layers.active
    if uv_src:
        uv_dst = mesh.uv_layers.new()
        for new_poly, old_poly in zip(mesh.polygons, selected):
            for new_loop, old_loop in zip(new_poly.loop_indices, old_poly.loop_indices):
                uv_dst.data[new_loop].uv = uv_src.data[old_loop].uv
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    groups = {}
    for group in body.vertex_groups:
        groups[group.index] = obj.vertex_groups.new(name=group.name)
    for new_index, old_index in vmap.items():
        for assignment in body.data.vertices[old_index].groups:
            groups[assignment.group].add([new_index], assignment.weight, "REPLACE")
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.normal_update()
    for vert in bm.verts:
        vert.co += vert.normal * offset
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    return obj


def build_jacket(mat_main):
    torso = solidify_copy("jacket_torso", lambda p: 0.84 <= p.z <= 1.15 and abs(p.x) < 0.19, 0.014)
    under = loft(
        "jacket_under",
        [(0.84, 0.14, 0.11, 0, 0), (0.95, 0.15, 0.115, 0, 0), (1.05, 0.17, 0.13, 0, 0), (1.12, 0.19, 0.14, 0, 0), (1.15, 0.16, 0.13, 0, 0)],
        segments=32,
    )
    parts = [torso, under]
    for side in (-1, 1):
        parts.append(solidify_copy(
            f"jacket_sleeve_{side}",
            lambda p, s=side: 0.18 <= abs(p.x) <= 0.44 and 0.96 <= p.z <= 1.14 and p.x * s > 0,
            0.014,
        ))
    obj = base.finish(base.join(parts, "top-jacket"), mat_main, 0.003, 1)
    trim = base.material("Jacket trim", None, 0.55, (0.08, 0.055, 0.075, 1))
    zip_mat = base.material("Jacket zipper", None, 0.32, (0.58, 0.6, 0.68, 1))
    paint(obj, trim, lambda c: c.z <= 0.875 or c.z >= 1.135 or abs(c.x) > 0.4)
    paint(obj, zip_mat, lambda c: c.z > 0.88 and abs(c.x) < 0.014)
    return obj


def build_cardigan(mat_main):
    torso = solidify_copy("cardigan_torso", lambda p: 0.72 <= p.z <= 1.15 and abs(p.x) < 0.19, 0.016)
    under = loft(
        "cardigan_under",
        [(0.72, 0.14, 0.11, 0, 0), (0.82, 0.15, 0.115, 0, 0), (0.95, 0.16, 0.12, 0, 0), (1.08, 0.19, 0.14, 0, 0), (1.15, 0.16, 0.13, 0, 0)],
        segments=32,
    )
    parts = [torso, under]
    for side in (-1, 1):
        parts.append(solidify_copy(
            f"cardigan_sleeve_{side}",
            lambda p, s=side: 0.18 <= abs(p.x) <= 0.44 and 0.95 <= p.z <= 1.14 and p.x * s > 0,
            0.016,
        ))
    obj = base.finish(base.join(parts, "top-cardigan"), mat_main, 0.003, 1)
    rib = base.material("Cardigan rib", None, 0.88, (0.12, 0.1, 0.16, 1))
    button = base.material("Cardigan buttons", None, 0.38, (0.78, 0.64, 0.43, 1))
    paint(obj, rib, lambda c: c.z <= 0.76 or abs(c.x) > 0.4)
    paint(obj, button, lambda c: abs(c.x) < 0.018 and 0.91 < c.z < 1.1)
    return obj


def build_jeans(mat_main):
    parts = []
    for side in (-1, 1):
        parts.append(loft(
            f"jeans_leg_{side}",
            [(0.16, 0.095, 0.1, side * 0.07, 0), (0.3, 0.1, 0.105, side * 0.07, 0), (0.5, 0.11, 0.115, side * 0.07, 0), (0.65, 0.12, 0.125, side * 0.07, 0), (0.85, 0.13, 0.135, side * 0.07, 0)],
            segments=24,
        ))
    parts.append(loft(
        "jeans_hip",
        [(0.65, 0.14, 0.125, 0, 0), (0.78, 0.145, 0.13, 0, 0), (0.9, 0.135, 0.12, 0, 0)],
        segments=24,
    ))
    obj = base.finish(base.join(parts, "bottom-jeans"), mat_main, 0.003, 1)
    seam = base.material("Denim seams", None, 0.9, (0.12, 0.12, 0.14, 1))
    paint(obj, seam, lambda c: c.z <= 0.21 or c.z >= 0.855)
    return obj


def build_cargo(mat_main):
    parts = []
    for side in (-1, 1):
        parts.append(loft(
            f"cargo_leg_{side}",
            [(0.16, 0.115, 0.12, side * 0.07, 0), (0.3, 0.12, 0.125, side * 0.07, 0), (0.5, 0.13, 0.135, side * 0.07, 0), (0.65, 0.14, 0.145, side * 0.07, 0), (0.85, 0.15, 0.155, side * 0.07, 0)],
            segments=24,
        ))
    parts.append(loft(
        "cargo_hip",
        [(0.65, 0.16, 0.14, 0, 0), (0.78, 0.165, 0.145, 0, 0), (0.9, 0.15, 0.13, 0, 0)],
        segments=24,
    ))
    obj = base.finish(base.join(parts, "bottom-cargo"), mat_main, 0.003, 1)
    seam = base.material("Cargo seams", None, 0.9, (0.12, 0.11, 0.1, 1))
    pocket = base.material("Cargo pockets", None, 0.9, (0.16, 0.15, 0.13, 1))
    paint(obj, seam, lambda c: c.z <= 0.21)
    paint(obj, pocket, lambda c: 0.52 < c.z < 0.69 and abs(c.x) > 0.12)
    return obj

def build_slip(mat_main):
    bodice = solidify_copy("slip_bodice", lambda p: 0.86 <= p.z <= 1.15 and abs(p.x) < 0.19, 0.012)
    torso = loft(
        "slip_torso",
        [(0.86, 0.15, 0.11, 0, 0), (0.96, 0.16, 0.115, 0, 0), (1.06, 0.18, 0.13, 0, 0), (1.12, 0.19, 0.14, 0, 0), (1.15, 0.16, 0.13, 0, 0)],
        segments=32,
    )
    skirt = loft(
        "slip_skirt",
        [(0.42, 0.3, 0.22, 0, 0), (0.55, 0.27, 0.2, 0, 0), (0.7, 0.23, 0.17, 0, 0), (0.82, 0.2, 0.15, 0, 0), (0.88, 0.18, 0.13, 0, 0)],
        segments=48,
    )
    obj = base.finish(base.join([bodice, torso, skirt], "dress-slip"), mat_main, 0.002, 1)
    return obj


def build_loafers(mat_main):
    obj = copy_body("loafer_shell", lambda p: p.z <= 0.17, 0.02)
    obj = base.finish(obj, mat_main, 0.003, 1)
    sole = base.material("Loafer sole", None, 0.72, (0.1, 0.08, 0.075, 1))
    gold = base.material("Loafer clasp", None, 0.3, (0.72, 0.55, 0.25, 1))
    paint(obj, sole, lambda c: c.z < 0.045)
    paint(obj, gold, lambda c: 0.1 < c.z < 0.15 and abs(c.x) < 0.055)
    return obj


def build_boots(mat_main):
    parts = []
    for side in (-1, 1):
        parts.append(loft(
            f"boot_leg_{side}",
            [(0.02, 0.095, 0.1, side * 0.06, 0), (0.12, 0.095, 0.1, side * 0.06, 0), (0.3, 0.1, 0.105, side * 0.06, 0), (0.52, 0.105, 0.11, side * 0.06, 0)],
            segments=24,
        ))
        parts.append(loft(
            f"boot_foot_{side}",
            [(0.0, 0.095, 0.16, side * 0.06, -0.02), (0.06, 0.09, 0.15, side * 0.06, -0.015)],
            segments=24,
        ))
    obj = base.finish(base.join(parts, "shoes-boots"), mat_main, 0.003, 1)
    sole = base.material("Boot sole", None, 0.78, (0.08, 0.07, 0.065, 1))
    lace = base.material("Boot laces", None, 0.62, (0.72, 0.64, 0.55, 1))
    paint(obj, sole, lambda c: c.z < 0.045)
    paint(obj, lace, lambda c: 0.19 < c.z < 0.48 and abs(c.x) < 0.08)
    return obj

def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    base.import_body()
    materials = {
        "jacket": mat("Jacket leather", "fabric-jacket.png", 0.5),
        "jeans": mat("Denim", "fabric-denim.png", 0.9),
        "cardigan": mat("Cardigan knit", "fabric-hoodie.png", 0.9),
        "cargo": mat("Cargo twill", "fabric-denim.png", 0.92),
        "slip": mat("Slip satin", "fabric-dress.png", 0.55),
        "loafers": mat("Loafer leather", "fabric-boots.png", 0.42),
        "boots": mat("Boot leather", "fabric-boots.png", 0.48),
    }
    builders = [
        ("top-jacket", lambda: build_jacket(materials["jacket"])),
        ("bottom-jeans", lambda: build_jeans(materials["jeans"])),
        ("top-cardigan", lambda: build_cardigan(materials["cardigan"])),
        ("bottom-cargo", lambda: build_cargo(materials["cargo"])),
        ("dress-slip", lambda: build_slip(materials["slip"])),
        ("shoes-loafers", lambda: build_loafers(materials["loafers"])),
        ("shoes-boots", lambda: build_boots(materials["boots"])),
    ]
    manifest = {}
    for slug, builder in builders:
        obj = builder()
        # finish() shapes the mesh; skin() binds it to the Vivi armature. Both
        # steps are required before the GLB export.
        base.skin(obj)
        base.export_asset(obj, slug, manifest)
        bpy.data.objects.remove(obj, do_unlink=True)
    old_path = os.path.join(OUT, "manifest.json")
    old = json.load(open(old_path, encoding="utf-8")) if os.path.exists(old_path) else []
    by_name = {item["name"]: item for item in old}
    by_name.update(manifest)
    with open(old_path, "w", encoding="utf-8") as handle:
        json.dump(list(by_name.values()), handle, indent=2)
    print("DONE", json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main()
