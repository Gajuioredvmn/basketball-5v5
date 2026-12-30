"""Take a first dribble on the tick after a live catch, through the release.

DRIVE_ROSTER=1 repeats every rate on both wings for each body, including
bench players. DRIVE_UPPER=1 uses chest passes and lead passes on the cut.
"""
import asyncio
import json
import os
from itertools import product

from receive_low import G, SEED, START, SWAP, wing

DRIVE = r"""([hz,seed,side,cut,station=false])=>{
  resetRandom(seed);
  const g=__g,p=g.teams[0][4],a=p.A,b=g.ball,I=g.inp,dt=1/hz;
  // The high-hand contest has already selected a bounce pass.
  // The defender crosses to the other wing. A foot or knee can still
  // redirect the pass during that first step.
  const guard=g.teams[1][1],x=guard.pos.x,z=guard.pos.z;
  if(!cut)guard.scripted={x,z:z+(station?0:side*2.1)};
  let deflection;
  let crown,fall;
  let initial=Infinity,caught=-1,start=-1,release=-1,kind='',bounce=false,previous;
  let lo=Infinity,hi=-Infinity,switchGap=0,speed=0,roll=0,palm=0,digit=0,held=0;
  const dist=(v,w)=>Math.hypot(v[0]-w[0],v[1]-w[1],v[2]-w[2]);
  for(let i=0;i<3*hz;i++){
    if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
    if(caught>=0){
      I.x=.8*side;
      I.z=.6*side*(cut && (i-1-caught)*dt>.18 ? -1:1);
      I.mag=.86;
    }
    if(station && caught<0){
      g.setPos(guard,x,z,-side*Math.PI/2);
      guard.vel.set(0,0,0);guard.handsUp=.6;
    }
    const ps=b.state==='pass' && b.pass;
    const lane=ps && guard.lane?.ps===ps && guard.lane;
    g.tick(1,dt);
    if(ps && !cut && !station && caught<0 && ps.to===p && ps.deflected && !deflection){
      const how=ps.carom===guard?'body':lane?.hit?'trap':
        b.poke?.pass && b.poke.defender===guard?'tip':null;
      if(how)deflection={how,at:i,guard:guard.model};
    }
    if(g.S.phase!=='live')throw Error('interrupted possession '+g.S.phase);
    if(b.state==='pass'){
      kind=b.pass.kind;
      bounce||=!!b.pass.bounced;
    }
    if(!kind)continue;
    if(caught<0 && b.state==='loose'){
      if(deflection)return {model:p.model,side,kind,hz,deflection};
      throw Error('loose before catch '+p.model);
    }
    if(caught<0 && b.holder===p){
      caught=i;
      // Keep the defence live. Isolate the first dribble from random steals.
      for(const defender of g.teams[1])defender.stealCD=.5;
    }
    if(caught<0){
      if(b.holder)throw Error('unexpected receiver '+[b.holder.model,p.model,hz,side]);
      continue;
    }
    if(b.holder!==p || g.ctrl!==p)throw Error('lost control '+[i-caught,p.model]);
    const n=i-caught,bl=a.bl,{D,fp}=a.body;
    if(p.drib && start<0)start=n;
    if(bl.fly && release<0){
      release=n;
      // The displayed palm must finish rolling over the leather
      // before the free downstroke, even on a short motion clip.
      crown=previous.hands[bl.from].point[1]-previous.pos[1];
      fall=(b.pos.y-previous.pos[1])*hz;
    }
    const pos=b.pos.toArray(),hands=[];
    for(let h=0;h<2;h++){
      const j=h?52:36,point=a.palm(h,[]),q=D.slice(j,j+4),f=fp[h].slice(0,12);
      const gap=a.handContact(h,[],null,b.pos)-.12;
      if(previous){
        const last=previous.hands[h];
        const dot=Math.abs(q.reduce((sum,v,k)=>sum+v*last.q[k],0));
        roll=Math.max(roll,2*Math.acos(Math.min(1,dot))*hz);
        palm=Math.max(palm,dist(point,last.point)*hz);
        for(let k=0;k<f.length;k++)digit=Math.max(digit,Math.abs(f[k]-last.f[k])*hz);
      }
      hands.push({point,q,f,gap});
    }
    if(n===0){
      initial=Math.min(...hands.map(h=>dist(h.point,pos)));
    }else{
      // Compare the dribbling hand itself. Contact on the opposite
      // guide must not conceal a jump from one hip to the other.
      lo=Math.min(lo,hands[0].gap,hands[1].gap);
      if(release<0){
        if(bl.m!=='drib'||bl.h<0)throw Error('delayed first step '+p.model);
        if(n===1){
          const v=previous.hands;
          switchGap=v[bl.h].gap-Math.min(v[0].gap,v[1].gap);
        }
        hi=Math.max(hi,hands[bl.h].gap);
        speed=Math.max(speed,dist(pos,previous.pos)*hz);
        held++;
      }
    }
    previous={pos,hands};
    // A falling ball is free to move away. Keep measuring both wrists
    // and any penetration through the first 50 ms of the follow-through.
    if(release>0 && (n-release)*dt>=.05)break;
  }
  Object.assign(I,{x:0,z:0,mag:0});
  const mm=x=>Math.round(1000*x),rate=x=>+x.toFixed(2);
  return {model:p.model,side,kind,hz,bounce,caught,start,held,release,
    crown:mm(crown),fall:rate(fall),initial:mm(initial),lo:mm(lo),hi:mm(hi),switchGap:mm(switchGap),
    speed:rate(speed),palm:rate(palm),roll:rate(roll),digit:rate(digit)};
}"""


async def main():
    os.environ['INIT']=SEED
    upper=os.getenv('DRIVE_UPPER')=='1'
    full=os.getenv('DRIVE_ROSTER')=='1'
    kinds=('chest','lead') if upper else ('passB',)
    async with G(port=8882 if upper else 8881,size=(844,390),q='manual&fast&pr=.5&botinput&norender&seed=7') as game:
        assert (await game.ev(START))[0]=='live'
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=110000)
        bad=[]
        rates=tuple(map(int,os.getenv('DRIVE_HZ','30,120,60,144,240').split(',')))
        # Retain the original live sequence and every missed-catch
        # assertion. If the defender actually stopped a delivery, run
        # a separate, mandatory first-dribble rep with the same player,
        # seed, side and rate once the rest of the sequence has run.
        tests=[(kind,hz,None) for kind,hz in product(kinds,rates)]
        for kind,hz,extra in tests:
            slots=[4,0,1,2,3,*range(5,20)] if full or hz==30 else [4,0,1,2]
            if extra:
                slots=[extra[0]]
            seen=set()
            for i in slots:
                model,*_=await game.ev(SWAP,i)
                try:
                    for side in ((extra[1],) if extra else (1,-1)):
                        await game.ev("s=>{resetRandom(s);__g.newGame();__g.S.introT=99}",7+i)
                        await game.ev(wing(side),kind)
                        r=await game.ev(DRIVE,[hz,7+i,side,upper,bool(extra)])
                        if extra:
                            r['stationary']=True
                        print(json.dumps(r),flush=True)
                        assert r['model']==model and r['kind']==('passC' if kind=='chest' else kind),r
                        if 'deflection' in r:
                            assert kind=='passB' and not extra,r
                            tests.append((kind,hz,(i,side)))
                            seen.add((model,side))
                            continue
                        assert r['bounce']==(kind=='passB'),r
                        assert r['caught']>=0 and r['start']==1 and r['held']>0 and 0<r['release']<=.4*hz,r
                        if not (r['crown']>=40 and r['fall']<0 and
                                r['initial']<=170 and r['lo']>=-20 and r['hi']<=12 and r['switchGap']<=12 and
                                r['speed']<=15 and r['palm']<=15 and r['roll']<=38 and r['digit']<=22):
                            bad.append(r)
                        seen.add((model,side))
                finally:
                    await game.ev(SWAP,i)
            assert len(seen)==len(slots)*(1 if extra else 2)
        assert not game.err,game.err
        assert not bad,bad


if __name__=='__main__':
    asyncio.run(main())
