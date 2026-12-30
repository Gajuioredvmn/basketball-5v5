"""Reach for an unopposed, descending rebound, then cradle it for 230 ms.

A quiet player has no jump clip to hide a gap on the catch. A wider
carom may legitimately escape a planted player. Check every collected
ball and require the two close feeds to be gathered.
"""
import asyncio
from itertools import product
import json
import os
from receive_low import G, SEED, START, SWAP, SETUP

reset, split, _ = SETUP.partition("    g.setPos(h,")
assert split
RUN = reset.replace("kind=>{", "([side,hz,offset,vx])=>{").replace(
    "const s=S.attack[0];", "const s=side;S.attack=[s,-s];") + r"""
  for(const p of g.players){
    p.scripted={x:p.pos.x,z:p.pos.z};p.noGrabT=5;
  }
  const b=g.ball,dt=1/hz,a=q.A;
  if(a.boardTime>=0)throw Error('old rebound on new game '+q.model);
  g.setPos(h,s*5,4,s*1.57);h.scripted={x:s*5,z:4};
  g.setPos(q,s*10.7,-1.35,s*1.0);q.scripted={x:s*10.7,z:-1.35};
  g.ctrl=q;g.giveBall(h,'pass');for(let i=0;i<12;i++)g.tick(1,dt);
  if(b.holder)b.holder.A.drop();
  Object.assign(b,{holder:null,state:'loose',shot:null,pass:null,missed:true,lastTeam:0,rimTouched:true,lastH:h,freeT:.26});
  const x=q.pos.x+s*.52,z=q.pos.z+offset;
  b.pos.set(x-vx*s*.19,3.23,z);b.vel.set(vx*s,-4.85,0);
  q.noGrabT=0;q.action=q.act=null;
  let got=-1,mode,initial,hand,low=1e3,high=-1e3,mx=0,prev,ma=0;
  let floor=false,incoming=0;
  for(let i=0;i<1.45*hz;i++){
    g.tick(1,dt);
    if(S.phase!=='live')break;
    if(!b.holder){
      // A pickup after a bounce is not a catch on the way down.
      if(b.vel.y>0)floor=true;
      if(!floor && b.pos.y<q.reach+.25)for(let j=0;j<2;j++)
        incoming=Math.min(incoming,Math.round(1000*(a.handContact(j,[],null,b.pos)-.12)));
      continue;
    }
    if(b.holder!==q)break;
    const h=[0,1].map(j=>{
      const v=a.palm(j,[]);
      const pad=a.handContact(j,[],null,b.pos)-.12;
      const palm=Math.hypot(v[0]-b.pos.x,v[1]-b.pos.y,v[2]-b.pos.z);
      return [Math.round(1000*pad),Math.round(1000*palm),v];
    });
    const d=Math.min(h[0][0],h[1][0]);
    if(got<0){
      got=i;mode=q.action??'stand';initial=d;hand=Math.min(h[0][1],h[1][1]);
    }
    if(q.drib||q.action && q.action!==mode)break;
    low=Math.min(low,d);high=Math.max(high,d);
    if(prev){
      mx=Math.max(mx,...h.map((v,j)=>Math.hypot(...v[2].map((w,k)=>w-prev[j][2][k]))*hz));
      ma=Math.max(ma,b.pos.distanceTo(prev.pos)*hz);
    }
    prev=h;prev.pos=b.pos.clone();
    if((i-got)*dt>=.23)break;
  }
  return {model:q.model,hz,side,offset,got,mode,initial,hand,low,high,floor,incoming,
          handV:+mx.toFixed(2),ballV:+ma.toFixed(2),state:b.state};
}"""


async def main():
    os.environ['INIT']=SEED
    # On a 30 Hz close feed the ball can already be seated on the
    # outer palm (Y8) and need less than a millimetre of arm movement.
    slots=[14,7,4,17]
    if os.getenv('BOARD_ROSTER')=='1':
        slots.extend(i for i in range(20) if i not in slots)
    rates=tuple(map(int,os.getenv('BOARD_HZ','60,30,120').split(',')))
    bad=[]
    seen=set()
    view=tuple(map(int,os.getenv('BOARD_VIEW','844,390').split(',')))
    async with G(8827,view,'manual&fast&pr=.5&botinput&norender&seed=7') as g:
        assert (await g.ev(START))[0]=='live'
        await g.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=110000)
        for slot in slots:
            model=(await g.ev(SWAP,slot))[0]
            try:
                for hz,side,(offset,vx) in product(rates,(1,-1),((-.05,.7),(.35,-.55),(.59,1.1))):
                    await g.ev("v=>{resetRandom(v);__g.newGame();__g.S.introT=99}",7+slot)
                    r=await g.ev(RUN,[side,hz,offset,vx])
                    print(json.dumps(r),flush=True)
                    assert r['model']==model,r
                    if r['got']<0:
                        if offset<.5 or r['state']!='loose':
                            bad.append(r)
                    elif r['incoming'] < -20 or (offset<.5 and r['floor']):
                        # The fingertips must yield before the catch too.
                        bad.append(r)
                    elif not (r['hand']<=170 and -20<=r['low']<=r['high']<=12 and
                              r['handV']<=15 and r['ballV']<=15):
                        bad.append(r)
                    else:
                        seen.add((model,side,hz))
            finally:
                await g.ev(SWAP,slot)
        assert not g.err,g.err
        assert not bad,bad
        assert len(seen)==len(slots)*2*len(rates)


if __name__=='__main__':
    asyncio.run(main())
