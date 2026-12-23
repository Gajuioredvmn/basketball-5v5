# 換片段：每段播多久、為什麼換、是不是在同一小段反覆跳   dwell.py [秒數=200] [種子=5]
from play import *
import collections, numpy as np
JS = r'''([T,seed])=>{const g=__g,S=g.S;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};const out=[];
 for(const p of g.players){const an=p.A.an,j=an.jump.bind(an);let last=null;an.jump=(f,m,o)=>{const db=g.db,k0=db.clips[db.cid[an.f|0]],k1=db.clips[db.cid[f|0]],now=g._t||0;if(last!=null&&!o&&!an.act)out.push([p.A.mode,k0.n,+(an.f-k0.s).toFixed(1),k0.l,k1.n,f-k1.s,k1.l,+(now-last).toFixed(3),an.f>k0.e-3?1:0,m===an.mir?0:1,+Math.hypot(p.vel.x,p.vel.z).toFixed(1)]);last=o?null:now;j(f,m,o);};}
 for(let i=0;i<T*60;i++){g._t=(g._t||0)+1/60;g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;}return out;}'''
async def main():
    a = sys.argv; T = int(a[1]) if len(a) > 1 else 200; sd = int(a[2]) if len(a) > 2 else 5
    async with G(port=8265, q='auto&manual&fast&pr=.5&norender&q=300', size=(400, 240)) as g:
        R = await g.ev(JS, [T, sd]); n = len(R); print('換片段', n, '次', round(n / T / 10, 2), '次/人秒')
        d = np.array([r[7] for r in R]); print('停留秒 5/25/50/75%', np.percentile(d, [5, 25, 50, 75]).round(2), '小於0.2秒', f'{(d<.2).mean():.1%}', '小於0.12', f'{(d<.12).mean():.1%}')
        E = [r for r in R if r[8]]; print('片段播完才換', len(E), f'{len(E)/n:.0%}', '跳到離結尾不到12格', sum(r[6] - r[5] < 12 for r in E), '同片段往回跳不到6格', sum(r[1] == r[4] and r[2] - r[5] < 6 for r in E))
        C = collections.Counter((r[0], r[1], r[4], r[5] // 3 * 3) for r in R if r[7] < .2); print('短停留最多', C.most_common(14)); C = collections.Counter((r[0], r[1]) for r in E if r[1] == r[4] and r[2] - r[5] < 6); print('反覆跳的片段', C.most_common(14))
        M = collections.defaultdict(list); [M[(r[0], '站' if r[10] < .3 else '慢' if r[10] < 2 else '中' if r[10] < 4 else '快')].append(r[7]) for r in R]; print({' '.join(k): (len(v), round(float(np.median(v)), 2)) for k, v in sorted(M.items(), key=lambda x: -len(x[1]))[:16]})
asyncio.run(main())
