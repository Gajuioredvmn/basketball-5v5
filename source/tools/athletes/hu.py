"""Blender 4.3: the Hu Tianyou prototype. Units metres. Y up in game, Z up in Blender."""
import bpy, sys, json, math
from pathlib import Path
from mathutils import Matrix,Vector as V
from math import sin,cos,pi,sqrt,exp
root=Path(sys.argv[sys.argv.index('--')+1]).absolute()
load=lambda f:json.loads((root/f).read_text())
meta=load('rig.json')
donor=load('donor.json')
grade=None
if '--grade' in sys.argv:
    sys.path.insert(0,str(Path(__file__).resolve().parent))
    from fit import Grade
    grade=Grade(root,meta,donor)
    meta=grade.ref
    donor=grade.original
J=list(map(V,meta['jp']))
names=meta['bones']+[side+joint for side in 'LR' for joint in ('ShoulderAssist','Swing','UpperTwist')]+['LAxilla','RAxilla']
meta['parents'] += [6]*3+[10]*3+[6,10]
J.extend([J[7]]*3+[J[11]]*3+[J[7],J[11]])
C=Matrix.Rotation(pi/2,4,'X')
def xyz(v):return V((v[0],-v[2],v[1]))
def invxyz(v):return [v[0],v[2],-v[1]]
def sat(x):return min(1,max(0,x))
def mix(a,b,t):return a+(b-a)*t
def smooth(a,b,t):
    u=sat((t-a)/(b-a));return u*u*(3-2*u)
def bell(t,c,w):return exp(-((t-c)/w)**2)
def blend(a,b,t):
    if isinstance(a,int):a={a:1}
    if isinstance(b,int):b={b:1}
    return {i:mix(a.get(i,0),b.get(i,0),t) for i in set(a)|set(b)}
def spine(y):
    for i in range(3):
        if y<=J[i+1].y:return blend(i,i+1,smooth(J[i].y-.03,J[i+1].y+.03,y))
    return {3:1.}
def collar(x,y):
    return blend(spine(y),6 if x>0 else 10,smooth(.045,.205,abs(x))*smooth(1.55,1.745,y))
def profile(rows,t):
    for a,b in zip(rows,rows[1:]):
        if t<=b[0]:return [mix(x,y,sat((t-a[0])/(b[0]-a[0]))) for x,y in zip(a[1:],b[1:])]
    return rows[-1][1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
scene.render.fps=60
scene.view_settings.view_transform='Standard'
scene.name='HU 50   |   KAOHSIUNG'
def group(name):
    c=bpy.data.collections.new(name);scene.collection.children.link(c);return c
rigs=group('00   •   Motion')
skin=group('01   •   Anatomy')
cloth=group('02   •   Uniform')
donors=group('03   •   Meshy')
def material(name,col,tex=None,number=False):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    rgb=tuple((c/255)**2.2 for c in col)+(1,)
    m.diffuse_color=rgb
    nt=m.node_tree; shader=nt.nodes.get('Principled BSDF'); shader.inputs['Base Color'].default_value=rgb
    shader.inputs['Roughness'].default_value=.74
    if tex and (not number or '--save' in sys.argv):
        img=nt.nodes.new('ShaderNodeTexImage');img.location=(-650,320)
        img.image=bpy.data.images.load(str(root/tex),check_existing=True); img.image.pack()
        node=img
        if number:
            node=nt.nodes.new('ShaderNodeMixRGB');node.location=(-310,320)
            node.inputs[1].default_value=rgb
            nt.links.new(img.outputs[1],node.inputs[0]);nt.links.new(img.outputs[0],node.inputs[2])
            img.extension='CLIP'
        if name.startswith('Meshy'):
            # Blend out the scanned pigmentation before the bottom neck loop.
            mask=nt.nodes.new('ShaderNodeAttribute')
            mask.attribute_name='Blend to skin';mask.location=(-635,70)
            mixnode=nt.nodes.new('ShaderNodeMixRGB');mixnode.location=(-330,340)
            nt.links.new(mask.outputs['Fac'],mixnode.inputs[0])
            nt.links.new(node.outputs[0],mixnode.inputs[1]);mixnode.inputs[2].default_value=rgb
            node=mixnode
        nt.links.new(node.outputs[0],shader.inputs[0])
    if name.startswith(('Meshy','Skin')):
        shader.inputs['Roughness'].default_value=.57
        shader.inputs['Subsurface Weight'].default_value=.075
        shader.inputs['Subsurface Scale'].default_value=.006
    else:
        shader.inputs['Sheen Weight'].default_value=.15
        coord=nt.nodes.new('ShaderNodeTexCoord');coord.location=(-930,-370)
        weave=nt.nodes.new('ShaderNodeTexNoise');weave.location=(-710,-370)
        weave.inputs['Scale'].default_value=810
        weave.inputs['Detail'].default_value=1.7
        bump=nt.nodes.new('ShaderNodeBump');bump.location=(-310,-350)
        bump.inputs['Distance'].default_value=.0003;bump.inputs['Strength'].default_value=.24
        nt.links.new(coord.outputs['Object'],weave.inputs['Vector'])
        nt.links.new(weave.outputs['Fac'],bump.inputs['Height'])
        nt.links.new(bump.outputs['Normal'],shader.inputs['Normal'])
    return m
blue=(29,63,145);gold=(242,193,78)
card=load('card.json') if '--take' in sys.argv else None
if card:
    blue=tuple(bytes.fromhex(card['pri']))
    gold=tuple(bytes.fromhex(card['trim']))
mats=[material('Meshy • Hu',meta['tint'],'hu.webp'),material('Skin',meta['tint']),material('Home • rib knit',blue),material('Binding',gold),material('Home • print',blue,'type.png',True),material('Socks',(242,242,236))]
rig=bpy.data.armatures.new('Hu • 44 joints')
obj=bpy.data.objects.new('HU 50   |   Rig',rig);rigs.objects.link(obj)
obj.show_in_front=False;rig.display_type='STICK'
bpy.context.view_layer.objects.active=obj;obj.select_set(True);bpy.ops.object.mode_set(mode='EDIT')
for i,(name,parent) in enumerate(zip(names,meta['parents'])):
    b=rig.edit_bones.new(name);b.head=xyz(grade.jp[i] if grade and i<44 else grade.map(J[i]) if grade else J[i])
    kids=[j for j,p in enumerate(meta['parents']) if p==i]
    b.tail=xyz(grade.jp[kids[0]] if grade and kids[0]<44 else grade.map(J[kids[0]]) if grade else J[kids[0]]) if kids else b.head+(xyz(J[i]-J[parent]).normalized()*.038)
    if i==5:b.tail=b.head+V((0,0,.23))
    if parent>=0:b.parent=rig.edit_bones[names[parent]]
bpy.ops.object.mode_set(mode='OBJECT')
obj.select_set(False)
verts=[];tris=[];parts={};drape_keys=[]
def cloth_keys(o,part):
    # Same rest-space displacement as the game's uniform shader, before skinning.
    o.shape_key_add(name='Tailoring',from_mix=False)
    directions=['Sway X','Lift','Sway Z','Left leg','Right leg','Left rise','Right rise','Flex L','Flex R']
    for k,name in enumerate(directions):
        if (part.mat==4 and k>=3) or (part.mat==2 and k==1):continue
        key=o.shape_key_add(name=name,from_mix=False)
        key.slider_min=-1
        for i,r in enumerate(part.v):
            shirt,hem=[x/255 for x in r['sway'][:2]]
            left=r['p'][0]>0
            mask=shirt+.65*hem
            d=V((0,0,0))
            if k==0:d.x=mask
            if k==1:d.y=shirt
            if k==2:d.z=mask
            if 3<=k<=6 and left==(k in (3,5)):
                if k<5:d.z=hem
                else:d.y=.55*hem
            if k>=7 and left==(k==7):
                d.y=.108*r['sway'][2]/255
                d.z=.012*r['sway'][2]/255
            key.data[i].co+=xyz(d)*(.02 if k<7 else 1)
        key.keyframe_insert('value',frame=1)
        drape_keys.append((k,key))

def contour(p,k):
    # Use player-scale coordinates. Slope from neck to acromion, preserve
    # the bony corner and carry the pec into the anterior axillary fold.
    x,y,z=(a/k for a in p)
    u=abs(x)
    if y<1.26 or y>1.853 or u<.014:return p
    face=smooth(-.034,.030,z)
    if u<.25 and y>1.493:
        ridge=1.713+.174*u-.011*bell(u,.146,.042)
        crest=bell(y,ridge,.010)*smooth(.014,.071,u)*smooth(.219,.169,u)
        hollow=bell(y,ridge+.026,.017)*bell(u,.082,.060)
        z+=face*(.0048*crest-.0036*hollow)
        trap=bell(u,.105,.06)*smooth(.056,.086,u)*smooth(1.732,1.79,y)*smooth(1.853,1.814,y)
        y+=.010*trap*(1-.65*face)
        z-=.0038*trap*face
    # Narrow the deltopectoral interval obliquely instead of ringing the arm.
    t=(u-.24)*1.06+(1.724-y)*2.83
    out=(u-.24)*.936+(y-1.724)*.351
    taper=bell(t,.31,.22)*smooth(.005,.065,out)
    cap=bell(t,.09,.19)*smooth(.016,.072,out)
    fold=bell(u,.21+.46*(1.69-y),.014)*bell(y,1.659,.063)*face
    y-=.0062*cap+.0018*taper
    x-=math.copysign(.0037*cap+.0032*taper,x)
    z+=.003*bell(u,.19,.037)*bell(y,1.621,.052)*face-.0062*fold
    if .3<t<1.37 and u>.243:
        # Preserve the triceps tendon and a small bony elbow point.
        z+=face*(.0038*bell(t,.60,.15)-.0045*bell(t,.945,.070))
        z-=.004*bell(t,.999,.105)*smooth(-.077,-.112,z)
    return [x*k,y*k,z*k]

class Part:
    def __init__(self,name,cat,mat=1):
        self.name=name;self.cat=cat;self.mat=mat;self.v=[];self.faces=[];self.visible=[];self.atlas={}
    def add(self,p,weights,trim=0,ao=1,lag=0,hem=0,arm=0,original=None):
        if isinstance(weights,int):weights={weights:1}
        pairs=sorted(weights.items(),key=lambda x:-x[1])[:4]
        total=sum(v for i,v in pairs)
        js=[i for i,v in pairs]; ws=[round(v/total*255) for i,v in pairs];ws[0]+=255-sum(ws)
        rec={'p':list(p),'j':js+[0]*(4-len(js)),'w':ws+[0]*(4-len(ws)),
            'mat':[[0,64,192,192,192,124][self.mat],round(255*sat(trim)),round(255*sat(ao)),round(255*sat(arm))],
            'sway':[round(255*sat(lag)),round(255*sat(hem)),0,0]}
        if original is not None:
            x,y,z=p
            if self.name.startswith('Hands'):
                wr=9 if x>0 else 13
                axis=(J[wr]-J[wr-1]).normalized()
                w=(V(p)-J[wr]).dot(axis)
                centre=J[wr]+axis*w
                rec['p']=list(V(p).lerp(centre,smooth(-.005,-.065,w)*.52))
                rec['mat'][1]=round(255*smooth(.032,-.015,w))
            if self.name.startswith('Shoes'):
                ank=16 if x>0 else 20
                c=J[ank].lerp(J[ank-1],(y-J[ank].y)/(J[ank-1].y-J[ank].y))
                rec['p']=list(V(p).lerp(c,smooth(.23,.29,y)*.55))
                rec['mat'][2]=round(255*smooth(.288,.215,y))
            for k in ('uv','orig','j','w'):rec[k]=donor[k][original]
        self.v.append(rec);return len(self.v)-1
    def face(self,f,visible=True):
        self.faces.append(f);self.visible.append(visible)
    def link(self,a,b,flip=False,wrap=True,show=True):
        for i in range(len(a) if wrap else len(a)-1):
            j=(i+1)%len(a)
            f=[a[i],a[j],b[j],b[i]]
            self.face(f[::-1] if flip else f,show)
    def finish(self):
        if grade:grade.fit(self)
        if self.name.startswith('Upper body'):
            k=(grade.H if grade else meta['H'])/2.14
            for v in self.v:
                if v['mat'][0]==64:v['p']=contour(v['p'],k)
        mesh=bpy.data.meshes.new(self.name);mesh.from_pydata([xyz(r['p']) for r in self.v],[],self.faces)
        mesh.update();mesh.calc_loop_triangles()
        o=bpy.data.objects.new(self.name,mesh);self.cat.objects.link(o)
        for m in mats:mesh.materials.append(m)
        uv=mesh.uv_layers.new(name='Kit UV')
        if self.atlas:
            mask=mesh.attributes.new('Blend to skin','FLOAT','POINT')
            for i,r in enumerate(self.v):mask.data[i].value=r['mat'][1]/255
        # Average the normals split at texture islands on the palm. Leave
        # the finger joints and contact vertices in their fitted positions.
        hand=self.name.startswith('Hands')
        if hand:
            normal={}
            def locus(v):return tuple(round(x,5) for x in v.co)
            for v in mesh.vertices:
                key=locus(v)
                normal[key]=normal.get(key,V())+v.normal
        groups=[o.vertex_groups.new(name=n) for n in names]
        for i,r in enumerate(self.v):
            r['n']=invxyz(normal[locus(mesh.vertices[i])].normalized() if hand else mesh.vertices[i].normal)
            for j,w in zip(r['j'],r['w']):
                if w:groups[j].add([i],w/255,'REPLACE')
        for face in mesh.polygons:
            face.use_smooth=True
            face.material_index=0 if face.index in self.atlas else 3 if self.mat in (2,4) and sum(self.v[v]['mat'][1] for v in face.vertices)>127*len(face.vertices) else self.mat
            for l in face.loop_indices:
                r=self.v[mesh.loops[l].vertex_index];x,y,z=r['p']
                if face.index in self.atlas:
                    u,v=self.atlas[face.index][mesh.loops[l].vertex_index]
                    uv.data[l].uv=(u/65535,1-v/65535)
                elif 'uv' in r:
                    u,v=r['uv'];uv.data[l].uv=(u/65535,1-v/65535)
                elif self.mat==4:
                    front=face.normal.y<0
                    uv.data[l].uv=((x*(1 if front else -1)/(.445*(grade.scale if grade else 1))+.5+(0 if front else 1))*.5, (y/(grade.scale if grade else 1)-1.438)/.445+.5)
                else:uv.data[l].uv=(x,y)
        if self.mat in (2,4) and '--save' in sys.argv:cloth_keys(o,self)
        mod=o.modifiers.new('Game • deformation','ARMATURE');mod.object=obj
        # Keep full bodies for editing. Cull only the layers covered by the uniform on export.
        remap={};start=len(tris)
        for t in mesh.loop_triangles:
            if not self.visible[t.polygon_index]:continue
            idx=[]
            for i in t.vertices:
                # Only split at material and texture seams in the GPU buffer.
                # The editable model keeps a single welded head and neck.
                r=self.v[i];key=(i,None)
                if t.polygon_index in self.atlas:
                    uv=self.atlas[t.polygon_index][i];key=(i,tuple(uv))
                    r=dict(r,uv=uv,mat=[0,r['mat'][1],255,0])
                if key not in remap:remap[key]=len(verts);verts.append(r)
                idx.append(remap[key])
            tris.append(idx)
        if self.cat==skin:
            # Keep covered anatomy editable. Render the same layers as in
            # the game, also when opening the standalone Blender file.
            mask=o.vertex_groups.new(name='Visible in kit')
            mask.add(sorted({key[0] for key in remap}),1.,'REPLACE')
            hide=o.modifiers.new('Uniform • covered skin','MASK')
            hide.vertex_group=mask.name
        parts[self.name]=[start,len(tris)-start]
        return o
def graft(name,keep):
    a=Part(name,donors,0);idx={}
    for f in donor['f']:
        if not all(keep(donor['p'][i],donor['j'][i][0]) for i in f):continue
        for i in f:
            if i not in idx:idx[i]=a.add(donor['p'][i],5,original=i)
        a.face([idx[i] for i in f])
    a.finish()

graft('Hands • Meshy K2',lambda p,j:abs(p[0])>.41 and p[1]<1.218)
if grade:donor=grade.head
graft('Shoes • Meshy '+meta.get('id','k2').upper(),lambda p,j:p[1]<.319)
# Rib cage, pectorals, upper traps and the neck taper into the lower jaw.
a=Part('Torso + neck',skin)
chest=[(.976,.092,.081,-.048),(1.01,.155,.109,-.048),(1.075,.190,.130,-.046),(1.14,.190,.128,-.042),(1.20,.177,.12,-.039),(1.265,.167,.114,-.035),(1.34,.17,.112,-.033),(1.405,.18,.117,-.033),(1.475,.195,.127,-.034),(1.53,.207,.134,-.035),(1.57,.215,.138,-.037),(1.61,.222,.14,-.04),(1.65,.229,.134,-.042),(1.68,.236,.126,-.042),(1.715,.246,.113,-.044),(1.743,.239,.095,-.044),(1.763,.210,.084,-.047),(1.78,.156,.077,-.049),(1.797,.109,.077,-.051),(1.811,.088,.079,-.054),(1.831,.079,.078,-.054),(1.851,.075,.082,-.05),(1.878,.077,.078,-.048),(1.908,.062,.065,-.04)]
prev=None
for y,rx,rz,z0 in chest:
    row=[]
    for i in range(48):
        u=2*pi*i/48;x=rx*sin(u)*(1-.106*bell(y,1.579,.076)*abs(sin(u))**6);f=cos(u)
        pec=.014*bell(abs(x),.113,.083)*bell(y,1.604,.052)*max(0,f)
        neck=smooth(1.77,1.834,y)
        # From the sternum to the mastoid, with the clavicle just below.
        tendon=.022+.035*smooth(1.735,1.86,y)
        z=z0+rz*f+pec+max(0,f)*(
            .008*bell(abs(x),tendon,.014)*smooth(1.699,1.79,y)
            +.006*bell(y,1.718+.13*abs(x),.012)*smooth(.0,.055,abs(x))
            -.007*bell(x,0,.032)*bell(y,1.72,.032))
        W=blend(collar(x,y),blend(4,5,smooth(1.81,1.89,y)),neck)
        row.append(a.add((x,y,z),W,ao=.97-.12*neck))
    if prev:a.link(prev,row,show=y>1.555)
    prev=row
volumes=[a]
# Axis-aligned sections sampled around each bone. Bias deltoids forward and the triceps back.
for h,sg in enumerate([1,-1]):
    sh=7+h*4;el=sh+1;wr=sh+2;tw=22+h
    side='L' if h==0 else 'R'
    a=Part(side+' • upper arm + forearm',skin)
    prev=None
    # Cross-sections along the humerus and radius in the rest pose.
    # Lateral is measured outwards on both sides. The deltoid insertion
    # runs obliquely into the lateral septum, not around the whole arm.
    sections=[(-.24,.012,.013),(-.205,.036,.038),(-.15,.053,.056),
        (-.084,.066,.070),(0,.073,.077),(.12,.074,.080),(.21,.073,.081),
        (.30,.070,.078),(.40,.066,.073),(.52,.063,.070),(.62,.061,.067),
        (.72,.057,.062),(.83,.050,.053),(.93,.049,.050),(1,.051,.052),
        (1.07,.050,.050),(1.17,.055,.054),(1.26,.056,.055),
        (1.37,.053,.051),(1.51,.047,.045),(1.65,.041,.039),
        (1.79,.037,.034),(1.90,.036,.032),(1.96,.035,.032),
        (2.005,.035,.032),(2.035,.028,.027)]
    for k in range(70):
        t=mix(-.24,2.035,k/69)
        rx,rz=profile(sections,t)
        up=(J[el]-J[sh]).normalized();lo=(J[wr]-J[el]).normalized()
        c=J[sh]+(J[el]-J[sh])*t if t<=1 else J[el]+(J[wr]-J[el])*(t-1)
        d=up.lerp(lo,smooth(.78,1.25,t)).normalized()
        r=V((0,0,1)).cross(d).normalized();q=d.cross(r)
        row=[]
        for i in range(32):
            u=2*pi*i/32;f=cos(u);l=sin(u)*sg
            outer=max(0,l);front=max(0,f);back=max(0,-f)
            # Three bellies fan out from the acromion. Keep the interval
            # between deltoid and pec, and the groove above the biceps.
            form=.004*bell(t,.19,.198)*outer**2
            form+=.0038*bell(t,.18,.18)*front**3
            form-=.003*bell(t,.23,.18)*bell(l,.62,.21)*front
            form-=.003*bell(t,.365+.112*l,.082)*abs(f)
            form+=.010*bell(t,.576,.178)*front**4
            form+=.0064*bell(t,.504+.10*l,.245)*back**3
            form-=.0031*bell(t,.56,.155)*bell(f,.36,.23)*outer
            form+=.004*bell(t,.714,.126)*outer**3
            # Brachioradialis crosses the lateral elbow, then narrows
            # towards the thumb. Leave a shallow cubital fossa anteriorly.
            form+=.0065*bell(t,1.17,.24)*bell(f,.30+.61*(t-1),.42)*outer
            form-=.0045*bell(t,.951,.080)*front**3
            form+=.0058*bell(t,1.016,.064)*back**5
            form+=.004*bell(t,.984,.058)*abs(l)**6
            form+=.005*bell(t,1.25,.165)*max(0,-l)**3
            form+=.0028*bell(t,1.40,.211)*back**3
            form+=.0016*bell(t,1.68,.24)*cos(5*u-2.7*t)*abs(f)
            pt=c+r*((rx+form)*sin(u))+q*((rz+form)*f)
            # Broader bend on the outside of the elbow, faster transfer on
            # the crease. Avoid a hard hinge or a full twist at the cuff.
            hinge=smooth(.80+.053*f,1.2-.053*f,t)
            W=blend(sh,blend(el,tw,smooth(1.04,1.80,t)*.94),hinge)
            W=blend(W,wr,smooth(1.815,2.022,t)*.92)
            W=blend(W,sh-1,.46*smooth(.21,-.22,t)*smooth(.45,-.77,l))
            ao=.976-.09*bell(t,.32,.22)*max(0,-l)-.115*bell(t,.95,.075)*front
            ao-=.053*bell(t,.38+.095*l,.075)*abs(f)+.046*bell(t,.57,.16)*back
            row.append(a.add(pt,W,ao=ao,arm=1))
        if prev:a.link(prev,row,flip=True)
        else:a.face(row)
        prev=row
    a.face(row[::-1]);volumes.append(a)
    # Clavicular attachment stays with the shoulder girdle during abduction.
    a=Part(side+' • shoulder girdle',skin)
    prev=None
    for dx,dy,rz in [(.10,.033,.045),(.138,.055,.062),(.16,.061,.070),(.18,.059,.065),(.20,.052,.057),(.215,.043,.046),(.229,.028,.032),(.244,.014,.013)]:
        row=[]
        for i in range(24):
            u=i*pi/12
            y=1.700+.024*smooth(.12,.25,dx)+dy*cos(u)
            W=blend(3,sh-1,smooth(.09,.218,dx))
            row.append(a.add((dx*sg,y,-.044+rz*sin(u)),W,arm=.75,ao=.97))
        if prev:a.link(prev,row,flip=sg<0)
        prev=row
    volumes.append(a)
    a=Part(side+' • athletic tape',cloth,5);prev=None
    d=(J[wr]-J[el]).normalized();r=V((0,0,1)).cross(d).normalized();q=d.cross(r)
    # A fitted terry cuff rests proximal to the palm. Keep its rim on
    # the forearm instead of shearing it with wrist flexion.
    for t,rad in [(-.063,.038),(-.062,.042),(-.060,.043),(-.057,.043),
                  (-.054,.042),(-.033,.041),(-.021,.041),(-.018,.042),
                  (-.015,.042),(-.013,.040),(-.012,.035)]:
        row=[]
        for i in range(32):
            u=pi*i/16
            W=blend(tw,wr,.16+.29*smooth(-.062,-.012,t))
            a0=t+.007+.0011*sin(3*u+1)
            rad0=rad+.0015*smooth(-.05,-.01,t)
            row.append(a.add(J[wr]+d*a0+r*(rad0*sin(u))+q*(.935*rad0*cos(u)),W,
                             ao=.86 if t<-.055 or t>-.021 else .97))
        if prev:a.link(prev,row,flip=True)
        prev=row
    a.finish()
    hip=14+h*4;knee=hip+1;ank=hip+2
    a=Part(side+' • quadriceps + calf',skin);prev=None
    for t,rx,rz in [(-.14,.085,.081),(0,.103,.109),(.18,.108,.119),(.35,.106,.115),(.5,.098,.108),(.66,.089,.094),(.8,.077,.081),(.91,.069,.071),(1,.067,.071),(1.09,.067,.068),(1.21,.072,.079),(1.33,.076,.083),(1.45,.074,.081),(1.56,.064,.068),(1.69,.044,.042),(1.8,.032,.034),(1.9,.024,.029)]:
        c=J[hip].lerp(J[knee],t) if t<1 else J[knee].lerp(J[ank],t-1)
        row=[]
        for i in range(24):
            u=i*pi/12;f=cos(u)
            calf=.028*bell(t,1.34,.255);x=rx*sin(u)+.007*sg*bell(t,1.32,.15)
            z=rz*f-calf+.011*bell(t,1,.09)*max(f,0)**2
            W=blend(hip,knee,smooth(.81,1.18,t))
            row.append(a.add(c+V((x,0,z)),W))
        if prev:a.link(prev,row,flip=True,show=t>.68 and t<1.56)
        prev=row
    a.finish()
    a=Part(side+' • ribbed sock',cloth,5);prev=None
    for y,rad in [(.203,.038),(.224,.048),(.239,.050),(.246,.052),(.253,.05),(.264,.052),(.269,.053),(.274,.051),(.297,.052),(.318,.055),(.346,.065),(.368,.071),(.390,.075),(.406,.076),(.415,.076),(.426,.077),(.431,.076),(.434,.072)]:
        c=J[ank].lerp(J[knee],(y-J[ank].y)/(J[knee].y-J[ank].y));row=[]
        for i in range(32):
            u=pi*i/16
            row.append(a.add((c.x+rad*sin(u),y,c.z-.017+rad*1.055*cos(u)),knee,ao=.99 if y<.398 else .91))
        if prev:a.link(prev,row)
        prev=row
    a.finish()
# Blend deltoids, upper arms, chest, traps and the neck into a single skin.
# Close each input volume before the union. Only the hidden trunk is culled at export.
def unify(pieces):
    import bmesh
    from mathutils.kdtree import KDTree
    refs=[];faces=[]
    for part in pieces:
        idx=len(refs)
        for face in part.faces:faces.append([v+idx for v in face])
        refs+=part.v
    tree=KDTree(len(refs))
    for i,r in enumerate(refs):tree.insert(xyz(r['p']),i)
    tree.balance()
    m=bpy.data.meshes.new('Sculpt')
    m.from_pydata([xyz(v['p']) for v in refs],[],faces)
    bm=bmesh.new();bm.from_mesh(m)
    bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary],sides=0)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(m);bm.free()
    ob=bpy.data.objects.new('Sculpt',m);skin.objects.link(ob)
    bpy.context.view_layer.objects.active=ob;ob.select_set(True)
    m.remesh_voxel_size=.0055
    bpy.ops.object.voxel_remesh()
    mod=ob.modifiers.new('Smooth transitions','SMOOTH')
    mod.factor=.80;mod.iterations=4
    bpy.ops.object.modifier_apply(modifier=mod.name)
    mod=ob.modifiers.new('Game density','DECIMATE')
    mod.ratio=min(1,12100/len(ob.data.vertices))
    bpy.ops.object.modifier_apply(modifier=mod.name)
    m=ob.data
    bm=bmesh.new();bm.from_mesh(m)
    bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),
        plane_co=(0,0,1.810),plane_no=(0,0,1),clear_outer=True,dist=.0001)
    bmesh.ops.remove_doubles(bm,verts=[v for v in bm.verts if v.is_boundary],dist=.0025)
    bm.to_mesh(m);bm.free();m.update()
    from collections import defaultdict
    adj=[set() for v in m.vertices]
    for e in m.edges:
        i,j=e.vertices;adj[i].add(j);adj[j].add(i)
    ws=[]
    for v in m.vertices:
        W=defaultdict(float)
        for _,i,d in tree.find_n(v.co,9):
            r=refs[i];w=1/(d+.007)**2.5;W[-1]+=w
            for j,k in zip(r['j'],r['w']):
                if k:W[j]+=w*k/255
            W[-2]+=w*r['mat'][2]/255;W[-3]+=w*r['mat'][3]/255
        total=W.pop(-1);ws.append({k:t/total for k,t in W.items()})
    for _ in range(4):
        nxt=[]
        for i,nb in enumerate(adj):
            W=defaultdict(float)
            for j in nb:
                for k,r in ws[j].items(): W[k]+=.59*r/len(nb)
            for k,r in ws[i].items():W[k]+=.41*r
            nxt.append(W)
        ws=nxt
    a=Part('Upper body + Meshy '+meta.get('id','k2').upper()+' head',skin)
    for v,W in zip(m.vertices,ws):
        # Distribute the transition across the existing scapular half-rotation.
        x,y,z=invxyz(v.co);side=int(x<0);sh=7+side*4
        if abs(x)>.115 and y>1.43:
            # The cap follows clavicle elevation and pure swing. Twist enters
            # progressively down the humerus, leaving the chest facing forward.
            helper=44+3*side
            dist=(V((x,y,z))-J[sh]).dot((J[sh+1]-J[sh]).normalized())
            axilla=smooth(1.71,1.58,y)
            u=smooth(mix(.146,.175,axilla),mix(.306,.268,axilla),abs(x))
            # Retain the acromion with the collar during full elevation.
            u=mix(u,smooth(.155,.322,abs(x)),smooth(1.686,1.79,y))
            # Blend along the humerus as well as across the clavicle.
            # Otherwise elbow elevation leaves a ridge on the inner arm.
            shaft=smooth(.036,.178,dist)*smooth(.198,.245,abs(x))
            u+=shaft*(1-u)
            mid=2*u*(1-u)
            target=blend(3,sh-1,smooth(.08,.212,abs(x))*smooth(1.528,1.716,y))
            target={j:t*(1-u)**2 for j,t in target.items()}
            pit=.53*smooth(1.72,1.602,y)*smooth(.118,.022,abs(z+.054))
            target[helper]=mid*(1-pit)
            target[50+side]=mid*pit
            twist=smooth(.045,.327,dist)
            target[helper+1]=u*u*max(0,1-2*twist)
            target[helper+2]=u*u*(1-abs(1-2*twist))
            target[sh]=u*u*max(0,2*twist-1)
            amount=smooth(.115,.15,abs(x))*smooth(1.454,1.522,y)
            if y<1.603:
                target=blend(spine(y),target,max(smooth(.192,.234,abs(x)),smooth(1.536,1.603,y)))
            for j in set(target)|set(W):
                if j>=0:W[j]=mix(W.get(j,0),target.get(j,0),amount)
        ao=W.pop(-2);arm=W.pop(-3)
        # Shape the trapezius underneath the binding and lightly hollow
        # the clavicular fossa under the sternocleidomastoid.
        x,y,z=invxyz(v.co)
        pad=smooth(.065,.106,abs(x))*smooth(.189,.135,abs(x))*smooth(1.725,1.8,y)
        y-=pad*.008
        z-=pad*.005*smooth(-.042,.025,z)
        x*=1-.061*bell(y,1.559,.065)*smooth(.115,.182,abs(x))*smooth(.22,.195,abs(x))
        a.add((x,y,z),W,ao=ao,arm=arm)
    # Diffuse along the surface only. Vertices across the axillary gap are
    # neighbours in space but must never share upper-arm weights.
    for _ in range(7):
        prev=a.v
        new=[]
        for i,v in enumerate(prev):
            x,y,z=v['p']
            f=smooth(1.402,1.532,y)*smooth(.102,.174,abs(x))
            if f<.01:new.append(v);continue
            W=defaultdict(float)
            for j in [i,*adj[i]]:
                other=prev[j]
                dw=1-.64*f if j==i else .64*f/len(adj[i])
                for k,w in zip(other['j'],other['w']):
                    if w:W[k]+=dw*w
            E=sorted(W,key=W.get,reverse=True)[:4]
            ws=[round(255*W[k]/sum(W[r] for r in E)) for k in E];ws[0]+=255-sum(ws)
            new.append(dict(v,j=E+[0]*(4-len(E)),w=ws+[0]*(4-len(ws))))
        a.v=new
    for poly in m.polygons:
        x,y,z=invxyz(poly.center)
        # Clearance behind the sides of the jersey. Keep the inner
        # surface of each arm, including the underside of the biceps.
        a.face(list(poly.vertices),y>1.537 or abs(x)>.220)
    bpy.data.objects.remove(ob,do_unlink=True)
    attach_head(a)
    a.finish()

def attach_head(a):
    # Both cut lines are simple cycles. Walk them in anatomical order, so a
    # texture seam or a concave edge under the jaw cannot reverse the stitching.
    def boundary(first):
        edge={}
        for face in a.faces[first:]:
            for i,j in zip(face,face[1:]+face[:1]):
                if (j,i) in edge:del edge[j,i]
                else:edge[i,j]=1
        if first and grade:
            # Some heads have individual locks below the jaw or a UV split
            # at the crown. Only the main nape loop is part of the neck.
            link={u:v for u,v in edge if a.v[u]['p'][1]<1.98}
            loops=[]
            while link:
                loop=[];j=next(iter(link))
                while j in link:
                    loop.append(j)
                    j=link.pop(j)
                if j in loop and len(loop)-loop.index(j)>2:loops.append(loop[loop.index(j):])
            main=max(loops,key=len)
            for loop in loops:
                if loop is main:continue
                for i in range(1,len(loop)-1):a.face([loop[0],loop[i+1],loop[i]])
            return main
        link=dict(edge.keys());assert len(link)==len(edge)
        loop=[max(link,key=lambda i:a.v[i]['p'][2])]
        while link:
            j=link.pop(loop[-1])
            if j==loop[0]:break
            loop.append(j)
        assert not link
        return loop
    base=boundary(0)[::-1]
    start=len(a.faces);ids={}
    def on_head(i):
        x,y,z=donor['p'][i]
        return y>1.843+.014*smooth(.03,-.080,z)
    for face in donor['f']:
        if not all(map(on_head,face)):continue
        uv={}
        for i in face:
            p=tuple(donor['p'][i]);x,y,z=p
            if p not in ids:
                # Keep the jaw and ears with the head, feather the nape.
                w=smooth(1.799,1.888,y+.020*smooth(.018,.06,z))
                tint=smooth(1.894,1.856,y)*(1-smooth(.037,.075,z))
                compliant=smooth(1.879,1.843,y)*(1-smooth(.025,.069,z))
                ids[p]=a.add((x*(1-.12*compliant),y,z),blend(4,5,w),trim=tint)
                a.v[ids[p]]['orig']=donor['orig'][i]
            uv[ids[p]]=donor['uv'][i]
        if len(uv)<3:continue
        a.atlas[len(a.faces)]=uv
        a.face(list(uv))
    top=boundary(start)
    def angle(i):
        x,y,z=a.v[i]['p']
        return math.atan2(x,z+.049)
    for loop in (base,top):
        if sum(sin(angle(k)-angle(j)) for j,k in zip(loop,loop[1:]))<0:
            loop.reverse()
        k=min(range(len(loop)),key=lambda i:abs(angle(loop[i])))
        loop[:]=loop[k:]+loop[:k]
    def perimeter(loop):
        d=[0.]
        for i,j in zip(loop,loop[1:]+loop[:1]):
            d.append(d[-1]+(V(a.v[i]['p'])-V(a.v[j]['p'])).length)
        return [x/d[-1] for x in d]
    def ellipse(u,y):
        x=.074*sin(u)
        z=-.046+.078*cos(u)+.006*bell(abs(x),.048,.015)*max(0,cos(u))
        z+=.004*bell(x,0,.016)*bell(y,1.827,.015)*max(0,cos(u))
        return V((x,y,z))
    for i,t in zip(top,perimeter(top)):
        r=a.v[i];p=V(r['p']);u=angle(i)
        th=u+.30*math.atan2(sin(2*pi*t-u),cos(2*pi*t-u))
        r['p']=list(ellipse(th,1.848-.004*cos(th)))
        r['mat'][1]=255
        r['mat'][2]=242
        # Both materials use precisely the same position and jaw response.
        r.pop('orig',None)
    for i in base:
        r=a.v[i];x,y,z=r['p']
        r['mat'][2]=237
        r['p']=list(V(r['p']).lerp(ellipse(angle(i),y),.31))
    ring=[a.add(ellipse(u,1.828),blend(4,5,.31),ao=.925) for u in (i*pi/24 for i in range(48))]
    def stitch(A,B):
        a0,b0=len(A),len(B);i=j=0
        def cost(u,v):return (V(a.v[A[u%a0]]['p'])-V(a.v[B[v%b0]]['p'])).length
        while i<a0 or j<b0:
            v=A[i%a0];w=B[j%b0]
            if j==b0 or (i<a0 and cost(i+1,j)<cost(i,j+1)):
                i+=1;a.face([v,A[i%a0],w])
            else:
                j+=1;a.face([v,B[j%b0],w])
    stitch(base,ring);stitch(ring,top)
    # Relax the welded boundary, keeping the jawline and face UVs intact.
    for _ in range(3):
        adj={i:set() for i in top+base+ring}
        for face in a.faces:
            for i in face:
                if i in adj:adj[i].update(face)
        p={i:V(a.v[i]['p']) for i in set.union(*adj.values())}
        for i,nb in adj.items():
            q=sum((p[j] for j in nb),V())/len(nb)
            a.v[i]['p']=list(p[i].lerp(q,.31))
    assert not boundary_edges(a)
def boundary_edges(a):
    # Split hair UVs can have two coincident pairs of opposite edges.
    from collections import Counter
    edges=Counter((i,j) for face in a.faces for i,j in zip(face,face[1:]+face[:1]))
    return {e for e,n in edges.items() if edges[e[::-1]]!=n}
unify(volumes)

# The two panels meet at side seams below the armhole and over each clavicle.
a=Part('Jersey • double knit',cloth,4)
cuts=[(1.145,.194,.136),(1.157,.195,.139),(1.17,.201,.141),(1.186,.215,.151),(1.21,.222,.158),(1.23,.221,.159),(1.27,.214,.154),(1.32,.215,.153),(1.38,.217,.155),(1.45,.222,.158),(1.51,.227,.166),(1.545,.229,.17)]
seams={}
for s in [1,-1]:
    prev=None
    for k in range(len(cuts)+18):
        row=[]
        for i in range(-24,25):
            u=i*pi/48;r=abs(i);t=max(0,(k-len(cuts)+1)/18)
            if t==0:
                y,rx,rz=cuts[k];x=rx*sin(u);z=-.038+s*rz*cos(u)
            else:
                th=min(r/12,1)*pi/2
                x1=(.104*sin(th)+.056*max(0,r-12)/12)*(1 if i>=0 else -1)
                top=(1.627 if s==1 else 1.744)+(.184 if s==1 else .067)*(1-cos(th))-.020*max(0,r-12)/12
                end=-.046+s*(.158 if s==1 else .100)*cos(th)
                y=mix(1.545,top,t)
                x=mix(.229*sin(u),x1,smooth(0,1,t))-.014*sin(pi*t)*sin(u)**7
                z=mix(-.038+s*.17*cos(u),end,t)+s*sin(pi*t)*(.078*(r/24)**2+.019)
                # Fit over the actual cross-section of the pectoral and trapezius.
                bx,bz,b0=profile(chest,y)
                span=sqrt(max(0,1-(x/bx)**2))
                depth=bz*span+.013+.014*bell(abs(x),.113,.083)*bell(y,1.604,.052)*span
                fade=smooth(.945,1,t) if r>=12 else 0.
                z=mix(z,b0+s*max(s*(z-b0),depth),smooth(0,.15,t))
                z=mix(z,-.046,fade)
                # Roll smoothly over the trapezius instead of pulling the
                # last row directly down onto the shoulder.
                y+=.012*bell(abs(x),.107,.043)*smooth(1.722,1.765,y)*sin(pi*sat((t-.71)/.29))
                y+=.009*bell(abs(x),.101,.026)*smooth(.81,1,t)
                y+=.003*smooth(.123,.164,abs(x))*smooth(.895,1,t)
                z+=s*.006*bell(y,1.626,.075)*smooth(.135,.191,abs(x))
                if s<0:z-=.006*bell(y,1.758,.044)
                z-=s*.007*smooth(.153,.192,abs(x))*bell(t,.72,.18)
            # Keep low amplitude at the print, more slack at the sides and waist.
            fold=(sin(u*12+.5*sin(y*13))*.006+sin(u*21+y*10)*.0035+sin(u*33-y*7)*.002)
            fold*=smooth(1.16,1.25,y)*(1-smooth(1.53,1.72,y))*(.95-.75*bell(u,0,.56)*smooth(1.26,1.4,y))
            fold+=.005*sin(y*113+u*3)*bell(y,1.225,.052)
            # Compression folds at the waistband and diagonal lines of pull
            # from opposite straps across the ribs. The print remains legible.
            w=y-1.17
            line=w-.094-.19*x*s+.024*sin(u*4+.5*s)
            fold+=.012*bell(line,0,.024)-.008*bell(line,-.026,.015)
            fold+=.011*bell(w,.049-.08*x+.011*sin(6*u),.016)
            tension=(abs(x)-.158-.25*(y-1.48)*s*(1 if x>0 else -1))
            fold+=(.007*bell(tension,0,.024)-.006*bell(tension,.025,.013))*bell(y,1.475,.135)
            fold+=.004*sin(22*u-16*y+s)*smooth(.34,.85,abs(u))*bell(y,1.516,.18)
            fold*=smooth(1.15,1.19,y)*(1-smooth(1.635,1.78,y))
            x+=sin(u)*fold;z+=s*cos(u)*fold
            x-=.017*bell(y,1.555,.086)*sin(u)**7
            key=(k,i)
            if s==-1 and ((r==24 and not t) or (t==1 and r>=12)):
                row.append(seams[key]);continue
            trim=0
            W=collar(x,y)
            # Keep the strap in contact with the clavicle, lean the armhole
            # towards the raised shoulder and keep the neckline stable.
            if t:
                W=blend(W,6 if x>0 else 10,.18*smooth(.096,.210,abs(x))*smooth(1.53,1.73,y))
                W=blend(W,3,.19*smooth(.122,.164,abs(x))*smooth(1.71,1.797,y))
            idx=a.add((x,y,z),W,trim=trim,ao=.97+fold*5-.09*bell(y,1.18,.02),lag=smooth(1.157,1.22,y)*(1-smooth(1.24,1.56,y)))
            row.append(idx);seams[key]=idx
        if prev:a.link(prev,row,flip=s<0,wrap=False)
        prev=row
# Roll the neckline and armholes inwards with a short return, independent of skin weights.
def binding(a,distance):
    edges={}
    for face in a.faces:
        for i,x in enumerate(face):
            y=face[(i+1)%len(face)]
            if (y,x) in edges:del edges[y,x]
            else:edges[x,y]=True
    if a.mat==4:
        # Binding is measured from the cut edge so the width is independent
        # of the varying row spacing and diagonal triangles.
        from mathutils.kdtree import KDTree
        tree=KDTree(6*len(edges));k=0
        for i,j in edges:
            p=V(a.v[i]['p']);q=V(a.v[j]['p'])
            if p.y<1.35:continue
            for r in range(6):
                tree.insert(p.lerp(q,r/6),k);k+=1
        tree.balance()
        for v in a.v:
            p=V(v['p'])
            if p.y<1.4:continue
            _,_,d=tree.find(p)
            width=.011 if abs(p.x)<.128 else .008
            v['mat'][1]=round(255*sat(.5+(width-d)/.038))
            v['mat'][2]=round(v['mat'][2]*(1-.105*bell(d,width+.005,.005)))
    dup={}
    for i,j in edges:
        for u in (i,j):
            if u in dup:continue
            v=a.v[u];pt=V(v['p']);center=V((0,min(pt.y,1.68),-.04))
            if pt.y<1.55:center.x=.14*(1 if pt.x>0 else -1)
            pt-=(pt-center).normalized()*distance*(.52 if pt.y>1.75 else 1)
            dup[u]=a.add(pt,dict(zip(v['j'],v['w'])) if 0 not in v['j'] else {k:w for k,w in zip(v['j'],v['w']) if w},trim=v['mat'][1]/255,ao=.69,lag=v['sway'][0]/255,hem=v['sway'][1]/255)
            a.v[dup[u]]["sway"][2]=v["sway"][2]
        a.face([j,i,dup[i],dup[j]])
# Soften the corners where the strap turns over the trapezius.
for _ in range(3):
    ring=[set() for _ in a.v]
    for face in a.faces:
        for i,j in zip(face,face[1:]+face[:1]):
            ring[i].add(j);ring[j].add(i)
    p=[V(r['p']) for r in a.v]
    for i,r in enumerate(a.v):
        t=.46*smooth(1.705,1.785,p[i].y)
        if t:r['p']=list(p[i].lerp(sum((p[j] for j in ring[i]),V())/len(ring[i]),t))
binding(a,.005)
a.finish()
# Two tubes, progressively flattening into a shared centre seam. Bend each cuff with its own thigh.
a=Part('Shorts • split hem',cloth,2)
seams={}
for s,hip in [(1,14),(-1,18)]:
    prev=None
    for k,(t,rad,zr) in enumerate([(-.296,.091,.143),(-.275,.094,.145),(-.236,.097,.148),(-.19,.104,.151),(-.13,.111,.153),(-.045,.12,.159),(.07,.124,.16),(.177,.129,.158),(.284,.133,.157),(.42,.136,.151),(.55,.134,.146),(.67,.133,.142),(.75,.132,.142),(.809,.132,.142),(.845,.132,.142),(.876,.131,.144),(.904,.132,.146),(.909,.132,.146),(.940,.133,.147),(.948,.132,.146)]):
        row=[]; c=J[hip].lerp(J[hip+1],t)
        for i in range(40):
            u=i*pi/20;out=sin(u);f=cos(u)
            seam=1-smooth(.177,.42,t);mid=out<.001 and t<=.177
            cx=abs(c.x);fold=(.008*sin(u*9+t*2+s)+.0045*sin(u*16-t*3)) * smooth(-.2,.42,t)
            # Free cloth hangs over the front of the thigh. Pull folds up
            # to each hip and let the inner cuff sag below the side vent.
            bias=t-.24-.36*out+.04*sin(6*u+s)
            fold+=.011*(bell(bias,0,.08)-.65*bell(bias,.095,.065))*smooth(.04,.6,t)
            fold+=.007*sin(6*u+2*t+s)*smooth(.02,.5,t)
            x=mix(max(.004,cx+(rad+fold)*out+.011*smooth(.4,.8,t)), (rad*2)*max(out,0),seam)
            z=mix(c.z-.012,-.038,seam)+(zr+fold)*f
            y=c.y+(.031*bell(out,1,.08)+.008*sin(5*u+s)+.012*out)*smooth(.56,.95,t)
            if out<0:y-=seam*.013*(-out)*smooth(-.19,.02,t)
            if s<0 and mid:
                row.append(seams[k,i]);continue
            W=blend(0,hip,smooth(-.17,.32,t)) if not mid else blend(0,{14:.5,18:.5},smooth(-.17,.32,t))
            # The back of the short rides up as the knee flexes. Keep
            # the cloth ahead of the calf during take-off.
            y+=.038*max(-f,0)**2*smooth(.58,.98,t)
            W=blend(W,hip+1,(.24-.16*max(-f,0))*smooth(.71,1,t))
            idx=a.add((s*x,y,z),W,trim=float(.876<=t<=.904 or t>=.940 or out>.98 and t>-.2),hem=smooth(.24,1,t),ao=.97+fold*5-.12*bell(t,-.217,.04))
            a.v[idx]['sway'][2]=round(255*smooth(.23,.95,t)*smooth(.29,-.45,f))
            row.append(idx);seams[k,i]=idx
        if prev:
            for i in range(40):
                if k<=7 and i>=20:continue
                j=(i+1)%40;f=[prev[i],prev[j],row[j],row[i]]
                a.face(f[::-1] if s>0 else f)
        prev=row
binding(a,.006)
a.finish()
(root/'mesh.json').write_text(json.dumps(dict(v=verts,t=tris,parts=parts),separators=(',',':')))
print('Triangulated game mesh',len(verts),len(tris))
if grade and '--save' not in sys.argv:
    scene.name=obj.name=meta['id'].upper()+' | 52 joint rig'
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'player.blend'),compress=True)
if '--save' not in sys.argv:sys.exit(0)
# A Blender action from the actual game, using bind-relative matrices in column-major order.
# Frame 1 is the editable rest pose. Camera and hoop do not affect the game mesh.
import mathutils
props=group('04   •   Finish reference')
def move_prop(o,mat):
    for col in list(o.users_collection):col.objects.unlink(o)
    props.objects.link(o);o.data.materials.append(mat);o.select_set(False)
    for p in o.data.polygons:p.use_smooth=True
bpy.ops.mesh.primitive_torus_add(major_radius=.2376,minor_radius=.0095,major_segments=48,minor_segments=10,location=(0,0,3.048))
hoop=bpy.context.object;hoop.name='Rim   /   3.05 m';move_prop(hoop,material('Red enamel',(221,65,20)))
bpy.ops.mesh.primitive_uv_sphere_add(segments=40,ring_count=20,radius=.12)
ball=bpy.context.object;ball.name='Ball   /   contact';move_prop(ball,material('Burnt orange',(194,84,31)))
frames=load('motion.json')
if grade:J=grade.jp+[grade.jp[7]]*3+[grade.jp[11]]*3+[grade.jp[7],grade.jp[11]]
if card:
    scene.name=obj.name=card['name']+'  #'+str(card['num'])
    frames=frames[:1]*17+frames
T=Matrix.Translation(V((-12.725,0,0)))
rest=[rig.bones[n].matrix_local.copy() for n in names]
prev=[None]*len(names)
for pose in obj.pose.bones:
    if pose.name.endswith('Axilla'):pose.keyframe_insert(data_path='scale',frame=1,group=pose.name)
    pose.keyframe_insert(data_path='location',frame=1,group=pose.name)
    pose.keyframe_insert(data_path='rotation_quaternion',frame=1,group=pose.name)
scene.timeline_markers.new('REST   /   Bind pose',frame=1)
ball.location=(.64,0,.12);ball.keyframe_insert('location',frame=1)
# Omit the artificial practice reset before the ball gets picked up.
for k,f in enumerate(frames[17:],start=2):
    def world(i):
        M=Matrix([f['mat'][16*i+j*4:16*i+j*4+4] for j in range(4)]).transposed()
        return T@C@M@C.inverted()
    M=[world(i) for i in range(len(names))]
    for i,parent in enumerate(meta['parents']):
        pose=obj.pose.bones[names[i]]
        delta=M[i] if parent<0 else M[parent].inverted()@M[i]
        tr=rest[i].inverted()@delta@rest[i]
        quat=tr.to_quaternion()
        if prev[i] is not None and quat.dot(prev[i])<0:quat.negate()
        prev[i]=quat.copy()
        if i>=50:
            pose.scale=tr.to_scale()
            pose.keyframe_insert(data_path='scale',frame=k,group=names[i])
        pose.location=tr.to_translation()
        pose.rotation_quaternion=quat
        pose.keyframe_insert(data_path='location',frame=k,group=names[i])
        pose.keyframe_insert(data_path='rotation_quaternion',frame=k,group=names[i])
    for j,key in drape_keys:
        if j<7:
            key.value=(f['kit'][j] if j<5 else abs(f['kit'][j-2]))/.02
        else:
            thigh=14 if j==7 else 18
            def up(i):return V(f['mat'][i*16+4:i*16+7])
            key.value=1-smooth(-.19,.80,up(thigh).dot(up(thigh+1)))
        key.keyframe_insert('value',frame=k)
    # Apply the same rotation around the breakaway hinge as the game.
    angle=f['tilt']
    hinge=13.106-.02-12.725
    hoop.location=(hinge*(1-cos(angle)),0,3.048-hinge*sin(angle))
    hoop.rotation_euler.y=-angle
    hoop.keyframe_insert('location',frame=k)
    hoop.keyframe_insert('rotation_euler',frame=k)
    if f.get('un')==0:scene.timeline_markers.new('LET GO',frame=k)
    if f.get('style') and f['hang']==0:scene.timeline_markers.new('RELEASE',frame=k)
    ball.location=T@xyz(f['ball']);ball.keyframe_insert('location',frame=k)
    if f['stage']=='ink1':
        freeze=k
        scene.timeline_markers.new('FINISH   /   two hands',frame=k)
obj.animation_data.action.name=card['name']+' • '+card['clip'] if card else 'Hu 50    •    Gather to rim    |    dD150'
scene.frame_start=2;scene.frame_end=k;scene.frame_set(freeze)
scene['Rest frame']=1;scene['Finish frame']=freeze
# Verify the Blender pose against all captured game joints, independent of the viewport.
mat=frames[freeze+15]['mat']
worst=0
for i,n in enumerate(names):
    M=Matrix([mat[16*i+j*4:16*i+j*4+4] for j in range(4)]).transposed()
    expected=T@xyz(M@J[i])
    worst=max(worst,(obj.pose.bones[n].head-expected).length)
print('Max joint error (metres)',worst,'freeze',freeze)
assert worst<.0001
scene.frame_set(1)
assert max((obj.pose.bones[n].head-xyz(J[i])).length for i,n in enumerate(names)) < .0001
# Add a static inspection camera and soft lights for rendering the bind pose.
stage=group('05   •   Inspection')
def onstage(data,loc,aim=(0,0,1.12)):
    ob=bpy.data.objects.new(data.name,data);stage.objects.link(ob);ob.location=loc
    ob.rotation_euler=(V(aim)-V(loc)).to_track_quat('-Z','Y').to_euler()
    return ob
scene.camera=onstage(bpy.data.cameras.new('Player portrait'),(1.4,-6.4,1.63))
scene.camera.data.lens=92
for name,loc,watts in [('Softbox',(-2,-3,4),245),('Bounce',(3,-2,2.4),117),('Edge',(-1,2,3),245)]:
    lamp=bpy.data.lights.new(name,'AREA');lamp.energy=watts;lamp.shape='DISK';lamp.size=2.6
    onstage(lamp,loc)
scene.world=bpy.data.worlds.new('Studio')
scene.world.color=(.115,.14,.19)
scene.render.engine='CYCLES';scene.cycles.samples=20;scene.cycles.use_denoising=False
scene.render.resolution_x=900;scene.render.resolution_y=1250
scene.render.resolution_percentage=100
obj.select_set(True);bpy.context.view_layer.objects.active=obj
for sc in bpy.data.screens:
    for ar in sc.areas:
        if ar.type=='VIEW_3D':
            sp=ar.spaces.active
            sp.shading.type='SOLID';sp.shading.color_type='TEXTURE'
            sp.overlay.show_overlays=False
            sp.region_3d.view_distance=3.15;sp.region_3d.view_location=(0,0,1.09)
            sp.region_3d.view_rotation=mathutils.Euler((math.radians(85),0,math.radians(14)),'XYZ').to_quaternion()
            sp.region_3d.view_perspective='ORTHO'
scene.frame_start=1
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/('Dunk.blend' if card else 'HU50.blend')),compress=True)
