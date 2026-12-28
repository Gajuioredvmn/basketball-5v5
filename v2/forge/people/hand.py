"""用 Blender 做一雙細緻的手。輸入 hand-rig 的低模（毫米；+X 指尖、+Y 手背、+Z 拇指側），關節與指長不動。
輸出：/tmp/hand/hand.blend、低模的新外形 low2.json、烘好的細節圖 detail.png（左半手背、右半手心：R 高低、G 膚色深淺、B 指甲）。"""
import bpy, bmesh, json, numpy as np, math, sys
from mathutils import Vector
from mathutils.bvhtree import BVHTree
L=json.load(open('/tmp/hand/low.json')); P0=np.array([[v[k] for k in 'xyz'] for v in L['vertices']],float); F=np.array(L['faces']).reshape(-1,3)
FG=[(np.array([x,y,z],float),l,r) for x,y,z,l,r in L['fingers']]; TH=(np.array([60,-12,42.]),np.array([70,-9,45.]),15.)
TL=math.hypot(70,45); TX=np.array([70/TL,45/TL])           # 拇指在俯視面上的方向
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); G=lambda x,s:np.exp(-(x/s)**2)
def digits(x,z):
    """每一點在各指上的座標：s 離指根幾公釐、l 指長、q 橫向（-1~1）、r 半寬"""
    o=[]
    for c,l,r in FG: o.append((x-c[0],l,(z-c[2])/r,r))
    s=(x-60)*TX[0]+(z-42)*TX[1]; q=((x-60)*TX[1]-(z-42)*TX[0]); w=18+(13-18)*ss(.1,.57,s/TL); o.append((s,TL,q/w,w)); return o
JT=[(.5,.775)]*4+[(.545,.545)]                                # 指節位置（骨頭就在 0.5）
def macro(P,side):
    """大形：指節略粗、指腹飽滿、指尖收尖、掌骨頭隆起、虎口拉順。side：1 手背、-1 手心"""
    D=np.zeros_like(P); x,z=P[:,0],P[:,2]
    for k,(s,l,q,r) in enumerate(digits(x,z)):
        t=s/l; on=ss(.10,.24,t)*(np.abs(q)<1.35)*(t<1.06); 
        if k==4: on=on*ss(.28,.42,t)
        a,b=JT[k]; wide=.030*G(t-a,.075)+(.020*G(t-b,.06) if k<4 else 0)-.022*G(t-(a+b)/2,.06)*(k<4)-.030*G(t-.33,.09)
        tip=ss(.86,1.0,t); lat=q*r*(wide-.16*tip**1.5)*on
        ax=np.array([0,1.]) if k<4 else np.array([TX[1],-TX[0]]); D[:,0]+=lat*ax[0]; D[:,2]+=lat*ax[1]
        pad=.9*G(t-.64,.075)*(k<4)+1.5*G(t-(.885 if k<4 else .82),.085)+1.0*G(t-.33,.10); c=np.sqrt(np.clip(1-q*q,0,1))
        D[:,1]+=on*c*np.where(side>0,-1.25*ss(.80,.93,t)+.7*G(t-a,.05)+.35*G(t-b,.04)*(k<4),-pad)
        if k<4: D[:,1]+=(side>0)*(2.1*G(s-1,8)*G(q,.95)*(1 if k!=3 else .8)-1.3*G(s+2,9)*G(np.abs(q)-1.45,.4))
    return D
def seg(x,z,pts):
    d=np.full(x.shape,1e9); u=np.zeros(x.shape); n=len(pts)-1
    for i in range(n):
        a,b=np.array(pts[i],float),np.array(pts[i+1],float); e=b-a; t=np.clip(((x-a[0])*e[0]+(z-a[1])*e[1])/(e@e),0,1); h=np.hypot(x-a[0]-t*e[0],z-a[1]-t*e[1]); m=h<d; d[m]=h[m]; u[m]=((i+t)/n)[m]
    return d,u
def curve(p,n=24):
    p=np.array(p,float); q=np.vstack([2*p[0]-p[1],p,2*p[-1]-p[-2]]); o=[]
    for i in range(len(p)-1):
        for t in np.linspace(0,1,n,endpoint=False): a,b,c,d=q[i:i+4]; o.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return np.array(o+[p[-1]])
LINES=[([(101,47),(84,30),(58,13),(30,6),(6,8)],1.0),([(99,46),(90,30),(79,8),(68,-13),(56,-31)],.85),([(107,14),(96,-4),(90,-24),(89,-45)],.9),([(70,2),(48,-3),(26,-4)],.35),([(-4,30),(-6,8),(-5,-14),(-3,-34)],.7),([(3,26),(2,4),(2,-22)],.4)]
rng=np.random.default_rng(7)
def detail(x,z,side):
    """細節：回傳（高低公釐, 膚色 -1~1, 指甲 0~1）"""
    h=np.zeros(x.shape); c=np.zeros(x.shape); n=np.zeros(x.shape); wob=.35*np.sin(x*.9+z*.5)+.25*np.sin(z*1.7-x*.35)
    for k,(s,l,q,r) in enumerate(digits(x,z)):
        t=s/l; on=ss(.12,.2,t)*(np.abs(q)<1.12)*(t<1.04); a,b=JT[k]; fade=np.exp(-np.abs(q/.92)**5)
        if k==4: on=on*ss(.36,.46,t)
        if side>0:
            for j,(o,d) in enumerate(((-4.6,.16),(-2.5,.27),(-.3,.36),(1.9,.30),(3.9,.19))):       # 近端指節：一圈一圈彎的皺摺
                g=G(s-a*l-o-np.sign(o+.01)*1.5*q*q+wob*.45,.42+.10*(j%2)); h-=on*fade*d*g*(.8+.2*np.sin(q*5+j*2.1)); c-=on*fade*.34*d*g
            c-=on*.20*G(s-a*l,5.2)*fade; h+=on*fade*.16*G(s-a*l,5)
            if k<4:
                for o,d in ((-1.5,.15),(.1,.22),(1.7,.14)): g=G(s-b*l-o-np.sign(o)*.8*q*q+wob*.3,.34); h-=on*fade*d*g; c-=on*fade*.3*d*g
                c-=on*.10*G(s-b*l,3.6)*fade
            n0,n1=(.838,.966) if k<4 else (.775,.955); ln=(n1-n0)*l; m=(s-(n0+n1)/2*l)/(ln/2); W=(.555 if k<4 else .60)*r     # 指甲：甲根圓、兩側平行、前緣微彎
            y_=np.abs(q)*r; rc=W*.92; mm=m*ln/2; dx=np.maximum(-(mm+ln/2-rc),0); sd=np.where(dx>0,np.hypot(dx,np.maximum(y_-(W-rc),0))-rc,y_-W); sd=np.maximum(sd,mm-ln/2+.09*y_**2/W); e=ss(.20,-.16,sd)*(t<1.0); n=np.maximum(n,e)
            h+=e*(.10+.16*np.sqrt(np.clip(1-(y_/W)**2,0,1))); sideways=ss(.75,.35,m); h-=.42*G(sd-.30,.30)*sideways; h+=.30*G(sd-1.15,.60)*sideways; c-=.36*G(sd-.28,.36)*sideways
            h-=.30*G(sd-.35,.4)*(1-sideways); c+=e*.06+e*.50*ss(.70,.84,m)+e*.24*G(np.hypot(m+.95,y_/W*.95),.40)+(1-e)*.05*G(sd-1.4,.9)*sideways
        else:
            for o,d,w in (((-.9,.42,.5),(1.3,.34,.42)) if k<4 else ((-.8,.36,.5),(1.2,.26,.4))): g=G(s-a*l-o+wob*.5+.5*q*q,w); h-=on*fade*d*g; c-=on*fade*.55*d*g
            if k<4:
                g=G(s-b*l+wob*.4,.48); h-=on*fade*.38*g; c-=on*fade*.22*g
                for o,d in ((-.7,.34),(1.0,.26)): g=G(s-.215*l-o+wob*.4,.5); h-=on*fade*d*g; c-=on*fade*.5*d*g
            c+=on*(.16*G(t-.90,.07)+.07*G(t-.64,.06)); ph=np.hypot((s-.90*l)*.9,q*r*1.15)+.9*np.sin(2.2*np.arctan2(q*r,s-.9*l)); h+=on*.030*np.sin(ph*6.6)*ss(.80,.86,t)*fade   # 指紋
    if side<0:
        for p,d in LINES: D_,u=seg(x+wob*.4,z+wob*.4,curve(p)); f=ss(0,.10,u)*ss(1,.86,u); g=G(D_,.62); h-=.52*d*f*g; c-=.27*d*f*g; h+=.13*d*f*G(D_-1.9,1.2)
        for i in range(46):                                                                              # 掌心細紋
            a0=rng.uniform(0,math.pi); cx,cz=rng.uniform(4,98),rng.uniform(-38,40); le=rng.uniform(5,15); u=(x-cx)*math.cos(a0)+(z-cz)*math.sin(a0); v=-(x-cx)*math.sin(a0)+(z-cz)*math.cos(a0); g=G(v+.03*u*u/le*3,.30)*G(u,le*.6); h-=.085*g; c-=.04*g
        c+=.12*G(np.hypot((x-52)/30,(z-34)/15),1)+.10*G(np.hypot((x-50)/34,(z+31)/11),1)+.12*G(np.hypot((x-101)/9,(z+2)/44),1)-.05*G(np.hypot((x-62)/26,(z+2)/16),1)
    else:
        for cx,_,cz,*_ in L['fingers']:
            u=(x-cx); c-=.13*G(np.hypot(u,(z-cz)),8.5)
            for o in (-3.6,-1.6,.5,2.7): g=G(u-o-.02*(z-cz)**2*np.sign(o)+wob*.6,.42)*G(z-cz,7.5); h-=.12*g; c-=.05*g
        for i,(y0,z0) in enumerate(((20,24),(16,1),(20,-22))): D_,u=seg(x,z,curve([(8,z0*.45),(38,z0*.7+3*(-1)**i),(66,z0*.95),(92,z0*1.12+4*(-1)**i)])); g=G(D_,1.7)*ss(0,.2,u)*ss(1,.75,u); h+=.17*g; c-=.05*g; seed=0   # 手背血管
        cr=np.sin(x*2.3+.8*np.sin(z*1.1))*np.sin(z*2.0+.9*np.sin(x*.8)); h+=.028*cr
    return h,c,n
if __name__=='__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
    # 三角形兩兩併回四邊形再細分
    me=bpy.data.meshes.new('hand'); me.from_pydata([tuple(p) for p in P0],[],[tuple(int(i) for i in f) for f in F]); ob=bpy.data.objects.new('hand',me); sc.collection.objects.link(ob); bm=bmesh.new(); bm.from_mesh(me)
    bmesh.ops.join_triangles(bm,faces=bm.faces,angle_face_threshold=3.1,angle_shape_threshold=3.1); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.normal_update()
    low_n=np.array([v.normal[:] for v in bm.verts]); bm.to_mesh(me); bm.free(); print('四邊形',len(me.polygons))
    side=np.where(low_n[:,1]>=0,1,-1); P1=P0+macro(P0,side); 
    # 虎口：食指側的折痕拉順（只動掌緣和拇指根的點）
    adj=[set() for _ in P0]; [(adj[a].add(b),adj[b].add(a)) for f in F for a,b in ((f[0],f[1]),(f[1],f[2]),(f[2],f[0]))]
    w=np.maximum(G(np.linalg.norm((P0-np.array([74,-8,40]))/np.array([34,26,16]),axis=1),1)*.85,G(np.linalg.norm((P0-np.array([108,-3,47]))/np.array([17,22,9]),axis=1),1)*.8)
    for _ in range(6): Q=np.array([P1[list(a) or [i]].mean(0) for i,a in enumerate(adj)]); P1+=(Q-P1)*w[:,None]*.6
    # 折進去的面：把折角兩邊的點往鄰居中間拉，攤平為止（手腕切口不動）
    ed={}
    for t,f in enumerate(F):
        for a,b in ((f[0],f[1]),(f[1],f[2]),(f[2],f[0])): ed.setdefault((min(a,b),max(a,b)),[]).append(t)
    ed=[(e,q) for e,q in ed.items() if len(q)==2]
    def folds(P,lim):
        n=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); n/=np.linalg.norm(n,axis=1)[:,None]+1e-9
        return [(float(n[q[0]]@n[q[1]]),e,q) for e,q in ed if n[q[0]]@n[q[1]]<lim and 60<P[e[0]][0]<108 and P[e[0]][2]>32]   # 只處理虎口；指縫裡的折面看不到
    n0=len(folds(P1,.1))
    for it in range(120):
        bad=folds(P1,.30)
        if not bad: break
        hot=set()
        for _,e,q in bad: hot|=set(e)|set(F[q[0]])|set(F[q[1]])
        Q=P1.copy()
        for i in hot:
            if adj[i]: Q[i]+=(P1[list(adj[i])].mean(0)-P1[i])*.30
        P1=Q
    print('折面',n0,'→',len(folds(P1,.1)),'最尖',min([1]+[b[0] for b in folds(P1,2)]),'次數',it)
    # 不能比原本的手厚太多：握球、抓框、閃球的距離都是照原本的表面調的
    T0=BVHTree.FromPolygons([tuple(p) for p in P0],[tuple(int(i) for i in f) for f in F]); fat=0
    for i in range(len(P1)):
        for _ in range(3):
            c_,n_,_i,d_=T0.find_nearest(Vector(P1[i])); v=Vector(P1[i])-c_; out=v.dot(n_) if d_>1e-6 else 0
            if out<=.8: break
            fat+=1; P1[i]=np.array(c_+v*(.75/d_))
    print('收回過厚的點',fat)
    for i,p in enumerate(P1): me.vertices[i].co=p
    json.dump({'p':P1.round(3).tolist(),'move':float(np.abs(P1-P0).max())},open('/tmp/hand/low2.json','w')); print('外形最大移動 %.1f 毫米'%np.linalg.norm(P1-P0,axis=1).max())
    m=ob.modifiers.new('sub','SUBSURF'); m.levels=m.render_levels=int(sys.argv[1]) if len(sys.argv)>1 else 5; dg=bpy.context.evaluated_depsgraph_get(); hi=bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); N=len(hi.vertices); V=np.empty(N*3); hi.vertices.foreach_get('co',V); V=V.reshape(-1,3); Nn=np.empty(N*3); hi.vertices.foreach_get('normal',Nn); Nn=Nn.reshape(-1,3)
    up=ss(-.25,.25,Nn[:,1]); A=detail(V[:,0],V[:,2],1); rng=np.random.default_rng(7); B=detail(V[:,0],V[:,2],-1); H,C,NL=[a*up+b*(1-up) for a,b in zip(A,B)]; V2=V+Nn*H[:,None]; hi.vertices.foreach_set('co',V2.ravel()); hi.update(); print('細模',N,'點')
    np.savez('/tmp/hand/hi.npz',V=V2,C=C,NL=NL)
    if '--nr' in sys.argv: sys.exit()
    col=hi.color_attributes.new('col','FLOAT_COLOR','POINT'); k=np.array([.62,.36,.25]); sk=np.clip(k[None]*(1+C[:,None]*np.array([.75,1.0,1.1])),0,1); nail=np.array([.74,.47,.38])[None]*(1+C[:,None]*np.array([.35,.6,.7])); rgb=sk*(1-NL[:,None])+np.clip(nail,0,1)*NL[:,None]; col.data.foreach_set('color',np.c_[rgb,.55-.32*NL].ravel())
    for p in hi.polygons: p.use_smooth=True
    o2=bpy.data.objects.new('hand • high',hi); sc.collection.objects.link(o2); ob.hide_render=True
    mt=bpy.data.materials.new('skin'); mt.use_nodes=True; nt=mt.node_tree; bs=nt.nodes['Principled BSDF']; at=nt.nodes.new('ShaderNodeVertexColor'); at.layer_name='col'; nt.links.new(at.outputs[0],bs.inputs['Base Color']); nt.links.new(at.outputs[1],bs.inputs['Roughness']); bs.inputs['Subsurface Weight'].default_value=.12; bs.inputs['Subsurface Radius'].default_value=(4,1.6,.8); hi.materials.append(mt)
    c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.ortho_scale=235; co=bpy.data.objects.new('c',c); sc.collection.objects.link(co); sc.camera=co; wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; wd.node_tree.nodes['Background'].inputs[0].default_value=(.10,.115,.135,1)
    ls=[]
    for e,sz in ((2.4,.25),(.8,.6)): l=bpy.data.lights.new('s','SUN'); l.energy=e; l.angle=sz; q=bpy.data.objects.new('s',l); sc.collection.objects.link(q); ls.append(q)
    sc.render.engine='CYCLES'; sc.cycles.samples=20; sc.cycles.use_denoising=True; sc.render.resolution_x=900; sc.render.resolution_y=620; sc.view_settings.view_transform='Standard'
    bpy.ops.wm.save_as_mainfile(filepath='/tmp/hand/hand.blend')
    ctr=Vector((100,0,22))
    for nm,d in (('back',(0,1,0)),('palm',(0,-1,0)),('side',(.15,.35,1))):
        d=Vector(d).normalized(); up_=Vector((0,0,1)) if abs(d.y)>.9 else Vector((0,1,0)); x_=up_.cross(d).normalized(); y_=d.cross(x_); from mathutils import Matrix
        co.matrix_world=Matrix.Translation(ctr+d*400)@Matrix((x_,y_,d)).transposed().to_4x4()
        for q,v in zip(ls,((d*.75+x_*-.8+y_*.6),(d*.6+x_*.9-y_*.2))): q.rotation_euler=v.normalized().to_track_quat('Z','Y').to_euler()
        sc.render.filepath=f'/tmp/hand/{nm}.png'; bpy.ops.render.render(write_still=True)
