import bpy, bmesh, math, os, json
from mathutils.kdtree import KDTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "models", "garments")
TEX = os.path.join(OUT, "textures")
BODY = FACE = ARMATURE = None
SKIN_INDEX = 0
TOPS_INDEX = 0


def activate(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def import_body():
    global BODY, FACE, ARMATURE, SKIN_INDEX, TOPS_INDEX
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "public", "models", "Vivi.vrm"))
    BODY = bpy.data.objects["Body"]
    FACE = bpy.data.objects.get("Face")
    ARMATURE = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    ARMATURE.data.pose_position = "REST"
    SKIN_INDEX = next(i for i, m in enumerate(BODY.data.materials) if "Body_00_SKIN" in m.name)
    TOPS_INDEX = next(i for i, m in enumerate(BODY.data.materials) if "Tops_01_CLOTH" in m.name)
    for obj in (BODY, FACE):
        if obj:
            obj.hide_render = True
            obj.hide_set(True)


def material(name, image, roughness=0.8, color=(1, 1, 1, 1)):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Base Color"].default_value = color
    if image:
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = image
        links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def image(name):
    return bpy.data.images.load(os.path.join(TEX, name), check_existing=True)


def copy_skin(name, predicate, offset=0.005, material_index=None):
    selected = [p for p in BODY.data.polygons if p.material_index == (SKIN_INDEX if material_index is None else material_index) and predicate(p.center)]
    vmap = {}
    verts = []
    faces = []
    for poly in selected:
        face = []
        for index in poly.vertices:
            if index not in vmap:
                vmap[index] = len(verts)
                verts.append(BODY.data.vertices[index].co.copy())
            face.append(vmap[index])
        faces.append(face)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    uv_src = BODY.data.uv_layers.active
    if uv_src:
        uv_dst = mesh.uv_layers.new()
        for new_poly, old_poly in zip(mesh.polygons, selected):
            for new_loop, old_loop in zip(new_poly.loop_indices, old_poly.loop_indices):
                uv_dst.data[new_loop].uv = uv_src.data[old_loop].uv
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    groups = {}
    for group in BODY.vertex_groups:
        groups[group.index] = obj.vertex_groups.new(name=group.name)
    for new_index, old_index in vmap.items():
        for assignment in BODY.data.vertices[old_index].groups:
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


def torus(name, major, minor, loc, rot=(0, 0, 0), segments=32, minor_segments=8):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=segments, minor_segments=minor_segments, location=loc, rotation=rot)
    obj = bpy.context.object
    obj.name = name
    return obj


def cylinder(name, loc, radius, depth):
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=radius, depth=depth, location=loc)
    obj = bpy.context.object
    obj.name = name
    return obj


def box(name, loc, size, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj


def sphere(name, loc, scale):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=14, radius=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return obj


def half_dome(name, loc, scale):
    obj = sphere(name, loc, scale)
    activate(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    bm = bmesh.from_edit_mesh(obj.data)
    for v in list(bm.verts):
        if v.co.z < -0.01:
            bm.verts.remove(v)
    bmesh.update_edit_mesh(obj.data)
    bpy.ops.object.mode_set(mode="OBJECT")
    return obj


def strand(name, points, radius=0.012):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = 3
    spline = curve.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for point, co in zip(spline.bezier_points, points):
        point.co = co
        point.handle_left_type = "AUTO"
        point.handle_right_type = "AUTO"
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    activate(obj)
    bpy.ops.object.convert(target="MESH")
    return bpy.context.object


def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    obj = bpy.context.object
    obj.name = name
    return obj


def finish(obj, mat, bevel=0.003, subsurf=1):
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    activate(obj)
    if bevel:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    if subsurf:
        mod = obj.modifiers.new("Subsurf", "SUBSURF")
        mod.levels = subsurf
        mod.render_levels = subsurf
        bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.shade_smooth()
    return obj


def skin(obj):
    targets = [t for t in (BODY, FACE) if t]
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
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = ARMATURE
    obj.parent = ARMATURE
    obj.matrix_parent_inverse = ARMATURE.matrix_world.inverted()


def export_asset(obj, slug, manifest):
    activate(obj)
    ARMATURE.select_set(True)
    obj.name = slug
    obj.data.name = slug
    path = os.path.join(OUT, f"{slug}.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_texcoords=True, export_normals=True, export_materials="EXPORT", export_image_format="AUTO")
    manifest[slug] = {"name": slug, "file": f"/models/garments/{slug}.glb", "polygons": len(obj.data.polygons), "vertices": len(obj.data.vertices), "bytes": os.path.getsize(path)}
    print(f"EXPORTED {slug}: {len(obj.data.polygons)} polygons, {os.path.getsize(path)} bytes")


def fit_to_body(obj):
    mod = obj.modifiers.new("Fit", "SHRINKWRAP")
    mod.target = BODY
    mod.wrap_method = "NEAREST_SURFACEPOINT"
    mod.offset = 0.002
    activate(obj)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def add_collision():
    mod = next((m for m in BODY.modifiers if m.type == "COLLISION"), None)
    if mod is None:
        mod = BODY.modifiers.new("Collision", "COLLISION")
    mod.settings.thickness_outer = 0.008
    mod.settings.cloth_friction = 5


def cloth_panel(name, rings, segments, z0, z1, r0, r1, pleat=0.0, frames=45):
    verts = []
    faces = []
    for i in range(rings):
        t = i / (rings - 1)
        z = z0 + (z1 - z0) * t
        r = r0 + (r1 - r0) * t
        for j in range(segments):
            a = 2 * math.pi * j / segments
            rr = r + pleat * math.sin(a * 14) * t
            verts.append((rr * math.cos(a), rr * math.sin(a), z))
    for i in range(rings - 1):
        for j in range(segments):
            a = i * segments + j
            b = i * segments + (j + 1) % segments
            c = (i + 1) * segments + (j + 1) % segments
            d = (i + 1) * segments + j
            faces.append((a, b, c, d))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    group = obj.vertex_groups.new(name="pin")
    group.add(list(range(segments)), 1.0, "REPLACE")
    mod = obj.modifiers.new("Cloth", "CLOTH")
    mod.settings.quality = 6
    mod.settings.mass = 0.3
    mod.settings.vertex_group_mass = "pin"
    mod.settings.pin_stiffness = 1.0
    activate(obj)
    bpy.context.scene.frame_start = 1
    bpy.context.scene.frame_end = frames
    for frame in range(1, frames + 1):
        bpy.context.scene.frame_set(frame)
    bpy.context.scene.frame_set(frames)
    bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.vertex_groups.remove(obj.vertex_groups["pin"])
    return obj


def build_tee(mat):
    torso = copy_skin("tee_torso", lambda p: 0.88 <= p.z <= 1.13 and abs(p.x) < 0.18, 0.01)
    sleeves = []
    for side in (-1, 1):
        sleeves.append(copy_skin(f"tee_sleeve_{side}", lambda p, s=side: 0.18 <= abs(p.x) <= 0.32 and 0.95 <= p.z <= 1.13 and p.x * s > 0, 0.01))
    under = copy_skin("tee_under", lambda p: 0.88 <= p.z <= 1.13 and abs(p.x) < 0.55, 0.002, TOPS_INDEX)
    fit_to_body(under)
    parts = [torso, under] + sleeves
    parts.append(torus("tee_collar", 0.07, 0.012, (0, 0, 1.13), segments=32))
    for side in (-1, 1):
        parts.append(torus(f"tee_cuff_{side}", 0.06, 0.012, (side * 0.32, 0, 1.09), (0, math.pi / 2, 0), 24, 6))
    parts.append(torus("tee_hem", 0.16, 0.012, (0, 0, 0.88), segments=40))
    return finish(join(parts, "top-tee"), mat, 0.003, 1)


def build_hoodie(mat):
    torso = copy_skin("hoodie_torso", lambda p: 0.88 <= p.z <= 1.13 and abs(p.x) < 0.18, 0.01)
    sleeves = []
    for side in (-1, 1):
        sleeves.append(copy_skin(f"hoodie_sleeve_{side}", lambda p, s=side: 0.18 <= abs(p.x) <= 0.5 and 0.96 <= p.z <= 1.13 and p.x * s > 0, 0.008))
    hood = half_dome("hoodie_hood", (0, -0.09, 1.12), (0.17, 0.14, 0.15))
    pocket = copy_skin("hoodie_pocket", lambda p: 0.84 <= p.z <= 0.98 and abs(p.x) < 0.15 and p.y > 0.04, 0.018)
    lip = box("hoodie_pocket_lip", (0, 0.165, 0.965), (0.012, 0.008, 0.02), 0.004)
    under = copy_skin("hoodie_under", lambda p: 0.88 <= p.z <= 1.13 and abs(p.x) < 0.55, 0.002, TOPS_INDEX)
    fit_to_body(under)
    parts = [torso, under, pocket, lip] + sleeves + [hood]
    for i in range(7):
        x = -0.12 + i * 0.04
        parts.append(box(f"hoodie_rib_{i}", (x, 0.155, 0.885), (0.004, 0.006, 0.03), 0.002))
    return finish(join(parts, "top-hoodie"), mat, 0.003, 1)


def build_jeans(mat):
    legs = copy_skin("jeans_legs", lambda p: 0.24 <= p.z <= 0.88 and abs(p.x) < 0.2, 0.02)
    under = copy_skin("jeans_under", lambda p: 0.78 <= p.z <= 0.88 and abs(p.x) < 0.2, 0.002, TOPS_INDEX)
    fit_to_body(under)
    parts = [legs, under, torus("jeans_waist", 0.17, 0.018, (0, 0, 0.88), segments=40), box("jeans_fly", (0, 0.14, 0.76), (0.008, 0.012, 0.24), 0.002)]
    for side in (-1, 1):
        parts.append(torus(f"jeans_ankle_{side}", 0.07, 0.01, (side * 0.04, 0, 0.24), segments=24, minor_segments=6))
        parts.append(box(f"jeans_seam_{side}", (side * 0.075, -0.05, 0.45), (0.006, 0.008, 0.7), 0.001))
    return finish(join(parts, "bottom-jeans"), mat, 0.003, 1)


def build_skirt(mat):
    add_collision()
    skirt = cloth_panel("skirt_cloth", 14, 56, 0.88, 0.5, 0.18, 0.3, 0.012, 50)
    parts = [skirt, torus("skirt_waist", 0.18, 0.018, (0, 0, 0.88), segments=48)]
    return finish(join(parts, "bottom-skirt"), mat, 0.002, 1)


def build_sneakers(mat):
    feet = copy_skin("sneaker_feet", lambda p: p.z <= 0.16, 0.005)
    parts = [feet]
    for side in (-1, 1):
        parts.append(box(f"sneaker_sole_{side}", (side * 0.04, 0.03, 0.005), (0.125, 0.28, 0.05), 0.012))
        parts.append(box(f"sneaker_toe_{side}", (side * 0.04, 0.16, 0.065), (0.115, 0.09, 0.07), 0.025))
        parts.append(box(f"sneaker_heel_{side}", (side * 0.04, -0.11, 0.075), (0.11, 0.08, 0.11), 0.022))
        parts.append(torus(f"sneaker_collar_{side}", 0.055, 0.012, (side * 0.04, -0.01, 0.245), segments=24, minor_segments=6))
    obj = finish(join(parts, "shoes-sneakers"), mat, 0.003, 1)
    sole = material("Sneaker sole", None, 0.7, (0.18, 0.2, 0.24, 1))
    obj.data.materials.append(sole)
    for poly in obj.data.polygons:
        if poly.center.z < 0.055:
            poly.material_index = 1
    return obj


def build_hair(mat):
    add_collision()
    scalp = copy_skin("hair_scalp", lambda p: p.z >= 1.22 and p.y < 0.02, 0.004)
    crown = sphere("hair_crown", (0, 0, 1.345), (0.115, 0.115, 0.09))
    # One long back sheet from the crown to mid-back.
    rows, cols = 7, 9
    verts = []
    faces = []
    for i in range(rows):
        t = i / (rows - 1)
        z = 1.28 - 0.40 * t
        width = 0.13 + 0.04 * math.sin(math.pi * t)
        for j in range(cols):
            u = j / (cols - 1)
            x = -width + 2 * width * u
            y = -0.10 - 0.04 * t + 0.02 * math.sin(u * math.pi)
            verts.append((x, y, z))
    for i in range(rows - 1):
        for j in range(cols - 1):
            a = i * cols + j
            faces.append((a, a + 1, a + cols + 1, a + cols))
    mesh = bpy.data.meshes.new("hair_back")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    back = bpy.data.objects.new("hair_back", mesh)
    bpy.context.collection.objects.link(back)
    solid = back.modifiers.new("Solidify", "SOLIDIFY")
    solid.thickness = 0.012
    activate(back)
    bpy.ops.object.modifier_apply(modifier=solid.name)
    parts = [scalp, crown, back]
    return finish(join(parts, "hair-long"), mat, 0.002, 1)

def build_blanket():
    # A shaped cover based on the lying body: narrow at the chest, wide at
    # the hips, narrow at the ankles, then a little past the feet.
    rows, cols = 28, 18
    keys = [(0.0, 0.14), (0.1, 0.17), (0.3, 0.19), (0.55, 0.2), (0.8, 0.19), (1.0, 0.16)]
    def width_at(t):
        for i in range(len(keys) - 1):
            a, b = keys[i], keys[i + 1]
            if a[0] <= t <= b[0]:
                u = (t - a[0]) / (b[0] - a[0])
                return a[1] + (b[1] - a[1]) * u
        return keys[-1][1]
    verts = []
    faces = []
    for i in range(rows):
        t = i / (rows - 1)
        y = -1.28 + 1.78 * t
        width = width_at(t) + 0.02
        for j in range(cols):
            u = j / (cols - 1)
            x = -width + 2 * width * u
            z = 0.25 + 0.075 * (1 - (x / width) ** 2) - 0.018 * math.exp(-((x / 0.04) ** 2))
            z += 0.006 * math.sin(t * 7 + u * 2)
            verts.append((x, y, z))
    for i in range(rows - 1):
        for j in range(cols - 1):
            a = i * cols + j
            faces.append((a, a + 1, a + cols + 1, a + cols))
    mesh = bpy.data.meshes.new("sleep-blanket")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new("sleep-blanket", mesh)
    bpy.context.collection.objects.link(obj)
    solid = obj.modifiers.new("Solidify", "SOLIDIFY")
    solid.thickness = 0.014
    activate(obj)
    bpy.ops.object.modifier_apply(modifier=solid.name)
    fold = box("blanket_fold", (0, -1.24, 0.315), (0.44, 0.14, 0.045), 0.018)
    crease = strand("blanket_crease", [(0, -1.2, 0.245), (0, -0.4, 0.238), (0, 0.3, 0.235), (0, 0.48, 0.235)], 0.005)
    obj = join([obj, fold, crease], "sleep-blanket")
    mat = material("Sleep blanket", None, 0.95, (0.42, 0.28, 0.55, 1))
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    path = os.path.join(OUT, "sleep-blanket.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True)
    print("EXPORTED sleep-blanket", len(obj.data.polygons), os.path.getsize(path))

def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    import_body()
    manifest = {}
    mats = {
        "tee": material("Tee", image("fabric-tee.png"), 0.85),
        "hoodie": material("Hoodie", image("fabric-hoodie.png"), 0.9),
        "jeans": material("Denim", image("fabric-denim.png"), 0.9),
        "skirt": material("Skirt", image("fabric-skirt.png"), 0.8),
        "sneakers": material("Sneakers", image("fabric-sneakers.png"), 0.7),
        "hair": material("Hair", None, 0.55, (0.20, 0.12, 0.10, 1)),
    }
    builders = [
        ("top-tee", lambda: build_tee(mats["tee"])),
        ("top-hoodie", lambda: build_hoodie(mats["hoodie"])),
        ("bottom-jeans", lambda: build_jeans(mats["jeans"])),
        ("bottom-skirt", lambda: build_skirt(mats["skirt"])),
        ("shoes-sneakers", lambda: build_sneakers(mats["sneakers"])),
        ("hair-long", lambda: build_hair(mats["hair"])),
    ]
    for slug, builder in builders:
        obj = builder()
        skin(obj)
        export_asset(obj, slug, manifest)
        bpy.data.objects.remove(obj, do_unlink=True)
    build_blanket()
    old_path = os.path.join(OUT, "manifest.json")
    old = json.load(open(old_path, encoding="utf-8")) if os.path.exists(old_path) else []
    by_name = {item["name"]: item for item in old}
    by_name.update(manifest)
    with open(old_path, "w", encoding="utf-8") as handle:
        json.dump(list(by_name.values()), handle, indent=2)
    print("DONE", json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main()
