"""Render the KALKI Product Book models as seamless website loops (Blender 5.3).

From the project root run blender -b --factory-startup --python-exit-code 1
-P tools/marketing/render_tour.py -- bolt mic stack timer
Then run python tools/marketing/encode_tour.py to package the stills and videos.
"""

import bpy as b, sys, os
from mathutils import Vector
from math import radians as rad, pi, sin, cos

s = b.context.scene
s.render.engine = "CYCLES"
s.cycles.samples = 4
s.render.use_persistent_data = True
s.render.image_settings.compression = 10
s.cycles.use_denoising = True
s.cycles.max_bounces = 4
s.render.film_transparent = True
s.render.resolution_percentage = 100
s.render.image_settings.file_format = "PNG"
s.render.image_settings.color_mode = "RGBA"
s.view_settings.view_transform = "AgX"
s.view_settings.look = "AgX - Medium High Contrast"
s.world.use_nodes = True
s.world.node_tree.nodes.get("Background").inputs[0].default_value = (
    0.49,
    0.58,
    0.77,
    1,
)
s.world.node_tree.nodes.get("Background").inputs[1].default_value = 0.63
M = {}


def mat(n, h, mt=0, r=0.31, glow=0):
    m = b.data.materials.new(n)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    color = tuple((int(h[i : i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)) + (1,)
    p.inputs["Base Color"].default_value = color
    p.inputs["Roughness"].default_value = r
    p.inputs["Metallic"].default_value = mt
    if glow:
        p.inputs["Emission Color"].default_value = color
        p.inputs["Emission Strength"].default_value = glow
    M[n] = m


for t in [
    ("snow", "fff2de", 0.12),
    ("blue", "213957", 0.47),
    ("navy", "121c35", 0.16, 0.23),
    ("glass", "10203a", 0.15, 0.17),
    ("coal", "101626"),
    ("mint", "30dacb", 0.18),
    ("jade", "007980", 0.2),
    ("orange", "ff711d", 0.15),
    ("sun", "ff9a30", 0.1, 0.27, 0.24),
    ("cyan", "49eaff", 0, 0.18, 2.1),
    ("peach", "ff7861", 0.05, 0.4, 0.25),
    ("silver", "95b7d0", 0.58),
    ("light", "ffffff", 0, 0.2, 1),
    ("ice", "b1dfef", 0.22),
]:
    mat(*t)
rig = {}
part = "fixed"


def finish(o, m):
    rig.setdefault(part, []).append(o)
    o.data.materials.append(M[m])
    for f in o.data.polygons:
        f.use_smooth = True
    return o


def block(pos, size, m, bev=0.08):
    b.ops.mesh.primitive_cube_add(size=1, location=pos)
    o = b.context.object
    o.dimensions = size
    b.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bev:
        mod = o.modifiers.new("radius", "BEVEL")
        mod.width = min(bev, min(size) * 0.488)
        mod.segments = 8
        mod.harden_normals = True
    o.modifiers.new("normals", "WEIGHTED_NORMAL")
    return finish(o, m)


def orb(p, d, m):
    b.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=28, location=p, radius=1)
    o = b.context.object
    o.scale = d if type(d) == tuple else (d, d, d)
    return finish(o, m)


def rod(a, z, r, m, bevel=0.02):
    u, v = Vector(a), Vector(z)
    b.ops.mesh.primitive_cylinder_add(
        vertices=80, radius=r, depth=(v - u).length, location=(u + v) / 2
    )
    o = b.context.object
    o.rotation_euler = (v - u).to_track_quat("Z", "Y").to_euler()
    mod = o.modifiers.new("edge", "BEVEL")
    mod.width = bevel
    mod.segments = 5
    o.modifiers.new("normals", "WEIGHTED_NORMAL")
    return finish(o, m)


def arc(points, m, w):
    cu = b.data.curves.new("stroke", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = w
    cu.bevel_resolution = 5
    sp = cu.splines.new("POLY")
    sp.points.add(len(points) - 1)
    for q, p in zip(sp.points, points):
        q.co = (*p, 1)
    o = b.data.objects.new("stroke", cu)
    b.context.collection.objects.link(o)
    cu.materials.append(M[m])
    rig.setdefault(part, []).append(o)
    for p in (points[0], points[-1]):
        orb(p, w, m)


def init():
    b.ops.object.select_all(action="SELECT")
    b.ops.object.delete(use_global=False)
    for loc, power, size, color in [
        ((-4, -6, 8), 1000, 5, (1, 0.86, 0.73)),
        ((5, -3, 6), 580, 4, (0.56, 0.81, 1)),
        ((-1, 4, 5), 1200, 3, (0.65, 0.83, 1)),
        ((4, 2, 2), 280, 2, (1, 0.46, 0.22)),
    ]:
        b.ops.object.light_add(type="AREA", location=loc)
        o = b.context.object
        o.data.energy = power
        o.data.shape = "DISK"
        o.data.size = size
        o.data.color = color
        o.rotation_euler = (
            (Vector((0, 0, 1.4)) - o.location).to_track_quat("-Z", "Y").to_euler()
        )


def base():
    for z, h, r, m in [
        (0, 0.17, 1.78, "blue"),
        (0.17, 0.07, 1.76, "mint"),
        (0.24, 0.14, 1.79, "navy"),
        (0.38, 0.06, 1.65, "silver"),
    ]:
        rod((0, 0, z), (0, 0, z + h), r, m, 0.04)


def bolt():
    global part
    base()
    for a in [-1, 1]:
        x = 0.32 * a
        rod((x, 0, 0.62), (x, 0, 1.31), 0.102, "blue")
        block((x, -0.09, 0.56), (0.51, 0.72, 0.23), "navy", 0.1)
        orb((x, -0.09, 0.64), (0.25, 0.35, 0.18), "snow")
        orb((a * 0.46, 0, 1.82), 0.19, "blue")
        hand = (a * 0.87, -0.19, 1.22) if a == -1 else (1.32, -0.45, 2.87)
        el = (a * 0.74, -0.08, 1.57) if a == -1 else (0.98, -0.36, 2.13)
        rod((a * 0.46, 0, 1.82), el, 0.122, "snow")
        orb(el, 0.14, "navy")
        part = "wave" if a == 1 else "fixed"
        rod(el, hand, 0.116, "snow")
        orb(hand, 0.218, "orange")
    part = "fixed"
    block((0, 0, 1.53), (1.05, 0.79, 1.14), "snow", 0.28)
    block((0, -0.39, 1.62), (0.63, 0.15, 0.47), "navy", 0.07)
    orb((0, -0.49, 1.62), 0.119, "mint")
    for z in [1.22, 1.31]:
        block((-0.18, -0.388, z), (0.21, 0.035, 0.04), "silver")
    part = "head"
    block((0, 0, 2.85), (2.05, 1.21, 1.55), "snow", 0.485)
    block((0, -0.388, 2.85), (1.85, 0.63, 1.31), "navy", 0.31)
    block((0, -0.45, 2.85), (1.71, 0.57, 1.18), "glass", 0.27)
    for a in [-1, 1]:
        rod((a * 0.97, 0, 2.85), (a * 1.085, 0, 2.85), 0.308, "blue")
        orb((a * 1.09, 0, 2.85), (0.19, 0.254, 0.254), "orange")
        arc(
            [
                (a * 0.365 + i * 0.014, -0.744, 2.904 + 0.132 * (1 - (i / 10) ** 2))
                for i in range(-10, 11)
            ],
            "cyan",
            0.035,
        )
        orb((a * 0.54, -0.73, 2.71), (0.079, 0.015, 0.042), "peach")
    arc(
        [(i * 0.016, -0.745, 2.62 + 0.064 * (i / 9) ** 2) for i in range(-9, 10)],
        "cyan",
        0.022,
    )
    rod((0, 0, 3.52), (0, 0, 4.02), 0.045, "blue")
    orb((0, 0, 4.04), 0.146, "sun")
    for i, (x, z) in enumerate([(-2.41, 2.28), (2.47, 2.13)]):
        for j, h in enumerate([0.19, 0.48, 0.78, 0.45, 0.28]):
            part = "levels"
            block(
                (x + 0.2 * (j - 2), 0, z), (0.117, 0.19, h), "mint" if i else "orange"
            )


def mic():
    global part
    base()
    rod((0, 0, 0.44), (0, 0, 0.53), 0.86, "jade")
    rod((0, 0, 0.5), (0, 0, 1.55), 0.15, "silver")
    arc(
        [
            (1.06 * cos(pi + t * pi / 48), 0, 2.35 + 1.06 * sin(pi + t * pi / 48))
            for t in range(49)
        ],
        "blue",
        0.12,
    )
    part = "capsule"
    block((0, 0, 2.72), (1.46, 1.36, 2.48), "snow", 0.65)
    for a in [-1, 1]:
        rod((a * 0.68, 0, 2.35), (a * 1.23, 0, 2.35), 0.19, "orange")
    for i in range(6):
        block(
            (0, -0.677, 2.55 + i * 0.147),
            (0.8 - 0.04 * abs(i - 2), 0.104, 0.081),
            "navy",
        )
    orb((0, -0.67, 2.12), 0.1, "mint")
    for a in [-1, 1]:
        for i, h in enumerate([0.65, 1.34, 0.92, 0.4]):
            part = "levels"
            block(
                (a * (1.62 + 0.27 * i), 0, 2.6),
                (0.15, 0.17, h),
                "mint" if a == 1 else "orange",
            )


def clock():
    global part
    base()
    for y, r, m in [
        (0.34, 1.51, "orange"),
        (-0.17, 1.40, "blue"),
        (-0.37, 1.31, "snow"),
    ]:
        rod((0, y, 2.03), (0, y - 0.22, 2.03), r, m, 0.08)
    rod((0, 0.12, 3.5), (0, 0.12, 3.87), 0.125, "silver")
    rod((0, 0.12, 3.78), (0, 0.12, 3.98), 0.38, "jade")
    for i in range(60):
        a = pi * i / 30
        o = block(
            (1.14 * sin(a), -0.61, 2.03 + 1.14 * cos(a)),
            (0.045, 0.051, 0.158 if i % 5 == 0 else 0.07),
            "navy",
        )
        o.rotation_euler.y = a
    arc(
        [(sin(i * pi / 30), -0.63, 2.03 + cos(i * pi / 30)) for i in range(26)],
        "mint",
        0.06,
    )
    for i, p in enumerate([(-0.54, -0.69, 2.41), (0.67, -0.69, 2.65)]):
        part = "hand" + str(i)
        arc([(0, -0.69, 2.03), p], "navy", 0.059)
    part = "fixed"
    orb((0, -0.705, 2.03), 0.145, "orange")


def stack():
    global part
    for i, m in enumerate(["blue", "jade", "orange", "snow"]):
        part = "plate" + str(i)
        z = i * 1.18
        block((0, 0, z), (3.3, 2.45, 0.23), m, 0.11)
        block((0, 0, z + 0.1), (3.06, 2.23, 0.08), "navy", 0.04)
        for j in range(3):
            orb((-1.32 + j * 0.19, -1.22, z), 0.042, "sun" if j == 0 else "cyan")
        for a in [-1, 1]:
            for y in [-0.91, 0.91]:
                x = a * 1.32
                rod((x, y, z + 0.15), (x, y, z + 0.25), 0.058, "silver")
                if i < 3:
                    rod((x, y, z + 0.34), (x, y, z + 0.91), 0.021, "silver")
        if i == 3:
            for j, h in enumerate([0.25, 0.64, 1, 0.62, 0.38, 1.25, 0.67, 0.22]):
                block(
                    ((j - 3.5) * 0.275, 0, z + 0.205),
                    (0.14, h, 0.09),
                    "mint" if j < 4 else "sun",
                )
        else:
            for j in range(4):
                block((-0.8 + 0.51 * j, 0, z + 0.17), (0.35, 1, 0.1), "silver")


FRAMES = 72


def pivot(name, center):
    b.ops.object.empty_add(type="PLAIN_AXES", location=center)
    parent = b.context.object
    parent.name = name
    for ob in rig[name]:
        ob.parent = parent
        ob.matrix_parent_inverse = parent.matrix_world.inverted()
    return parent


def animate(name, func, t, scale, azimuth, elevation):
    global part
    part = "fixed"
    rig.clear()
    init()
    func()
    controls = {}
    centers = {
        "wave": (0.98, -0.36, 2.13),
        "head": (0, 0, 2.28),
        "capsule": (0, 0, 2.35),
        "hand0": (0, -0.69, 2.03),
        "hand1": (0, -0.69, 2.03),
    }
    for key in rig:
        if key in ("fixed", "levels"):
            continue
        center = centers.get(key, (0, 0, 0))
        controls[key] = pivot(key, center)
    b.ops.object.camera_add()
    cam = b.context.object
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = scale
    s.camera = cam
    s.render.resolution_x = s.render.resolution_y = 608
    s.render.filepath = os.path.abspath("build/tour-frames/" + name)
    s.render.fps = 24
    s.frame_start = 1
    s.frame_end = FRAMES
    for frame in range(1, FRAMES + 1):
        a = 2 * pi * (frame - 1) / FRAMES
        for j, bar in enumerate(rig.get("levels", [])):
            bar.scale.z = (
                0.92 + 0.41 * sin(a * 4 + j * 1.5) + 0.17 * cos(a * 7 + j * 0.91)
            )
            bar.keyframe_insert(data_path="scale", frame=frame)
        for key, o in controls.items():
            if key == "wave":
                o.rotation_euler.y = rad(17 + 22 * sin(3 * a))
            if key == "head":
                o.rotation_euler.y = rad(5 * sin(2 * a))
                o.rotation_euler.z = rad(10 * sin(a + 0.4))
            if key == "capsule":
                o.rotation_euler.x = rad(10 * sin(a))
            if key.startswith("hand"):
                o.rotation_euler.y = a if key == "hand1" else 0.18 * sin(a)
            if key.startswith("plate"):
                i = int(key[-1])
                o.location.z = (i - 1.5) * 0.24 * (cos(a) - 1)
                o.rotation_euler.z = rad((i - 1.5) * 4 * sin(a))
            o.keyframe_insert(data_path="rotation_euler", frame=frame)
            o.keyframe_insert(data_path="location", frame=frame)
        theta = rad(azimuth + (21 if name != "bolt" else 12) * sin(a))
        view = Vector((10 * sin(theta), -10 * cos(theta), elevation + 0.62 * cos(a)))
        cam.location = Vector((0, 0, t)) + view
        cam.rotation_euler = (-view).to_track_quat("-Z", "Y").to_euler()
        cam.keyframe_insert(data_path="location", frame=frame)
        cam.keyframe_insert(data_path="rotation_euler", frame=frame)
    b.ops.render.render(animation=True)


for spec in [
    ("bolt", bolt, 2.05, 6.28, 10, 2.45),
    ("mic", mic, 1.98, 5.95, 8, 2.5),
    ("stack", stack, 1.78, 5.85, 30, 5.8),
    ("timer", clock, 1.95, 4.98, 14, 2.8),
]:
    if spec[0] in sys.argv[sys.argv.index("--") + 1 :]:
        animate(*spec)
