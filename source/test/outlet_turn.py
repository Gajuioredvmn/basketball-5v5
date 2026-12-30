"""A cutter running away from an outlet has to open a shoulder before the catch.

Use OUTLET_ROSTER=1 to rotate both lineups, including the bench. The
runner chooses the final steps under the game's own pass-receiving AI.
"""
import asyncio
import json
import os
from itertools import product

from receive_low import G, SEED, START, SWAP

CHASE = r"""([side,wing,hz])=>{
  const g=__g,S=g.S,b=g.ball,I=g.inp,dt=1/hz;
  if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
  Object.assign(S,{phase:'live',poss:0,fc:false,fcP:false,bcT:0,back:null,
    shotClock:22,clock:200,pendingFT:null,attack:[side,-side]});
  const h=g.teams[0][0],q=g.teams[0][4],a=q.A;
  Object.assign(I,{x:0,z:0,mag:0,b1:false,b2Down:false,b3:false,lob:null,sprintHeld:false});
  let j=0;
  for(const p of g.players){
    if(p.A.an.act)p.A.an.endAct();
    if(p.A.bl.on)p.A.drop();
    Object.assign(p,{action:null,oop:null,post:null,mv:null,act:null,queue:null,buf:null,
      drib:false,keyT:0,amb:null,jy:0,passTo:null,appr:null,sta:1,cutting:0,fallen:false,
      wantLob:false,scripted:null});
    p.A.an.pin=null;p.A.rim=null;p.A.fix=null;p.A.an.ov=null;
    p.vel.set(0,0,0);g.setPos(p,-side*(6+.38*j),-6+j*1.4,0);j++;
  }
  g.setPos(h,-side*8.25,-2.6*wing,side*1.57);
  g.setPos(q,side*9.65,1.24,side*1.57+.3);
  g.giveBall(h,'pass');g.ctrl=h;
  for(let i=0;i<12;i++)g.tick(1);
  g.setPos(h,-side*8.25,-2.6*wing,side*1.57);
  g.setPos(q,h.pos.x+side*12.35,h.pos.z+3*wing,side*(1.57-wing*.18));
  q.vel.set(3.3*side,0,wing*.65);
  q.scripted={x:12.7*side,z:2*wing};
  for(const d of g.teams[1]){
    g.setPos(d,side*(d.idx-4),5.9*wing,0);
    d.scripted={x:d.pos.x,z:d.pos.z};
  }
  g.hud();
  g.doPass(h,q);
  let sent,contact=false,taken=-1,gap=0,opening,peak=0,prev,ps,palm;
  const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
  for(let i=0;i<2.7*hz;i++){
    if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
    g.tick(1,dt);
    if(b.state==='pass'&&!ps){
      ps=b.pass;sent=i;
      q.scripted=null;
      prev=q.facing;
      if(ps.kind!=='outlet' || ps.to!==q || q.vel.length()<1.5)throw Error('not a running outlet');
    }
    if(!ps)continue;
    if(S.phase!=='live')throw Error('stopped play '+S.phase);
    if(taken<0){
      peak=Math.max(peak,Math.abs(wrap(q.facing-prev))*hz);prev=q.facing;
      contact ||= !!ps.deflected;
      if(!contact && b.state==='pass')opening=wrap(Math.atan2(-b.vel.x,-b.vel.z)-q.facing);
      if(b.holder===q){
        taken=i;
        palm=Math.min(...[0,1].map(h=>{
          const v=a.palm(h,[]);
          return Math.hypot(b.pos.x-v[0],b.pos.y-v[1],b.pos.z-v[2]);
        }));
      }else if(b.state!=='pass')break;
    }
    if(taken>=0){
      if(b.holder!==q||q.drib||q.action)break;
      const d=Math.min(a.handContact(0,[],null,b.pos),a.handContact(1,[],null,b.pos))-.12;
      gap=Math.max(gap,Math.abs(d));
      if((i-taken)*dt>.10)break;
    }
  }
  return {model:q.model,hz,side,wing,sent,taken,contact,
    opening:Math.round(opening*180/Math.PI),peak:+peak.toFixed(2),
    gap:Math.round(gap*1000),palm:Math.round(palm*1000)};
}"""


async def main():
    os.environ['INIT']=SEED
    full=os.getenv('OUTLET_ROSTER')=='1'
    rates=tuple(map(int,os.getenv('OUTLET_HZ','60,120,30').split(',')))
    bad=[]
    async with G(port=8863,size=(844,390),q='manual&fast&pr=.5&botinput&norender&seed=7') as game:
        assert (await game.ev(START))[0]=='live'
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=110000)
        for i in ([7,4]+[k for k in range(20) if k not in (7,4)] if full else [7,4]):
            model=(await game.ev(SWAP,i))[0]
            try:
                for hz,side,wing in product(rates,(1,-1),(1,-1)):
                    await game.ev("v=>{resetRandom(v);__g.newGame();__g.S.introT=99}",7+i)
                    r=await game.ev(CHASE,[side,wing,hz])
                    print(json.dumps(r),flush=True)
                    assert r['model']==model and r['taken']>r['sent']>=0,r
                    if not (r['palm']<=170 and r['gap']<=20 and
                            abs(r['opening'])<65 and r['peak']<=11 and not r['contact']):
                        bad.append(r)
            finally:
                await game.ev(SWAP,i)
        assert not game.err,game.err
        assert not bad,bad


if __name__=='__main__':
    asyncio.run(main())
