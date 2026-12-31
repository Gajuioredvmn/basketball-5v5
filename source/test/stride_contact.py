"""Fast breaks with the passer drawing level. Measure the first actual catch.

Uses the same controls and receiver selection as runcatch. This short-range
stress test is additional to the unchanged 4-distance release test.
"""
import asyncio
import os
import sys
from collections import Counter
from play import G
from receive_low import SEED
from runcatch import JS


async def check(n):
    os.environ['INIT']=SEED
    clubs=os.getenv('CLUBS','0,1')
    view=tuple(map(int,os.getenv('STRIDE_VIEW','915,412').split(',')))
    async with G(9348+n,view,'manual&botinput&fast&pr=.3&norender&q=300&clubs='+clubs) as game:
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=125000)
        await game.ev("""()=>{
          document.getElementById('start')?.click();
          __g.S.phase='live';
        }""")
        rows=[]
        for i in range(6):
            batch=await game.ev(JS,[n,1+13*i,[3.5],[-4,-2,-.8,0,.8,2,4],{},True])
            for r in batch:
                rows.append(dict(r,batch=i))
            print(i,len(batch),Counter(r['res'] for r in batch),flush=True)
        assert not game.err,game.err
    issues=[]
    for r in rows:
        if r['res']!='接到' or not r.get('to'):
            issues.append(r)
            continue
        # The same hand must touch the leather and close on the ball.
        # Neither arm may pass through it on the possession change.
        if not any(p<=171 and abs(d)<=14 for p,d in r['pads']) or min(
                d for p,d in r['pads']) < -14:
            issues.append(r)
    print(len(rows),'breaks',Counter(r.get('k') for r in rows),'issues',len(issues))
    for r in issues:
        print(r)
    assert len(rows)==6*7*n and not issues,issues[:1]


if __name__=='__main__':
    asyncio.run(check(int(sys.argv[1]) if len(sys.argv)>1 else 5))
