# Rebuilds the atrium's architecture in Blender from atrium-layout.json, ready
# for baking lightmaps. Run inside Blender:
#   exec(open('/path/to/samson-site/blender/build_atrium.py').read())
#
# three.js is y-up, Blender is z-up: three (x, y, z) -> Blender (x, -z, y).
# Lights are split into three collections so each can be baked on its own
# and mixed live on the page:
#   L_sky    moonlight / sunlight (key) and the skylight over the object
#   L_lamps  warm uplights, the terrace light and riser lamps
#   L_plinth the projector lens in the plinth
import bpy, json, math, os
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__)) if '__file__' in globals() else '/Users/wanfranek/Documents/Project/samson-site/blender'
LAYOUT = json.load(open(os.path.join(HERE, 'atrium-layout.json')))


def v3(x, y, z):
    return Vector((x, -z, y))


def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_color(h):
    return tuple(srgb_to_lin(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1.0,)


def collection(name):
    col = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if col.name not in bpy.context.scene.collection.children:
        bpy.context.scene.collection.children.link(col)
    return col


# start clean
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
for c in list(bpy.data.collections):
    bpy.data.collections.remove(c)
for block in (bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.images):
    for d in list(block):
        if d.users == 0:
            block.remove(d)

C_CON, C_STEEL = collection('Concrete'), collection('Steel')
C_SKY, C_LAMPS, C_PLINTH = collection('L_sky'), collection('L_lamps'), collection('L_plinth')

mats = {}


def concrete_mat(hexc):
    if hexc in mats:
        return mats[hexc]
    m = bpy.data.materials.new('concrete_' + hexc)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = hex_color(hexc)
    bsdf.inputs['Roughness'].default_value = 0.9
    mats[hexc] = m
    return m


def box(w, h, d, x, y, z, mat, col, name='box'):
    me = bpy.data.meshes.new(name)
    hx, hy, hz = w / 2, d / 2, h / 2  # Blender x = width, y = depth, z = height
    verts = [(sx * hx, sy * hy, sz * hz) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    me.from_pydata(verts, [], faces)
    me.update()
    ob = bpy.data.objects.new(name, me)
    ob.location = v3(x, y, z)
    me.materials.append(mat)
    col.objects.link(ob)
    return ob


for i, b in enumerate(LAYOUT['boxes']):
    w, h, d, x, y, z, hexc = b[:7]
    if abs(x) < 0.01 and abs(z) < 0.01 and hexc in ('4d4b47', '5c5a55'):
        continue  # the plinth is modelled properly below
    box(w, h, d, x, y, z, concrete_mat(hexc), C_CON, f'con_{i:03d}')

# steel: collar around the canopy opening, and the hanger rods
steel = bpy.data.materials.new('steel')
steel.use_nodes = True
sb = steel.node_tree.nodes['Principled BSDF']
sb.inputs['Base Color'].default_value = hex_color('1c1e22')
sb.inputs['Metallic'].default_value = 0.5
sb.inputs['Roughness'].default_value = 0.5
cp = LAYOUT['canopy']
cy, ct, ci = cp['y'], cp['thick'], cp['inner']
web, fl, ft = cp['web'], cp['flange'], cp['flangeT']
hw = ci / 2
for k in (-1, 1):
    box(ci + 2 * web, ct + 2 * ft, web, 0, cy + ct / 2, k * (hw - web / 2), steel, C_STEEL, 'collar_web')
    box(web, ct + 2 * ft, ci, k * (hw - web / 2), cy + ct / 2, 0, steel, C_STEEL, 'collar_web')
    for yy in (cy - ft / 2, cy + ct + ft / 2):
        box(ci + 2 * web, ft, fl, 0, yy, k * (hw - fl / 2 + 0.02), steel, C_STEEL, 'collar_flange')
        box(fl, ft, ci - 2 * fl + 0.04, k * (hw - fl / 2 + 0.02), yy, 0, steel, C_STEEL, 'collar_flange')
for (x, y, z) in LAYOUT['rods']:
    box(0.044, 3.7, 0.044, x, y, z, steel, C_STEEL, 'rod')

import bmesh, random


def bevelled_block(name, w, d, z0, z1, mat, col, bevel=0.012, recess=None):
    """A block from height z0 to z1 (Blender z), w x d, with rounded-off
    edges; recess = (inner size, depth) sinks a square well into the top."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(w, d, z1 - z0), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(0, 0, (z0 + z1) / 2), verts=bm.verts)
    if recess:
        inner, depth = recess
        top = [f for f in bm.faces if f.normal.z > 0.9][0]
        r = bmesh.ops.inset_region(bm, faces=[top], thickness=(w - inner) / 2, depth=0)
        bmesh.ops.translate(bm, vec=(0, 0, -depth), verts=list(top.verts))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    me.materials.append(mat)
    col.objects.link(ob)
    mod = ob.modifiers.new('bevel', 'BEVEL')
    mod.width, mod.segments, mod.limit_method = bevel, 2, 'ANGLE'
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.modifier_apply(modifier='bevel')
    ob.select_set(False)
    return ob


# The plinth: a dark concrete body standing in the pool, and a slightly
# overhanging cap with the projector lens sunk into a shallow square well.
# (three.js y -0.3..0.2 body, 0.2..0.28 cap, lens at 0.232)
bevelled_block('plinth_body', 1.6, 1.6, -0.3, 0.2, concrete_mat('4d4b47'), C_CON, bevel=0.018)
bevelled_block('plinth_cap', 1.74, 1.74, 0.2, 0.28, concrete_mat('5c5a55'), C_CON, bevel=0.01, recess=(1.18, 0.048))

# The tree: a skeleton grown with a few random forks, skinned into a
# trunk and branches, in the back-left planter so its branches show
# against the bright far courtyard through the opening.
C_TREE = collection('Tree')
TREE_BASE = v3(-7.4, 0.78, -6.6)


def blocked(p):
    """True if a branch point would sit inside the building (Blender coords:
    three's z is -y here). The mezzanine slab is right behind the tree."""
    x, y, z = p.x, p.y, p.z
    if 6.85 < y < 10.4 and 4.1 < z < 5.1:      # mezzanine slab
        return True
    if y > 9.75 or x < -10.75 or z > 10.2:     # back wall, left wall, roof
        return True
    if y > 8.5 and (-8.95 < x < -7.45 or -5.35 < x < -3.85):  # back pillars
        return True
    if -6.5 < y < -2.4 and x < -5.0 and z < 1.6:  # the left terrace in front
        return True
    return False


def grow_tree(seed=7):
    rng = random.Random(seed)
    verts, radii, edges, tips = [TREE_BASE.copy()], [0.22], [], []
    FORWARD = Vector((0.15, -1.0, 0.35)).normalized()  # toward the viewer, a little up

    def branch(parent, pos, d, length, radius, depth):
        steps = max(2, int(length / 0.34))
        cur_i, cur = parent, pos.copy()
        for s in range(steps):
            d = (d + Vector((rng.uniform(-.18, .18), rng.uniform(-.18, .18), rng.uniform(-.04, .14)))).normalized()
            nxt = cur + d * (length / steps)
            tries = 0
            while blocked(nxt) and tries < 4:  # steer around walls and the slab
                d = (d + FORWARD * 0.9).normalized()
                nxt = cur + d * (length / steps)
                tries += 1
            if blocked(nxt):
                break
            cur = nxt
            r = max(0.014, radius * (1 - 0.5 * (s + 1) / steps))
            verts.append(cur.copy()); radii.append(r)
            edges.append((cur_i, len(verts) - 1)); cur_i = len(verts) - 1
            if 0 < depth < 5 and s >= steps // 2 and rng.random() < 0.42:
                side = d.cross(Vector((0, 0, 1))).normalized() if abs(d.z) < 0.99 else Vector((1, 0, 0))
                nd = (d + side * rng.choice((-1, 1)) * rng.uniform(0.6, 1.0) + Vector((0, 0, 0.2))).normalized()
                branch(cur_i, cur, nd, length * 0.55, r * 0.7, depth + 1)
        if depth < 5:
            n = 2 if depth else 3
            for k in range(n):
                ang = (k / n) * 6.283 + rng.uniform(-0.4, 0.4)
                spread = Vector((math.cos(ang), math.sin(ang), 0)) * rng.uniform(0.55, 0.9)
                nd = (d * 0.9 + spread).normalized()
                branch(cur_i, cur, nd, length * rng.uniform(0.62, 0.74), radius * 0.64, depth + 1)
        else:
            tips.append((cur.copy(), d.copy()))

    branch(0, TREE_BASE, Vector((0.12, -0.22, 1)).normalized(), 3.6, 0.22, 0)
    return verts, radii, edges, tips


tv, tr, te, tips = grow_tree()
tme = bpy.data.meshes.new('tree')
tme.from_pydata([tuple(v) for v in tv], te, [])
tree = bpy.data.objects.new('tree', tme)
C_TREE.objects.link(tree)
skin = tree.modifiers.new('skin', 'SKIN')
skin.use_smooth_shade = True
for i, r in enumerate(tr):
    tme.skin_vertices[0].data[i].radius = (r, r)
tme.skin_vertices[0].data[0].use_root = True
bpy.context.view_layer.objects.active = tree
tree.select_set(True)
bpy.ops.object.modifier_apply(modifier='skin')
dec = tree.modifiers.new('decimate', 'DECIMATE')
dec.ratio = 0.5
bpy.ops.object.modifier_apply(modifier='decimate')
bpy.ops.object.shade_smooth()
tree.select_set(False)
bark = bpy.data.materials.new('bark')
bark.use_nodes = True
bark.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = hex_color('3b332c')
bark.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.85
tme.materials.append(bark)

# leaves: clusters around each branch tip. Their transforms go to the page
# (which draws them with its own swaying leaf), and small planes stand in
# for them here so their dappled shadows are baked into the walls.
rng = random.Random(11)
LEAVES = []
leaf_mat = bpy.data.materials.new('leaf_proxy')
leaf_mat.use_nodes = True
leaf_mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = hex_color('2f4a2a')
lme = bpy.data.meshes.new('leaf_proxies')
lverts, lfaces = [], []
for (p, d) in tips:
    for k in range(rng.randint(16, 24)):
        off = Vector((rng.gauss(0, 0.42), rng.gauss(0, 0.42), rng.gauss(0.05, 0.28)))
        c = p + off
        if blocked(c):
            continue
        yaw = rng.uniform(0, 6.283)
        tilt = rng.uniform(0.6, 1.5)
        s = rng.uniform(0.42, 0.68)
        # back to three.js coordinates for the page: (x, y, z) = (bx, bz, -by)
        LEAVES.append([round(c.x, 3), round(c.z, 3), round(-c.y, 3), round(yaw, 3), round(tilt, 3), round(s, 3)])
        hx, hy = 0.08 * s / 0.5, 0.15 * s / 0.5
        base_i = len(lverts)
        for (a, b2) in ((-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy)):
            q = Vector((a, b2, 0))
            q.rotate(__import__('mathutils').Euler((tilt, 0, yaw)))
            lverts.append(tuple(c + q))
        lfaces.append((base_i, base_i + 1, base_i + 2, base_i + 3))
lme.from_pydata(lverts, [], lfaces)
lme.materials.append(leaf_mat)
leaf_ob = bpy.data.objects.new('leaf_proxies', lme)
C_TREE.objects.link(leaf_ob)
json.dump({'base': [-7.4, 0.78, -6.6], 'leaves': LEAVES}, open(os.path.join(HERE, '..', 'atrium', 'assets', 'atrium-tree-leaves.json'), 'w'))

L = LAYOUT['lights']


def add_light(name, kind, col, loc, energy, color=(1, 1, 1), **kw):
    ld = bpy.data.lights.new(name, kind)
    ld.energy = energy
    ld.color = color
    for k, v in kw.items():
        setattr(ld, k, v)
    ob = bpy.data.objects.new(name, ld)
    ob.location = loc
    col.objects.link(ob)
    return ob


def aim(ob, target):
    d = (target - ob.location).normalized()
    ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()


# sky layer: the moon as a sun lamp (white: colour is applied live on the page)
key = add_light('key_moon', 'SUN', C_SKY, v3(*L['key']['from']), 3.0, angle=math.radians(1.5))
aim(key, v3(*L['key']['to']))
# the skylight: an area light filling the canopy opening, shining down
sky = add_light('skylight', 'AREA', C_SKY, v3(0, L['skylight']['y'], 0), 450.0, size=L['skylight']['size'], shape='SQUARE')
sky.rotation_euler = (0, 0, 0)  # area lights point down -Z by default

# lamps layer: warm uplights at the pillar bases, the terrace light
for (x, z) in L['uplights']:
    inward = 0.95 if z < -9 else 0
    side = 0.75 if x < -10 else (-0.75 if x > 10 else 0)
    lift = (1.38 if x < 0 else 1.08) if abs(x) > 10 and -2.6 < z < 4.4 else 0
    s = add_light('uplight', 'SPOT', C_LAMPS, v3(x + side, 0.4 + lift, z + inward), 220.0, spot_size=math.radians(58), spot_blend=0.8)
    aim(s, v3(x + side * 0.6, 8, z + inward * 0.4))
add_light('terrace_light', 'POINT', C_LAMPS, v3(*L['stepLight']), 60.0, shadow_soft_size=0.25)

# plinth layer: the projector lens, a small area light pointing up
lens = add_light('plinth_lens', 'AREA', C_PLINTH, v3(0, L['plinthLens']['y'] + 0.01, 0), 40.0, size=L['plinthLens']['size'], shape='SQUARE')
lens.rotation_euler = (math.pi, 0, 0)

# a dim night world so nothing is pitch black
world = bpy.context.scene.world or bpy.data.worlds.new('World')
bpy.context.scene.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.004, 0.005, 0.008, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0

# camera matching the page's opening view (fov 40, from (0.4, 1.25, 10.8) to (0, 3.35, 0))
cam_data = bpy.data.cameras.new('cam')
cam_data.angle_y = math.radians(40)
cam_data.sensor_fit = 'VERTICAL'
cam = bpy.data.objects.new('cam_index', cam_data)
cam.location = v3(0.4, 1.25, 10.8)
bpy.context.scene.collection.objects.link(cam)
aim(cam, v3(0, 3.35, 0))
bpy.context.scene.camera = cam

sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.render.resolution_x, sc.render.resolution_y = 1280, 800
result = {
    'concrete': len(C_CON.objects), 'steel': len(C_STEEL.objects),
    'tree_verts': len(tme.vertices), 'tips': len(tips), 'leaves': len(LEAVES),
    'sky': len(C_SKY.objects), 'lamps': len(C_LAMPS.objects), 'plinth': len(C_PLINTH.objects),
}
