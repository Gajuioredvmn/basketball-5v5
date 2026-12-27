// Compare complete and seam-deduplicated shoe samples under the same
// flexion, descent and tilt. Distinct weights at a seam must survive.
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {courtRig} from '../tools/athletes/packed-surfaces.mjs';
import {seatShoe,uniqueSoleSamples} from '../src/sole.js';
import {qexp,qrot} from '../src/skel.js';

const a=new Float32Array(4*12);
a[4]=a[16]=a[28]=a[40]=.5;
a[19]=.25;a[31]=.25;a[47]=-0;
assert.equal(uniqueSoleSamples(a).length,36);
const ids=readdirSync(new URL('../../assets/',import.meta.url)).filter(f=>/^pro_[ckqp]\d\.bin$/.test(f)).map(f=>f.slice(4,6)).concat('k2');
assert.equal(ids.length,20);
let all=0,unique=0,checks=0;
for(const id of ids){
  const {attrs,rig:m}=await courtRig(id);
  attrs.position.count=attrs.position.array.length/3;
  const jp=new Float32Array(m.jp.flat()),Ai=new Float32Array(m.bind.flat().map((x,i)=>i%4===3?x:-x));
  const c={build:m,geo0:{attributes:attrs},H:m.H,jp,Ai,ankleY:jp[49],toeY:jp[52]};
  const P=jp.slice(),D=new Float32Array(Ai.length);
  const body={P,D,c};
  const foot={motion:{toe:new Float32Array(4)},track:new Float32Array(5)};
  const full=[[],[]];
  // The packed mesh is unchanged. Reconstruct reference samples from each
  // vertex separately using the same double precision quaternion rotation.
  const p=attrs.position.array,j=attrs.skinIndex.array,w=attrs.skinWeight.array,tmp=new Float64Array(3);
  for(let v=0;v<p.length;v+=3){
    const u=v/3*4,h=+(j[u]>=20),f=h?20:16;
    if((j[u]!==f && j[u]!==f+1)||p[v+1]>.68*c.ankleY)continue;
    const row=new Float64Array(12),sum=w[u]+w[u+1]+w[u+2]+w[u+3];
    for(let i=u;i<u+4;i++){
      const b=j[i],t=w[i]/sum;
      if(!t||b<f-1||b>f+1)continue;
      qrot(tmp,0,Ai,b*4,...[0,1,2].map(k=>p[v+k]-jp[b*3+k]));
      const o=4*(b-f+1);
      for(let k=0;k<3;k++)row[o+k]+=t*tmp[k];
      row[o+3]+=t;
    }
    full[h].push(...row);
  }
  const original=full.map(x=>new Float32Array(x));
  for(let b=0;b<Ai.length;b+=4)D[b+3]=1;
  seatShoe(body,0,foot,0,1/60);
  const compact=c.soles;
  for(let h=0;h<2;h++){
    unique+=compact[h].length/12;all+=original[h].length/12;
    for(let i=0;i<120;i++){
      const f=h?20:16;
      for(let b=f-1;b<=f+1;b++){
        qexp(D,4*b,.8*Math.sin(i*.24+b),.7*Math.sin(i+b),.45*Math.cos(i*.17-b));
        P[b*3+1]=jp[b*3+1]+.097*Math.sin(i*.17)-.015;
      }
      foot.track[4]=Math.sin(i)*.035;
      const before=D.slice();
      c.soles=original;
      const lift=seatShoe(body,h,foot,.007,1/60),expected=D.slice(),toe=foot.motion.toe.slice();
      D.set(before);c.soles=compact;
      assert.equal(seatShoe(body,h,foot,.007,1/60),lift);
      assert.deepEqual(D,expected);assert.deepEqual(foot.motion.toe,toe);checks++;
    }
  }
}
assert(unique<all);
console.log({all,unique,checks});
