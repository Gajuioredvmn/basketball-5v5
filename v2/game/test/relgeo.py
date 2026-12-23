# 出手那一刻球離籃框多遠、多高、飛多久、最高到哪：relgeo.py [代號,…=lR] [背號,…|all] [按下距離=4.3] [加速=1]
from play import *
import numpy as np
GO = open(os.path.dirname(os.path.abspath(__file__)) + '/finfilm.py').read().split("GO = r'''")[1].split("'''")[0]
RUN = r'''()=>{const g=__g,p=P,B=g.ball,bx=BX,out={name:null};let rel=null,top=0,t=0;
 for(let i=0;i<400;i++){g.tick(1);const A=p.A.an.act;if(!out.name&&A)out.name=A.name;if(!rel&&p.released){rel={y:B.pos.y,h:Math.hypot(B.pos.x-bx,B.pos.z),side:Math.abs(B.pos.z),front:Math.abs(bx)-Math.abs(B.pos.x),v:B.vel.length(),hipH:p.A.body.P[1],hipD:Math.hypot(p.A.body.P[0]-bx,p.A.body.P[2]),air:p.jy};}
  if(rel){t+=1/60;top=Math.max(top,B.pos.y);if(B.state!=='shot'||B.pos.y<2.9&&B.vel.y<0&&t>.15){out.t=t;break;}}}
 if(!rel)return out;return {...out,...rel,top,made:g.ball.hRec&&g.ball.hRec.made};}'''
async def main():
    a = sys.argv; tags = (a[1] if len(a) > 1 else 'lR').split(','); PD = float(a[3]) if len(a) > 3 else 4.3; SP = int(a[4]) if len(a) > 4 else 1
    async with G(port=8401, q='manual&fast&pr=.3&norender&botinput', size=(400, 240)) as g:
        sids = await g.ev('[...__g.roster[0],...__g.roster[1]].map(p=>p.num+p.team*100)'); nums = sids if len(a) < 3 or a[2] == 'all' else [int(x) for x in a[2].split(',')]
        for tag in tags:
            R = []
            for n in nums:
                if not await g.ev('([t,n])=>!!(__g.db.by[t+n]||__g.db.by[t])', [tag, n]): continue
                await g.ev('()=>{window.__noDunk=1;}'); r0 = await g.ev(GO, [n, tag, PD, SP, .8]); await g.ev('()=>{P.canDunk=false;}'); r = await g.ev(RUN)
                if 'y' in r: R.append(r); print(f"  {tag}{n:<4} {str(r0[0]):6} {str(r['name']):7} 出手高 {r['y']:.2f} 離框心 {r['h']:.2f}（側 {r['side']:.2f} 前 {r['front']:.2f}）球速 {r['v']:.1f} 最高 {r['top']:.2f} 飛 {r['t']:.2f}s 人離框 {r['hipD']:.2f} 離地 {r['air']:.2f} {'進' if r['made'] else '沒進'}")
                else: print('  ', tag, n, r0, '沒出手')
            if R: print(f"{tag}: 出手高 中位 {np.median([r['y'] for r in R]):.2f}  離框心 中位 {np.median([r['h'] for r in R]):.2f}  球最高 中位 {np.median([r['top'] for r in R]):.2f}  飛行 中位 {np.median([r['t'] for r in R]):.2f}s  進 {sum(r['made'] for r in R)}/{len(R)}")
asyncio.run(main())
