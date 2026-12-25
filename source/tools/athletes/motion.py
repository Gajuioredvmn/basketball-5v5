"""Export the game's skin matrices, number atlas and ball path to the Blender rig."""
from play import G
from dunk_frame import RUN
from pathlib import Path
import asyncio,sys,base64,json
out=Path(sys.argv[1])
async def main():
    async with G(q='manual&fast&pr=.45&botinput&norender&seed=7',size=(640,320)) as g:
        js=RUN.replace('const aim=', '''const frames=[],save=()=>{
           const body=p.A.body,m=body.sk.data,u=body.mat.userData.u;
           p.face.update(1/60,body,p.A.look,true);
           const kit=[...u.uSway.value.toArray(),u.uHem.value.z,u.uHem.value.w];
           const facial=p.face.E.flatMap(v=>v.toArray());
           const d=p.dunk;
           frames.push({kit,facial,hang:d?.t||0,style:d?.hk,un:p.unhook?.t,tilt:d?.tilt||0,mat:Array.from(m.slice(0,52*16)),ball:g.ball.pos.toArray(),stage:C.st});
        };
        const aim=''').replace('aim()>5;i++)g.tick(1);','aim()>5;i++){g.tick(1);save();}').replace('aim(); g.tick(1);','aim(); g.tick(1);save();').replace('if(d)g.tick(1,d);','if(d)g.tick(1,d);if(d||C.st==="ink1"&&!frame)save();').replace('return {name:who.name','return {frames, name:who.name')
        # Keep the same two-hand swing for pose comparisons.
        js=js.replace('p.forceMake=true;', 'p.forceMake=true;p.forceHang="swing2";')
        js=js.replace('C.p || !through','C.p || !through || p.action==="hang" || p.unhook || p.jy>.06')
        data=await g.ev(js,150)
        frames=data.pop('frames')
        print(data,len(frames))
        (out/'motion.json').write_text(json.dumps(frames))
        print(await g.ev('''()=>{const u=__g.roster[1].find(p=>p.num===50).A.body.mat.userData.u;return [u.uNumR.value.toArray(),u.uNum.value.image.constructor.name,u.uPri.value.getHexString(),u.uTrim.value.getHexString()]}'''))
        tex=await g.ev('''()=>{const u=__g.roster[1].find(p=>p.num===50).A.body.mat.userData.u;return u.uNum.value.image.toDataURL()}''')
        (out/'type.png').write_bytes(base64.b64decode(tex.split(',')[1]))
asyncio.run(main())
