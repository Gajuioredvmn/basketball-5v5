// A rolled cuff should tilt with the shin bone, not droop on one side
// before skinning. Audit the original cross-sections independently by
// intersecting adjacent strips, including both open borders.
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {courtRig} from '../tools/athletes/packed-surfaces.mjs';
import {ARM_BUILD} from '../src/skin-light.js';
import {fitCalves} from '../src/calf-fit.js';

const ids=Object.keys(ARM_BUILD);
let sections=0, triangles=0, maxSpread=0;
const a=new Vector3(),b=new Vector3(),c=new Vector3(),normal=new Vector3(),tmp=new Vector3();
for(const id of ids){
  const {rig,attrs,index}=await courtRig(id);
  const P=attrs.position.array,N=attrs.normal.array;
  assert.equal(fitCalves(rig,attrs,index),0,id+' not fitted or not idempotent');
  let parts=0;
  for(const [name,[start,count]] of Object.entries(rig.parts)){
    const w=name.endsWith('ribbed sock')?32:name.endsWith('quadriceps + calf')?24:0;
    if(!w)continue;
    parts++;
    assert.equal(count,2*w*(w===24?14:17),id+' '+name+' ring count');
    const strips=[];
    for(let j=start*3;j<(start+count)*3;j+=6*w)
      strips.push(new Set(index.subarray(j,j+6*w)));
    for(let i=0;i<=strips.length;i++){
      const prev=strips[i-1],next=strips[i];
      const ring=!prev?[...next].filter(v=>!strips[1].has(v)):
        !next?[...prev].filter(v=>!strips[i-2].has(v)):[...prev].filter(v=>next.has(v));
      assert.equal(ring.length,w,id+' '+name);
      const y=ring.map(v=>P[3*v+1]);
      maxSpread=Math.max(maxSpread,Math.max(...y)-Math.min(...y));
      assert(maxSpread<.00025,id+' '+name+' row '+i+' lost its plane');
      sections++;
    }
    for(let j=start*3;j<(start+count)*3;j+=3){
      a.fromArray(P,index[j]*3);
      b.fromArray(P,index[j+1]*3).sub(a);
      c.fromArray(P,index[j+2]*3).sub(a);
      normal.set(0,0,0);
      for(let k=j;k<j+3;k++)normal.add(tmp.fromArray(N,index[k]*4));
      assert(b.cross(c).dot(normal)>0,id+' '+name+' inverted face '+j/3);
      triangles++;
    }
  }
  assert.equal(parts,4,id);
}
console.log(ids.length,'players',sections,'rings',triangles,'outward triangles, worst height spread',
  (maxSpread*1000).toFixed(2),'mm');
