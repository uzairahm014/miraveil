"""Rebuild the jacket, trousers, slip and lace boots from fitted body shells.

Run:
  "/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python scripts/make_deluxe_garments.py

The body is Vivi's VRM. Each garment is either a copy of the body surface or a
smooth loft fitted to the body. No flat chest board and no floating rings.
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


def loft(name, rings, segments=32, caps=True):
    """A smooth body-fitted tube. Caps are optional for open skirts."""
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
    if caps:
        faces.append(tuple(range(segments - 1, -1, -1)))
        start = (len(rings) - 1) * segments
        faces.append(tuple(start + i for i in range(segments)))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def band(name, z0, z1, rx, ry, cx=0, cy=0, segments=32):
    return loft(name, [(z0, rx, ry, cx, cy), (z1, rx, ry, cx, cy)], segments, caps=False)


def panel(name, loc, size, rotation=(0, 0, 0), bevel=0.004):
    obj = base.box(name, loc, size, bevel)
    obj.rotation_euler = rotation
    base.activate(obj)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    return obj


def copy_skin(name, predicate, offset=0.012):
    return base.copy_skin(name, predicate, offset)


def copy_body(name, predicate, offset=0.012):
    """Copy every body face in a region, including the original shoe surface."""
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


def paint(obj, material, predicate):
    base.add_surface_material(obj, material, predicate)


def build_jacket(mat_main):
    # Copy the real torso surface so the side panels keep the body weights.
    torso = copy_skin(
        "jacket_torso",
        lambda p: 0.80 <= p.z <= 1.16 and abs(p.x) < 0.20,
        0.018,
    )
    weight_torso(torso)
    hem = band("jacket_hem", 0.805, 0.855, 0.152, 0.112, segments=40)
    collar = band("jacket_collar", 1.125, 1.165, 0.105, 0.092, segments=32)
    weight_torso(hem)
    weight_torso(collar)
    parts = [torso, hem, collar]
    # Sleeves follow the real arms, from shoulder to wrist.
    for side in (-1, 1):
        parts.append(copy_skin(
            f"jacket_sleeve_{side}",
            lambda p, s=side: 0.15 <= abs(p.x) <= 0.49 and 0.95 <= p.z <= 1.14 and p.x * s > 0,
            0.020,
        ))
    # Two small angled lapels and a centre zip. These are details, not a board.
    for side in (-1, 1):
        lapel = panel(
            f"jacket_lapel_{side}",
            (side * 0.065, 0.145, 1.025),
            (0.105, 0.012, 0.205),
            (0, side * 0.22, side * 0.10),
            0.004,
        )
        weight_torso(lapel)
        parts.append(lapel)
    zipper = panel("jacket_zip", (0, 0.152, 0.995), (0.012, 0.010, 0.265), (0, 0, 0), 0.002)
    weight_torso(zipper)
    parts.append(zipper)
    obj = base.finish(base.join(parts, "top-jacket"), mat_main, 0.003, 1)
    trim = base.material("Jacket trim", None, 0.55, (0.08, 0.055, 0.075, 1))
    zip_mat = base.material("Jacket zipper", None, 0.32, (0.58, 0.6, 0.68, 1))
    paint(obj, trim, lambda c: c.z <= 0.88 or c.z >= 1.12 or abs(c.x) > 0.44)
    paint(obj, trim, lambda c: c.y > 0.12 and 0.94 < c.z < 1.13 and abs(c.x) < 0.13)
    paint(obj, zip_mat, lambda c: abs(c.x) < 0.016 and c.y > 0.12 and 0.86 < c.z < 1.13)
    return obj


def build_cardigan(mat_main):
    torso = copy_skin(
        "cardigan_torso",
        lambda p: 0.69 <= p.z <= 1.16 and abs(p.x) < 0.20,
        0.020,
    )
    weight_torso(torso)
    hem = band("cardigan_hem", 0.685, 0.735, 0.152, 0.112, segments=40)
    weight_torso(hem)
    parts = [torso, hem]
    for side in (-1, 1):
        parts.append(copy_skin(
            f"cardigan_sleeve_{side}",
            lambda p, s=side: 0.15 <= abs(p.x) <= 0.49 and 0.94 <= p.z <= 1.14 and p.x * s > 0,
            0.016,
        ))
    obj = base.finish(base.join(parts, "top-cardigan"), mat_main, 0.003, 1)
    rib = base.material("Cardigan rib", None, 0.88, (0.12, 0.1, 0.16, 1))
    button = base.material("Cardigan buttons", None, 0.38, (0.78, 0.64, 0.43, 1))
    paint(obj, rib, lambda c: c.z <= 0.76 or abs(c.x) > 0.44)
    paint(obj, button, lambda c: abs(c.x) < 0.018 and 0.91 < c.z < 1.1)
    return obj


def build_jeans(mat_main):
    # Copy the real legs and hips. This cannot leave a thigh ring or short leg.
    shell = copy_skin("jeans_shell", lambda p: 0.060 <= p.z <= 0.98, 0.045)
    waist = band("jeans_waist", 0.805, 0.905, 0.158, 0.132, segments=40)
    gusset = panel("jeans_gusset", (0, 0.015, 0.775), (0.150, 0.150, 0.180), (0, 0, 0), 0.010)
    weight_trousers(gusset)
    obj = base.finish(base.join([shell, waist, gusset], "bottom-jeans"), mat_main, 0.003, 1)
    seam = base.material("Denim seams", None, 0.9, (0.12, 0.12, 0.14, 1))
    paint(obj, seam, lambda c: c.z <= 0.085 or c.z >= 0.82)
    return obj


def build_cargo(mat_main):
    shell = copy_skin("cargo_shell", lambda p: 0.060 <= p.z <= 1.00, 0.020)
    waist = band("cargo_waist", 0.805, 0.915, 0.164, 0.138, segments=40)
    gusset = panel("cargo_gusset", (0, 0.015, 0.775), (0.155, 0.155, 0.185), (0, 0, 0), 0.010)
    weight_trousers(gusset)
    obj = base.finish(base.join([shell, waist, gusset], "bottom-cargo"), mat_main, 0.003, 1)
    seam = base.material("Cargo seams", None, 0.9, (0.12, 0.11, 0.1, 1))
    pocket = base.material("Cargo pockets", None, 0.9, (0.16, 0.15, 0.13, 1))
    paint(obj, seam, lambda c: c.z <= 0.085 or c.z >= 0.82)
    paint(obj, pocket, lambda c: 0.42 < c.z < 0.66 and abs(c.x) > 0.10)
    return obj


def build_slip(mat_main):
    bodice = loft(
        "slip_bodice",
        [
            (0.86, 0.165, 0.125, 0, 0),
            (0.96, 0.178, 0.138, 0, 0),
            (1.06, 0.192, 0.150, 0, 0),
            (1.12, 0.202, 0.160, 0, 0),
            (1.15, 0.172, 0.142, 0, 0),
        ],
        segments=40,
    )
    skirt = loft(
        "slip_skirt",
        [
            (0.42, 0.320, 0.235, 0, 0),
            (0.55, 0.285, 0.212, 0, 0),
            (0.70, 0.245, 0.182, 0, 0),
            (0.82, 0.215, 0.162, 0, 0),
            (0.88, 0.195, 0.142, 0, 0),
        ],
        segments=48,
        caps=False,
    )
    hem = band("slip_hem", 0.415, 0.455, 0.325, 0.240, segments=48)
    waist = band("slip_waist", 0.845, 0.885, 0.200, 0.148, segments=40)
    obj = base.finish(base.join([bodice, skirt, hem, waist], "dress-slip"), mat_main, 0.002, 0)
    trim = base.material("Slip hem", None, 0.45, (0.16, 0.10, 0.14, 1))
    paint(obj, trim, lambda c: c.z <= 0.46 or 0.84 < c.z < 0.89)
    return obj


def build_loafers(mat_main):
    obj = copy_body("loafer_shell", lambda p: p.z <= 0.17, 0.020)
    obj = base.finish(obj, mat_main, 0.003, 1)
    sole = base.material("Loafer sole", None, 0.72, (0.1, 0.08, 0.075, 1))
    gold = base.material("Loafer clasp", None, 0.3, (0.72, 0.55, 0.25, 1))
    paint(obj, sole, lambda c: c.z < 0.045)
    paint(obj, gold, lambda c: 0.1 < c.z < 0.15 and abs(c.x) < 0.055)
    return obj


def build_boots(mat_main):
    # A wide fitted shaft outside the leg, a copied foot, a sole and a cuff.
    parts = [copy_body("boot_foot", lambda p: p.z <= 0.14, 0.030)]
    for side in (-1, 1):
        parts.append(loft(
            f"boot_shaft_{side}",
            [
                (0.08, 0.118, 0.122, side * 0.06, 0),
                (0.18, 0.122, 0.126, side * 0.06, 0),
                (0.28, 0.126, 0.130, side * 0.06, 0),
                (0.36, 0.130, 0.134, side * 0.06, 0),
                (0.42, 0.133, 0.137, side * 0.06, 0),
            ],
            segments=28,
            caps=False,
        ))
        parts.append(band(
            f"boot_cuff_{side}", 0.365, 0.425, 0.137, 0.141, side * 0.06, 0, 28,
        ))
        parts.append(panel(
            f"boot_sole_{side}",
            (side * 0.06, 0.02, 0.022),
            (0.135, 0.285, 0.044),
            (0, 0, 0),
            0.010,
        ))
        parts.append(panel(
            f"boot_heel_{side}",
            (side * 0.06, 0.085, 0.055),
            (0.115, 0.085, 0.070),
            (0, 0, 0),
            0.008,
        ))
        parts.append(panel(
            f"boot_tongue_{side}",
            (side * 0.06, 0.112, 0.245),
            (0.075, 0.012, 0.250),
            (0, 0, 0),
            0.004,
        ))
        for index, z in enumerate((0.15, 0.22, 0.29, 0.36)):
            parts.append(panel(
                f"boot_lace_{side}_{index}",
                (side * 0.06, 0.120, z),
                (0.070, 0.006, 0.008),
                (0, side * 0.35, 0),
                0.002,
            ))
    obj = base.finish(base.join(parts, "shoes-boots"), mat_main, 0.003, 1)
    sole = base.material("Boot sole", None, 0.78, (0.08, 0.07, 0.065, 1))
    lace = base.material("Boot laces", None, 0.62, (0.72, 0.64, 0.55, 1))
    cuff = base.material("Boot cuff", None, 0.5, (0.10, 0.08, 0.075, 1))
    paint(obj, sole, lambda c: c.z < 0.055)
    paint(obj, cuff, lambda c: c.z > 0.36)
    paint(obj, lace, lambda c: c.y > 0.105 and 0.10 < c.z < 0.36 and abs(c.x) < 0.10)
    return obj


def clean_weights(obj, allowed, fallback):
    """Keep the copied body weights that belong to this garment, then normalize."""
    names = {group.index: group.name for group in obj.vertex_groups}
    for vertex in obj.data.vertices:
        entries = [
            (group.group, group.weight)
            for group in vertex.groups
            if names.get(group.group) in allowed and group.weight > 0.0001
        ]
        for group in list(vertex.groups):
            obj.vertex_groups[group.group].remove([vertex.index])
        if not entries:
            entries = [(fallback(vertex.co).index, 1.0)]
        total = sum(weight for _, weight in entries) or 1.0
        for index, weight in entries:
            obj.vertex_groups[index].add([vertex.index], weight / total, "REPLACE")


def weight_trousers(obj):
    allowed = {
        "J_Bip_C_Hips",
        "J_Bip_L_UpperLeg", "J_Bip_R_UpperLeg",
        "J_Bip_L_LowerLeg", "J_Bip_R_LowerLeg",
        "J_Bip_L_Foot", "J_Bip_R_Foot",
    }
    groups = {name: obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name) for name in allowed}
    def fallback(co):
        side = "L" if co.x < 0 else "R"
        if co.z > 0.82:
            return groups["J_Bip_C_Hips"]
        if co.z > 0.52:
            return groups[f"J_Bip_{side}_UpperLeg"]
        if co.z > 0.22:
            return groups[f"J_Bip_{side}_LowerLeg"]
        return groups[f"J_Bip_{side}_Foot"]
    clean_weights(obj, allowed, fallback)


def weight_torso(obj):
    allowed = {"J_Bip_C_Hips", "J_Bip_C_Spine", "J_Bip_C_UpperChest"}
    groups = {name: obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name) for name in allowed}
    def fallback(co):
        if co.z < 0.90:
            return groups["J_Bip_C_Hips"]
        if co.z < 1.04:
            return groups["J_Bip_C_Spine"]
        return groups["J_Bip_C_UpperChest"]
    clean_weights(obj, allowed, fallback)


def weight_slip(obj):
    """Keep the skirt on the hips so the hem does not follow the knees."""
    hips = obj.vertex_groups.get("J_Bip_C_Hips") or obj.vertex_groups.new(name="J_Bip_C_Hips")
    chest = obj.vertex_groups.get("J_Bip_C_UpperChest") or obj.vertex_groups.new(name="J_Bip_C_UpperChest")
    for vertex in obj.data.vertices:
        target = hips if vertex.co.z < 0.90 else chest
        for group in obj.vertex_groups:
            group.remove([vertex.index])
        target.add([vertex.index], 1.0, "REPLACE")


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    base.import_body()
    materials = {
        "jacket": mat("Jacket leather", "fabric-jacket.png", 0.5),
        "jeans": mat("Denim", "fabric-denim.png", 0.9),
        "cardigan": mat("Cardigan knit", "fabric-hoodie.png", 0.9),
        "cargo": base.material("Cargo twill", None, 0.92, (0.16, 0.12, 0.08, 1)),
        "slip": mat("Slip satin", "fabric-dress.png", 0.55),
        "loafers": mat("Loafer leather", "fabric-boots.png", 0.42),
        "boots": base.material("Boot leather", None, 0.48, (0.09, 0.06, 0.05, 1)),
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
        base.skin(obj)
        if slug == "dress-slip":
            weight_slip(obj)
        if slug in ("bottom-jeans", "bottom-cargo"):
            weight_trousers(obj)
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
