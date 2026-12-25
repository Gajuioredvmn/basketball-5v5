import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {POSE_COUNT,celebration,nextCelebration,signAt,articulate,shapeHand} from '../src/expression-motion.js';

const m=readFileSync(new URL('../../assets/mo.bin',import.meta.url));
const clips=new Map(JSON.parse(m.subarray(4,4+m.readUInt32LE(0))).clips.map(c=>[c.n,c]));
assert.equal(POSE_COUNT,10000);
const identities=new Set(),used=new Set(),p={team:0,num:3};
for(let i=0;i<POSE_COUNT;i++){
  const v=celebration(i),c=clips.get(v.clip);
  assert(c?.l>2,v.clip);
  assert.equal(v.id,i);
  assert.equal(signAt(v,v.peak,0),v.left);
  assert.equal(signAt(v,v.peak,1),v.right);
  const L=new Float32Array(14*4);
  for(let j=3;j<L.length;j+=4)L[j]=1;
  const anim={b:{L,c:{name:'p1',build:{parts:{}}}},ov:{variant:v,c,f:c.s+v.peak*(c.l-1),w:1}};
  articulate(anim,1/60);
  for(let j=0;j<L.length;j+=4)assert(Math.abs(Math.hypot(...L.subarray(j,j+4))-1)<1e-5);
  // Compare the clip actually sampled, limb rotations and both gestures.
  identities.add([c.s,...L.map(x=>Math.round(x*10000)),v.left,v.right].join('/'));
  used.add(nextCelebration(p).id);
}
assert.equal(identities.size,POSE_COUNT);
assert.equal(used.size,POSE_COUNT);
assert.equal(celebration(-1).id,POSE_COUNT-1);
assert.equal(celebration(POSE_COUNT).id,0);
const hands=new Set();
for(const name of ['p1','k1','q8','c2']){
  const body={c:{name,build:{parts:{}}},L:new Float32Array(56),P:new Float32Array(66),
    fp:[new Float32Array(16),new Float32Array(16)],setFingers(h){this.fp[h].fill(0)}};
  const actor={an:{b:body,sim:{vx:0,vz:0}},body,fp:[],rw:[0,0],last:[[],[]]};
  for(let i=0;i<60;i++){
    articulate(actor.an,1/60);
    for(let h=0;h<2;h++)shapeHand(actor,h,1/60);
  }
  for(const f of body.fp){
    assert(f.every(Number.isFinite));
    assert(f[7]>f[4] && f[11]>f[8]);
    hands.add(f.join('/'));
  }
}
assert.equal(hands.size,8);
console.log(identities.size,'combinations, full cycle, idle hands OK');
