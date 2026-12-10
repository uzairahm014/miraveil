"""Rebuild the jacket and lace boots, then add four body-copy outfits.

Run:
  "/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python scripts/make_deluxe_garments.py

Every garment starts from Vivi's body surface, so the weights come from the
body that will wear it. The jacket and boots use the same method. Secondary
materials are painted on copied surface faces; no floating boxes are added.
"""

import bpy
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


def underlayer(name, z0, z1, offset=0.004):
    """Copy the original top surface to close holes under a new garment."""
    layer = base.copy_skin(name, lambda p: z0 <= p.z <= z1 and abs(p.x) < 0.2, offset, base.TOPS_INDEX)
    base.fit_to_body(layer)
    return layer


def build_jacket(mat_main):
    # A cropped, close jacket. Everything is a copy of the body surface:
    # torso, both sleeves, the neckband, the hem and the wrists.
    torso = solidify_copy("jacket_torso", lambda p: 0.84 <= p.z <= 1.15 and abs(p.x) < 0.19, 0.014)
    parts = [torso, underlayer("jacket_under", 0.84, 1.15)]
    for side in (-1, 1):
        parts.append(solidify_copy(
            f"jacket_sleeve_{side}",
            lambda p, s=side: 0.18 <= abs(p.x) <= 0.44 and 0.96 <= p.z <= 1.14 and p.x * s > 0,
            0.012,
        ))
    parts.append(solidify_copy("jacket_neckband", lambda p: 1.14 <= p.z <= 1.17 and abs(p.x) < 0.085, 0.016))
    parts.append(solidify_copy("jacket_hem", lambda p: 0.84 <= p.z <= 0.885 and abs(p.x) < 0.19, 0.02))
    for side in (-1, 1):
        parts.append(solidify_copy(
            f"jacket_wrist_{side}",
            lambda p, s=side: 0.4 <= abs(p.x) <= 0.44 and 0.96 <= p.z <= 1.05 and p.x * s > 0,
            0.015,
        ))
    obj = base.finish(base.join(parts, "top-jacket"), mat_main, 0.003, 1)
    trim = base.material("Jacket trim", None, 0.55, (0.08, 0.055, 0.075, 1))
    zip_mat = base.material("Jacket zipper", None, 0.32, (0.58, 0.6, 0.68, 1))
    paint(obj, trim, lambda c: c.z <= 0.885 or c.z >= 1.135 or abs(c.x) > 0.43)
    paint(obj, zip_mat, lambda c: c.z > 0.88 and c.y > 0.105 and abs(c.x) < 0.012)
    return obj


def build_cardigan(mat_main):
    # Long soft knit. The closed body copy gives a clean shoulder and arm fit;
    # the lower panel is copied from the hips and kept soft around the body.
    torso = solidify_copy("cardigan_torso", lambda p: 0.79 <= p.z <= 1.15 and abs(p.x) < 0.19, 0.016)
    parts = [torso, underlayer("cardigan_under", 0.79, 1.15)]
    for side in (-1, 1):
        parts.append(solidify_copy(
            f"cardigan_sleeve_{side}",
            lambda p, s=side: 0.18 <= abs(p.x) <= 0.44 and 0.95 <= p.z <= 1.14 and p.x * s > 0,
            0.015,
        ))
    parts.append(solidify_copy("cardigan_hem", lambda p: 0.79 <= p.z <= 0.84 and abs(p.x) < 0.19, 0.022))
    for side in (-1, 1):
        parts.append(solidify_copy(
            f"cardigan_cuff_{side}",
            lambda p, s=side: 0.4 <= abs(p.x) <= 0.44 and 0.96 <= p.z <= 1.04 and p.x * s > 0,
            0.018,
        ))
    obj = base.finish(base.join(parts, "top-cardigan"), mat_main, 0.003, 1)
    rib = base.material("Cardigan rib", None, 0.88, (0.12, 0.1, 0.16, 1))
    paint(obj, rib, lambda c: c.z <= 0.835 or abs(c.x) > 0.45)
    # Two narrow front bands read as the cardigan opening without a floating plate.
    button = base.material("Cardigan buttons", None, 0.38, (0.78, 0.64, 0.43, 1))
    paint(obj, button, lambda c: c.y > 0.135 and abs(c.x) < 0.018 and 0.91 < c.z < 1.1)
    return obj


def build_jeans(mat_main):
    # Replace the old torus waistband, which could pick up hand weights, with
    # a body-copy waistband and cuffs that stay on the hips and ankles.
    lower = solidify_copy("jeans_lower", lambda p: 0.16 <= p.z <= 0.9 and abs(p.x) < 0.2, 0.018)
    parts = [lower, underlayer("jeans_under", 0.78, 0.9)]
    parts.append(solidify_copy("jeans_waist", lambda p: 0.855 <= p.z <= 0.9 and abs(p.x) < 0.2, 0.022))
    for side in (-1, 1):
        parts.append(solidify_copy(
            f"jeans_cuff_{side}",
            lambda p, s=side: 0.16 <= p.z <= 0.205 and abs(p.x) < 0.2 and p.x * s > 0,
            0.02,
        ))
    obj = base.finish(base.join(parts, "bottom-jeans"), mat_main, 0.003, 1)
    seam = base.material("Denim seams", None, 0.9, (0.12, 0.12, 0.14, 1))
    paint(obj, seam, lambda c: c.z <= 0.21 or c.z >= 0.855)
    return obj


def build_cargo(mat_main):
    lower = solidify_copy("cargo_lower", lambda p: 0.16 <= p.z <= 0.9 and abs(p.x) < 0.2, 0.019)
    under = underlayer("cargo_under", 0.78, 0.9)
    # Widen the leg below the knee, keeping the copied weights. This creates a
    # relaxed cargo line instead of a skin-tight legging.
    for vertex in lower.data.vertices:
        if vertex.co.z < 0.58:
            side = 1 if vertex.co.x >= 0 else -1
            centre = side * 0.065
            vertex.co.x = centre + (vertex.co.x - centre) * 1.18
            vertex.co.y *= 1.14
    lower.data.update()
    parts = [lower, under]
    for side in (-1, 1):
        parts.append(solidify_copy(
            f"cargo_cuff_{side}",
            lambda p, s=side: 0.16 <= p.z <= 0.205 and abs(p.x) < 0.2 and p.x * s > 0,
            0.02,
        ))
        parts.append(solidify_copy(
            f"cargo_pocket_{side}",
            lambda p, s=side: 0.52 <= p.z <= 0.69 and 0.09 <= abs(p.x) <= 0.19 and p.x * s > 0 and p.y > -0.09,
            0.03,
        ))
    obj = base.finish(base.join(parts, "bottom-cargo"), mat_main, 0.003, 1)
    seam = base.material("Cargo seams", None, 0.9, (0.12, 0.11, 0.1, 1))
    paint(obj, seam, lambda c: c.z <= 0.21 or (0.52 < c.z < 0.69 and c.y < -0.08))
    return obj


def build_slip(mat_main):
    # A fitted slip with a real skirt. The skirt starts as a body copy, then
    # flares below the hips while keeping the body's copied weights.
    bodice = solidify_copy("slip_bodice", lambda p: 0.86 <= p.z <= 1.15 and abs(p.x) < 0.19, 0.012)
    skirt = solidify_copy("slip_skirt", lambda p: 0.42 <= p.z <= 0.88 and abs(p.x) < 0.2, 0.014)
    under = underlayer("slip_under", 0.42, 1.15, 0.006)
    for vertex in skirt.data.vertices:
        t = max(0.0, min(1.0, (0.8 - vertex.co.z) / 0.38))
        flare = 1.0 + 0.32 * t * t
        vertex.co.x *= flare
        vertex.co.y *= flare
    skirt.data.update()
    parts = [bodice, skirt, under]
    parts.append(solidify_copy("slip_hem", lambda p: 0.42 <= p.z <= 0.47 and abs(p.x) < 0.2, 0.022))
    for side in (-1, 1):
        parts.append(solidify_copy(
            f"slip_strap_{side}",
            lambda p, s=side: 1.1 <= p.z <= 1.18 and 0.05 <= abs(p.x) <= 0.13 and p.x * s > 0 and p.y > -0.02,
            0.012,
        ))
    obj = base.finish(base.join(parts, "dress-slip"), mat_main, 0.002, 1)
    edge = base.material("Slip edge", None, 0.55, (0.5, 0.36, 0.5, 1))
    paint(obj, edge, lambda c: c.z < 0.49 or c.z > 1.13)
    return obj


def build_loafers(mat_main):
    parts = []
    for side in (-1, 1):
        parts.append(solidify_copy(
            f"loafer_foot_{side}",
            lambda p, s=side: p.z <= 0.17 and p.x * s > 0,
            0.018,
        ))
        parts.append(solidify_copy(
            f"loafer_strap_{side}",
            lambda p, s=side: 0.1 <= p.z <= 0.145 and p.x * s > 0,
            0.028,
        ))
        parts.append(solidify_copy(
            f"loafer_sole_{side}",
            lambda p, s=side: p.z <= 0.045 and p.x * s > 0,
            0.03,
        ))
    obj = base.finish(base.join(parts, "shoes-loafers"), mat_main, 0.003, 1)
    sole = base.material("Loafer sole", None, 0.72, (0.1, 0.08, 0.075, 1))
    gold = base.material("Loafer clasp", None, 0.3, (0.72, 0.55, 0.25, 1))
    paint(obj, sole, lambda c: c.z < 0.045)
    paint(obj, gold, lambda c: 0.1 < c.z < 0.15 and abs(c.x) < 0.055)
    return obj


def build_boots(mat_main):
    # Tall lace boots: the whole boot is a surface copy, with a real shaft,
    # a sole and fine material bands instead of detached boxes.
    parts = []
    for side in (-1, 1):
        parts.append(solidify_copy(
            f"boot_foot_{side}",
            lambda p, s=side: p.z <= 0.17 and p.x * s > 0,
            0.014,
        ))
        parts.append(solidify_copy(
            f"boot_shaft_{side}",
            lambda p, s=side: 0.15 <= p.z <= 0.5 and abs(p.x) < 0.2 and p.x * s > 0,
            0.016,
        ))
        parts.append(solidify_copy(
            f"boot_cuff_{side}",
            lambda p, s=side: 0.46 <= p.z <= 0.52 and abs(p.x) < 0.2 and p.x * s > 0,
            0.022,
        ))
        for i in range(5):
            z0 = 0.2 + i * 0.055
            parts.append(solidify_copy(
                f"boot_lace_band_{side}_{i}",
                lambda p, s=side, z=z0: z <= p.z <= z + 0.014 and p.x * s > 0 and abs(p.x) < 0.17,
                0.028,
            ))
        parts.append(solidify_copy(
            f"boot_sole_{side}",
            lambda p, s=side: p.z <= 0.045 and p.x * s > 0,
            0.03,
        ))
    obj = base.finish(base.join(parts, "shoes-boots"), mat_main, 0.003, 1)
    sole = base.material("Boot sole", None, 0.78, (0.08, 0.07, 0.065, 1))
    lace = base.material("Boot laces", None, 0.62, (0.62, 0.55, 0.48, 1))
    paint(obj, sole, lambda c: c.z < 0.045)
    paint(obj, lace, lambda c: 0.19 < c.z < 0.48)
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
