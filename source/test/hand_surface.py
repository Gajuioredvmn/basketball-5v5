"""Shared browser probe for a player p in game g, distances in metres."""
HAND_SURFACE = r"""
 const nearest=[0,0,0];
 // The ball may clear every vertex but still intersect the interior of
 // a triangle. Test both index buffers, which share the skinned vertices.
 const T=g.THREE,origin=new T.Vector3(),point=new T.Vector3(),tri=new T.Triangle();
 const hands=p.A.S.hand.map(({surface})=>{
   const indices=new Map(surface.map((key,i)=>[key,i*3]));
   const meshes=[p.A.body.c.geo0,p.A.body.c.geo1].map(geo=>{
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
 function fingerDistance(h,ball){
   const {meshes,offsets}=hands[h];
   const separation=p.A.handContact(h,nearest,offsets,ball)-.12;
   let near=Infinity,far=-Infinity;
   for(const faces of meshes){
     let best=Infinity;
     for(let i=0;i<faces.length;i+=3){
       tri.a.fromArray(offsets,faces[i]);
       tri.b.fromArray(offsets,faces[i+1]);
       tri.c.fromArray(offsets,faces[i+2]);
       best=Math.min(best,tri.closestPointToPoint(origin,point).lengthSq());
     }
     const d=Math.sqrt(best)-.12;
     near=Math.min(near,d);
     far=Math.max(far,d);
   }
   return {separation,near,far};
 }
"""
