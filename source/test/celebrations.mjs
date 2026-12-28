import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {POSE_COUNT,celebration,nextCelebration,signAt,articulate,shapeHand,accentHands} from '../src/expression-motion.js';

const m=readFileSync(new URL('../../assets/mo.bin',import.meta.url));
const clips=new Map(JSON.parse(m.subarray(4,4+m.readUInt32LE(0))).clips.map(c=>[c.n,c]));
assert.equal(POSE_COUNT,15000);
const identities=new Set(),used=new Set(),p={team:0,num:3,uid:3};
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

// Shoulder-relative gestures stay mirrored and release both hands when
// catching interrupts the second beat, even with the overlay still playing.
for(const hz of [30,60,120,144,240])for(const h of [0,1]){
  for(const point of [true,false]){
    const v=celebration(1100+(point?1:4)*(h?1:10)),o={variant:v,w:1,c:{s:0,l:61}};
    const P=new Float32Array(42);
    P.set([.2,1.5,0],21);P.set([-.2,1.5,0],33);
    const poses=[],a={body:{P},an:{},bl:{},reach:[],k:1,aA:.32,aB:.31,
      palmTo(side,x,y,z,nx,ny,nz,w){if(side===h)poses.push([x,y,z,w]);}};
    for(let i=0;i<=2*hz;i++){
      o.f=i*30/hz;
      accentHands(a,o);
    }
    assert(poses.length>.8*hz && poses.every(p=>p.every(Number.isFinite)&&p[3]<=1));
    if(point){
      let peaks=0;
      for(let i=1;i<poses.length;i++)if(poses[i-1][2]<.56 && poses[i][2]>=.56)peaks++;
      assert.equal(peaks,2);
      assert.equal(signAt(v,v.peak+.11,h),'grip');
      assert.equal(signAt(v,v.peak+.24,h),'point');
    }else{
      assert.equal(signAt(v,v.peak-.17,h),'fist');
      assert.equal(signAt(v,v.peak,h),'thumb');
      assert((poses.at(-1)[0]-poses[0][0])*(h?-1:1)>.35);
    }
    const n=poses.length;
    o.f=v.peak*60;a.bl.on=true;accentHands(a,o);
    a.bl.on=false;a.reach[h^1]={};accentHands(a,o);
    assert.equal(poses.length,n);
  }
}
