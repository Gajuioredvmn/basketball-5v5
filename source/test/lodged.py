"""NBA Rule 6. A ball wedged on the back flange needs a neutral centre toss."""
import asyncio
import os
from itertools import product

from pass_direction import RESET
from receive_low import SEED, START, G

PLAY = "([s,hz,how])=>{const idx=0;"+RESET+r"""
  const over=how==='horn', free=how==='foul', early=how==='free', loose=how==='loose';
  const arrow=s>0?0:1, x=s*12.985;
  resetRandom(7);
  Object.assign(S,{attack:[s,-s],arrow,quarter:1,clock:over?.075:72,poss:0,fc:true,
    pendingEnd:false,pendingFT:free?{shooter:p,n:2}:null,periodTO:2,ft:null,rb:null,tip:null,screen:[null,null],
    replay:null,goal:null,highlight:null,next:null,runClock:false});
  for(const a of g.players)a.scripted=null;
  const m=S.score[0]+S.score[1];
  b.holder=null;b.state=loose?'loose':'shot';b.pass=b.poke=null;b.sitT=0;
  b.lastTeam=0;b.rimTouched=true;b.missed=false;b.freeT=.2;b.prevY=3.175;
  b.shot=loose?null:{shooter:p,team:0,t:.72,tried:new Set(),
    flight:{remainder:0,rims:1,boards:0,peak:3,rimSpeed:0,boardSpeed:0},kind:early?'ft':'jump',three:false};
  b.shotRec=null;
  b.pos.set(x,3.175,s*.012);b.vel.set(0,0,0);
  let state,whistle,wait=0,still=true,toss,live,team;
  for(let i=0;i<9*hz;i++){
    g.tick(1,dt);
    if(!state && (S.phase!=='live' || b.state==='toss')){
      state=S.phase;whistle=S.clock;wait=i*dt;
    }
    if(S.phase==='tipoff'){
      toss??=S.clock;
      if(Math.abs(S.clock-toss)>.0001 || S.poss>=0)still=false;
    }
    if(S.phase==='live' && toss!=null){
      live??=i;
      if(b.holder){team=b.holder.team;break}
    }
    if(over && S.phase==='break' || free && S.phase==='ft')break;
  }
  return {hz,s,how,state,whistle,wait,still,toss,live,team,now:S.phase,delta:S.score[0]+S.score[1]-m,
          arrow:S.arrow===arrow,clock:S.clock,shot:S.shotClock,poss:S.poss,n:S.ft?.n};
}"""


async def main():
    os.environ['INIT']=SEED
    bad=[]
    async with G(port=8849,q='manual&fast&pr=.4&norender&botinput&seed=7',size=(844,390)) as g:
        assert (await g.ev(START))[0]=='live'
        for hz,s,how in product((30,60,120,144,240),(1,-1),('field','loose','free','foul','horn')):
            r=await g.ev(PLAY,[s,hz,how])
            print(r,flush=True)
            ok=r['state']=='dead' and .275<r['wait']<.7 and not r['delta'] and r['arrow']
            if how=='horn':
                ok &= r['now']=='break'
            elif how=='foul':
                ok &= r['now']=='ft' and r.get('n')==2
            else:
                ok &= (r['still'] and r.get('toss')==r['whistle'] and r['now']=='live'
                       and r.get('team')==r['poss'] and abs(r['shot']-24)<1e-5)
            if not ok:bad.append(r)
        assert not g.err,g.err
    assert not bad,(len(bad),bad[:2])

if __name__=='__main__':asyncio.run(main())
