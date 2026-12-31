"""Test real forward input through take-off, handoff, flight, camera and score.

Run once per pair of CLUBS. Set RUNNER_ALL=1 for all twenty athletes in
each pair. No forced motion, flight path, athlete rating or launch point.
"""
import asyncio
import json
import math
import os
from collections import Counter

from paint_finish import DRILL, G, SEED, START, SWAP


FOLLOW = r"""args=>{
  const g=__g,eye=new g.THREE.Vector3(),cam=g.camera;
  const initial=g.S.score[0],mm=x=>Math.round(x*1000);
  let runner=false,knee=0,plant=Infinity,top=0,edge=0,ballEdge=0;
  let takeX,takeZ,three,distance,height,shot=false;
  const ndc=v=>Math.max(Math.abs(v.x),Math.abs(v.y));
  const trace={
    frame(g,dt){g.updateCamera(dt);cam.updateMatrixWorld()},
    step(g,p,b,bx,release,hit){
      const a=p.A,{P,c}=a.body;
      if(!p.released && p.act?.runner){
        runner=true;
        const hand=p.act.runner.hand,foot=hand?48:60;
        if(p.jy>.05)knee=Math.max(knee,(hand?-1:1)*mm(P[46]-P[58]));
        if(a.an.f<=p.act.ev.off+.6)
          plant=Math.min(plant,P[foot+1]-c.ankleY,P[foot+4]-c.toeY);
      }
      if(!shot && !__shots.length || hit || b.missed)return;
      edge=Math.max(edge,ndc(eye.set(bx,3.048,0).project(cam)));
      top=Math.max(top,b.pos.y);
      if(Math.hypot(b.pos.x-bx,b.pos.z)>.37)
        ballEdge=Math.max(ballEdge,ndc(eye.copy(b.pos).project(cam)));
    },
    launch(p,b,bx,v){
      shot=true;
      takeX=(bx-p.shotX)*Math.sign(bx);takeZ=p.shotZ;
      three=b.shot?.three;
      const o=b.shot?.origin||v;
      distance=mm(Math.hypot(o.x-bx,o.z));height=mm(o.y);
    },
    end(g,flight){
      return {runner,knee,plant:Number.isFinite(plant)?mm(plant):null,edge:mm(edge),ballEdge:mm(ballEdge),
        takeX,takeZ,three,distance,height,top:mm(top),rims:flight?.rims||0,
        points:g.S.score[0]-initial};
    }
  };
  g.CAM.cut=true;
  return (""" + DRILL + """)(args,trace)
}"""


def errors(r):
    if not r.get('release'):
        return ['did not release']
    if r['action'] == 'dunk':
        return ['power finish'] if r['mode']=='runner' or r['blocked'] or not r['basket'] else []
    issues = []
    if r['blocked'] or r['basket'] != r['make']:
        issues.append('outcome')
    if r['iron'] < -3 or r['glass'] < -3 or min(r['rail'],r['board']) < -1:
        issues.append('rim or glass')
    if r['lo'] < -20 or r['hi'] > 12 or r['after'] < -12 or not r['grip']:
        issues.append('skin contact')
    if max(r['speed'], r['arm']) > 18 or r['follow'] > 16:
        issues.append('velocity')
    if not r['runner']:
        return issues + (['missed runner input'] if r['mode']=='runner' and r['init']>2100 else [])
    if not r.get('clip','').startswith('lF') or r['knee']<150 or r['plant'] is None or r['plant']>40:
        issues.append('plant or knee')
    if max(r['edge'],r['ballEdge'])>951:
        issues.append('camera')
    if r['distance']<max(410,r['init']-2800) or r['top']<3490+min(1300,.20*r['distance']):
        issues.append('release or arc')
    x,z=r['takeX'],r['takeZ']
    corner=math.sqrt(7.239**2 - 6.706**2)
    long=abs(z)>6.736 if x<corner else math.hypot(x,z)>7.269
    if r.get('three')!=long or r['points']!=int(r['make'])*(3 if long else 2):
        issues.append('score')
    return issues


async def main():
    os.environ['INIT']=SEED
    size=tuple(map(int,os.getenv('RUNNER_VIEW','924,404').split(',')))
    full=os.getenv('RUNNER_ALL')=='1'
    slots=range(20) if full else (0,4,7,13,18)
    rows=[]
    bad=[]
    async with G(port=9155,size=size,q='manual&fast&pr=.75&botinput&norender&seed=7') as game:
        assert (await game.ev(START))[0]=='live'
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=125000)
        for i in slots:
            model=(await game.ev(SWAP,i))[0]
            try:
                side=(-1 if i%2 else 1)
                # Repeat the long left-handed drive at 30 Hz. In the
                # shorter lane the last dribble may consume one stride.
                trials=[(-1,30,2,-1.68,'runner',True),
                        (-1,30,3.6,-1.68,'runner',True),
                        (-1,30,8.92,-1.68,'runner',True),
                        (1,120 if i%2 else 60,4.6,1.43,'runner',True),
                        (side,60,6.5,side*1.7,'runner',False),
                        (-side,60,1.96,0,'drive',True)]
                for j,(end,hz,d,z,mode,make) in enumerate(trials):
                    seed=7+i+j*31
                    await game.ev("n=>{resetRandom(n);__g.newGame();__g.S.introT=99}",seed)
                    r=await game.ev(FOLLOW,[end,hz,d,z,mode,make,seed,9.5])
                    assert r['model']==model
                    rows.append(r)
                    issues=errors(r)
                    if issues:
                        bad.append((r,issues))
                    print(model,end,hz,d,mode,r.get('clip'),r.get('distance'),r['top'],
                          r['knee'],r['plant'],r['hi'],r['points'],r['rims'],issues,flush=True)
            finally:
                await game.ev(SWAP,i)
        assert not game.err,game.err
    counts=Counter('runner' if r['runner'] else r.get('action') for r in rows)
    made=[r for r in rows if r['make'] and r['runner']]
    print(len(rows),counts,'made runners',len(made),'trouble',len(bad))
    for r,issues in bad:
        print(issues,json.dumps(r,ensure_ascii=False))
    assert len(made)>=len(slots)*3 and any(r.get('three') for r in made)
    assert sum(r['rims']>1 for r in made) <= .18*len(made)
    assert not bad,bad[:1]


if __name__=='__main__':
    asyncio.run(main())
