import assert from 'node:assert/strict';
import {kitGap} from '../src/court-contact.js';
import {clearCuffs} from "../src/body-motion.js";

// Put a hand on the outside of one thigh. The palm clears the leg itself,
// but the hanging panel sweeps across it during the stride.
function actor(k, x, act) {
  const P=new Float64Array(44*3);
  for(let j=0;j<P.length;j+=3)P[j]=x;
  return {k,an:{act},body:{P}};
}

let checks=0;
for(const hand of [9,13])for(const hip of [14,18]){
  for(const [ka,kb] of [[1,1],[1.8/2.14,2.1/2.14],[2.13/2.14,1.85/2.14]]){
    for(const [act,width] of [[null,.042],[{handleMove:true},.052],[{gw:1},.062]]){
      const a=actor(ka,2,act),b=actor(kb,-2,act),out={};
      const contact=.069*ka+.17*kb+width*Math.max(ka,kb);
      b.body.P.set([0,.22,0,0,-.22,0],hip*3);
      for(const offset of [-.011,.003]){
        for(const i of [hand,hand===9?29:39])a.body.P[i*3]=contact+offset;
        for(const reverse of [false,true]){
          const gap=reverse?kitGap(b,a,out,-1,0):kitGap(a,b,out,1,0);
          assert.ok(Math.abs(gap-Math.max(0,-offset))<1e-8);
          if(gap)assert.ok((reverse?-1:1)*out.x>.99);
          checks++;
        }
      }
    }
  }
}
console.log('Passed',checks,'low-hand contacts and clearances');

// Taipei 20 after contact in the short approach of crowd_contact.py.
// Keep both endpoints fixed to isolate the final knee swivel.
for(const k of [.84,.91,1]){
  const P=new Float64Array(44*3),D=new Float64Array(44*4);
  P.set([-.213,.958,.151, -.125,.516,.150, -.015,.206,.426, -.018,.045,.364,
         -.006,.955,.160, -.067,.511,.109, -.129,.245,.459, -.139,.099,.355]
         .map(v=>v*k/.91),42);
  for(let j=0;j<44;j++)D[4*j+3]=1;
  const pose=P.slice();
  const dist=(p,i,j)=>Math.hypot(p[i]-p[j],p[i+1]-p[j+1],p[i+2]-p[j+2]);
  clearCuffs({P,D,c:{H:2.14*k,jp:pose}},[{lock:true},{lock:true}],1/60);
  assert.ok(dist(P,45,57)>.134*k);
  for(const i of [42,54]){
    assert.deepEqual(P.slice(i,i+3),pose.slice(i,i+3));
    assert.deepEqual(P.slice(i+6,i+12),pose.slice(i+6,i+12));
    for(const j of [i,i+3])assert.ok(Math.abs(dist(P,j,j+3)-dist(pose,j,j+3))<1e-7);
  }
}
console.log('Knee clearance preserved thigh and shin lengths, hips and soles');
