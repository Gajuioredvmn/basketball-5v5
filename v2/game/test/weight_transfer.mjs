// Controlled contact histories, independent of AI and collision iteration order.
import assert from 'node:assert/strict';
import {Animator} from '../src/animator.js';
import {absorbContact,shiftWeight,startLanding,braceLeg,legState,gatherBase} from '../src/body-motion.js';
import {B,qaxis,qmul,qrot,wrap} from '../src/skel.js';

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
// Untagged spin landings. The track velocity is already expressed per
// reference step. A descending foot can prepare before the next sample,
// but a foot already within reach has priority, even when trailing.
for(const hz of [30,60,90,120,144,165,240]){
  for(const side of [0,1])for(const other of [.058,.09]){
    const a=Object.assign(stance(),{vx:side?-3:3,vz:0});
    a.a.c0=a.a.c1=false;
    for(const h of [0,1]){
      const i=3*(h?B.RFoot:B.LFoot),height=h===side ? .082 : other;
      a.b.P[i+1]=a.b.c.ankleY+height;
      a.b.P[i+4]=a.b.c.toeY+height;
      a.feet[h].lock=false;
      a.feet[h].track=[0,0,0,0,h===side?-.038:.039,0,0];
    }
    startLanding(a,3);
    sample(a,1/hz);
    assert.equal(a.landing.foot,other<.063?1-side:side);
  }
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
// A change of direction can start with the old pivot flag still set.
// Wrap past ±π and reverse, then unwind as the shooter gathers.
for(const hz of [30,60,90,120,144,240]){
  for(const sign of [-1,1]){
    const a=stance(),dt=1/hz;
    a.pvOn=true;a.act={handleMove:true};a.sim.vx=sign*3;
    a.root.yaw=sign*3.07;sample(a,dt);
    for(const dir of [sign,-sign]){
      for(let i=0;i<hz*.3;i++){
        a.root.yaw=wrap(a.root.yaw+dir*3*dt);
        sample(a,dt);
        assert.ok(Math.abs(a.flow.twist)<.095);
      }
      assert.ok(-dir*a.flow.twist>.048 && -dir*a.flow.twist<.065);
    }
    a.act={air:true};
    for(let i=0;i<hz*.4;i++)sample(a,dt);
    assert.ok(Math.abs(a.flow.twist)<.0001 && a.flow.swing<.0001);
  }
}
// Two defenders can push a planted player on the same update. Build the
// leg with non-vertical rest offsets and a raised heel, then apply both
// displacements without resetting the knee or ankle travel allowance.
for(const hz of [30,60,120,144,240])for(const check of ["brush","yield","shove"]){
  for(let h=0;h<2;h++){
    const a=stance(),{c,P}=a.b,hip=h?B.RUpLeg:B.LUpLeg,ankle=hip+2;
    const D=a.b.D=new Float64Array(88),off=c.off=new Float64Array(66);
    const f=a.feet[h],m=f.motion=legState(),sg=h?-1:1;
    a.supportDt=1/hz;
    m.flex=m.braceBase=.56;m.twist=.04;
    off.set([.004*sg,-.42,.003,-.003*sg,-.4,-.002,0,-.15,.095],hip*3+3);
    qaxis(D,hip*4,1,0,0,.36);
    qaxis(D,(hip+1)*4,1,0,0,.92);
    qaxis(D,ankle*4,0,1,0,.04);
    qmul(D,(hip+1)*4,D,(hip+1)*4,D,ankle*4);
    qaxis(D,ankle*4,1,0,0,0);qaxis(D,(ankle+1)*4,1,0,0,0);
    for(let i=hip+1;i<=hip+3;i++){
      const j=i*3;
      qrot(P,j,D,(i-1)*4,...off.slice(j,j+3));
      for(let k=0;k<3;k++)P[j+k]+=P[j+k-3];
    }
    const toe=(hip+3)*3,dy=c.toeY-P[toe+1];
    for(let j=hip*3+1;j<=toe+1;j+=3)P[j]+=dy;
    const start=P[toe+2];
    for(let i=0;i<2;i++){
      const dz=-Math.min(.026,1.56/hz);
      for(let j=hip*3+2;j<=toe+2;j+=3)P[j]+=dz;
      assert.ok(braceLeg(a,h,0,dz));
      assert.ok(Math.abs(m.flex-m.braceBase)<=9/hz+.00001);
      assert.ok((m.rollUsed||0)<=6.6/hz+.00001);
      assert.ok(Math.abs(P[toe+1]-c.toeY)<1e-6 && P[toe-2]>=c.ankleY-1e-6);
      assert.ok(Math.abs(P[toe+2]-start)<.012);
      for(let j=hip*3+3;j<=toe;j+=3){
        const length=Math.hypot(P[j]-P[j-3],P[j+1]-P[j-2],P[j+2]-P[j-1]);
        assert.ok(Math.abs(length-Math.hypot(...off.slice(j,j+3)))<.000001);
      }
    }
    if(hz>=60)assert.ok(m.rollUsed>0);
    f.lock=false;
    assert.equal(braceLeg(a,h,0,-.01),false);
    // A hard check on the last running block step leaves the leg
    // unable to reach the planned mark. Hold where it actually landed.
    const chase={foot:h,plantWeight:1,markX:P[toe],markZ:P[toe+2]};
    a.act={chase,ev:{off:9}};a.f=6;
    if(check==="yield"){
      // At the end of the flexion budget a rearward check can
      // displace the foot a few millimetres. It cannot turn a prior
      // sideways ankle offset into a fresh step on the other axis.
      const mark=chase.markX+=sg*.024;
      const dz=-Math.min(.021,1.26/hz);
      for(let j=hip*3+2;j<=toe+2;j+=3)P[j]+=dz;
      assert.ok(braceLeg(a,h,0,dz));
      assert.ok(Math.abs(chase.markX-mark)<.002);
      continue;
    }
    if(check==="brush"){
      // A roll of the shoe changes the displayed toe relative to the
      // ground target. A brush absorbed by the knee must not turn that
      // residual into a new horizontal step on every contact.
      const mark=chase.markX+=sg*.017;
      m.braceBase=m.flex;m.rollUsed=0;
      for(let n=0;n<3;n++){
        const dx=.0009*sg;
        for(let j=hip*3;j<=toe;j+=3)P[j]+=dx;
        assert.ok(braceLeg(a,h,dx,0));
        assert.equal(chase.markX,mark);
      }
      continue;
    }
    const dz=-.135;
    for(let j=hip*3+2;j<=toe+2;j+=3)P[j]+=dz;
    assert.ok(braceLeg(a,h,0,dz));
    assert.ok(Math.abs(chase.markZ-start)>.02);
    assert.ok(Math.hypot(chase.markX-P[toe],chase.markZ-P[toe+2])<1e-5);
    assert.ok(Math.abs(m.flex-m.braceBase)<=9/hz+.00001);
    a.f=10;a.act.air=true;
    assert.equal(braceLeg(a,h,0,-.01),false);
  }
}
// A free swing can cross the midline on a cut. A stale target more
// than two hip widths across the pelvis must not drag a knee through
// the other thigh. Check both sides after turning the whole player.
for(const h of [0,1])for(const k of [.865,1.04])for(const angle of [0,1.2,-2.3]){
  const u=Math.cos(angle),v=-Math.sin(angle),side=h?-1:1;
  for(const lock of [false,true])for(const cross of [.23,.78]){
    const a=stance(),P=a.b.P;
    a.k=k;
    for(const [i,sg] of [[B.LUpLeg,1],[B.RUpLeg,-1]]){
      P[i*3]=1+sg*.11*k*u;P[i*3+2]=2+sg*.11*k*v;
    }
    a.feet[h].lock=lock;
    const x=1+(.11-cross)*k*u*side,z=2+(.11-cross)*k*v*side,t=[x,.29,z];
    Animator.prototype.swingFoot.call(a,h,t,1/60);
    if(lock || cross<.3)assert.deepEqual(t,[x,.29,z]);
    else{
      const inward=.11-side*((t[0]-1)*u+(t[2]-2)*v)/k;
      assert(inward>.31 && inward<.401);
      assert(Math.abs((t[0]-x)*v-(t[2]-z)*u)<1e-9);
      assert.equal(t[1],.29);
    }
  }
}
console.log('Support, mirrored hits, recovery, pivots and airborne contacts passed at 30–240 Hz');

// A running clip whose last contact is well before take-off. In the
// mirrored signature the left, rather than right, shoe lands second.
for(const hz of [30,60,120,144,240])for(const mir of [false,true]){
  for(const tagged of [false,true]){
    const a=stance(),K=new Uint8Array(40);
    const foot=mir?0:1;
    a.db={K};
    a.act={pullUp:true,mir,from:15,ev:{off:26},c:{s:0,e:40}};
    K.fill(1,15,18);
    if(tagged)K.fill(2,21,25);
    a.a.c0=a.a.c1=false;
    for(let h=0;h<2;h++){
      const j=h?60:48;
      a.b.P[j+1]=.12;
      a.b.P[j+4]=a.b.c.toeY+.013;
      a.b.P[j+3]=h?-.17:.17;
    }
    a.f=15+30/hz;
    gatherBase(a);
    assert.equal(a.act.stopFoot,tagged?-1:foot);
    for(let h=0;h<2;h++){
      assert.equal(!!a.a['c'+h],!tagged && h===foot);
      assert.equal(a.feet[h].sole.x,h?-.17:.17);
    }
    a.f=26;
    a.a.c0=a.a.c1=false;
    gatherBase(a);
    assert.ok(!a.a.c0 && !a.a.c1);
  }
}
console.log('Pull-up support follows the last tagged stride on both sides.');
