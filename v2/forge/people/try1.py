import sys; sys.path.insert(0,'/home/claude/work/forge/people')
import bpy, numpy as np, math
from base import *
V,T,F,FT,G=load()
S=[{'head/head-square':.5,'chin/chin-width-decr|incr':.4,'nose/nose-scale-horiz-decr|incr':.3},
   {'head/head-oval':.6,'eyes/*-eye-scale-decr|incr':.25,'mouth/mouth-scale-horiz-decr|incr':-.3},
   {'head/head-round':.6,'cheek/*-cheek-volume-decr|incr':.4,'nose/nose-width1-decr|incr':.4},
   {'head/head-rectangular':.6,'chin/chin-height-decr|incr':.4,'cheek/*-cheek-bones-decr|incr':.6}]
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
def mat(n,c,r=.5):
    m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*[(x/255)**2.2 for x in c],1); b.inputs['Roughness'].default_value=r; return m
M=[mat('skin',(205,155,122),.52),mat('eye',(238,236,232),.12),mat('lash',(18,14,12),.6)]
def part(name,v,sel,m,x0):
    fs=[F[i] for i in np.nonzero(sel)[0]]; u=sorted({i for f in fs for i in f}); ix={a:b for b,a in enumerate(u)}
    me=bpy.data.meshes.new(name); me.from_pydata([(v[i][0]+x0,-v[i][2],v[i][1]) for i in u],[],[[ix[i] for i in f] for f in fs]); me.materials.append(m)
    for p in me.polygons: p.use_smooth=True
    o=bpy.data.objects.new(name,me); sc.collection.objects.link(o)
    if name!='lash': o.modifiers.new('s','SUBSURF').render_levels=1
    return o
for k,s in enumerate(S):
    v,miss=shape(V,s); 
    if miss: print('沒有這些項目',miss)
    body=G=='body'; top=v[[i for f,g in zip(F,G) if g=='body' for i in f]][:,1].max(); keep=np.array([min(v[i][1] for i in f)>top-.36 for f in F]); v=v-np.array([0,top-.12,0])
    if k==0: print('身高',round(float(top-v.min()-top+.12),3)); 
    for a in range(2):
        import copy
        r=[0,math.radians(48)][a]; c,sn=math.cos(r),math.sin(r); w=np.stack([v[:,0]*c+v[:,2]*sn,v[:,1],-v[:,0]*sn+v[:,2]*c],1)
        off=(k*2+a-3.5)*.27
        part('body',w,body&keep,M[0],off); part('eye',w,np.char.endswith(G.astype(str),'-eye')&np.char.startswith(G.astype(str),'helper'),M[1],off); part('lash',w,np.char.find(G.astype(str),'eyelashes')>=0,M[2],off)
cam=bpy.data.cameras.new('c'); cam.lens=85; cam.type='ORTHO'; cam.ortho_scale=2.2; co=bpy.data.objects.new('c',cam); co.location=(0,-4,.0); co.rotation_euler=(math.pi/2,0,0); sc.collection.objects.link(co); sc.camera=co
for loc,e,sz in (((-1.6,-3,2.2),120,1.5),((2.6,-2,1.2),45,2)):
    l=bpy.data.lights.new('l','AREA'); l.energy=e; l.size=sz; o=bpy.data.objects.new('l',l); o.location=loc; o.rotation_euler=(__import__('mathutils').Vector((0,0,0))-o.location).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(o)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.18,.2,.23,1)
sc.render.engine='CYCLES'; sc.cycles.samples=24; sc.cycles.use_denoising=True; sc.render.resolution_x=2000; sc.render.resolution_y=400; sc.view_settings.view_transform='Standard'; sc.render.filepath='/tmp/head/try1.png'; bpy.ops.render.render(write_still=True)
