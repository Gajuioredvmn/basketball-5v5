"""Pack animated cloth in the .blend as two vertex animation textures.

Each texel is a world-space correction in half millimetres, after skinning.
The stored animation plays without add-ons, paths to cache files, or drivers.
"""
from pathlib import Path
import json,struct,zlib
import numpy as np
import bpy
from mathutils.kdtree import KDTree

def save_png(path,data):
    h,w,_=data.shape
    def block(tag,b):
        return struct.pack('>I',len(b))+tag+b+struct.pack('>I',zlib.crc32(tag+b))
    out=b'\x89PNG\r\n\x1a\n'+block(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))
    # Temporal differences compress the static collar and stitched trim.
    rows=data[::-1].reshape(h,w*3)
    scan=np.empty((h,w*3+1),np.uint8)
    scan[0,0]=0;scan[0,1:]=rows[0]
    scan[1:,0]=2;scan[1:,1:]=rows[1:]-rows[:-1]
    path.write_bytes(out+block(b'IDAT',zlib.compress(scan.tobytes(),2))+block(b'IEND',b''))

def node_cache(obj,image,count):
    graph=bpy.data.node_groups.new(obj.name+' | Cloth 60 Hz','GeometryNodeTree')
    for direction in ('INPUT','OUTPUT'):
        graph.interface.new_socket(name='Geometry',in_out=direction,socket_type='NodeSocketGeometry')
    def node(name,x,y):
        n=graph.nodes.new(name);n.location=(x,y);return n
    link=graph.links.new
    source=node('NodeGroupInput',370,250)
    result=node('NodeGroupOutput',1010,250)
    index=node('GeometryNodeInputIndex',-990,20)
    clock=node('GeometryNodeInputSceneTime',-990,-230)
    def math(src,op,value,x,y):
        n=node('ShaderNodeMath',x,y);n.operation=op
        link(src,n.inputs[0]);n.inputs[1].default_value=value
        return n.outputs[0]
    u=math(math(index.outputs[0],'ADD',.5,-800,30),'DIVIDE',len(obj.data.vertices),-615,30)
    v=math(math(clock.outputs['Frame'],'SUBTRACT',.5,-800,-230),'DIVIDE',count,-615,-230)
    uv=node('ShaderNodeCombineXYZ',-400,0)
    link(u,uv.inputs[0]);link(v,uv.inputs[1])
    tex=node('GeometryNodeImageTexture',-180,0)
    tex.interpolation='Linear';tex.extension='EXTEND'
    tex.inputs['Image'].default_value=image;link(uv.outputs[0],tex.inputs['Vector'])
    sub=node('ShaderNodeVectorMath',35,0);sub.operation='SUBTRACT'
    link(tex.outputs['Color'],sub.inputs[0]);sub.inputs[1].default_value=(128/255,)*3
    scale=node('ShaderNodeVectorMath',255,0);scale.operation='SCALE'
    link(sub.outputs[0],scale.inputs[0]);scale.inputs['Scale'].default_value=.1275
    move=node('GeometryNodeSetPosition',695,250)
    link(source.outputs[0],move.inputs[0]);link(scale.outputs[0],move.inputs['Offset'])
    link(move.outputs[0],result.inputs[0])
    mod=obj.modifiers.new('Cloth | contact and inertia','NODES');mod.node_group=graph
    return mod

def bake_cloth(scene,src,clips,order,count):
    mesh=json.loads((src/'mesh.json').read_text())
    spec=json.loads((clips/'two.stats').read_text())
    raw=np.zeros((count,spec['count'],3),np.int8)
    step=1
    for key in order:
        a=np.fromfile(clips/(key+'.cloth'),np.int8).reshape(-1,spec['count'],3)
        raw[step:step+len(a)]=a;step+=len(a)
    assert step==count
    for tag in ('Jersey','Shorts'):
        name=next(k for k in mesh['parts'] if k.startswith(tag))
        start,n=mesh['parts'][name]
        vertices=sorted({i for face in mesh['t'][start:start+n] for i in face})
        tree=KDTree(len(vertices))
        for i in vertices:
            x,y,z=mesh['v'][i]['p']
            tree.insert((x,-z,y),i-spec['first'])
        tree.balance()
        obj=next(o for o in scene.objects if o.name.startswith(tag))
        uv=np.full((count,len(obj.data.vertices),3),128,np.uint8)
        used={i for f in obj.data.polygons for i in f.vertices}
        for vert in obj.data.vertices:
            _,i,d=tree.find(vert.co)
            if vert.index in used:assert d<.0005,(tag,vert.index,d)
            if d<.0005:
                uv[:,vert.index,0]=128+raw[:,i,0].astype(np.int16)
                uv[:,vert.index,1]=128-raw[:,i,2].astype(np.int16)
                uv[:,vert.index,2]=128+raw[:,i,1].astype(np.int16)
        filename=clips/(tag+'-motion.png')
        save_png(filename,uv)
        image=bpy.data.images.load(str(filename),check_existing=False)
        image.colorspace_settings.name='Non-Color'; image.pack()
        mod=node_cache(obj,image,count)
        def evaluated():
            data=obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
            coords=np.empty(len(obj.data.vertices)*3,np.float32)
            data.vertices.foreach_get('co',coords)
            return coords.reshape(-1,3)
        # Verify the actual evaluated modifier rather than trusting the file.
        worst=0
        for f in (2,int(scene['Finish frame']),count):
            scene.frame_set(f)
            mod.show_viewport=False;bpy.context.view_layer.update();base=evaluated()
            mod.show_viewport=True;bpy.context.view_layer.update();end=evaluated()
            expected=(uv[f-1].astype(float)-128)*.0005
            worst=max(worst,np.max(np.abs(end-base-expected)))
        print('Drape error',tag,worst,flush=True)
        assert worst<.0001
    scene.frame_set(1)
