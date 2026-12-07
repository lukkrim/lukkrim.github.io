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
    'sky': len(C_SKY.objects), 'lamps': len(C_LAMPS.objects), 'plinth': len(C_PLINTH.objects),
}
