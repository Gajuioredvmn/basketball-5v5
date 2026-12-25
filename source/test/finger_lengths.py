"""Check fingertip reach and phalanx lengths on the actual animated surfaces."""
import asyncio
from play import G

CHECK = r"""()=>{
 const g=__g,T=g.THREE,vec=()=>new T.Vector3();
 const targets=['relax','open','fist','point','two','three','four','ok','pinch',
                'grip','thumb','phone','horns','hook','clasp','beak','flick','ball'];
 return g.roster.flat().map(p=>{
   const b=p.A.body,attr=b.c.geo0.attributes;
   const J=attr.skinIndex.array,W=attr.skinWeight.array,P=attr.position.array;
   const M=b.sk.data,mat=new T.Matrix4();
   const joint=k=>vec().fromArray(b.P,3*k);
   const skin=i=>{
     const v=vec().fromArray(P,i*3),out=vec();
     for(let j=i*4;j<i*4+4 && W[j];j++)
       out.addScaledVector(v.clone().applyMatrix4(mat.fromArray(M,16*J[j])),W[j]/255);
     return out;
   };
   // Start with the hand flat in the wrist frame, independent of the
   // player's position, arm length or current upper-body orientation.
   b.fk();
   for(const f of b.fp)f.fill(0);
   b.skin();
   const fingers=[];
   for(let h=0;h<2;h++){
     const wrist=h?13:9,inv=new T.Quaternion().fromArray(b.D,4*wrist).invert();
     for(let d=0;d<5;d++){
       const bone=24+10*h+2*d;
       const root=joint(bone),mid=joint(bone+1);
       // Find the tip from the skin, not from the profile constants.
       let tip=-1,dist=0;
       for(let i=0;i<attr.position.count;i++)if(J[4*i]===bone+1 && W[4*i]===255){
         const length=skin(i).distanceTo(mid);
         if(length>dist){dist=length;tip=i}
       }
       if(tip<0)throw Error('Missing fingertip '+p.model+' '+bone);
       const v=skin(tip).sub(joint(wrist)).applyQuaternion(inv);
       fingers.push({bone,tip,near:root.distanceTo(mid),far:dist,reach:v.x*(h?-1:1),z:v.z});
     }
   }
   let samples=0,error=0;
   for(const name of targets){
     for(let n=6;n>0;n--){
       for(let h=0;h<2;h++)b.setFingers(h,name,1/n);
       b.skin();
       for(const f of fingers){
         const mid=joint(f.bone+1);
         error=Math.max(error,Math.abs(joint(f.bone).distanceTo(mid)-f.near),
           Math.abs(skin(f.tip).distanceTo(mid)-f.far));
       }
       samples++;
     }
   }
   return {id:p.model,samples,error,fingers};
 });
}"""


async def main():
    async with G(port=8579, q='manual&fast&norender&botinput&pr=.4',size=(480,240)) as g:
        rows=await g.ev(CHECK)
        assert len(rows)==20 and not g.err
        for row in rows:
            assert row['samples']==108 and row['error']<.00005,row
            for h in (0,1):
                thumb,index,middle,ring,little=row['fingers'][5*h:5*h+5]
                # Compare projections only in the flat pose. These bands
                # describe this character design, not a population norm.
                scale=middle['reach']
                assert .19<scale<.24
                assert .93<index['reach']/scale<.97
                assert .91<ring['reach']/scale<.96
                assert .78<little['reach']/scale<.84
                assert abs(index['reach']-ring['reach'])<.009
                assert thumb['z']>index['z']>middle['z']>ring['z']>little['z']
                assert thumb['reach']<little['reach']
                length=lambda f:f['near']+f['far']
                assert length(little)<min(length(index),length(ring))<length(middle)
                assert max(length(index),length(ring))<length(middle)
        print('Flat wrist-axis reach (mm), thumb to little finger',
              [round(f['reach']*1000,2) for f in rows[0]['fingers'][:5]])
        print(len(rows)*2,'hands,',sum(r['samples']*10 for r in rows),'finger samples,',
              round(max(r['error'] for r in rows)*1000,5),'mm max segment drift')


if __name__=='__main__':
    asyncio.run(main())
