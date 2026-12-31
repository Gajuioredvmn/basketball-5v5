// Replay the contact stage alone, without loading the renderer or a second
// copy of the roster. Use actual Actor methods and two rigid pad vertices.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {BALL_R as BR} from '../src/const.js';
import {B,len3,lerp,smooth,qrot,qmul,qnorm} from '../src/skel.js';
import {pushOut,depth,LEGS_,TORSO_} from '../src/shape.js';

const src=readFileSync(new URL('../src/actor.js',import.meta.url),'utf8');
const scan=src.slice(src.indexOf('function padClearanceSq('),src.indexOf('function armDepth('));
const Actor=runInNewContext(scan+src.slice(src.indexOf('class Actor {'))+'\nActor',{
  window:{},BR,B,len3,lerp,smooth,qrot,qmul,qnorm,T:new Float32Array(32),pushOut,depth,BODY_:[...LEGS_,...TORSO_]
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

// Re-check a new ball centre and all offsets on the same skin. A
// wrist update must invalidate even when the ball hasn't moved.
{
  const a=receiver(60,.172,-.469),sk=a.body.sk;
  sk.boneTexture={version:1};
  const q=[],out=[];
  let samples=0;
  a.samplePads=(...args)=>{samples++;Actor.prototype.samplePads.call(a,...args)};
  assert.equal(a.handContact(0,q),.172);
  a.bl.x=.11;
  assert.equal(a.handContact(0,q,out),.172-.11);
  assert.deepEqual(q,out);
  assert.equal(samples,1);
  assert.equal(a.handContact(1,q),.11+.469);
  sk.data[12]=.09;sk.boneTexture.version++;
  assert.equal(a.handContact(0,q),(.172+.09)-.11);
  assert.equal(samples,3);
  // A rigid collision correction translates the player and the ball
  // after skinning. The same held grip must survive without a re-pose.
  Object.defineProperty(sk.boneTexture,'needsUpdate',{set(v){if(v)this.version++}});
  const source=readFileSync(new URL('../src/parts/10b_body.js',import.meta.url),'utf8');
  const shift=runInNewContext(source.slice(source.indexOf('function rimAnchor('),
    source.indexOf('const separation='))+'\nseparateBody',{shift(){},braceLeg(){return false},RBN:16});
  const before=a.handContact(0,q);
  shift({A:a},-.025,.042);
  assert(Math.abs(a.handContact(0,q)-before)<1e-9);
  assert.equal(samples,4);
  // During a dunk the hands have closed on the rim. A body nudge
  // must not shove the ball through the iron with the player's hips.
  const x=a.bl.x,z=a.bl.z;
  a.rim={};
  shift({A:a,dunk:{g:true}},.031,.014);
  assert.equal(a.bl.x,x);
  assert.equal(a.bl.z,z);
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

// Two updates per image: a low ball hits on the first step and the
// loaded wrist rolls out 10 mm on the second. Preserve the initial
// pocket without moving the ball through either set of fingers.
for(const side of [-1,1])for(const guard of [false,true]){
  const guide=guard?-.116:.38;
  const a=side>0?receiver(60,.122,-guide):receiver(60,guide,-.122);
  const last=[.27,1,0,-.27,1,0,0,1,0];
  const support=side<0?1:0;
  last[3*(support^1)]=-side*.164;
  a.palm=(h,p)=>{p[0]=h===support?side*.173:-side*.198;p[1]=1;p[2]=0};
  a.receiveT=.2-1/60;
  a.rollLowCatch(a.bl,last,1/60,[]);
  if(guard)assert.equal(a.bl.x,0);
  else assert(Math.abs(a.bl.x*side-.0032)<1e-6);
}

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

// Receiving a new pass starts from its own world-space contact. Carrying
// a previous torso correction into the first settle caused an 8 ms hop.
for(const side of [-1,1]){
  const a=receiver(120,.122,-.12);
  Object.assign(a,{mode:'recv',rw:[0,0],gw:[0,0],bo:[.17*side,0,-.18]});
  a.take(9*side,.88,-2.7,'hold');
  assert.equal(a.receiveT,.20);
  assert.equal(Math.hypot(...a.bo),0);
  assert.equal(a.bl.x,9*side);
  assert.equal(a.bl.z,-2.7);
}

// Turn the actual three-link arm on both sides, without a mesh change.
// The correction is limited in radians and cannot stretch either bone.
for(const hz of [30,60,90,120,144,165,240])for(const h of [0,1]){
  const a=receiver(hz,0,0),P=a.body.P,s=(h?B.RArm:B.LArm)*3,side=h?-1:1;
  const D=a.body.D=new Float32Array(56);
  for(let i=3;i<D.length;i+=4)D[i]=1;
  P.set([0,1,0,-.23*side,.97,.23,-.14*side,1,.55],s);
  a.palm=(hand,q)=>{assert.equal(hand,h);q.set(P.subarray(s+6,s+9))};
  const ball={x:0,y:1,z:.55};
  const dist=()=>Math.hypot(P[s+6],P[s+7]-1,P[s+8]-.55);
  const bone=i=>Math.hypot(P[i+3]-P[i],P[i+4]-P[i+1],P[i+5]-P[i+2]);
  const upper=bone(s),fore=bone(s+3),old=dist(),dt=1/hz;
  for(const [time,d,v,w] of [[0,.14,.14,0],[dt,.17,.17,0],[dt,.119,.119,0],[dt,.14,0,.14]]){
    assert(!a.cupCatch(h,ball,time,d,v*side,0,w,.17));assert.equal(dist(),old);
  }
  assert(a.cupCatch(h,ball,dt,.14,side*.14,0,0,.17));
  assert(dist()>=BR && dist()<old);
  assert(Math.abs(bone(s)-upper)<1e-6 && Math.abs(bone(s+3)-fore)<1e-6);
  assert(Math.abs(D[4*(s/3)+1])<=Math.min(.048,dt*4)*.5+1e-7);
  assert.equal(ball.x,0);assert.equal(ball.y,1);assert.equal(ball.z,.55);
}

// During a chest-pass pickup the receiving hand can sweep across the
// intended pocket. Limit compression without pushing into the guide.
for(const hz of [30,60,90,120,144,165,240])for(const hand of [0,1])for(const side of [-1,1]){
  const a=receiver(hz,0,0);
  let guide=.3,dist=.046;
  a.palm=(h,p)=>{p[0]=side*(h===hand?-dist:guide);p[1]=1;p[2]=0};
  a.protectPocket(1/hz);
  assert(Math.abs(side*a.bl.x-Math.min(2.7/hz,.118-dist))<1e-7);
  a.bl.x=0;
  for(const [d,g] of [[.046,.12],[.124,.24],[0,.16]]){
    dist=d;guide=g;
    a.protectPocket(1/hz);
    assert.equal(a.bl.x,0);assert.equal(a.bl.y,1);assert.equal(a.bl.z,0);
  }
  // Both hands use the same ball position. Skinning is needed only
  // once when either arm rotated.
  for(const active of [-1,0,1,2]){
    let checks=0,skins=0;
    a.clearLayupHand=(h,p,ball,follow,t)=>{
      assert.equal(ball,a.bl);assert.equal(h,checks++);assert.equal(t,1/hz);
      return h===active||active===2;
    };
    a.body.skin=()=>skins++;
    a.clearCatch(a.bl,1/hz);
    assert.equal(checks,2);assert.equal(skins,active<0?0:1);
  }
}

// The ball rolls down from the tipping hand to the fingers of the
// other hand before that palm can close. At 240 Hz the first pad was
// 153 mm away and the next was 140 mm away with the palm still 254 mm
// away. The last small shoulder turn must not become a ball teleport.
for(const hz of [30,60,120,144,240])for(const h of [0,1])for(const loose of [false,true]){
  const s=h?-1:1,i=(h?B.RArm:B.LArm)*3,dt=1/hz;
  const a=receiver(hz,h?-.153:-.14023,h?.14023:.153);
  const {P}=a.body,D=a.body.D=new Float32Array(56);
  for(let k=3;k<D.length;k+=4)D[k]=1;
  P.set([0,1,-.59,-.24*s,.97,-.31,-.254*s,1,0],i);
  const positions=a.body.c.geo0.attributes.position.array;
  a.palm=(hand,p)=>{assert.equal(hand,h);p.set(P.subarray(i+6,i+9));};
  a.body.skin=()=>{
    const pad=[];
    qrot(pad,0,D,(i/3+2)*4,.11377*s,0,0);
    for(let j=0;j<3;j++)positions[3*h+j]=P[i+6+j]+pad[j];
  };
  const collect=new Float32Array(9);collect[7]=1;
  a.an.act={boardGrip:{t:.088,h:1-h},collect};
  a.bl.m='act';a.receiveT=0;
  const ball=loose?{...a.bl}:a.bl;
  a.clearCatch(ball,dt);
  if(loose){
    assert.equal(ball.x,0);assert.equal(P[i],0);assert.equal(D[4*i/3+1],0);
    continue;
  }
  const pad=a.handContact(h,[]);
  assert(pad<=BR+.009 && pad>=BR-.003,[hz,h,pad]);
  assert(a.handContact(h^1,[])>=BR && Math.hypot(ball.x,ball.y-1,ball.z)<=2.5*dt+1e-6);
  assert(Math.abs(D[4*i/3+1])<=1.25*dt+1e-7);
}

// A loose ball may only be claimed within the normal grip radius.
// Once secured, the pad can roll along the fingers as the elbow brakes.
// Here the centre already reached the travel limit at 240 Hz.
for(const hz of [120,144,240])for(const h of [0,1])for(const held of [true,false]){
  const i=(h?B.RArm:B.LArm)*3,j=(h?B.LArm:B.RArm)*3,s=h?-1:1;
  const a=receiver(hz,h?-.56:-.0964,h?.0964:.56);
  const {P}=a.body,D=a.body.D=new Float32Array(56);
  for(let k=3;k<D.length;k+=4)D[k]=1;
  P.set([0,1,-.69,-.16*s,1,-.36,-.169*s,1,0],i);
  P.set([0,1,-.69,.26*s,1,-.26,.56*s,1,0],j);
  const pos=a.body.c.geo0.attributes.position.array;
  a.palm=(hand,p)=>p.set(P.subarray((hand===h?i:j)+6,(hand===h?i:j)+9));
  a.body.skin=()=>{
    const pad=[];
    qrot(pad,0,D,(i/3+2)*4,.0726*s,0,0);
    for(let k=0;k<3;k++)pos[h*3+k]=P[i+6+k]+pad[k];
  };
  const collect=new Float32Array(9);collect[6]=-9*s/hz;collect[7]=1;
  a.an.act={boardGrip:{t:.013,h},collect};
  a.bl.m='act';a.receiveT=0;
  const ball=held?a.bl:{...a.bl};
  a.clearCatch(ball,1/hz);
  const d=a.handContact(h,[],null,ball);
  const palm=Math.hypot(P[i+6],P[i+7]-1,P[i+8]);
  assert(palm<=(held?.193:.17)+1e-5);
  if(held)assert(d>=BR-.009 && d<=BR+.002,[hz,h,d,palm]);
  assert(Math.abs(ball.x)<1e-6 && ball.y===1 && ball.z===0);
  assert(Math.abs(D[4*i/3+1])<=3/hz+1e-7);
}

// At full extension a one-handed rebound meets the end stop of
// the elbow. Exercise the actual skin pads with the arm already there.
for(const hz of [30,60,120,144,240])for(const hand of [0,1])for(const sign of [-1,1]){
  for(const test of ['give','guide','travel','loose','clear','roll','looseRoll','far','leaving']){
    const gap=test==='roll' || test==='looseRoll' || test==='leaving';
    const pad=-sign*(gap ? .139 : test==='far' ? .221 : test==='clear' ? .128 : .108);
    const other=sign*(test==='guide' ? .121 : .29);
    const a=receiver(hz,hand?other:pad,hand?pad:other);
    const dt=1/hz,collect=new Float32Array(9);
    a.receiveT=0;
    a.an.act={boardGrip:{t:dt,h:hand},collect};
    collect[6]=test==='travel' ? -8.95*dt*sign : test==='leaving' ? 8.95*dt*sign : 0;
    collect[7]=1;
    a.bl.m='act';
    const ball=test==='loose'||test==='looseRoll' ? {...a.bl} : a.bl;
    // Neither arm has any rotation left this tick.
    a.clearLayupHand=(h,p,b,_,time,near)=>{
      const d=a.handContact(h,p,null,b);
      if(d<near[0])near.set([d,h,...p]);
      return false;
    };
    a.cupCatch=()=>false;
    a.clearCatch(ball,dt);
    if(test==='roll'){
      // The grip is secure but the last few millimetres of the roll
      // would pull the leather away from the fully extended arm.
      const expected=-sign*Math.min(.016,2.5*dt);
      assert.ok(Math.abs(ball.x-expected)<1e-6,[hz,hand,sign,test,ball.x]);
      assert.ok(a.handContact(hand,[])<=BR+.009);
    }else assert.ok(Math.abs(ball.x-(test==='give'?sign*.010:0))<1e-6,[hz,hand,sign,test,ball.x]);
    assert.equal(ball.y,1);assert.equal(ball.z,0);
    assert.ok(Math.abs(ball.x-collect[6])<=dt*9);
  }
}

// Let the arm absorb the pass before the normal grip takes over.
// This must not affect a later pickup, a loose ball or a dribble.
for(const contact of [true,false]){
  const a=receiver(60,0,0);
  Object.assign(a,{mode:'recv',rw:[0,0],gw:[0,0],bo:[0,0,0]});
  a.clearLayupHand=h=>h===1 && contact;
  a.body.skin=()=>{};
  a.clearCatch({x:1,y:1,z:1},1/60);
  a.take(1,1,1,'hold');
  assert.equal(a.catchGive,contact);
  a.take(1,1,1,'hold');
  assert.equal(a.catchGive,false);
}

// The other palm secures the pass. The guide must be able to move
// away from the surface, even when its palm is beyond catch range.
for(const h of [0,1])for(const hz of [30,60,90,120,144,165,240]){
  const a=receiver(hz,.100,-.100),P=a.body.P,s=h?33:21,sign=h?-1:1;
  const q=new Float32Array(3),D=a.body.D=new Float32Array(56);
  for(let i=3;i<D.length;i+=4)D[i]=1;
  P.set([0,1,-.55,.21*sign,1,-.30,.20*sign,1,0],s);
  let secure=false;
  a.palm=(hand,p)=>{
    if(hand===h)p.set(P.subarray(s+6,s+9));
    else p.set([-sign*(secure?.135:.25),1,0]);
  };
  const withdraw=()=>a.clearLayupHand(h,q,a.bl,null,1/hz);
  assert(!withdraw());
  secure=true;
  assert(withdraw(),[h,hz]);
  // Rotate the test fingertip by the actual solved joint rotation.
  qrot(q,0,D,4*(s/3),.10*sign,0,.55);
  const distance=Math.hypot(q[0],q[1],q[2]-.55);
  assert(distance>.10 && distance<.122);
  if(hz<=144)assert(distance>=BR,[h,hz,distance]);
  assert(Math.abs(D[4*(s/3)+1])<=Math.min(.12,6/hz)*.5+1e-7);
  assert.equal(a.bl.x,0);
}

// Frame 4350 of the 30 Hz live game (seed 7681). The original shoulder
// correction left q7's fingertips 42 mm inside the ball. Replay the
// local contact patch in each hand, including the original swept point.
for(const h of [0,1])for(const blocked of [false,true]){
  const a=receiver(30,0,0),{P}=a.body,k=h?11:7,sign=h?-1:1;
  const mirror=([x,y,z])=>[sign*x,y,z];
  const shoulder=mirror([.087449,.576459,.464664]);
  const elbow=mirror([-.135094,.391881,.337772]);
  const wrist=mirror([-.158601,.143600,.149730]);
  const palm=mirror([-.109094,.110546,.067959]);
  const swept=mirror([-.031648,.020923,-.002162]);
  const ball={x:0,y:0,z:0};
  const patch=[[.0678,-.0372,-.0101],[.0682,-.0529,.014],[.0745,-.0267,-.0452],
               [.0708,-.0593,.0245],[.0696,-.0651,.0117],[.0823,-.0251,-.0553]].map(mirror);
  a.S.hand[h].surface=patch.map((_,i)=>i);
  P.set([...shoulder,...elbow,...wrist],k*3);
  const D=a.body.D=new Float32Array(56);
  for(let i=3;i<D.length;i+=4)D[i]=1;
  let skins=0;
  a.body.skin=()=>skins++;
  const point=(p,out)=>{
    qrot(out,0,D,(k+2)*4,...p.map((x,i)=>x-wrist[i]));
    for(let i=0;i<3;i++)out[i]+=P[(k+2)*3+i];
  };
  a.palm=(side,out)=>{assert.equal(side,h);point(palm,out)};
  a.handContact=(side,out,offsets,b)=>{
    if(side!==h)return blocked?BR-.002:.45;
    let best=Infinity;
    for(const [i,v] of patch.entries()){
      const tip=[];point(v.map(x=>-x),tip);
      const delta=[b.x-tip[0],b.y-tip[1],b.z-tip[2]],d=Math.hypot(...delta);
      if(offsets)offsets.set(delta,3*i);
      if(d<best){best=d;out.set(delta)}
    }
    return best;
  };
  const p=new Float32Array(3);
  const bone=j=>Math.hypot(...[0,1,2].map(i=>P[j*3+i]-P[j*3+3+i]));
  const upper=bone(k),fore=bone(k+1);
  assert(a.handContact(h,p,null,ball)<BR-.041);
  a.cradlePass(h,ball,1/30,...swept);
  assert.equal(skins,blocked?0:1);
  if(blocked){assert.deepEqual(ball,{x:0,y:0,z:0});continue}
  assert(Math.abs(bone(k)-upper)<1e-6 && Math.abs(bone(k+1)-fore)<1e-6);
  assert(Math.abs(a.handContact(h,p,null,ball)-BR)<.006);
  a.palm(h,p);
  const dist=v=>Math.hypot(ball.x-v[0],ball.y-v[1],ball.z-v[2]);
  assert(dist(p)<=BR+.05 && dist(swept)<=.038);
}
