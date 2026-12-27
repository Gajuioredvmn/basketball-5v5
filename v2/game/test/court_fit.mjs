// Inspect all 20 real kits with both garment passes. Use a nontrivial yaw
// and opposing knee angles so a world-space bias cannot pass this test.
import assert from 'node:assert/strict';
import {courtRig} from '../tools/athletes/packed-surfaces.mjs';
import {courtFit,fitCourtBuffer} from '../src/court-fit.js';

const ids=['k1','k2','c1','c2'];
for(let j=1;j<=8;j++)ids.push('p'+j,'q'+j);
const M=new Float32Array(16*22);
for(let j=0;j<22;j++)M.set([0,0,-1,0,0,1,0,0,1,0,0,0,4,0,-8,1],j*16);
let changes=0,applied=0,longest=0;
for(const id of ids){
  const {attrs,rig,lowDetail}=await courtRig(id);
  const p=attrs.position.array,k=rig.H/2.14;
  const first=attrs.aCl.array.findIndex((x,i)=>i%4===0&&x===192)/4;
  const count=p.length/3-first,used=new Uint8Array(count);
  for(const i of lowDetail())if(i>=first)used[i-first]=1;
  const fit=courtFit({first,count,p,k},used);
  assert(fit.court>0 && fit.court<=fit.data.length);
  const pose=(coarse,left,right)=>{
    const out=new Int16Array(p.length);
    fitCourtBuffer(fit,coarse,M,left,right,out);
    assert(!out.subarray(0,3*first).some(Boolean),id+' body');
    return out;
  };
  const sparse=pose(true,1,0),dense=pose(false,1,0),other=pose(true,0,1);
  let left=0,right=0,shoulders=0;
  for(let v=first;v<p.length/3;v++){
    const i=3*v;
    if(!used[v-first]){
      assert(!sparse[i]&&!sparse[i+1]&&!sparse[i+2]);
      continue;
    }
    for(let j=i;j<i+3;j++)assert.equal(sparse[j],dense[j],id+' LOD transition');
    const gap=Math.hypot(sparse[i],sparse[i+1],sparse[i+2])/(32767*k);
    assert(gap<.029,id+' excessive allowance');
    if(gap)applied++;
    longest=Math.max(longest,gap);
    if(p[i+1]/k>1.7 && sparse[i+1]>0)shoulders++;
    const delta=sparse[i+1]-other[i+1];
    if(!delta)continue;
    assert(p[i+1]/k<.95 && p[i+2]/k<0 && p[i]*delta>0,id+' cuff side');
    changes++;
    if(delta>0)left++;else right++;
  }
  assert(left&&right&&shoulders,id+' missing binding');
}
console.log(ids.length,'uniforms,',applied,'vertices,',changes,'independent cuff folds, max',longest*1000,'mm');
