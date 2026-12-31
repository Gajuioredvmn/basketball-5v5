"""Hold sprint, request a front crossover, and check the actual receiving wrist.

The dribble clock is independent of the motion clip. Keep the step before
the new hand takes possession. A perfect final grip alone can hide a wrist
jump through the jersey or a ball which rebounded behind the runner.
"""
import asyncio
import os
from itertools import product

from play import G
from receive_low import SEED, START

CROSS=r"""([slot,hz,hand])=>{
  const g=__g,first=g.roster[0][2],row=g.roster[+(slot>=10)],i=slot%10;
  const p=row[i],a=p.A,input=g.inp,team=p.team,dt=1/hz;
  const sign=1-2*hand,elbow=hand?24:36;
  try{
    g.roster[0][2]=p;row[i]=first;p.team=0;
    g.startPractice(false);
    window.resetRandom(383+i*11);
    a.hand=hand;
    g.setPos(p,-2.23,0,Math.PI*.5);
    let prev=null,air=false,low=Infinity,front=null,touch=null,move;
    const pads=[];
    for(let f=0;f<Math.round(hz*1.33);f++){
      Object.assign(input,{x:1,z:sign*.063,mag:1,sprintHeld:true,
        b1Down:false,b1Up:false,b1:false,b4Down:f===Math.round(hz*17/60)});
      g.tick(1,dt);
      const {bl,body,an}=a,P=body.P;
      if(p.action==='move')move??=an.act?.name;
      if(!move)continue;
      if(!P.every(Number.isFinite))throw Error('invalid pose');
      if(bl.fly && bl.from===hand && bl.to===1-hand){
        air=true;
        if(bl.y<low){
          low=bl.y;
          const yaw=an.root.yaw;
          front=(bl.x-P[0])*Math.sin(yaw)+(bl.z-P[2])*Math.cos(yaw);
        }
      }
      if(air && !bl.fly){
        if(!touch){
          const speed=j=>hz*Math.hypot(P[j]-P[0]-prev[j]+prev[0],
            P[j+1]-P[1]-prev[j+1]+prev[1],P[j+2]-P[2]-prev[j+2]+prev[2]);
          touch={frame:f,h:bl.h,wrist:speed(elbow+3),elbow:speed(elbow)};
        }
        pads.push(a.handContact(1-hand,[]));
        if(pads.length===3)break;
      }
      prev=P.slice(0,42);
    }
    return [p.model,move,front,touch,pads];
  }finally{
    p.team=team;row[i]=p;g.roster[0][2]=first;
  }
}"""


async def main():
    os.environ['INIT']=SEED
    clubs=os.getenv('CLUBS','0,1')
    rates=list(map(int,os.getenv('HZ','30,60,120,144,240').split(',')))
    view=tuple(map(int,os.getenv('VIEW','915,412').split(',')))
    url='manual&fast&botinput&pr=.3&norender&seed=7&clubs='+clubs
    errors=[]
    seen=set()
    pads=[]
    speed=[]
    front=[]
    async with G(9713,view,url) as game:
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=125000)
        assert (await game.ev(START))[0]=='live'
        for hz,slot,h in product(rates,range(20),range(2)):
            model,move,d,t,v=await game.ev(CROSS,[slot,hz,h])
            seen.add(model)
            if not t or not d or t['h']==h or len(v)!=3 or move!='cx1':
                errors.append((model,hz,h,'missing cross',move,d,t,v))
                continue
            front.append(d)
            speed.append(t['wrist'])
            pads.extend(v)
            # Front change, not a between-the-legs or behind-the-back bounce.
            if d<.10 or max(t['wrist'],t['elbow'])>6.5 or not all(.116<r<.126 for r in v):
                errors.append((model,hz,h,d,t,v))
        assert not game.err,game.err
    assert len(seen)==20 and speed,(seen,len(speed))
    print(clubs,view,len(speed),'changes, minimum front offset (m)',round(min(front),3),
          'peak gathering wrist (m/s)',round(max(speed),2),'center to pad (mm)',
          round(min(pads)*1000,2),round(max(pads)*1000,2),'errors',len(errors))
    assert not errors,errors[:5]


if __name__=='__main__':
    asyncio.run(main())
