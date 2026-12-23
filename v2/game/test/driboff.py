# 落地點被挪開多少（避開腳）：driboff.py [秒數=200] [種子=3]
from play import *
JS = r'''([T,seed])=>{const g=__g,S=g.S;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};const out=[],f2=x=>+(+x).toFixed(2);let cur=null,L=null;
 for(let i=0;i<T*60;i++){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;if(S.phase==='timeout'){S.showT=0;const b=document.getElementById('subGo');b&&b.click();}if(S.phase==='break'){const b=document.getElementById('brkBtn');b&&b.click();}
  const p=g.ball.holder;if(!p||S.phase!=='live'||p.A.bl.m!=='drib'){cur=null;L=null;continue;}const A=p.A,bl=A.bl,an=A.an,c=g.db.clips[g.db.cid[an.f|0]];
  if(bl.fly&&!bl.up){const m=Math.hypot(bl.bx||0,bl.bz||0);if(!cur){cur={m:0,n:c.n,f:Math.round(an.f-c.s),act:p.action||'-',v:f2(Math.hypot(p.vel.x,p.vel.z)),x:bl.from!==bl.to,sp:0};out.push(cur);}cur.m=Math.max(cur.m,f2(m));if(L&&L.p===p){const rx=bl.x-L.x-(A.x-L.rx),rz=bl.z-L.z-(A.z-L.rz);cur.sp=Math.max(cur.sp,f2(Math.hypot(rx,rz)*60));}}else cur=null;L={p,x:bl.x,z:bl.z,rx:A.x,rz:A.z};}
 return out;}'''
async def main():
    a = sys.argv; import numpy as np
    async with G(port=8351, q='auto&manual&fast&pr=.3&norender&q=300', size=(400, 240)) as g:
        r = await g.ev(JS, [int(a[1]) if len(a) > 1 else 200, int(a[2]) if len(a) > 2 else 3]); m = np.array([x['m'] for x in r]); sp = np.array([x['sp'] for x in r])
        print('拍數', len(r), ' 有挪 >.03:', f'{np.mean(m > .03):.0%}', ' >.15:', f'{np.mean(m > .15):.0%}', ' >.3:', f'{np.mean(m > .3):.0%}', ' 最大', m.max()); print('球相對人的橫向速度（下去那段，公尺／秒）分位 50/90/98/最大', np.percentile(sp, [50, 90, 98, 100]).round(1))
        for x in sorted(r, key=lambda x: -x['m'])[:12]: print('  ', x)
        print('橫向最快：'); [print('  ', x) for x in sorted(r, key=lambda x: -x['sp'])[:8]]
asyncio.run(main())
