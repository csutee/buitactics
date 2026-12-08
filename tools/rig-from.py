"""Egy már animált modell csontvázának és animációinak ráhúzása egy csontváz nélküli modellre.

Így egy új hős Mixamo nélkül megkapja egy meglévő hős összes animációját (ugyanaz a csontváz, más test).
A csontváz a célmodell magasságához igazodik, a súlyozás a Blender automatikus súlyozásával készül.
Hasonló testalkatnál jó; nagyon eltérő alkatnál (pl. négylábú, nagyon széles) a Mixamo pontosabb.

Használat (a projekt mappájából):
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup \
      --python tools/rig-from.py -- <animált forrás.glb> <csontváz nélküli cél.glb> <kimenet.glb>
"""
import sys
import bpy
from mathutils import Vector

src_path, target_path, out = sys.argv[sys.argv.index('--') + 1:][:3]
bpy.ops.wm.read_factory_settings(use_empty=True)


def import_glb(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before]


def world_box(objs):
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


# 1. A forrás: csontváz alaphelyzetben, a teste csak méretmintának kell
src = import_glb(src_path)
arm = next(o for o in src if o.type == 'ARMATURE')
arm.data.pose_position = 'REST'
bpy.context.view_layer.update()
src_meshes = [o for o in src if o.type == 'MESH']
src_lo, src_hi = world_box(src_meshes)
for o in src_meshes:
    bpy.data.objects.remove(o, do_unlink=True)

# 2. A cél teste a forrás méretére és helyére
tgt = [o for o in import_glb(target_path) if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in tgt:
    o.select_set(True)
bpy.context.view_layer.objects.active = tgt[0]
if len(tgt) > 1:
    bpy.ops.object.join()
body = bpy.context.view_layer.objects.active
for o in list(body.children):
    o.parent = None
body.parent = None
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
lo, hi = world_box([body])
k = (src_hi.z - src_lo.z) / (hi.z - lo.z)
body.scale = (k, k, k)
bpy.ops.object.transform_apply(scale=True)
lo, hi = world_box([body])
body.location += Vector(((src_lo.x + src_hi.x) / 2 - (lo.x + hi.x) / 2, (src_lo.y + src_hi.y) / 2 - (lo.y + hi.y) / 2, src_lo.z - lo.z))
bpy.ops.object.transform_apply(location=True)

# A generált hálók gyakran szétesők: összevarrás nélkül az automatikus súlyozás elbukik
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=0.0005)
bpy.ops.object.mode_set(mode='OBJECT')

# 3. Csontváz a testre, automatikus súlyozással; ha az nem sikerül, burok alapú súlyozással
bpy.ops.object.select_all(action='DESELECT')
body.select_set(True)
arm.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
weighted = sum(1 for v in body.data.vertices if v.groups and max(g.weight for g in v.groups) > 0.01)
print(f'súlyozott csúcsok: {weighted}/{len(body.data.vertices)}')
if weighted < len(body.data.vertices) * 0.9:
    print('Az automatikus súlyozás hiányos, burok alapúra váltok.')
    body.vertex_groups.clear()
    bpy.ops.object.parent_set(type='ARMATURE_ENVELOPE')

arm.data.pose_position = 'POSE'
print('animációk:', [a.name for a in bpy.data.actions])
bpy.ops.export_scene.gltf(
    filepath=out, export_format='GLB', export_animations=True,
    export_animation_mode='ACTIONS', export_force_sampling=True, export_yup=True,
)
print('kész:', out)
