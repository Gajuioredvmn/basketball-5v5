# 跳躍有沒有地心引力：離地那段骨盆是不是照 9.81 上下、最高點有沒有停太久、落地有沒有往下吸收
# gravity.py 分鐘 種子
from play import *
JS = '''([N])=>{const g=__g,S=g.S,W=window;const R=W.__gr=W.__gr||{ev:[]};const pv=W.__gp=W.__gp||new Map();
 for(let i=0;i<N;i++){g.tick(1);if(S.phase==='intro')S.introT=99;if(S.phase==='replay')S.replay.t=99;for(const p of g.players){const a=p.A.an,P=p.A.body.P;let q=pv.get(p);if(!q){q={h:[],j:null};pv.set(p,q);}q.h.push([P[1],p.A.body.P[17*3+1]-p.A.body.c.toeY,p.A.body.P[21*3+1]-p.A.body.c.toeY]);if(q.h.length>40)q.h.shift();
   const air=!!(a.act&&a.act.air)&&!a.pin&&p.action!=='hang';if(air&&!q.j){q.j={k:(p.action||'')+':'+a.act.name,pre:q.h.slice(-30).map(x=>x[0]),y:[],ft:[],post:[],hs:a.act.hs,x0:P[0],z0:P[2],k0:p.A.k};}
   if(q.j){const j=q.j;if(j.post.length===0&&air){j.y.push(P[1]);j.ft.push(Math.min(q.h[q.h.length-1][1],q.h[q.h.length-1][2]));j.x1=P[0];j.z1=P[2];}else{if(a.pin||p.action==='hang'){q.j=null;continue;}j.post.push(P[1]);if(j.post.length>=36){R.ev.push(j);q.j=null;}}}
  }}return 1;}'''
async def main():
    mins = float(sys.argv[1]); seed = int(sys.argv[2])
    async with G(port=8180 + seed % 20, q='auto&manual&fast&pr=.3&norender&q=300', size=(300, 200)) as g:
        await g.ev(f'()=>{{let s={seed}*7919;Math.random=()=>{{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}};}}')
        for i in range(round(mins*6)): await g.ev(JS, [600])
        ev = await g.ev('()=>__gr.ev'); import numpy as np, collections; D = collections.defaultdict(list)
        for j in ev:
            y = np.array(j['y']); n = len(y)
            if n < 10: continue
            t = np.arange(n)/60; c = np.polyfit(t, y, 2); res = np.sqrt(np.mean((np.polyval(c, t)-y)**2)); h = y.max()-min(y[0], y[-1]); hold = np.sum(y > y.max()-.04)/60; ideal = 2*np.sqrt(2*.04/9.81); vup = (y[2]-y[0])*30; vdn = (y[-1]-y[-3])*30; pre = np.array(j['pre']); post = np.array(j['post']); crouch = y[0]-pre.min(); dip = y[-1]-post.min(); stand = post[-1]; tdip = post.argmin()/60
            k = j['k']; k = k.split(':')[0] + ':' + (k.split(':')[1] if not k.split(':')[1][-1].isdigit() or len(k.split(':')[1]) < 4 else k.split(':')[1].rstrip('0123456789'))
            D[k].append([n/60, h, -2*c[0], res*100, hold/ideal, vup, vdn, crouch, dip, tdip, np.hypot(j['x1']-j['x0'], j['z1']-j['z0']), j['hs']])
        print('動作 | 次數 滯空秒 高度 重力(應9.8) 偏離拋物線cm 頂點停留倍數 起跳速 落地速 蓄力下蹲 落地下沉 下沉秒 水平距離 高度倍率')
        for k, v in sorted(D.items(), key=lambda x: -len(x[1])):
            m = np.mean(v, 0); print(f'{k:22s} {len(v):3d} ' + ' '.join(f'{x:6.2f}' for x in m))
asyncio.run(main())
