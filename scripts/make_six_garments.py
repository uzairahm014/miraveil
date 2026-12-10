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


def flat_lock(name, points, width=0.024, thickness=0.004):
    verts = []
    faces = []
    for i, (x, y, z) in enumerate(points):
        verts.extend([(x - width / 2, y, z), (x + width / 2, y, z)])
        if i:
            a = (i - 1) * 2
            faces.append((a, a + 1, a + 3, a + 2))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    solid = obj.modifiers.new("Solidify", "SOLIDIFY")
    solid.thickness = thickness
    activate(obj)
    bpy.ops.object.modifier_apply(modifier=solid.name)
    return obj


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
        # Body-copy parts already carry the correct weights. Keep them; only
        # skin the new loft and panel vertices that have no weights yet.
        if any(assignment.weight > 0.001 for assignment in vertex.groups):
            continue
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
    pocket = copy_skin("hoodie_pocket", lambda p: 0.85 <= p.z <= 0.98 and abs(p.x) < 0.14 and p.y > 0.04, 0.024)
    pocket_edge = box("hoodie_pocket_opening", (0, 0.172, 0.972), (0.1, 0.006, 0.009), 0.003)
    pocket_seams = [
        strand("hoodie_pocket_seam_left", [(-0.11, 0.155, 0.972), (-0.115, 0.165, 0.91), (-0.1, 0.16, 0.865)], 0.004),
        strand("hoodie_pocket_seam_right", [(0.11, 0.155, 0.972), (0.115, 0.165, 0.91), (0.1, 0.16, 0.865)], 0.004),
        strand("hoodie_pocket_seam_bottom", [(-0.1, 0.16, 0.865), (0, 0.17, 0.852), (0.1, 0.16, 0.865)], 0.004),
    ]
    band = copy_skin("hoodie_hem_band", lambda p: 0.83 <= p.z <= 0.89 and abs(p.x) < 0.18, 0.006)
    under = copy_skin("hoodie_under", lambda p: 0.88 <= p.z <= 1.13 and abs(p.x) < 0.55, 0.002, TOPS_INDEX)
    fit_to_body(under)
    parts = [torso, under, pocket, pocket_edge, band] + pocket_seams + sleeves + [hood]
    for i in range(9):
        x = -0.14 + i * 0.035
        parts.append(box(f"hoodie_rib_{i}", (x, 0.163, 0.86), (0.005, 0.008, 0.055), 0.002))
    for side in (-1, 1):
        wrist = copy_skin(f"hoodie_cuff_{side}", lambda p, s=side: 0.44 <= abs(p.x) <= 0.53 and 0.95 <= p.z <= 1.05 and p.x * s > 0, 0.012)
        parts.append(wrist)
        for i in range(6):
            angle = (i / 6) * math.pi * 2
            parts.append(box(f"hoodie_cuff_rib_{side}_{i}", (side * 0.49 + 0.05 * math.cos(angle), 0.05 * math.sin(angle), 1.0), (0.004, 0.004, 0.035), 0.001))
    obj = finish(join(parts, "top-hoodie"), mat, 0.003, 1)
    patch = box("hoodie_patch", (0, 0.168, 0.925), (0.19, 0.008, 0.095), 0.008)
    patch.data.materials.append(mat)
    obj = join([obj, patch], "top-hoodie")
    add_surface_material(obj, material("Hoodie pocket shadow", None, 0.9, (0.08, 0.09, 0.13, 1)), lambda c: c.z > 0.968 and c.y > 0.16 and abs(c.x) < 0.1)
    return obj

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
    parts = []
    for side in (-1, 1):
        x = side * 0.04
        parts.append(box(f"sneaker_sole_{side}", (x, 0.02, 0.018), (0.09, 0.235, 0.03), 0.012))
        parts.append(sphere(f"sneaker_toe_{side}", (x, 0.16, 0.065), (0.085, 0.08, 0.055)))
        parts.append(box(f"sneaker_toe_cap_{side}", (x, 0.135, 0.09), (0.078, 0.055, 0.035), 0.012))
        parts.append(box(f"sneaker_heel_{side}", (x, -0.09, 0.07), (0.082, 0.06, 0.09), 0.014))
        parts.append(box(f"sneaker_tongue_{side}", (x, 0.17, 0.17), (0.045, 0.012, 0.08), 0.006))
        parts.append(torus(f"sneaker_collar_{side}", 0.05, 0.016, (x, -0.005, 0.225), segments=24, minor_segments=6))
        parts.append(box(f"sneaker_toe_seam_{side}", (x, 0.095, 0.11), (0.075, 0.005, 0.006), 0.002))
        for i in range(4):
            parts.append(box(f"sneaker_lace_{side}_{i}", (x, 0.18, 0.135 + i * 0.022), (0.034, 0.005, 0.005), 0.002))
    obj = finish(join(parts, "shoes-sneakers"), mat, 0.003, 1)
    sole = material("Sneaker sole", None, 0.65, (0.9, 0.9, 0.87, 1))
    obj.data.materials.append(sole)
    for poly in obj.data.polygons:
        if poly.center.z < 0.06:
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
        z = 1.28 - 0.34 * t
        width = 0.15 + 0.02 * math.sin(math.pi * t)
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
    for i in range(6):
        x = -0.12 + i * 0.043
        parts.append(flat_lock(f"hair_fringe_{i}", [(x, 0.07, 1.365), (x + 0.03, 0.135, 1.33), (x + 0.055, 0.145, 1.285)], 0.026, 0.004))
    for side in (-1, 1):
        parts.append(flat_lock(f"hair_side_{side}", [(side * 0.13, 0.1, 1.31), (side * 0.15, 0.15, 1.2), (side * 0.14, 0.15, 1.04), (side * 0.12, 0.13, 0.94)], 0.035, 0.004))
    return finish(join(parts, "hair-long"), mat, 0.002, 1)

def build_blanket():
    # A shaped duvet cover for the lying body. It is narrow at the chest,
    # widest at the hips, then tapers past the feet.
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
    chest = box("blanket_chest_layer", (0, -1.08, 0.32), (0.4, 0.36, 0.018), 0.02)
    creases = []
    for side in (-1, 1):
        creases.append(strand(f"blanket_crease_{side}", [(side * 0.055, -1.12, 0.30), (side * 0.07, -0.6, 0.30), (side * 0.05, 0.1, 0.30), (side * 0.03, 0.46, 0.29)], 0.005))
    obj = join([obj, fold, chest] + creases, "sleep-blanket")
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

def add_surface_material(obj, material, predicate):
    obj.data.materials.append(material)
    index = len(obj.data.materials) - 1
    for poly in obj.data.polygons:
        if predicate(poly.center):
            poly.material_index = index


def build_jacket(mat):
    torso = copy_skin("jacket_torso", lambda p: 0.86 <= p.z <= 1.16 and abs(p.x) < 0.19, 0.012)
    sleeves = []
    for side in (-1, 1):
        sleeves.append(copy_skin(f"jacket_sleeve_{side}", lambda p, s=side: 0.18 <= abs(p.x) <= 0.52 and 0.96 <= p.z <= 1.14 and p.x * s > 0, 0.012))
    collar = torus("jacket_collar", 0.08, 0.015, (0, 0, 1.16), segments=32)
    zip_strip = box("jacket_zip", (0, 0.145, 1.01), (0.008, 0.01, 0.25), 0.002)
    hem = copy_skin("jacket_hem", lambda p: 0.85 <= p.z <= 0.9 and abs(p.x) < 0.19, 0.012)
    chest = copy_skin("jacket_chest", lambda p: 0.86 <= p.z <= 1.16 and abs(p.x) < 0.19, 0.004, TOPS_INDEX)
    pull = box("jacket_zip_pull", (0, 0.15, 1.15), (0.012, 0.006, 0.02), 0.003)
    parts = [torso, chest, collar, zip_strip, pull, hem] + sleeves
    for side in (-1, 1):
        parts.append(box(f"jacket_lapel_{side}", (side * 0.045, 0.145, 1.13), (0.045, 0.008, 0.08), 0.006))
    obj = finish(join(parts, "top-jacket"), mat, 0.003, 1)
    plate = box("jacket_front_plate", (0, 0.205, 1.01), (0.17, 0.012, 0.28), 0.014)
    plate.data.materials.append(material("Jacket front", None, 0.55, (0.18, 0.14, 0.12, 1)))
    zip_plate = box("jacket_zip_plate", (0, 0.216, 1.01), (0.012, 0.006, 0.28), 0.002)
    zip_plate.data.materials.append(material("Jacket zip", None, 0.3, (0.6, 0.62, 0.68, 1)))
    obj = join([obj, plate, zip_plate], "top-jacket")
    return obj


def build_dress(mat):
    add_collision()
    bodice = copy_skin("dress_bodice", lambda p: 0.86 <= p.z <= 1.16 and abs(p.x) < 0.18, 0.01)
    under = copy_skin("dress_under", lambda p: 0.86 <= p.z <= 1.16 and abs(p.x) < 0.2, 0.004, TOPS_INDEX)
    skirt = cloth_panel("dress_skirt", 14, 56, 0.88, 0.56, 0.18, 0.27, 0.012, 50)
    parts = [bodice, under, skirt, torus("dress_neck", 0.075, 0.012, (0, 0, 1.16), segments=32)]
    for side in (-1, 1):
        parts.append(copy_skin(f"dress_sleeve_{side}", lambda p, s=side: 0.18 <= abs(p.x) <= 0.33 and 1.02 <= p.z <= 1.14 and p.x * s > 0, 0.01))
    return finish(join(parts, "dress"), mat, 0.003, 1)


def build_boots(mat):
    parts = []
    for side in (-1, 1):
        foot = copy_skin(f"boot_foot_{side}", lambda p, s=side: p.z <= 0.17 and p.x * s > 0, 0.008)
        shaft = copy_skin(f"boot_shaft_{side}", lambda p, s=side: 0.14 <= p.z <= 0.52 and abs(p.x) < 0.2 and p.x * s > 0, 0.02)
        sole = box(f"boot_sole_{side}", (side * 0.04, 0.03, 0.012), (0.12, 0.27, 0.045), 0.014)
        cuff = torus(f"boot_cuff_{side}", 0.075, 0.014, (side * 0.04, 0, 0.52), segments=24, minor_segments=6)
        parts += [foot, shaft, sole, cuff]
        for i in range(5):
            z = 0.2 + i * 0.06
            parts.append(box(f"boot_lace_{side}_{i}", (side * 0.04, 0.17, z), (0.07, 0.006, 0.009), 0.002))
            for ex in (-0.035, 0.035):
                parts.append(torus(f"boot_eye_{side}_{i}_{ex}", 0.008, 0.003, (side * 0.04 + ex, 0.175, z), (math.pi / 2, 0, 0), 12, 5))
    obj = finish(join(parts, "shoes-boots"), mat, 0.003, 1)
    lace_mat = material("Boot laces", None, 0.5, (0.72, 0.72, 0.76, 1))
    laces = []
    for side in (-1, 1):
        for i in range(5):
            lace = box(f"boot_lace_light_{side}_{i}", (side * 0.04, 0.178, 0.2 + i * 0.06), (0.07, 0.005, 0.007), 0.002)
            lace.data.materials.append(lace_mat)
            laces.append(lace)
    obj = join([obj] + laces, "shoes-boots")
    add_surface_material(obj, material("Boot sole", None, 0.75, (0.12, 0.12, 0.14, 1)), lambda c: c.z < 0.04)
    return obj


def build_bob(mat):
    add_collision()
    cap = copy_skin("bob_cap", lambda p: p.z >= 1.23 and p.y < 0.03, 0.006)
    back = copy_skin("bob_back", lambda p: 1.17 <= p.z <= 1.27 and p.y < -0.02 and abs(p.x) < 0.17, 0.008)
    parts = [cap, back, sphere("bob_crown", (0, 0, 1.35), (0.12, 0.12, 0.1))]
    for side in (-1, 1):
        parts.append(copy_skin(f"bob_side_{side}", lambda p, s=side: 1.14 <= p.z <= 1.26 and p.x * s > 0.08 and p.x * s < 0.17 and abs(p.y) < 0.08, 0.01))
    for i in range(5):
        x = -0.1 + i * 0.045
        parts.append(flat_lock(f"bob_fringe_{i}", [(x, 0.09, 1.335), (x + 0.025, 0.145, 1.315), (x + 0.045, 0.15, 1.275)], 0.028, 0.004))
    for side in (-1, 1):
        parts.append(flat_lock(f"bob_side_{side}", [(side * 0.135, 0.1, 1.3), (side * 0.15, 0.14, 1.22), (side * 0.15, 0.14, 1.14)], 0.028, 0.004))
    return finish(join(parts, "hair-bob"), mat, 0.002, 1)


def build_twin(mat):
    add_collision()
    cap = copy_skin("twin_cap", lambda p: p.z >= 1.23 and p.y < 0.03, 0.006)
    parts = [cap, sphere("twin_crown", (0, 0, 1.35), (0.12, 0.12, 0.1))]
    for side in (-1, 1):
        parts.append(torus(f"twin_tie_{side}", 0.03, 0.014, (side * 0.135, 0.0, 1.29), (0, math.pi / 2, 0), 20, 6))
        parts.append(sphere(f"twin_bow_{side}", (side * 0.15, 0.02, 1.29), (0.034, 0.018, 0.025)))
        for i in range(2):
            parts.append(strand(f"twin_tail_{side}_{i}", [(side * (0.15 + i * 0.028), 0.0, 1.28), (side * (0.17 + i * 0.03), -0.02, 1.06), (side * (0.16 + i * 0.03), -0.03, 0.88)], 0.02))
    for i in range(5):
        x = -0.1 + i * 0.045
        parts.append(flat_lock(f"twin_fringe_{i}", [(x, 0.09, 1.335), (x + 0.025, 0.145, 1.315), (x + 0.045, 0.15, 1.275)], 0.028, 0.004))
    return finish(join(parts, "hair-twin"), mat, 0.002, 1)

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
        "jacket": material("Jacket leather", None, 0.55, (0.18, 0.14, 0.12, 1)),
        "dress": material("Dress fabric", image("fabric-dress.png"), 0.8),
        "boots": material("Boot leather", None, 0.45, (0.16, 0.13, 0.14, 1)),
    }
    builders = [
        ("top-tee", lambda: build_tee(mats["tee"])),
        ("top-hoodie", lambda: build_hoodie(mats["hoodie"])),
        ("bottom-jeans", lambda: build_jeans(mats["jeans"])),
        ("bottom-skirt", lambda: build_skirt(mats["skirt"])),
        ("shoes-sneakers", lambda: build_sneakers(mats["sneakers"])),
        ("hair-long", lambda: build_hair(mats["hair"])),
        ("top-jacket", lambda: build_jacket(mats["jacket"])),
        ("dress", lambda: build_dress(mats["dress"])),
        ("shoes-boots", lambda: build_boots(mats["boots"])),
        ("hair-bob", lambda: build_bob(mats["hair"])),
        ("hair-twin", lambda: build_twin(mats["hair"])),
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
