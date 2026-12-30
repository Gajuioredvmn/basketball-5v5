"""A live post dribble below the foul-line extension can never borrow seconds from an earlier one."""
import asyncio
import json
import os
from itertools import product

from receive_low import G,SEED,SETUP,START

base,sep,_=SETUP.partition('    g.setPos(h,')
assert sep
PLAY=base.replace('kind=>{','([s,hz,seconds,entry])=>{').replace('const s=S.attack[0];','S.attack=[s,-s];')+r"""
  const p=q,b=g.ball,dt=1/hz;
  g.ctrl=p;
  window.__viol='';
  const at=(x,z=3.37)=>{
    g.setPos(p,s*x,s*z,Math.atan2(s*(x-12.725),s*z));
    p.vel.set(0,0,0);
  };
  const tick=()=>{
    if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
    g.tick(1,dt);
  };
  at(10.92);
  const pre=p.backT||0;
  g.giveBall(p,'pass');
  const first=p.backT||0;
  for(let j=0;j<4;j++)tick();
  I.footHold=true;tick();I.footHold=false;
  const started=!!p.post;
  let count=0,atFive,reset,second,whistle;
  for(let j=0;j<Math.round(seconds*hz);j++){
    if(S.phase!=='live')break;
    if(entry==='line' && j===2*hz)at(6.2);
    if(entry==='line' && j===2*hz+2){reset=p.backT;at(10.92)}
    if(['pass','loose','steal'].includes(entry)&&j===3*hz){
      // New control after a loose ball, return feed or change of possession.
      const pos={...p.pos};
      p.A.drop();p.post=null;
      if(p.A.an.act)p.A.an.endAct();
      p.drib=false;
      b.holder=null;b.state=entry==='pass'?'pass':'loose';
      b.pos.set(pos.x,1.22,pos.z);
      b.pass=null;b.shot=null;
      if(entry==='steal')S.poss=1;
      g.giveBall(p,entry);
      reset=p.backT||0;S.fc=true;g.ctrl=p;
      I.footHold=true;
    }
    tick();I.footHold=false;
    if(p.drib&&p.post)count++;
    if(S.phase!=='live')whistle=j+1;
    if(reset!=null && j===3*hz)second=!!p.post;
    if(j===5*hz-1)atFive=S.phase;
  }
  return {hz,s,entry,started,whistle,count,seconds,atFive,reset,second,pre,first,end:p.backT||0,phase:S.phase,call:window.__viol,
    tov:S.stats[0].tov,next:S.next?.team,x:S.next?.x,z:S.next?.z,loc:[p.pos.x,p.pos.z]};
}"""

CASES = (('first', 3.2), ('repeat', 3.2), ('line', 5.5), ('pass', 5.6),
         ('loose', 5.6), ('steal', 5.6), ('long', 5.6))


async def main():
    os.environ['INIT'] = SEED
    rates = tuple(map(int, os.getenv('POST_HZ', '30,120').split(',')))
    async with G(port=8836, size=(844,390),
                 q='manual&fast&pr=.35&botinput&norender&seed=7') as game:
        assert (await game.ev(START))[0] == 'live'
        for s,hz,(entry,seconds) in product((1,-1),rates,CASES):
            await game.ev("()=>{resetRandom(17);__g.newGame();__g.S.introT=99}")
            r = await game.ev(PLAY,[s,hz,seconds,entry])
            print(json.dumps(r,ensure_ascii=False),flush=True)
            assert r['started'] and r['first']==0,r
            if entry=='long':
                # Five full seconds are legal. The next tick is a
                # turnover at the free-throw line, on the nearest side.
                assert r['atFive']=='live' and r['phase']=='dead',r
                assert r['whistle']==5*hz+1 and r['call'].startswith('5 秒背身'),r
                assert r['next']==r['tov']==1 and r['end']==0,r
                assert abs(s*r['x']-8.535)<.001 and s*r['z']>7.62,r
            else:
                assert r['phase']=='live' and r['tov']==0 and not r['call'],r
                assert 2<r['end']<4,r
                if entry in ('pass','loose','steal','line'):
                    assert r['reset']==0 and r['second'],r
        assert not game.err,game.err


if __name__=='__main__':
    asyncio.run(main())
