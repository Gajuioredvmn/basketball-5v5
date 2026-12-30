// Audit the rest-space displacement that precedes skinning. Check the
// shipped triangles, including the two simplified match index buffers.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateRawSync} from 'node:zlib';
import {MeshoptDecoder} from 'meshoptimizer';
import {Vector3,Triangle} from 'three';
import {courtRig} from '../tools/athletes/packed-surfaces.mjs';
import {closerCourt} from '../src/court-lod.js';

import {B,smooth} from '../src/skel.js';
import {ARM_BUILD} from '../src/skin-light.js';

const file=readFileSync(new URL('../../assets/court.bin',import.meta.url));
const end=4+file.readUInt32LE(0),directory=JSON.parse(file.subarray(4,end));
const data=inflateRawSync(file.subarray(end));
await MeshoptDecoder.ready;
function decode([offset,size,count]){
  const index=new Uint32Array(count);
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer),count,4,data.subarray(offset,offset+size));
  return index;
}

const origin=new Vector3(),edge=new Vector3(),before=new Vector3(),after=new Vector3();
function normal(p,a,b,c,out){
  origin.fromArray(p,3*a);
  edge.fromArray(p,3*c).sub(origin);
  return out.fromArray(p,3*b).sub(origin).cross(edge);
}
function checkFaces(label,indices,base,posed,moved){
  let count=0;
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    if(!moved[a]&&!moved[b]&&!moved[c])continue;
    normal(base,a,b,c,before);
    normal(posed,a,b,c,after);
    assert(before.dot(after)>0,label+' folded triangle '+i/3);
    count++;
  }
  assert(count>0,label+' missing arm relief');
  return count;
}

// Cache the closest knit in bind space. Beyond 50 mm only a lower
// bound is needed. Subtracting the full normal offset is conservative.
function jerseyDistance(rig,P,index,scale){
  const [a,n]=Object.entries(rig.parts).find(([name])=>name.startsWith('Jersey'))[1];
  const v=i=>new Vector3().fromArray(P,index[i]*3),point=new Vector3(),hit=new Vector3();
  const faces=[],cache=new Float32Array(rig.n),limit=.05*scale;
  for(let j=3*a;j<3*(a+n);j+=3)faces.push(new Triangle(v(j),v(j+1),v(j+2)));
  const width=Math.max(...faces.map(t=>Math.max(Math.abs(t.a.x),Math.abs(t.b.x),Math.abs(t.c.x))));
  return i=>{
    if(cache[i])return cache[i];
    point.fromArray(P,i*3);
    let d=limit*limit;
    if(Math.abs(point.x)<width+limit)
      for(const t of faces)d=Math.min(d,t.closestPointToPoint(point,hit).distanceToSquared(point));
    return cache[i]=Math.sqrt(d)/scale;
  };
}

// From the elbow-relative coordinates onward the shader uses scalar
// arithmetic only. Evaluate that block so coefficient changes are tested
// without keeping a second copy of the model in JavaScript.
const source=readFileSync(new URL('../src/chars.js',import.meta.url),'utf8');
const body=source.match(/float armRelief\([^]*?(float lateral=[^]*?)\n}/)[1];
const relief=new Function('smoothstep','min','exp',
  'return (p,s,flex,lift,uArmBuild,shade=0)=>{'+body.replaceAll('float ','let ')+'}')(smooth,Math.min,Math.exp);

const totals=[0,0,0,0],profiles=new Set(),neutral={x:0,y:0,z:0,w:0};
let maximum=0,clearance=Infinity;
for(const id of Object.keys(ARM_BUILD)){
  const {rig,attrs,index}=await courtRig(id),scale=rig.H/2.14;
  const [court,upper,far]=directory[id].at.map(decode);
  const levels=[index,court,closerCourt(court,upper,index,attrs),far];
  const P=attrs.position.array,N=attrs.normal.array,C=attrs.aCl.array;
  const elbow=rig.jp[B.LForeArm],distance=jerseyDistance(rig,P,index,scale);
  const [x,y,z,w]=ARM_BUILD[id],profile={x,y,z,w};
  profiles.add(ARM_BUILD[id].join());
  const peaks=[];
  for(const [flex,lift] of [[0,0],[0,1],[1,0],[1,1],[.5,.5]]){
    const base=P.slice(),posed=P.slice(),moved=new Uint8Array(rig.n);
    const label=id+' bend='+flex+' lift='+lift;
    let cap=0,belly=0;
    for(let i=0;i<rig.n;i++){
      const weight=C[4*i+3]/255;
      if(weight<=.05||C[4*i]>=.4*255)continue;
      const p={x:(Math.abs(P[3*i])-elbow[0])/scale,y:P[3*i+1]/scale-1.414,z:(P[3*i+2]-elbow[2])/scale};
      const s=.35*p.x-.935*p.y-.05*p.z;
      const a=weight*relief(p,s,weight*flex,lift,neutral);
      const b=weight*relief(p,s,weight*flex,lift,profile);
      const delta=Math.abs(b-a);
      maximum=Math.max(maximum,delta);
      assert(delta<=.013001,label+' excess displacement at '+i);
      if(s<-.30||s>-.035||p.x-.35*s<-.012)assert(delta<.00005,label+' shoulder seam, hinge or armpit moved');
      if(s<-.21)cap=Math.max(cap,b);
      else if(s<-.08&&p.z>.04)belly=Math.max(belly,b);
      moved[i]=delta>1e-7;
      if(moved[i]){
        const length=Math.hypot(N[4*i],N[4*i+1],N[4*i+2])/127;
        clearance=Math.min(clearance,distance(i)-Math.abs(b)*length);
      }
      for(let j=0;j<3;j++){
        const n=scale*N[4*i+j]/127;
        base[3*i+j]+=a*n;
        posed[3*i+j]+=b*n;
      }
    }
    peaks.push({cap,belly});
    levels.forEach((t,i)=>totals[i]+=checkFaces(label+' LOD '+i,t,base,posed,moved));
  }
  assert(peaks[1].cap>peaks[0].cap+.001,id+' shoulder not engaging on lift');
  assert(peaks[2].belly>peaks[0].belly+.001,id+' biceps not engaging on bend');
}
assert(clearance>.02,'less than 20 mm of bind-space clearance to jersey');
assert.equal(profiles.size,Object.keys(ARM_BUILD).length,'missing or duplicate profile');
console.log(profiles.size,'arm profiles, affected faces by LOD',totals,'peak change',(maximum*1000).toFixed(2),'mm, jersey clearance at least',
  (clearance*1000).toFixed(1),'mm at 2.14 m');
