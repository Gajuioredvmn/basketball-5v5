// Controlled contact histories, independent of AI and collision iteration order.
import assert from 'node:assert/strict';
import {Animator} from '../src/animator.js';
import {absorbContact,shiftWeight,startLanding} from '../src/body-motion.js';
import {B} from '../src/skel.js';

function stance(){
  const P=new Float64Array(66),L=new Float64Array(88);
  P[B.LFoot*3]=.16;P[B.RFoot*3]=-.16;
  return {b:{c:{build:{parts:true},ankleY:.12,toeY:.04},P,L,root:[0,1,0]},
    t:0,k:1,airH:0,root:{yaw:0},sim:{vx:0,vz:0,ax:0,az:0},a:{c0:true,c1:true},
    feet:[{lock:true,lx:.16,lz:0},{lock:true,lx:-.16,lz:0}]};
}
function sample(a,dt){
  a.t+=dt;
  a.b.root=[0,1,0];
  for(let i=0;i<88;i++)a.b.L[i]=+(i%4===3);
  shiftWeight(a,dt);
  assert.ok(a.b.L.every(Number.isFinite));
}

// A stationary jump shot can complete on its first landing tick.
{
  const a=Object.assign(stance(),{pvOn:true,pvH:1,vx:0,vz:0});
  a.feet[0].track=a.feet[1].track=true;
  startLanding(a,2);
  assert.equal(a.pvOn,false);
  assert.equal(a.pvH,-1);
  sample(a,1/60);
  assert.ok(a.landing.foot>=0 && a.landing.hold>0);
}
// Compare the same physical instant after a drop at six refresh rates.
let reference;
for(const hz of [30,60,90,120,144,240]){
  const drop={k:1,impV:-2,imp:0};
  for(let i=0;i<hz/2;i++)Animator.prototype.sinkY.call(drop,1/hz);
  assert.ok(Math.abs(drop.imp)>.001);
  reference??={...drop};
  assert.ok(Math.abs(drop.imp-reference.imp)<1e-12);
  assert.ok(Math.abs(drop.impV-reference.impV)<1e-12);
  drop.pin={};
  assert.equal(Animator.prototype.sinkY.call(drop,1/hz),0);
  assert.equal(drop.impV,0);
  for(const direction of [-1,1]){
    const a=stance(),other={},dt=1/hz;
    const near=direction===1?0:1;
    absorbContact(a,other,direction,0,.3,.5);
    assert.ok(!a.hit);
    let peak=0,at=0;
    for(let i=0;i<hz;i++){
      absorbContact(a,other,direction,0,5,.6);
      sample(a,dt);
      const value=direction*(a.hit?.x||0);
      if(value>peak){peak=value;at=a.t;}
      assert.equal(a.feet[1-near].lock,true);
    }
    assert.ok(peak>.78 && peak<.93 && at>=.065 && at<.11,[peak,at]);
    assert.ok(direction*a.feet[near].st.catchX>0);
    assert.equal(a.hit,null,'resting contact produced another impulse');
    assert.ok(Math.abs(a.b.root[0])<.001 && Math.abs(a.b.root[1]-1)<.001);
  }
}
const other={};
for(const flags of [{pvOn:true},{act:{air:true}},{pin:{}},{fall:{}}]){
  const a=Object.assign(stance(),flags);
  absorbContact(a,other,0,-1,6,1);
  for(let i=0;i<8;i++)sample(a,1/60);
  assert.ok(a.feet.every(f=>f.lock));
}
for(const direction of [-1,1]){
  const a=stance();
  a.sim.vx=direction*4;a.sim.ax=-direction*10;
  for(let i=0;i<9;i++)sample(a,1/60);
  assert.ok(a.b.root[1]<.95 && (a.load.left-.5)*direction>.18);
  a.sim.vx=a.sim.ax=0;
  a.act={ev:{off:15},gatherVelocity:{x:direction*4,z:0}};
  for(a.f=0;a.f<15;a.f++)sample(a,1/60);
  a.act.air=true;
  for(;a.f<24;a.f++)sample(a,1/60);
  assert.ok(a.load.brake<.01 && Math.abs(a.load.left-.5)<.01);
}
// Release in mid-stride. The stop must wait for the foot to land.
{
  const a=stance();
  a.goal={vx:0,vz:0};
  for(const f of a.feet){f.lock=false;f.st={};}
  a.sim.vx=4;a.sim.ax=-11;
  for(let i=0;i<6;i++)sample(a,1/60);
  a.sim.vx=a.sim.ax=0;
  for(let i=0;i<9;i++)sample(a,1/60);
  assert.equal(a.load.brake,0);
  a.feet[1].st=null;a.feet[1].lock=true;
  for(let i=0;i<5;i++)sample(a,1/60);
  assert.ok(a.load.brake>.15 && a.load.left<.5);
}
console.log('Support, mirrored hits, recovery, pivots and airborne contacts passed at 30–240 Hz');
