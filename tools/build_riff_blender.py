"""Rebuild Riff's editable Blender scene, animated GLB and transparent beauty render.

Run with Blender --background --python tools/build_riff_blender.py.
All geometry, materials and animation are original procedural source.
"""
import bpy
import math
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets/companion/riff"
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)


def material(name, color, metallic=0, roughness=.45):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return m


fur = material("Midnight blue fur", (.018, .022, .030))
cream = material("Warm cream", (.68, .69, .70))
teal = material("Petrol cotton hoodie", (.009, .011, .015), roughness=.8)
seam = material("Hood seams", (.032, .036, .044), roughness=.8)
gold = material("Brushed amber metal", (.30, .32, .35), .05, .85)
lens = material("Smoky blue lenses", (.006, .009, .014), 0, .95)
black = material("Rubber and pupils", (.008, .012, .02))
pink = material("Nose and ear velvet", (.16, .13, .14))
white = material("Eye glints", (.96, .97, 1))


def pivot(name, pos, parent=None):
    o = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(o)
    o.location = pos
    if parent:
        o.parent = parent
    return o


root = pivot("Riff", (0, 0, 0))
body = pivot("Body", (0, 0, 0), root)
head = pivot("Head", (0, 0, 2.05), body)
left = pivot("Arm_L", (-.57, 0, 1.48), body)
right = pivot("Arm_R", (.57, 0, 1.48), body)
foot_l = pivot("Foot_L", (-.3, 0, .28), root)
foot_r = pivot("Foot_R", (.3, 0, .28), root)
tail = pivot("Tail", (.38, .24, .8), body)


def finish(o, name, scale, mat, parent):
    o.name = name
    o.scale = scale
    o.data.materials.append(mat)
    for poly in o.data.polygons:
        poly.use_smooth = True
    if parent:
        o.parent = parent
    return o


def ball(name, pos, scale, mat, parent=body):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, location=pos)
    return finish(bpy.context.object, name, scale, mat, parent)


def tube(name, points, radius, mat, parent=body):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = 3
    spline = curve.splines.new("BEZIER")
    spline.bezier_points.add(len(points)-1)
    for p, co in zip(spline.bezier_points, points):
        p.co = co
        p.handle_left_type = p.handle_right_type = "AUTO"
    o = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(mat)
    o.parent = parent
    return o


ball("Hoodie", (0, 0, 1.12), (.63, .40, .75), teal)
ball("Hood", (0, .08, 1.73), (.66, .39, .27), seam)
ball("HoodOpening", (0, -.20, 1.76), (.48, .19, .17), black)
ball("KangarooPocket", (0, -.365, .96), (.38, .10, .23), seam)
tube("PocketStitch", [(-.3,-.445,1.03),(0,-.467,.88),(.3,-.445,1.03)], .012, gold)
for x in (-.19,.19):
    tube("Drawstring", [(x,-.35,1.65),(x*1.15,-.43,1.43),(x*.9,-.45,1.3)], .019, cream)
    ball("Aglet", (x*.9,-.45,1.28), (.027,.027,.05), gold)
ball("HeadFur", (0, 0, 0), (.80,.45,.59), fur, head)
for x in (-.48,.48):
    bpy.ops.mesh.primitive_cone_add(vertices=3, radius1=.34, radius2=.04, depth=.62, location=(x,0,.53))
    ear = finish(bpy.context.object,"Ear",(.95,.65,1),fur,head)
    ear.rotation_euler[1] = -.22 if x < 0 else .22
    ball("EarVelvet", (x,-.15,.54), (.15,.055,.22), pink, head)
for x in (-.22,.22):
    ball("Muzzle", (x,-.43,-.23), (.23,.09,.14), cream,head)
ball("Nose", (0,-.60,-.18), (.095,.055,.065), pink,head)
ball("Chin", (0,-.42,-.37), (.27,.12,.12), cream,head)
mouth = ball("Mouth", (0,-.555,-.30), (.065,.025,.035), black,head)
for x in (-.30,.30):
    ball("GoggleFrame", (x,-.415,.08), (.28,.115,.225), gold,head)
    ball("GoggleLens", (x,-.49,.08), (.235,.07,.184), lens,head)
    ball("Eye", (x,-.55,.07), (.075,.025,.11), cream,head)
    ball("Glint", (x-.04,-.575,.13), (.018,.008,.018), white,head)
tube("GoggleBridge", [(-.08,-.48,.12),(0,-.53,.15),(.08,-.48,.12)],.033,gold,head)
tube("GoggleStrap",[(-.57,-.30,.1),(-.72,0,.1),(0,.47,.1),(.72,0,.1),(.57,-.3,.1)],.055,black,head)
for side in (-1,1):
    for z in (-.16,-.25):
        tube("Whisker",[(side*.42,-.49,z),(side*.68,-.45,z+.02),(side*.83,-.38,z+.07)],.009,cream,head)
for arm in (left,right):
    ball("Sleeve",(0,0,-.24),(.22,.26,.41),teal,arm)
    ball("Cuff",(0,-.015,-.5),(.205,.24,.10),seam,arm)
    ball("Paw",(0,-.035,-.62),(.18,.21,.19),cream,arm)
ball("WatchStrap",(0,-.015,-.47),(.22,.25,.075),black,left)
ball("WatchCase",(0,-.255,-.47),(.12,.045,.13),gold,left)
ball("WatchFace",(0,-.292,-.47),(.09,.018,.10),lens,left)
tube("WatchHands",[(0,-.314,-.41),(0,-.314,-.48),(.05,-.314,-.48)],.009,cream,left)
for f in (foot_l,foot_r):
    ball("Sneaker",(0,-.14,0),(.25,.38,.20),cream,f)
    ball("Sole",(0,-.13,-.12),(.26,.38,.055),black,f)
    tube("Laces",[(-.1,-.33,.11),(.1,-.33,.11),(-.1,-.24,.15),(.1,-.24,.15)],.018,gold,f)
tube("TailFur",[(0,0,0),(.4,.08,.2),(.64,.06,.65),(.59,-.03,1.0)],.105,fur,tail)
ball("TailTip",(.59,-.03,1.0),(.11,.11,.14),cream,tail)
phones = pivot("Headphones",(0,0,0),head)
tube("HeadphoneBand",[(-.73,0,.05),(-.68,.02,.50),(0,.05,.73),(.68,.02,.5),(.73,0,.05)],.065,black,phones)
for x in (-.73,.73):
    ball("EarCup",(x,0,.03),(.12,.24,.25),teal,phones)
    ball("EarCupTrim",(x*1.10,-.02,.03),(.04,.19,.19),gold,phones)

laptop = pivot("Laptop", (0, -.65, .95), body)
ball("LaptopBase", (0, 0, 0), (.48, .28, .035), black, laptop)
ball("LaptopScreen", (0, -.12, .25), (.44, .035, .27), lens, laptop)
ball("LaptopEmblem", (0, -.16, .25), (.045, .015, .045), gold, laptop)
chair = pivot("Chair", (0, .25, .65), root)
ball("ChairBack", (0, .25, .45), (.78, .16, .65), teal, chair)
ball("ChairSeat", (0, -.03, 0), (.75, .55, .13), seam, chair)
for x in (-.7,.7):
    ball("ChairArm", (x, -.08, .25), (.12, .5, .13), teal, chair)

# Each pose is exported as an NLA clip across the articulated object rig.
POSES = "watch-movie head-bob air-guitar check-watch yawn groom paw-tap ear-twitch tail-chase surprised laugh shrug idle look-left look-right clean stretch sleep wake wave listen think speak walk drag drop annoyed rage happy sad enter dance celebrate work dash point inspect nod smirk sit-chair perch teleport-out teleport-in peek".split()
eyes = [o for o in bpy.data.objects if o.name.startswith("Eye")]
rig = [root,body,head,left,right,foot_l,foot_r,tail,mouth] + eyes
base = {o.name:(o.location.copy(),o.rotation_euler.copy(),o.scale.copy()) for o in rig}
for pose in POSES:
    for o in rig:
        o.animation_data_clear()
    for frame in range(1,62,5):
        t=(frame-1)/60
        wave=math.sin(t*math.tau)
        for o in rig:
            o.location, o.rotation_euler, o.scale = [v.copy() for v in base[o.name]]
        body.location.z=.018*wave
        tail.rotation_euler[1]=.13*wave
        head.rotation_euler[1]=.025*wave
        if pose in ("look-left","look-right","inspect","peek"):
            head.rotation_euler[2]=(-.35 if pose=="look-left" else .35)*math.sin(math.pi*t)
        if pose in ("dance","celebrate","happy"):
            body.location.z=.08*(1-wave)
            body.rotation_euler[1]=.12*wave
            head.rotation_euler[1]=-.14*wave
            left.rotation_euler[1]=-.6-.4*wave
            right.rotation_euler[1]=.6-.4*wave
        if pose in ("walk","dash"):
            foot_l.rotation_euler[0]=.45*wave
            foot_r.rotation_euler[0]=-.45*wave
            left.rotation_euler[0]=-.35*wave
            right.rotation_euler[0]=.35*wave
        if pose in ("wave","point","clean"):
            right.rotation_euler[1]=-1.6 if pose=="clean" else -1.9
            right.rotation_euler[0]=.2*wave
        if pose in ("think","work"):
            head.rotation_euler[0]=.16
            left.rotation_euler[0]=-.7+.1*wave
            right.rotation_euler[0]=-.7-.1*wave
        if pose in ("sleep","sad","sit-chair","perch"):
            body.location.z=-.15
            head.rotation_euler[0]=.20+.025*wave
            body.scale.z=.92
        if pose in ("rage","annoyed"):
            head.rotation_euler[2]=.1*math.sin(t*math.tau*4)
            left.rotation_euler[1]=-.35
            right.rotation_euler[1]=.35
        if pose in ("stretch","wake"):
            body.scale.z=1+.07*math.sin(math.pi*t)
            left.rotation_euler[1]=2.4*math.sin(math.pi*t)
            right.rotation_euler[1]=-2.4*math.sin(math.pi*t)
        if pose == "watch-movie":
            head.rotation_euler[2]=.08*wave
            body.location.z=-.10
        if pose == "head-bob":
            head.rotation_euler[0]=.18*wave
            foot_r.rotation_euler[0]=.15*wave
        if pose == "air-guitar":
            left.rotation_euler[0]=-.9
            left.rotation_euler[1]=-.5
            right.rotation_euler[0]=-.9+.3*wave
            body.rotation_euler[1]=.1*wave
        if pose == "check-watch":
            left.rotation_euler[0]=-1.2
            left.rotation_euler[1]=-.6
            head.rotation_euler[0]=.25
            head.rotation_euler[2]=.2
        if pose in ("groom","clean"):
            right.rotation_euler[0]=-1.9
            right.rotation_euler[1]=.55+.1*wave
            head.rotation_euler[1]=-.12
        if pose == "paw-tap":
            right.rotation_euler[0]=-.5+.14*wave
        if pose == "tail-chase":
            root.rotation_euler[2]=t*math.tau
            head.rotation_euler[2]=.45
            tail.rotation_euler[1]=.4*wave
        if pose == "ear-twitch":
            head.rotation_euler[1]=.06*math.sin(t*math.tau*3)
        if pose == "surprised":
            body.location.z=.12*math.sin(math.pi*t)
            left.rotation_euler[1]=.6
            right.rotation_euler[1]=-.6
        if pose == "laugh":
            body.location.z=.025*abs(math.sin(t*math.tau*3))
            mouth.scale.z*=2
        if pose == "shrug":
            left.rotation_euler[1]=1.0
            right.rotation_euler[1]=-1.0
            head.rotation_euler[1]=.12
        if pose == "yawn":
            mouth.scale.z*=1+3*math.sin(math.pi*t)
            head.rotation_euler[0]=-.12*math.sin(math.pi*t)
        for eye in eyes:
            if pose in ("sleep","yawn"):
                eye.scale.z*=.1
            elif pose in ("rage","annoyed","smirk"):
                eye.scale.z*=.45
                eye.rotation_euler[1]=.25 if eye.location.x<0 else -.25
            elif pose in ("happy","laugh","celebrate"):
                eye.scale.z*=.55
            elif pose == "idle" and frame in (46,):
                eye.scale.z*=.08
        if pose in ("speak","listen","nod","smirk"):
            head.rotation_euler[0]=.09*wave
        if pose=="speak":
            mouth.scale.z*=1+1.3*abs(wave)
        if pose=="drag":
            root.rotation_euler[1]=.13*wave
            left.rotation_euler[1]=.4
            right.rotation_euler[1]=-.4
        if pose in ("enter","drop","teleport-in","teleport-out"):
            amount=t if pose=="teleport-in" else 1-t if pose=="teleport-out" else 1
            root.scale=(max(.01,amount),)*3
            body.location.z=.08*math.sin(math.pi*t)
        for o in rig:
            for prop in ("location","rotation_euler","scale"):
                o.keyframe_insert(data_path=prop,frame=frame)
    for o in rig:
        action=o.animation_data.action
        action.name=f"{pose}_{o.name}"
        track=o.animation_data.nla_tracks.new()
        track.name=pose
        track.strips.new(pose,1,action)
        o.animation_data.action=None
        # Retain previous pose tracks while generating subsequent clips.
        # animation_data_clear above only affects current bindings, so collect actions below.

# Reattach all actions as named tracks for glTF's NLA-track merge.
for o in rig:
    o.animation_data_clear()
    o.animation_data_create()
    for pose in POSES:
        action=bpy.data.actions.get(f"{pose}_{o.name}")
        if action:
            track=o.animation_data.nla_tracks.new()
            track.name=pose
            strip=track.strips.new(pose,1,action)
            if hasattr(strip,"action_slot") and action.slots:
                strip.action_slot=action.slots[0]
            track.mute=True
    o.location,o.rotation_euler,o.scale=[v.copy() for v in base[o.name]]

# Convert curves before export so the GLB includes whiskers, seams and accessories.
bpy.ops.object.select_all(action="DESELECT")
for o in list(bpy.context.scene.objects):
    if o.type=="CURVE":
        o.select_set(True)
        bpy.context.view_layer.objects.active=o
        bpy.ops.object.convert(target="MESH")
        o.select_set(False)
bpy.context.scene.render.fps=30
bpy.context.scene.frame_end=61
bpy.ops.export_scene.gltf(filepath=str(OUT/"riff.glb"),export_format="GLB",
    export_animations=True,export_animation_mode="NLA_TRACKS",export_force_sampling=True)

scene=bpy.context.scene
scene.render.engine="CYCLES"
scene.cycles.samples=32
scene.render.resolution_x=768
scene.render.resolution_y=896
scene.render.resolution_percentage=100
scene.render.film_transparent=True
scene.world.color=(.25,.25,.25)
bpy.ops.object.camera_add(location=(4,-9,3.4))
camera=bpy.context.object
camera.rotation_euler=(Vector((0,0,1.45))-camera.location).to_track_quat("-Z","Y").to_euler()
camera.data.type="ORTHO"
camera.data.ortho_scale=3.8
scene.camera=camera
for name,pos,power,size in [("Key",(-3,-4,6),700,5),("Fill",(4,-2,3),500,4),("Rim",(1,3,5),900,3)]:
    bpy.ops.object.light_add(type="AREA",location=pos)
    light=bpy.context.object
    light.name=name
    light.data.energy=power
    light.data.shape="DISK"
    light.data.size=size
    light.rotation_euler=(Vector((0,0,1.3))-light.location).to_track_quat("-Z","Y").to_euler()
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/"riff.blend"))
laptop.hide_render=True
chair.hide_render=True
scene.render.filepath=str(OUT/"riff-preview.png")
bpy.ops.render.render(write_still=True)
print("RIFF_BUILD_COMPLETE",OUT)
