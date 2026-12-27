// The cheap clothing bounds must not lose a palm outside the elbow/wrist
// interval, an approaching defender, or one of two simultaneous contacts.
import assert from 'node:assert/strict';
import {yieldArm} from '../src/court-contact.js';

function player(h,sign){
  const P=new Float32Array(132),e=h?36:24;
  P.set([0,.2,0, 0,0,0, 0,0,sign*.32],e-3);
  return {body:{P},k:1,an:{sim:{vx:0,vz:0}},last:[[],[]],
    armIK(...args){this.out=args}};
}
function defender(x,z){
  // All of the jersey is beyond the wrist. Only its nearest edge
  // can enter the collision radius of a fingertip.
  const P=new Float32Array(132);
  for(let i=0;i<P.length;i+=3)P.set([x,0,z],i);
  return {body:{P},k:1,an:{sim:{vx:0,vz:0}}};
}
for(const h of [0,1])for(const sign of [-1,1])for(const hz of [30,60,90,120,144,165,240]){
  const p=player(h,sign),dt=1/hz;
  const q=defender(0,sign*.75);
  p.near=[q];
  yieldArm(p,h,dt);
  assert.equal(p.out[0],h);
  assert(p.av[h][2]*sign<0 && Math.hypot(...p.av[h])<=2.6*dt+1e-7);
  const first=p.av[h][2];
  p.near=[];
  yieldArm(p,h,dt);
  assert(Math.abs(p.av[h][2])<Math.abs(first) && first*p.av[h][2]>0);
  for(let i=0;i<hz;i++)yieldArm(p,h,dt);
  assert(Math.hypot(...p.av[h])<1e-6);
  const moving=player(h,sign);
  moving.near=[defender(0,sign*.91)];
  yieldArm(moving,h,dt);
  assert.equal(moving.out,undefined);
  moving.an.sim.vz=sign*4;
  yieldArm(moving,h,dt);
  assert(moving.av[h][2]*sign<0);
  // Once a hand is carrying the ball or hanging from the rim it is locked.
  moving.out=null;moving.rim={};
  yieldArm(moving,h,dt);
  assert(!moving.out && !Math.hypot(...moving.av[h]));
  moving.rim=null;moving.last[h][6]=1;
  yieldArm(moving,h,dt);
  assert(!moving.out && !Math.hypot(...moving.av[h]));

  const crowd=player(h,sign);
  crowd.near=[-.18,.18].map(x=>({
    ...defender(x,sign*2),beforeContact:defender(x,sign*.49).body.P
  }));
  yieldArm(crowd,h,dt);
  assert(Math.abs(crowd.av[h][0])<1e-7 && crowd.av[h][1]>0,'tuck toward shoulder');
}
console.log('Both arms, both directions and seven rates passed palm, approach, release, lock and crowd checks');
