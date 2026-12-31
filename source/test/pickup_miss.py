"""撿地板球撿不撿得到：每一次彎腰撿球的結果、沒撿到的差多少、沒撿到之後彎著多久。pickup_miss.py 亂數 顆數"""
from play import *
JS='''([seed,N])=>{const g=__g,S=g.S,b=g.ball,HX=g.HX,HZ=g.HZ;let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};S.diff=1;const O=[],M=new Map();let k=0;const T=()=>{g.tick(1,1/60);k++;if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}if(S.phase==='over')g.newGame();
  for(const p of g.players){const A=p.act;let e=M.get(p);if(e&&(e.A!==A||p.action!=='pickup')){e.end=k;e.after=e.gf?k-e.gf:0;M.delete(p);if(!e.got&&e.gf==null)e.cut=1;delete e.A;O.push(e)}
   if(p.action==='pickup'&&A&&S.phase==='live'){e=M.get(p);if(!e){if(b.holder)continue;e={A,v:+Math.hypot(p.vel.x,p.vel.z).toFixed(1),bv:+Math.hypot(b.vel.x,b.vel.z).toFixed(1),d:+Math.hypot(p.pos.x-b.pos.x,p.pos.z-b.pos.z).toFixed(2),n:+(A.ev.grab-p.A.an.f).toFixed(0),mg:9,got:false,by:b.pos.y.toFixed(1),nm:A.c?A.c.n:''};M.set(p,e)}
    if(b.holder===p&&!e.got){e.got=true;e.at=+(p.A.an.f-A.ev.grab).toFixed(1)}if(!b.holder){const o=[0,0,0];for(const h of[0,1]){p.A.palm(h,o);const q=Math.hypot(o[0]-b.pos.x,o[1]-b.pos.y,o[2]-b.pos.z)-.12;if(q<e.mg){e.mg=+q.toFixed(2);e.mf=+(p.A.an.f-A.ev.grab).toFixed(1)}}}
    if(e.gf==null&&p.A.an.f>=A.ev.grab){e.gf=k;e.gap=A.tgt?+Math.hypot(p.pos.x-A.tgt.x,p.pos.z-A.tgt.z).toFixed(2):null;e.held=!!b.holder&&b.holder!==p}}}};
 let gd=0,wait=0,n=0;
 while(O.length<N&&gd++<120000){T();if(wait-->0)continue;if(!(S.phase==='live'&&S.fc&&b.state==='held'&&b.holder&&!b.holder.action&&b.holder.holdT>.4&&S.clock>6))continue;const h=b.holder,R=Math.random,q=g.teams[h.team].filter(q=>q!==h&&!q.action)[Math.floor(R()*4)];if(!q)continue;
  const a=R()*6.28,v=1+3.2*R(),off=.8+1.6*R(),c=R()*6.28;h.noGrabT=.5;b.state='loose';b.holder=null;b.shot=null;b.pass=null;b.missed=false;b.lastTeam=R()<.5?h.team:1-h.team;b.pos.set(Math.max(-HX+1,Math.min(HX-1,q.pos.x+Math.cos(c)*off)),.2+.5*R(),Math.max(-HZ+1,Math.min(HZ-1,q.pos.z+Math.sin(c)*off)));b.vel.set(Math.cos(a)*v,R(),Math.sin(a)*v);wait=150}
 return O}'''
async def main():
    sd=int(sys.argv[1]) if len(sys.argv)>1 else 5; N=int(sys.argv[2]) if len(sys.argv)>2 else 80
    async with G(9500+os.getpid()%90,(300,200),'auto&manual&fast&pr=.3&norender&q=900') as g:
        O=await g.ev(JS,[sd,N]); assert not g.err,g.err[:2]
    L=[e for e in O if not e.get('held')]; m=[e for e in L if not e['got'] and e.get('gf')]; got=[e for e in L if e['got']]
    print(os.environ.get('ROOT','').split('/')[-1],'彎腰撿球',len(L),'撿到',len(got),'沒撿到',len(m),'中途放棄',sum(1 for e in L if not e['got'] and not e.get('gf')),'｜別人先拿走',len(O)-len(L))
    import statistics as st
    if m: print('沒撿到：手離球最近',sorted(e['mg'] for e in m),'｜之後還彎著（格）中位',st.median(e['after'] for e in m),'最久',max(e['after'] for e in m),'｜身體離預定位置',sorted(e['gap'] for e in m if e['gap'] is not None))
    if len(sys.argv)>3:
        for e in sorted(L,key=lambda e:e['got']): print(e)
asyncio.run(main())
