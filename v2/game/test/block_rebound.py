"""A blocked shot is still the shooter's attempt. The defender's touch
determines out of bounds, not possession, rebound credit or commentary."""
import asyncio
import os
from itertools import product
from receive_low import G, START, SEED

RECOVER=r"""([side,hz,shoot,grab,mode])=>{
  const g=__g,S=g.S,b=g.ball,dt=1/hz;
  if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
  resetRandom(139);g.newGame();S.introT=99;
  Object.assign(S,{phase:'live',attack:[side,-side],poss:shoot,fc:true,shotClock:7,clock:130,
    pendingFT:null,pendingEnd:false});
  let i=0;
  for(const p of g.players){
    if(p.A.an.act)p.A.an.endAct();
    if(p.A.bl.on)p.A.drop();
    p.action=p.act=null;p.jy=0;p.vel.set(0,0,0);
    g.setPos(p,-3,(-4.5+i++),0);
    p.noGrabT=5;p.scripted={x:p.pos.x,z:p.pos.z};
  }
  const block=mode!=='miss',out=mode==='out',end=S.attack[shoot];
  const p=g.teams[grab][2],sh=g.teams[shoot][0],last=block?1-shoot:shoot;
  Object.assign(b,{holder:null,state:'loose',pass:null,missed:true,rimTouched:!block,lastTeam:last,freeT:.12,
    shot:{team:shoot,shooter:sh,kind:'layup',t:.25,make:false,tried:new Set()}});
  b.pos.set(end*(out?14.55:10.5),1.03,.3);b.vel.set(end*2.4,-.75,.16);
  const reb=S.stats[grab].reb,oreb=S.stats[grab].oreb||0,n=p.st.reb,tov=S.stats[shoot].tov;
  const audio=g.sfx.rebound;
  let cue=null;
  try{
    g.LV.orb=null;g.LV.rb=null;
    g.sfx.rebound=(pos,camera,off)=>{cue=off};
    if(out){
      for(let j=0;j<.48*hz && S.phase==='live';j++)g.tick(1,dt);
    }else{
      // Isolate the same recovery with either team securing the ball.
      // The contested catch, flight and out-of-bounds entry are covered
      // independently of this check on scorer, sound and possession.
      g.setPos(p,end*10.3,.2,end*Math.PI/2);p.noGrabT=0;
      g.giveBall(p,'rebound');
    }
  }finally{g.sfx.rebound=audio}
  return {side,hz,shoot,grab,mode,off:!!(g.LV.orb&&g.LV.orb.p===p),cue,rb:g.LV.rb?.p===p,
    reb:S.stats[grab].reb-reb,oreb:(S.stats[grab].oreb||0)-oreb,n:p.st.reb-n,
    clock:S.shotClock,elapsed:130-S.clock,team:S.poss,own:b.holder===p,phase:S.phase,
    award:S.next?.team,keep:S.next?.keepClock,tov:S.stats[shoot].tov-tov};
}"""


async def main():
    os.environ['INIT']=SEED
    async with G(port=9192,size=(915,412),q='manual&fast&pr=.65&botinput&norender&seed=7') as game:
        assert (await game.ev(START))[0]=='live'
        rows=[]
        for args in product([-1,1],[30,60,120,144,240],[0,1],[0,1],['miss','block','out']):
            if args[-1]=='out' and args[2]!=args[3]:continue
            r=await game.ev(RECOVER,list(args))
            print(r,flush=True)
            rows.append(r)
        assert not game.err,game.err
    for r in rows:
        off=r['shoot']==r['grab']
        assert not r['tov'],r
        if r['mode']=='out':
            assert r['phase']=='dead' and r.get('award')==r['shoot'] and r['keep'],r
            assert r['reb']==0 and not r['rb'] and r['cue'] is None,r
            # A ball crossing a line in the air remains live until
            # it strikes the floor or another object out of bounds.
            assert 0<r['elapsed']<.5,r
            assert abs(7-r['elapsed']-r['clock'])<1.1/r['hz'],r
            continue
        assert r['team']==r['grab'] and r['own'] and r['rb'],r
        assert r['reb']==r['n']==1,r
        assert r['clock']==(14 if off and r['mode']=='miss' else 7 if off else 24),r
        assert r['off']==r['cue']==off and r['oreb']==int(off),r
    print(len(rows),'rebound, voice and out-of-bounds checks passed')


if __name__=='__main__':asyncio.run(main())
