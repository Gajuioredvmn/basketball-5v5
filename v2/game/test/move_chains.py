"""Crossover into a behind-the-back dribble or hesitation, a cut, and a fadeaway."""
import asyncio
from math import degrees
from play import G
CHAIN=r"""([id,sign])=>{
 const g=__g,I=g.inp,t=+(id>=100),team=g.roster[t],j=team.findIndex(p=>p.num===id%100);
 const old=g.roster[0][2],p=team[j],dt=1/60,sid=p.sid,a=p.A.an;
 const moves=[];let last=null,prev=null,release=false,shot='',n=0,peak=0,wrist=0,mean=0,chest=0,arm=0,samples=0;
 const prior=new Float32Array(8),nearest=[0,0,0];
 let roll=0,contacts=0,gap=0,depth=0,faceDepth=0,faceGap=0;
 // The ball may clear every vertex but still intersect the interior of
 // a triangle. Test both index buffers, which share the skinned vertices.
 const T=g.THREE,origin=new T.Vector3(),point=new T.Vector3(),tri=new T.Triangle();
 const hands=p.A.S.hand.map(({surface})=>{
   const indices=new Map(surface.map((key,i)=>[key,i*3]));
   const meshes=[a.b.c.geo0,a.b.c.geo1].map(geo=>{
     const faces=[],idx=geo.index.array;
     for(let i=0;i<idx.length;i+=3){
       const x=indices.get(idx[i]),y=indices.get(idx[i+1]),z=indices.get(idx[i+2]);
       if(x!=null && y!=null && z!=null)faces.push(x,y,z);
     }
     if(!faces.length)throw Error('missing hand faces');
     return faces;
   });
   return {meshes,offsets:new Float64Array(3*surface.length)};
 });
 function measureHand(h){
   const {meshes,offsets}=hands[h];
   const separation=p.A.handContact(h,nearest,offsets)-.12;
   gap=Math.max(gap,separation);
   depth=Math.max(depth,-separation);
   for(const faces of meshes){
     let best=Infinity;
     for(let i=0;i<faces.length;i+=3){
       tri.a.fromArray(offsets,faces[i]);
       tri.b.fromArray(offsets,faces[i+1]);
       tri.c.fromArray(offsets,faces[i+2]);
       best=Math.min(best,tri.closestPointToPoint(origin,point).lengthSq());
     }
     const d=Math.sqrt(best)-.12;
     faceDepth=Math.max(faceDepth,-d);
     faceGap=Math.max(faceGap,d);
   }
   contacts++;
 }
 const orig=Math.random;let rnd=id+514;
 Math.random=()=>((rnd=Math.imul(rnd,1664525)+1013904223>>>0)/4294967296);
 try{
   if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
   g.roster[0][2]=p;team[j]=old;p.team=0;p.sid=id;
   g.startPractice(false);p.released=p.clutched=false;p.lastMove=null;
   g.S.attack=[sign,-sign];p.A.hand=p.lefty?0:1;
   Object.assign(I,{x:0,z:0,mag:0,b1:false,b1Down:false,b1Up:false,b3:false,b4Down:false,sprintHeld:false});
   g.setPos(p,sign*1.2,0,sign*Math.PI/2);
   const step=()=>{
    g.tick(1,dt);n++;
    const {P,D,c}=a.b;
    if(!P.every(Number.isFinite)||!D.every(Number.isFinite))throw Error("invalid pose");
    if(p.action==='move' && moves.at(-1)!==p.lastMove)moves.push(p.lastMove);
    if(p.action==='shoot')shot=a.act?.name;
    if(p.released)release=true;
    if(n>36 && !a.act?.air && prev && last && !release){
      // Second difference of the free wrist relative to the shoulder,
      // metres per simulation tick squared at 60 Hz.
      const delta=(i,b=0)=>Math.hypot(...[0,1,2].map(k=>P[i+k]-2*last[i+k]+prev[i+k]-P[b+k]+2*last[b+k]-prev[b+k]));
      let local=0;
      for(let h=0;h<2;h++){
       // Quaternions q and -q are the same orientation. Sample both
       // palms, including the off hand as it becomes the receiving hand.
       const w=h?39:27,q=h?52:36,j=4*h,bl=p.A.bl;
       let dot=0;
       for(let k=0;k<4;k++)dot+=D[q+k]*prior[j+k];
       roll=Math.max(roll,2*Math.acos(Math.min(1,Math.abs(dot))));
       // Compare the ball with the posed fingers, excluding flight.
       if(bl.on && !bl.fly && bl.m==='drib' && bl.src==='d' &&
          bl.h===h && p.A.last[h][6]>.3 && (!a.act || a.act.handleMove)){
         measureHand(h);
       }
       if(p.A.last[h][6]<.1 && p.A.rw[h]<.1 && p.A.bl.to!==h){
         local=Math.max(local,delta(w,w-6));
       }
       arm=Math.max(arm,Math.abs(Math.hypot(P[w]-P[w-3],P[w+1]-P[w-2],P[w+2]-P[w-1])-p.A.aB));
      }
      if(local>0){samples++;wrist=Math.max(wrist,local);mean+=local*local;}
      peak=Math.max(peak,Math.abs(a.flow?.twist||0));
      chest=Math.max(chest,delta(9));
    }
    prior.set(D.subarray(36,40),0);
    prior.set(D.subarray(52,56),4);
    prev=last;last=P.slice();
   };
   for(let i=0;i<40;i++)step();
   // The practice ball was given before setPos moved the player. It
   // should be in front of the chest at both ends of the court.
   const {P}=a.b,ball=p.A.bl;
   const front=(ball.x-P[9])*Math.sin(a.root.yaw)+(ball.z-P[11])*Math.cos(a.root.yaw);
   for(const [x,z] of [[sign,0],[0,sign]]){
      I.mag=1;I.x=x;I.z=z;I.b4Down=true;
      step();I.b4Down=false;
      let active=false;
      for(let k=0;k<100;k++){step();if(p.action==='move')active=true;else if(active)break;}
      I.x=sign*.92;I.z=-sign*.39;
      for(let k=0;k<13;k++)step();
   }
   for(let k=0;k<36;k++){I.x=sign*.67;I.z=sign*(k<18?.74:-.74);step()}
   I.x=-sign;I.z=0;I.mag=1;I.b1=I.b1Down=true;
   step();I.b1Down=false;
   for(let k=0;k<152;k++){
     if(k===16){I.b1=false;I.b1Up=true}
     if(release)I.mag=I.x=0;
     step();I.b1Up=false;if(release && !p.action)break;
   }
   return {id,sign,moves,shot,release,n,peak,wrist,mean:Math.sqrt(mean/samples),samples,chest,arm,roll,gap,depth,faceDepth,faceGap,contacts,front};
 }finally{
   Math.random=orig;g.roster[0][2]=old;team[j]=p;p.team=t;p.sid=sid;
 }
}"""

async def main():
    async with G(port=8684,q="manual&fast&botinput&norender&seed=7",size=(520,330)) as game:
        ids=await game.ev('()=>__g.roster.flat().map(p=>p.num+100*p.team)')
        assert len(set(ids))==20
        results=[]
        for sid in ids:
            for sign in (1,-1):
                r=await game.ev(CHAIN,[sid,sign])
                results.append(r)
        print('chains',len(results),'wrist RMS / maximum (mm per tick²)',
              round(1000*sum(r['mean'] for r in results)/len(results),2),
              round(1000*max(r['wrist'] for r in results),2))
        print('maximum palm rotation (degrees)',round(degrees(max(r['roll'] for r in results)),2),
              'contacts',sum(r['contacts'] for r in results),
              'max gap / penetration (mm)',round(1000*max(r['gap'] for r in results),2),
              round(1000*max(r['depth'] for r in results),2))
        print('both hand meshes, max gap / penetration (mm)',
              round(1000*max(r['faceGap'] for r in results),3),
              round(1000*max(r['faceDepth'] for r in results),3))
        for r in results:
            assert r['moves']==['xover','behind' if r['sign']==1 else 'hesi'],r
            assert r['shot'].startswith('f') and r['release'],r
            assert r['samples']>30 and .01<r['peak']<.105,r
            assert r['arm']<.004 and r['chest']<.05,r
            assert r['wrist']<.085 and r['mean']<.026,r
            assert r['roll']<.74 and r['front']>.09,r
            assert r['contacts']>30 and r['gap']<.003 and r['depth']<.0001,r
            assert r['faceGap']<.003 and r['faceDepth']<.0001,r
        assert not game.err,game.err

if __name__=='__main__':
    asyncio.run(main())
