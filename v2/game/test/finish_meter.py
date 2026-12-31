"""上籃、站著放、跳投、罰球的甜蜜點：在離手那一刻的前後放開，看評價、設定機率、真的得分、換軌跡時球速跳多少
finish_meter.py N [clubs]"""
import sys,asyncio,statistics as st; from play import G
JS=r'''([N,seed,kind,def_,off])=>{const g=__g,S=g.S,b=g.ball,I=g.inp,hy=Math.hypot;globalThis.LITE=0;let r=seed*7919+1;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};const out=[];
 for(let n=0;n<N;n++){g.resetPossession(0,'man');const s=S.attack[0],bx=s*12.725,T=g.teams[0],p=T[n%5];S.offCD=[99,99];S.screenCD=[99,99];const sd=n%2?1:-1;
  T.forEach((m,i)=>{if(m!==p)g.setPos(m,bx-s*(7.6+.3*i),(i%2?1:-1)*(5+.4*i),0)});g.teams[1].forEach((m,i)=>g.setPos(m,-bx+s*i,3-i,0));const Q=g.guardOf(p);
  const D=kind==='run'?4.9:kind==='close'?1.0:kind==='jump'?5.2:4;const a=sd*(kind==='close'?.7:.45),px=bx-s*D*Math.cos(a),pz=D*Math.sin(a);g.setPos(p,px,pz,Math.atan2(bx-px,-pz));
  if(def_){const k=kind==='run'?.75:kind==='close'?.5:.2;g.setPos(Q,px+(bx-px)*k,pz*(1-k),Math.atan2(px-bx,pz))}
  g.giveBall(p,'pass');g.setCtrl(p);p.sta=.9;I.x=I.z=I.mag=0;I.b1=false;const nS=(window.__shots||[]).length,s0=S.score[0];let pr=0,rec={k:null},pv=null;
  for(let f=0;f<300;f++){I.b1Down=I.b1Up=false;const d=hy(p.pos.x-bx,p.pos.z);S.shotClock=15;I.sprintHeld=false;if(kind==='run'&&!pr){I.x=(bx-p.pos.x)/d;I.z=-p.pos.z/d;I.mag=1}else I.x=I.z=I.mag=0;
   if(!pr&&(kind==='run'?d<3.3&&p.drib:f>30)&&!p.action){pr=1;I.b1Down=true;I.b1=true}
   else if(I.b1&&p.sh&&(off<-5?p.sh.t>.05:p.sh.t+1e-6>=p.sh.T+off*p.sh.win-1/60)&&off<9){I.b1=false;I.b1Up=true}
   const late=b.shot&&b.shot.late,v0=late?[b.vel.x,b.vel.y,b.vel.z]:null;
   g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
   if(p.sh&&p.sh.R){rec.T=p.sh.T;rec.win=p.sh.win;rec.tap=!!p.sh.tap}
   if(late&&b.state==='shot'&&b.shot&&!b.shot.late){rec.jv=+hy(b.vel.x-v0[0],b.vel.y-v0[1]+9.8/60,b.vel.z-v0[2]).toFixed(2)}
   const W=window.__shots||[];if(W.length>nS&&!rec.k){const x=W[nS];rec.k=x.k;rec.b=x.b;rec.t=f;rec.d=x.d;rec.sho=p.name;rec.relT=p.sh&&p.sh.t;if(p.sh)rec.dT=+(p.sh.t-p.sh.T).toFixed(3)}
   if(rec.k&&f>rec.t+12&&!rec.g){const x=W[nS];rec.g=p.shotGrade||'-';rec.p=x.p;rec.mk=x.make?1:0;rec.res=x.res}
   if(rec.k&&!rec.sc&&S.score[0]>s0)rec.sc=1;
   // A legal high bounce can still be in flight at tick 110.
   if(rec.k&&f>rec.t+110&&(rec.sc||b.state!=='shot'||f>rec.t+190)||S.phase!=='live'&&!rec.k)break}
  I.b1=false;if(!rec.k)rec.ph=S.phase+' '+p.action+' '+b.state;const W=window.__shots||[];if(W.length>nS)rec.res=W[nS].res;out.push(rec)}return out}'''
async def main():
    N=int(sys.argv[1]); bad=0
    async with G(9391,(300,200),'manual&botinput&fast&pr=.3&norender&q=300&clubs='+(sys.argv[2] if len(sys.argv)>2 else '0,1')) as g:
        await g.pg.wait_for_function("()=>__g.roster.flat().every(p=>p.A)",timeout=90000)
        await g.ev("()=>{const g=__g;g.step(1);g.step(1)}")
        for kind in (sys.argv[3].split(',') if len(sys.argv)>3 else ('close','run','jump')):
            for d in (0,1):
                for off in (-9,-1.8,-.6,0,.6,1.8,10):
                    try: L=await g.ev(JS,[N,5,kind,d,off])
                    except Exception as e: print(kind,d,off,'ERR',str(e)[:300]); bad+=1; continue
                    X=[x for x in L if x['k'] in ('layup','jump','hook')]; m=lambda k:round(st.mean(x[k] for x in X if x.get(k) is not None),2) if any(x.get(k) is not None for x in X) else None
                    if not X: print(kind,d,off,'沒出手',L[:2]); continue
                    print(kind,'有人守' if d else '沒人守','放開',{-9:'一點就放',10:'一直按著'}.get(off,f'{off:+.1f}格'),len(X),'評價',{g_:sum(x['g']==g_ for x in X) for g_ in sorted({x['g'] for x in X})},'基礎',m('b'),'機率',m('p'),'判進',sum(x['mk'] for x in X),'得分',sum(x.get('sc',0) for x in X),'蓋',sum(x['res']=='blk' for x in X),'窗±',m('win'),'甜蜜點',m('T'),'離手比甜蜜點晚',[x.get('dT') for x in X],'換軌跡速差',max([x['jv'] for x in X if x.get('jv') is not None] or [0]),[x for x in L if not x['k']][:1] or '',flush=True)
                    if off in(-.6,0,.6) and kind!='jump' and any(not x.get('sc') and x['res']!='blk' for x in X): print('   ！甜蜜點沒進',[x for x in X if not x.get('sc') and x['res']!='blk'][:3])
        print('err',g.err[:3])
        assert not bad and not g.err,(bad,g.err[:3])
asyncio.run(main())
