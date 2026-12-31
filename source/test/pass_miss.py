"""傳球有沒有接到：每一次傳球的結果；沒人碰到、接的人自己漏接的，印出球離他多近、多快、他在做什麼。pass_miss.py 場數 每節秒數"""
from play import *
JS='''([seed,ql])=>{const DT=1/60,g=__g,S=g.S,b=g.ball;let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};S.qlen=ql;S.diff=1;g.newGame();const O=[];let cur=null,out0=S.outN||0;const Q=[0,0,0];
 const end=(res)=>{const e=cur;cur=null;if(!e)return;delete e.ps;e.res=res;O.push(e)};
 for(let i=0;i<60*ql*14;i++){if(S.phase==='over')break;if(S.phase==='intro')S.introT=99;g.tick(1,DT);if(g.CIN.p){g.CIN.skip=true;g.cineStep(DT)}
  const ps=b.pass;
  if(cur){const e=cur,t=e.to;if(b.holder){end(b.holder===e.toP?'接到':b.holder.team===e.toP.team?'隊友撿到':(e.dfl?'被抄':'對手撿到'))}
   else if(S.phase!=='live'){end((S.outN||0)!==e.o0?'出界':'哨音')}
   else if(b.state==='shot')end('直接出手');
   else{const p=e.toP,P=p.A.body.P;if(ps&&(ps.deflected||b.poke))e.dfl=1;const d=Math.hypot(p.pos.x-b.pos.x,p.pos.z-b.pos.z);if(d<e.mn){e.mn=+d.toFixed(2);e.y=+b.pos.y.toFixed(2);e.v=+Math.hypot(p.vel.x,p.vel.z).toFixed(1);e.bv=+Math.hypot(b.vel.x,b.vel.z).toFixed(1);e.act=p.action||'';e.ang=+((((Math.atan2(b.pos.x-p.pos.x,b.pos.z-p.pos.z)-p.facing)*180/Math.PI+540)%360)-180).toFixed(0);e.late=+(e.ps.t-e.ps.T).toFixed(2);e.ng=p.noGrabT>0;e.st=b.state}
     let hg=9;for(const h of[0,1]){p.A.palm(h,Q);hg=Math.min(hg,Math.hypot(Q[0]-b.pos.x,Q[1]-b.pos.y,Q[2]-b.pos.z)-.12)}if(hg<e.hand)e.hand=+hg.toFixed(2)}}
  if(!cur&&b.state==='pass'&&ps&&S.phase==='live'&&ps.to&&ps.to.A)cur={ps,toP:ps.to,kind:ps.kind,T:+ps.T.toFixed(2),lob:!!ps.lob,bn:!!ps.bounce,mn:9,hand:9,o0:S.outN||0,n:ps.from.name+'→'+ps.to.name};}
 return O.map(e=>{delete e.toP;delete e.o0;return e})}'''
async def main():
    N=int(sys.argv[1]) if len(sys.argv)>1 else 2; ql=int(sys.argv[2]) if len(sys.argv)>2 else 120; A=[]
    import collections
    async with G(9400+os.getpid()%90,(300,200),'auto&manual&fast&pr=.3&norender&clubs='+os.environ.get('CL','0,1')) as g:
        for k in range(N): A+=await g.ev(JS,[1031+k*7,ql]); print('第',k,'場',len(A),flush=True)
        assert not g.err,g.err[:2]
    c=collections.Counter(e['res'] for e in A); m=[e for e in A if e['res'] not in('接到','被抄','哨音','直接出手') and not e.get('dfl')]
    print(os.environ.get('ROOT','').split('/')[-1],'傳球',len(A),dict(c),'｜沒人碰到、自己漏接',len(m),'%.1f%%'%(100*len(m)/max(1,len(A))),'其中出界',sum(e['res']=='出界' for e in m))
    print(collections.Counter(e['kind'] for e in m), collections.Counter(e['kind'] for e in A))
    for e in m: print(json.dumps(e,ensure_ascii=False))
asyncio.run(main())
