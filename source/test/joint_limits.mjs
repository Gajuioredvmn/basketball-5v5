// Left/right symmetry, reference axes and near-singular poses.
import {contestTarget} from '../src/arm-motion.js';
// Quaternions are built independently from the runtime's vector solver.
import assert from 'node:assert/strict';
import {Vector3 as Vec,Quaternion as Quat, Euler} from 'three';
import {armRoll,elbowPlane,guardHand,openArm,guideElbow,easeRoll,paceArm,balanceHinge} from '../src/joint-limits.js';
const rad=Math.PI/180,q=new Float64Array(6);
const near=(x,y,eps=1e-5)=>assert.ok(Math.abs(x-y)<eps,[x,y].join(' vs '));
const at=(P,j)=>new Vec().fromArray(P,3*j);
const x=new Vec(1,0,0),y=new Vec(0,1,0),z=new Vec(0,0,1);
const frame=new Quat().setFromEuler(new Euler(.45,-2.3,.65));
const rotate=(axis,ang)=>new Quat().setFromAxisAngle(axis,ang);
for(const h of [0,1]){
  const sg=h?-1:1,arm=h?11:7;
  const a={body:{D:new Float32Array(88),P:new Float32Array(66)},an:{goal:{}},k:1,
    reach:[null,null],mode:'low',bl:{on:false},last:[new Float32Array(8),new Float32Array(8)],
    swivel(side,ang,u,v,w){
      assert.equal(h,side);
      const d=rotate(new Vec(u,v,w),ang);
      at(P,arm+1).sub(at(P,arm)).applyQuaternion(d).add(at(P,arm)).toArray(P,(arm+1)*3);
    }};
  const {P,D}=a.body;
  const s=new Vec(2,1.75,-3),e=new Vec(0,-.30,0).applyQuaternion(frame).add(s);
  frame.toArray(D,12);
  s.toArray(P,arm*3);e.toArray(P,(arm+1)*3);
  e.clone().add(z.clone().applyQuaternion(frame).multiplyScalar(.29)).toArray(P,(arm+2)*3);
  const distal=(arm+2)*4;
  // Palm faces inward, thumb up. Straighten the wrist first when
  // measuring pronation, even if flexion or deviation is also present.
  const base=rotate(y,-sg*Math.PI/2).multiply(rotate(x,-Math.PI/2));
  for(const angle of [-85,-54,0,45,88])for(const bend of [-36,0,31]){
    const hand=frame.clone().multiply(rotate(z,sg*angle*rad)).multiply(base);
    hand.multiply(rotate(z,sg*bend*rad)).toArray(D,distal);
    assert.ok(armRoll(a.body,h,null,q));
    near(q[3],angle*rad);
    near(q[4],1);
  }
  for(const hz of [30,60,120,144,240]){
    const prior=new Float32Array(8);
    frame.clone().multiply(base).toArray(prior,h*4);
    frame.clone().multiply(rotate(z,sg*150*rad)).multiply(base).toArray(D,distal);
    easeRoll(a.body,h,prior,1/hz);
    armRoll(a.body,h,prior,q);
    assert.ok(Math.abs(q[5])*hz<=7.01);
  }
  const axis=at(P,arm+2).sub(s).normalize(),w=at(P,arm+2);
  for(const sign of [-1,1]){
    e.clone().sub(s).applyAxisAngle(axis,sign*sg*179.9*rad).add(s).toArray(P,3*(arm+1));
    assert.ok(guideElbow(a,h));
    assert.ok(elbowPlane(a.body,h,q));
    near(q[3],-24*rad);
    near(at(P,arm+2).distanceTo(w),0);
    near(at(P,arm+1).distanceTo(s),.30);
    near(at(P,arm+1).distanceTo(w),.29);
  }
  // These are direct contacts. The low-stance solver must not overwrite them.
  assert.ok(guardHand(a,h));
  a.reach[h]={tuck:true,brace:1};
  assert.ok(guardHand(a,h));
  a.reach[h]={meet:1};
  assert.ok(!guardHand(a,h) && !openArm(a,h));
  a.reach[h]=null;
  for(const k of ['rim','fix','passFinish','dunkPose','receiveT']){
    a[k]=1;
    assert.ok(!guardHand(a,h)&&!openArm(a,h));
    a[k]=null;
  }
  a.bl.on=true;
  assert.ok(!guardHand(a,h) && !openArm(a,h));
  a.bl.on=false;
  // The same elbow direction is maintained during a court-space translation.
  const prev=a.armStart=new Float32Array(12);
  for(let i=0;i<6;i++)prev[6*h+i]=P[arm*3+3+i]-P[arm*3+i];
  for(let i=0;i<3;i++)P[3*(arm+i)]+=3;
  assert.equal(paceArm(a,h,1/240),false);
}

// An overhead contest follows the moving shoulder. Releasing a
// signal must neither pin the hand in world space nor win a catch.
for(const h of [0,1]){
  const P=new Float32Array(66),j=h?33:21;
  const a={body:{P},aA:.314,aB:.301,an:{root:{yaw:1.2}},bl:{on:false},rw:[.74,.74]};
  const r={contest:true,lift:1,w:1};
  for(let i=0;i<30;i++)contestTarget(a,h,r,1/60);
  const first=contestTarget(a,h,r,0);
  const loc=new Vec(first.x,first.y,first.z);
  assert.ok(loc.y>.6);
  const move=new Vec(-.085,-.012,.123);
  move.toArray(P,j);
  const next=contestTarget(a,h,r,0);
  near(new Vec(next.x,next.y,next.z).sub(loc).distanceTo(move),0);
  const tail=contestTarget(a,h,null,1/120);
  near(tail.w,0);
  assert.ok(tail.y<loc.y+move.y);
  const intercept={x:3,y:1,z:2,meet:true};
  assert.equal(contestTarget(a,h,intercept,1/60),intercept);
  assert.equal(contestTarget(a,h,null,1/60),null);
}

console.log("Joint axes, bilateral roll, protected contacts and contest tracking passed");

// The free thumb swept through the jersey for three frames at the
// apex of a 90 Hz chase. Keep the upper arm, wrist plane and lengths
// on both sides of the court, including a frame with a new catch.
for(const h of [0,1]){
  const j=h?11:7, sign=h?-1:1;
  const P=new Float32Array(66),s=new Vec(.23*sign,1.726,-.034),
    e=new Vec(.495*sign,1.713,-.234),w=new Vec(.330*sign,1.570,.011);
  const a={body:{P},bl:{on:false},an:{f:12},turnArm(side,x,y,z,joint){
    assert.equal(side,h);assert.equal(joint,1);
    const axis=new Vec(x,y,z),angle=axis.length();
    at(P,j+2).sub(e).applyAxisAngle(axis.normalize(),angle).add(e).toArray(P,3*j+6);
  }};
  const pose={chase:{hand:h^1},ev:{off:0,land:22}};
  const put=()=>{s.toArray(P,3*j);e.toArray(P,3*j+3);w.toArray(P,3*j+6)};
  put();
  a.bl.on=true;
  assert.equal(balanceHinge(a,pose),false);
  a.bl.on=false;
  assert.equal(balanceHinge(a,{...pose,boardGrip:true}),false);
  for(const f of [0,22]){a.an.f=f;assert.equal(balanceHinge(a,pose),false)}
  a.an.f=12;
  assert.ok(balanceHinge(a,pose));
  const hand=at(P,j+2),up=e.clone().sub(s),under=hand.clone().sub(e);
  near(at(P,j).distanceTo(s),0);near(at(P,j+1).distanceTo(e),0);
  near(under.length(),w.distanceTo(e));
  near(up.clone().cross(under).normalize().dot(up.clone().cross(w.clone().sub(e)).normalize()),1);
  const degrees=up.angleTo(under)/rad;
  assert.ok(degrees>131 && degrees<134);
  s.toArray(P,3*j);e.toArray(P,3*j+3);
  e.clone().add(up).toArray(P,3*j+6);
  assert.equal(balanceHinge(a,pose),false);
}
