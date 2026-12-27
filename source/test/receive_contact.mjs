// Replay the contact stage alone, without loading the renderer or a second
// copy of the roster. Use actual Actor methods and two rigid pad vertices.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {BALL_R as BR} from '../src/const.js';
import {B,len3,lerp,smooth} from '../src/skel.js';
import {pushOut,LEGS_,TORSO_} from '../src/shape.js';

const src=readFileSync(new URL('../src/actor.js',import.meta.url),'utf8');
const Actor=runInNewContext(src.slice(src.indexOf('class Actor {'))+'\nActor',{
  BR,B,len3,lerp,smooth,pushOut,BODY_:[...LEGS_,...TORSO_]
});

function receiver(hz,left,right){
  const array=(...values)=>({array:values});
  const attributes={position:array(left,1,0,right,1,0),skinIndex:array(0,0,0,0,0,0,0,0),
    skinWeight:array(1,0,0,0,1,0,0,0)};
  const P=new Float32Array(42);
  P[3*B.LHand+1]=P[3*B.RHand+1]=1;
  const sk={data:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]};
  return Object.assign(Object.create(Actor.prototype),{
    body:{P,sk,c:{build:{parts:true},geo0:{attributes}}},
    S:{segs:[],hand:[{surface:[0]},{surface:[1]}]},
    bl:{x:0,y:1,z:0,on:true,m:'hold'},receiveT:.17,dt_:1/hz,an:{receiveDrop:.084}
  });
}

for(const hz of [30,60,90,120,144,165,240])for(const side of [1,-1]){
  // Low bounce at 30 Hz had 52 mm separation, with the guide 349 mm away.
  const a=side>0?receiver(hz,.172,-.469):receiver(hz,.469,-.172);
  a.contactBall();
  assert(a.bl.x*side>0 && a.bl.x*side<=1.52/hz+1e-8);
  if(hz===30)assert(.172-a.bl.x*side-BR<.003);
  assert.equal(a.bl.y,1);
  assert.equal(a.bl.z,0);

  // The second arm has a strong IK target even when it cannot reach.
  // Moving it behind the hip must not steer the held ball sideways.
  const b=receiver(hz,.122,-.424);
  b.last=[[.12,1,0,0,0,0,1],[-.12,1,0,0,0,0,1]];
  b.palm=(h,p)=>{p[0]=h?-.38:.12;p[1]=1;p[2]=h?side*.25:0};
  b.ballFollow(1/hz);
  assert(Math.hypot(b.bl.x,b.bl.y-1,b.bl.z)<1e-7);

  // A stale target on the far side of a turning palm must not pull
  // the ball through it. It should still travel up with the hand.
  const turn=receiver(hz,0,0);
  turn.last=[[-side*BR,.965,0,0,0,0,1],[0,0,0,0,0,0,0]];
  turn.palm=(h,p)=>{p[0]=side*.14;p[1]=1;p[2]=0};
  turn.ballFollow(1/hz);
  assert(turn.bl.y>1 && turn.bl.x*side>=0 && .14-turn.bl.x*side>=BR);

  for(const mode of ['far','air','flight','dribble','path','ordinary','reset','touch']){
    const c=receiver(hz,mode==='far'?.26:mode==='touch'?BR:.172,-.4);
    if(mode==='air')c.an.air=true;
    if(mode==='flight')c.bl.fly=true;
    if(mode==='dribble')c.bl.m='drib';
    if(mode==='path')c.bl.m='path';
    if(mode==='ordinary')c.receiveT=0;
    if(mode==='reset')c.dt_=0;
    c.contactBall();
    assert.equal(c.bl.x,0,mode);
  }
  const d=receiver(hz,BR-.015,-.4);
  d.contactBall();
  assert(d.bl.x<0 && d.bl.x>=-.015);
}
console.log('Low catches, guide isolation, bounded pad correction and protected flight at 30–240 Hz passed');

// First 120 Hz frame after a low catch. The new pocket is separating
// from the intercepting pad. Only normal velocity adds a settling impulse.
for(const sign of [-1,1]){
  const run=(vx,vz)=>{
    const a=receiver(120,sign*.164,-sign*.4);
    a.receiveT=.20-1/120;
    Object.assign(a.bl,{vx:sign*vx,vy:0,vz});
    a.contactBall();
    return a.bl.x*sign;
  };
  const still=run(0,0);
  assert.equal(still,run(0,7));assert.equal(still,run(7,0));
  assert(run(-7,0)>still && run(-7,0)<.044);
}
