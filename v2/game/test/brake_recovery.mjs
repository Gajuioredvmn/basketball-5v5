// Stop between strides, turn during the last swing, then plant both feet.
// Use the actual roster's rig widths and the same solver as the match.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {B,NB,qlog,qmul} from '../src/skel.js';
import {shiftWeight,absorbContact} from '../src/body-motion.js';
import {ROSTER} from '../src/roster.js';

function stance(model,yaw){
  const k=model.H/2.14,cs=Math.cos(yaw),sn=Math.sin(yaw);
  const w=(model.jp[B.LFoot][0]-model.jp[B.RFoot][0])/2;
  const P=new Float32Array(3*NB),L=new Float32Array(4*NB);
  const feet=[B.LFoot,B.RFoot].map((j,h)=>{
    const x=(h?-1:1)*w,lx=x*cs,lz=-x*sn;
    P.set([lx,.12*k,lz,lx,.04*k,lz],3*j);
    return {lx,lz,lock:true};
  });
  return {b:{P,L,root:[0,1,0],c:{build:{parts:true},ankleY:.12*k,toeY:.04*k}},
    feet,k,a:{c0:true,c1:true},root:{yaw},goal:{vx:0,vz:0},t:0,airH:0,
    sim:{vx:0,vz:0,ax:0,az:0}};
}
const q=new Float64Array(12);
function tick(a,dt){
  const {L,root}=a.b;
  for(let i=0;i<L.length;i++)L[i]=+(i%4===3);
  root[0]=root[2]=0;root[1]=1;
  a.t+=dt;
  shiftWeight(a,dt);
  assert(L.every(Number.isFinite)&&root.every(Number.isFinite));
  qmul(q,0,L,4,L,8);qmul(q,0,q,0,L,12);
  qlog(q,4,q,0);
  qlog(q,8,L,4*B.Neck);
}
let cases=0,minShare=1,maxShare=0,minRoll=1,maxRoll=0;
const roster=ROSTER.flat();
for(const [i,[id]] of roster.entries()){
  const data=readFileSync(new URL('../../assets/'+('hjny'.includes(id[0])?'pro_':'')+id+'.bin',import.meta.url));
  const model=JSON.parse(data.subarray(24,24+data.readUInt32LE(20)));
  const yaw=-2.9+5.8*i/(roster.length-1);
  for(const hz of [30,60,90,120,144,165,240])for(const sign of [-1,1]){
    const a=stance(model,yaw),dt=1/hz;
    const dx=sign*Math.cos(yaw),dz=-sign*Math.sin(yaw);
    a.root.yaw+=.38*sign;
    for(const f of a.feet){f.lock=false;f.st={}}
    Object.assign(a.sim,{vx:dx*4,vz:dz*4,ax:-dx*11,az:-dz*11});
    for(let j=0;j<Math.round(.1*hz);j++)tick(a,dt);
    assert(a.load.pending>.9 && !a.load.brake);
    a.sim.vx=a.sim.vz=a.sim.ax=a.sim.az=0;
    a.root.yaw=yaw;
    for(let j=0;j<Math.round(.1*hz);j++)tick(a,dt);
    assert.equal(a.load.left,.5);
    for(const f of a.feet){f.lock=true;f.st=null}
    let share=0,roll=0;
    for(let j=0;j<Math.ceil(hz*.7);j++){
      tick(a,dt);
      share=Math.max(share,sign*(a.load.left-.5));
      // The head follows the ribcage with less lateral tilt.
      roll=Math.max(roll,-sign*q[6]);
      if(-sign*q[6]>.01)assert(sign*q[10]>.003 && Math.abs(q[10])<Math.abs(q[6]));
    }
    assert(share>.03 && share<.15 && roll>.012 && roll<.043,[id,hz,share,roll]);
    assert(Math.abs(a.load.left-.5)<.001 && Math.abs(q[6])<.0002);
    minShare=Math.min(share,minShare);maxShare=Math.max(share,maxShare);
    minRoll=Math.min(roll,minRoll);maxRoll=Math.max(roll,maxRoll);
    cases++;
  }
}
console.log(roster.length,'rigs,',cases,'plants. Added leading weight',minShare,maxShare,'peak radians',minRoll,maxRoll);

// Equal lateral checks have no net direction. The torso should still
// yield and recover, with planted feet and no arbitrary lateral shift.
const base={H:2.14,jp:{[B.LFoot]:[.18],[B.RFoot]:[-.18]}};
for(const hz of [30,60,90,120,144,165,240]){
  const dt=1/hz;
  for(const side of [-1,1]){
    const a=stance(base,0);
    for(const sign of [side,-side])absorbContact(a,{},sign,0,4,.65);
    let peak=0;
    for(let j=0;j<hz;j++){
      tick(a,dt);
      assert(a.feet.every(f=>f.lock) && a.b.root[0]===0 && a.b.root[2]===0);
      assert(Math.abs(q[6])<1e-6 && Math.abs(q[10])<1e-6);
      if(q[4]>peak){
        peak=q[4];
        assert(q[8]<0 && Math.abs(q[8])<peak);
      }
    }
    assert(peak>.034 && peak<.057 && !a.hit && Math.abs(q[4])<1e-6);
    // Reversing a dribble while the foot is planted must not mirror the
    // carried weight in one tick, even at high refresh rates.
    Object.assign(a.sim,{vx:side*4,ax:-side*12});
    for(let j=0;j<Math.ceil(hz*.18);j++)tick(a,dt);
    assert(side*a.load.carryX>.95);
    Object.assign(a.sim,{vx:-side*4,ax:-side*12});
    tick(a,dt);
    assert(side*a.load.carryX>.55 && side*(a.load.left-.5)>.11);
    a.fresh=true;
    tick(a,dt);
    assert(!a.load && !a.hit && q[4]===0 && q[6]===0 && q[10]===0);
  }
}
console.log('Two-sided contact, counter-tilt, dribble reversal and pose reset passed');
