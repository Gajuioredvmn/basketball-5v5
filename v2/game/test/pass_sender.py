"""Moving one-hand passes from the gather through the unloaded follow-through.

Use PASS_ROSTER=1 for both directions on all 20 rigs. Add PASS_144=1
to exercise 144 Hz alone, including a fresh start on the bench rotation.
Use PASS_HZ=240 to check a fresh 240 Hz session.
"""
import asyncio
import json
import os
from itertools import product

from lob_roster import SWAP
from pass_direction import SHOT
from receive_low import G, SEED, START

# Use the same running approach, player reset, and real doPass call.
# Record the actual release, checking the displayed hands against the
# independent flight until the pass is complete or the elbow settles.
setup,sep,_=SHOT.partition('const frames=[];')
assert sep and 'g.doPass(p,q);' in setup
TRACE=setup+r"""
 const kind=p.passKind, rear=kind==='behind';
 const h=rear ? an.act?.rearHand : (an.ov?.stroke || an.act?.stroke)?.hand;
 if(h!==0 && h!==1)throw Error('missing hand '+[kind,p.model,h]);
 const v=[],bl=A.bl,initial=p.facing;
 const degrees=a=>Math.round(Math.atan2(Math.sin(a),Math.cos(a))*180/Math.PI);
 let turn,flight,heading,advance;
 // Project onto the actual left shoulder and the player's own forward
 // axis. Camera left/right is reversed when the teams change ends.
 const P=A.body.P,dx=P[21]-P[33],dz=P[23]-P[35],width=Math.hypot(dx,dz);
 const L=dx/width,Z=dz/width,side=angle>0?1:-1;
 let wrapped=0,behind=0,flightSide=0,airGap=0;
 let previous,peak=0,ballPeak=0,lo=Infinity,hi=-Infinity,palm=0,t=0;
 let release=-1,samples=0,fingerPeak=0,recovery=0,clearance=Infinity,free=0;
 const fingers=A.body.fp[h].slice();
 const mm=x=>Math.round(x*1000);
 const point=()=>{
    A.palm(h,v);
    const pose=A.body.fp[h];
    const early=release<0 || t-release<=Math.round(hz*.055);
    if(early)for(let j=0;j<13;j++)fingerPeak=Math.max(fingerPeak,hz*Math.abs(pose[j]-fingers[j]));
    fingers.set(pose);
    const m=[...v,bl.x,bl.y,bl.z];
    if(previous){
      const speed=hz*Math.hypot(m[0]-previous[0],m[1]-previous[1],m[2]-previous[2]);
      if(early)peak=Math.max(peak,speed);
      else recovery=Math.max(recovery,speed);
      if(release<0 || release===t)
        ballPeak=Math.max(ballPeak,hz*Math.hypot(m[3]-previous[3],m[4]-previous[4],m[5]-previous[5]));
    }
    previous=m;
    if(release>=0 && b.state==='pass' && b.pass?.from===p){
      const d=A.handContact(h,[],null,b.pos),g=A.handContact(h^1,[],null,b.pos);
      clearance=Math.min(clearance,d-.12,g-.12);
      free++;
    }
    if(t===0 || release>=0 && t!==release)return;
    // Both releases sample the fully solved grip after the hip turn.
    // Subsequent frames must be measured against the moving ball only.
    const d=A.handContact(h,[],null,bl),g=A.handContact(h^1,[],null,bl);
    lo=Math.min(lo,d-.12,g-.12);
    hi=Math.max(hi,d-.12);
    palm=Math.hypot(v[0]-bl.x,v[1]-bl.y,v[2]-bl.z);
    if(rear){
      const x=bl.x-P[0],z=bl.z-P[2];
      wrapped=Math.max(wrapped,-side*(x*L+z*Z));
      behind=Math.max(behind,x*Z-z*L);
      airGap=g-d;
    }
    samples++;
 };
 point();
 while(++t<hz*1.2){
    g.tick(1,dt);
    if(!bl.on && release<0){
      if(b.state!=='pass' || b.pass?.to!==q)throw Error('failed delivery '+[p.model,hz,angle,b.state]);
      release=t;
      const line=Math.atan2(b.vel.x,b.vel.z);
      turn=degrees(p.facing-initial);
      flight=degrees(line-initial);
      heading=degrees(line-p.facing);
      advance=mm(q.pos.z-z);
      if(rear && (S.behindUntil[0]-S.gameT<11.9 || S.behindUntil[1]!==0))
        throw Error('rear delivery cooldown must be team-specific');
      flightSide=side*(b.vel.x*L+b.vel.z*Z)/Math.hypot(b.vel.x,b.vel.z);
    }
    point();
    if(release>=0 && t-release>=Math.ceil(hz*.20))break;
 }
 return {model:p.model,angle,hz,kind,turn,flight,heading,advance,h,release,samples,lo:mm(lo),hi:mm(hi),palm:mm(palm),
   wrap:mm(wrapped),rear:mm(behind),other:mm(airGap),side:+flightSide.toFixed(3),
   free,clearance:mm(clearance),recovery:+recovery.toFixed(2),
   fingerPeak:+fingerPeak.toFixed(2),peak:+peak.toFixed(2),ballPeak:+ballPeak.toFixed(2)};
}"""


async def main():
    os.environ['INIT']=SEED
    slots=[4,0,8]
    if os.getenv('PASS_ROSTER')=='1':
        slots.extend(i for i in range(20) if i not in slots)
    rates=(144,) if os.environ.get('PASS_144')=='1' else (30,60,120)
    if os.getenv('PASS_HZ'):
        rates=tuple(map(int,os.environ['PASS_HZ'].split(',')))
    bad=[]
    seen=set()
    async with G(port=8983,q='manual&fast&botinput&norender&seed=7',size=(844,390)) as game:
        assert (await game.ev(START))[0]=='live'
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>!!p.A)',timeout=110000)
        for i in slots:
            model=(await game.ev(SWAP,i))[0]
            seen.add(model)
            try:
                for hz,ang in product(rates,(116,-116,112,-112,45,-45)):
                    await game.ev("n=>{resetRandom(n);__g.newGame();__g.S.introT=99}",7+i)
                    rear=abs(ang)>90
                    cut=abs(ang)==112
                    mark=8 if cut else 7 if rear else 0
                    distance=3.8 if cut else 4 if rear else 2.38
                    r=await game.ev(TRACE,[ang,distance,hz,4,mark,True])
                    print(json.dumps(r),flush=True)
                    assert r['model']==model and r['kind']==('behind' if rear else 'shovel'),r
                    assert r['h']==int(ang>0 if rear else ang<0),r
                    if rear:
                        # Opposite loading hip, ball behind the pelvis, contact
                        # on that hand, then flight toward the requested wing.
                        assert r['wrap']>250 and r['rear']>190 and r['other']>160 and r['side']>.35,r
                        if cut:
                            # The ball leaves behind the rotating torso but flies
                            # into the front quadrant of the original heading.
                            sign=1 if ang>0 else -1
                            assert r['advance']>850 and 12<-sign*r['turn']<65,r
                            assert 40<sign*r['flight']<90 and 90<sign*r['heading']<145,r
                    assert r['release']>0 and r['samples']>=hz*.18,r
                    if not (r['free'] and r['clearance']>=-12 and r['recovery']<=12 and
                            r['lo']>=-12 and r['hi']<=12 and r['palm']<=190 and
                            r['peak']<=12 and r['ballPeak']<=12 and r['fingerPeak']<=14):
                        bad.append(r)
            finally:
                await game.ev(SWAP,i)
        assert len(seen)==len(slots)
        assert not game.err,game.err
        assert not bad,bad


if __name__=='__main__':
    asyncio.run(main())
