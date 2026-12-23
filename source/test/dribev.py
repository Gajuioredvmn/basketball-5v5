# 資料庫裡每一拍運球（離手→回手）的時間、手的高度，和「球最快要多久」比
from play import *
JS = r'''()=>{const g=__g,db=g.db,G=9.8,BR=.12,need=(y,y1,v)=>{const d=Math.max(0,y-BR),td=(Math.sqrt(v*v+2*G*d)-v)/G,u=.84*(v+G*td),r=Math.max(.05,y1-BR);return td+(u-Math.sqrt(Math.max(1,u*u-2*G*r)))/G;};const out=[],o=new Float32Array(3);
 for(const c of db.clips){if(c.t!=='D'||!c.ev)continue;c.ev.forEach((v,k)=>{const a=Math.round(c.s+v[0]),b=Math.min(Math.round(c.s+v[2]),c.e-1),h0=v[1]==='R'?1:0,h1=v[3]==='R'?1:0;db.palmAt(a,false,h0,o);const y0=o[1]-BR*.95,x0=o[0],z0=o[2];db.palmAt(b,false,h1,o);const y1=o[1]-BR*.95,D=db.rootDelta(a,b,false,{}),T=(v[2]-v[0])/30;const hold=k+1<c.ev.length?(c.ev[k+1][0]-v[2])/30:null;
  out.push([c.n,k,+T.toFixed(3),+y0.toFixed(2),+y1.toFixed(2),+need(y0,y1,6.2).toFixed(3),+need(y0,y1,9.5).toFixed(3),v[1]+v[3]+(v[4]||''),hold==null?null:+hold.toFixed(3),+Math.hypot(D.x,D.z).toFixed(2),+x0.toFixed(2),+o[0].toFixed(2)]);});}
 return out;}'''
async def main():
    async with G(port=8331, q='manual&fast&pr=.3&norender&botinput', size=(400, 240)) as g:
        r = await g.ev(JS); import numpy as np
        T = np.array([x[2] for x in r]); n6 = np.array([x[5] for x in r]); n9 = np.array([x[6] for x in r]); hold = np.array([x[8] for x in r if x[8] is not None])
        print('拍數', len(r), ' 飛行秒數 分位', np.percentile(T, [2, 10, 25, 50, 75, 90, 98]).round(3)); print('手上停留秒數 分位', np.percentile(hold, [2, 10, 25, 50, 75, 90, 98]).round(3))
        for rate in (1, 1.15):
            print(f'rate {rate}: T/need(6.2)<.85 → {np.mean(T / rate < n6 * .85):.1%}   T/need(9.5)<.8 → {np.mean(T / rate < n9 * .8):.1%}   <1 → {np.mean(T / rate < n9):.1%}')
        print('最短的幾拍：'); [print('  ', x) for x in sorted(r, key=lambda x: x[2] / x[6])[:14]]
        print('放球時手離身體中線（公尺，左正右負）分位', np.percentile([abs(x[10]) for x in r], [2, 10, 25, 50, 75, 90]).round(2))
asyncio.run(main())
