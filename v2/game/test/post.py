# 背框單打近景：python3 post.py out.jpg [張數] [每張 tick] [收尾：hook|spin|fade]
from play import *
async def main():
    a = sys.argv; out = a[1]; n = int(a[2]) if len(a) > 2 else 20; dt = int(a[3]) if len(a) > 3 else 8; fin = a[4] if len(a) > 4 else 'hook'; ims = []
    async with G(q='manual&fast&pr=1.4&botinput', size=(560, 480)) as g:
        await g.ev('document.querySelectorAll("#hud,#sub,.btns,#joy").forEach(e=>e.style.visibility="hidden")')
        await g.ev('''()=>{const g=__g;g.S.qlen=300;g.newGame();g.S.introT=99;let k=0;while(k++<4000&&!(g.S.phase==="live"&&g.ball.holder))g.tick(1);const S=g.S,c=g.teams[0][4],d=g.teams[1][4],s=S.attack[0];S.poss=0;S.fc=true;S.shotClock=24;window.P=c;window.Q=d;
         const h=g.ball.holder;if(h&&h!==c)h.A.drop();for(const p of g.players)if(p.A.an.act)p.A.an.endAct();g.setPos(c,s*8.6,1.6,-Math.PI/2*s);g.setPos(d,s*9.5,1.45,-Math.PI/2*s);g.teams[0].forEach((p,i)=>{if(p!==c)g.setPos(p,s*(2+i),-5+i*3,Math.PI/2*s)});g.teams[1].forEach((p,i)=>{if(p!==d)g.setPos(p,s*(4+i),-5+i*3,-Math.PI/2*s)});
         g.ctrl=c;g.ball.state='held';g.ball.holder=c;c.A.take(c.pos.x-s*.3,1.1,c.pos.z,'hold');c.drib=false;c.usedDrib=false;g.inp.mag=0;for(let i=0;i<10;i++){g.ctrl=c;g.tick(1);}}''')
        for i in range(n):
            await g.ev('''([i,n,dt,fin])=>{const g=__g,I=g.inp,s=g.S.attack[0],B=[g.S.attack[0]*13-P.pos.x,-P.pos.z],l=Math.hypot(...B);for(let k=0;k<dt;k++){if(g.ball.holder===P)g.ctrl=P;if(i===0&&k===0){I.mag=0;I.footHold=true;}else if(i<n*.62){I.x=B[0]/l;I.z=B[1]/l;I.mag=.9;}else if(i<n*.72){I.mag=0;}else if(!window.FIN){window.FIN=1;if(fin==='hook'){I.x=-B[1]/l;I.z=B[0]/l;I.mag=1;I.b1Down=true;}else if(fin==='spin'){I.mag=0;I.b4Down=true;}else{I.mag=0;I.b1Down=true;}}g.S.shotClock=20;g.tick(1);}
             P.A.body.lod(0);Q.A.body.lod(0);g.render(1/60);const c=g.camera,x=(P.pos.x+Q.pos.x)/2,z=(P.pos.z+Q.pos.z)/2;c.position.set(x-s*1.2,1.5,z+4.4);c.fov=36;c.aspect=560/480;c.updateProjectionMatrix();c.lookAt(x,1.05,z);c.updateMatrixWorld();g.stage.render(c);}''', [i, n, dt, fin]); ims.append(await g.shot(q=90))
            print(await g.ev('(()=>{const a=P.A.an;return [P.post?1:0,P.action,a.act?a.act.name:a.db.clips[a.db.cid[a.f|0]].n,+(a.act?a.f-a.act.c.s:0).toFixed(0),+P.pos.x.toFixed(2),+Math.hypot(P.pos.x-Q.pos.x,P.pos.z-Q.pos.z).toFixed(2),P.A.bl.fly?1:0].join(" ")})()'))
        grid(ims, 7, out, 88)
asyncio.run(main())
