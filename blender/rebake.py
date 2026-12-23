# Rebuilds the atrium from atrium-layout.json and re-bakes its light, in a
# background Blender (an open Blender window isn't touched). About 2 minutes.
#   /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/rebake.py
#   cwebp -q 88 -m 6 atrium/assets/atrium-lightmap.png -o atrium/assets/atrium-lightmap.webp
# It keeps the brightness scale in atrium-lightmap.json, so the page needs no retuning.
import bpy, json, os
B = os.path.dirname(os.path.abspath(__file__)) + '/'
g=globals(); g['__file__']=B+'build_atrium.py'
exec(open(B+'build_atrium.py').read(), g)
print('BUILD', g['result'])
prefs=bpy.context.preferences.addons['cycles'].preferences
try:
    prefs.compute_device_type='METAL'; prefs.get_devices()
    for d in prefs.devices: d.use=True
    bpy.context.scene.cycles.device='GPU'
except Exception as e: print('GPU?',e)
exec(open(B+'bake_atrium.py').read(), g)
print('PREP', g['prepare']())
stats,px,size=g['bake_all'](size=2048,samples=128)
print('STATS',stats)
sc=json.load(open(g['OUT']+'/atrium-lightmap.json'))['scale']
print(g['save_packed'](px,size,sc)); print(g['export']())
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=B+'atrium-bake.blend')
print('ALLDONE')
