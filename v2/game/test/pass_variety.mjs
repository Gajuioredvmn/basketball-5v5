import assert from 'node:assert/strict';
import {readLane,passStyle} from '../src/passing.js';
import {ROSTER,ARCH} from '../src/roster.js';

// Local coordinates are lateral toward the receiver and forward. Rotate
// every possession and play both wings to catch a reversed hand or sign.
let n=0;
for(const [i,[model,,,,arch]] of ROSTER.flat().entries())for(const side of [-1,1]){
  const yaw=i*.47,c=Math.cos(yaw),s=Math.sin(yaw);
  const vec=(x,z)=>({x:x*c*side+z*s,z:-x*s*side+z*c});
  const hand=side>0?0:1;
  const p={pos:vec(0,0),vel:vec(0,3),facing:yaw,pass:ARCH[arch].m.pass||1,drib:true,A:{hand}};
  const guard=(x,z,h=1)=>{
    const pos=vec(x,z),P=new Float32Array(42);
    for(const k of [27,39])P.set([pos.x,h,pos.z],k);
    return {pos,vel:vec(0,0),A:{body:{P}},scale:1};
  };
  function check(kind,x,z,{vx=0,vz=0,cutting=0,opp=[],post=false,handoff=false,inbound=kind}={}){
    const lane=readLane(p,{pos:vec(x,z),vel:vec(vx,vz),cutting},opp);
    const msg=[model,side,kind,JSON.stringify(lane)].join(' ');
    assert.equal(passStyle(lane,post,handoff),inbound,msg);
    assert.equal(passStyle(lane,post,handoff,null),inbound,msg);
    assert.equal(passStyle(lane,post,handoff,{...p,vel:vec(0,0)}),inbound,msg);
    assert.equal(passStyle(lane,post,handoff,p),kind,msg);
    n++;
  }
  check('passH',.5,1,{handoff:true});
  check('passC',0,5);
  check('passO',0,5,{post:true});
  check('passO',1,9);
  check('outlet',1,12);
  check('lead',0,5,{vx:3,cutting:-.01});
  check('passC',0,5,{vz:-3,inbound:'lead'});
  check('passB',0,5,{vx:3,cutting:1,inbound:'lead'});
  check('lookaway',5,1,{vz:3});
  check('high',0,5,{opp:[guard(0,2.5)]});
  check('passB',0,5,{opp:[guard(0,2.5,1.8)]});
  const near=guard(.7,1.3);
  check('wrap',4,3,{opp:[near],inbound:'passB'});
  check('passB',4,3,{opp:[near,guard(2,1.5,1.75)]});
  check('passB',4,3,{opp:[guard(1.5,.4)]});
  p.A.hand=1-hand;
  check('passB',4,3,{opp:[near]});
  check('behind',4,-2);
  p.facing=yaw-side*.14;
  check('passC',5,0,{inbound:'behind'});
  p.facing=yaw;
  p.vel=vec(0,5);
  check('passC',4,-2,{inbound:'behind'});
  p.A.hand=hand;
  check('lead',3,4,{inbound:'passC'});
}
console.log(n,'live possession cases checked with stationary and inbound controls');
