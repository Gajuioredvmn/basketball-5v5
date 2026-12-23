# 整個人一格轉太多：yawjump.py [秒數=300] [種子=31] [門檻弧度=.25]
from play import *
JS = r'''([T,seed,TH])=>{const g=__g,S=g.S;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};const out=[],H=new Map(),w=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a;},f2=x=>+(+x).toFixed(2);
 for(let i=0;i<T*60;i++){const ph=S.phase;g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;for(const p of g.players){const A=p.A,an=A.an,D=A.body.D,h=H.get(p),c=g.db.clips[g.db.cid[an.f|0]];const q=[0,1].map(k=>{const o=(k?3:0)*4,x=D[o],y=D[o+1],z=D[o+2],v=D[o+3];return Math.atan2(2*(x*z+v*y),1-2*(x*x+y*y));}),st={y:an.root.yaw,q,x:A.x,z:A.z,d:(p.action||A.mode)+' '+c.n+' '+(an.f-c.s).toFixed(1)+(an.ov?'+'+an.ov.c.n:'')};
  if(h){const a=w(st.y-h.y),b=w(q[0]-h.q[0]),e=w(q[1]-h.q[1]);if(Math.max(Math.abs(a),Math.abs(b),Math.abs(e))>TH)out.push([f2(S.gameT),ph+'→'+S.phase,p.name,f2(a),f2(b),f2(e),f2(Math.hypot(st.x-h.x,st.z-h.z)),h.d,st.d]);}H.set(p,st);}}
 return out;}'''
async def main():
    a = sys.argv
    async with G(port=8269, q='auto&manual&fast&pr=.5&norender&q=300', size=(400, 240)) as g:
        R = await g.ev(JS, [int(a[1]) if len(a) > 1 else 300, int(a[2]) if len(a) > 2 else 31, float(a[3]) if len(a) > 3 else .25]); print(len(R), '（根轉、骨盆轉、胸轉、移動）')
        for r in R[:40]: print('  ', *r)
asyncio.run(main())
