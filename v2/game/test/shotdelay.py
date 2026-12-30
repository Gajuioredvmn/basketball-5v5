"""按投籃到真的出手要多久：玩家用不同方式跑到定位再按投籃。印每一段的時間（毫秒）。shotdelay.py [種子]"""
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
CJS=r'''([N,seed,off])=>{const g=__g,S=g.S,b=g.ball,hy=Math.hypot;globalThis.LITE=1;let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};const out=[];
 for(let n=0;n<N;n++){g.resetPossession(0,'man');const p=g.teams[0][n%2],s=S.attack[0],bx=s*12.725,I=g.inp;S.offCD=[99,99];S.screenCD=[99,99];I.x=I.z=I.mag=0;I.b1=false;I.sprintHeld=false;if(b.holder!==p)g.giveBall(p,'pass');g.setCtrl(p);
  let pr=-1,tc=-1,a0=null,rel=null,air=null,t=0,q=null,why='',ps=false,jump=0;
  for(let f=0;f<300;f++){t=f/60;I.b1Down=I.b1Up=I.b2Down=false;I.x=I.z=I.mag=0;S.shotClock=16;
   if(!ps&&t>.5+(n%4)*.2&&!p.action&&b.holder===p){let bd=1e9;for(const m of g.teams[0])if(m!==p){const d=hy(m.pos.x-p.pos.x,m.pos.z-p.pos.z),k=Math.abs(d-6)+(hy(m.pos.x-bx,m.pos.z)<3?9:0);if(k<bd){bd=k;q=m}}const l=hy(q.pos.x-p.pos.x,q.pos.z-p.pos.z);I.x=(q.pos.x-p.pos.x)/l;I.z=(q.pos.z-p.pos.z)/l;I.mag=1;I.b2Down=true;ps=true}
   const left=b.state==='pass'&&b.pass?b.pass.T-b.pass.t:9;
   if(ps&&pr<0&&(off<0?left<=-off+1e-6:tc>=0&&t-tc>=off-1e-6)){pr=t;I.b1Down=true;I.b1=true}
   g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
   const h=b.holder;if(ps&&tc<0&&h&&h!==p&&h.team===0){tc=t;q=h}if(ps&&tc<0&&(['rebound','block'].includes(p.action)))jump=1;if(h&&h.team===1||S.phase!=='live')break;
   if(tc>=0&&pr>=0){const w=Math.max(tc,pr);if(a0==null&&['shoot','layup','dunk'].includes(q.action)){a0=t-w;why=q.action}if(air==null&&a0!=null&&q.pos.y+(q.jy||0)>.06)air=t-w;if(I.b1&&q.sh&&q.sh.R>0&&q.sh.t>=q.sh.T-.01){I.b1=false;I.b1Up=true}if(b.state==='shot'){rel=t-w;break}}
  }I.b1=false;out.push({a0,rel,air,why,tc,jump})}
 return out}'''
async def main():
    sd=int(sys.argv[1]) if len(sys.argv)>1 else 1
    async with G(9391+sd,(300,200),'manual&botinput&fast&pr=.3&norender&q=300&clubs=0,1') as g:
        await g.pg.wait_for_function("()=>__g.roster.flat().every(p=>p.A)",timeout=90000)
        for k in [] if os.environ.get('CATCH') else ('站著','跑到馬上按','跑到停一下再按','衝刺到馬上按','衝刺到停一下再按','不放搖桿就按'):
            L=await g.ev(JS,[45,sd*1009,k]); DBG and print(k,sorted((round(x['rel'] or 9,2),round(x['a0'] or 9,2),round(x['air'] or 9,2),x['vp'],x['fl'],x['T'],x.get('clip')) for x in L)[::4]); m=lambda x:(lambda v:f"{1000*st.mean(v):.0f}（最慢 {1000*max(v):.0f}）" if v else '-')([y[x] for y in L if y[x] is not None and y['why']=='shoot'])
            print(f"{k:10s} 動作開始 {m('a0')}｜力道條 {m('meter')}｜離地 {m('air')}｜球離手 {m('rel')}｜按的時候球在地上 {sum(x['fl'] for x in L)}/{len(L)} 速度 {st.mean(x['vp'] for x in L):.1f} 種類 { {w:sum(x['why']==w for x in L) for w in set(x['why'] for x in L)} }")
        for nm,off in (('球在路上就按',-.3),('快接到時按',-.1),('接到馬上按',0),('接到 0.15 秒後按',.15),('接到 0.4 秒後按',.4)):
            L=[x for x in await g.ev(CJS,[40,sd*77,off]) if x['tc']>=0]; m=lambda x:(lambda v:f"{1000*st.mean(v):.0f}（最慢 {1000*max(v):.0f}）" if v else '-')([y[x] for y in L if y[x] is not None and y['why']=='shoot'])
            print(f"{nm:10s} 從接到／按下算：動作開始 {m('a0')}｜離地 {m('air')}｜球離手 {m('rel')}｜沒有投 {sum(x['a0'] is None for x in L)}/{len(L)}｜傳球的人跳起來 {sum(x['jump'] for x in L)}")
        print(g.err[:2])
if __name__=='__main__': asyncio.run(main())
