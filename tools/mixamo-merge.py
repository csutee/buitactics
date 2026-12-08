"""Mixamo-animációk összefűzése egyetlen GLB-be a játékhoz.

Használat (a projekt mappájából):
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup \
      --python tools/mixamo-merge.py -- <kimenet.glb> idle=<fájl.fbx> run=<fájl.fbx> attack=... cast=... stun=... death=... dance=...

Az idle fájl legyen a „With Skin” letöltés: ebből jön a modell és a csontváz. A többiből csak az animációt
vesszük át (lehet „With Skin” vagy „Without Skin” is). A nevek: idle, run, attack, cast, stun, death, dance;
a játék ezekből választ (client/src/models.ts).
"""
import sys
import bpy

args = sys.argv[sys.argv.index('--') + 1:]
out = args[0]
pairs = dict(a.split('=', 1) for a in args[1:])
if 'idle' not in pairs:
    sys.exit('Az idle=<fájl.fbx> kötelező: ebből jön a modell.')

bpy.ops.wm.read_factory_settings(use_empty=True)


def import_fbx(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=path, automatic_bone_orientation=False)
    new = [o for o in bpy.data.objects if o not in before]
    arm = next(o for o in new if o.type == 'ARMATURE')
    return arm, new


main, _ = import_fbx(pairs.pop('idle'))
idle = main.animation_data.action
idle.name = 'idle'
idle.use_fake_user = True

for name, path in pairs.items():
    arm, objs = import_fbx(path)
    action = arm.animation_data.action
    action.name = name
    action.use_fake_user = True
    # A Blender 4.4+ réselt (slotted) animációinál a slot is kell, hogy a fő csontvázon is lejátszható legyen
    for obj in objs:
        bpy.data.objects.remove(obj, do_unlink=True)
    print(f'animáció: {name} ({action.frame_range[1] - action.frame_range[0]:.0f} képkocka)')

main.animation_data.action = idle
for slot_holder in [main.animation_data]:
    if hasattr(slot_holder, 'action_slot') and idle.slots:
        slot_holder.action_slot = idle.slots[0]

bpy.ops.export_scene.gltf(
    filepath=out,
    export_format='GLB',
    export_animations=True,
    export_animation_mode='ACTIONS',
    export_force_sampling=True,
    export_yup=True,
)
print('kész:', out)
