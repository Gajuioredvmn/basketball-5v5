# 終結動作近景：python3 fin.py out.jpg "片段或灌籃花式:u:v:速度:鏡頭(side/front/cam)" ...   u＝離籃框距離（沿 x）、v＝橫向
from play import *
async def main():
    out = sys.argv[1]; N = 14; ims = []
    async with G(q='manual&fast&pr=1.3&botinput', size=(480, 480)) as g:
        await g.ev('__g.startPractice(false)'); await g.ev('document.querySelectorAll(".btns,#joy,#tbtn,.ib,#pad,#hud,#msg,#sub").forEach(e=>e.style.visibility="hidden")')
        for a in sys.argv[2:]:
            n, u, v, sp, cam, *R = a.split(':') + ['side']; dt = int(R[0]) if R and R[0].isdigit() else 5
            r = await g.ev('''([n,u,v,sp])=>{const g=__g,p=g.ctrl,I=g.inp;window.P=p;p.sh=null;if(p.A.an.act)p.A.an.endAct();p.action=null;p.released=false;p.canDunk=true;p.sta=1;p.appr=null;p.forceLU=null;p.forceStyle=null;g.S.pr.ret=null;const tx=12.725-u,a=Math.atan2(-v,u);g.setPos(p,tx-Math.cos(a)*(sp*1.6),v-Math.sin(a)*(sp*1.6),Math.atan2(Math.cos(a),Math.sin(a)));g.ball.state='held';g.ball.holder=p;p.A.take(p.pos.x+.2,1.1,p.pos.z,'hold');p.drib=false;p.usedDrib=false;I.x=Math.cos(a);I.z=Math.sin(a);I.mag=Math.min(1,sp);I.sprintHeld=sp>=1;for(let i=0;i<150;i++){g.tick(1);if(Math.hypot(p.pos.x-12.725,p.pos.z)<Math.hypot(u,v))break;}const D={one:1,two:1,windmill:1,'360':1,reverse:1}[n];if(D)p.forceStyle=n;else p.forceLU=n;I.sprintHeld=false;I.b1=true;I.b1Down=true;let k=0;for(;k<60&&!(p.action==='layup'||p.action==='dunk');k++){g.tick(1);I.b1=false;}I.mag=0;const A=p.A.an.act;return [k,p.action,A&&A.name,A&&(A.from-A.c.s),A&&A.mir,A&&+(A.scale||1).toFixed(2),A&&+A.hs.toFixed(2),+p.vel.length().toFixed(1),p.scale.toFixed(2)]}''', [n, float(u), float(v), float(sp)]); print(a, r); L = []
            for i in range(N):
                await g.ev('''([dt,cam])=>{const g=__g,p=P;for(let i=0;i<dt;i++)g.tick(1);g.render(dt/60);p.A.body.lod(0);const c=g.camera,q=p.A.body.P;const mx=(q[0]+12.725)/2;if(cam==='side'){c.position.set(mx-.6,1.9,q[2]+6.4);c.lookAt(mx,1.75,q[2]*.6);c.fov=38;}else if(cam==='front'){c.position.set(8.2,1.8,4.6);c.lookAt(12.2,1.95,0);c.fov=44;}else if(cam==='back'){c.position.set(16.2,2.4,3.6);c.lookAt(12.2,1.8,0);c.fov=50;}if(cam!=='cam'){c.aspect=1;c.updateProjectionMatrix();c.updateMatrixWorld();g.stage.render(c);}}''', [dt, cam]); ims.append((await g.shot(q=90)).resize((240, 240), Image.LANCZOS)); L.append(await g.ev('[P.action,P.A.an.act?+(P.A.an.f-P.A.an.act.c.s).toFixed(0):-1,P.released?1:0,+P.jy.toFixed(2),__g.ball.state,+__g.ball.pos.y.toFixed(1)]'))
            print('  ', L)
        grid(ims, N, out, 86)
asyncio.run(main())
