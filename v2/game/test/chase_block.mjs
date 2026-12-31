import assert from 'node:assert/strict';
import {glanceOffArm,brushPast,swatWindow,occupiedLane,chaseBlock,chaseTakeoff,closeoutStep,closeoutTakeoff} from '../src/chase-block.js';
import {aimKnee,loadStep} from '../src/chase-step.js';
import {qrot} from '../src/skel.js';
import {tipLob} from '../src/receive.js';
import {protectedAttempt} from '../src/shot-flight.js';
import {BASKET_X,RIM_H,RIM_R,BALL_R} from '../src/const.js';

const vec=(x,z)=>({x,z});
let checks=0;
for(const end of [-1,1]){
  const bx=end*BASKET_X;
  const rightOf=(x,z)=>vec(z,-x);
  for(const angle of [-1.24,-.71,0,.94,1.39]){
    const x=end*Math.cos(angle),z=end*Math.sin(angle),right=rightOf(x,z);
    const plus=(o,u,v)=>vec(o.x+x*u+right.x*v,o.z+z*u+right.z*v);
    for(const offset of [-2.45,0,2.45])for(const depth of [.1,.83,2.4]){
      const pos=plus(vec(bx,0),-depth,offset);
      const h={pos,vel:vec(3.42*x,3.42*z)};
      const ball={pos:plus(pos,.25,0),holder:h};
      for(const side of [-1,1])for(const speed of [1.8,3.5,5.17]){
        const p={pos:plus(pos,-.88,side*.48),vel:vec(speed*x,speed*z)};
        for(const kind of [null,'layup','shoot']){
          h.action=kind;
          h.act=kind?{ev:{rel:13},tgt:plus(pos,kind==='layup'?.57:0,0)}:null;
          const plan=chaseBlock(p,h,bx,ball,.35);
          assert.ok(plan,JSON.stringify({angle,depth,offset,side,speed,kind}));
          const t=plan.load/34.2;
          const foot=vec(p.pos.x+(p.vel.x+plan.x)*t/2,p.pos.z+(p.vel.z+plan.z)*t/2);
          for(const d of [0,.13,-.13]){
            const v=chaseTakeoff(plan,plus(foot,d,d),1.14);
            assert.ok(v.x*x+v.z*z>0,JSON.stringify({plan,v}));
            assert.ok(Math.hypot(v.x,v.z)<=5.501);
            checks++;
          }
          if(!offset)assert.equal(plan.hand,side===1?1:0);
        }
      }
    }
  }
  const p={pos:vec(bx-3*end,0),vel:vec(0,0)};
  const h={pos:vec(bx-2*end,0),vel:vec(3*end,0)};
  const ball={pos:h.pos,holder:h};
  assert.equal(chaseBlock(p,h,bx,ball,0),null);
  p.pos=vec(bx-end,0);p.vel=vec(-4*end,0);
  assert.equal(chaseBlock(p,h,bx,ball,0),null);
  h.action='shoot';h.act={ev:{rel:14}};h.vel=vec(0,0);
  for(const a of [-1.30,-.87,-.15,0,.4,1.19]){
    const x=end*Math.cos(a),z=Math.sin(a);
    for(const speed of [1.31,2.4,4.6]){
      p.vel=vec(speed*x,speed*z);
      for(const gap of [.2,.77,1.86,-1.44])for(const side of [-.99,.47]){

        p.pos=vec(h.pos.x-gap*x-side*z,h.pos.z-gap*z+side*x);
        const c=chaseBlock(p,h,bx,ball,.29);
        assert.ok(c);
        const t=c.load/34.2;
        for(const contact of [-.30,0,.27]){
          const foot=vec(p.pos.x+(c.x+p.vel.x)*t/2+contact,p.pos.z+(c.z+p.vel.z)*t/2+contact);
          const v=chaseTakeoff(c,foot,1.14);
          const forward=v.x*x+v.z*z;
          assert.ok(forward>0);
          // Still moving forward if the stick or the ball handler is
          // thirty degrees to either side of the approach.
          assert.ok(forward*Math.cos(Math.PI/6)>Math.abs(v.x*z-v.z*x)*.5);
          if(gap<0)assert.ok(v.x*x+v.z*z<speed);
          checks++;
        }
      }
    }
  }
  // The ball handler brakes into a pull-up across the defender. Check
  // the runner's planned position at the shooter's takeoff on the two
  // wings. The nearest arm may cross the lane. The hips must stay out.
  for(const wing of [1,-1]){
    const v=(x,z)=>vec(x*end,z*wing);
    const q={pos:v(BASKET_X-5.661,2.950),vel:v(3.747,-1.718)};
    const s={pos:v(BASKET_X-5.777,2.201),vel:v(2.678,-.967),action:'shoot'};
    const c=chaseBlock(q,s,bx,{holder:s,pos:s.pos},.68);
    assert.ok(c && !c.braking);
    const t=c.load/34.2, flight=.45-t;
    const foot=vec(q.pos.x+.5*t*(q.vel.x+c.x),q.pos.z+.5*t*(q.vel.z+c.z));
    const air=chaseTakeoff(c,foot,1.14);
    const dx=foot.x+flight*air.x-(bx-4.529*end);
    const dz=foot.z+flight*air.z-1.893*wing;
    const outside=dx*end*.356+dz*wing*.934;
    assert.ok(outside>.63 && outside<.91,String(outside));
    assert.ok(air.x*q.vel.x+air.z*q.vel.z>0);
    assert.equal(c.hand,end*wing>0?0:1);
    checks++;
  }
  // Both directions of a live gather, a last dribble and a late
  // turn. The feet leave enough room to lift a knee outside the
  // shot, while the near hand is still within one arm's reach.
  for(const wing of [1,-1]){
    const v=(x,z)=>vec(x*end,z*wing);
    for(const [action,dist,offset,dx,dz,vx,vz,hx,hz,left] of [
      [null,5.657,-2.460,.604,-.506,5.013,2.529,2.8,1.07,0],
      ['layup',2.347,-.079,.584,-.931,5.578,.129,2.827,-.12,.420],
      ['shoot',5.657,2.455,-.935,-.383,3.34,-3.019,2.593,-1.173,.619]
    ]){
      const h={action,pos:v(BASKET_X-dist,offset),vel:v(hx,hz)};
      if(action==='layup')h.act={tgt:v(11.338,-.119)};
      const p={pos:v(BASKET_X-dist-dx,offset-dz),vel:v(vx,vz)};
      const c=chaseBlock(p,h,bx,{holder:h,pos:h.pos},left);
      const t=c.load/34.2,foot=vec(p.pos.x+.5*t*(p.vel.x+c.x),p.pos.z+.5*t*(p.vel.z+c.z));
      const air=chaseTakeoff(c,foot,1.14);
      const flight=c.braking?0:.23;
      const X=(foot.x+air.x*flight-h.pos.x)*end;
      const Z=(foot.z+air.z*flight-h.pos.z)*wing;
      const a=c.braking?vx:dist,b=c.braking?vz:-offset;
      const width=Math.abs((X*b-Z*a)/Math.hypot(a,b));
      const min=action==='shoot'?1:action==='layup'?.68:.56;
      assert.ok(width>min && width<min+.14,String(width));
      assert.ok(air.x*p.vel.x+air.z*p.vel.z>0);
      assert.equal(c.hand,end*wing>0?0:1);
      checks++;
    }
  }
  // Level at the baseline. The defender gets a fraction of a
  // stride ahead as the ball handler starts to slow down.
  h.pos=vec(bx-1.442*end,2.053);h.vel=vec(2.287*end,1.486);
  h.action=h.act=null;
  p.pos=vec(h.pos.x+.627*end,h.pos.z-.511);p.vel=vec(3.423*end,1.527);
  const brake=chaseBlock(p,h,bx,{pos:h.pos,holder:h},0);
  assert.ok(brake);
  const off=chaseTakeoff(brake,p.pos,1.14);
  assert.ok(off.x*p.vel.x+off.z*p.vel.z>0);
  // 90 Hz. The shooter has cut across the lane by two metres
  // while the defender still has the sprint direction pressed.
  for(const side of [-1,1]){
    h.pos=vec(bx-end*1.423,-side*.057);
    h.vel=vec(end*1.584,side*.007);
    h.action='layup';
    p.pos=vec(h.pos.x+1.563*end,h.pos.z-1.984*side);
    p.vel=vec(end*2.998,side*.284);
    const held={pos:h.pos,holder:h};
    const c=chaseBlock(p,h,bx,held,.41,{x:end,z:0,mag:1});
    assert.ok(c?.braking);
    assert.ok(c.x*end>0 && c.x*end<.6);
    const t=c.load/34.2;
    const foot=vec(p.pos.x+(p.vel.x+c.x)*t/2,p.pos.z+(p.vel.z+c.z)*t/2);
    const out=chaseTakeoff(c,foot,1.14);
    assert.ok(out.x*end>0 && out.x*end<.6);
    assert.equal(chaseBlock(p,h,bx,held,.41,{x:-end,z:0,mag:1}),null);
    checks++;
  }
  const blocked=(d,y,vy,glass=false)=>protectedAttempt({x:bx-d*end,y:RIM_H+y,z:0},vy,bx,glass);
  assert.ok(!blocked(.8,.09,1));
  assert.ok(!blocked(.58,-.17,2.3));
  assert.ok(blocked(.56,.19,-1));
  assert.ok(blocked(RIM_R-.01,.03,1));
  assert.ok(blocked(.42,.24,1,true));
  assert.ok(blocked(.42,-.13,2.4,true));
  assert.ok(!blocked(.4,-.36,1,true));
}

// Measured at the press on a 60 Hz chase. The feet are moving
// diagonally, 20 cm short of drawing level in that frame, but the
// shooter passed the held direction by 76 cm before starting the layup.
for(const end of [-1,1])for(const wing of [-1,1]){
  const v=(x,z)=>vec(end*x,wing*z);
  const h={pos:v(BASKET_X-1.524,-.054),vel:v(1.690,-.010),action:'layup'};
  const p={pos:v(BASKET_X-.762,-1.511),vel:v(3.04,2.096)};
  const c=chaseBlock(p,h,end*BASKET_X,{holder:h,pos:h.pos},.40,{...v(1,0),mag:1});
  assert.ok(c?.braking);
  const t=c.load/34.2;
  const foot=vec(p.pos.x+.5*t*(p.vel.x+c.x),p.pos.z+.5*t*(p.vel.z+c.z));
  const launch=chaseTakeoff(c,foot,1.14);
  assert.ok(launch.x*end>0 && launch.x*p.vel.x+launch.z*p.vel.z>0);
  checks++;
}
// Cutting around a runner can point the feet almost across the stick.
// A defender who has passed the ball handler must plant and turn
// rather than springing back down-court in response to a forward press.
for(const end of [-1,1])for(const wing of [-1,1]){
  const v=(x,z)=>vec(end*x,wing*z);
  const h={pos:v(11.204,-.076),vel:v(2.089,-.065),action:'layup',act:{tgt:v(11.880,-.014)}};
  const stick={...v(1,0),mag:1};
  for(const lateral of [1.23,1.901,2.5,3.48])for(const lead of [-1.272,.49,1.5]){
    const p={pos:v(11.204-lead,-.737),vel:v(1.658,lateral)};
    const c=chaseBlock(p,h,end*BASKET_X,{holder:h,pos:h.pos},.417,stick);
    assert.ok(c);
    if(lateral===1.901&&lead<0)assert.ok(c.braking);
    for(const d of [-.2,0,.17]){
      const t=c.load/34.2;
      const foot=vec(p.pos.x+.5*t*(p.vel.x+c.x)+d,p.pos.z+.5*t*(p.vel.z+c.z)-d);
      const air=chaseTakeoff(c,foot,1.14);
      assert.ok(air.x*end>0 && air.x*p.vel.x+air.z*p.vel.z>0);
      checks++;
    }
  }
}

// The back hip, guide hand and lifted knee can all touch in the same
// solver tick. Running into a body can use up that step. Further
// pressure must not launch the defender backwards, increase the size
// of the impulse or prevent the next step from carrying through.
for(const hz of [30,60,72,90,120,144,240]){
  for(const yaw of [-2.19,-.4,.16,1.26,2.46])for(const wing of [-1,1]){
    const x=Math.cos(yaw),z=Math.sin(yaw);
    const c={stepX:-1,stepZ:2,hand:wing<0?0:1,pathX:x,pathZ:z};
    const at=vec(c.stepX+2.8*x/hz,c.stepZ+2.8*z/hz);
    for(const [back,side] of [[2.12,.12],[1.4,.34],[.96,.23],[.32,0]]){
      let dx=(-back*x+side*z*wing)/hz,dz=(-back*z-side*x*wing)/hz;
      const change=brushPast(c,at,dx,dz);
      assert.equal(change,back!==2.12);
      if(change){
        const after=Math.hypot(c.slipX,c.slipZ);
        assert.ok(after<=Math.hypot(dx,dz)+1e-9);
        assert.ok((c.slipX*z-c.slipZ*x)*wing>=-1e-8);
        dx=c.slipX;dz=c.slipZ;
      }
      at.x+=dx;at.z+=dz;
      assert.ok((at.x-c.stepX)*x+(at.z-c.stepZ)*z>=-1e-8);
      checks++;
    }
    c.stepX=at.x;c.stepZ=at.z;
    assert.equal(brushPast(c,at,x/hz,z/hz),false);
    at.x+=x/hz;at.z+=z/hz;
    assert.equal(brushPast(c,at,-.9*x/hz,-.9*z/hz),false);
  }
}

// Running past a slowing shooter at a sideline. The player still
// travels along the sprint but plants obliquely, and the free knee
// follows the turning hips instead of folding across the other thigh.
for(const hz of [30,60,120,144,240])for(const foot of [0,1]){
  for(const side of [-1,1])for(const yaw of [-1.02,.38,2.25]){
    const ux=Math.sin(yaw),uz=Math.cos(yaw),turn=yaw+side*1.92;
    const fx=Math.sin(turn),fz=Math.cos(turn);
    const chase={load:11,foot,ux,uz,fx,fz,x:ux,z:uz,braking:true};
    const P=new Float32Array(66),D=new Float32Array(88),off=new Float32Array(66);
    for(let i=3;i<D.length;i+=4)D[i]=1;
    for(const i of [42,54]){
      const s=i===42?1:-1;
      P.set([s*.11*fz,.735,-s*.11*fx],i);
      off.set([0,-.075,.166],i+9);
    }
    const b={P,D,root:[0,0,0],c:{off,ankleY:.10,toeY:.025}};
    const an={act:{chase,ev:{off:0},spd:1.14},f:-3,b,k:1,vx:ux,vz:uz};
    const aims=[[0,.1,0],[0,.1,0]],toe=[];
    loadStep(an,aims);
    const heading=()=>{qrot(toe,0,D,(16+foot*4)*4,0,0,1);return Math.atan2(toe[0],toe[2])};
    const q=heading(),start=[chase.markX,chase.markZ];
    assert(Math.cos(q-yaw)>-.06 && Math.cos(q-turn)>.73);
    for(let i=0;i<=Math.ceil(3*hz/34.2);i++){
      an.f=Math.min(0,-3+i*34.2/hz);
      loadStep(an,aims);
      assert.deepEqual([chase.markX,chase.markZ],start);
      assert(Math.cos(heading()-q)>.9999);
      for(const h of [0,1]){
        const pole=[fx,0,fz];
        aimKnee(an,h,0,-1,0,pole);
        assert(Math.abs(Math.hypot(...pole)-1)<1e-6);
        assert(pole[0]*fx+pole[2]*fz>(h===foot?.73:.94));
      }
    }
  }
}

// During the free-leg change of direction two ankle keys can
// interpolate through the hip. Preserve the takeoff foot and settle
// the other knee without lengthening either leg or moving the pelvis.
for(const hz of [30,60,90,120,144])for(const foot of [0,1])for(const k of [.83,1]){
  const P=new Float32Array(66),D=new Float32Array(88),off=new Float32Array(66);
  for(let j=3;j<D.length;j+=4)D[j]=1;
  for(const j of [42,54])P[j+1]=1.4*k;
  const b={P,D,root:[0,0,0],c:{off,ankleY:.096*k,toeY:.025*k}};
  const chase={load:10,foot,x:4,z:0,ux:1,uz:0};
  const an={b,k,act:{chase,ev:{off:0},spd:1},vx:4,vz:0,
    lenA:.51*k,lenB:.46*k,rightA:.485*k,rightB:.455*k};
  const reach=foot ? an.lenA+an.lenB : an.rightA+an.rightB;
  for(let i=1;i<=hz/2;i++){
    an.f=30*i/hz;
    const goals=[[0,.8*k,0],[0,.8*k,0]];
    goals[1-foot][1]=1.42*k;
    loadStep(an,goals);
    if(an.f<=9)assert(P[43]-goals[1-foot][1]>.45*reach,'recovery ankle in hip');
    if(an.f>=10)assert.deepEqual(goals[foot],[0,.8*k,0]);
    if(an.f>=15)assert.equal(goals[1-foot][1],1.42*k);
    assert.deepEqual(b.root,[0,0,0]);
  }
}

// A defender has passed the ball and is now running almost
// backwards relative to the pelvis. Mirror the drive and the plant.
// Do not let the still-positive approach speed reverse either knee.
for(const side of [-1,1])for(const foot of [0,1]){
  const P=new Float32Array(66);
  const yaw=-1.746*side,x=Math.sin(yaw),z=Math.cos(yaw);
  const chase={braking:true,load:11,foot,ux:.9152*side,uz:.403,fx:.0655*side,fz:-.99785};
  const an={b:{P},f:-3,act:{chase,ev:{off:0}}};
  P.set([z*.09,.79,-x*.09],42);P.set([-z*.09,.79,x*.09],54);
  for(const h of [0,1]){
    const pole=[x,0,z];
    aimKnee(an,h,0,-1,0,pole);
    assert(pole[0]*x+pole[2]*z>.75);
    assert(Math.abs(Math.hypot(...pole)-1)<1e-6);
  }
}

// A downward slap on the last full grip of a high runner. Keep
// the rebound on the open side, with the same speed. Leave an
// already released ball and an unobstructed swipe alone.
for(const hand of [0,1])for(const side of [-1,1])for(const open of [-1,1]){
  const i=hand?39:27,j=66-i;
  const P=new Float32Array(66),Q=new Float32Array(66);
  const pos={x:side*10.232,y:2.553,z:.055};
  P.set([pos.x-.099*side,pos.y-.31,pos.z+.062*open,
         pos.x-.163*side,pos.y-.037,pos.z-.003*open],i-3);
  Q.set([pos.x+.133*side,pos.y-.188,pos.z+.095*open],j);
  const v={x:-side*2.8,y:-3.7,z:-open*.13};
  let reach=BALL_R+.051;
  const shooter={A:{body:{P},handContact(h){assert.equal(h,hand);return reach}}};
  const blocker={A:{body:{P:Q}}};
  const ball={pos,vel:{...v},shot:{shooter}};
  glanceOffArm(ball,blocker,1-hand);
  assert.deepEqual(ball.vel,v);
  reach=BALL_R;
  glanceOffArm(ball,blocker,1-hand);
  const {vel}=ball;
  assert(vel.z*open<-2.7);
  assert.equal(v.y,vel.y);
  assert(Math.abs(Math.hypot(vel.x,vel.z)-Math.hypot(v.x,v.z))<1e-8);
  const after={...vel};
  glanceOffArm(ball,blocker,1-hand);
  assert.deepEqual(vel,after);
}

// Forearm, palm and a near miss use separate surfaces. No arm-sized
// halo around fingertips during ordinary catches and lob defence.
for(const h of [0,1])for(const hz of [30,60,120,144,240]){
  const hand=[0,.32,0],full=[0,0,0,...hand],far=[2,2,2];
  const actor={
    padPositions(i,arm){return i===h?(arm?full:hand):far},
    handContact(i,n,_,b,arm){
      const v=this.padPositions(i,arm);
      n[0]=b.x-v[0];n[1]=b.y-v[1];n[2]=b.z-v[2];
      return Math.hypot(...n);
    }
  };
  for(const [radius,hit] of [[.048,true],[BALL_R+.004,false]]){
    const track={},normal={},ball={x:0,y:radius,z:-.19};
    let found=false;
    for(;ball.z<=.24;ball.z+=11/hz){
      assert.equal(tipLob(normal,actor,ball),false);
      if(tipLob(track,actor,ball,h,h)){
        assert.ok(Math.abs(Math.hypot(ball.z,radius)-BALL_R)<.001);
        found=true;break;
      }
    }
    assert.equal(found,hit);
  }
}
// The apex marker was 50 cm ahead of the guard on the button
// press. On a hard closeout he had already travelled 69 cm at lift.
for(const end of [-1,1])for(const angle of [-.83,0,.46]){
  const x=Math.cos(angle)*end,z=Math.sin(angle),point=d=>vec(x*d,z*d);
  const c=closeoutStep(point(4.96),x,z);
  assert.ok(c);
  assert.equal(closeoutStep(point(-4.96),x,z),null);
  assert.equal(closeoutTakeoff(c,point(.25),point(.5),point(2.5)),null);
  const f=closeoutTakeoff(c,point(.69),point(.5),point(2.5));
  assert.ok(f.x*x+f.z*z>0 && Math.hypot(f.x,f.z)<.74);
  const held=closeoutTakeoff(c,point(.69),point(.5),point(1.32));
  assert.equal(Math.hypot(held.x,held.z),0);
}
// A 30 Hz double clutch reached the leading hand with 192 ms left
// on the actual path but 201 ms on the displaced release marker.
{
  const act={scoopLift:.2353,scoopLeft:.1918};
  const p={action:'layup',clutched:true,act};
  assert.equal(swatWindow(p,.201),true);
  act.scoopLift=0;
  assert.equal(swatWindow(p,.01),false);
  act.scoopLeft=.225;act.scoopLift=.102;
  assert.equal(swatWindow(p,.01),false);
  p.clutched=false;
  assert.equal(swatWindow(p,.29),true);
  p.action='shoot';
  assert.equal(swatWindow(p,.29),false);
  p.action='dunk';
  assert.equal(swatWindow(p,.01),false);
}
// The secondary contest came across the near shoulder as the
// chaser left the ground. Preserve a genuine two-sided contest.
for(const sign of [-1,1]){
  const q={pos:vec(0,0),action:'block',A:{an:{f:19}},
    act:{ev:{apex:31},chase:vec(-4.01*sign,-3.11)}};
  const p={pos:vec(-.633*sign,-.056),vel:vec(-1.339*sign,-.854)};
  assert.ok(occupiedLane(p,q));
  q.act.bal=vec(-4.003*sign,-3.121);
  assert.ok(occupiedLane(p,q));
  p.pos.z=1.07;
  assert.ok(!occupiedLane(p,q));
  p.pos=vec(.6*sign,.3);
  assert.ok(!occupiedLane(p,q));
  p.pos=vec(-.633*sign,-.056);
  q.A.an.f=33;
  assert.ok(!occupiedLane(p,q));
}
console.log(checks,'takeoffs on both ends plus legal shot-contact checks');
