"""Catch a real behind-the-back pass and underhand shovel on both wings.

Run with SIDE_QUICK=1 for a small starter/bench sample. The default rotates
all 20 receivers. SIDE_144=1 starts a fresh session at 144 Hz.
SIDE_FAST=1 runs both high rates consecutively from a fresh start.
Check the last free frame through the first 100 ms of possession.
"""
import asyncio
import json
import os
from itertools import product
from math import ceil
from lob_roster import SWAP
from passing import START, SETUP
from play import G
from receive_low import SEED, TRACE

# Bucket the same lane relative to the passer, without forcing a clip or
# touching the ball or the receiver after the live pass starts.
DRILL = SETUP.replace("kind=>", "([kind,side])=>").replace(
    "const s=S.attack[0];", "const s=1;S.attack=[s,-s];"
).replace("s*4.4,-2.6","s*4.4,-2.6*side").replace(
    "const [x,z]=args[kind];", "const [x,z]=kind==='shovel'?[1.67,1.67]:args[kind];"
).replace("h.pos.z+z","h.pos.z+z*side")

# Also check the final approach. Measuring only after the change of
# possession misses a wrist that cuts through the ball a frame earlier.
WATCH = TRACE.replace('let got=-1', 'let before=Infinity;let got=-1').replace(
    # Start the velocity measurement on the last free frame. Starting
    # it at possession hides a one-frame snap into the catch.
    'if(got<0)continue;', """
      if(got<0){
        if(b.state==='pass')for(let h=0;h<2;h++)q.A.palm(h,palms[h]);
        continue;
      }""").replace(
    'kind=b.pass.kind;', """
      if(b.pass.to!==q)throw Error('Wrong receiver');
      kind=b.pass.kind;
      if(b.pass.T-b.pass.t<.14){
        for(let h=0;h<2;h++)before=Math.min(before,q.A.handContact(h,[],null,b.pos)-.12);
      }""").replace('return {model:q.model','return {before:Math.round(before*1000),model:q.model')


async def main():
    os.environ['INIT']=SEED
    slots=[4,0,8,16] if os.environ.get('SIDE_QUICK')=='1' else [4,0,1,2,3,*range(5,20)]
    rates=(144,) if os.environ.get('SIDE_144')=='1' else (30,60,120)
    if os.environ.get('SIDE_FAST')=='1':
        rates=(120,144)
    async with G(port=8944,q='manual&fast&pr=.35&botinput&norender&seed=7',size=(844,390)) as g:
        assert (await g.ev(START))[0]=='live'
        await g.pg.wait_for_function('()=>__g.roster.flat().every(p=>!!p.A)',timeout=110000)
        rows=[]
        for hz in rates:
            for i in slots:
                model,_,_=await g.ev(SWAP,i)
                try:
                    for kind,side in product(('behind','shovel'),(1,-1)):
                        await g.ev("n=>{resetRandom(n);__g.newGame();__g.S.introT=99}",7+i)
                        await g.ev(DRILL,[kind,side])
                        r=await g.ev(WATCH,[hz,7+i])
                        r.update(hz=hz,side=side,i=i)
                        print(json.dumps(r),flush=True)
                        assert r['model']==model and r['kind']==kind and not r['bounced'],r
                        rows.append(r)
                finally:
                    await g.ev(SWAP,i)
        assert not g.err,g.err
        assert len({(r['model'],r['kind'],r['side'],r['hz']) for r in rows})==len(slots)*4*len(rates)
        for r in rows:
            assert r['got']>0 and not r['loose'] and len(r['pad'])==ceil(.1*r['hz']),r
            assert r['palm'][0]<=170,r
            # A legal palm distance can still put the wrist inside the ball.
            # Track the displayed surface and the motion of both hands.
            assert r['before']>=-20,r
            assert min(r['pad'])>=-20 and max(r['pad'])<=12,r
            assert r['handPeak']<=12 and r['peak']<=15,r
            # Translation alone misses the unloaded wrist spinning in
            # place after the elbow correction on a running trap.
            assert r['fingerPeak']<=22 and r['rollPeak']<=24,r


if __name__=='__main__':
    asyncio.run(main())
