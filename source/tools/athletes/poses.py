"""Capture the inspection room's full-speed double-hand dunk for Blender."""
from play import G
import asyncio,sys,base64,json
from pathlib import Path
async def record(g,root):
    source=(Path(__file__).resolve().parent/'drills.js').read_text()
    await g.ev('()=>{'+source+';Object.assign(window,{drills,drill})}')
    ids=await g.ev('()=>__g.roster.flat().map(p=>p.num+100*p.team)')
    for sid in ids:
        result=json.loads(await g.ev('''sid=>{
           const g=__g,frames=[];
           const p=g.roster[+(sid>=100)].find(v=>v.num===sid%100);
           const u=p.A.body.mat.userData.u;
           const mark=drill(g,sid,'two',(p,q,k)=>{
             const mat=Array.from(p.A.body.sk.data.subarray(0,52*16));
             const d=p.dunk,kit=[...u.uSway.value.toArray(),u.uHem.value.z,u.uHem.value.w];
             frames.push({kit,stage:'',mat,ball:g.ball.pos.toArray(),style:d?.hk,hang:d?.t||0,un:p.unhook?.t,tilt:d?.tilt||0});
           });
           if(mark.finish<0)throw Error('No finish '+sid);
           frames[mark.release-2].stage='ink1';
           const img=u.uNum.value.image,c=document.createElement('canvas');c.width=512;c.height=256;
           const [x,y,w,h]=u.uNumR.value.toArray();
           c.getContext('2d').drawImage(img,x*img.width,y*img.height,w*img.width,h*img.height,0,0,512,256);
           return JSON.stringify({frames,type:c.toDataURL('image/png'),name:p.name,num:p.num,id:p.model,clip:mark.clip,
             pri:u.uPri.value.getHexString(),trim:u.uTrim.value.getHexString(),mark});
        }''',sid))
        folder=root/result['id']; folder.mkdir(exist_ok=True,parents=True)
        (folder/'type.png').write_bytes(base64.b64decode(result.pop('type').split(',')[1]))
        (folder/'motion.json').write_text(json.dumps(result.pop('frames'),separators=(',',':')))
        (folder/'card.json').write_text(json.dumps(result,ensure_ascii=False))
        print(sid,result['name'],result['clip'],result['mark']['count'],flush=True)
async def main():
    async with G(q='manual&norender&fast&botinput&seed=7',size=(600,360)) as g:
        await record(g,Path(sys.argv[1]))
if __name__=='__main__':asyncio.run(main())
