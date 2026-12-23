# 罰球拿球的手部特寫（同轉播角度放大＋手部近看）  ftclose.py out.jpg 背號… [環境變數 N 張數 DT 間隔 PRE 先跑幾格]
import os; from play import *
async def main():
    A = sys.argv; ims = []; N = int(os.environ.get('N', 6)); DT = int(os.environ.get('DT', 22))
    async with G(q='manual&fast&pr=2&botinput&norender&q=300', size=(420, 420)) as g:
        await g.ev('document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn,#letterbox,#intro,#tac").forEach(e=>e.style.visibility="hidden")')
        await g.ev('''()=>{const g=__g,S=g.S;g.newGame();for(let i=0;i<20;i++)g.tick(1);S.introT=99;for(let i=0;i<3000&&!(S.phase==='live'&&g.ball.state==='held');i++)g.tick(1);}''')
        for n in [int(x) for x in A[2:]]:
            await g.ev('''n=>{const g=__g,S=g.S,sh=g.players.find(p=>p.num+p.team*100===n)||g.players.find(p=>p.team===(n>=100?1:0));sh.sid=n;window.Q=sh;if(g.ball.holder){g.ball.holder.A.drop();g.ball.holder=null;}g.ball.state='dead';S.ft=null;g.ctrl=g.teams[0].find(p=>p!==sh)||g.ctrl;g.startFT(sh,2,false);let i=0;for(;i<900&&!(S.ft&&S.ft.stage==='aim');i++)g.tick(1);}''', n); R1 = []; R2 = []; t = []
            for k in range(N):
                e = await g.ev('''([dt])=>{const g=__g,S=g.S,p=Q;for(let i=0;i<dt;i++)g.tick(1);g.render();const c=g.camera,s=Math.sign(p.pos.x);for(const o of [...g.players,...g.refs])o.A.body.group.visible=o===p;p.A.body.lod(0);const P=p.A.body.P;c.position.set(p.pos.x-s*1.2,3.2,p.pos.z+5.2);c.fov=22;c.aspect=1;c.updateProjectionMatrix();c.lookAt(p.pos.x,1.0,p.pos.z);c.updateMatrixWorld();g.stage.render(c);return [S.ft&&S.ft.stage,p.action,p.A.an.ov&&p.A.an.ov.name,p.drib?'d':'',p.A.bl.m]}''', [DT]); t.append('/'.join(str(x) for x in e if x)); R1.append(await g.shot(q=90))
                await g.ev('''()=>{const g=__g,p=Q,c=g.camera,s=Math.sign(p.pos.x),b=g.ball.pos;c.position.set(b.x+s*.55,b.y+.28,b.z+1.05);c.fov=30;c.updateProjectionMatrix();c.lookAt(b.x,b.y,b.z);c.updateMatrixWorld();g.stage.render(c);}'''); R2.append(await g.shot(q=90))
            print(n, t); ims += [i.resize((420, 420), Image.LANCZOS) for i in R1 + R2]
        grid(ims, N, A[1], 88)
asyncio.run(main())
