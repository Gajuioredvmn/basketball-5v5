"""A lane read is a reach. Credit a steal only on a supported interception.

Place a defender on either side of a chest pass after the passer commits,
then let the normal release, flight, collision and possession code run.
Only the chance of attempting the reach is raised. A deflection is live.
"""
import asyncio
from itertools import product
import json
import os

from receive_low import G, SEED, START, wing


TRACE = r"""([hz,attempt])=>{
  resetRandom(11);
  const g=__g,b=g.ball,p=g.teams[1][1],passer=g.teams[0][0],a=p.A;
  const mm=x=>Math.round(x*1000),dt=1/hz;
  const before=p.st.stl,turnovers=passer.st.tov,skill=p.def;
  let flight=false,reached=false,won=false,start=-1,first=null,low=Infinity,high=-Infinity;
  let flightMin=1,ballSpeed=0,wristSpeed=0,samples=0,withdraw=0;
  const last=[[],[]],distance=[1,1];
  try{
    p.def=attempt?100:0;
    let pass=null,defense=false,tip=false,axis=Infinity,peak=null;
    // Include the full settle when a loose recovery comes at the end.
    for(let i=0;i<1.2*hz || won && i-start<=Math.ceil(.1*hz);i++){
      if(b.pass && p.lane?.ps===b.pass && p.lane.ok)reached=true;
      const previous=b.pos.clone();
      const late=b.state==='pass' && b.pass.deflected && p.lane?.ps===b.pass &&
        p.lane.tc-dt<-.1;
      g.tick(1,dt);
      if(b.state==='pass'){
        if(b.pass.kind!=='passC')throw Error('Wrong test pass '+b.pass.kind);
        flight=true;pass=b.pass;
        // Even a player who did not read the lane still has a torso.
        // The centre of the ball must stay at least a radius from
        // the spine through the full pass, including a missed reach.
        const P=a.body.P;
        for(let j=0;j<15;j+=3){
          const x=b.pos.x-P[j],y=b.pos.y-P[j+1],z=b.pos.z-P[j+2];
          const u=P[j+3]-P[j],v=P[j+4]-P[j+1],w=P[j+5]-P[j+2];
          const t=Math.max(0,Math.min(1,(x*u+y*v+z*w)/(u*u+v*v+w*w||1)));
          axis=Math.min(axis,Math.hypot(x-u*t,y-v*t,z-w*t));
        }
      }
      if(!flight)continue;
      if(b.poke?.pass && b.poke.defender===p)tip=true;
      // A touch may change the last toucher without changing control.
      if(!b.holder && g.S.phase==='live' &&
          (p.st.stl!==before || passer.st.tov!==turnovers))
        throw Error('Credited a loose tip before control');
      if(b.holder && start<0){
        start=i;won=b.holder===p;defense=b.holder.team===p.team;
        if(!won)break;
      }
      if(won && b.holder!==p)throw Error('Dropped interception during gather');
      let pad=1,palm=1;
      for(let h=0;h<2;h++){
        const v=a.palm(h,[]),u=last[h];
        const gap=a.handContact(h,[],null,b.pos)-.12;
        pad=Math.min(pad,gap);
        palm=Math.min(palm,Math.hypot(v[0]-b.pos.x,v[1]-b.pos.y,v[2]-b.pos.z));
        if(late && u.length && Math.min(distance[h],gap)<.05)
          withdraw=Math.max(withdraw,hz*Math.hypot(v[0]-u[0],v[1]-u[1],v[2]-u[2]));
        if(won && u.length){
          const step=hz*Math.hypot(v[0]-u[0],v[1]-u[1],v[2]-u[2]);
          if(step>wristSpeed){wristSpeed=step;peak=[h,i-start]}
        }
        last[h]=v;distance[h]=gap;
      }
      if(!won){
        flightMin=Math.min(flightMin,pad);
        continue;
      }
      if(samples++)ballSpeed=Math.max(ballSpeed,hz*previous.distanceTo(b.pos));
      else first=mm(palm);
      low=Math.min(low,pad);high=Math.max(high,pad);
      if(i-start>=Math.ceil(hz*.1))break;
    }
    return {hz,peak,axis:mm(axis),carom:!!pass?.carom,tip,defense,model:p.model,withdraw:+withdraw.toFixed(2),flight,attempt,reached,won,first,flightMin:mm(flightMin),
      low:won?mm(low):null,high:won?mm(high):null,samples,
      ballSpeed:+ballSpeed.toFixed(2),wristSpeed:+wristSpeed.toFixed(2),
      steals:p.st.stl-before,turnovers:passer.st.tov-turnovers};
  }finally{p.def=skill}
}"""


async def main():
    os.environ['INIT']=SEED
    async with G(port=8872, size=(844,390),q='manual&fast&pr=.50&botinput&norender&seed=7') as game:
        assert (await game.ev(START))[0]=='live'
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=110000)
        rows=[]
        for attempt in (True,False):
            offsets=(.25,-.35,0) if attempt else (0,)
            for hz,side,offset in product((240,144,120,60,30),(1,-1),offsets):
                await game.ev('()=>{resetRandom(11);__g.newGame();__g.S.introT=99}')
                drill=wing(side).replace('    return txt;',f"""
                  const p=g.teams[1][1],x0=h.pos.x+s*2.80,z0=h.pos.z+s*({offset});
                  g.setPos(p,x0,z0,-s*1.57);
                  p.scripted={{x:x0,z:z0}};
                  return txt;""")
                await game.ev(drill,'chest')
                r=await game.ev(TRACE,[hz,attempt])
                rows.append(dict(r,side=side,offset=offset))
                print(json.dumps(rows[-1]),flush=True)
        assert not game.err,game.err
        for row in rows:
            assert row['flight'] and row['axis']>=120 and row['flightMin']>=-20,row
            # Previously jumped 90 mm in a single 240 Hz sample as
            # the reach expired while the ball was still touching it.
            assert row['withdraw']<=12,row
            # A pass off a stationary body can be recovered by either
            # team. Charge a turnover on a defensive recovery, but only
            # credit the defender for an active steal or deflection.
            assert row['turnovers']==int(row['defense']),row
            earned=row['defense'] and (row['tip'] or row['won'] and not row['carom'])
            assert row['steals']==int(earned),row
            if earned:
                assert row['attempt'] and row['reached'],row
            if not row['won']:
                continue
            assert row['first']<=170,row
            assert row['samples']>=1+.1*row['hz'],row
            assert row['low']>=-20 and row['high']<=12,row
            assert max(row['ballSpeed'],row['wristSpeed'])<=15,row
        assert any(not r['attempt'] and r['carom'] for r in rows)
        assert {r['side'] for r in rows if r['won'] and r['steals']}=={-1,1}
        assert any(r['reached'] and not r['won'] for r in rows)


if __name__=='__main__':
    asyncio.run(main())
