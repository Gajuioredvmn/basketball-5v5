"""Check the evaluated HU50 Blender shot. Reports contacts on both sides of cloth."""
import bpy
from mathutils.bvhtree import BVHTree

scene=bpy.context.scene
rig=next(o for o in scene.objects if o.type=='ARMATURE')
assert len(rig.pose.bones)==52
assert all(i.packed_file for i in bpy.data.images if i.source=='FILE')

def mesh(prefix):
    return next(o for o in scene.objects if o.type=='MESH' and o.name.startswith(prefix))

ball=mesh('Ball')
upper,jersey,shorts=map(mesh,['Upper body','Jersey','Shorts'])
legs=[mesh(s+' • quad') for s in 'LR']
finish=scene['Finish frame']
contact=[]
through=False
clearance=[]
rim=mesh('Rim')
hands=mesh('Hands')
rim_hits=[]
rim_ball=[]
def world_tree(o,graph):
    evaluated=o.evaluated_get(graph)
    data=evaluated.data
    M=evaluated.matrix_world
    return BVHTree.FromPolygons([M @ v.co for v in data.vertices],[p.vertices[:] for p in data.polygons])
for frame in range(1,scene.frame_end+1):
    scene.frame_set(frame)
    graph=bpy.context.evaluated_depsgraph_get()
    tree={o:BVHTree.FromObject(o,graph) for o in [upper,jersey,shorts,*legs]}
    # Animated rim is in object space. Test actual triangle pairs in world space.
    rail=world_tree(rim,graph)
    tree[hands]=BVHTree.FromObject(hands,graph)
    for o,body in tree.items():
        count=len(rail.overlap(body))
        if count:rim_hits.append((frame,o.name,count))
    rim_ball.append((rail.find_nearest(ball.location)[3]-.12,frame))
    a=len(tree[upper].overlap(tree[jersey]))
    b=sum(len(tree[leg].overlap(tree[shorts])) for leg in legs)
    if a or b:contact.append((frame,a,b))
    if frame in (1,finish):
        print('Frame',frame,'upper / shirt',a,'leg / shorts',b)
    if frame>=finish and not through and ball.location.z<3.048 and ball.location.xy.length<.11:
        through=True
    if through and .45<ball.location.z<2.62:
        for o in tree:
            dist=tree[o].find_nearest(ball.location)[3]-.12
            clearance.append((dist,frame,o.name))
print('Rim intersections',rim_hits)
print('Minimum rim-ball clearance (m, frame)',min(rim_ball))
print('Cloth contact frames (frame, upper, leg)',contact)
assert through and clearance
print('Closest post-net ball distance (m, frame, object)',min(clearance))
assert min(clearance)[0]>=-.001

assert not rim_hits and min(rim_ball)[0]>=0
