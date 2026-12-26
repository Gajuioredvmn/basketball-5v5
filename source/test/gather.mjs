// Positions around a two-hand gather, in millimetres relative to the
// pelvis. The free wrist used to sweep through both layers of the waist.
import assert from 'node:assert/strict';
import {B,qexp,qrot} from '../src/skel.js';
import {clearWaist} from '../src/body-motion.js';

const poses=[
  [198,517,40,369,266,-90,195,150,161],
  [200,507,47,307,228,-94,89,59,79],
  [202,496,54,315,217,-80,116,-29,1],
  [204,486,61,415,254,-40,361,-67,-27]
];
for(const h of [0,1])for(const yaw of [0,-1.12,2.48])for(const H of [1.84,2.13]){
  const P=new Float64Array(66),D=new Float64Array(88),Ai=new Float64Array(88);
  const arm=(h?B.RArm:B.LArm)*3,sign=h?-1:1,unit=H/2.13/1000;
  Ai[7]=1;
  qexp(D,4,0,yaw,0);
  P.set([5,1.2,-4]);
  for(const [i,pose] of poses.entries()){
    for(let k=0;k<=6;k+=3){
      qrot(P,arm+k,D,4,sign*unit*pose[k],unit*pose[k+1],unit*pose[k+2]);
      for(let j=0;j<3;j++)P[arm+k+j]+=P[j];
    }
    let turns=0;
    const active=clearWaist({body:{P,D,c:{H,Ai}},turnArm(side,x,y,z){
      assert.equal(side,h);
      turns++;
      const q=[],v=[],offset=arm+6;
      qexp(q,0,x,y,z);
      qrot(v,0,q,0,P[offset]-P[arm],P[offset+1]-P[arm+1],P[offset+2]-P[arm+2]);
      const dx=v[0]+P[arm]-P[0],dz=v[2]+P[arm+2]-P[2];
      const clearance=sign*(dx*Math.cos(yaw)-dz*Math.sin(yaw))/unit;
      assert(clearance>320 && clearance<335,clearance);
    }},h);
    assert.equal(active,i===1 || i===2);
    assert.equal(turns,+active);
  }
}
console.log('Two-hand gather: both sides, three bearings and two sizes passed');
