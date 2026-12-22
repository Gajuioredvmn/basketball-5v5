# 投籃片段近景：python3 js.py out.jpg 片段:u:v:入速:模式(n/fade/post) ...
from play import *
async def main():
    out = sys.argv[1]; N = 14; ims = []
    async with G(q='manual&fast&pr=1.4&botinput', size=(480, 480)) as g:
        await g.ev('__g.startPractice(false)'); await g.ev('document.querySelectorAll(".btns,#joy,#tbtn,.ib,#pad,#hud,#msg,#sub,#meter").forEach(e=>e.style.visibility="hidden")')
        for a in sys.argv[2:]:
            n, u, v, sp, mode = (a.split(':') + ['n'])[:5]
            print(a, await g.ev('''([n,u,v,sp,mode])=>{const g=__g,p=g.ctrl,I=g.inp;window.P=p;p.sh=null;if(p.A.an.act)p.A.an.endAct();p.action=null;p.released=false;p.forceJS=mode==='n'?n:null;p.post=null;g.S.pr.ret=null;const tx=12.725-u,a=Math.atan2(-v,u);g.setPos(p,tx-Math.cos(a)*(sp*1.6),v-Math.sin(a)*(sp*1.6),Math.atan2(Math.cos(a),Math.sin(a)));g.ball.state='held';g.ball.holder=p;p.A.take(p.pos.x+.2,1.1,p.pos.z,'hold');p.drib=false;p.usedDrib=false;I.x=Math.cos(a);I.z=Math.sin(a);I.mag=sp;I.sprintHeld=sp>=1;for(let i=0;i<90;i++){g.tick(1);if(sp&&Math.hypot(p.pos.x-tx,p.pos.z-v)<.4)break;}if(mode==='fade'){I.x=-Math.cos(a);I.z=-Math.sin(a);I.mag=1;}if(mode==='post'){p.post={t:0,dur:9,away:0};for(let i=0;i<60;i++){p.post=p.post||{t:0,dur:9,away:0};g.tick(1);}I.mag=0;}I.b1=true;I.b1Down=true;let k=0;for(;k<40&&!p.sh;k++)g.tick(1);I.mag=0;const A=p.A.an.act;return [k,p.action,A&&A.name,A&&(A.from-A.c.s),p.sh&&+p.sh.T.toFixed(2),+p.vel.length().toFixed(1)]}''', [n, float(u), float(v), float(sp), mode]))
            for i in range(N):
                await g.ev('''()=>{const g=__g,p=P;for(let i=0;i<4;i++){if(p.sh&&p.sh.up==null&&p.sh.t>=p.sh.T&&g.inp.b1){g.inp.b1=false;g.inp.b1Up=true;}g.tick(1);}g.render(4/60);p.A.body.lod(0);const c=g.camera,q=p.A.body.P;c.position.set(q[0]-1.6,1.7,q[2]+5.0);c.fov=36;c.aspect=1;c.updateProjectionMatrix();c.lookAt(q[0]+.3,1.5,q[2]);c.updateMatrixWorld();g.stage.render(c);}'''); ims.append((await g.shot(q=90)).resize((240, 240), Image.LANCZOS))
        grid(ims, N, out, 86)
asyncio.run(main())
