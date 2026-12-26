"""Record the live film-room drills per athlete, including uniform and rim motion."""
import asyncio, base64, json, sys
from pathlib import Path
from play import G

CAPTURE = r"""([sid,keys])=>{
 const g=__g,p=g.roster[+(sid>=100)].find(v=>v.num===sid%100);
 const data=new Float32Array(841*640*keys.length);
 const u=p.A.body.mat.userData.u;
 let offset=0;
 const marks=keys.map(key=>{
   const start=offset/841;
   const mark=drill(g,sid,key,(p,q,k)=>{
      data.set(p.A.body.sk.data.subarray(0,832),offset);
      data.set([...u.uSway.value.toArray(),u.uHem.value.z,u.uHem.value.w,
                ...g.ball.pos.toArray(),p.dunk?.tilt||0],offset+832);
      offset+=841;
   });
   if(offset/841!==start+mark.count)throw Error(key);
   return {key,label:drills[key],...mark};
 });
 const bytes=new Uint8Array(data.buffer,0,offset*4),chunks=[];
 for(let k=0;k<bytes.length;k+=24576)
    chunks.push(btoa(String.fromCharCode(...bytes.subarray(k,k+24576))));
 return {id:p.model,name:p.name,num:p.num,marks,data:chunks.join('')};
}"""

# The two continuous movement tests reuse the drill setup and reset. They
# are kept out of the studio menu and the normal Blender take list.
FOOTWORK = r"""
   if(kind==='cut'){
     for(let i=0;i<162;i++){
       let side=i<35?0:i<63?.95:i<96?-.95:i<130?.93:0;
       I.mag=.75;I.x=.75*Math.sqrt(1-side*side);I.z=.75*side;
       step();
       if(p.A.an.stepLayer?.clip)mark.loaded=(mark.loaded||0)+1;
     }
     return {...mark,count:k};
   }
   if(kind==='slide'){
     const an=p.A.an;
     g.ball.pos.set(9,1.6,0);
     p.A.setMode('low');an.pvOn=false;
     for(let i=0;i<160;i++){
       Object.assign(an.goal,{vx:0,vz:i<38?-2.7:i<94?2.65:i<137?-2.37:0,yaw:Math.PI/2,tx:null,tz:null});
       g.stepActor(p,1/60);
       if(an.stepLayer?.clip)mark.loaded=(mark.loaded||0)+1;
       emit(p,null,k++);
     }
     return {...mark,count:k};
   }
"""

async def record(g,root,ids=None,keys=None):
    source=Path(__file__).with_name('drills.js').read_text()
    if keys and any(k in keys for k in ('cut','slide')):
        slot="   if(kind==='still'){"
        assert source.count(slot)==1
        source=source.replace(slot,FOOTWORK+slot)
    await g.ev('()=>{'+source+';Object.assign(window,{drills,drill})}')
    if not ids:ids=await g.ev('()=>__g.roster.flat().map(p=>p.num+100*p.team)')
    if not keys:keys=await g.ev("()=>['two','tom',...Object.keys(drills).filter(k=>!['two','tom'].includes(k))]")
    for sid in ids:
        for start in range(0,len(keys),4):
            row=await g.ev(CAPTURE,[sid,keys[start:start+4]])
            folder=root/row['id']
            folder.mkdir(exist_ok=True,parents=True)
            frames=base64.b64decode(row.pop('data'))
            offset=0
            for mark in row['marks']:
                if mark['key'] in ('cut','slide'):
                    assert mark.get('loaded',0)>0,(sid,mark)
                end=offset+mark['count']*841*4
                path=folder/mark['key']
                path.with_suffix('.f32').write_bytes(frames[offset:end])
                path.with_suffix('.json').write_text(json.dumps(mark,ensure_ascii=False))
                offset=end
            assert offset==len(frames)
        print(sid,row['name'],len(keys),'recorded',flush=True)

async def main():
    async with G(q='manual&norender&fast&botinput&seed=7',size=(600,360)) as g:
        keys=['still','cut','slide'] if '--steps-only' in sys.argv[2:] else None
        await record(g,Path(sys.argv[1]),keys=keys)
        assert not g.err
if __name__=='__main__':
    asyncio.run(main())
