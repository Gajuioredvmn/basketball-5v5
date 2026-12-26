"""Exercise the live ball, slow motion floor sample and actual posed fingers."""
import asyncio
from statistics import median
from play import G

BOUNCE = r"""([id,mode,hz])=>{
 const g=__g,I=g.inp,t=+(id>=100),team=g.roster[t],j=team.findIndex(p=>p.num===id%100);
 const old=g.roster[0][2],p=team[j],sid=p.sid,A=p.A,b=A.bl,dt=1/hz;
 const hit=new g.THREE.Vector3(),contact=[],nearest=[];
 let prior=null,floors=0,samples=0,contacts=0,maxGap=0,depth=0;
 try{
  g.roster[0][2]=p;team[j]=old;p.team=0;p.sid=id;
  g.startPractice(false);g.S.attack=[1,-1];g.setPos(p,-8,0,Math.PI/2);
  Object.assign(I,{x:.99,z:.14,mag:0,b1:false,b3:false,b4Down:false,sprintHeld:false});
  for(let i=-Math.round(.65*hz);i<4*hz;i++){
   if(i>=0){
     if(mode==='cross')I.b4Down=i%Math.round(.45*hz)===0;
     else I.mag=(mode==='run'||i<hz*.36) ? .49 : 0;
   }
   g.tick(1,dt);g.spinBall(dt);
   if(!p.drib || !b.on || g.ball.holder!==p){prior=null;continue}
   const pos=g.ball.pos.toArray(),up=b.fly && b.up;
   if(!pos.every(Number.isFinite)||Math.abs(1-g.ballMesh.quaternion.length())>1e-5||pos[1]<.11999)throw Error('invalid state');
   const key=g.bounceKey(dt);
   if(prior && key){
     g.replayPoint(hit,prior.pos,pos,key.u,key);
     if(Math.abs(hit.y-.12)>1e-6 || Math.hypot(hit.x-key.x,hit.z-key.z)>1e-6)throw Error('lost impact');
     if(g.replayPoint(hit,prior.pos,pos,1,key).distanceTo(g.ball.pos)>1e-6)throw Error('replay overshoot');
     floors++;
   }
   const vx=prior?(pos[0]-prior.pos[0])/dt:0,vz=prior?(pos[2]-prior.pos[2])/dt:0;
   if(prior?.up && up){
     // Body contact can deflect a sample. The stored flight velocity
     // and rotation cannot be redirected at the approaching hand.
     if(b.arc.vx!==prior.ax||b.arc.vz!==prior.az||b.rollX!==prior.rx||b.rollZ!==prior.rz)
       throw Error('steered while airborne');
     const y=prior.pos[1]+dt*(prior.ay-4.905*dt);
     if(Math.abs(pos[1]-y)>1e-6)throw Error('non-ballistic rebound');
     samples++;
   }
   if(!b.fly && b.src==='d' && b.h>=0 && A.last[b.h][6]>.3){
     const gap=A.handContact(b.h,nearest)-.12;
     maxGap=Math.max(maxGap,gap);depth=Math.max(depth,-gap);contacts++;
     if(prior?.up)contact.push(Math.hypot(vx-prior.vx,vz-prior.vz));
   }
   prior={pos,vx,vz,up,ax:b.arc?.vx,ay:b.arc?.vy,az:b.arc?.vz,rx:b.rollX,rz:b.rollZ};
  }
  return {id,mode,hz,floors,samples,contact,contacts,maxGap,depth};
 }finally{
   team[j]=p;g.roster[0][2]=old;p.team=t;p.sid=sid;
 }
}"""


async def main():
    async with G(port=8781,q='manual&fast&botinput&norender&seed=7',size=(520,330)) as game:
        ids=await game.ev('()=>__g.roster.flat().map(p=>100*p.team+p.num)')
        assert len(set(ids))==20
        for mode,hz in [('still',60),('run',60),('cross',120)]:
            results=[await game.ev(BOUNCE,[sid,mode,hz]) for sid in ids]
            delta=[v for r in results for v in r['contact']]
            print(mode,hz,'Hz, floor samples',sum(r['floors'] for r in results),
                  'rebound steps',sum(r['samples'] for r in results),
                  'catches',len(delta),'median horizontal velocity change (m/s)',round(median(delta),3),
                  'max gap / penetration (mm)',round(1000*max(r['maxGap'] for r in results),2),
                  round(1000*max(r['depth'] for r in results),2),flush=True)
            for r in results:
                assert r['floors']>=3 and r['samples']>10 and len(r['contact'])>=3,r
                assert r["contacts"]>30 and r["depth"]<.0001 and r["maxGap"]<.004,r
            assert median(delta)<1,mode
        assert not game.err,game.err

if __name__=='__main__':
    asyncio.run(main())
