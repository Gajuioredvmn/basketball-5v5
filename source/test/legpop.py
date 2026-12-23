# 腿部一格突跳的原因：印出前後兩格的腳步狀態   legpop.py [秒數=120] [門檻=45] [種子=27] [最多=6]
from play import *
JS = r'''([T,TH,seed,MX])=>{const g=__g,S=g.S;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 const H=new Map(),out=[],D2=180/Math.PI;const f2=x=>+x.toFixed(3);
 for(const p of g.players){const an=p.A.an,j=an.jump.bind(an);an.jump=(f,m,o)=>{const k0=g.db.clips[g.db.cid[an.f|0]],k1=g.db.clips[g.db.cid[f|0]];an._jl=[S.gameT,k0.n,+(an.f-k0.s).toFixed(1),an.mir,k1.n,f-k1.s,m,!!o];j(f,m,o);an._ro=Array.from(an.ro.slice(14*3,22*3)).map(f2);};
  const lg=an.legs.bind(an);an.legs=(dt,st)=>{const P=an.b.P;an._fk=[17,21].map(k=>[P[k*3],P[k*3+1],P[k*3+2]].map(f2));an._fkD=Array.from(an.b.D.slice(14*4,22*4));an._hip=[P[0],P[1],P[2]].map(f2);lg(dt,st);};}
 for(let i=0;i<T*60&&out.length<MX;i++){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;if(!['live','inbound','dead','ft'].includes(S.phase)){H.clear();continue;}
  for(const p of g.players){const A=p.A,an=A.an,b=A.body,D=b.D,P=b.P,c=g.db.clips[g.db.cid[an.f|0]];const v=[0,0];const st={t:f2(S.gameT),cl:c.n,f:+(an.f-c.s).toFixed(1),mir:an.mir,act:p.action||A.mode,yaw:f2(an.root.yaw),st:f2(an.st||0),hip:[P[0],P[1],P[2]].map(f2),fk:an._fk,fkD:an._fkD,feet:[0,1].map(h=>{const F=an.feet[h],o=[0,0];an.clipToe(h,o);const k=h?21:17,q=h?18:14;return {con:!!F.con,lock:!!F.lock,st:F.st?f2(F.st.t):null,ox:f2(F.ox),oz:f2(F.oz),toe:[P[k*3],P[k*3+1],P[k*3+2]].map(f2),knee:[P[q*3+3],P[q*3+4],P[q*3+5]].map(f2),clip:[f2(o[0]),f2(o[1])]};}),D:Array.from(D.slice(14*4,22*4)),j:an._jl,ro:an._ro};
   const h=H.get(p);if(h){let m=0,mb=0;for(const k of [0,1,4,5]){let d=0;for(let q=0;q<4;q++)d+=st.D[k*4+q]*h.D[k*4+q];const a=2*Math.acos(Math.min(1,Math.abs(d)))*D2;if(a>m){m=a;mb=14+k;}}if(m>TH){let fm=[];for(const k of [0,1,4,5]){let d=0;for(let q=0;q<4;q++)d+=st.fkD[k*4+q]*h.fkD[k*4+q];fm.push(Math.round(2*Math.acos(Math.min(1,Math.abs(d)))*D2));}out.push({n:p.name,m:Math.round(m),b:mb,fk:fm,a:h,z:st});}}H.set(p,st);}}
 return out;}'''
async def main():
    a = sys.argv; T, TH, sd, mx = int(a[1]) if len(a) > 1 else 120, float(a[2]) if len(a) > 2 else 45, int(a[3]) if len(a) > 3 else 27, int(a[4]) if len(a) > 4 else 6
    async with G(port=8263, q='auto&manual&fast&pr=.5&norender&q=300', size=(400, 240)) as g:
        R = await g.ev(JS, [T, TH, sd, mx])
        for r in R:
            print('###', r['n'], r['m'], '度 骨', r['b'], ' FK 這一格各轉', r['fk'], ' 上次換片段', r['z']['j'])
            for k in 'az':
                x = r[k]; print('  ', x['t'], x['act'], x['cl'], x['f'], x['mir'], '骨盆', x['hip'], 'yaw', x['yaw'], 'st', x['st'])
                for h in (0, 1): F = x['feet'][h]; print('      ', 'LR'[h], 'con' if F['con'] else '---', 'lock' if F['lock'] else '', F['st'], '偏', F['ox'], F['oz'], '腳尖', F['toe'], 'FK腳尖', x['fk'][h], '片段腳尖', F['clip'], '膝', F['knee'])
            print('   ro', r['z']['ro'][:12], r['z']['ro'][12:])
asyncio.run(main())
