// The pose solver gets a new assignment on switches and a new physical
// side on mirrored cuts. Use real frame intervals, never lerp per tick.
import assert from 'node:assert/strict';
import {screenBase, narrowStep, tuckElbow} from '../src/screen-stance.js';

let cases=0;
for(const hz of [30,60,120,144,240])for(const side of [-1,1]){
  const an={k:.95,t:2,vx:0,vz:0,root:{x:0,z:0,yaw:0},
    b:{L:new Float32Array(16),root:new Float32Array(3)},
    goal:{brace:1,frontArm:side,pickAngle:0,screenForm:.5,screenPressure:.8,toScreen:.025}};
  const pose=()=>{
    const b=an.b;
    b.L.fill(0);
    for(let i=3;i<16;i+=4)b.L[i]=1;
    b.root.fill(0);
    screenBase(an,1/hz);
  };
  for(let i=0;i<hz;i++)pose();
  const feet=an.screenStance;
  assert.ok(feet && feet[0].x-feet[1].x>.50);
  const height=an.b.root[1],lean=an.b.L[6];
  an.goal.pickSet=true;
  an.hit={x:.23*side,z:0,impact:.23,twist:0};
  pose();
  assert.equal(feet,an.screenStance);
  assert.ok(an.b.root[1]<height-.005);
  assert.ok(side*(an.b.L[6]-lean)<-.01,'chest should yield in the direction of the impulse');
  an.goal={vx:0,vz:0};
  an.hit=null;
  const p={pos:{x:0,z:0},vel:{x:0,z:0},facing:0,A:{an,k:.95,bl:{on:false},body:{P:[0,1,0]}}};
  const arms=p.A.body.P;
  arms.length=42;
  for(const j of [21,33])arms.splice(j,3,j===21?.2:-.2,1.49,.06);
  const mark={pos:{x:.82*side,z:0}},ball={pos:{x:-.18*side,z:.95}};
  const step=()=>narrowStep(p,mark,ball,1/hz);
  step();
  assert.equal(an.squeeze,undefined,'no defender reaction to a static neighbour');
  p.vel.z=2.9;
  for(let i=0;i<hz*.4;i++)step();
  const inside=tuckElbow(p.A,side<0?1:0),far=tuckElbow(p.A,side<0?0:1);
  assert.equal(an.squeeze.side,side);
  assert.ok(inside.y>far.y && inside.w>.96 && inside.w>far.w);
  assert.ok(Math.abs(inside.x)<Math.abs(far.x)*.6);
  // When exiting a gap the bearing can cross zero. Keep the same
  // shoulder through this step, then clear the pose for the next cut.
  mark.pos={x:-.02*side,z:.96};
  step();
  assert.equal(an.squeeze.side,side);
  for(let i=0;i<hz;i++)narrowStep(p,null,null,1/hz);
  assert.equal(an.squeeze,null);
  step();
  p.action='block';step();
  assert.equal(an.squeeze,null);
  cases++;
}
console.log('screen load, planted base and trailing shoulder passed',cases);
