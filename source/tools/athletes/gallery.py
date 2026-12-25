"""Render one frame per take, in roster order, with the built game's WebGL materials."""
import asyncio
import base64
import json
from pathlib import Path
import sys
from play import G

SETUP = r"""()=>{
 const g=__g,T=g.THREE,r=g.renderer,scene=new T.Scene();
 const camera=new T.OrthographicCamera(-6.25,6.25,5.5,-5.5,.1,70);
 camera.position.set(0,0,28);
 r.setPixelRatio(1);r.setSize(1200,1056,false);r.shadowMap.enabled=false;
 scene.background=new T.Color(0x26364c);
 for(const [x,y,z,c,v] of [[3,5,4,0xfff4e9,2.5],[-3,1,2,0xcfe4ff,1.18],[-2,3,-4,0xffedd0,2.64]]){
   const l=new T.DirectionalLight(c,v);l.position.set(x,y,z);scene.add(l);
 }
 scene.add(new T.HemisphereLight(0xe4ebff,0xf3c19c,1.34));
 const list=g.roster.flat().map((p,i)=>{
   const b=p.A.body, slot=new T.Group(), stage=new T.Group(), ball=g.ballMesh.clone();
   const rim=new T.Group(), hoop=new T.Mesh(new T.TorusGeometry(.2376,.0095,10,64).rotateX(Math.PI/2),
     new T.MeshStandardMaterial({color:0xf3541b}));
   rim.position.set(13.086,3.048,0);hoop.position.x=12.725-13.086;rim.add(hoop);
   slot.position.set((i%5-2)*2.5,(1.5-Math.floor(i/5))*2.75,0);
   stage.add(b.group,ball,rim);slot.add(stage);scene.add(slot);
   b.lod(0);b.group.visible=ball.visible=true;
   return {b,slot,stage,ball,rim,id:p.model,num:p.num,name:p.name};
 });
 const decode=v=>Uint8Array.from(atob(v),x=>x.charCodeAt(0));
 window.drawRoster=([key,data])=>{
    for(const {b,slot,stage,ball,rim,id} of list){
      const [pose,cloth]=data[id],m=new Float32Array(decode(pose).buffer),a=new Int8Array(decode(cloth).buffer);
      b.sk.data.set(m.subarray(0,832));b.sk.boneTexture.needsUpdate=true;
      const u=b.mat.userData.u;
      u.uSway.value.fromArray(m,832);u.uHem.value.z=m[835];u.uHem.value.w=m[836];
      ball.position.fromArray(m,837);u.uBall.value.set(...ball.position.toArray(),.12);
      const attr=b.clothAttr.array,start=b.cloth.first*3;
      if(a.length!==b.cloth.count*3)throw Error(id);
      for(let i=0;i<a.length;i++)attr[start+i]=Math.round(a[i]*.0005*32767);
      b.uploadFabric();
      const hip=new T.Vector3().fromArray(b.c.jp).applyMatrix4(new T.Matrix4().fromArray(m));
      const high=['two','tom'].includes(key);
      rim.visible=high;rim.rotation.z=m[840];
      const joint=i=>new T.Vector3().fromArray(b.c.jp,3*i).applyMatrix4(new T.Matrix4().fromArray(m,16*i));
      const shoulder=joint(7).sub(joint(11));
      // Turn the shoulders toward the viewer, with a slight three-quarter
      // angle to show the release. Turn around to see the rear bounce.
      slot.rotation.y=Math.atan2(shoulder.z,shoulder.x)+(key==='behind'?2.76:high?.18:.45);
      slot.rotation.x=high?-.10:.04;
      const reach=[joint(5).y+.25,joint(9).y+.125,joint(13).y+.125,ball.position.y+.124];
      const floor=Math.min(joint(16).y,joint(17).y,joint(20).y,joint(21).y)-.115;
      const ceiling=Math.max(...reach);
      slot.scale.setScalar(Math.min(1,2.51/(ceiling-floor)));
      stage.position.set(-hip.x,-.5*(ceiling+floor),-hip.z);
    }
    r.render(scene,camera);
    return r.domElement.toDataURL('image/jpeg',.935).split(',')[1];
 };
 return list.map(({id,num,name})=>({id,num,name}));
}"""

async def render(root,keys):
    dest=root/'gallery'
    dest.mkdir(exist_ok=True)
    async with G(size=(780,590),q='manual&fast&norender&pr=1') as game:
        players=await game.ev(SETUP)
        assert len(players)==20
        (dest/'roster.json').write_text(json.dumps(players,ensure_ascii=False))
        for key in keys:
            data={}
            for p in players:
                ident=p['id']
                base=root/'clips'/ident/key
                mark=json.loads(base.with_suffix('.json').read_text())
                frame=mark['release']-2 if mark['release']>1 else round(mark['count']*.42)
                data[ident]=[]
                for ext in ('.f32','.cloth'):
                    path=base.with_suffix(ext)
                    width,rem=divmod(path.stat().st_size,mark['count'])
                    assert not rem
                    with path.open('rb') as f:
                        f.seek(width*frame)
                        data[ident].append(base64.b64encode(f.read(width)).decode())
            jpeg=await game.ev('a=>drawRoster(a)',[key,data])
            assert not game.err and len(jpeg)>20000
            (dest/(key+'.jpg')).write_bytes(base64.b64decode(jpeg))
            print(key,len(jpeg),flush=True)

if __name__=='__main__':
    root=Path(sys.argv[1])
    keys=sys.argv[2:] or [f.stem for f in sorted((root/'clips'/'k2').glob('*.f32'))]
    asyncio.run(render(root,keys))
