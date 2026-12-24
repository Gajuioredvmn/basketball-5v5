# 抓框連續畫面：hangfilm.py out.jpg 灌籃片段(dD/dE/dS) 種類,種類… 背號[,背號…]  環境變數 N 張數 DT 間隔(格) PRE 幾格前開始 CAM=low|side|front|under CZ 距離
from play import *
import os
async def main():
    a = sys.argv; out, tag = a[1], a[2]; kinds = a[3].split(','); nums = [int(x) for x in a[4].split(',')]; N = int(os.environ.get('N', '10')); DT = int(os.environ.get('DT', '6')); PRE = float(os.environ.get('PRE', '0')); LAT = float(os.environ.get('LAT', '1.6')); CAM = os.environ.get('CAM', 'low'); CZ = float(os.environ.get('CZ', '3.4')); FOV = float(os.environ.get('FOV', '42')); SAVE = os.environ.get('SAVE'); ims = []
    async with G(q='manual&fast&pr=1.2&botinput', size=(440, 520)) as g:
        await g.ev('document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn").forEach(e=>e.style.visibility="hidden")')
        for j, kd in enumerate(kinds):
            n = nums[j % len(nums)]
            r = await g.ev('''([n,tag,LAT,kd])=>{const g=__g,I=g.inp;g.startPractice(false);const p=window.P=g.ctrl;p.sid=n;p.lefty=[0,109,125].includes(n);p.A.hand=p.lefty?0:1;p.jmp=tag==='dS'?1.3:1.05;p.role=3;const s=g.S.attack[0],lt=p.lefty?-LAT:LAT;const st=tag==='dS';g.setPos(p,s*(st?11.1:5.4),st?.7:lt*1.5,0);const yaw=Math.atan2(s*12.6-p.pos.x,-p.pos.z);g.setPos(p,p.pos.x,p.pos.z,yaw);p.forceMake=true;p.forceDK=tag==='gd5'||tag==='gd3'||tag==='gd4'?tag:tag;p.forceHang=kd==='auto'?null:kd;p.sta=1;
 I.mag=st?0:1;const go=()=>{const dx=s*12.6-p.pos.x,dz=0-p.pos.z,l=Math.hypot(dx,dz);I.x=dx/l;I.z=dz/l;};go();I.sprintHeld=true;I.b1=I.b1Down=I.b1Up=false;let i=0;const D=()=>Math.hypot(s*12.6-p.pos.x,p.pos.z);
 if(!st){for(;i<200&&D()>5.0;i++){go();g.tick(1);}}else for(;i<30;i++)g.tick(1);
 I.b1=true;I.b1Down=true;let k=0;for(;k<90&&!(p.action==='layup'||p.action==='dunk'||p.action==='shoot');k++){go();g.tick(1);if(p.queue||p.appr||p.action)I.b1Down=false;}I.b1Down=false;I.b1=false;const A=p.A.an.act;return [p.action,A&&A.name,A&&A.mir,D().toFixed(2),i,k];}''', [n, tag, LAT, kd]); print(n, kd, r)
            r = await g.ev('''([PRE])=>{const g=__g;const Q=[];let i=0;const e=P.A.an.act&&P.A.an.act.ev.rel;for(;i<160&&P.action!=='hang'&&!(PRE>0&&P.A.an.f>=e-PRE);i++){g.tick(1);g.stageStep(1/60);}return [P.action,P.dunk&&P.dunk.hk,P.dunk&&P.dunk.two,P.dunk&&P.dunk.g,P.dunk&&P.dunk.F,i];}''', [PRE]); print('   ', r)
            for k in range(N):
                info = await g.ev('''([D,CAM,CZ,FOV,k,CY])=>{const g=__g;const m=k?D:0;for(let i=0;i<m;i++){g.tick(1);g.stageStep(1/60);}g.updateFaces(1/60);const s=g.S.attack[0],c=g.camera,q=P.A.body.P;const rx=s*12.725,r3=3.05;g.render(1/60);P.A.body.lod(0);
 if(CAM==='low'){c.position.set(rx-s*CZ*.55,1.15,CZ*.84);c.lookAt(rx-s*.05,2.35,0);}else if(CAM==='side'){c.position.set(rx-s*.2,CY,CZ);c.lookAt(rx-s*.2,CY-.05,0);}else if(CAM==='q'){c.position.set(rx-s*CZ*.75,CY+.25,CZ*.66);c.lookAt(rx-s*.15,CY,0);}else if(CAM==='front'){c.position.set(rx-s*CZ,1.6,.3);c.lookAt(rx,2.4,0);}else if(CAM==='under'){c.position.set(rx+s*1.2,1.0,CZ*.9);c.lookAt(rx-s*.1,2.45,0);}else{const h=(P.dunk&&P.dunk.hand?13:9)*3;const G=[q[h],q[h+1],q[h+2]];c.position.set(G[0]-s*CZ*.5,G[1]+.1,G[2]+CZ*.8);c.lookAt(G[0]+s*.05,G[1]+.05,G[2]*.6);}
 c.fov=FOV;c.aspect=440/520;c.updateProjectionMatrix();c.updateMatrixWorld();g.stageStep(0);g.stage.render(c);const d=P.dunk;const w=i=>[q[i*3]-rx,q[i*3+1]-3.048,q[i*3+2]].map(x=>+x.toFixed(2));return [P.action,d&&+(d.t||0).toFixed(2),w(0),w(9),w(13)]}''', [DT, CAM, CZ, FOV, k, float(os.environ.get('CY', '2.2'))]); 
                if os.environ.get('DBG'): print('     ', info)
                ims.append(await g.shot(q=90))
                if SAVE: os.makedirs(SAVE, exist_ok=True); ims[-1].save(f'{SAVE}/{j}_{k:02d}.jpg', quality=93)
        print(g.err[:3]); grid(ims, N, out, 86)
asyncio.run(main())
