# 正面正交、不打光的臉（給特徵點用）＋位置圖：blender -b -P front.py -- 輸出資料夾 名字=檔案.glb …
import bpy, sys, math, numpy as np, json; from mathutils import Vector as V; from mathutils.bvhtree import BVHTree
a=sys.argv[sys.argv.index('--')+1:]; out=a[0]; N=768
for it in a[1:]:
    n,f=it.split('='); bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; bpy.ops.import_scene.gltf(filepath=f); ob=[o for o in bpy.context.scene.objects if o.type=='MESH'][0]
    for m in ob.data.materials:
        nt=m.node_tree; b=next(x for x in nt.nodes if x.type=='BSDF_PRINCIPLED'); l=b.inputs['Base Color'].links[0].from_socket; e=nt.nodes.new('ShaderNodeEmission'); nt.links.new(l,e.inputs[0]); o=next(x for x in nt.nodes if x.type=='OUTPUT_MATERIAL'); nt.links.new(e.outputs[0],o.inputs[0])
    M=ob.matrix_world; P=np.array([M@v.co for v in ob.data.vertices]); top=P[:,2].max(); 
    # 頭的大小：頭頂往下找最寬（耳朵）再估；框只要包住整個臉
    R=.62*(P[:,2].max()-P[:,2].min())*.62; cz=top-R*.86; cx=0
    cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=2*R; co=bpy.data.objects.new('c',cam); co.location=(cx,-6,cz); co.rotation_euler=(math.pi/2,0,0); sc.collection.objects.link(co); sc.camera=co
    sc.render.engine='CYCLES'; sc.cycles.samples=4; sc.cycles.use_denoising=False; sc.render.resolution_x=sc.render.resolution_y=N; sc.view_settings.view_transform='Standard'; sc.render.film_transparent=False; w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.25,.25,.25,1); sc.render.filepath=f'{out}/{n}.png'; bpy.ops.render.render(write_still=True)
    t=BVHTree.FromPolygons([M@v.co for v in ob.data.vertices],[p.vertices[:] for p in ob.data.polygons]); Q=np.full((N,N,3),np.nan,np.float32)
    for y in range(0,N,2):
        for x in range(0,N,2):
            h=t.ray_cast(V((cx+((x+.5)/N*2-1)*R,-6,cz+(1-(y+.5)/N*2)*R)),V((0,1,0)))[0]
            if h: Q[y:y+2,x:x+2]=(h.x,h.z,-h.y)
    np.save(f'{out}/{n}.npy',Q); json.dump(dict(R=float(R),cx=cx,cy=float(cz),top=float(top)),open(f'{out}/{n}.json','w')); print('OK',n,round(R,3))
