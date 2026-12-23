# 灌籃定格過場：ink.py out.jpg 片段(dD/dE/dS) 背號,背號… [每隔幾秒一張=0.1] [張數]  環境變數 SHOT=base|side|q SEED
from play import *
import os
async def main():
    a = sys.argv; out, tag = a[1], a[2]; nums = [int(x) for x in a[3].split(',')]; dt = float(a[4]) if len(a) > 4 else .1; N = int(a[5]) if len(a) > 5 else 26; LAT = float(os.environ.get('LAT', '1.6')); SAVE = os.environ.get('SAVE'); ims = []; W, H = 844, 390
    async with G(q='manual&fast&pr=%s&botinput' % os.environ.get('PR', '1.4'), size=(W, H)) as g:
        await g.pg.wait_for_function('__g.INKER', timeout=30000)
        if os.environ.get('SEED'): await g.ev(f'()=>{{let s={os.environ["SEED"]}*7919;Math.random=()=>{{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}};}}')
        await g.ev('window.DBG=%d' % int(os.environ.get('DBG', '0')))
        for j, n in enumerate(nums):
            r = await g.ev('''([n,tag,LAT])=>{const g=__g,I=g.inp;if(g.CIN.p){g.CIN.skip=true;g.cineFrame(1/60);}g.startPractice(false);const p=window.P=g.teams[0].find(q=>q.num===n)||g.roster[0].find(q=>q.num===n)||g.ctrl;const same=p===g.ctrl;const q=g.ctrl;window.P=q;q.sid=n;q.lefty=[0,109,125].includes(n);q.A.hand=q.lefty?0:1;q.jmp=1.05;const s=g.S.attack[0],lt=q.lefty?-LAT:LAT;const st=tag==='dS';g.setPos(q,s*(st?11.1:5.4),st?.7:lt*1.5,0);const yaw=Math.atan2(s*12.6-q.pos.x,-q.pos.z);g.setPos(q,q.pos.x,q.pos.z,yaw);q.forceMake=true;q.forceDK=tag;q.sta=1;
 I.mag=st?0:1;const go=()=>{const dx=s*12.6-q.pos.x,dz=0-q.pos.z,l=Math.hypot(dx,dz);I.x=dx/l;I.z=dz/l;};go();I.sprintHeld=!st;I.b1=I.b1Down=I.b1Up=false;let i=0;const D=()=>Math.hypot(s*12.6-q.pos.x,q.pos.z);
 if(!st){for(;i<200&&D()>5.0;i++){go();g.tick(1);}}else for(;i<30;i++)g.tick(1);
 I.b1=true;I.b1Down=true;let k=0;for(;k<90&&!(q.action==='layup'||q.action==='dunk'||q.action==='shoot');k++){go();g.tick(1);if(q.queue||q.appr||q.action)I.b1Down=false;}I.b1Down=false;I.b1=false;q.forceMake=true;return [q.name,q.action,q.A.an.act&&q.A.an.act.name,g.CIN.st];}''', [n, tag, LAT]); print(n, r)
            await g.ev('([K])=>{const g=__g;for(let i=0;i<120&&g.CIN.st==="wait";i++)g.cineFrame(1/60);if(K&&g.CIN.p){for(let i=0;i<200&&g.CIN.shot.k!==K;i++)g.cineShot(g.CIN.p);g.cineFrame(1/60);}}', [os.environ.get('SHOT')]); st0 = ''
            for k in range(N):
                im = await g.shot(q=92); ims.append(im); st = await g.ev('[__g.CIN.st,__g.CIN.t,__g.CIN.shot&&__g.CIN.shot.k]')
                if SAVE: os.makedirs(SAVE, exist_ok=True); im.save(f'{SAVE}/{j}_{k:02d}_{st[0]}.jpg', quality=94)
                if st[0] != st0: print('   ', k, st); st0 = st[0]
                if not st[0] and k > 2: ims += [im] * 0; break
                r = await g.ev('([n])=>{const L=[];for(let i=0;i<n;i++){__g.cineFrame(1/60);if(window.DBG)L.push([__g.CIN.st,P.action,P.A.an.act&&+(P.A.an.f-P.A.an.act.ev.rel).toFixed(1),P.released,__g.ball.state].join(" "));}return L;}', [round(dt * 60)])
                if os.environ.get('DBG'): print(r)
        print(g.err[:3]); grid(ims, int(os.environ.get('COL', '6')), out, 88)
asyncio.run(main())
