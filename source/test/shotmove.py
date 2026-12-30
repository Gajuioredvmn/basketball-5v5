"""招式（交叉、胯下、背後、轉身）做到一半按投籃：多久開始出手、有沒有漏掉。shotmove.py [種子]"""
import sys,asyncio,os,statistics as st; from play import G
DBG=os.environ.get('DBG')
JS=r'''([N,seed,kind])=>{const g=__g,S=g.S,b=g.ball,hy=Math.hypot;globalThis.LITE=1;let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};const out=[];
 for(let n=0;n<N;n++){g.resetPossession(0,'man');const p=g.teams[0][n%3],s=S.attack[0],bx=s*12.725,I=g.inp;S.offCD=[99,99];S.screenCD=[99,99];I.x=I.z=I.mag=0;I.b1=false;I.sprintHeld=false;
  if(b.holder!==p){g.ball.holder&&0;g.giveBall(p,'pass')}g.setCtrl(p);for(const q of g.teams[1]){q.pos.x+=0}
  const sgn=n%2?1:-1,run=(kind==='站著'?.8:.9+((n*37)%10)*.05);let pr=-1,a0=null,air=null,rel=null,t=0,fl=0,meter=null;const v0=()=>hy(p.vel.x,p.vel.z);let vp=0,why='';
  for(let f=0;f<260;f++){t=f/60;I.b1Down=I.b1Up=I.b2Down=false;I.x=I.z=I.mag=0;I.sprintHeld=false;S.shotClock=16;
   if(kind!=='站著'&&t<run){const tz=sgn*5.2,tx=bx-s*5.6,dx=tx-p.pos.x,dz=tz-p.pos.z,l=hy(dx,dz)||1;I.x=dx/l;I.z=dz/l;I.mag=1;I.sprintHeld=kind.includes('衝刺')}
   const at=kind.includes('停一下')?run+.25:run;if(pr<0&&t>=at){pr=t;I.b1Down=true;I.b1=true;vp=v0();fl=p.A.bl.fly?1:0;if(kind.includes('不放搖桿')){I.x=0;I.z=sgn;I.mag=1}}
   if(pr>=0&&kind.includes('不放搖桿')&&t<pr+.3){const tz=sgn*5.2,tx=bx-s*5.6,dx=tx-p.pos.x,dz=tz-p.pos.z,l=hy(dx,dz)||1;I.x=dx/l;I.z=dz/l;I.mag=1}
   g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
   if(pr>=0){if(a0==null&&['shoot','layup','dunk'].includes(p.action)){a0=t-pr;why=p.action;window.__lc=p.A.an.act?p.A.an.act.name||'':'';}if(meter==null&&p.sh&&p.sh.R>0)meter=t-pr;if(air==null&&p.pos.y+(p.jy||0)>.06&&a0!=null)air=t-pr;if(I.b1&&p.sh&&p.sh.R>0&&p.sh.t>=p.sh.T-.01){I.b1=false;I.b1Up=true}if(rel==null&&b.state==='shot'){rel=t-pr;break}}
  }I.b1=false;out.push({clip:window.__lc,a0,meter,air,rel,vp:+vp.toFixed(1),fl,why,T:p.sh?+p.sh.T.toFixed(2):null})}
 return out}'''
CJS=r'''([N,seed,mv,off])=>{const g=__g,S=g.S,b=g.ball,hy=Math.hypot;globalThis.LITE=1;let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};const out=[];
 for(let n=0;n<N;n++){g.resetPossession(0,'man');const p=g.teams[0][n%3],s=S.attack[0],bx=s*12.725,I=g.inp;S.offCD=[99,99];S.screenCD=[99,99];I.x=I.z=I.mag=0;I.b1=false;I.sprintHeld=false;if(b.holder!==p)g.giveBall(p,'pass');g.setCtrl(p);
  let pr=-1,a0=null,rel=null,air=null,t=0,why='',m0=-1,act='',mvn='';const sgn=n%2?1:-1;
  for(let f=0;f<300;f++){t=f/60;I.b1Down=I.b1Up=I.b2Down=I.b4Down=I.dashNew=false;I.x=I.z=I.mag=0;S.shotClock=16;
   if(t<.8){const tz=sgn*4.2,tx=bx-s*6.6,dx=tx-p.pos.x,dz=tz-p.pos.z,l=hy(dx,dz)||1;I.x=dx/l;I.z=dz/l;I.mag=1}
   if(m0<0&&t>=.8){const k=mv==='side'?[0,-sgn]:mv==='back'?[-s,0]:[s,0];I.x=k[0];I.z=k[1];I.mag=1;I.b4Down=true;m0=t}
   if(m0>=0&&pr<0&&t>=m0+off){pr=t;I.b1Down=true;I.b1=true;act=p.action||'';mvn=p.lastMove||''}
   g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
   if(b.holder&&b.holder.team===1||S.phase!=='live')break;
   if(pr>=0){if(a0==null&&['shoot','layup','dunk'].includes(p.action)){a0=t-pr;why=p.action}if(air==null&&a0!=null&&p.pos.y+(p.jy||0)>.06)air=t-pr;if(I.b1&&p.sh&&p.sh.R>0&&p.sh.t>=p.sh.T-.01){I.b1=false;I.b1Up=true}if(b.state==='shot'){rel=t-pr;break}}
  }I.b1=false;out.push({a0,rel,air,why,act,mvn})}
 return out}'''
async def main():
    sd=int(sys.argv[1]) if len(sys.argv)>1 else 1
    async with G(9391+sd,(300,200),'manual&botinput&fast&pr=.3&norender&q=300&clubs=0,1') as g:
        await g.pg.wait_for_function("()=>__g.roster.flat().every(p=>p.A)",timeout=90000)
        for mv in ('side','back','fwd'):
          for off in (.2,.4):
            L=await g.ev(CJS,[24,sd*77,mv,off]); m=lambda x:(lambda v:f"{1000*st.mean(v):.0f}（最慢 {1000*max(v):.0f}）" if v else '-')([y[x] for y in L if y[x] is not None])
            print(f"{mv} {off} 動作開始 {m('a0')}｜離地 {m('air')}｜球離手 {m('rel')}｜沒有投 {sum(x['a0'] is None for x in L)}/{len(L)}｜當時 { {w:sum(x['act']==w for x in L) for w in set(x['act'] for x in L)} } 出手 { {w:sum(x['why']==w for x in L) for w in set(x['why'] for x in L)} }", sorted({(round(x['a0'] or 9,2),str(x['mvn'])) for x in L},reverse=True)[:5])
        print(g.err[:2])
if __name__=='__main__': asyncio.run(main())
