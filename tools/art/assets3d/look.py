"""Preview renders of finished models. In Blender: NAMES=[...]; OUTFILE='...'; exec(open(...).read())"""
import bpy, math, os
from mathutils import Vector
REPO = globals().get('REPO', '/Users/lx/Documents/GitHub/voxel-tactics')
window = bpy.context.window or bpy.context.window_manager.windows[0]
before = window.scene; scenes0 = set(bpy.data.scenes)
sc = bpy.data.scenes.new('Look'); window.scene = sc
sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
S = globals().get('SIZE', 420)
sc.render.resolution_x = sc.render.resolution_y = S; sc.render.image_settings.file_format = 'JPEG'; sc.view_settings.view_transform = 'Standard'
w = bpy.data.worlds.new('Look'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .58, .62, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .75; sc.world = w
sun = bpy.data.objects.new('ls', bpy.data.lights.new('ls', 'SUN')); sun.data.energy = 2.6; sun.rotation_euler = (math.radians(42), math.radians(12), math.radians(35)); sc.collection.objects.link(sun)
cam = bpy.data.objects.new('lc', bpy.data.cameras.new('lc')); cam.data.lens = 60; sc.collection.objects.link(cam); sc.camera = cam
made = []
for n in NAMES:
    old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{REPO}/client/public/assets/objects/{n}.glb')
    obs = [o for o in bpy.data.objects if o not in old]
    pts = [o.matrix_world @ Vector(c) for o in obs if o.type == 'MESH' for c in o.bound_box]
    lo = Vector([min(p[i] for p in pts) for i in range(3)]); hi = Vector([max(p[i] for p in pts) for i in range(3)]); c = (lo + hi) / 2; r = (hi - lo).length / 2
    for k, (yaw, el) in enumerate(ANGLES if 'ANGLES' in globals() else [(35, 25), (145, 25), (215, 25), (325, 25), (20, 62)]):
        y, e = math.radians(yaw), math.radians(el)
        d = Vector((math.sin(y) * math.cos(e), -math.cos(y) * math.cos(e), math.sin(e)))
        cam.location = c + d * r * 3.7; cam.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
        f = f'{REPO}/output/assets3d/look/{n}_{k}.jpg'; sc.render.filepath = f; bpy.ops.render.render(write_still=True); made.append(f)
    for o in obs: bpy.data.objects.remove(o)
for o in (sun, cam): bpy.data.objects.remove(o)
window.scene = before
for extra in [q for q in bpy.data.scenes if q not in scenes0]: bpy.data.scenes.remove(extra)
result = {'files': len(made)}
