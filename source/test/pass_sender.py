"""Moving one-hand passes from the gather through the first free step.

Use PASS_ROSTER=1 for both directions on all 20 rigs. Add PASS_144=1
to exercise 144 Hz alone, including a fresh start on the bench rotation.
"""
import asyncio
import json
import os
from itertools import product

from lob_roster import SWAP
from pass_direction import SHOT
from receive_low import G, SEED, START

# Use the same running approach, player reset, and real doPass call.
# Stop at the actor's actual release, even if a defender intercepts a
# pass during the rest of that game tick.
setup,sep,_=SHOT.partition('const frames=[];')
assert sep and 'g.doPass(p,q);' in setup
TRACE=setup+r"""
 S.bcT=0; // This shot clock starts a fresh possession at midcourt.
 const kind=p.passKind, rear=kind==='behind';
 const h=rear ? an.act?.rearHand : (an.ov?.stroke || an.act?.stroke)?.hand;
 if(h!==0 && h!==1)throw Error('missing hand '+[kind,p.model,h]);
 const v=[],bl=A.bl;
 let previous,peak=0,ballPeak=0,lo=Infinity,hi=-Infinity,palm=0,t=0;
 let release=-1,samples=0,fingerPeak=0;
 const fingers=A.body.fp[h].slice();
 const mm=x=>Math.round(x*1000);
 const point=()=>{
    A.palm(h,v);
    const pose=A.body.fp[h];
    for(let j=0;j<13;j++)fingerPeak=Math.max(fingerPeak,hz*Math.abs(pose[j]-fingers[j]));
    fingers.set(pose);
    const m=[...v,bl.x,bl.y,bl.z];
    if(previous){
      peak=Math.max(peak,hz*Math.hypot(m[0]-previous[0],m[1]-previous[1],m[2]-previous[2]));
      if(release<0 || (!rear && release===t))
        ballPeak=Math.max(ballPeak,hz*Math.hypot(m[3]-previous[3],m[4]-previous[4],m[5]-previous[5]));
    }
    previous=m;
    if(t===0 || release>=0 && (rear || t!==release))return;
    // Behind releases in the clip event. Shovel releases after IK on
    // this tick. Do not compare a free hand to a stale held position.
    const d=A.handContact(h,[],null,bl),g=A.handContact(h^1,[],null,bl);
    lo=Math.min(lo,d-.12,g-.12);
    hi=Math.max(hi,d-.12);
    palm=Math.hypot(v[0]-bl.x,v[1]-bl.y,v[2]-bl.z);
    samples++;
 };
 point();
 while(++t<hz*1.2){
    g.tick(1,dt);
    if(!bl.on && release<0){
      if(b.state!=='pass' || b.pass?.to!==q)throw Error('failed delivery '+[p.model,hz,angle,b.state]);
      release=t;
    }
    point();
    if(release>=0 && t-release>=Math.round(hz*.055))break;
 }
 return {model:p.model,angle,hz,kind,h,release,samples,lo:mm(lo),hi:mm(hi),palm:mm(palm),
   fingerPeak:+fingerPeak.toFixed(2),peak:+peak.toFixed(2),ballPeak:+ballPeak.toFixed(2)};
}"""


async def main():
    os.environ['INIT']=SEED
    slots=[4,0,8]
    if os.getenv('PASS_ROSTER')=='1':
        slots.extend(i for i in range(20) if i not in slots)
    rates=(144,) if os.environ.get('PASS_144')=='1' else (30,60,120)
    bad=[]
    seen=set()
    async with G(port=8983,q='manual&fast&botinput&norender&seed=7',size=(844,390)) as game:
        assert (await game.ev(START))[0]=='live'
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>!!p.A)',timeout=110000)
        for i in slots:
            model=(await game.ev(SWAP,i))[0]
            seen.add(model)
            try:
                for hz,ang in product(rates,(116,-116,45,-45)):
                    await game.ev("n=>{resetRandom(n);__g.newGame();__g.S.introT=99}",7+i)
                    rear=abs(ang)>90
                    r=await game.ev(TRACE,[ang,4 if rear else 2.38,hz,4,0,True])
                    print(json.dumps(r),flush=True)
                    assert r['model']==model and r['kind']==('behind' if rear else 'shovel'),r
                    assert r['h']==int(ang>0 if rear else ang<0),r
                    assert r['release']>0 and r['samples']>=hz*.18,r
                    if not (r['lo']>=-12 and r['hi']<=12 and r['palm']<=190 and
                            r['peak']<=12 and r['ballPeak']<=12 and r['fingerPeak']<=14):
                        bad.append(r)
            finally:
                await game.ev(SWAP,i)
        assert len(seen)==len(slots)
        assert not game.err,game.err
        assert not bad,bad


if __name__=='__main__':
    asyncio.run(main())
