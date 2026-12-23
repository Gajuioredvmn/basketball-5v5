# 球一格跳太遠（拿在手上／運球時，相對持球人）：balljump.py [秒數=300] [門檻公尺=.16] [種子=21]
from play import *
import collections
JS = r'''([T,TH,seed])=>{const g=__g,S=g.S;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};const out=[],f2=x=>+(+x).toFixed(2);let L=null,n=0,dr=0,fl=0;
 for(let i=0;i<T*60;i++){const h0=g.ball.holder,s0=g.ball.state;g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;const p=g.ball.holder,B=g.ball.pos;if(['break','timeout','replay','intro'].includes(S.phase)){L=null;continue;}
  const A=p&&p.A,an=A&&A.an,c=an&&g.db.clips[g.db.cid[an.f|0]],st={p,x:B.x,y:B.y,z:B.z,rx:A?A.x:0,rz:A?A.z:0,d:p?(p.action||A.mode)+' '+c.n+' '+(an.f-c.s).toFixed(1)+' '+A.bl.m+(A.bl.fly?'飛':'')+(A.bl.up?'上':''):s0+'→'+g.ball.state};
  if(L){n++;let d;if(p&&L.p===p){d=Math.hypot(B.x-L.x-(st.rx-L.rx),B.y-L.y,B.z-L.z-(st.rz-L.rz));}else d=Math.hypot(B.x-L.x,B.y-L.y,B.z-L.z);if(p&&A.bl.m==='drib'){dr++;if(A.bl.fly)fl++;}if(d>TH&&!(!p&&!L.p&&s0===g.ball.state)&&!(g.ball.state==='pass'||s0==='pass'&&!p))out.push([f2(S.gameT),p?p.name:'-',f2(d),L.d,st.d,f2(L.y),f2(B.y)]);}L=st;}
 return [out,n,dr,fl];}'''
async def main():
    a = sys.argv
    async with G(port=8267, q='auto&manual&fast&pr=.5&norender&q=300', size=(400, 240)) as g:
        R, n, dr, fl = await g.ev(JS, [int(a[1]) if len(a) > 1 else 300, float(a[2]) if len(a) > 2 else .16, int(a[3]) if len(a) > 3 else 21]); print('格', n, '運球格', dr, '在空中', f'{fl/max(1,dr):.0%}', '一格跳太遠', len(R)); C = collections.Counter(r[4].split()[0] + ' ' + r[4].split()[-1] for r in R); print(C.most_common(12))
        for r in sorted(R, key=lambda r: -r[2])[:24]: print('  ', *r)
asyncio.run(main())
