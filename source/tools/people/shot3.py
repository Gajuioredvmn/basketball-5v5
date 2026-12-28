# 看 3D 頭：blender -b -P shot3.py -- out.jpg a.glb b.glb…（正面、斜面、側面、背面）
import bpy, sys, math; from mathutils import Vector as V
a=sys.argv[sys.argv.index('--')+1:]; out=a[0]; bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; A=[0,40,90,180]; R=len(a)-1
for r,f in enumerate(a[1:]):
    for k,ang in enumerate(A):
        bpy.ops.object.select_all(action='DESELECT'); bpy.ops.import_scene.gltf(filepath=f); obs=[o for o in bpy.context.selected_objects if o.type=='MESH']; pts=[o.matrix_world@v.co for o in obs for v in o.data.vertices]; mn=V([min(p[i] for p in pts) for i in range(3)]); mx=V([max(p[i] for p in pts) for i in range(3)])
        if k==0: print(f,'tris',sum(len(o.data.loop_triangles) or len(o.data.polygons) for o in obs),[round(x,3) for x in (*mn,*mx)])
        e=bpy.data.objects.new('e',None); sc.collection.objects.link(e); s=1/(mx.z-mn.z); 
        for o in obs: o.parent=e
        c=(mn+mx)/2; e.scale=(s,)*3; e.rotation_euler=(0,0,math.radians(-ang)); bpy.context.view_layer.update(); w=e.matrix_world@c; e.location=(k*1.02-(len(A)-1)*.51-w.x,-w.y,-r*1.05-w.z)
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=len(A)*1.02; co=bpy.data.objects.new('c',cam); co.location=(0,-6,-(R-1)*.525); co.rotation_euler=(math.pi/2,0,0); sc.collection.objects.link(co); sc.camera=co
for loc,en in (((-3,-5,3),260),((4,-3,1),110),((0,5,3),160)):
    l=bpy.data.lights.new('l','AREA'); l.energy=en; l.size=3; o=bpy.data.objects.new('l',l); o.location=loc; o.rotation_euler=(V((0,0,-(R-1)*.5))-o.location).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(o)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.35,.37,.4,1)
sc.render.engine='CYCLES'; sc.cycles.samples=16; sc.cycles.use_denoising=True; W=1600; sc.render.resolution_x=W; sc.render.resolution_y=int(W*R*1.05/(len(A)*1.02)); sc.view_settings.view_transform='Standard'; sc.render.image_settings.file_format='JPEG'; sc.render.filepath=out; bpy.ops.render.render(write_still=True)
