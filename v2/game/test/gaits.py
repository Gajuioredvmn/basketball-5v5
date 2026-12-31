"""把同一隊十個人擺在一起比：跑步、運球前進、站著運球、防守滑步、站著等球，看每個人的動作是不是真的不一樣。
gaits.py out.jpg [隊=0] [哪幾種=run,drib,dstand,low,ready] [幾個相位=2]"""
from play import *
REC=r'''([club,modes,ph])=>{const g=__g,out=[],N=56*16;let r=5;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
 for(const p of g.roster[0]){const a=p.A,an=a.an,row=[];for(const m of modes){if(an.act)an.endAct();if(a.bl.on)a.drop();an.ov=null;an.pin=null;a.hands=null;a.fold=null;a.seat=null;an.reaction=null;const dir=1;g.setPos(p,-8,0,Math.PI/2);
   const v={run:5.8,drib:4.2,dstand:0,low:0,ready:0,walk:1.9}[m];const lat=m==='low'?2.4:0;
   if(m==='drib'||m==='dstand'){p.drib=p.usedDrib=false;p.action=null;a.setMode('hold');g.giveBall(p,'test');p.action=null;for(let z=0;z<20;z++)a.update(1/60);g.startDribble(p,1)}else a.setMode(m==='run'||m==='walk'?'free':m);
   const fr=[];for(let n=0;n<60*2.6;n++){Object.assign(an.goal,{vx:v,vz:lat*(n%80<40?1:-1),yaw:Math.PI/2,tx:null,tz:null});a.update(1/60);if(n>=100&&(n-100)%Math.max(1,Math.floor(20/ph))===0&&fr.length<ph)fr.push([a.body.sk.data.slice(0,N),a.body.P[0],a.body.P[2],a.bl.on?[a.bl.x,a.bl.y,a.bl.z]:null])}
   if(g.ball.holder===p){p.drib=false;g.ball.holder=null}row.push(fr)}out.push([p,row])}window.GT=out;return out.map(o=>o[0].name+' '+o[0].arch)}'''
SET=r'''([i,m,k,W,H,ang])=>{const g=__g,[p,row]=GT[i],F=row[m][k],c=g.camera;for(const q of [...g.roster[0],...g.roster[1],...g.refs])if(q.A)q.A.body.group.visible=false;p.A.body.sk.data.set(F[0]);p.A.body.sk.boneTexture.needsUpdate=true;p.A.body.lod(0);p.A.body.group.visible=true;if(p.hair)p.hair.mesh&&0;g.ballMesh.visible=!!F[3];if(F[3])g.ballMesh.position.set(...F[3]);const d=5.4;c.position.set(F[1]+Math.cos(ang)*d,1.35,F[2]+Math.sin(ang)*d);c.fov=26;c.aspect=W/H;c.lookAt(F[1],.98,F[2]);c.updateProjectionMatrix();c.updateMatrixWorld();g.stage.render(c);return 1}'''
async def main():
    a=sys.argv; club=int(a[2]) if len(a)>2 else 0; M=(a[3] if len(a)>3 else 'run,drib,dstand,low,ready').split(','); ph=int(a[4]) if len(a)>4 else 2; W,H=230,300
    async with G(port=8440,q=f'auto&manual&fast&pr=1&clubs={club},{(club+1)%6}',size=(W,H)) as g:
        await g.pg.wait_for_function('()=>__g.roster.flat().every(p=>!!p.A)',timeout=110000)
        await g.ev('document.querySelectorAll(".btns,#joy,#tbtn,.ib,#pad,#hud,#msg,#sub,#score,#meter,#brk,#subp,#intro,#letterbox").forEach(e=>e.style.visibility="hidden")')
        names=await g.ev(REC,[club,M,ph]); await g.ev('()=>{__g.S.paused=true;__g.render(1/60);}')
        o=Image.new('RGB',(W*10,(H)*len(M)*ph+22),'white'); d=ImageDraw.Draw(o)
        for i,n in enumerate(names):
            d.text((i*W+6,4),n,fill='black',font=F_)
            for m in range(len(M)):
                for k in range(ph):
                    await g.ev(SET,[i,m,k,W,H,-1.15 if k%2==0 else -.25]); o.paste(await g.shot(q=92),(i*W,22+H*(m*ph+k)))
        o.save(a[1],quality=88); print(names,g.err[:2])
from PIL import ImageDraw,ImageFont
F_=ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',13)
asyncio.run(main())
