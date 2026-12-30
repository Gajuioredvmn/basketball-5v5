"""Both arms through release in a moving 5v5 possession.

The pass direction and grip tests stop short of a wrist reversal during
recovery. Track the rendered palms, forearms and elbows through the next
230 ms, until another possession or action takes over.
"""
import asyncio
from itertools import product
import json
import os
from pass_sender import G, SEED, START, SWAP, setup

# At the end of a tight cut the planted foot can still be loading at
# 460 ms. Wait for the actual stride in this drill, then apply the same
# minimum speed check as the passing tests.
lead, mark, turn = setup.partition(" if(p.vel.z<2.4)throw")
assert mark
TRACE = lead + """
 for(let n=0;n<hz*.35 && p.vel.z<2.4;n++)g.stepActor(p,dt);
""" + mark + turn + r"""
 const T=g.THREE, Q=T.Quaternion, V=T.Vector3, prev=[];
 let release=-1, samples=0, kind=p.passKind;
 const max={palm:0,elbow:0,world:0,wrist:0,load:0};
 const peak=(k,x)=>max[k]=Math.max(max[k],Math.round(x*hz*100)/100);
 for(let i=0;i<1.8*hz;i++){
   if(i)g.tick(1,dt);
   if(release<0 && b.state==='pass')release=i;
   if(release<0 && b.holder!==p)break;
   if(release>=0 && (b.holder || i-release>hz*.23 || p.action && p.action!=='pass'))break;
   const {P,D}=A.body;
   for(let h=0;h<2;h++){
     const j=h?13:9;
     const palm=new V().fromArray(A.palm(h,[])),elbow=new V().fromArray(P,(j-1)*3);
     const world=new Q().fromArray(D,j*4).normalize();
     const wrist=new Q().fromArray(D,(j-1)*4).normalize().invert().multiply(world);
     const before=prev[h];
     if(before){
       if(release>=0 && i>release){
         peak('palm',palm.distanceTo(before.palm));
         peak('elbow',elbow.distanceTo(before.elbow));
         peak('world',world.angleTo(before.world));
         peak('wrist',wrist.angleTo(before.wrist));
       }else if(kind==='behind' || kind==='shovel'){
         peak('load',world.angleTo(before.world));
       }
     }
     prev[h]={palm,elbow,world,wrist};
   }
   if(release>=0 && i>release)samples++;
 }
 return {model:p.model,angle,kind,hz,samples,release,...max};
}"""

# Angle at gather, distance in metres and defender/cutter position.
CASES = [(45,5,0),(45,5,1),(60,5,3),(45,2.38,0),(116,4,7),
         (112,3.8,8),(55,7,2),(25,8.35,6),(35,5,4),(0,4,5)]


async def main():
    os.environ['INIT']=SEED
    slots=list(map(int,os.getenv('ARM_SLOTS','4').split(',')))
    rates=list(map(int,os.getenv('ARM_HZ','30,120,240').split(',')))
    view=tuple(map(int,os.getenv('ARM_VIEW','915,412').split(',')))
    async with G(port=8987,size=view,q='manual&fast&pr=.35&botinput&norender&seed=7') as game:
        assert (await game.ev(START))[0]=='live'
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=120000)
        bad=[]
        styles=set()
        for slot in slots:
            model=(await game.ev(SWAP,slot))[0]
            try:
                for hz,(angle,dist,mark),side in product(rates,CASES,[1,-1]):
                    if not angle and side<0:
                        continue
                    await game.ev('n=>{resetRandom(n);__g.newGame();__g.S.introT=99}',7+slot)
                    r=await game.ev(TRACE,[angle*side,dist,hz,4,mark,True])
                    print(json.dumps(r),flush=True)
                    styles.add(r['kind'])
                    if not (r['model']==model and r['release']>0 and r['samples']>=hz*.08 and
                            r['palm']<=12 and r['elbow']<=11 and r['world']<=22 and
                            r['wrist']<=30 and r['load']<=24):
                        bad.append(r)
            finally:
                await game.ev(SWAP,slot)
        assert not game.err,game.err
        assert not bad,(len(bad),bad[:3])
        assert {'behind','passC','passB','shovel'}<=styles,styles


if __name__=='__main__':
    asyncio.run(main())
