"""Post-skin trapezius and clavicle motion shared by the kit and upper body.

Evaluate the same smooth displacement as chars.js and contact.cpp. The
chest frame includes player scale. Its local Z is vertical in Blender.
"""
import math
import bpy
import numpy as np
from mathutils import Matrix


def strap_profile(obj, height):
    """Store the rest-space extent of the top binding on the jersey."""
    mesh = obj.data
    xyz = np.empty((len(mesh.vertices), 3), np.float32)
    mesh.vertices.foreach_get('co', xyz.ravel())
    x, _, z = (xyz*(2.14/height)).T
    def smooth(a, b, v):
        u = np.clip((v-a)/(b-a), 0, 1)
        return u*u*(3-2*u)
    attr = mesh.attributes.new('bridge_weight', 'FLOAT', 'POINT')
    attr.data.foreach_set('value', 1-smooth(1.79, 1.843, z))
    if not obj.name.startswith('Jersey'):
        return
    ease = .011*smooth(1.716, 1.782, z)*smooth(.077, .126, np.abs(x))
    attr = mesh.attributes.new('strap_ease', 'FLOAT', 'POINT')
    attr.data.foreach_set('value', ease)


def shoulder_graph(chest, motion):
    graph = bpy.data.node_groups.new('Shoulder contour', 'GeometryNodeTree')
    for direction in ('INPUT', 'OUTPUT'):
        graph.interface.new_socket(name='Geometry', in_out=direction, socket_type='NodeSocketGeometry')
    def node(tag, col, row):
        n = graph.nodes.new(tag)
        n.location = (col*210, row*245)
        return n
    def plug(src, dest):
        if isinstance(src, (int, float)):
            dest.default_value = src
        else:
            graph.links.new(src, dest)
    def op(mode, a, b, col, row):
        n = node('ShaderNodeMath', col, row)
        n.operation = mode
        plug(a, n.inputs[0])
        if b is not None:
            plug(b, n.inputs[1])
        return n.outputs[0]
    def mul(a, b, col, row):
        return op('MULTIPLY', a, b, col, row)
    def ramp(x, lo, hi, col, row):
        n = node('ShaderNodeMapRange', col, row)
        n.interpolation_type = 'SMOOTHSTEP'
        plug(x, n.inputs[0])
        plug(lo, n.inputs[1])
        plug(hi, n.inputs[2])
        return n.outputs[0]
    def info(obj, row):
        n = node('GeometryNodeObjectInfo', -5, row)
        n.inputs['Object'].default_value = obj
        return n.outputs
    def transform(v, m, col):
        n = node('FunctionNodeTransformPoint', col, 0)
        plug(v, n.inputs[0])
        plug(m, n.inputs[1])
        return n.outputs[0]
    def split(v, col, row):
        n = node('ShaderNodeSeparateXYZ', col, row)
        plug(v, n.inputs[0])
        return n.outputs
    frame = info(chest, 0)['Transform']
    controls = split(info(motion, 3)['Location'], -4, 3)
    inv = node('FunctionNodeInvertMatrix', -4, 0)
    plug(frame, inv.inputs[0])
    pos = node('GeometryNodeInputPosition', -4, -1).outputs[0]
    local = split(transform(pos, inv.outputs[0], -3), -2, 0)
    x = op('ABSOLUTE', local[0], None, -1, 0)
    side = node('GeometryNodeSwitch', -1, 2)
    side.input_type = 'FLOAT'
    plug(op('GREATER_THAN', local[0], 0., -2, 2), side.inputs['Switch'])
    plug(controls[1], side.inputs['False'])
    plug(controls[0], side.inputs['True'])
    lift = side.outputs[0]
    edge = node('GeometryNodeInputNamedAttribute', -2, -3)
    edge.data_type = 'FLOAT'
    edge.inputs['Name'].default_value = 'strap_ease'
    width = mul(op('GREATER_THAN', x, .065, 0, -5), op('LESS_THAN', x, .34, 0, -6), 1, -5)
    band = mul(op('GREATER_THAN', local[2], 1.65, 0, -7),
               op('LESS_THAN', local[2], 1.97, 0, -8), 1, -7)
    amount = mul(edge.outputs['Attribute'], ramp(lift, .33, .64, 0, -4), 1, -4)
    ease = mul(amount, mul(width, band, 2, -6), 3, -4)
    y = op('ADD', local[2], ease, 4, -4)
    depth = op('ABSOLUTE', op('SUBTRACT', local[1], .045, 0, 4), None, 1, 4)
    low = op('ADD', 1.689, mul(.016, lift, 0, 2), 1, 2)
    high = op('ADD', 1.768, mul(.018, lift, 0, 3), 1, 3)
    w = mul(ramp(x, .065, .125, 2, 0), ramp(x, .303, .188, 2, 1), 3, 0)
    w2 = mul(ramp(y, low, high, 2, 2), ramp(y, 1.958, 1.878, 2, 3), 3, 2)
    w3 = mul(ramp(depth, .165, .087, 2, 4), controls[2], 3, 4)
    window = mul(mul(w, w2, 4, 1), w3, 5, 1)
    rest = node('GeometryNodeInputNamedAttribute', 5, 3)
    rest.data_type = 'FLOAT'
    rest.inputs['Name'].default_value = 'bridge_weight'
    window = mul(window, rest.outputs['Attribute'], 6, 1)
    peak = op('ADD', 1.815, mul(.046, lift, 2, -2), 3, -2)
    slope = mul(.012, ramp(x, .16, .264, 2, -1), 3, -1)
    ridge = op('SUBTRACT', peak, slope, 4, -1)
    amount = mul(.71, op('SUBTRACT', ridge, y, 5, -1), 6, -1)
    result = node('ShaderNodeCombineXYZ', 11, 0)
    plug(local[0], result.inputs[0])
    plug(local[1], result.inputs[1])
    plug(op('ADD', y, mul(amount, window, 9, 0), 10, 0), result.inputs[2])
    move = node('GeometryNodeSetPosition', 13, 0)
    plug(transform(result.outputs[0], frame, 12), move.inputs['Position'])
    plug(node('NodeGroupInput', 12, 1).outputs[0], move.inputs['Geometry'])
    plug(move.outputs[0], node('NodeGroupOutput', 14, 0).inputs[0])
    return graph


def bake_shoulders(scene, transforms, height, curve):
    def control(name):
        obj = bpy.data.objects.new(name, None)
        scene.collection.objects.link(obj)
        obj.empty_display_size = .012
        obj.hide_render = True
        return obj
    chest = control('Shoulder frame')
    motion = control('Clavicle lift')
    chest.scale = (height/2.14,)*3
    chest.rotation_mode = 'QUATERNION'
    count = len(transforms)+1
    track = np.zeros((count, 7), dtype=np.float32)
    track[0, 3] = 1
    C = Matrix.Rotation(math.pi/2, 4, 'X')
    inv = C.inverted()
    T = Matrix.Translation((-12.725, 0, 0))
    prev = None
    for i, value in enumerate(transforms[:, 3], 1):
        m = T @ C @ Matrix(value.tolist()) @ inv
        q = m.to_quaternion()
        if prev is not None and q.dot(prev)<0:
            q.negate()
        prev = q
        track[i, :3], track[i, 3:] = m.translation[:], q[:]
    curve(chest, 'location', track[:, :3], 'Chest')
    curve(chest, 'rotation_quaternion', track[:, 3:], 'Chest')
    lift = np.zeros((count, 3), dtype=np.float32)
    for i, bone in enumerate([6, 10]):
        outer = transforms[:, bone, :3, :3] @ np.array([(.998 if i==0 else -.998), 0, -.065])
        u = np.clip(((outer*transforms[:, 3, :3, 1]).sum(1)-.025)/.405, 0, 1)
        lift[1:, i] = u*u*(3-2*u)
    lift[1:, 2] = 1.
    curve(motion, 'location', lift, 'Clavicles')
    graph = shoulder_graph(chest, motion)
    for obj in scene.objects:
        if obj.type == 'MESH' and obj.name.startswith(('Upper body', 'Jersey')):
            strap_profile(obj, height)
            obj.modifiers.new('Shoulder contour', 'NODES').node_group = graph
