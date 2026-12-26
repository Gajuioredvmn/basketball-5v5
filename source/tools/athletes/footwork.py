"""Author player-space corrective Actions in Blender 4.3.
blender -b -t 2 -P tools/athletes/footwork.py -- src/footwork-curves.js [controls.blend]

The controls are additive over the matched locomotion take. Y points up in
bone space, Z forward. Heel targets are consumed only in swing, before IK.
"""
import json
import math
from pathlib import Path
import sys
import bpy

# At 60 Hz. Pelvis travel in mm, spine turn in degrees, lead and trail
# toe corrections in mm (side, lift, forward). Positive X leads.
ACTIONS = {
    "plant": [
        (0, 0,0,0, 0,0,0, 0,0,0, 0,0,0),
        (4, -13,-18,4, 1,-2,1, 5,3,3, 0,0,0),
        (8, -19,-34,7, 3,1,-1, 19,9,7, 0,0,0),
        (13, 8,-24,11, 3,6,-4, 39,14,18, 0,0,0),
        (18, 25,-11,12, 2,4,-3, 21,4,15, 4,7,4),
        (24, 8,-4,6, 1,-1,-1, 0,0,0, 9,11,12),
        (30, 0,0,0, 0,0,0, 0,0,0, 0,0,0)],
    "slide": [
        (0, 0,0,0, 0,0,0, 0,0,0, 0,0,0),
        (5, -12,-20,-5, 1,0,-1, 14,6,0, 0,0,0),
        (11, 8,-29,-9, 2,3,-3, 49,12,1, 0,0,0),
        (18, 21,-19,-5, 1,2,-2, 26,3,0, -9,3,0),
        (24, 12,-23,-7, 1,-2,1, 0,0,0, -24,8,2),
        (30, 0,0,0, 0,0,0, 0,0,0, 0,0,0)],
    # Ball on the positive X side. Turn this shoulder away from pressure
    # while the other stays forward. A short back step precedes the gather.
    "retreat": [
        (0, 0,0,0, 0,0,0, 0,0,0, 0,0,0),
        (6, -9,-18,-6, 2,4,1, 12,7,-14, 0,0,0),
        (13, 1,-41,-21, 4,11,2, 34,15,-49, 0,0,0),
        (19, 14,-28,-18, 3,13,1, 23,4,-32, -4,3,1),
        (26, 11,-32,-9, 2,10,-1, 0,0,0, -21,11,-26),
        (32, 0,-12,-3, 1,6,0, 0,0,0, -12,4,-10),
        (38, 0,0,0, 0,0,0, 0,0,0, 0,0,0)]
}

def author():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 60
    scene.frame_start, scene.frame_end = 0, 38
    data = bpy.data.armatures.new('Footwork controls')
    rig = bpy.data.objects.new(data.name, data)
    scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for label, x, height, length in [('Pelvis',0,.94,.22), ('Ribs',0,1.16,.49),
                                     ('Lead',.2,.04,.13), ('Trail',-.2,.04,.13)]:
        bone = data.edit_bones.new(label)
        bone.head, bone.tail = (x,0,height), (x,0,height+length)
        if label == 'Ribs':
            bone.parent = data.edit_bones['Pelvis']
    bpy.ops.object.mode_set(mode='POSE')
    ctrl = rig.pose.bones
    ribs = ctrl['Ribs']
    ribs.rotation_mode = 'XYZ'
    anim = rig.animation_data_create()
    for name, keys in ACTIONS.items():
        action = anim.action = bpy.data.actions.new(name)
        action.use_fake_user = True
        for f, *row in keys:
            for name_b, i in [('Pelvis',0), ('Lead',6), ('Trail',9)]:
                b = ctrl[name_b]
                b.location = [v/1000 for v in row[i:i+3]]
                b.keyframe_insert('location', frame=f, group=name_b)
            ribs.rotation_euler = list(map(math.radians, row[3:6]))
            ribs.keyframe_insert('rotation_euler', frame=f, group='Ribs')
        for curve in action.fcurves:
            for key in curve.keyframe_points:
                key.interpolation = 'BEZIER'
                key.handle_left_type = key.handle_right_type = 'AUTO_CLAMPED'
            curve.update()
    return rig

def export(rig, path):
    rows = []
    for name in ACTIONS:
        action = rig.animation_data.action = bpy.data.actions[name]
        samples = []
        for f in range(0, int(action.frame_range[1])+1, 2):
            bpy.context.scene.frame_set(f)
            bones = rig.evaluated_get(bpy.context.evaluated_depsgraph_get()).pose.bones
            values = [*bones['Pelvis'].location, *bones['Ribs'].rotation_euler,
                      *bones['Lead'].location, *bones['Trail'].location]
            samples.append([round(x*1000) for x in values])
        assert not any(samples[0]+samples[-1]) and any(samples[5])
        rows.append('export const '+name+' = '+json.dumps(samples, separators=(',',':')).replace('],[','],\n  [')+';')
    Path(path).write_text('// Blender 4.3 · tools/athletes/footwork.py · 30 Hz, mm and mrad\n'+'\n'.join(rows)+'\n')

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--')+1:]
    controls = author()
    export(controls, args[0])
    if len(args)>1:
        bpy.context.scene.frame_set(13)
        bpy.ops.wm.save_as_mainfile(filepath=args[1], compress=True)
