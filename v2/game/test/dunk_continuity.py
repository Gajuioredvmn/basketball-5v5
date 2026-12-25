"""Measure the driving elbow, both knees and pelvis through a complete landing."""
import asyncio
from dunk_frame import CLIPS, RUN
from play import G

# Use the same controller and rig setup as the ink-frame test. Skip the
# stylised freeze here so each measurement spans a real simulation step.
TAKE = RUN.split(" let frame=null")[0].replace(
    "n => {", """([n,hz]) => {
 let state=n+17;
 const random=Math.random;
 Math.random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
 try {"""
).replace("dt=1/60", "dt=1/hz").replace(
    "p.forceDK='dD';", "p.forceDK='dD';p.forceHang=({7:'swing1',150:'swing2'})[n];"
) + r"""
 const d=p.dunk, arm=d.hand?11:7, frames=[];
 let start=-1,drop=-1,land=-1;
 for(let i=0;i<4*hz;i++){
   if(C.p){C.skip=true;g.cineStep(dt)}
   g.tick(1,dt);
   if(!B.every(Number.isFinite))throw Error('non-finite skeleton');
   if(p.action==='hang' && start<0)start=i;
   if(start>=0 && p.action!=='hang' && drop<0)drop=i;
   if(drop>=0 && p.jy<.01 && !p.A.an.fall && land<0)land=i;
   frames.push({hip:point(0),el:elbow(arm),knee:(elbow(14)+elbow(18))*.5});
   if(land>=0 && i-land>.18*hz)break;
 }
 g.roster[0][2]=old;team[j]=who;who.team=t;
 delete p.sid;delete p.forceMake;delete p.forceHang;delete p.forceDK;
 if(start<1 || drop<=start || land<=drop)throw Error([n,hz,start,drop,land].join(' '));

 // A held pose can look fine in screenshots even when the next sampled
 // frame jumps. Compare over 1/60 s at both 60 and 120 Hz.
 const stride=Math.max(1,Math.round(hz/60));
 const maxDelta=(begin,end)=>{
   let peak=0;
   for(let i=begin;i<=end;i++)
     peak=Math.max(peak,Math.abs(frames[i].el-frames[i-stride].el));
   return peak;
 };
 const slam=maxDelta(start-4*stride,start+10*stride);
 const exit=maxDelta(drop,drop+Math.floor(.30*hz));
 const velocity=(a,b)=>frames[b].hip.clone().sub(frames[a].hip).multiplyScalar(hz/(b-a));
 const span=Math.round(.05*hz);
 const prev=velocity(drop-span-1,drop-1),next=velocity(drop,drop+span);
 const drift=Math.hypot(prev.x-next.x,prev.z-next.z);
 const knees=frames.slice(land,land+Math.ceil(.16*hz)).map(f=>f.knee);
 const sink=frames[land].hip.y-Math.min(...frames.slice(land).map(f=>f.hip.y));
 return {slam,exit,drift:+drift.toFixed(3),sink:+sink.toFixed(3),bend:Math.min(...knees)};
 } finally {Math.random=random}
}"""


async def main():
    async with G(q='manual&fast&pr=.45&norender&botinput&seed=7', size=(480,240)) as g:
        for hz, players in [(60, CLIPS), (120, [7, 150])]:
            for sid in players:
                report = await g.ev(TAKE, [sid, hz])
                print(sid, hz, report, flush=True)
                # Regression bounds for these clips, not human joint limits.
                assert report['slam'] <= 25 and report['exit'] <= 18, report
                assert report['drift'] < 1.3, report
                assert 55 < report['bend'] < 140 and .01 < report['sink'] < .32, report
        assert not g.err


if __name__ == '__main__':
    asyncio.run(main())
