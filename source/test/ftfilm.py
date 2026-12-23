# 罰球習慣：從拿到球拍到出手   ftfilm.py out.jpg nums...
from play import *
async def main():
    A = sys.argv; ims = []; N = 14
    async with G(q='manual&fast&pr=1.3&botinput&norender&q=300', size=(210, 330)) as g:
        await g.ev('document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn,#letterbox,#intro").forEach(e=>e.style.visibility="hidden")')
        await g.ev('''()=>{const g=__g,S=g.S;g.newGame();for(let i=0;i<20;i++)g.tick(1);S.introT=99;for(let i=0;i<3000&&!(S.phase==='live'&&g.ball.state==='held');i++)g.tick(1);}''')
        for n in [int(x) for x in A[2:]]:
            r = await g.ev('''n=>{const g=__g,S=g.S,sh=g.players.find(p=>p.team===(n>=100?1:0));sh.sid=n;window.Q=sh;if(g.ball.holder){g.ball.holder.A.drop();g.ball.holder=null;}g.ball.state='dead';S.ft=null;g.ctrl=g.teams[0].find(p=>p!==sh)||g.ctrl;g.startFT(sh,2,false);let i=0;for(;i<900&&!(S.ft&&S.ft.stage==='aim');i++)g.tick(1);return [sh.name,i,S.phase];}''', n); T = 0; t = []
            for k in range(N):
                e = await g.ev('''()=>{const g=__g,S=g.S,p=Q;for(let i=0;i<15;i++)g.tick(1);g.render();const c=g.camera,s=Math.sign(p.pos.x);for(const o of [...g.players,...g.refs])o.A.body.group.visible=o===p;p.A.body.lod(0);c.position.set(p.pos.x+s*2.2,1.5,p.pos.z+4.4);c.fov=30;c.aspect=innerWidth/innerHeight;c.updateProjectionMatrix();c.lookAt(p.pos.x,1.15,p.pos.z);c.updateMatrixWorld();g.stage.render(c);return [S.ft&&S.ft.stage,p.action,p.A.an.ov&&p.A.an.ov.name,p.drib?'d':'']}'''); t.append('/'.join(str(x) for x in e if x)); ims.append(await g.shot(q=86))
            print(n, r, t)
        grid(ims, N, A[1], 84)
asyncio.run(main())
