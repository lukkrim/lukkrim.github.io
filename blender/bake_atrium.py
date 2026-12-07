# Bakes the atrium's light into one lightmap with three layers, one per
# colour channel, so the page can tint and brighten each live:
#   R = sky (moonlight / sunlight and the skylight)
#   G = warm lamps (uplights, terrace light)
#   B = the plinth projector
# Each layer is baked in white light; the page multiplies it by the right
# colour for the time of day. Run inside Blender after build_atrium.py:
#   exec(open('/path/to/samson-site/blender/bake_atrium.py').read())
#   prepare(); bake_all(size=2048, samples=128); export()
import bpy, bmesh, os
import numpy as np

HERE = '/Users/wanfranek/Documents/Project/samson-site/blender'
OUT = '/Users/wanfranek/Documents/Project/samson-site/atrium/assets'
LAYERS = [('R', 'L_sky'), ('G', 'L_lamps'), ('B', 'L_plinth')]


def prepare():
    """Join the concrete into one mesh with two UV maps: 'albedo' (a
    world-space box projection, ~4 m per texture repeat, so the concrete
    texture has the same scale everywhere) and 'lightmap' (packed, no overlaps)."""
    sc = bpy.context.scene
    old = bpy.data.objects.get('bake_concrete')
    if old:
        bpy.data.objects.remove(old, do_unlink=True)
    src = []
    for o in bpy.data.collections['Concrete'].objects:
        if o.type != 'MESH':
            continue
        # The roof slabs and their beams are never in frame, and on the page
        # they let the moonlight past. Leave them out of the bake entirely
        # (hidden: no shadow, no bounce); the page keeps drawing them itself.
        z, h = o.location.z, o.dimensions.z
        if (abs(z - 11) < 0.01 and abs(h - 0.9) < 0.01) or (abs(z - 10.4) < 0.01 and abs(h - 0.5) < 0.01):
            o.hide_render = True
            continue
        src.append(o)
    bpy.ops.object.select_all(action='DESELECT')
    dupes = []
    for o in src:
        d = o.copy(); d.data = o.data.copy()
        sc.collection.objects.link(d)
        dupes.append(d)
        o.hide_render = True
    for d in dupes:
        d.select_set(True)
    bpy.context.view_layer.objects.active = dupes[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = 'bake_concrete'
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    me = ob.data
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    me.uv_layers.new(name='albedo')
    me.uv_layers.new(name='lightmap')
    # albedo UVs: project each face along its main axis, 4 m per repeat
    bm = bmesh.new(); bm.from_mesh(me)
    uv = bm.loops.layers.uv['albedo']
    for f in bm.faces:
        n = f.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            p = l.vert.co
            u, v = [(p.y, p.z), (p.x, p.z), (p.x, p.y)][ax]
            l[uv].uv = (u / 4.0, v / 4.0)
    bm.to_mesh(me); bm.free()
    # lightmap UVs: one island per face, packed with a margin
    me.uv_layers.active = me.uv_layers['lightmap']
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.lightmap_pack(PREF_CONTEXT='ALL_FACES', PREF_PACK_IN_ONE=True, PREF_MARGIN_DIV=0.25)
    bpy.ops.object.mode_set(mode='OBJECT')
    return {'faces': len(me.polygons), 'materials': len(me.materials)}


def _set_layer(active):
    for _, name in LAYERS:
        bpy.data.collections[name].hide_render = (name != active)


def bake_layer(col_name, size, samples):
    sc = bpy.context.scene
    ob = bpy.data.objects['bake_concrete']
    img = bpy.data.images.get('bake_' + col_name)
    if img:
        bpy.data.images.remove(img)
    img = bpy.data.images.new('bake_' + col_name, size, size, float_buffer=True)
    # every material on the mesh needs the same target image node selected
    for slot in ob.material_slots:
        nt = slot.material.node_tree
        node = nt.nodes.get('bake_target') or nt.nodes.new('ShaderNodeTexImage')
        node.name = 'bake_target'
        node.image = img
        nt.nodes.active = node
    me = ob.data
    me.uv_layers.active = me.uv_layers['lightmap']
    _set_layer(col_name)
    sc.cycles.samples = samples
    sc.cycles.bake_type = 'DIFFUSE'
    sc.render.bake.use_pass_direct = True
    sc.render.bake.use_pass_indirect = True
    sc.render.bake.use_pass_color = False  # light only: the page supplies the concrete colour
    sc.render.bake.margin = 6
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type='DIFFUSE')
    return img


def bake_all(size=1024, samples=64):
    imgs = {}
    for ch, col in LAYERS:
        imgs[ch] = bake_layer(col, size, samples)
    for _, name in LAYERS:
        bpy.data.collections[name].hide_render = False
    # pack the three layers into one image: each channel is that layer's
    # brightness (luminance), stored with a gentle curve so dim light keeps detail
    px = {}
    for ch, img in imgs.items():
        a = np.empty(size * size * 4, dtype=np.float32)
        img.pixels.foreach_get(a)
        a = a.reshape(-1, 4)
        px[ch] = 0.2126 * a[:, 0] + 0.7152 * a[:, 1] + 0.0722 * a[:, 2]
    stats = {ch: [float(np.percentile(v, 50)), float(np.percentile(v, 99)), float(v.max())] for ch, v in px.items()}
    return stats, px, size


def save_packed(px, size, scale):
    """scale: per-channel divisor so 1.0 in the file = that much light.
    Values are stored as sqrt(light/scale) (decoded with a square on the page)."""
    out = np.zeros((size * size, 4), dtype=np.float32)
    for i, ch in enumerate('RGB'):
        out[:, i] = np.sqrt(np.clip(px[ch] / scale[ch], 0, 1))
    out[:, 3] = 1
    img = bpy.data.images.get('atrium_lightmap') or bpy.data.images.new('atrium_lightmap', size, size)
    img.scale(size, size)
    img.pixels.foreach_set(out.ravel())
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, 'atrium-lightmap.png')
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    return path


def export():
    """Export the joined concrete (positions, normals, both UV maps) as GLB."""
    ob = bpy.data.objects['bake_concrete']
    me = ob.data
    # each face's concrete colour (from its material) as a vertex colour, so
    # the page can keep the different shades of concrete with one material
    if 'albedo_color' in me.color_attributes:
        me.color_attributes.remove(me.color_attributes['albedo_color'])
    ca = me.color_attributes.new(name='albedo_color', type='FLOAT_COLOR', domain='CORNER')
    cols = [tuple(m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value) for m in me.materials]
    for poly in me.polygons:
        c = cols[poly.material_index]
        for li in poly.loop_indices:
            ca.data[li].color = c
    me.color_attributes.active_color = ca
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    path = os.path.join(OUT, 'atrium-concrete.glb')
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format='GLB',
                              export_texcoords=True, export_normals=True, export_materials='NONE',
                              export_yup=True, export_apply=True)
    return path
