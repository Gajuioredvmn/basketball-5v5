# 灌籃起跳有沒有地心引力：離地後骨盆高度、速度逐格；手指離籃框多遠
# dunkg.py 代號(dD/dE/dS) 背號,背號… [LAT]
from play import *
REC = r'''([n,tag,LAT])=>{const g=__g,I=g.inp;g.startPractice(false);const p=window.P=g.ctrl;p.sid=n;p.lefty=[0,109,125].includes(n);p.A.hand=p.lefty?0:1;p.jmp=1.05;p.canDunk=true;p.sta=1;const s=g.S.attack[0],lt=p.lefty?-LAT:LAT,st=tag==='dS';const x0=s*(st?11.1:4.6),z0=st?.7:lt*1.5;g.setPos(p,x0,z0,0);const yaw=Math.atan2(s*12.6-p.pos.x,-p.pos.z);g.setPos(p,x0,z0,yaw);p.forceMake=true;p.forceDK=tag;p.forceLU=null;
 I.mag=st?0:1;const go=()=>{const dx=s*12.6-p.pos.x,dz=-p.pos.z,l=Math.hypot(dx,dz);I.x=dx/l;I.z=dz/l;};go();I.sprintHeld=!st;I.b1=I.b1Down=I.b1Up=false;let i=0;const D=()=>Math.hypot(s*12.6-p.pos.x,p.pos.z);
 if(!st){for(;i<200&&D()>4.8;i++){go();g.tick(1);}}else for(;i<30;i++)g.tick(1);
 I.b1=true;I.b1Down=true;let k=0;for(;k<90&&!(p.action==='layup'||p.action==='dunk'||p.action==='shoot');k++){go();g.tick(1);if(p.queue||p.appr||p.action)I.b1Down=false;}I.b1Down=false;I.b1=false;const A=p.A.an.act,F=[];const nm=A&&A.name;
 for(let t=0;t<170;t++){g.tick(1);if(g.S.phase==='replay')g.S.replay.t=99;const b=p.A.body,P=b.P,an=p.A.an;F.push([P[0]*s,P[1],P[2],an.act&&an.act.air?1:0,p.action==='hang'?1:0,Math.min(P[17*3+1],P[21*3+1])-b.c.toeY,p.released?1:0,g.ball.pos.y,an.lift,p.jy]);}
 return {nm,F,act:A&&A.ev&&A.ev.off};}'''
async def main():
    tag = sys.argv[1]; nums = [int(x) for x in sys.argv[2].split(',')]; LAT = float(sys.argv[3]) if len(sys.argv) > 3 else 1.6; import numpy as np
    async with G(q='manual&fast&pr=.3&botinput&norender', size=(300, 200)) as g:
        for n in nums:
            r = await g.ev(REC, [n, tag, LAT]); F = np.array(r['F'])
            if not F[:, 3].any(): print(n, r['nm'], '沒起跳'); continue
            o = int(np.argmax(F[:, 3] > 0)); h = int(np.argmax(F[:, 4] > 0)) if F[:, 4].any() else o + 40; y = F[:, 1]; v = np.gradient(y) * 60; x = np.hypot(np.gradient(F[:, 0]), np.gradient(F[:, 2])) * 60; m = h - o; t = np.arange(m) / 60; c = np.polyfit(t, y[o:h], 2) if m > 4 else [0, 0, 0]
            print(n, r['nm'], f'離地到抓框 {m/60:.2f} 秒', f'骨盆 {y[o]:.2f}→{y[h]:.2f} 最高 {y[o:h+1].max():.2f}', f'離地速度 {v[o+1]:.2f}', f'等效重力 {-2*c[0]:.1f}', f'水平 {np.hypot(F[h,0]-F[o,0],F[h,2]-F[o,2]):.2f}m 起跳前速度 {x[max(0,o-12):o].mean():.1f} 空中速度 {x[o:h].mean():.1f}', f'下蹲 {y[o]-y[max(0,o-25):o].min():.2f}')
            print('   v:', ' '.join(f'{a:.1f}' for a in v[o-4:h+3:2])); print('   水平:', ' '.join(f'{a:.1f}' for a in x[max(0,o-12):h+3:2]))
asyncio.run(main())
