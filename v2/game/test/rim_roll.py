"""Replay two real 10.5 m releases at both baskets. A five-touch roll
on the inner surface must not trigger the wedged-ball rescue.
"""
import asyncio
from play import G

REPLAY=r"""([hz,s])=>{
  const g=__g,b=g.ball,dt=1/hz;
  const out=[];
  // Ball centre and velocity after the first 16 physics substeps.
  for(const row of [
    [3.032241510822407,2.8614436641918655,.1509761736948771,7.255527388076366,6.813228476960193,-.09360616110725913],
    [3.032610637667654,2.8611184384572708,.15098258364205244,7.266439737087599,6.8034621579268055,-.09386705628518634]
  ]){
    g.startPractice(false);
    const p=g.ctrl,I=g.inp;
    g.setPos(p,2.225,0,Math.PI/2);
    I.b1=I.b1Up=I.b1Down=false;
    for(let i=0;i<.4*hz;i++)g.tick(1,dt);
    g.startShot(p,'jump');I.b1=true;
    for(let i=0;i<2*hz && b.state!=='shot';i++){
      if(I.b1 && p.sh?.t>.41){I.b1=false;I.b1Up=true}
      g.tick(1,dt);I.b1Up=false;
    }
    const sh=b.shot;
    if(!sh?.flight || sh.late)throw Error(JSON.stringify([hz,s,p.action,b.state,p.sh?.t,!!sh?.late]));
    b.pos.set(row[0]*s,row[1],row[2]*s);b.prevY=b.pos.y;
    b.vel.set(row[3]*s,row[4],row[5]*s);
    sh.flight.remainder=0;
    const old=b.sitN||0;
    for(let i=0;i<3.1*hz && g.S.pr.counted!==sh;i++)g.tick(1,dt);
    out.push({hz,s,scored:g.S.pr.counted===sh,contacts:sh.flight.rims,
      nudges:(b.sitN||0)-old,finish:sh.finish});
  }
  return out;
}"""

async def main():
    rows=[]
    async with G(port=8849,q='manual&fast&pr=.4&norender&botinput&seed=7',size=(844,390)) as game:
        for hz in (30,60,120,144,240):
            for s in (1,-1):
                trial=await game.ev(REPLAY,[hz,s])
                rows+=trial
                print(trial,flush=True)
        assert not game.err,game.err
    assert all(r['scored'] and r['contacts']==5 and not r['nudges'] for r in rows)

if __name__=='__main__':asyncio.run(main())
