"""Real possession: call a screen, use either shoulder or decline it.

Default tests use the first two clubs. For every rig, run with SCREEN_ROSTER=1
and CLUBS=0,1 then 2,3 then 4,5. SCREEN_VIEW controls CSS pixels. Render calls
update the displayed cloth and expressions, without measuring the GPU.
"""
import asyncio
import json
import os

from lob_roster import SWAP
from pair_court import JS, probe
from receive_low import G, SEED, START

PLAY = r"""([s,hz,wing,mode,coverage])=>{
  const g=__g,S=g.S,I=g.inp,b=g.ball,dt=1/hz;
  resetRandom(12);globalThis.NOBOOK=2;globalThis.COVER=coverage;
  S.attack=[s,-s];g.resetPossession(0,'man');
  if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
  Object.assign(S,{phase:'live',poss:0,fc:true,fcP:true,clock:480,shotClock:19,
    offCD:[99,99],screenCD:[99,99],play:['pnr','pnr'],defense:['man','man']});
  Object.assign(I,{x:0,z:0,mag:0,b1:false,b1Down:false,b1Up:false,b2Down:false,
    b3:false,b4Down:false,lob:null,sprintHeld:false});
  const h=g.teams[0][0],p=g.teams[0][4],o=g.teams[1][0],big=g.teams[1][4];
  const {hypot,min,max,round}=Math,mm=n=>round(1000*n);
  const spot=(u,x,z)=>g.setPos(u,s*x,s*z,s*(u.team?-Math.PI:Math.PI)*.5);
  // Independent geometric check for the audio/reaction trigger:
  // sample shoulder, trunk and upper arms, not world-space roots.
  const zones=[[7,11,.11],[0,3,.20],[14,18,.134],[7,8,.09],[11,12,.09]];
  const closest=(a,b)=>{
    const P=a.body.P,Q=b.body.P;
    let best=Infinity;
    for(const [i,j,ra] of zones)for(const [u,v,rb] of zones){
      const x=Q[3*v]-Q[3*u],y=Q[3*v+1]-Q[3*u+1],z=Q[3*v+2]-Q[3*u+2];
      for(let k=0;k<=20;k++){
        const t=k/20;
        const dx=(1-t)*P[3*i]+t*P[3*j]-Q[3*u];
        const dy=(1-t)*P[3*i+1]+t*P[3*j+1]-Q[3*u+1];
        const dz=(1-t)*P[3*i+2]+t*P[3*j+2]-Q[3*u+2];
        const l=min(1,max(0,(x*dx+y*dy+z*dz)/(x*x+y*y+z*z)));
        best=min(best,hypot(dx-l*x,dy-l*y,dz-l*z)-a.k*ra-b.k*rb);
      }
    }
    return mm(best);
  };
  const menu=mode==='call'||mode==='again';
  for(const u of g.players){
    u.stealCD=10;u._arr=false;u.vel.set(0,0,0);
    if(u===h||u===o||u===p||u===big)continue;
    const [x,z]=[[4,0],[10.7,-6.25],[10.7,6.25],[5.9,-5.65]][u.idx];
    spot(u,x+u.team*.56,z*(1-.17*u.team));
    if(!menu)u.scripted={x:u.pos.x,z:u.pos.z};
  }
  spot(h,4.25,0);spot(o,5.48,0);spot(p,7.8,3.2*wing);spot(big,8.95,2.3*wing);
  p.scripted={x:p.pos.x,z:p.pos.z};
  if(b.holder!==h)g.giveBall(h,'pass');
  g.setCtrl(h);
  const step=()=>{g.tick(1,dt);if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}};
  for(let i=0;i<round(hz*.44);i++)step();
  p.scripted=null;
  const call=()=>{
    if(!document.querySelector('#tac.show'))document.getElementById('tbtn').click();
    document.querySelector('#tac [data-k="o"][data-v="pnr"]').click();
  };
  let sc;
  if(menu){
    S.play[0]='motion';S.screenCD[0]=12;S.shotClock=15;
    call();
  }else{
    // Fix only the matchup and choice of wing for the geometry controls.
    sc=S.screen[0]={handler:h,screener:p,stage:'set',spot:p.pos.clone(),side:s*wing,
      t:0,used:false,pop:mode==='pop',user:true};
    S.screenCD[0]=9;
  }
  let start,anchor,feet,lane=s*wing,passed=false;
  const r={s,hz,wing,mode,coverage,ready:0,active:0,used:0,swaps:0,peak:0,
    arm:0,foot:0,slide:0,reach:0,change:0,bad:0,illegal:0,rot:0,contact:0,clearance:0,trail:0,narrow:0};
  for(let i=0;i<8*hz;i++){
    if(mode==='again' && i===round(.16*hz))call();
    if(start!=null && i-start>=.19*hz && mode!=='wait'){
      if(mode==='pass'){
        if(!passed){g.doPass(h,g.teams[0][1]);passed=true}
      }else{
        const reject=mode==='reject';
        const near=!reject && (h.pos.z-anchor.z)*lane<.72 && (h.pos.x-anchor.x)*s<.45;
        const x=(near?anchor.x-s*.16:12.725*s)-h.pos.x;
        const z=(reject?-lane*4.6:near?anchor.z+lane*.88:lane*.95)-h.pos.z;
        const d=hypot(x,z)||1;
        I.mag=1;I.x=x/d;I.z=z/d;
      }
    }
    step();
    globalThis.poseStep?.(g,hz);
    if(!sc&&S.screen[0]){sc=S.screen[0];lane=sc.side;r.delay=mm(i/hz)}
    if(!sc)continue;
    if(S.screen[0]!==sc||S.phase!=='live'||b.holder!==h){
      r.change=+(S.screen[0]!=null&&S.screen[0]!==sc);
      r.canceled=+!S.screen[0];break;
    }
    const f=sc.screener,a=f.A,P=a.body.P;
    if(!P.every(Number.isFinite)||!a.body.D.every(Number.isFinite))throw Error('non-finite pose '+f.model);
    r.model=f.model;
    if(sc.stage==='set' && f.screening)r.illegal++;
    if(sc.stage==='hold'){
      if(start==null){
        start=i;anchor=f.pos.clone();r.ready=1;
        feet=[P.slice(51,54),P.slice(63,66)];
      }
      r.active+=+f.screening;
      r.peak=max(r.peak,mm(hypot(f.vel.x,f.vel.z)));
      r.slide=max(r.slide,mm(anchor.distanceTo(f.pos)));
      for(const [j,toe] of feet.entries()){
        const k=j?63:51;
        r.foot=max(r.foot,mm(hypot(P[k]-toe[0],P[k+1]-toe[1],P[k+2]-toe[2])));
      }
      if(!a.an.feet.every(v=>v.lock&&!v.st))r.bad++;
      const [L,R]=[a.palm(0,[]),a.palm(1,[])];
      r.reach=max(r.reach,mm(hypot(L[0]-R[0],L[1]-R[1],L[2]-R[2])));
      r.arm=max(r.arm,mm(hypot(P[24]-P[36],P[26]-P[38])/a.k));
      if(sc.checked){
        if(!r.contact)r.clearance=closest(a,sc.checked.A);
        r.contact++;
      }
      const O=o.A,Q=O.body.P;
      if(g.guardOf(h)===o && !o.action && hypot(o.vel.x,o.vel.z)>.85 &&
         hypot(f.pos.x-o.pos.x,f.pos.z-o.pos.z)<1.06){
        r.trail++;
        if(O.an.squeeze?.w>.5 && hypot(Q[27]-Q[39],Q[28]-Q[40],Q[29]-Q[41])<.86)r.narrow++;
      }
    }
    if(sc.used)r.used=1;
    if(g.guardOf(h)!==o)r.swaps=1;
    if(sc.stage==='roll'||sc.stage==='pop'){
      r.out=sc.stage;
      if(sc.t>.4){
        const dx=h.pos.x-f.pos.x,dz=h.pos.z-f.pos.z;
        const angle=Math.atan2(dx,dz)-f.facing;
        if(Math.cos(angle)>0)r.rot++;
      }
    }
    if(!menu){
      g.camStep(dt);g.render(dt);
      if(globalThis.screenSurface && i%max(1,round(hz/30))===0){
        const hit=screenSurface(f);
        if(hit && !r.clip)r.clip=[sc.stage,i,hit];
        r.intersections=(r.intersections||0)+hit;
      }
    }
    if(r.out && sc.t>1.4)break;
  }
  return r;
}"""


def verify(r):
    assert r['ready'] and r['active'] and not r['illegal'] and not r['change'], r
    assert r['slide'] <= 4 and r['peak'] < 260 and r['foot'] < 48 and not r['bad'], r
    assert r['reach'] < 300 and r['arm'] < 780, r
    assert not r.get('intersections'), r
    assert r['clearance']<=55, r
    if r['mode'] in ('wait','reject','pass'):
        assert not r['used'] and not r.get('out') and not r['swaps'] and r.get('canceled'), r
    elif r['mode'] in ('call','again'):
        assert r['delay'] < 300, r
    else:
        assert r.get('out') and (r['used'] or r['coverage']=='hedge'), r
        if r['coverage']=='switch':
            assert r['swaps'], r
        if r['mode']=='pop' and r['coverage']!='hedge':
            assert r['out']=='pop', r
        if r['out']=='roll':
            assert r['rot'], r


async def main():
    os.environ['INIT']=SEED
    view=tuple(map(int,os.getenv('SCREEN_VIEW','915,412').split(',')))
    async with G(port=9250,size=view,q='manual&fast&botinput&norender&pr=1&seed=7') as game:
        assert (await game.ev(START))[0]=='live'
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=160000)
        await game.ev(JS,dict(court=True,screen=True,wasm=probe()))
        results=[]
        async def play(*args):
            await game.ev('()=>{resetRandom(4);__g.newGame();__g.S.introT=99}')
            r=await game.ev(PLAY,list(args))
            results.append(r)
            print(json.dumps(r),flush=True)
            return r
        if os.getenv('SCREEN_ROSTER'):
            for i in range(20):
                model,*_=await game.ev(SWAP,i)
                for s in [1,-1]:
                    rate=([30,60,120,144,240] if s>0 else [120,240,60,30,144])[i%5]
                    mode='pop' if (s<0)==(i%3==2) else 'turn'
                    cover=['drop','switch','hedge'][(i+(s<0))%3]
                    r=await play(s,rate,s*(-1 if i%2 else 1),mode,cover)
                    assert r.get('model')==model,r
                await game.ev(SWAP,i)
        else:
            for s in [1,-1]:
                await play(s,30,s,'wait','drop')
                await play(s,60,-s,'reject','switch')
                await play(s,30,-s,'pass','drop')
                await play(s,30,-s,'call','drop')
                await play(s,60,s,'again','switch')
                await play(s,60,s,'turn','hedge')
                await play(s,120,-s,'turn','switch')
                await play(s,144,s,'pop','drop')
                await play(s,240,-s,'turn','drop')
        # Do not demand contact on every play. Guards can drop under
        # a pick, and a clean switch should not play a collision sound.
        trail=sum(r['trail']/r['hz'] for r in results)
        narrow=sum(r['narrow']/r['hz'] for r in results)
        assert trail>.15 and narrow>.38*trail, (narrow,trail)
        for result in results:
            verify(result)
        assert not game.err,game.err
        print('screen cases passed',len(results))


if __name__=='__main__':
    asyncio.run(main())
