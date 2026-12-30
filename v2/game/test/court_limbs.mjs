// Check the actual match index buffers after court_lod.py --make.
// A long edge across the forearm or shin can hide a joint's bend.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateRawSync} from 'node:zlib';
import {Triangle,Vector3} from 'three';
import {MeshoptDecoder} from 'meshoptimizer';
import {courtRig} from '../tools/athletes/packed-surfaces.mjs';
import {closerCourt} from '../src/court-lod.js';
import {ARM_BUILD} from '../src/skin-light.js';

// Approximate a deep catch with identical joint rotations on the
// studio and court vertices. Include the twist helpers in the lower
// arm so that a chord across a flexing elbow contributes to the error.
// The two joints fold in opposite directions. For the knee compare
// every leg vertex because the exposed shin has just one influence.
function bentJointError(attrs,rig,court,knee=false){
  const P=attrs.position.array,C=attrs.aCl.array,J=attrs.skinIndex.array,W=attrs.skinWeight.array;
  const points=[],blend=[],faces=[],target=new Vector3();
  for(let i=0;i<rig.n;i++){
    const a=J[4*i],b=J[4*i+1];
    if(C[4*i]!==64 || knee!==(a>=14&&a<=19))continue;
    const v=points[i]=new Vector3().fromArray(P,3*i);
    const lo=(knee?15:8)+(v.x>0?0:4),tw=v.x>0?22:23;
    let w=0;
    for(let j=4*i;j<4*i+4;j++){
      if(J[j]===lo || (!knee && (J[j]===lo+1 || J[j]===tw)))w+=W[j]/255;
    }
    const y=v.y-rig.jp[lo][1],z=v.z-rig.jp[lo][2],sign=knee?1:-1;
    v.y+=(-sign*z-y)*w;
    v.z+=(sign*y-z)*w;
    if(knee||(a===lo&&b===lo-1)||(b===lo&&a===lo-1))blend.push(v);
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
const ids=Object.keys(ARM_BUILD);
function decode([offset,size,count]){
  const a=new Uint32Array(count);
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(a.buffer),count,4,data.subarray(offset,offset+size));
  return a;
}
const total=[0,0,0], worst=[[0,0,0],[0,0,0]], elbows=[[],[]];
const maxFaces=[0,0];
let maxPit=0,maxCuff=0,maxKnee=0;
await MeshoptDecoder.ready;
for(const id of ids){
  const {attrs,rig,index}=await courtRig(id);
  assert.equal(dir[id].at.length,3,id+' missing close match cut');
  const [base,upper]=dir[id].at.map(decode);
  const close=closerCourt(base,upper,index,attrs);
  checkTrim(id+' studio',rig,attrs,index,true);
  checkTrim(id+' court',rig,attrs,base,false);
  checkTrim(id+' near',rig,attrs,close,false);
  const angles=check(id,base,0,attrs,rig);
  const near=check(id+' near',close,1,attrs,rig);
  for(const k of [0,1])
    assert(near[k]<angles[k]*.87,id+' missing silhouette improvement '+k);
}
function check(id,court,focus,attrs,rig){
  const count=court.length,limit=focus?12000:7200;
  assert(count%3===0&&count<=limit*3,id+' triangle count');
  maxFaces[focus]=Math.max(maxFaces[focus],count/3);
  if(!focus){
    const err=bentJointError(attrs,rig,court,true);
    assert(err<2.25,id+' bent knee drift '+err+' mm');
    maxKnee=Math.max(maxKnee,err);
  }
  const rms=bentJointError(attrs,rig,court);
  assert(rms<(focus ? .92 : 1.7),id+' bent elbow drift '+rms+' mm');
  elbows[focus].push(rms);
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
    worst[focus][g]=Math.max(worst[focus][g],p95);
    assert(p95<=(focus?[35,21,48]:[49,35,48])[g],id+' angular gap '+g+' '+p95);
  }
  for(let g=0;g<3;g++){
    const n=edges[g].filter(length=>length>.10).length;
    assert(edges[g].length>0&&n===0,id+' long edges '+g+' '+n);
    total[g]+=n;
  }
  return angles.map(a=>a[Math.floor(.95*a.length)]);
}
console.log(ids.length,'players, edges over 100 mm (arm, leg, ankle)',total);
for(const i of [0,1]){
  console.log(i?'Near':'Court','largest triangle count',maxFaces[i],
    '95th percentile normal gaps (arm, shin, sock) in degrees',worst[i].map(x=>x.toFixed(1)),
    'worst bent elbow RMS error in mm',Math.max(...elbows[i]).toFixed(2));
}
console.log('Worst bent knee RMS error in mm',maxKnee.toFixed(2));
console.log('Largest binding turn and worst 95th percentile cuff turn in degrees',maxPit.toFixed(1),maxCuff.toFixed(1));

// The outer binding is shared by the studio, near and match cuts.
// Decimation may retain the ends and lose the bottom of the curve.
function checkTrim(id,rig,attrs,idx,full){
  const {n}=rig,scale=rig.H/2.14,P=attrs.position.array,C=attrs.aCl.array;
  const edge=new Set();
  for(let f=0;f<idx.length;f+=3){
    if(C[idx[f]*4]!==192)continue;
    for(let j=0;j<3;j++){
      const a=idx[f+j],b=idx[f+(j+1)%3];
      if(!edge.delete(b*n+a))edge.add(a*n+b);
    }
  }
  const next=new Map(),prev=new Map();
  for(const e of edge){
    const i=Math.floor(e/n),j=e%n;
    next.set(i,j);prev.set(j,i);
  }
  const found=[0,0],cuffs=[];
  const point=i=>new Vector3().fromArray(P,3*i);
  for(const [i,j] of next){
    const v=point(i);
    if(full && v.y<.85*scale){
      const u=point(prev.get(i)),w=point(j);
      cuffs.push(u.sub(v).negate().angleTo(w.sub(v))*180/Math.PI);
    }
    if(Math.abs(v.x)<.151*scale||v.y<1.485*scale||v.y>1.598*scale)continue;
    const bend=m=>Math.atan2(P[3*m+1]-v.y,Math.abs(P[3*m+2]-v.z));
    const a=Math.abs(bend(prev.get(i))+bend(j))*180/Math.PI;
    assert(a<30,id+' sharp armhole '+a);
    found[+(v.x>0)]++;
    maxPit=Math.max(maxPit,a);
  }
  for(const width of tapeWidth(rig,attrs,idx))
    assert(width>=5 && width<=10,id+' lower binding width '+width+' mm');
  assert(found.every(n=>n>=3),id+' missing armhole');
  if(full){
    cuffs.sort((a,b)=>a-b);
    assert.equal(cuffs.length,80,id+' cuff length');
    const p95=cuffs[Math.floor(cuffs.length*.95)];
    assert(p95<58,id+' sharp cuff '+p95);
    maxCuff=Math.max(maxCuff,p95);
  }
}

// vPit selects the team trim at 0.5. Trace that isocontour across
// the middle of the U. A smooth open edge can still have a sharp
// triangular colour spike if the two lower stitches are farther apart.
function tapeWidth(rig,attrs,idx) {
  const scale=rig.H/2.14,P=attrs.position.array,C=attrs.aCl.array;
  const width=[0,0],y0=1.5598,z0=-.0375;
  for(let f=0;f<idx.length;f+=3){
    const i=idx[f];
    if(C[4*i]!==192 || Math.abs(P[i*3+1]/scale-y0)>.2 ||
       Math.abs(P[i*3])<.11*scale)continue;
    let last;
    for(let j=0;j<3;j++){
      const a=idx[f+j],b=idx[f+(j+1)%3],u=C[4*a+1],v=C[4*b+1];
      if((u<128)===(v<128))continue;
      const t=(127.5-u)/(v-u);
      const y=(P[3*a+1]*(1-t)+P[3*b+1]*t)/scale;
      const z=(P[3*a+2]*(1-t)+P[3*b+2]*t)/scale-z0;
      if(last && z*last.z<=0 && z!==last.z){
        const w=y0-(last.y*z-y*last.z)/(z-last.z),side=+(P[i*3]>0);
        if(w>0 && w<.04)width[side]=Math.max(width[side],w*1000);
      }
      last={y,z};
    }
  }
  return width;
}
