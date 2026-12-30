"""Catch a real behind-the-back pass and underhand shovel on both wings.

Run with SIDE_QUICK=1 for a small starter/bench sample. The default rotates
all 20 receivers. SIDE_144=1 starts a fresh session at 144 Hz.
SIDE_FAST=1 runs both high rates consecutively from a fresh start.
Check the last free frame through the first 100 ms of possession.
Use CATCH_HZ=240 to check a fresh 240 Hz session.
LOOK_CATCH=1 checks diagonal no-look passes in both directions of play.
"""
import asyncio
import json
import os
from itertools import product
from math import ceil
from lob_roster import SWAP
from passing import START, SETUP
from play import G
from receive_low import SEED, TRACE, wing

# Bucket the same lane relative to the passer, without forcing a clip or
# touching the ball or the receiver after the live pass starts.
DRILL = SETUP.replace("kind=>", "([kind,side])=>").replace(
    "const s=S.attack[0];", "const s=1;S.attack=[s,-s];"
).replace("s*4.4,-2.6","s*4.4,-2.6*side").replace(
    "const [x,z]=args[kind];", "const [x,z]=kind==='shovel'?[1.67,1.67]:args[kind];"
).replace("h.pos.z+z","h.pos.z+z*side")

async def main():
    os.environ['INIT']=SEED
    no_look=os.getenv('LOOK_CATCH')=='1'
    kinds=('lookaway',) if no_look else ('behind','shovel')
    slots=[4,0,8,16] if os.environ.get('SIDE_QUICK')=='1' else [4,0,1,2,3,*range(5,20)]
    rates=(144,) if os.environ.get('SIDE_144')=='1' else (30,60,120)
    if os.environ.get('SIDE_FAST')=='1':
        rates=(120,144)
    if os.getenv('CATCH_HZ'):
        rates=tuple(map(int,os.environ['CATCH_HZ'].split(',')))
    async with G(port=8944,q='manual&fast&pr=.35&botinput&norender&seed=7',size=(844,390)) as g:
        assert (await g.ev(START))[0]=='live'
        await g.pg.wait_for_function('()=>__g.roster.flat().every(p=>!!p.A)',timeout=110000)
        rows=[]
        for hz in rates:
            for i in slots:
                model,_,_=await g.ev(SWAP,i)
                try:
                    for kind,side in product(kinds,(1,-1)):
                        await g.ev("n=>{resetRandom(n);__g.newGame();__g.S.introT=99}",7+i)
                        if no_look:
                            await g.ev(wing(side).replace('h.pos.z+z','h.pos.z+s*z'),kind)
                        else:
                            await g.ev(DRILL,[kind,side])
                        r=await g.ev(TRACE,[hz,7+i,True])
                        r.update(hz=hz,side=side,i=i)
                        print(json.dumps(r),flush=True)
                        assert r['model']==model and r['kind']==kind and not r['bounced'],r
                        rows.append(r)
                finally:
                    await g.ev(SWAP,i)
        assert not g.err,g.err
        assert len({(r['model'],r['kind'],r['side'],r['hz']) for r in rows})==len(slots)*2*len(kinds)*len(rates)
        for r in rows:
            assert r['got']>0 and not r['loose'] and len(r['pad'])==ceil(.1*r['hz']),r
            assert r['palm'][0]<=170,r
            if no_look:
                # A guide wrist crossing the ball can look like a catch
                # even when the back of that hand points at the ball.
                assert r['angle']<90 and r['entry']<=12,r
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
