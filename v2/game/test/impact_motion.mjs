// Collision signals and additive pose channels, independent of match RNG.
import assert from 'node:assert/strict';
import {absorbContact,shiftWeight} from '../src/body-motion.js';
import {B,NB,qmul} from '../src/skel.js';
import {kitGap,uniformStep,withdrawArm,frontBounce} from "../src/court-contact.js";

function stance(yaw=0,k=1){
  const P=new Float32Array(3*NB),L=new Float32Array(4*NB);
  const feet=[B.LFoot,B.RFoot].map((bone,h)=>{
    const dx=(h?-1:1)*.18*k;
    const lx=dx*Math.cos(yaw),lz=-dx*Math.sin(yaw);
    P.set([lx,.12*k,lz,lx,.04*k,lz],3*bone);
    return {lx,lz,lock:true};
  });
  return {root:{x:0,z:0,yaw},feet,t:0,k,airH:0,a:{c0:true,c1:true},
    sim:{vx:0,vz:0,ax:0,az:0},b:{P,L,root:[0,1,0],
      c:{build:{parts:true},ankleY:.12*k,toeY:.04*k}}};
}
function step(a,dt){
  const {root,L}=a.b;
  root[0]=root[2]=0;root[1]=1;
  for(let i=0;i<L.length;i++)L[i]=+(i%4===3);
  a.t+=dt;
  shiftWeight(a,dt);
  assert(root.every(Number.isFinite) && L.every(Number.isFinite));
  if(!a.hit)return;
  assert(a.hit.impact>=0 && a.hit.impact<=1 && Math.abs(a.hit.side)<=1.000001);
  assert(Math.abs(a.hit.twist)<.15 && Math.abs(L[4*B.LShoulder+2])<.06);
  const q=new Float64Array(4);
  for(const leg of [B.LUpLeg,B.RUpLeg]){
    qmul(q,0,L,0,L,4*leg);
    // Pelvis tilt must leave both world-space thigh axes untouched.
    assert(Math.hypot(q[0],q[1],q[2])<1e-6);
  }
}

let cases=0;
const rates=[30,60,90,120,144,165,240];
for(const hz of rates){
  const dt=1/hz;
  for(const k of [.84,1])for(const yaw of [0,1.31,-2.56])for(const side of [-1,1]){
    const a=stance(yaw,k),other={};
    const nx=-side*Math.cos(yaw),nz=side*Math.sin(yaw);
    const near=4*(side===1?B.LShoulder:B.RShoulder)+2;
    const far=4*(side===1?B.RShoulder:B.LShoulder)+2;
    let peak=0,brace=0,drop=0,flinchTime=0,loadTime=0,roll=0,sideAtPeak=0;
    // A moderate shoulder check with no catch step. Continuous contact
    // cannot produce repeated shocks or a permanently raised shoulder.
    for(let i=0;i<hz;i++){
      absorbContact(a,other,nx,nz,3,.5);
      step(a,dt);
      const strength=a.hit?.impact||0;
      if(strength>peak){
        peak=strength;flinchTime=a.t;
        sideAtPeak=side*a.hit.side;
        assert(side*a.b.L[near]>Math.abs(a.b.L[far]));
      }
      const y=(1-a.b.root[1])/k;
      if(y>drop){drop=y;loadTime=a.t;}
      roll=Math.max(roll,side*a.b.L[2]);
      brace=Math.max(brace,side*(.5-a.load.left));
    }
    assert(peak>.35 && peak<.39 && sideAtPeak>.9);
    assert(flinchTime<.078 && loadTime>flinchTime && loadTime<.19);
    assert(drop>.008 && drop<.017);
    assert(brace>.04 && roll>.0003);
    assert(!a.hit && a.feet.every(f=>f.lock));
    assert(Math.abs(a.b.root[1]-1)<1e-5);
    cases++;
  }
  // An oblique contact at the same approach speed gives opposite
  // chest twist when the opponent's tangential velocity reverses.
  for(const sign of [-1,1]){
    const a=stance(),other={sim:{vx:3.8*sign,vz:4}};
    absorbContact(a,other,0,-1,4,.55);
    for(let i=0;i<Math.ceil(.08*hz);i++)step(a,dt);
    assert(sign*a.hit.twist>.055 && Math.abs(a.hit.side)<1e-7);
    assert(sign*a.b.L[4*B.UpperChest+1]>.008);
    // A check after slowing down is a new impact, even without separation.
    for(let i=0;i<Math.ceil(.22*hz);i++){
      absorbContact(a,other,0,-1,.1,.55);
      step(a,dt);
    }
    const before=a.hit.impact;
    absorbContact(a,other,0,-1,4,.55);
    for(let i=0;i<Math.ceil(.05*hz);i++)step(a,dt);
    assert(a.hit.impact>before+.45);
  }
  // Simultaneous opposite forces compress the stance without displacing
  // the player, even if the normals add up to twice the velocity cap.
  for(const signs of [[1,1,-1,-1],[1,-1,1,-1]]){
    const a=stance();
    for(const sign of signs)absorbContact(a,{},sign,0,7,1);
    for(let i=0;i<Math.ceil(.08*hz);i++)step(a,dt);
    assert(a.hit.impact>.7 && a.b.root[1]<.99);
    assert(a.b.root[0]===0 && a.b.root[2]===0 && a.feet.every(f=>f.lock));
  }
  for(const state of [{air:1},{act:{air:true}},{pvOn:true},{bq:{}},{pin:{}},{fall:{}}]){
    const a=Object.assign(stance(),state);
    absorbContact(a,{},1,0,5,.4);
    for(let i=0;i<Math.ceil(.08*hz);i++)step(a,dt);
    if(a.air||a.act?.air)assert.equal(a.b.root[1],1);
    if(a.fall||a.pin)assert(!a.hit);
    if(a.bq)assert(a.feet[0].st && a.feet[1].lock,'a dribbler can still take a catch step');
    else assert(a.feet.every(f=>f.lock));
    assert.equal(Math.abs(a.b.L[4*B.LShoulder+2]),0);
  }
}
console.log(cases,'mirrored shoulder checks plus glancing contact, re-engagement, crowd pressure and protected poses passed at 30–240 Hz');

// The jaw enters the opposite shoulder even though the torso, knees
// and arms are clear. Check both player orderings and scaled rigs.
for(const k of [.86,.95,1.02]){
  function actor(x){
    const P=new Float32Array(44*3);
    for(let i=0;i<P.length/3;i++)P[i*3]=k*x;
    return {k,body:{P},an:{}};
  }
  const a=actor(0),b=actor(.84);
  a.body.P.set([k*.31,k*.32,0,k*.44,k*.38,0],12);
  b.body.P.set([k*.66,k*.40,0],18);
  const f={},r={};
  const gap=kitGap(a,b,f,-1,0,true);
  assert(gap>.045*k && gap<.095*k && f.x<-.98);
  assert.equal(gap,kitGap(b,a,r,1,0,true));
  assert.equal(f.x,-r.x);
  a.body.P[15]=.32*k;
  assert.equal(kitGap(a,b,f,-1,0,true),0,'do not repel a clear head');
}
console.log('Jaw clears the shoulder panel at three body scales, in either order');

// A greeting narrows only the front of the chest. A third person,
// a forearm beside the ribs and both shoulder seams retain clearance.
for(const k of [.86,1,1.13]){
  function actor(side,depth){
    const P=new Float32Array(44*3);
    for(let i=0;i<44;i++)P[3*i]=side*k;
    for(const i of [3,6,10])P[3*i]=side*k*depth/2;
    return {k,body:{P},an:{}};
  }
  const a=actor(-1,.36),b=actor(1,.36),out={};
  const normal=kitGap(a,b,out,-1,0);
  assert(normal>.05*k);
  assert.equal(kitGap(a,b,out,-1,0,false,true),0);
  assert.equal(kitGap(b,a,out,1,0,false,true),0);
  assert.equal(kitGap(a,b,out,-1,0,true,true),kitGap(a,b,out,-1,0,true,false));
  assert.equal(kitGap(a,b,out,-1,0),normal);
  assert(kitGap(actor(-1,.29),actor(1,.29),out,-1,0,false,true)>.015*k);
  // The two heads have their own positive clearance at the same depth.
  a.body.P[15]=-.13*k;b.body.P[15]=.13*k;
  assert(kitGap(a,b,out,-1,0,false,true)>.03*k);
  a.body.P[15]=-k;b.body.P[15]=k;
  a.body.P[18]=-.061*k;
  assert(kitGap(a,b,out,-1,0,false,true)>.04*k);
  a.body.P[18]=-.18*k;
  a.body.P[24]=-.07*k;
  assert(kitGap(a,b,out,-1,0,false,true)>.017*k);
}
console.log('Chest approach, crowd, shoulder and forearm clearance passed at three scales');

// A thumb pad or curled little finger can reach the fabric before
// the wrist. Mirror both hands and reverse the pair update order.
for(const k of [.86,1,1.13])for(const [bone,x] of [[25,.275],[35,.275],[33,.278],[43,.278]]){
  const P=new Float32Array(44*3);
  for(let i=0;i<44;i++)P[3*i]=.9*k;
  P[3*bone]=x*k;
  const a={body:{P},an:{},k},b={body:{P:new Float32Array(44*3)},an:{},k};
  const left={},right={};
  assert.equal(kitGap(a,b,left,1,0),0);
  const gap=kitGap(a,b,left,1,0,false,false,true);
  assert(gap>.004*k && gap<.013*k);
  assert.equal(gap,kitGap(b,a,right,-1,0,false,false,true));
  assert.equal(left.x,-right.x);
  assert(kitGap(a,b,left,1,0,true,false,true)>gap);
  assert.equal(kitGap(a,b,left,1,0),0,'clear the last contact before a stationary gesture');
}
console.log('Both thumb pads and outside fingers clear moving jerseys at three scales');

// A left-hand dribble left the crowd at waist height, then crossed
// a moving jersey in a single tick. Check both sides and update orders.
for(const [wrist,tip] of [[9,29],[13,39]]){
  const P=new Float32Array(44*3);
  for(let i=0;i<44;i++)P[i*3]=.9;
  P[3*wrist]=.40;P[3*tip]=.196;
  const a={body:{P},an:{},k:1},b={body:{P:new Float32Array(44*3)},an:{},k:1};
  const hit={},dt=1/60;
  for(const side of [1,-1]){
    kitGap(side>0?a:b,side>0?b:a,hit,side,0,false,false,true);
    assert(hit.handShirt && hit.pen>.1);
    assert.equal(uniformStep(hit,0,0,dt),dt*2.45);
    for(const pass of [1,2]){
      assert.equal(uniformStep(hit,pass,1,dt),dt*1.35);
      const step=uniformStep(hit,pass,0,dt);
      assert(step>dt*1.35 && step<=dt*1.35+.011);
    }
    assert.equal(uniformStep({...hit,pen:.045},1,0,dt),dt*1.35);
    kitGap(a,b,hit,1,0);
    assert(!hit.handShirt);
    assert.equal(uniformStep(hit,1,0,dt),dt*1.35);
  }
}
console.log('Fast hand-to-jersey contact recovered on both sides without stronger first impact');

// On the way out of a trap, a dribbler's leading fingers can pass
// from the other player's lower ribs to the chest faster than the
// recovery of his shoulders. Mirror that 60 Hz step on both sides.
for(const side of [-1,1])for(const reverse of [false,true]){
  const actor=(x,k)=>{
    const P=new Float64Array(3*44);
    for(let j=0;j<44;j++)P[3*j]=side*x;
    return {body:{P},an:{},k};
  };
  const a=actor(-1,1.119),b=actor(1,1.136),h=side>0?0:1;
  // Coordinates in metres relative to the moving hip; the hand and
  // torso fixtures are sampled before any of the three projections.
  const pos=(p,j,x,y,z)=>p.body.P.set([side*x,y,z],3*j);
  pos(a,9+4*h,-.413,.205,-.068);
  pos(a,27+10*h,-.256,.235,-.034);
  pos(a,29+10*h,-.248,.229,-.065);
  pos(b,0,0,0,0);pos(b,1,-.070,.128,.015);
  pos(b,2,-.116,.268,.006);pos(b,3,-.157,.414,-.003);
  b.S={contact:[.254,.242,.240,.176]};
  const m=reverse?-side:side,out={};
  const gap=()=>kitGap(reverse?b:a,reverse?a:b,out,m*-.953,(reverse?-1:1)*.302,false,false,true);
  const dt=1/60;
  for(let i=0;i<3;i++){
    const d=gap();
    if(!i)assert(d>.17 && d<.20);
    assert(out.handShirt && out.x*m<0);
    const size=uniformStep(out,i,0,dt);
    if(!i)assert.equal(size,2.45*dt);
    const share=reverse?-1:1;
    for(let u=0;u<44*3;u+=3){
      a.body.P[u]+=out.x*size*share;
      a.body.P[u+2]+=out.z*size*share;
    }
  }
  // The point on the fingertip which caught the rib panel in the
  // displayed mesh. Measure in the plane normal to the tilted ribs.
  const P=a.body.P,j=3*(27+10*h);
  const x=side*P[j]+.040+.070,y=P[j+1]-.067-.128,z=P[j+2]+.021-.015;
  const t=(-.046*x+.14*y-.009*z)/(.046**2+.14**2+.009**2);
  const distance=Math.hypot(x+.046*t,y-.14*t,z+.009*t);
  assert(distance>.230,'index fingertip inside the rising rib panel');
}
console.log('Both hands clear a moving rib panel on exit from a trap');

// The middle of a folded cutter's head reaches a moving jersey before the
// neck capsule does. Only the head matrix changes between the two poses.
for(const k of [.86,.95,1.02]){
  const actor=x=>{
    const P=new Float32Array(44*3),data=new Float32Array(52*16);
    for(let i=0;i<44;i++)P.set([k*x,0,0],3*i);
    data[85]=1;
    return {k,body:{P,sk:{data}},an:{}};
  };
  const a=actor(0),b=actor(.96);
  a.body.P.set([.39*k,.34*k,0,.49*k,.42*k,0],12);
  b.body.P.set([.96*k,.25*k,0,.96*k,.52*k,0],6);
  const f={},r={};
  assert.equal(kitGap(a,b,f,-1,0,true),0);
  a.body.sk.data.set([.96,.28,0],84);
  const gap=kitGap(a,b,f,-1,0,true);
  assert(gap>.02*k && gap<.065*k && f.x<-.98);
  assert.equal(kitGap(b,a,r,1,0,true),gap);
  assert.equal(f.x,-r.x);
}

// A four-player squeeze at the pocket. Pull either hand away on
// the descending half of the bounce only. Do not steer the ball.
for(const hz of [30,60,120,144,240])for(const h of [0,1])for(const order of [1,-1]){
  const s=h?33:21,P=new Float32Array(44*3);
  P.set([0,1.55,0],s);
  P.set([.35,1.22,-.29],s+6);
  const ball={x:.33,y:.74,z:-.36,h,to:h,on:true,m:'drib',fly:true,up:false};
  let step=0,uploads=0;
  const a={bl:ball,body:{P,skin(){uploads++}},last:[new Float32Array(7),new Float32Array(7)],an:{},
    turnArm(index,x,y,z){
      assert.equal(index,h);
      assert(z>0);
      step=Math.hypot(x,y,z);
    }};
  const hit={caught:(h+1)*order,x:order,z:0,pen:.184};
  const initial={...ball};
  withdrawArm(a,hit,1/hz);
  assert(step>0 && step<=Math.min(.128,6.8/hz)+1e-6);
  assert.deepEqual(ball,initial);
  ball.up=true;
  withdrawArm(a,hit,1/hz);
  ball.up=false;ball.y=1.04;
  withdrawArm(a,hit,1/hz);
  ball.y=.74;ball.fly=false;
  withdrawArm(a,hit,1/hz);
  ball.on=false;a.last[h][6]=1;
  withdrawArm(a,hit,1/hz);
  assert.equal(uploads,1);
  // A trailing hand can brush the defender after a blocked scoop.
  // The two hands must stay put before release or on an ordinary shot.
  hit.handShirt=true;
  a.an.act={layup:true,ev:{rel:114}};a.an.f=115;
  withdrawArm(a,hit,1/hz,true);
  a.last[h][6]=0;
  withdrawArm(a,hit,1/hz);
  a.an.f=113;
  withdrawArm(a,hit,1/hz,true);
  a.an.f=116;ball.on=true;
  withdrawArm(a,hit,1/hz,true);
  assert.equal(uploads,1);
  ball.on=false;
  withdrawArm(a,hit,1/hz,true);
  assert(step>0 && step<=Math.min(.058,4.6/hz)+1e-6);
  assert.equal(uploads,2);
}
console.log('Crown clears the jersey, mirrored cuff reactions leave the grip and rising ball alone');

// A crowded crossover failed when the projected floor point was clear
// but the near knee was in the way. Rotate and mirror that same release.
for(const k of [.84,.92,1])for(const h of [0,1])for(const yaw of [.14,1.14,-2.1,2.89]){
  const phi=yaw-1.14,c=Math.cos(phi),s=Math.sin(phi),side=h?-1:1;
  const vec=(x,z)=>({x:k*(c*x+s*z),z:k*side*(c*z-s*x)});
  const bl={...vec(.334,-.526),y:.93*k,from:h},start={...bl};
  const j=h?57:45,P=new Float32Array(3*NB),contact=new Float32Array(NB);
  const knee=vec(.418,-.18),initial=vec(.574,.46);
  P.set([knee.x,.812*k,knee.z],j);
  const a={body:{P,c:{H:2.14*k}},S:{contact},bl};
  contact[j/3]=.105*k;
  const gap=p=>{
    const dx=p.x-bl.x,dz=p.z-bl.z,rx=knee.x-bl.x,rz=knee.z-bl.z;
    const t=Math.max(0,Math.min(1,(rx*dx+rz*dz)/(dx*dx+dz*dz)));
    return Math.hypot(rx-dx*t,rz-dz*t);
  };
  const angle=h?Math.PI-yaw:yaw,target={...initial};
  assert(gap(target)<.04*k);
  frontBounce(target,a,.11,angle,9.81);
  assert(gap(target)>.12+contact[j/3]+.023*k);
  assert(target.x*Math.sin(angle)+target.z*Math.cos(angle)>.42*k);
  assert(Math.hypot(target.x-bl.x,target.z-bl.z)<=.88+1e-6);
  assert.deepEqual(bl,start);
  const clear=vec(1.11,-.56),same={...clear};
  frontBounce(clear,a,.11,angle,9.81);
  assert.deepEqual(clear,same);
  P[j+1]=.13*k;
  frontBounce(initial,a,.11,angle,9.81);
  assert.deepEqual(initial,vec(.574,.46));
}
console.log('Mirrored crossover clears the planted knee before the bounce');
