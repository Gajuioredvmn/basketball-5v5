"""Replay one official's turn before the bounce to the free throw line.

The fixture is the pre-contact pose from a 30 Hz regulation game with
178.967 seconds left in Q3. Reuse the same pose for shorter solver steps.
The live return, flight and lane timing are covered in ft_sequence.py.
"""
import asyncio
import json
import os
from pathlib import Path

from ft_return import G, SEED, START


CARRY = """pose=>{
  const r=__g.refs.find(p=>p.model===pose.ref && p.A && !p.hidden);
  const a=r.A,F=a.body,q=a.bl,out=[],p=[];
  a.take(...pose.q,'hold');
  for(const hz of [30,60,120,144,240]){
    F.P.set(pose.P);
    F.D.set(pose.D);
    for(let h=0;h<2;h++){
      Object.assign(F.fp[h],h?pose.right:pose.left);
      Object.assign(a.last[h],pose.last[h]);
    }
    a.receiveT=pose.receiveT;
    a.an.receiveDrop=pose.drop;
    a.dt_=1/hz;
    const [x,y,z]=pose.q;
    Object.assign(q,{x,y,z,on:true,m:'hold'});
    F.skin();
    a.carryReturn(1/hz);
    if(q.x!==x || q.y!==y || q.z!==z)throw Error('Ball moved during carry correction');
    out.push({hz,pads:[0,1].map(h=>Math.round(1000*(a.handContact(h,p,null,q)-.12)))});
  }
  return out;
}"""


async def main():
    os.environ['INIT']=SEED
    pose=json.loads(Path(__file__).with_suffix('.json').read_text())
    async with G(8954,(915,412),'manual&fast&botinput&norender&seed=7&pr=.35') as game:
        assert (await game.ev(START))[0]=='live'
        await game.pg.wait_for_function('()=>__g.refs.every(r=>r.A||r.hidden)',timeout=140000)
        rows=await game.ev(CARRY,pose)
        print(rows)
        assert not game.err,game.err
        assert all(abs(pad)<=9 for row in rows for pad in row['pads']),rows


if __name__=='__main__':
    asyncio.run(main())
