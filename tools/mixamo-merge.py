"""Mixamo-animációk összefűzése egyetlen GLB-be a játékhoz.

Használat (a projekt mappájából):
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup \
      --python tools/mixamo-merge.py -- <kimenet.glb> idle=<fájl.fbx> run=<fájl.fbx> attack=... cast=... stun=... death=... dance=...

Az idle fájl legyen a „With Skin” letöltés: ebből jön a modell és a csontváz. A többiből csak az animációt
vesszük át (lehet „With Skin” vagy „Without Skin” is). A nevek: idle, run, attack, cast, stun, death, dance;
a játék ezekből választ (client/src/models.ts).

Opcionálisan:
  texture=<fájl.fbx|glb>  ha az animációs FBX-ek textúra nélkül készültek: ebből a (textúrás, azonos hálójú) fájlból
                      vesszük át az anyagot. A játék csak a színtextúrát használja, a normal mapet elhagyjuk.
  faces=<szám>        a háló lapjainak számát nagyjából erre csökkentjük (a generált modellek túl részletesek a böngészőnek).
  size=<pixel>        a textúrák legnagyobb mérete (alapból 1024).
  bake=1              a csökkentett háló új textúra-elrendezést kap, és a színt az eredeti hálóról sütjük rá.
                      A generált modellek textúrája sok apró darabból áll: e nélkül a csökkentés a darabok
                      határán összekeveri a színeket (pöttyös lesz). Pár percig tart (Cycles).
  ray=<arány>         átsütéskor a sugár hossza a modell méretéhez képest (alapból 0.02). Kevés lapnál nagyobb kell,
                      sok lapnál kisebb (pl. 0.004), különben a szomszédos felületek színe átszivárog.
"""
import sys
import bpy

args = sys.argv[sys.argv.index('--') + 1:]
out = args[0]
pairs = dict(a.split('=', 1) for a in args[1:])
texture = pairs.pop('texture', None)
faces = int(pairs.pop('faces', 0))
size = int(pairs.pop('size', 1024))
bake = pairs.pop('bake', '0') == '1'
ray = float(pairs.pop('ray', '0.02'))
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

meshes = [o for o in bpy.data.objects if o.type == 'MESH' and o.find_armature() == main]

if texture:
    before = set(bpy.data.objects)
    if texture.lower().endswith(('.glb', '.gltf')):
        bpy.ops.import_scene.gltf(filepath=texture)
    else:
        bpy.ops.import_scene.fbx(filepath=texture)
    new = [o for o in bpy.data.objects if o not in before]
    src = next(o for o in new if o.type == 'MESH')
    mats = [s.material for s in src.material_slots]
    for m in meshes:
        m.data.materials.clear()
        for mat in mats:
            m.data.materials.append(mat)
    for obj in new:
        bpy.data.objects.remove(obj, do_unlink=True)
    for mat in mats:
        # Csak a színtextúra marad: a játék toon-anyaga a normal mapet nem használja, csak a fájlt növelné
        nodes = mat.node_tree.nodes
        for n in [n for n in nodes if n.type == 'NORMAL_MAP']:
            for link in list(mat.node_tree.links):
                if link.from_node == n or link.to_node == n:
                    mat.node_tree.links.remove(link)
    print('anyag átvéve:', [m.name for m in mats])

for img in bpy.data.images:
    if img.size[0] > size or img.size[1] > size:
        k = size / max(img.size)
        img.scale(int(img.size[0] * k), int(img.size[1] * k))
        img.pack()

highs = {}
if faces:
    for m in meshes:
        polys = len(m.data.polygons)
        if polys <= faces:
            continue
        if bake:
            hi = m.copy()
            hi.data = m.data.copy()
            bpy.context.scene.collection.objects.link(hi)
            highs[m] = hi
        mod = m.modifiers.new('csokkentes', 'DECIMATE')
        mod.ratio = faces / polys
        bpy.context.view_layer.objects.active = m
        # A csontváz-módosító elé kell, különben az aktuális póz beleégne a hálóba
        bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)
        bpy.ops.object.modifier_apply(modifier=mod.name)
        print(f'háló: {polys} -> {len(m.data.polygons)} lap')

for lo, hi in highs.items():
    scene = bpy.context.scene
    # Új, rendezett textúra-elrendezés a csökkentett hálón
    for uv in list(lo.data.uv_layers):
        lo.data.uv_layers.remove(uv)
    lo.data.uv_layers.new(name='UVMap')
    bpy.ops.object.select_all(action='DESELECT')
    lo.select_set(True)
    bpy.context.view_layer.objects.active = lo
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(island_margin=0.004)
    bpy.ops.object.mode_set(mode='OBJECT')
    img = bpy.data.images.new(lo.name + '_szin', size, size)
    mat = bpy.data.materials.new(lo.name + '_anyag')
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = img
    nodes.active = tex
    mat.node_tree.links.new(tex.outputs['Color'], nodes['Principled BSDF'].inputs['Base Color'])
    nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.6
    lo.data.materials.clear()
    lo.data.materials.append(mat)
    # Sütés: a nagy felbontású háló színe a kicsire
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 1
    scene.cycles.device = 'CPU'
    scene.render.bake.use_selected_to_active = True
    scene.render.bake.use_pass_direct = False
    scene.render.bake.use_pass_indirect = False
    scene.render.bake.use_pass_color = True
    scene.render.bake.margin = 6
    d = max(lo.dimensions) * ray
    scene.render.bake.cage_extrusion = d
    scene.render.bake.max_ray_distance = d * 2
    hi.select_set(True)
    lo.select_set(True)
    bpy.context.view_layer.objects.active = lo
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'})
    img.pack()
    bpy.data.objects.remove(hi, do_unlink=True)
    print('színek átsütve:', img.name)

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
    export_image_format='JPEG',
    export_image_quality=88,
)
print('kész:', out)
