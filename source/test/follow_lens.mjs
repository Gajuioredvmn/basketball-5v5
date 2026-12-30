// Isolate camera motion from random cuts. Browser tests cover actual
// releases, scoring, menu persistence and both sets of controls.
import assert from 'node:assert/strict';
import {PerspectiveCamera, Vector3 as V} from 'three';
import {BASKET_X, RIM_H} from '../src/const.js';
import {FollowCamera} from '../src/follow-camera.js';

const throws=[
  [11,-6.82,11,6.82], [8,6,8,-6], [8,-6,8,6],   // skips
  [13,2,1,-3], [12,0,11,-6.82],                // kick-outs
  [-10,-4,13,-2], [-11,4,8,-6], [1,-3,11,6.82]  // transition
];
const projected=new V();
let frames=0,maxAngle=0;
for(const side of [1,-1])for(const hz of [30,60,144,240])
for(const [w,h] of [[568,320],[844,390],[960,393]])
for(const [x0,z0,x1,z1] of throws)for(const defending of [false,true]){
  const camera=new PerspectiveCamera(34,w/h,.1,135);
  const q=camera.quaternion.clone(), look=new V(), lens=new FollowCamera();
  const actor=(team,x,z)=>({team,pos:new V(side*x,0,z),vel:new V(),onCourt:true});
  const p=actor(0,x0,z0),end=actor(0,x1,z1),chaser=actor(1,x0+1.2,z0*.89);
  const players=defending?[p,end,chaser]:[p,end];
  const ball={state:'held',holder:p,pos:new V(side*x0,1.3,z0),vel:new V()};
  const S={phase:'live',poss:0,attack:[side,-side]};
  const rim=new V(side*BASKET_X,RIM_H,0);
  const d=p.pos.distanceTo(end.pos), T=d/(12+.33*d)+.066, steps=Math.ceil(T*hz);
  const pass={from:p,to:end,tgt:end.pos};
  const sample=(name,v,y=v.y)=>{
    projected.copy(v).setY(y).project(camera);
    const {x,z}=projected;
    if(!(z>-1&&z<1&&Math.max(Math.abs(x),Math.abs(projected.y))<.98))
      assert.fail(JSON.stringify({name,projected,side,hz,w,x0,z0,x1,z1,defending}));
  };
  for(let i=-1;i<steps+hz*.85;i++){
    if(i>=0&&i<steps){
      ball.state='pass';ball.holder=null;ball.pass=pass;
      const u=i/steps;
      ball.pos.lerpVectors(p.pos,end.pos,u);
      ball.pos.y=1.3+u*(1-u)*4.905*T*T;
      ball.vel.subVectors(end.pos,p.pos).multiplyScalar(1/T);
      ball.vel.y=(.5-u)*9.81*T;
    }else if(i>=steps){
      ball.state='held';ball.holder=end;ball.pass=null;
      ball.pos.copy(end.pos).setY(1.15+.67*Math.cos(i/hz*13));
      ball.vel.setScalar(0);
    }
    chaser.vel.setScalar(0);
    if(i/hz>.16 && end.pos.distanceTo(chaser.pos)>1.4){
      chaser.vel.subVectors(end.pos,chaser.pos).normalize().multiplyScalar(5.5);
      chaser.pos.addScaledVector(chaser.vel,1/hz);
    }
    const ctrl=defending?chaser:i<steps?p:end;
    lens.update(camera,look,1/hz,i<0,w,h,S,ball,null,players,ctrl);
    camera.updateMatrixWorld();
    sample('ball',ball.pos);
    if(Math.abs(projected.x)<.48)assert(projected.y<.62,'ball behind score');
    if(defending)sample('user',ctrl.pos,1);
    if(ball.holder){
      sample('plant',ball.holder.pos);
      if(ball.holder.pos.x*side>1)sample('rim',rim);
    }
    if(i>=0)maxAngle=Math.max(maxAngle,q.angleTo(camera.quaternion)*hz);
    const {x,y,z}=camera.position;
    assert(!(Math.abs(x)>12.6&&Math.abs(x)<15.9&&Math.abs(z)<1.24&&y>2.75&&y<4.15),'through glass');
    q.copy(camera.quaternion);frames++;
  }
}
// A denied pass changes control one tick after the ball comes loose.
// Panning back to the passer for that one tick is especially visible
// at high frame rates. Cover the transition through both wings.
for(const side of [1,-1])for(const hz of [30,60,144,240])
for(const [w,h] of [[568,320],[844,390],[960,393]]){
  const camera=new PerspectiveCamera(34,w/h,.1,135);
  const q=camera.quaternion.clone(), look=new V(), lens=new FollowCamera();
  const actor=(x,z)=>({team:0,pos:new V(side*x,0,z),vel:new V(),onCourt:true});
  const a=actor(4.8,1.5),b=actor(4.4,-5.38);
  const S={phase:'live',poss:0,attack:[side,-side]};
  const ball={state:'pass',pass:{from:a,to:b,tgt:b.pos},pos:a.pos.clone(),vel:new V()};
  for(let i=-Math.round(.43*hz);i<hz*.25;i++){
    if(i===0){ball.state='loose';ball.pass=null;}
    ball.pos.lerpVectors(a.pos,b.pos,Math.min(.93,1+i/(hz*.5)));
    ball.pos.y=1.28;
    lens.update(camera,look,1/hz,false,w,h,S,ball,null,[a,b],i<=0?a:b);
    if(i>=0)maxAngle=Math.max(maxAngle,q.angleTo(camera.quaternion)*hz);
    q.copy(camera.quaternion);
    frames++;
  }
  // The last receiver can be 26 m beyond the end line. Replacing the
  // inbound descriptor, as on a guest, must not cut on every packet.
  for(const wing of [-1,1]){
    const inbound=[actor(-14.83,wing*1.9),actor(-11.8,wing*3.9),
      actor(7,wing*4.9),actor(10.86,wing*6.97),actor(9.5,-wing*3.2)];
    const thrower=inbound[0];
    S.phase='inbound';
    ball.holder=thrower;ball.state='held';ball.pos.copy(thrower.pos).setY(1.12);
    for(let i=0;i<hz*.15;i++){
      S.ib={team:0,kind:'baseline',thrower,spot:thrower.pos,step:'wait'};
      lens.update(camera,look,1/hz,i===0,w,h,S,ball,null,inbound,thrower);
      camera.updateMatrixWorld();
      for(const p of inbound){
        projected.copy(p.pos).setY(1.12).project(camera);
        assert(projected.z>0&&projected.z<1&&Math.abs(projected.y)<.89&&Math.abs(projected.x)<.9,
          JSON.stringify({projected,w,side,hz,wing,i}));
      }
      frames++;
    }
  }
}
// Both attacking directions, defenders straddling the line of sight.
// The defender's head must be clear of the near shoulder. Keep the
// spacing between the rim, player's shoes and screen edge for a low move.
for(const side of [-1,1])for(const hz of [30,60,144,240])
for(const [w,h] of [[568,320],[844,390],[960,393]])
for(const wing of [-1,0,1])for(const offset of [-.21,0,.21])for(const separation of [1.2,1.6,2.1]){
  const camera=new PerspectiveCamera(34,w/h,.1,135);
  const lens=new FollowCamera(),look=new V();
  const S={phase:'live',poss:0,attack:[side,-side]};
  const actor=(team,x,z)=>({team,pos:new V(side*x,0,z),vel:new V(),onCourt:true});
  const shooter=actor(0,5,wing*2.7),guard=actor(1,0,0);
  const rim=new V(side*BASKET_X,RIM_H,0);
  guard.pos.copy(shooter.pos).addScaledVector(rim.clone().sub(shooter.pos).setY(0).normalize(),separation);
  guard.pos.z+=offset;
  const ball={state:'held',holder:shooter,pos:shooter.pos.clone(),vel:new V()};
  ball.pos.y=.15;
  lens.update(camera,look,1/hz,true,w,h,S,ball,null,[shooter,guard],shooter);
  camera.updateMatrixWorld();
  const feet=projected.copy(shooter.pos).project(camera).y;
  projected.copy(shooter.pos).setY(1.88).project(camera);
  const size=(projected.y-feet)/2;
  const faceX=projected.x;
  const shoulder=new V(lens.rightX,0,lens.rightZ).multiplyScalar(.255);
  projected.copy(shooter.pos).add(shoulder).setY(1.88).project(camera);
  const half=Math.abs(projected.x-faceX);
  projected.copy(guard.pos).setY(1.79).project(camera);
  assert(Math.abs(projected.x-faceX)>half,'defender hidden behind shoulder');
  assert(size>.35&&size<.47,'matchup framing');
  projected.copy(rim).project(camera);
  assert(Math.max(Math.abs(projected.x),Math.abs(projected.y),Math.abs(feet))<.85);
  assert(Math.abs(projected.copy(ball.pos).project(camera).y)<.9);
  frames++;
}

// A defender shading the ball can force the handler to sweep from one
// hip to the other. The shot itself must not reverse the camera.
// Check projected clearance and lens rotation instead of a particular yaw.
for(const side of [1,-1])for(const hand of [1,-1])
for(const hz of [30,60,120,144,240])for(const [w,h] of [[568,320],[932,430]]){
  const camera=new PerspectiveCamera(34,w/h,.1,135),lens=new FollowCamera(),look=new V();
  const S={phase:'live',poss:0,attack:[side,-side]};
  const p={team:0,pos:new V(side*5.8,0,0),vel:new V(),onCourt:true};
  const guard={team:1,pos:new V(side*7.3,0,0),vel:new V(),onCourt:true};
  const ball={state:'held',holder:p,pos:new V(side*6.21,1.22,.15*hand*side),vel:new V()};
  const shoulder=new V(),centre=new V(),iron=new V(side*BASKET_X,RIM_H,0);
  let previous=0;
  for(let i=0;i<=Math.ceil(.5*hz);i++){
    const u=i/Math.ceil(.5*hz);
    if(i){
      p.action='shoot';
      guard.pos.z=.94*hand*side*u;
      guard.vel.z=1.88*hand*side;
      ball.pos.z=.15*hand*side*(1-2*u);
      ball.pos.y=1.22+1.29*u;
    }
    lens.update(camera,look,1/hz,!i,w,h,S,ball,null,[p,guard],p);
    camera.updateMatrixWorld();
    if(!i){
      centre.copy(p.pos).setY(ball.pos.y).project(camera);
      shoulder.set(lens.rightX,0,lens.rightZ).multiplyScalar(.29).add(p.pos).setY(ball.pos.y).project(camera);
      const pad=Math.abs(shoulder.x-centre.x);
      assert(Math.abs(projected.copy(ball.pos).project(camera).x-centre.x)>pad,'gather hidden behind chest');
    }
    const yaw=Math.atan2(lens.rightZ,lens.rightX);
    if(i)assert(Math.abs(yaw-previous)*hz<.5,'crossing defender whips the shot camera');
    previous=yaw;
    assert(Math.abs(projected.copy(iron).project(camera).x)<.86,'lost the rim');
    frames++;
  }
}
assert(maxAngle<3.6,maxAngle);
// A tip can leave the input marker on the passer for half a second
// on a delayed client. Stay with the loose ball across packet updates.
for(const side of [1,-1])for(const wing of [1,-1])
for(const hz of [30,60,120,144,240])for(const [w,h] of [[568,320],[844,390],[960,393]]){
  const camera=new PerspectiveCamera(34,w/h,.1,135),look=new V();
  const last=camera.quaternion.clone(),lens=new FollowCamera();
  const S={phase:'live',poss:1,attack:[-side,side]};
  const p={team:1,pos:new V(),vel:new V(),onCourt:true};
  const ball={pos:new V(),vel:new V(),state:'held',holder:p};
  let turn=0,edge=0;
  for(let i=-Math.round(.5*hz);i<hz*1.05;i++){
    const t=i/hz;
    const u=Math.max(0,Math.min(1,t/.61)),v=Math.max(0,t-.61);
    p.pos.set(side*(11.38-.46*u-1.6*v),0,wing*(4.58-.51*u-1.53*v));
    p.vel.set(.76*-side,0,-.85*wing);
    ball.pos.set(side*(11.18-2.77*u+2.1*v),1.48-1.55*v,
                 wing*(4.21-7.32*u-8.85*v));
    if(i>=0){
      ball.holder=null;
      ball.state=v>0?'loose':'pass';
    }
    const cue=v>0?{}:{from:p,tgt:{x:side*7.53,z:-wing*4.35}};
    lens.update(camera,look,1/hz,false,w,h,S,ball,null,[p],p,cue);
    camera.updateMatrixWorld();
    if(v>0){
      projected.copy(ball.pos).project(camera);
      edge=Math.max(edge,Math.abs(projected.x),Math.abs(projected.y));
      turn=Math.max(turn,last.angleTo(camera.quaternion)*hz);
    }
    last.copy(camera.quaternion);
    frames++;
  }
  assert(turn<3.6 && edge<.90,JSON.stringify({side,wing,hz,w,turn,edge}));
}
console.log('follow lens',frames,'samples, peak turn',maxAngle.toFixed(2),'rad/s');
