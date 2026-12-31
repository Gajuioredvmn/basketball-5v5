// Check the packed on-court geometry as well as the joint limits. Run from source/.
import assert from 'node:assert/strict';
import {courtRig} from '../tools/athletes/packed-surfaces.mjs';
import {balanceGaze} from '../src/neck.js';
import {collarClearance} from '../src/shape.js';
import {B,qaxis,qmul,qinvmul,qrot} from '../src/skel.js';

const names=['c1','c2','k1','k2'];
for(let i=1;i<=8;i++)names.push('p'+i,'q'+i);
// Collapse UV duplicates by exact physical coordinates. Every edge in
// the neck band must have triangles on both sides, even on the far LOD.
function closed(id,indices,vertices){
  const edges=new Map();
  for(let i=0;i<indices.length;i+=3)for(let d=0;d<3;d++){
    const x=vertices[indices[i+d]],y=vertices[indices[i+(d+1)%3]];
    if(!x || !y || x===y)continue;
    const key=Math.min(x,y)*65536+Math.max(x,y);
    edges.set(key,(edges.get(key)||0)+1);
  }
  assert(edges.size>100,id+' missing neck');
  for(const uses of edges.values())assert(uses>1,id+' open edge');
}

// A prominent jaw on either side needs the same clearance. Growing
// the whole athlete in proportion must not increase the tilt.
const below=(scale,side,y)=>collarClearance(
  [side*.039*scale,y*scale,.079*scale, 0,1.76*scale,-.08*scale], [0,1], 2.14*scale).jaw;
const fit=below(1,1,1.855);
assert(fit>.03 && fit<=.14);
for(const k of [.82,.9,1])for(const side of [-1,1]){
  assert(Math.abs(below(k,side,1.855)-fit)<1e-7);
  assert.equal(below(k,side,1.88),0);
  assert(below(k,side,1.84)>=fit && below(k,side,1.84)<=.14);
}
assert.deepEqual(collarClearance([],[],2),{jaw:0,nape:0});
for(const s of [-1,1]){
  const r=collarClearance([s*.087,1.86,-.134],[0],2.14);
  assert.equal(r.jaw,0);
  assert(r.nape>.02 && r.nape<=.052);
}

let joins=0;
for(const id of names){
  const {attrs:a,rig:m,index,lowDetail}=await courtRig(id);
  const p=a.position.array,w=a.skinWeight.array,j=a.skinIndex.array;
  const cl=a.aCl.array,n=a.normal.array;
  const ring=new Map(),k=m.H/2.14;
  // Both UV islands must remain coincident when the head and chest
  // rotate independently. Include seams hidden under the hair.
  for(let i=0,t=0;i<p.length;i+=3,t+=4){
    if(p[i+1]/k<1.74 || p[i+1]/k>1.91 || cl[t]>64)continue;
    assert.equal(w[t]+w[t+1]+w[t+2]+w[t+3],255,id+' skin weights');
    for(let r=1;r<4;r++)assert(w[t+r-1] || !w[t+r],id+' zero inside weights');
    const key=p.subarray(i,i+3).join();
    const both=ring.get(key)??[];
    both.push(t);
    ring.set(key,both);
  }
  const vertices=new Uint32Array(m.n);
  let count=0,tag=0;
  for(const copies of ring.values()){
    const u=copies[0],y=p[3*(u/4)+1]/k;
    if(y>=1.80 && y<=1.88){
      tag++;
      for(const v of copies)vertices[v/4]=tag;
    }
    if(!copies.some(v=>cl[v]!==cl[u]))continue;
    for(const v of copies){
      for(const values of [w,j,n])assert.deepEqual(values.slice(u,u+4),values.slice(v,v+4),id+' discontinuous join');
      const ref=a.aPattern.array;
      assert.deepEqual(ref.slice(u,u+3),ref.slice(v,v+3),id+' different expression offsets');
      assert.equal(cl[v+1],cl[u+1],id+' material mask');
    }
    count++;
  }
  assert(count>=16,id+' missing shared neck ring');
  closed(id,index,vertices);
  closed(id,lowDetail(),vertices);
  joins+=count;
  for(const b of [B.UpperChest,B.Neck,B.Head])assert.deepEqual(m.bind[b],[0,0,0,1]);
}

const c=4*B.UpperChest,nk=4*B.Neck,h=4*B.Head;
const pose=new Float32Array(h+4),q=new Float32Array(16);
let cases=0;
for(const body of [-2.7,0,1.3])
for(const turn of [-1.48,-1.05,-.4,0,.4,1.05,1.48])
for(const lift of [-1,-.31,0,.31,1])
for(const tilt of [-.73,0,.73]){
  qaxis(pose,c,0,1,0,body);
  qaxis(q,0,0,1,0,turn);
  qaxis(q,4,1,0,0,-lift);
  qaxis(q,8,0,0,1,tilt);
  qmul(q,12,q,0,q,4);
  qmul(q,0,q,12,q,8);
  qmul(pose,h,pose,c,q,0);
  // Contradictory neck and head tracks are a worst case on landings.
  qaxis(pose,nk,0,1,0,body-turn*.6);
  balanceGaze(pose);
  for(const [a,b,limit] of [[c,nk,.81],[nk,h,.89],[c,h,1.45]]){
    qinvmul(q,0,pose,a,pose,b);
    assert(Math.abs(Math.hypot(...q.slice(0,4))-1)<1e-5);
    assert(Math.abs(q[3])>=Math.cos(limit*.5));
  }
  qrot(q,4,q,0,0,0,1);
  const yaw=Math.atan2(q[4],q[6]),pitch=Math.asin(q[5]);
  assert(Math.abs(yaw)<=1.2 && Math.abs(pitch)<=.74);
  assert(Math.abs(yaw)<1.10 || Math.abs(pitch)<.54);
  if(Math.abs(turn)<.8 && Math.abs(lift)<.4){
    assert(Math.abs(turn-yaw)<1e-5 && Math.abs(lift-pitch)<1e-5);
  }
  if(Math.abs(turn)>=1 && lift<0)assert(pitch>=-.271,'chin crosses the turned shoulder');
  cases++;
}
console.log(names.length,'players,',joins,'shared positions,',cases,'chest-relative poses passed');
