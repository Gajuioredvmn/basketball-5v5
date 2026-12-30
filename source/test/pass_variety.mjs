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
  function check(kind,x,z,{vx=0,vz=0,cutting=0,opp=[],post=false,handoff=false,stationary=kind,inbound='passC',recent=false}={}){
    const lane=readLane(p,{pos:vec(x,z),vel:vec(vx,vz),cutting},opp);
    const msg=[model,side,kind,JSON.stringify(lane)].join(' ');
    assert.equal(passStyle(lane,post,handoff),inbound,msg);
    assert.equal(passStyle(lane,post,handoff,null),inbound,msg);
    assert.equal(passStyle(lane,post,handoff,{...p,vel:vec(0,0)}),stationary,msg);
    assert.equal(passStyle(lane,post,handoff,p,recent),kind,msg);
    n++;
  }
  check('passH',.5,1,{handoff:true});
  check('passC',0,5);
  check('passO',0,5,{post:true});
  check('passO',1,9,{inbound:'passO'});
  check('outlet',1,12,{inbound:'passO'});
  check('lead',0,5,{vx:3,cutting:-.01});
  check('passC',0,5,{vz:-3,stationary:'lead'});
  check('passB',0,5,{vx:3,cutting:1,stationary:'lead'});
  check('lookaway',5,1,{vz:3});
  check('high',0,5,{opp:[guard(0,2.5)],inbound:'passO'});
  check('passB',0,5,{opp:[guard(0,2.5,1.8)],inbound:'passB'});
  const near=guard(.7,1.3);
  check('wrap',4,3,{opp:[near],stationary:'passB',inbound:'passO'});
  check('passB',4,3,{opp:[near,guard(2,1.5,1.75)],inbound:'passB'});
  check('passB',4,3,{opp:[guard(1.5,.4)],inbound:'passO'});
  // A teammate behind the shoulder alone is not a reason to showboat.
  const stop=guard(0,1.2);
  check('passC',4,-2,{opp:[stop]}); // ball already on the receiver's side
  p.A.hand=1-hand;
  check('passB',4,3,{opp:[near],inbound:'passO'});
  check('passC',4,-2);
  check('passC',4,-2,{opp:[{...stop,fallen:true}]});
  check('passC',4,-2,{opp:[guard(0,2.1)]});
  check('passC',4,-2,{opp:[stop],recent:true});
  check('behind',4,-2,{opp:[stop],stationary:'passC'});
  check('behind',4,-2,{vx:3,stationary:'lead'});
  check('behind',4,-1.4,{opp:[stop],vz:3.8,cutting:1,stationary:'lead'});
  check('passC',4,-1.4,{vz:3.8,cutting:1,stationary:'lead'});
  check('passB',4,1.4,{opp:[stop],vz:3.8,cutting:1,stationary:'lookaway'});
  check('passC',4,-2,{opp:[stop,guard(4,-2)]});
  check('passC',4,-2,{opp:[stop],vz:5,stationary:'lead'});
  check('passC',4,-2,{opp:[stop],vx:-9,stationary:'lead'});
  p.facing=yaw-side*.14;
  check('passC',5,0);
  p.facing=yaw;
  p.vel=vec(0,5);
  check('passC',4,-2,{opp:[stop]});
  p.A.hand=hand;
  check('lead',3,4,{stationary:'passC'});
  // The thrower can still be turning toward the court as a cutter breaks.
  for(let deg=0;deg<=180;deg+=5)for(const d of [1.1,3.2,5.5,8,12]){
    const a=deg*Math.PI/180;
    const lane=readLane(p,{pos:vec(d*Math.sin(a),d*Math.cos(a)),vel:vec(3,0),cutting:1},[stop]);
    assert.ok(['passC','passB','passO'].includes(passStyle(lane,false,false,null)));
  }
}
console.log(n,'live possession cases checked with stationary and inbound controls');
