"""Record the 19 live film-room drills per athlete, including uniform and rim motion."""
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

async def record(g,root,ids=None,keys=None):
    source=Path(__file__).with_name('drills.js').read_text()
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
                end=offset+mark['count']*841*4
                path=folder/mark['key']
                path.with_suffix('.f32').write_bytes(frames[offset:end])
                path.with_suffix('.json').write_text(json.dumps(mark,ensure_ascii=False))
                offset=end
            assert offset==len(frames)
        print(sid,row['name'],len(keys),'recorded',flush=True)

async def main():
    async with G(q='manual&norender&fast&botinput&seed=7',size=(600,360)) as g:
        await record(g,Path(sys.argv[1]))
if __name__=='__main__':
    asyncio.run(main())
