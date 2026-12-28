# 3D 頭（六萬面、4K 貼圖）→ 遊戲用的低面數頭：切掉脖子以下、減面（臉留得多）、自己展開貼圖、把細節烘到新貼圖
# blender -b -P headlow.py -- 特徵點.json 名字 檔案.glb 輸出資料夾 頭高（公尺） [三角形數]
import bpy, bmesh, sys, json, math, numpy as np; from mathutils import Vector as V
a=sys.argv[sys.argv.index('--')+1:]; lm=json.load(open(a[0]))[a[1]]; glb,out,hh=a[2],a[3],float(a[4]); NT=int(a[5]) if len(a)>5 else 8200
W,Ht=1024,736   # 頭在 1024 貼圖裡佔的範圍（下面留給球鞋）
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; bpy.ops.import_scene.gltf(filepath=glb); hi=[o for o in sc.objects if o.type=='MESH'][0]; bpy.context.view_layer.objects.active=hi; hi.select_set(True); bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
s=hh/(lm['top']-lm['chin'][1]); cx=(lm['irL'][0]+lm['irR'][0])/2; M=np.array([v.co[:] for v in hi.data.vertices]); M=(M-[cx,0,lm['chin'][1]])*s; hi.data.vertices.foreach_set('co',M.astype('f4').ravel()); hi.data.update()   # 下巴高度＝0，公尺
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-6); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); hi.data.polygons.foreach_set('use_smooth',[True]*len(hi.data.polygons))
lo=hi.copy(); lo.data=hi.data.copy(); lo.name='low'; sc.collection.objects.link(lo); lo.data.materials.clear(); [lo.data.uv_layers.remove(u) for u in list(lo.data.uv_layers)]
bm=bmesh.new(); bm.from_mesh(lo.data); bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=(0,0,-.040),plane_no=(0,0,-1),clear_outer=True)
# 只留最大的一塊
seen=set(); best=[]
for v in bm.verts:
    if v in seen: continue
    st=[v]; comp=[]; seen.add(v)
    while st:
        x=st.pop(); comp.append(x)
        for e in x.link_edges:
            y=e.other_vert(x)
            if y not in seen: seen.add(y); st.append(y)
    if len(comp)>len(best): best=comp
kp=set(best); bmesh.ops.delete(bm,geom=[v for v in bm.verts if v not in kp],context='VERTS'); bm.to_mesh(lo.data); bm.free()
# 減面：五官和耳朵的面留得多
g=lo.vertex_groups.new(name='w'); f=lambda k:np.array([lm[k][0]-cx,lm[k][1]-lm['chin'][1]])*s; eL,eR,mo,no=[(f(p)+f(q))/2 for p,q in (('eLi','eLo'),('eRi','eRo'),('mL','mR'),('nose','nose'))]
for v in lo.data.vertices:
    x,y,z=v.co; w=.12
    if y<0:
        for c,r in ((eL,.030),(eR,.030),(mo,.036),(no,.030)): w=max(w,.12+.88*math.exp(-(((x-c[0])**2+(z-c[1])**2)/r**2)))
        w=max(w,.45*math.exp(-((z-.055)/.07)**2) if y<-.02 else 0)
    if abs(x)>.066 and .02<z<.13: w=max(w,.55)
    g.add([v.index],w,'REPLACE')
n0=len(lo.data.polygons); d=lo.modifiers.new('d','DECIMATE'); d.ratio=min(1,NT/n0); d.vertex_group='w'; d.vertex_group_factor=6; d.invert_vertex_group=True; bpy.context.view_layer.objects.active=lo; hi.select_set(False); lo.select_set(True); bpy.ops.object.modifier_apply(modifier='d')
t=lo.modifiers.new('t','TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t'); lo.data.polygons.foreach_set('use_smooth',[True]*len(lo.data.polygons))
# 展開：後腦正中間切一刀，兩隻耳朵不另外切
bm=bmesh.new(); bm.from_mesh(lo.data); bm.verts.ensure_lookup_table(); import heapq
crown=min(bm.verts,key=lambda v:abs(v.co.x)*3+abs(v.co.z-hh*.93)*1.5+abs(v.co.y+.02)*2 if v.co.z>hh*.8 else 9); bd=[v for v in bm.verts if v.is_boundary and v.co.y>0]; end=min(bd,key=lambda v:abs(v.co.x))
D={crown:0}; P={}; q=[(0,crown.index)]
while q:
    dd,i=heapq.heappop(q); v=bm.verts[i]
    if v==end: break
    if dd>D.get(v,9e9): continue
    for e in v.link_edges:
        u=e.other_vert(v); c=dd+e.calc_length()*(1+60*abs(u.co.x)+(8 if u.co.y<crown.co.y-.005 else 0)); 
        if c<D.get(u,9e9): D[u]=c; P[u]=(v,e); heapq.heappush(q,(c,u.index))
v=end
while v!=crown: v,e=P[v]; e.seam=True
bm.to_mesh(lo.data); bm.free(); lo.data.uv_layers.new(name='UV')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='MINIMUM_STRETCH',fill_holes=True,iterations=60); bpy.ops.object.mode_set(mode='OBJECT')
me=lo.data; U=np.zeros(len(me.loops)*2); me.uv_layers['UV'].data.foreach_get('uv',U); U=U.reshape(-1,2); L=np.zeros(len(me.loops),int); me.loops.foreach_get('vertex_index',L); C=np.array([v.co[:] for v in me.vertices])
# 轉正：臉朝上、左右不鏡射
A=C[L]; fr=A[:,1]<0; X=np.c_[A[fr][:,0],A[fr][:,2]-A[fr][:,2].mean()]; Y=U[fr]-U[fr].mean(0); u,_,vt=np.linalg.svd(Y.T@X); R=u@vt; U=(U-U[fr].mean(0))@R; mn,mx=U.min(0),U.max(0); r=(mx-mn); k=min((W-12)/r[0],(Ht-12)/r[1]); 
U=(U-mn)*k; U+=[(W-r[0]*k)/2,(Ht-r[1]*k)/2]; print('展開後大小',np.round(r*k),'鏡射' if np.linalg.det(R)<0 else '')
# 兩個方向各自撐滿（最多差兩成）
sx,sy=min(1.25,(W-12)/(r[0]*k)),min(1.25,(Ht-12)/(r[1]*k)); U=(U-[W/2,Ht/2])*[sx,sy]+[W/2,Ht/2]
# 臉放大、頭皮和脖子縮小：兩個方向各做一次平滑的密度重排，總大小不變
def dense(t,c,w,k,size):
    g=np.linspace(0,size,2001); d=1+k*np.exp(-np.abs((g-c)/w)**4); G=np.r_[0,np.cumsum((d[1:]+d[:-1])/2)]; G=G/G[-1]*(size-12)+6; return np.interp(t,g,G)
V3=C[L]; face=(V3[:,1]<-.03)&(V3[:,2]>.0)&(V3[:,2]<hh*.62)&(np.abs(V3[:,0])<.055); u0,u1=np.percentile(U[face],[1,99],axis=0); c=(u0+u1)/2; w=(u1-u0)/2*1.12; print('臉原本占',np.round(u1-u0))
lo_,hi_=U.min(0),U.max(0); U=(U-lo_)/(hi_-lo_)*[W,Ht]; c=(c-lo_)/(hi_-lo_)*[W,Ht]; w=w/(hi_-lo_)*[W,Ht]
U=np.c_[dense(U[:,0],c[0],w[0],1.9,W),dense(U[:,1],c[1],w[1],1.15,Ht)]; u0,u1=np.percentile(U[face],[1,99],axis=0); print('臉重排後占',np.round(u1-u0))
me.uv_layers['UV'].data.foreach_set('uv',(U/[W,Ht]).astype('f4').ravel())
# 烘貼圖
SS=2
def img(n,cs): i=bpy.data.images.new(n,W*SS,Ht*SS,alpha=False,float_buffer=False); i.colorspace_settings.name=cs; return i
B,N,RO=img('b','sRGB'),img('n','Non-Color'),img('r','Non-Color'); m=bpy.data.materials.new('low'); m.use_nodes=True; me.materials.append(m); tn=m.node_tree.nodes.new('ShaderNodeTexImage'); m.node_tree.nodes.active=tn
sc.render.engine='CYCLES'; sc.cycles.samples=1; sc.render.bake.use_selected_to_active=True; sc.render.bake.cage_extrusion=.006; sc.render.bake.max_ray_distance=.02; sc.render.bake.margin=10
hm=hi.data.materials[0].node_tree; pb=next(x for x in hm.nodes if x.type=='BSDF_PRINCIPLED'); O=next(x for x in hm.nodes if x.type=='OUTPUT_MATERIAL'); em=hm.nodes.new('ShaderNodeEmission'); hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active=lo
tn.image=N; bpy.ops.object.bake(type='NORMAL',normal_space='TANGENT')
hm.links.new(pb.inputs['Base Color'].links[0].from_socket,em.inputs[0]); hm.links.new(em.outputs[0],O.inputs[0]); tn.image=B; bpy.ops.object.bake(type='EMIT')
rl=pb.inputs['Roughness'].links
if rl: hm.links.new(rl[0].from_socket,em.inputs[0]); tn.image=RO; bpy.ops.object.bake(type='EMIT')
for i,n in ((B,'b'),(N,'n'),(RO,'r')): i.filepath_raw=f'{out}/{n}.png'; i.file_format='PNG'; i.save()
nr=np.zeros(len(me.loops)*3,'f4'); me.corner_normals.foreach_get('vector',nr); T=np.zeros(len(me.polygons)*3,int); me.polygons.foreach_get('vertices',T)
np.savez(f'{out}/low.npz',P=C,L=L,U=U/[W,Ht],N=nr.reshape(-1,3),s=s,cx=cx,chin=lm['chin'][1]); print('OK',a[1],'三角形',len(me.polygons),'點',len(C),'縮放',round(s,4))
