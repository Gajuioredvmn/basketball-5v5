// Constraints in the player's anatomical frame, in metres and radians.
// Soft zones are tuned for the court rig. Keep the mocap inside each zone.
import {B, clamp, qlog, qexp, qmul, qinvmul, qaxis, qrot, qnorm, qnlerp, qbetween} from './skel.js';

const t=new Float64Array(32);
const rad=Math.PI/180;
function soft(x,limit,zone){
  if(x<=limit-zone)return x;
  return limit-zone*Math.exp((limit-zone-x)/zone);
}
function range(x,lo,hi,zone){
  return x<0?-soft(-x,-lo,zone):soft(x,hi,zone);
}
function stepAngle(x,last,rate,dt){
  return last==null || dt<=0 || dt>.08 ? x : last+Math.sign(x-last)*soft(Math.abs(x-last),rate*dt,dt*rate*.45);
}
function child(body,bone) {
  const {D,P,c}=body,off=c.off,i=bone*3;
  qrot(t,24,D,4*(bone-1),off[i],off[i+1],off[i+2]);
  for(let j=0;j<3;j++)P[i+j]=P[i+j-3]+t[24+j];
}
// Redistribute excess trunk lean over the hip joints. Compensating the
// thighs in local space preserves the world orientation of both legs.
export function shareLean(L){
  qmul(t,0,L,4,L,8);qmul(t,0,t,0,L,12);
  qlog(t,4,t,0);
  const pitch=t[4],yaw=t[5],roll=t[6];
  const usage=Math.hypot(pitch/(pitch>0?1.01:.52),yaw/.96,roll/.68);
  if(usage<=.79)return;
  const f=1-soft(usage,1,.21)/usage;
  qexp(t,8,pitch*f,yaw*f,roll*f);
  qinvmul(t,12,t,8,t,0);
  // Remove the excess progressively instead of kinking one lumbar joint.
  const channels=[.28,.36,.36];
  for(let j=1;j<=3;j++) {
    qlog(t,16,L,4*j);
    const m=channels[j-1];
    qexp(L,4*j,t[16]-pitch*f*m,t[17]-yaw*f*m,t[18]-roll*f*m);
  }
  qmul(t,16,L,4,L,8);qinvmul(L,12,t,16,t,12);
  qexp(t,8,pitch*f*.66,yaw*f*.45,roll*f*.51);
  qmul(L,0,L,0,t,8);
  qinvmul(L,4*B.LUpLeg,t,8,L,4*B.LUpLeg);
  qinvmul(L,4*B.RUpLeg,t,8,L,4*B.RUpLeg);
}

// Project a small rotation onto an asymmetric joint envelope, then bound
// the angular velocity in the parent's moving frame.
function joint(D,bone,parent,limits,memory,dt,rate){
  const a=4*parent,b=4*bone;
  qinvmul(t,0,D,a,D,b);qlog(t,4,t,0);
  for(let j=0;j<3;j++) t[4+j]=range(t[4+j],limits[2*j]*rad,limits[2*j+1]*rad,.078);
  qexp(t,8,t[4],t[5],t[6]);
  if(memory[4] && dt>0 && dt<.08) {
    let dot=0;
    for(let i=0;i<4;i++)dot+=t[8+i]*memory[i];
    const angle=2*Math.acos(Math.min(1,Math.abs(dot)));
    const step=soft(angle,rate*dt,rate*dt*.45);
    if(angle>step)qnlerp(t,8,memory,0,t,8,step/angle);
  }
  for(let i=0;i<4;i++)memory[i]=t[8+i];
  memory[4]=1;
  qmul(D,b,D,a,t,8);qnorm(D,b);
}
const ankle=[-39,55,-30,30,-24,24],toe=[-38,17,-6,6,-7,7];
export function legState(){
  return {ankle:new Float32Array(5),toe:new Float32Array(5)};
}
// Run once per simulation tick, *after* the iterative foot IK. A second
// pass of IK within the tick must not consume another frame of motion.
export function finishLeg(body,h,state,dt,track) {
  const {D,P}=body,hip=h?B.RUpLeg:B.LUpLeg;
  const thigh=4*hip,shin=thigh+4;
  qinvmul(t,0,D,thigh,D,shin);
  qrot(t,4,t,0,0,1,0);
  const bend=Math.atan2(Math.hypot(t[4],t[6]),t[5]);
  const foot=(hip+2)*3,base=3*hip;
  const dx=P[foot]-P[base],dy=P[foot+1]-P[base+1],dz=P[foot+2]-P[base+2];
  const length=Math.hypot(dx,dy,dz)||1;
  const a=-body.c.off[base+4],b=-body.c.off[base+7];
  const speed=track?Math.hypot(track[3],track[5]):0;
  const swing=clamp((speed-.034)/.084);
  const goal=soft(Math.max(bend,.85*swing),141*rad,.11);
  let angle=stepAngle(goal,state.flex,14,dt);
  // Flex rather than drive a planted shoe through the ground. Keep the
  // IK ray fixed, including during a pivot when the pelvis spins rapidly.
  const floor=body.c.jp[foot+1];
  const distance=dy<0 ? (P[base+1]-floor)*length/-dy : a+b;
  if(distance<a+b){
    const flex=Math.acos(clamp((distance*distance-a*a-b*b)/(2*a*b),-1,1));
    angle=Math.max(angle,stepAngle(flex,state.flex,16,dt));
  }
  const previous=state.flex;
  state.flex=angle;
  const targetTwist=range(2*Math.atan2(t[1]*Math.sign(t[3]),Math.abs(t[3])),-.11,.11,.04);
  const twist=state.twist=stepAngle(targetTwist,state.twist,3,dt);
  qaxis(t,8,1,0,0,angle);qaxis(t,12,0,1,0,twist);
  qmul(t,8,t,8,t,12);
  // Limit axial twist of the thigh in pelvis space. Keep the foot on
  // target by applying the same shortest-arc correction to both segments.
  qinvmul(t,12,D,0,D,thigh);qlog(t,16,t,12);
  const y=range(t[17],-.96,.96,.12);
  qexp(t,12,t[16],y,t[18]);
  qmul(D,thigh,D,0,t,12);qmul(D,shin,D,thigh,t,8);
  qrot(t,0,D,thigh,0,-a,0);qrot(t,4,D,shin,0,-b,0);
  qbetween(t,12,t[0]+t[4],t[1]+t[5],t[2]+t[6],dx,dy,dz);
  qmul(D,thigh,t,12,D,thigh);qmul(D,shin,t,12,D,shin);
  child(body,hip+1);child(body,hip+2);
  joint(D,hip+2,hip+1,ankle,state.ankle,dt,13);
  joint(D,hip+3,hip+2,toe,state.toe,dt,10);
  child(body,hip+3);
  // A moving foot must clear the court all the way to the toe. Use
  // spare knee travel before translating the pelvis of a planted athlete.
  const clearance=.066*swing*swing*(3-2*swing);
  const need=Math.max(body.c.jp[foot+1]-P[foot+1],body.c.jp[foot+4]-P[foot+4])+clearance;
  if(need>.0001 && dy<0){
    const reach=(P[base+1]-P[foot+1]-need)*length/-dy;
    const flex=Math.acos(clamp((reach*reach-a*a-b*b)/(2*a*b),-1,1));
    const ceiling=previous==null || dt<=0 || dt>.08 ? 2.45 : Math.min(2.45,previous+dt*16);
    const more=clamp(flex-angle,0,Math.max(0,ceiling-angle));
    if(more>0){
      const phase=v=>Math.atan2(b*Math.sin(v),a+b*Math.cos(v));
      const tilt=phase(angle)-phase(angle+more);
      qaxis(t,0,1,0,0,tilt);qmul(D,thigh,D,thigh,t,0);
      qaxis(t,0,1,0,0,angle+more);qaxis(t,4,0,1,0,twist);
      qmul(t,8,t,0,t,4);qmul(t,0,D,thigh,t,8);

      for(let i=0;i<4;i++)D[shin+i]=t[i];
      child(body,hip+1);child(body,hip+2);child(body,hip+3);
      state.flex=angle+more;
    }
  }
  return Math.max(0,body.c.jp[foot+1]-P[foot+1]+.032*swing,body.c.jp[foot+4]-P[foot+4]+.032*swing);
}

// When a catch folds the forearm back onto the upper arm, open both
// segments around the bend axis. Keep the palm facing the same direction.
export function unfoldElbow(body,h){
  const {P,D}=body,a=h?B.RArm:B.LArm,i=3*a,j=i+3;
  const x=P[j]-P[i],y=P[j+1]-P[i+1],z=P[j+2]-P[i+2];
  const u=P[j+3]-P[j],v=P[j+4]-P[j+1],w=P[j+5]-P[j+2];
  const dot=x*u+y*v+z*w;
  if(dot>=0)return false;
  const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u,len=Math.hypot(nx,ny,nz);
  const angle=Math.atan2(len,dot),excess=angle-soft(angle,151*rad,.15);
  if(excess<1e-6 || len<1e-8)return false;
  for(let k=0;k<2;k++){
    qaxis(t,0,nx/len,ny/len,nz/len,(k?-.5:.5)*excess);
    qmul(D,4*(a+k),t,0,D,4*(a+k));qnorm(D,4*(a+k));
    child(body,a+k+1);
  }
  return true;
}

// Sweep the free hand and inner arm past the garment before smoothing.
// Capsule radii include the cloth allowance. Solve a rotation around the
// shoulder so the forearm cannot grow during a change of dribbling hand.
export function clearKit(actor,h,held){
  const {body}=actor,{P,D}=body,k=body.c.H/2.14;
  const a=h?11:7,s=3*a,w=s+6,sg=h?-1:1;
  const sx=P[s],sy=P[s+1],sz=P[s+2];
  const fy=P[s+4]-sy;
  // Don't move an overhead grip or an arm already high above the armhole.
  if(fy>.02*k && P[w+1]>sy)return;
  let turn=0,rx=0,ry=0,rz=0;
  const low=P[w+1] < P[1]+.21*k || P[s+4] < P[1]+.2*k;
  // When the hand is returning from a low dribble, its elbow can approach
  // the thigh from behind. Route the arm on the same side of the knee as
  // the previous pose, even if the raw target has already crossed the leg.
  const prior=actor.motionHistory;
  const pi=h*12;
  const tx0=prior[pi]+prior[pi+6],ty0=prior[pi+1]+prior[pi+7],tz0=prior[pi+2]+prior[pi+8];
  let thigh=false;
  function sample(x,y,z,r,upper){
    const X=x-sx,Y=y-sy,Z=z-sz;
    for(let i=0;i<=(low?4:2);i++){
      if(upper && i>=3)break;
      const j=(i<3?i:i===3?14:18)*3;
      const ax=x-P[j],ay=y-P[j+1],az=z-P[j+2];
      const dx=P[j+3]-P[j],dy=P[j+4]-P[j+1],dz=P[j+5]-P[j+2];
      const u=clamp((ax*dx+ay*dy+az*dz)/(dx*dx+dy*dy+dz*dz+1e-8));
      let nx=ax-u*dx,ny=ay-u*dy,nz=az-u*dz;
      const R=k*(r+(i<3?.210+.008*i:.182-.012*u));
      const d=nx*nx+ny*ny+nz*nz;
      if(d>=R*R || d<1e-9)continue;
      const l=Math.sqrt(d);
      if(i>=3 && l<R*.76 && tx0*tx0+ty0*ty0+tz0*tz0>.05){
        const px=sx+tx0-P[j],py=sy+ty0-P[j+1],pz=sz+tz0-P[j+2];
        const t0=clamp((px*dx+py*dy+pz*dz)/(dx*dx+dy*dy+dz*dz+1e-8));
        const qx=px-t0*dx,qy=py-t0*dy,qz=pz-t0*dz;
        const wl=clamp(1-l/(.76*R))*.84;
        const blend=wl*l/(Math.hypot(qx,qy,qz)||1);
        nx=(1-wl)*nx+blend*qx;ny=(1-wl)*ny+blend*qy;nz=(1-wl)*nz+blend*qz;
      }
      const tx=Y*nz-Z*ny,ty=Z*nx-X*nz,tz=X*ny-Y*nx;
      const gain=Math.hypot(tx,ty,tz);
      if(gain<1e-5)continue;
      const weight=upper?1:held?(i>=3?.97:.72):1.14;
      const theta=weight*(R-l)/Math.max(.19*k,gain/l);
      if(theta>turn){
        thigh=i>=3;
        turn=theta;rx=tx/gain;ry=ty/gain;rz=tz/gain;
      }
    }
  }
  for(let iter=0;iter<3;iter++){
    turn=0;
    const fx=P[s+3]-sx,fy=P[s+4]-sy,fz=P[s+5]-sz;
    sample(sx+fx*.56,sy+fy*.56,sz+fz*.56,.088,true);
    sample(sx+fx,sy+fy,sz+fz,.063,false);
    for(let i=1;i<=3;i++){
      const u=i/3;
      sample(P[s+3]+u*(P[w]-P[s+3]),P[s+4]+u*(P[w+1]-P[s+4]),P[s+5]+u*(P[w+2]-P[s+5]),.065-.019*u,false);
    }
    for(let i=0;i<5;i++){
      const d=i===0?.075:i<=2?.13:.183;
      qrot(t,0,D,4*(a+2),sg*d*k,-.014*k,i===0?0:(i%2?.031:-.031)*k);
      sample(P[w]+t[0],P[w+1]+t[1],P[w+2]+t[2],i<3?.036:.024,false);
    }
    if(turn<.002)return iter>0;
    turn=soft(turn,thigh?(held?.21:.24):(held?.095:.19),.03);
    actor.turnArm(h,rx*turn,ry*turn,rz*turn);
    if(!thigh && (held || iter))break;
  }
  return true;
}

// During a change of direction the centre of mass leads the next step.
// Filter the load in court coordinates so a turn does not flip its sign.
// The leg IK is evaluated after this offset and retains the planted feet.
export function shiftWeight(anim,dt) {
  const {sim,root,b,act}=anim;
  const q=anim.balance || (anim.balance=new Float32Array(3));
  if(anim.fresh || dt<=0 || dt>.08 || anim.pin || anim.hipY || anim.fall){
    q.fill(0);return;
  }
  const support=!act && !anim.air && anim.airH<=.001 && !anim.over;
  const rate=support?1-Math.exp(-dt*15):1-Math.exp(-dt*24);
  const force=Math.hypot(sim.ax,sim.az);
  const weight=support ? .083/Math.max(force,9) : 0;
  q[0]+=(sim.ax*weight-q[0])*rate;
  q[1]+=(sim.az*weight-q[1])*rate;
  const speed=Math.hypot(sim.vx,sim.vz);
  const stop=clamp(-(sim.ax*sim.vx+sim.az*sim.vz)/(Math.max(1.2,speed)*10));
  const dip=support?Math.min(.027,.019*stop+.009*clamp(force/10)):0;
  q[2]+=(dip-q[2])*(1-Math.exp(-dt*(dip>q[2]?18:10)));
  const x=q[0],z=q[1];
  if(Math.abs(x)+Math.abs(z)+q[2]<.00005)return;
  const cs=Math.cos(root.yaw),sn=Math.sin(root.yaw);
  b.root[0]+=.22*x*anim.k;b.root[2]+=.22*z*anim.k;
  b.root[1]-=q[2]*anim.k;
  const pitch=z*cs+x*sn,roll=z*sn-x*cs;
  for(let j=1;j<=3;j++){
    const w=j===1 ? .42 : j===2 ? .34 : .24;
    qexp(t,0,pitch*w,0,roll*w);
    qmul(b.L,4*j,t,0,b.L,4*j);
  }
}
