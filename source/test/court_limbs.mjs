// Check the actual match index buffers after court_lod.py --make.
// A long edge across the forearm or shin can hide a joint's bend.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateRawSync} from 'node:zlib';
import {MeshoptDecoder} from 'meshoptimizer';
import {courtRig} from '../tools/athletes/packed-surfaces.mjs';

const file=readFileSync(new URL('../../assets/court.bin',import.meta.url));
const end=4+file.readUInt32LE(0),dir=JSON.parse(file.subarray(4,end));
const data=inflateRawSync(file.subarray(end));
const ids=['k1','k2','c1','c2'];
for(let i=1;i<=8;i++)ids.push('p'+i,'q'+i);
const total=[0,0,0];
await MeshoptDecoder.ready;
for(const id of ids){
  const {attrs,rig}=await courtRig(id);
  const [offset,size,count]=dir[id].at[0];
  const court=new Uint32Array(count);
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(court.buffer),count,4,data.subarray(offset,offset+size));
  assert(count%3===0&&count<=7200*3,id+' triangle count');
  const C=attrs.aCl.array,J=attrs.skinIndex.array,P=attrs.position.array;
  const group=i=>{
    const t=C[4*i],b=J[4*i];
    if(t===64&&C[4*i+3]>128)return 0;
    if(t===64&&(b===14||b===15||b===18||b===19))return 1;
    if(t===124&&(b===15||b===19))return 2;
    return -1;
  };
  const seen=new Set(),edges=[[],[],[]],head=new Set(),neck=new Set();
  for(let t=0;t<count;t+=3){
    for(let j=0;j<3;j++){
      const i=court[t+j],k=court[t+(j+1)%3];
      assert(i<rig.n,id+' bad index');
      // Corresponding UV copies must meet at the same spatial vertex.
      if(C[4*i]===0)head.add(P.subarray(3*i,3*i+3).join(','));
      if(C[4*i]===64&&C[4*i+1])neck.add(P.subarray(3*i,3*i+3).join(','));
      const g=group(i);
      if(g<0||g!==group(k))continue;
      const pair=Math.min(i,k)*rig.n+Math.max(i,k);
      if(seen.has(pair))continue;
      seen.add(pair);
      edges[g].push(Math.hypot(P[3*i]-P[3*k],P[3*i+1]-P[3*k+1],P[3*i+2]-P[3*k+2]));
    }
  }
  assert(neck.size&&[...neck].every(p=>head.has(p)),id+' neck gap');
  for(let g=0;g<3;g++){
    const n=edges[g].filter(length=>length>.10).length;
    assert(edges[g].length>0&&n<=[36,20,5][g],id+' long edges '+g+' '+n);
    total[g]+=n;
  }
}
console.log(ids.length,'players, edges over 100 mm (arm, leg, ankle)',total);
