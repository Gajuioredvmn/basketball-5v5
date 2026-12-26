"""Blender 4.3. Bake actual physics ticks into editable animation, one file per athlete."""
import bpy, sys, json, math
from pathlib import Path
import numpy as np
from mathutils import Matrix, Vector

ORDER='two tom set free pull fade xover ankle behind spin post float reverse clutch lay euro hesi cross stepback retreat'.split()
root,out,*selected=sys.argv[sys.argv.index('--')+1:]
root,out=Path(root).absolute(),Path(out).absolute()
out.mkdir(exist_ok=True,parents=True)
C=Matrix.Rotation(math.pi/2,4,'X')
CI=C.inverted()
T=Matrix.Translation((-12.725,0,0))
def read(path):
    return json.loads(path.read_text())

def bake(src):
    ident=src.name
    clips=root/'clips'/ident
    card=read(src/'card.json')
    bpy.ops.wm.open_mainfile(filepath=str(src/'Dunk.blend'))
    sc=bpy.context.scene
    sc.frame_set(1)
    sc.timeline_markers.clear()
    obj=next(o for o in sc.objects if o.type=='ARMATURE')
    rim=next(o for o in sc.objects if o.name.startswith('Rim '))
    ball=next(o for o in sc.objects if o.name.startswith('Ball '))
    for action in list(bpy.data.actions):
        bpy.data.actions.remove(action,do_unlink=True)
    meta=read(src/('rig.json' if ident=='k2' else 'fitted.json'))
    parents=meta['parents']+[6]*3+[10]*3+[6,10]
    names=meta['bones']+[side+joint for side in 'LR' for joint in ('ShoulderAssist','Swing','UpperTwist')]+['LAxilla','RAxilla']
    assert len(parents)==len(names)==52
    rig=obj.data
    rest=[rig.bones[n].matrix_local.copy() for n in names]
    inv=[m.inverted() for m in rest]
    sc.timeline_markers.new('00  素體與球衣  |  Rest',frame=1)
    takes=[]; count=1; cuts=[]; verify=[]; ranges=[]
    for index,key in enumerate(ORDER,1):
        mark=read(clips/(key+'.json'))
        rows=np.fromfile(clips/(key+'.f32'),'<f4').reshape(-1,841)
        assert np.isfinite(rows).all() and len(rows)==mark['count']
        takes.append(rows)
        cuts.append(count-1)
        label=f"{index:02d}  {mark['label']}  |  {key}"
        ranges.append([count+1,count+len(rows),key,mark['label'],mark['clip']])
        sc.timeline_markers.new(label,frame=count+1)
        peak=mark['release']-2 if mark['release']>2 else len(rows)//2
        verify.extend([count+peak,count+len(rows)-1])
        if key=='two':sc['Finish frame']=count+peak+1
        count+=len(rows)
    frames=np.concatenate(takes)
    sc.frame_start=1;sc.frame_end=count;sc.render.fps=60
    # Curves have one key per 60 Hz physics tick, with a cut at take boundaries.
    actions={}
    interpolation=bpy.types.Keyframe.bl_rna.properties['interpolation'].enum_items
    ramp=np.full(count,interpolation['LINEAR'].value,dtype=np.int32)
    ramp[cuts]=interpolation['CONSTANT'].value
    co=np.empty((count,2),np.float32)
    co[:,0]=np.arange(1,count+1)
    def curve(owner,path,values,group,scalar=False):
        if owner not in actions:
            a=bpy.data.actions.new(name=card['name']+' • '+owner.name+' • '+str(len(ORDER)))
            owner.animation_data_create().action=a
            actions[owner]=a
        a=actions[owner]
        for idx,vals in enumerate(values.T):
            if not np.any(vals!=vals[0]):continue
            f=a.fcurves.new(data_path=path,index=idx,action_group=group)
            co[:,1]=vals
            keys=f.keyframe_points
            keys.add(count)
            keys.foreach_set('co',co.ravel())
            keys.foreach_set('interpolation',ramp)
            f.update()
    # Column-major, bind-relative skin matrices. Preserve quaternions across
    # adjacent frames and animated scale on the two armpit helper bones.
    data=np.zeros((52,count,10),dtype=np.float32)
    data[:,:,3]=1;data[:,:,7:]=1
    transforms=frames[:,:832].reshape(-1,52,4,4).transpose(0,1,3,2)
    prev=[None]*52
    heads=np.empty((count,3),np.float32)
    heads[0]=[0,0,0]
    checks={}
    for tick,pose in enumerate(transforms,start=1):
        mats=[T@C@Matrix(m.tolist())@CI for m in pose]
        heads[tick]=mats[0]@rest[0].translation
        if tick in verify:checks[tick]=[m@r.translation for m,r in zip(mats,rest)]
        for i,parent in enumerate(parents):
            delta=mats[i] if parent<0 else mats[parent].inverted()@mats[i]
            local=inv[i]@delta@rest[i]
            q=local.to_quaternion()
            if prev[i] is not None and q.dot(prev[i])<0:q.negate()
            prev[i]=q
            data[i,tick,0:3]=local.translation[:]
            data[i,tick,3:7]=q[:]
            if i>=50:data[i,tick,7:]=local.to_scale()[:]
    for i,name in enumerate(names):
        pose=obj.pose.bones[name]
        curve(obj,pose.path_from_id('location'),data[i,:,:3],name)
        curve(obj,pose.path_from_id('rotation_quaternion'),data[i,:,3:7],name)
        if i>=50:curve(obj,pose.path_from_id('scale'),data[i,:,7:],name)
    directions=['Sway X','Lift','Sway Z','Left leg','Right leg','Left rise','Right rise','Flex L','Flex R']
    drape=np.zeros((count,9),np.float32)
    drape[1:,:5]=frames[:,832:837]/.02
    drape[1:,5:7]=np.abs(drape[1:,3:5])
    for j,bone in enumerate([14,18]):
        u=(transforms[:,bone,:3,1]*transforms[:,bone+1,:3,1]).sum(1)
        u=np.clip((u+.19)/.99,0,1)
        drape[1:,7+j]=1-u*u*(3-2*u)
    for keys in bpy.data.shape_keys:
        for shape in list(keys.key_blocks)[1:]:
            j=directions.index(shape.name)
            curve(keys,shape.path_from_id('value'),drape[:,j:j+1],'Fabric')
    sys.path.insert(0,str(Path(__file__).resolve().parent))
    from shoulders import bake_shoulders
    location=np.empty((count,3),np.float32)
    location[0]=[.64,0,.12]
    location[1:,0]=frames[:,837]-12.725
    location[1:,1]=-frames[:,839]
    location[1:,2]=frames[:,838]
    curve(ball,'location',location,'Ball')
    tilt=np.r_[0,frames[:,840]]
    zero=np.zeros(count)
    curve(rim,'location',np.stack([.361*(1-np.cos(tilt)),zero,3.048-.361*np.sin(tilt)],1),'Hoop')
    curve(rim,'rotation_euler',np.stack([zero,-tilt,zero],1),'Hoop')
    # Follow the player's ground track. Keep the lighting rig in the same space.
    heads[:,2]=0
    for start,end,*_ in ranges:
        for axis in (0,1):
            x=heads[start-1:end,axis]
            x[:]=np.convolve(np.pad(x,9,mode='edge'),np.ones(19)/19,'valid')
    for light in [o for o in sc.objects if o.type=='LIGHT']:
        curve(light,'location',heads+np.array(light.location),'Studio')
    cam=sc.camera
    cam.data.lens=53
    offset=Vector((4.45,-5.4,2.12))
    cam.rotation_euler=(Vector((0,0,1.72))-offset).to_track_quat('-Z','Y').to_euler()
    curve(cam,'location',heads+np.array(offset),'Studio')
    worst=0
    for tick,expected in checks.items():
        sc.frame_set(tick+1)
        worst=max(worst,max((obj.pose.bones[n].head-v).length for n,v in zip(names,expected)))
    assert worst<.0001,(ident,worst)
    sc.frame_set(1)
    assert max((obj.pose.bones[n].head-r.translation).length for n,r in zip(names,rest))<.0001
    if (clips/'two.cloth').exists():
        sys.path.insert(0,str(Path(__file__).resolve().parent))
        from drape import bake_cloth
        bake_cloth(sc,src,clips,ORDER,count)
    bake_shoulders(sc,transforms,meta['H'],curve)
    sc['Takes']=json.dumps(ranges,ensure_ascii=False)
    filename=ident+'-'+str(card['num'])+'-'+card['name']
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(out/(filename+'.blend')),compress=True)
    print('Verified',ident,count,len(checks),worst,flush=True)
    (out/(ident+'.json')).write_text(json.dumps(dict(name=card['name'],num=card['num'],ranges=ranges,error=worst),ensure_ascii=False))

for ident in selected or sorted(d.name for d in (root/'clips').glob('*') if d.is_dir()):
    bake(root/ident)
