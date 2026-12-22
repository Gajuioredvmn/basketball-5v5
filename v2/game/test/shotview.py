# 投籃近景：從按下到球落下  python3 shotview.py out.jpg 出手距離u v 入速 [格數] [間隔] [放開誤差秒]
from play import *
async def main():
    out, u, v, sp = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), float(sys.argv[4]); n = int(sys.argv[5]) if len(sys.argv) > 5 else 24; dt = int(sys.argv[6]) if len(sys.argv) > 6 else 4; off = float(sys.argv[7]) if len(sys.argv) > 7 else 0
    async with G(q='manual&fast&pr=1.5&botinput', size=(600, 600)) as g:
        await g.ev('__g.startPractice(false)'); await g.ev('document.querySelectorAll(".btns,#joy,#tbtn,.ib,#pad").forEach(e=>e.style.visibility="hidden")')
        print(await g.ev('''([u,v,sp])=>{const g=__g,p=g.ctrl,I=g.inp;window.P=p;const tx=12.725-u,a=Math.atan2(-v,u);const back=sp*0.75+.0;g.setPos(p,tx-Math.cos(a)*back*4.2*sp*0,v,Math.PI/2);if(sp){g.setPos(p,tx-Math.cos(a)*(1.2+sp*2.6),v-Math.sin(a)*(1.2+sp*2.6),Math.atan2(Math.cos(a),Math.sin(a)));}else p.facing=Math.atan2(u,-v),g.setPos(p,tx,v,p.facing);g.ball.state='held';g.ball.holder=p;p.A.take(p.pos.x+.2,1.1,p.pos.z,'hold');p.drib=false;p.usedDrib=false;I.x=Math.cos(a);I.z=Math.sin(a);I.mag=sp;I.sprintHeld=sp>=1;for(let i=0;i<(sp?70:60);i++){g.tick(1);if(sp&&Math.hypot(p.pos.x-tx,p.pos.z-v)<.5)break;}I.b1=true;I.b1Down=true;let k=0;for(;k<40&&!p.sh;k++)g.tick(1);I.mag=0;return [k,p.A.an.act&&p.A.an.act.name,p.sh&&+p.sh.T.toFixed(2),p.sh&&+p.sh.win.toFixed(3),+p.vel.length().toFixed(1)]}''', [u, v, sp])); ims = []; L = []; C = await g.ev('[P.pos.x,P.pos.z]')
        for i in range(n):
            await g.ev('''([dt,off])=>{const g=__g,p=P;for(let i=0;i<dt;i++){if(p.sh&&p.sh.up==null&&p.sh.t>=p.sh.T+off&&g.inp.b1){g.inp.b1=false;g.inp.b1Up=true;}g.tick(1);}g.render(dt/60);const c=g.camera,q=p.A.body.P;c.position.set(q[0]-3.2,1.7,q[2]+5.2);c.fov=33;c.aspect=1;c.updateProjectionMatrix();c.lookAt(q[0]+.2,1.45,q[2]);c.updateMatrixWorld();g.stage.render(c);}''', [dt, off]); im = await g.shot(q=88); ims.append(im.resize((300, 300), Image.LANCZOS)); L.append(await g.ev('[P.action,P.A.an.act?+(P.A.an.f-P.A.an.act.c.s).toFixed(0):-1,P.released?1:0,+P.jy.toFixed(2),__g.ball.state,+__g.ball.pos.y.toFixed(1)]'))
        grid(ims, 8, out, 86); print(L)
asyncio.run(main())
