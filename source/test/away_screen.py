"""Off-ball screens in a live possession. Drive both playbook routes and
the weak-side down screen from near the mark and across the lane.
The usual AI handles both defenders and the path of the shooter.
"""
import asyncio
import json
import os
from itertools import product

from paint_finish import G, SEED, START

PLAY=r"""([s,hz,wing,mode])=>{
  const g=__g,S=g.S,I=g.inp,ball=g.ball,dt=1/hz;
  resetRandom(12);globalThis.NOBOOK=2;globalThis.COVER='drop';
  S.attack=[s,-s];g.resetPossession(0,'man');
  if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
  Object.assign(S,{phase:'live',poss:0,fc:true,fcP:true,clock:480,shotClock:19,offCD:[99,99],
    screenCD:[99,99],play:['pnr','pnr'],defense:['man','man']});
  Object.assign(I,{x:0,z:0,mag:0,b1:false,b1Down:false,b1Up:false,b2Down:false,b3:false,
    b4Down:false,lob:null,sprintHeld:false});
  const h=g.teams[0][0],p=g.teams[0][4],o=g.teams[1][0],v=g.teams[1][4];
  const {hypot,min,max}=Math, mm=x=>Math.round(x*1000);
  const sep=(u,v)=>hypot(u.pos.x-v.pos.x,u.pos.z-v.pos.z);
  const spd=u=>hypot(u.vel.x,u.vel.z);
  const P=(u,x,z)=>g.setPos(u,s*x,s*z,s*(u.team?-Math.PI:Math.PI)*.5);
  for(const u of g.players){
    u.stealCD=10;u._arr=false;u.vel.set(0,0,0);
    if(u===h||u===o||u===p||u===v)continue;
    const [x,z]=[[4,0],[10.7,-6.25],[10.7,6.25],[5.9,-5.65],[6.1,5.65]][u.idx];
    P(u,x+u.team*.56,z*(1-.17*u.team));
  }
  P(h,4.25,0);P(o,5.48,0);P(p,7.8,3.2*wing);P(v,8.95,2.3*wing);
  p.scripted={x:p.pos.x,z:p.pos.z};
  if(ball.holder!==h)g.giveBall(h,'pass');
  g.setCtrl(h);
  const tick=()=>{g.tick(1,dt);if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}};
  for(let i=0;i<Math.round(hz*.44);i++)tick();
  p.scripted=null;
  const off=mode==='off'||mode==='loose';
  const panel=u=>({x:s*(12.725-u[0]),z:wing*u[1]});
  for(const u of g.players)u.scripted=null;
  if(off){
    const runner=g.teams[0][1],big=p;
    const dist=mode==='loose'?6.2:3.9;
    P(runner,10.7,wing*3);P(big,12.725-dist,wing*(dist<6?3.3:-1.4));P(v,11.55,wing*3.4);
    P(g.teams[1][1],11.1,wing*2.1);
    S.off[0]={big,run:runner,sd:s*wing,a:panel([1.7,s*2.9]),b:panel([3.3,s*3.7]),c:panel([6.3,s*5]),stage:'set',t:0};
  }else{
    S.shotClock=23.8;S.lateG=null;globalThis.UBOOK=1;globalThis.NOBOOK=1;S.bookAsk=mode;
    h.holdT=1.2;h.drib=true;h.usedDrib=true;
    P(h,4.5,wing*1.6);
  }
  let events=[],k0=null,row,anchor,had=false,both=0;
  for(let i=0;i<(off?6:10)*hz;i++){
    tick();
    const k=S.book?.[0],c=off?S.off?.[0]:k?.pk;
    if(k)had=true;
    if(S.phase!=='live'||ball.holder!==h||off&&!c||!off&&had&&!k)break;
    if(!c)continue;
    const b=off?c.big:k.who[c.by],r=off?c.run:k.who[c.for];
    const a=b.A,an=a.an,guard=g.guardOf(r);
    if(k?.stack && k.who[k.stack.by].screening && b.screening)both++;
    if(c!==k0){
      row={name:b.model,start:mm(i/hz),set:null,ticks:0,peak:0,drift:0,gap:0,
        unlocked:0,late:0,missing:0,approach:0,guard:9999,route:9999};
      anchor=null;events.push(row);k0=c;
    }
    if(!a.body.P.every(Number.isFinite))throw Error('invalid pose '+b.model);
    if(c.stage==='set' && b.screening)row.late++;
    if(c.stage!=='run')continue;
    if(!anchor){
      row.set=mm(i/hz);
      row.approach=mm(sep(b,r));
      anchor=b.pos.clone();
    }
    row.ticks++;
    if(!b.screening)row.missing++;
    row.peak=max(row.peak,mm(spd(b)));
    row.drift=max(row.drift,mm(anchor.distanceTo(b.pos)));
    const L=a.palm(0,[]),R=a.palm(1,[]);
    row.gap=max(row.gap,mm(hypot(...L.map((v,i)=>v-R[i]))));
    if(!an.feet.every(f=>f.lock&&!f.st&&f.lift<.022))row.unlocked++;
    row.guard=min(row.guard,mm(sep(b,guard)));
    row.route=min(row.route,mm(sep(b,r)));
  }
  return {events,s,hz,mode,both,wing};
}"""


async def main():
    os.environ['INIT']=SEED
    size=tuple(map(int,os.getenv('SCREEN_VIEW','915,412').split(',')))
    hz=int(os.getenv('SCREEN_HZ','30'))
    results=[]
    async with G(port=9251,size=size,q='manual&fast&botinput&norender&pr=.8&seed=7') as game:
        assert (await game.ev(START))[0]=='live'
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=160000)
        for mode,s,wing in product(('off','loose','floppy','stagger'),(1,-1),(1,-1)):
            await game.ev('()=>{resetRandom(4);__g.newGame();__g.S.introT=99}')
            r=await game.ev(PLAY,[s,hz,wing,mode])
            results.append(r)
            print(json.dumps(r),flush=True)
        assert not game.err,game.err
    for mode in ('off','loose','floppy','stagger'):
        active=[e for r in results if r['mode']==mode for e in r['events'] if e['ticks']]
        assert len(active)>=3 and min(e['route'] for e in active)<1300,(mode,active)
    assert any(r['both'] for r in results if r['mode']=='stagger'),results
    for result in results:
        events=result['events']
        assert len(events)==(2 if result['mode']=='stagger' else 1),result
        for e in events:
            assert not e['late'] and not e['missing'],result
            if e['ticks']:
                assert e['peak']<270 and e['drift']<=4 and not e['unlocked'],result
                assert e['gap']<300 and e['approach']<4400,result
    print('off-ball screens passed',len(results))


if __name__=='__main__':
    asyncio.run(main())
