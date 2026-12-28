// Check the actual match index buffers after court_lod.py --make.
// A long edge across the forearm or shin can hide a joint's bend.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateRawSync} from 'node:zlib';
import {Triangle,Vector3} from 'three';
import {MeshoptDecoder} from 'meshoptimizer';
import {courtRig} from '../tools/athletes/packed-surfaces.mjs';

// Approximate a deep catch with identical joint rotations on the
// studio and court vertices. Include the twist helpers in the lower
// arm so that a chord across a flexing elbow contributes to the error.
function bentElbowError(attrs,rig,court){
  const P=attrs.position.array,C=attrs.aCl.array,J=attrs.skinIndex.array,W=attrs.skinWeight.array;
  const points=[],blend=[],faces=[],target=new Vector3();
  for(let i=0;i<rig.n;i++){
    if(C[4*i]!==64)continue;
    const v=points[i]=new Vector3().fromArray(P,3*i);
    const lo=v.x>0?8:12,tw=v.x>0?22:23;
    let w=0;
    for(let j=4*i;j<4*i+4;j++)if(J[j]===lo||J[j]===lo+1||J[j]===tw)w+=W[j]/255;
    const y=v.y-rig.jp[lo][1],z=v.z-rig.jp[lo][2];
    v.y+=(z-y)*w;
    v.z-=(y+z)*w;
    const a=J[4*i],b=J[4*i+1];
    if((a===lo&&b===lo-1)||(b===lo&&a===lo-1))blend.push(v);
  }
  for(let j=0;j<court.length;j+=3){
    const a=points[court[j]],b=points[court[j+1]],c=points[court[j+2]];
    if(a&&b&&c)faces.push(new Triangle(a,b,c));
  }
  let sum=0;
  for(const v of blend){
    let d=Infinity;
    for(const t of faces){
      if(t.a.x*v.x<=0)continue;
      d=Math.min(d,t.closestPointToPoint(v,target).distanceToSquared(v));
      if(d===0)break;
    }
    sum+=d;
  }
  return 1000*Math.sqrt(sum/blend.length);
}

const file=readFileSync(new URL('../../assets/court.bin',import.meta.url));
const end=4+file.readUInt32LE(0),dir=JSON.parse(file.subarray(4,end));
const data=inflateRawSync(file.subarray(end));
const ids=['k1','k2','c1','c2'];
for(let i=1;i<=8;i++)ids.push('p'+i,'q'+i);
const total=[0,0,0], worst=[0,0,0], elbows=[];
await MeshoptDecoder.ready;
for(const id of ids){
  const {attrs,rig}=await courtRig(id);
  const [offset,size,count]=dir[id].at[0];
  const court=new Uint32Array(count);
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(court.buffer),count,4,data.subarray(offset,offset+size));
  assert(count%3===0&&count<=7200*3,id+' triangle count');
  const rms=bentElbowError(attrs,rig,court);
  assert(rms<1.7,id+' bent elbow drift '+rms+' mm');
  elbows.push(rms);
  const C=attrs.aCl.array,J=attrs.skinIndex.array,P=attrs.position.array;
  const group=i=>{
    const t=C[4*i],b=J[4*i];
    if(t===64&&C[4*i+3]>128)return 0;
    if(t===64&&(b===14||b===15||b===18||b===19))return 1;
    if(t===124&&(b===15||b===19))return 2;
    return -1;
  };
  const angles=[[],[],[]],N=attrs.normal.array;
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
      // Short edges can still flatten an elbow, knee or cuff if they
      // bridge a large arc. Compare the packed studio endpoint normals.
      const dot=N[4*i]*N[4*k]+N[4*i+1]*N[4*k+1]+N[4*i+2]*N[4*k+2];
      angles[g].push(Math.acos(Math.max(-1,Math.min(1,dot/(127*127))))*180/Math.PI);
      edges[g].push(Math.hypot(P[3*i]-P[3*k],P[3*i+1]-P[3*k+1],P[3*i+2]-P[3*k+2]));
    }
  }
  assert(neck.size&&[...neck].every(p=>head.has(p)),id+' neck gap');
  for(let g=0;g<3;g++){
    const sorted=angles[g].sort((a,b)=>a-b),p95=sorted[Math.floor(sorted.length*.95)];
    if(g===0)assert(sorted.at(-1)<90,id+' sharp arm edge '+sorted.at(-1));
    worst[g]=Math.max(worst[g],p95);
    assert(p95<=[49,40,48][g],id+' angular gap '+g+' '+p95);
  }
  for(let g=0;g<3;g++){
    const n=edges[g].filter(length=>length>.10).length;
    assert(edges[g].length>0&&n===0,id+' long edges '+g+' '+n);
    total[g]+=n;
  }
}
console.log(ids.length,'players, edges over 100 mm (arm, leg, ankle)',total);
console.log('Largest per-player 95th percentile normal gaps (arm, shin, sock) in degrees',worst.map(x=>x.toFixed(1)));
console.log('Worst bent elbow RMS error in mm', Math.max(...elbows).toFixed(2));
