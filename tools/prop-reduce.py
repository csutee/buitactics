"""Mozdulatlan tárgy (pl. Meshy-modell) előkészítése a játékhoz: hálócsökkentés és színátsütés.

Használat (a projekt mappájából):
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup \
      --python tools/prop-reduce.py -- <bemenet.glb> <kimenet.glb> [faces=20000] [size=1024] [ray=0.01] [bake=0]

A csökkentett háló új textúra-elrendezést kap, a színt az eredetiről sütjük rá (a generált modellek
textúrája apró darabokból áll, a csökkentés e nélkül összekeverné a színeket). A normal mapet elhagyjuk. bake=0: nincs átsütés, az eredeti textúra marad
(sok lapnál ez tisztább, pl. szőrös állatnál a sütés foltos).
"""
import sys
import bpy

args = sys.argv[sys.argv.index('--') + 1:]
src, out = args[0], args[1]
opts = dict(a.split('=', 1) for a in args[2:])
faces = int(opts.get('faces', 20000))
size = int(opts.get('size', 1024))
ray = float(opts.get('ray', 0.01))
bake_on = opts.get('bake', '1') == '1'

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for m in meshes:
    m.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1:
    bpy.ops.object.join()
lo = bpy.context.view_layer.objects.active
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

hi = lo.copy()
hi.data = lo.data.copy()
bpy.context.scene.collection.objects.link(hi)

# A generált háló a textúra-szigetek mentén szét van vágva: összevarrjuk, különben a csökkentés repedéseket hagy
bpy.context.view_layer.objects.active = lo
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=0.0001)
bpy.ops.object.mode_set(mode='OBJECT')

polys = len(lo.data.polygons)
if polys > faces:
    mod = lo.modifiers.new('csokkentes', 'DECIMATE')
    mod.ratio = faces / polys
    if not bake_on:
        mod.delimit = {'UV'}  # a textúra-szigetek határa megmarad, így nem keverednek a színek
    bpy.context.view_layer.objects.active = lo
    bpy.ops.object.modifier_apply(modifier=mod.name)
print(f'háló: {polys} -> {len(lo.data.polygons)} lap')

# A generált hálók egy része fordított irányú: kifelé fordítjuk, különben a játékban lyukas
bpy.ops.object.select_all(action='DESELECT')
lo.select_set(True)
bpy.context.view_layer.objects.active = lo
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.normals_make_consistent(inside=False)
bpy.ops.object.mode_set(mode='OBJECT')

if not bake_on:
    # Átsütés nélkül az eredeti textúra marad (sok lapnál ez a tisztább; a szőrös modelleknél a sütés foltos lesz)
    bpy.data.objects.remove(hi, do_unlink=True)
    for img in bpy.data.images:
        if img.size[0] > size:
            img.scale(size, size)
    bpy.ops.object.select_all(action='DESELECT')
    lo.select_set(True)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_image_format='JPEG',
                              export_jpeg_quality=88, export_normals=True, export_yup=True)
    print('kész:', out)
    sys.exit(0)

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

img = bpy.data.images.new('szin', size, size)
mat = bpy.data.materials.new('anyag')
mat.use_nodes = True
nodes = mat.node_tree.nodes
tex = nodes.new('ShaderNodeTexImage')
tex.image = img
nodes.active = tex
mat.node_tree.links.new(tex.outputs['Color'], nodes['Principled BSDF'].inputs['Base Color'])
nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.6
lo.data.materials.clear()
lo.data.materials.append(mat)

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 1
scene.cycles.device = 'CPU'
bake = scene.render.bake
bake.use_selected_to_active = True
bake.use_pass_direct = False
bake.use_pass_indirect = False
bake.use_pass_color = True
bake.margin = 6
d = max(lo.dimensions) * ray
bake.cage_extrusion = d
bake.max_ray_distance = d * 2
hi.select_set(True)
lo.select_set(True)
bpy.context.view_layer.objects.active = lo
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'})
img.pack()
bpy.data.objects.remove(hi, do_unlink=True)

bpy.ops.object.select_all(action='DESELECT')
lo.select_set(True)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_image_format='JPEG',
                          export_jpeg_quality=88, export_normals=True, export_yup=True)
print('kész:', out)
