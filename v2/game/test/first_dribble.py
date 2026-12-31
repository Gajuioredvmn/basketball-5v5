"""Sprint on tick one with either hand at the normal and relocated start.

Measure the same final skinned hand used in play. The center of a ball
rolling on the fingers can be well over a radius away from the palm.
"""
import asyncio
import os
from itertools import product

from play import G
from receive_low import SEED, START

SPRINT="""([slot,h,hz,relocate])=>{
  const g=__g,first=g.roster[0][2],row=g.roster[+(slot>=10)],i=slot%10;
  const p=row[i],a=p.A,input=g.inp,b=g.ball,team=p.team,dt=1/hz;
  try{
    g.roster[0][2]=p;row[i]=first;p.team=0;
    g.startPractice(false);
    window.resetRandom(71+slot);
    a.hand=h;
    if(relocate)g.setPos(p,-.64,.32,Math.PI*.5);
    const frames=[];
    for(let f=0;f<Math.max(3,.1*hz);f++){
      Object.assign(input,{x:1,z:h?.04:-.04,mag:1,sprintHeld:true,
        b1Down:false,b1Up:false,b1:false});
      g.tick(1,dt);
      const e=a.bl;
      if(e.fly)break;
      const dist=a.handContact(h,[]);
      const drift=Math.hypot(e.x-b.pos.x,e.y-b.pos.y,e.z-b.pos.z);
      frames.push([e.m,e.h,Math.round(1000*dist),Math.round(1000*drift)]);
    }
    return [p.model,frames];
  }finally{
    p.team=team;
    row[i]=p;g.roster[0][2]=first;
  }
}"""


async def main():
    os.environ['INIT']=SEED
    clubs=os.getenv('CLUBS','0,1')
    view=tuple(map(int,os.getenv('VIEW','915,412').split(',')))
    rates=list(map(int,os.getenv('HZ','30,60,120,144,240').split(',')))
    url='manual&fast&botinput&pr=.3&norender&seed=7&clubs='+clubs
    seen=set()
    pads=[]
    issues=[]
    total=0
    async with G(9681,view,url) as game:
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=125000)
        assert (await game.ev(START))[0]=='live'
        for args in product(rates,range(20),range(2),range(2)):
            hz,slot,hand,relocate=args
            model,frames=await game.ev(SPRINT,[slot,hand,hz,relocate])
            seen.add(model)
            total+=1
            if not frames:
                issues.append((args,model,'missed first push'))
            for f,(mode,h,r,d) in enumerate(frames):
                if mode!='drib' or h!=hand or r is None or not 115<=r<=125 or d!=0:
                    issues.append((args,model,f,mode,h,r,d))
                if r is not None:
                    pads.append(r)
        assert not game.err,game.err
    assert len(seen)==20 and pads,(seen,len(pads))
    print(clubs,view,total,'starts,',len(pads),'contacts, center to pad',
          min(pads),max(pads),'mm, issues',len(issues))
    assert not issues,issues[:6]


if __name__=='__main__':
    asyncio.run(main())
