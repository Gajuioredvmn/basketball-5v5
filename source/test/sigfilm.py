# 個人招牌動作連續畫面：python3 sigfilm.py out.jpg 片段代號(lA/lB/lC/lR/lP/dD/dE/dS) 背號... [環境變數 N 張數、DT 間隔、ANG 角度、LAT 起點左右]
from play import *
import os
async def main():
    a = sys.argv; out, tag = a[1], a[2]; N = int(os.environ.get('N', '10')); DT = int(os.environ.get('DT', '6')); LAT = float(os.environ.get('LAT', '2.4')); ims = []
    async with G(q='manual&fast&pr=1.2&botinput', size=(440, 480)) as g:
        await g.ev('document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn").forEach(e=>e.style.visibility="hidden")')
        for n in [int(x) for x in a[3:]]:
            r = await g.ev('''([n,tag,LAT])=>{const g=__g,I=g.inp;g.startPractice(false);const p=window.P=g.ctrl;p.sid=n;p.lefty=[0,109,125].includes(n);p.A.hand=p.lefty?0:1;p.jmp=1.05;const s=g.S.attack[0],lt=p.lefty?-LAT:LAT;const st=tag==='lP'||tag==='dS',dk=tag[0]==='d';g.setPos(p,s*(st?11.1:tag==='lR'?8.4:5.4),st?.7:tag==='lR'?lt*2.2:lt*1.5,0);const yaw=Math.atan2(s*12.6-p.pos.x,-p.pos.z);g.setPos(p,p.pos.x,p.pos.z,yaw);p.forceMake=true;p.forceLU=dk?null:tag;p.forceDK=dk?tag:null;p.sta=1;
 I.mag=st?0:1;const go=()=>{const dx=s*12.6-p.pos.x,dz=(tag==='lR'?-Math.sign(lt)*.6:0)-p.pos.z,l=Math.hypot(dx,dz);I.x=dx/l;I.z=dz/l;};go();I.sprintHeld=dk&&!st;I.b1=I.b1Down=I.b1Up=false;let i=0;const D=()=>Math.hypot(s*12.6-p.pos.x,p.pos.z);
 if(!st){for(;i<200&&D()>5.0;i++){go();g.tick(1);}}else for(;i<30;i++)g.tick(1);
 I.b1=true;I.b1Down=true;let k=0;for(;k<90&&!(p.action==='layup'||p.action==='dunk'||p.action==='shoot');k++){go();g.tick(1);if(p.queue||p.appr||p.action)I.b1Down=false;}I.b1Down=false;I.b1=false;const A=p.A.an.act;return [p.action,A&&A.name,A&&Math.round(A.from-A.c.s),A&&A.ev.off-A.c.s,A&&A.mir,D().toFixed(2),i,k];}''', [n, tag, LAT]); print(n, r)
            await g.ev('''()=>{const g=__g,A=P.A.an.act;if(!A)return;for(let i=0;i<120&&P.A.an.act===A&&P.A.an.f<A.ev.off-(%s);i++)g.tick(1);}''' % os.environ.get('PRE', '7'))
            for k in range(N):
                await g.ev('''([D])=>{const g=__g;for(let i=0;i<D;i++)g.tick(1);g.render(1/60);P.A.body.lod(0);const s=g.S.attack[0],c=g.camera,q=P.A.body.P,x=(q[0]*.6+s*12.0*.4),z=q[2]*.6;c.position.set(x+s*2.3,1.7,z+%s);c.fov=36;c.aspect=440/480;c.updateProjectionMatrix();c.lookAt(x+s*.1,2.15,z);c.updateMatrixWorld();g.stage.render(c);}''' % os.environ.get('CZ', '4.8'), [DT]); ims.append(await g.shot(q=88))
            print('   ', await g.ev('[__g.ball.state,P.action,P.released]'))
        grid(ims, N, out, 86)
asyncio.run(main())
