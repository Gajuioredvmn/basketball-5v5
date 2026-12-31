import {footprint} from './sole.js';
import {rangeDrive} from './shot-form.js';
import {fingerSpread} from './hand-poses.js';
import {len2,len3} from './skel.js';
// Constraints in the player's anatomical frame, in metres and radians.
// Soft zones are tuned for the court rig. Keep the mocap inside each zone.
import {B, clamp, smooth, wrap, qlog, qexp, qmul, qinvmul, qaxis, qrot, qnorm, qnlerp, qbetween} from './skel.js';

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
  const usage=len3(pitch/(pitch>0?1.01:.52),yaw/.96,roll/.68);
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
// A cuff sweep or a late flexion adjustment can rotate the shin
// under a planted shoe after the normal ankle pass. Correct only the
// excess, carry the forefoot and feed back the displayed orientation.
// Do not advance the motion filter for a second time in the same tick.
function followShin(body,hip,motion){
  // Before the first leg update there is no ankle envelope in memory.
  // Keep the authored footprint until that initial pose has been solved.
  if(!motion?.ankle?.[4])return;
  const {D}=body,a=4*hip+4,b=a+4;
  qinvmul(t,0,D,a,D,b);qlog(t,4,t,0);
  const x=clamp(t[4],ankle[0]*rad,ankle[1]*rad);
  const y=clamp(t[5],ankle[2]*rad,ankle[3]*rad);
  const z=clamp(t[6],ankle[4]*rad,ankle[5]*rad);
  if(Math.abs(x-t[4])+Math.abs(y-t[5])+Math.abs(z-t[6])<1e-5)return;
  qinvmul(t,8,D,b,D,b+4);
  qexp(motion.ankle,0,x,y,z);
  qmul(D,b,D,a,motion.ankle,0);qnorm(D,b);
  qmul(D,b+4,D,b,t,8);qnorm(D,b+4);
  child(body,hip+3);
}

export function legState(){
  return {ankle:new Float32Array(5),toe:new Float32Array(5)};
}
// Run once per simulation tick, *after* the iterative foot IK. A second
// pass of IK within the tick must not consume another frame of motion.
export function finishLeg(body,h,state,dt,track,releaseKnee=0,plant=0) {
  const {D,P}=body,hip=h?B.RUpLeg:B.LUpLeg;
  const thigh=4*hip,shin=thigh+4;
  qinvmul(t,0,D,thigh,D,shin);
  qrot(t,4,t,0,0,1,0);
  const bend=Math.atan2(len2(t[4],t[6]),t[5]);
  const foot=(hip+2)*3,base=3*hip;
  const dx=P[foot]-P[base],dy=P[foot+1]-P[base+1],dz=P[foot+2]-P[base+2];
  const length=len3(dx,dy,dz)||1;
  const a=-body.c.off[base+4],b=-body.c.off[base+7];
  // A planted chase toe overrides the velocity of the preceding swing.
  const speed=track?(1-plant)*len2(track[3],track[5]):0;
  const swing=clamp((speed-.034)/.084);
  // A fast foot about to plant or roll off its toe can be almost
  // straight. Keep the clearance floor for the high recovery swing.
  const goal=soft(Math.max(bend,.85*swing*(1-.75*releaseKnee)),141*rad,.11);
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
  // Include the ordinary joint update in the toe's approach budget.
  const prev=state.toe;
  state.toePitch=prev[4] ? 2*Math.atan2(prev[0]*Math.sign(prev[3]),Math.abs(prev[3])) : null;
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
      followShin(body,hip,state);
      state.flex=angle+more;
    }
  }
  state.braceBase=state.flex;state.rollUsed=0;
  return Math.max(0,body.c.jp[foot+1]-P[foot+1]+.032*swing,body.c.jp[foot+4]-P[foot+4]+.032*swing);
}

// Some signature jumpers enter after the last tagged running contact.
// Keep the existing support through the first frame of the gather and
// find the arriving shoe if the capture lost both contacts before lift.
export function gatherBase(anim){
  const A=anim.act;
  if(!A?.pullUp || !anim.b.c.build?.parts || A.ev.off==null || A.air ||
     anim.f>=A.ev.off || anim.pin || anim.fall)return;
  const {b:{P,c},feet}=anim;
  if(A.stopFoot==null){
    A.stopFoot=-1;
    for(let h=0;h<2;h++){
      const i=h?63:51,F=feet[h];
      if(!F.sole && P[i+1]-c.toeY<.018)
        F.sole={x:P[i],z:P[i+2],dx:0,dz:0};
    }
    const end=Math.min(A.c.e,Math.ceil(A.ev.off));
    for(let f=Math.max(Math.floor(A.from),end-5);f<end;f++)
      if(anim.db.K[f]&3)return;
    // Transfer from a single running contact to the opposite foot.
    // Mirror the captured support along with the shooter's stance.
    for(let f=end-6;f>=Math.floor(A.from);f--){
      const mask=anim.db.K[f]&3;
      if(!mask)continue;
      if(mask!==3)A.stopFoot=(mask===1?1:0)^Number(!!A.mir);
      break;
    }
    if(A.stopFoot<0)A.stopFoot=Math.min(P[61]-c.ankleY,P[64]-c.toeY)<
      Math.min(P[49]-c.ankleY,P[52]-c.toeY) ? 1 : 0;
  }
  const h=A.stopFoot;
  if(h<0)return;
  const i=h?63:51,low=P[i+1]-c.toeY;
  if(low<.054*anim.k || anim.f>=A.ev.off-6){
    if(h)anim.a.c1=1;else anim.a.c0=1;
  }
}

// Limiting the ankle and knee after IK can displace a loaded sole by
// a few millimetres. Keep its contact point across ticks. Rotate the
// entire leg about the hip so all joint angles and lengths survive.
export function steadySole(anim,h,dt) {
  const {P,D,c}=anim.b,F=anim.feet[h],k=anim.k;
  const hip=h?B.RUpLeg:B.LUpLeg,i=hip*3,foot=i+6,toe=i+9;
  const toeHeight=P[toe+1]-c.jp[toe+1],heelHeight=P[foot+1]-c.jp[foot+1];
  // As the player accelerates out of a stop the brake weight vanishes
  // before the first running step. Keep the sole steady through that
  // stance, up to toe-off. A deliberate pivot uses its own contact point.
  const stride=anim.load?.replant>0 && !anim.act && !anim.pvOn && !anim.air;
  const loaded=F.lock && !F.st && !anim.act?.air && !anim.pin && !anim.fall &&
    (stride || anim.load?.brake>.045 || anim.hit || anim.act?.gatherVelocity || anim.landing) &&
    Math.min(toeHeight,heelHeight)<.035*k && dt>0 && dt<=.08;
  let anchor=F.sole;
  if(!anchor){
    if(!loaded)return 0;
    anchor=F.sole={x:P[toe],z:P[toe+2],dx:0,dz:0};
  }
  const dx=anchor.x-P[toe],dz=anchor.z-P[toe+2],len=len2(dx,dz);
  if(loaded){
    // Hold the toe through weight transfer. Allow gradual yield near the
    // end of the leg's reach, then blend out as the step actually lifts.
    const scale=soft(len,.034*k,.009*k)/(len||1);
    anchor.dx=dx*scale;anchor.dz=dz*scale;
  }else{
    const retain=Math.exp(-dt*42);
    anchor.dx*=retain;anchor.dz*=retain;
    if(Math.abs(anchor.dx)+Math.abs(anchor.dz)<.0001){F.sole=null;return 0;}
  }
  const x=P[toe]-P[i],y=P[toe+1]-P[i+1],z=P[toe+2]-P[i+2];
  const u=x+anchor.dx,v=z+anchor.dz,yy=y*y+x*x+z*z-u*u-v*v;
  if(y>-.34*k || yy<.09*k*k){F.sole=null;return 0;}
  qbetween(t,0,x,y,z,u,-Math.sqrt(yy),v);
  for(let j=hip;j<=hip+3;j++){
    qmul(D,j*4,t,0,D,j*4);
    if(j>hip)child(anim.b,j);
  }
  anchor.x=P[toe];anchor.z=P[toe+2];
  return Math.max(0,c.jp[foot+1]-P[foot+1],c.jp[toe+1]-P[toe+1]);
}

// When a catch folds the forearm back onto the upper arm, open both
// segments around the bend axis. Keep the palm facing the same direction.
export function unfoldElbow(body,h,max=151){
  const {P,D}=body,a=h?B.RArm:B.LArm,i=3*a,j=i+3;
  const x=P[j]-P[i],y=P[j+1]-P[i+1],z=P[j+2]-P[i+2];
  const u=P[j+3]-P[j],v=P[j+4]-P[j+1],w=P[j+5]-P[j+2];
  const dot=x*u+y*v+z*w;
  if(dot>=0)return false;
  const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u,len=len3(nx,ny,nz);
  const angle=Math.atan2(len,dot),excess=angle-soft(angle,max*rad,.15);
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
  const prior=actor.motionHistory;if(!prior)return;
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
      // Leave room for the flared hem as a free hand swings past the knee.
      const hem=!held && i>=3 && r<=.036 ? .014*u : 0;
      const R=k*(r+(i<3?.210+.008*i:.182-.012*u+hem));
      const d=nx*nx+ny*ny+nz*nz;
      if(d>=R*R || d<1e-9)continue;
      const l=Math.sqrt(d);
      if(i>=3 && l<R*.76 && tx0*tx0+ty0*ty0+tz0*tz0>.05){
        const px=sx+tx0-P[j],py=sy+ty0-P[j+1],pz=sz+tz0-P[j+2];
        const t0=clamp((px*dx+py*dy+pz*dz)/(dx*dx+dy*dy+dz*dz+1e-8));
        const qx=px-t0*dx,qy=py-t0*dy,qz=pz-t0*dz;
        const wl=clamp(1-l/(.76*R))*.84;
        const blend=wl*l/(len3(qx,qy,qz)||1);
        nx=(1-wl)*nx+blend*qx;ny=(1-wl)*ny+blend*qy;nz=(1-wl)*nz+blend*qz;
      }
      const tx=Y*nz-Z*ny,ty=Z*nx-X*nz,tz=X*ny-Y*nx;
      const gain=len3(tx,ty,tz);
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

// At the end of a stride the heel can still be several centimetres up.
// Rotate the ankle around the toe before allowing the loaded shoe to slip.
// The leg and foot keep their rest lengths. If both the knee and heel run
// out of travel, the unabsorbed translation stays with the shoe.
export function braceLeg(anim,h,dx,dz){
  const {b,k}=anim,{P,D,c}=b,foot=anim.feet[h],m=foot.motion;
  const chase=anim.act?.chase;
  // A running contest can load the opposite shoe to the source clip.
  // The plant is still grounded during the jump's approach. Absorb
  // a late shoulder check at the knee before the toe leaves the floor.
  const load=chase && chase.foot===h && anim.f<anim.act.ev.off
    ? smooth(.56,.98,chase.plantWeight) : 0;
  if(!c.build?.parts || (!load && (!foot.lock || foot.st || anim.act?.air)) ||
     anim.pin || anim.fall || anim.hipY || !m || !Number.isFinite(m.flex))return false;
  const hip=h?B.RUpLeg:B.LUpLeg,i=hip*3,j=i+6;
  const height=Math.min(P[j+1]-c.ankleY,P[j+4]-c.toeY)/k;
  const dt=anim.supportDt||1/60;
  const grip=(1-smooth(.014,.05,height))*Math.min(1,5.2*k*dt/len2(dx,dz))*(load || 1);
  if(grip<.001)return false;
  const x=P[j]-P[i],y=P[j+1]-P[i+1],z=P[j+2]-P[i+2];
  const a=-c.off[i+4],bLen=-c.off[i+7],bend=m.flex;
  let u=x-dx*grip,w=y,v=z-dz*grip;
  // Share one flexion budget between all defenders in the same tick.
  const travel=Math.min(.24,9*dt),start=m.braceBase??bend;
  // Rest offsets on the two sides are not exactly vertical. In the
  // thigh frame the shin rotates about X after axial twist. Expanding
  // |upper + Rx(flex) * Ry(twist) * lower|² gives a shifted cosine.
  const o=c.off,ax=o[i+3],ay=o[i+4],az=o[i+5];
  qaxis(t,0,0,1,0,m.twist);
  qrot(t,4,t,0,o[j],o[j+1],o[j+2]);
  const bx=t[4],by=t[5],bz=t[6],cos=ay*by+az*bz,sin=az*by-ay*bz;
  const zero=Math.atan2(sin,cos);
  const base=(ax+bx)**2+ay*ay+az*az+by*by+bz*bz,links=2*len2(cos,sin);
  const min2=base+links*Math.cos(Math.min(2.46,start+travel)-zero);
  const max2=base+links*Math.cos(Math.max(0,zero,start-travel)-zero);
  const d2=u*u+w*w+v*v,goal=clamp(d2,min2,max2);
  const thigh=hip*4,shin=thigh+4,ankle=shin+4;
  if(Math.abs(d2-goal)>.000001 && P[j+4]-c.toeY<.022*k){
    const tx=P[j+3]-P[j],ty=P[j+4]-P[j+1],tz=P[j+5]-P[j+2];
    const flat=len2(tx,tz),r=len2(ty,flat);
    if(flat>.02 && r>.04){
      const ax=tx/flat,az=tz/flat,p=(u+tx)*ax+(v+tz)*az,q=w+ty;
      const pitch=Math.atan2(ty,flat),budget=Math.max(0,Math.min(.13,7.5*dt)-(m.rollUsed||0));
      const floor=Math.asin(clamp((P[j+4]-c.ankleY)/r,-1,1));
      // The squared hip-to-ankle length is a sinusoid in shoe pitch.
      // Pick the nearest solution on the current side of its extremum.
      const mid=Math.atan2(q,p);
      const phase=pitch-mid;
      const arc=Math.acos(clamp((p*flat+q*ty+(d2-goal)*.5)/(r*len2(p,q)||1),-1,1));
      const delta=clamp(Math.sign(phase)*arc-phase,-budget,Math.max(0,Math.min(budget,floor-pitch)));
      if(Math.abs(delta)>.00001){
        const s=r*Math.cos(pitch+delta),nx=s*ax,ny=r*Math.sin(pitch+delta),nz=s*az;
        u+=tx-nx;w+=ty-ny;v+=tz-nz;
        qbetween(t,0,tx,ty,tz,nx,ny,nz);
        qmul(D,ankle,t,0,D,ankle);qmul(D,ankle+4,t,0,D,ankle+4);
        m.rollUsed=(m.rollUsed||0)+Math.abs(delta);
      }
    }
  }
  const plane=len2(u,v);
  const scale=clamp(plane,Math.sqrt(Math.max(0,min2-w*w)),Math.sqrt(Math.max(0,max2-w*w)));
  if(plane>.00001){u*=scale/plane;v*=scale/plane;}
  else {const dir=len2(x,z);u=dir?x*scale/dir:scale;v=dir?z*scale/dir:0;}
  const angle=zero+Math.acos(clamp((u*u+w*w+v*v-base)/links,-1,1));
  const phase=r=>Math.atan2(bLen*Math.sin(r),a+bLen*Math.cos(r));
  qaxis(t,0,1,0,0,phase(bend)-phase(angle));
  qmul(D,thigh,D,thigh,t,0);
  qaxis(t,0,1,0,0,angle);qaxis(t,4,0,1,0,m.twist);
  qmul(t,8,t,0,t,4);qmul(D,shin,D,thigh,t,8);
  qrot(t,0,D,thigh,ax,ay,az);
  qrot(t,4,D,shin,o[j],o[j+1],o[j+2]);
  qbetween(t,0,t[0]+t[4],t[1]+t[5],t[2]+t[6],u,w,v);
  qmul(D,thigh,t,0,D,thigh);qmul(D,shin,t,0,D,shin);
  // separateBody already shifted all the joints. Recover the
  // point touching the floor immediately before this particular hit.
  const preX=P[j+3]-dx,preZ=P[j+5]-dz;
  child(b,hip+1);child(b,hip+2);child(b,hip+3);
  followShin(b,hip,m);
  // Separation happens after steadySole. Reuse the actual point of
  // support, including any unavoidable yield, on the next simulation tick.
  const anchor=foot.sole || (foot.sole={dx:0,dz:0});
  anchor.x=P[j+3];anchor.z=P[j+5];
  if(load>.98 && height<.022 && (grip<.999 || Math.abs(plane-scale)>.001*k)){
    // Yield only the unabsorbed part of this hit. The displayed toe
    // can already be offset from the target by the ankle roll. Using
    // its absolute position would feed that offset back into the next
    // plant, even at right angles to the contact.
    const ex=anchor.x-preX,ez=anchor.z-preZ;
    if(ex*ex+ez*ez>(.009*k)**2){
      chase.markX+=ex;
      chase.markZ+=ez;
    }
  }
  m.flex=angle;
  anim.braced=true;
  qinvmul(m.ankle,0,D,shin,D,ankle);
  return true;
}

// The end of a flight is a time marker, not necessarily a tagged step.
// Find the first reachable sole under the descending pelvis. Leave the
// trailing leg free for the next stride rather than pinning both shoes.
export function startLanding(anim,speed) {
  if(!anim.b.c.build?.parts || anim.pin || anim.hipY)return;
  // A shot may finish on the landing tick, before the next possession
  // update. Its pre-jump pivot cannot still be a support constraint.
  anim.pvOn=false;
  anim.pvH=-1;
  const travel=len2(anim.vx,anim.vz);
  const weight=smooth(.65,3.7,speed);
  anim.landing={age:0,foot:-1,hold:0,load:0,weight,stance:0,bias:0,fold:0,rise:0,tail:1,
    x:anim.vx/Math.max(2.4,travel),z:anim.vz/Math.max(2.4,travel)};
}

function settleLanding(anim,dt){
  const l=anim.landing;
  if(!l)return;
  if(anim.air || anim.airH>.001 || anim.act?.air || (anim.pvOn && !anim.act) || anim.fall || l.age>.38){
    anim.landing=null;return;
  }
  const {P,c}=anim.b,k=anim.k;
  l.age+=dt;
  if(l.foot<0 && l.age<.145){
    let best=-Infinity,choice=-1;
    for(let h=0;h<2;h++){
      const i=(h?B.RFoot:B.LFoot)*3,F=anim.feet[h];
      const height=Math.min(P[i+1]-c.ankleY,P[i+4]-c.toeY)/k;
      const tagged=h?anim.a.c1:anim.a.c0;
      if(F.st || !F.track)continue;
      // P is still the preceding pose. Anticipate one 60 Hz sample of
      // descent from the filtered ankle velocity, never a rising foot.
      const descent=clamp(-(F.track[4]??0)/k,0,.043);
      if(height>(tagged ? .13 : .063+descent))continue;
      const lead=((P[i]-P[0])*l.x+(P[i+2]-P[2])*l.z)/k;
      // A predicted reach must not steal support from the closer foot.
      const priority=tagged ? .11 : height<=.063 ? 0 : -.06;
      const score=priority+clamp(lead,-.35,.35)*.07-height+descent*.5;
      if(score>best){best=score;choice=h;}
    }
    if(choice>=0){
      l.foot=choice;
      // A fadeaway lands on the lead foot before the trailing one.
      // The decrement below accounts for the *preceding* interval.
      // Start its support clock on this contact, even at 30 Hz.
      l.hold=anim.act?.fadeAway ? .15+dt : .152-.046*len2(l.x,l.z);
    }
  }
  if(l.foot<0)return;
  const foot=anim.feet[l.foot];
  if(foot.st || (l.hold>0 && foot.lock && foot.held>.055 &&
      len2(foot.lx-P[0],foot.lz-P[2])>.62*k))l.hold=0;
  else l.hold=Math.max(0,l.hold-dt);
  // Start the pulse on support, not on the clip's landing marker. The
  // two can be several ticks apart when a trailing foot is still high.
  const left=planted(anim,0),right=planted(anim,1);
  const contact=Math.max(left,right);
  if(!l.stance && contact<.08)return;
  const age=l.stance+=dt;
  const envelope=smooth(0,.058,age)*(1-smooth(.085,.27,age));
  const target=contact*envelope*l.weight;
  const response=1-Math.exp(-dt*(target>l.load?35:21));
  l.load+=(target-l.load)*response;
  // Equal simultaneous contacts must not always tip the hips to the
  // left. Shift toward the loaded shoe and recenter as the other plants.
  l.bias+=((left-right)*envelope*l.weight-l.bias)*response;
  // The chest lags the pelvis on both compression and recovery. Leave
  // the actual knee bend to the motion clip and Animator.sinkY.
  l.fold+=(l.load-l.fold)*(1-Math.exp(-dt*28));
  // Return a little height as the knees extend. Retain flexion on the
  // straighter support leg and never stack lift onto a rising spring.
  const release=smooth(.135,.25,age)*(1-smooth(.25,.355,age));
  let rise=0;
  if(release && contact && !anim.over){
    const a=left ? anim.feet[0].motion?.flex : 1;
    const b=right ? anim.feet[1].motion?.flex : 1;
    const reserve=smooth(.26,.50,Math.min(a||0,b||0));
    rise=release*contact*reserve*Math.max(0,.011*l.weight-Math.abs(anim.imp||0)*.28);
  }
  l.rise+=(rise-l.rise)*(1-Math.exp(-dt*38));
  l.tail=1-smooth(.30,.38,l.age);
}

// Only a new closing impulse excites the body. Resting contact or two
// players running together must not act like a fresh hit every frame.
export function absorbContact(anim,other,nx,nz,closing,share) {
  if(anim.pin || anim.hipY || anim.fall || !anim.b.c.build?.parts)return;
  const pairs=anim.contacts || (anim.contacts=new WeakMap());
  let pair=pairs.get(other);
  if(!pair){pair={t:-1,peak:0};pairs.set(other,pair);}
  // A player can lose speed, brace, then drive again while still touching
  // the screen. Only time with a real approach counts towards the latch.
  if(closing<=.65)return;
  if(anim.t-pair.t>.115)pair.peak=0;
  pair.t=anim.t;
  const strength=smooth(.65,5.3,closing);
  const add=(strength-pair.peak)*(.25+.75*smooth(0,.84,share));
  pair.peak=Math.max(strength,pair.peak);
  if(add<=0)return;
  const hit=anim.hit || (anim.hit={
    x:0,z:0,vx:0,vz:0,step:false,impact:0,rate:0,side:0,
    twist:0,spin:0,hipX:0,hipZ:0,sag:0,shoulders:0
  });
  const airborne=anim.air || anim.airH>.001 || anim.act?.air;
  const force=add*(airborne ? .28 : anim.act ? .55 : 1);
  hit.vx+=nx*force*30; hit.vz+=nz*force*30;
  // Tangential relative speed gives an off-centre hit its handedness.
  // Opposed pushes cancel in translation, but both compress the stance.
  const v=other.sim;
  const slip=v ? nx*(v.vz-anim.sim.vz)-nz*(v.vx-anim.sim.vx) : 0;
  hit.spin+=force*4.1*clamp(slip/3.8,-1,1);
  hit.rate+=46*force;
  if(force>.46)hit.step=true;
}

// Exact damped oscillator in court space. The peak follows contact by
// ~84 ms, with a small counter-movement before the chest settles.
function recover(anim,dt) {
  const h=anim.hit;
  const e=Math.exp(-9*dt),s=Math.sin(10*dt)/10,c=Math.cos(10*dt);
  // Sum simultaneous hits before bounding the result. Two defenders
  // coming from opposite sides must not favour the last one processed.
  const scale=30/Math.max(30,len2(h.vx,h.vz));
  h.vx*=scale;h.vz*=scale;
  h.spin=clamp(h.spin,-4.1,4.1);
  const x=h.x,z=h.z,turn=h.twist;
  h.twist=e*((c+9*s)*turn+s*h.spin);
  h.spin=e*((c-9*s)*h.spin-181*s*turn);
  h.x=e*((c+9*s)*x+s*h.vx);
  h.z=e*((c+9*s)*z+s*h.vz);
  h.vx=e*((c-9*s)*h.vx-181*s*x);
  h.vz=e*((c-9*s)*h.vz-181*s*z);
  const m=len2(h.x,h.z);
  // Faster critically damped flinch, with no second grimace when the
  // chest springs back. Side is measured towards the arriving opponent,
  // positive on the player's left, in the current anatomical frame.
  const env=Math.exp(-17*dt),v=Math.min(46,h.rate+17*h.impact);
  h.impact=clamp(env*(h.impact+v*dt));
  h.rate=env*v-17*h.impact;
  const yaw=anim.root.yaw;
  h.side=(h.z*Math.sin(yaw)-h.x*Math.cos(yaw))/Math.max(.24,m);
  if(m<.001 && len2(h.vx,h.vz)<.015 && h.impact<.001 &&
      Math.abs(h.twist)<.0002 && Math.abs(h.spin)<.003){anim.hit=null;return;}
  if(!h.step || m<.16)return;
  // A strong blow against a set stance can open the base. Let the
  // regular step solver handle lift, separation, swing and replant.
  const [l,r]=anim.feet;
  if(anim.act || anim.air || anim.airH>.001 || anim.pvOn || anim.over || h.x*h.vx+h.z*h.vz<=0){h.step=false;return;}
  // Contact can arrive a frame or two before the second foot. Allow
  // a catch step on the rising impulse only, never on the rebound.
  if(!l.lock || !r.lock || len2(anim.sim.vx,anim.sim.vz)>1.8)return;
  h.step=false;
  const dx=h.x/m,dz=h.z/m,k=anim.k;
  const spread=(l.lx-r.lx)*dx+(l.lz-r.lz)*dz;
  const foot=spread>0?l:r;
  const amount=clamp(.19*k-.26*Math.abs(spread),0,.14*k);
  if(amount<.045*k)return;
  foot.lock=false;
  foot.st={x:foot.lx,z:foot.lz,t:0,T:.18,h:.054*k,catchX:dx*amount,catchZ:dz*amount};
}

// Score the two soles using the last solved pose and the incoming tags.
// A foot in swing cannot support a cut just because it is farther ahead.
function planted(anim,h) {
  const F=anim.feet[h],{P,c}=anim.b,i=(h?B.RFoot:B.LFoot)*3;
  if(F.st || !(F.lock || (h?anim.a.c1:anim.a.c0)))return 0;
  const height=Math.min(P[i+1]-c.ankleY,P[i+4]-c.toeY)/anim.k;
  return (F.lock?1:.55)*(1-smooth(.012,.085,height));
}

function transfer(anim,dt,stop) {
  const {b,sim,act,k,hit}=anim,P=b.P;
  const load=anim.load || (anim.load={brake:0,left:.5,x:0,z:0,
    pending:0,dirX:0,dirZ:0,carryX:0,carryZ:0});
  const shot=act?.gatherVelocity;
  const vx=shot?shot.x:sim.vx,vz=shot?shot.z:sim.vz;
  const speed=len2(vx,vz),den=Math.max(.5,speed);
  let demand=stop*smooth(.45,2.8,speed);
  if(shot && act.ev.off!=null && anim.f<act.ev.off){
    // Preserve the approach speed through the gather. Unload before
    // take-off even for a clip entered halfway through its crouch.
    demand=smooth(.65,3.9,speed)*smooth(0,5,act.ev.off-anim.f);
  }
  const air=anim.air || act?.air || anim.airH>.001;
  const left=air?0:planted(anim,0),right=air?0:planted(anim,1);
  const contact=Math.max(left,right);
  let push=0;
  if(hit){
    // The ribs move immediately. The pelvis continues into the support
    // after the shoulder is already recovering. Never brace on a swing leg.
    const catchUp=1-Math.exp(-dt*19);
    hit.hipX+=(hit.x-hit.hipX)*catchUp;
    hit.hipZ+=(hit.z-hit.hipZ)*catchUp;
    const pressure=Math.max(hit.impact,Math.min(1,len2(hit.x,hit.z)));
    hit.sag+=(contact*pressure-hit.sag)*catchUp;
    push=hit.sag;
  }
  // The stick may be released between footfalls. Keep the missed
  // braking demand until a support arrives, even if the horizontal
  // simulation has slowed by then. Store the approach in court space:
  // the hips can turn between steps, and zero speed has no direction.
  let ux=vx/den,uz=vz/den;
  if(!act && !air && !anim.pvOn && !anim.over && anim.goal &&
     len2(anim.goal.vx,anim.goal.vz)<.45){
    const missed=demand*(1-contact);
    load.pending*=Math.exp(-dt*(3+12*contact));
    if(missed>load.pending){
      load.pending=missed;load.dirX=ux;load.dirZ=uz;
    }else if(load.pending>demand){
      demand=load.pending;ux=load.dirX;uz=load.dirZ;
    }
  }else load.pending=0;
  const target=demand*contact;
  const response=1-Math.exp(-dt*(target>load.brake?24:act?32:13));
  load.brake+=(target-load.brake)*response;
  // Unload in the direction of the plant. Multiplying the old force
  // by the new velocity would snap the weight across on a reversal.
  const carry=act || anim.pvOn || anim.over ? 0 : target;
  load.carryX+=(carry*ux-load.carryX)*response;
  load.carryZ+=(carry*uz-load.carryZ)*response;
  // Allow one more running step after the torso has settled.
  load.replant=air ? 0 : hit || load.brake>.12 ? .44 : Math.max(0,(load.replant||0)-dt);
  // A catch gives at the ribs first, then settles onto the loaded foot.
  // A pivot owns its base. For a quick jumper, unload by the recorded lift.
  const r=anim.reaction;
  // Starting the first bounce must not cut this pulse in half.
  let receive=!air && !anim.over ? r?.receive||0 : 0;
  if(receive && act)receive*=act.jumpShot && act.ev?.off!=null ? smooth(0,4,act.ev.off-anim.f) : 0;
  const plant=anim.pvOn ? 0 : receive;
  const tx=(shot ? ux*load.brake : load.carryX)+(hit?.hipX||0)+(plant ? .26*plant*r.catchX : 0);
  const tz=(shot ? uz*load.brake : load.carryZ)+(hit?.hipZ||0)+(plant ? .26*plant*r.catchZ : 0);
  const dx=P[B.LFoot*3]-P[B.RFoot*3],dz=P[B.LFoot*3+2]-P[B.RFoot*3+2];
  const leading=clamp((dx*tx+dz*tz)/(.42*k),-1,1);
  const land=anim.landing;
  const bias=clamp((left-right)*.45*Math.min(1,load.brake+push+.18*plant)+.29*leading*Math.min(left,right)
    +(land ? .30*land.bias*land.tail : 0),-.45,.45);
  const rate=1-Math.exp(-dt*(air?32:22));
  load.left+=(.5+bias-load.left)*rate;
  const w=clamp(load.left-.5,-.45,.45)*contact*.21/Math.max(1,len2(dx,dz)/(.58*k));
  load.x+=(dx*w-load.x)*rate;
  load.z+=(dz*w-load.z)*rate;
  b.root[0]+=load.x; b.root[2]+=load.z;
  b.root[1]-=k*(.030*load.brake+(.037*push+.011*plant)*contact);
  if(hit && contact && push>.001 && !anim.pvOn && !act && !anim.over){
    // Drop the loaded side of the pelvis by a few millimetres. Undo
    // this small rotation at all three children so the feet retain
    // their world orientations and the spine can recover independently.
    const roll=-.081*(load.left-.5)*push*contact;
    const L=b.L;
    qaxis(t,0,0,0,1,roll);
    qmul(L,0,L,0,t,0);
    qinvmul(L,4,t,0,L,4);
    qinvmul(L,4*B.LUpLeg,t,0,L,4*B.LUpLeg);
    qinvmul(L,4*B.RUpLeg,t,0,L,4*B.RUpLeg);
  }
  return receive;
}

// Bias the clavicle towards the point of contact. Stop raising the
// shoulder as a shot, pivot or hand target takes ownership of the arm.
function braceShoulders(anim,hit,dt){
  const free=!anim.act && !anim.ov && !anim.over && !anim.bq &&
    !anim.pvOn && !anim.air && !anim.airH;
  hit.shoulders+=((free?hit.impact:0)-hit.shoulders)*(1-Math.exp(-dt*34));
  if(hit.shoulders<.001)return;
  const L=anim.b.L;
  for(let h=0;h<2;h++){
    const sign=h?-1:1,i=4*(h?B.RShoulder:B.LShoulder);
    const near=sign*hit.side;
    const lift=hit.shoulders*(.041+.075*near)*sign;
    const tuck=hit.shoulders*(.033+.032*near)*sign;
    qexp(t,0,0,tuck,lift);
    qmul(L,i,t,0,L,i);
  }
}

// Carry angular momentum through a cut. The hips turn with the controller,
// the ribs lag, and the unloaded arm follows the shoulder. Use a critically
// damped response so changing direction twice does not restart the motion.
function carryTurn(anim,dt){
  const {act,root,sim,hit}=anim;
  const flow=anim.flow || (anim.flow={yaw:root.yaw,twist:0,velocity:0,swing:0});
  const speed=len2(sim.vx,sim.vz);
  const spin=wrap(root.yaw-flow.yaw)/dt;
  flow.yaw=root.yaw;
  // A crossover can start directly from triple threat, while the
  // possession update still describes the old pivot foot.
  const drive=!anim.over && !anim.air && !anim.airH &&
    (act ? act.handleMove && !act.stationary : !anim.pvOn);
  const moving=drive?Math.max(act?.handleMove ? .82 : 0,smooth(.38,2.7,speed)):0;
  const goal=-.094*Math.tanh(spin*.27)*moving;
  const rate=drive?21:36,e=Math.exp(-rate*dt);
  const offset=flow.twist-goal,d=flow.velocity+rate*offset;
  flow.twist=goal+(offset+dt*d)*e;
  flow.velocity=(flow.velocity-dt*rate*d)*e;
  const shock=hit?Math.min(1,len2(hit.x,hit.z)):0;
  const swing=drive?Math.min(1,moving*(.48+.52*smooth(.4,3.8,Math.abs(spin)))+
      .56*shock+.42*(anim.load?.brake||0)):0;
  flow.swing+=(swing-flow.swing)*(1-Math.exp(-dt*(drive?24:42)));
  return flow.twist;
}

// Rotate about the court axis across the shot, even when the feet point
// slightly sideways. Read the current hip-to-neck line before FK so a
// runner entering the clip bent forward can still get behind his hips.
function fadePose(b,A,f){
  const {off,rel,land}=A.ev, {x,z,lean}=A.fadeAway;
  const start=Math.max(A.from,off-5.5);
  if(f<=start || f>=land)return;
  const load=smooth(start,rel,f)*(1-smooth(rel+(land-rel)*.16,land,f));
  const {L,c}=b;
  let forward=0,rise=0;
  for(let i=0;i<4;i++){
    const j=3*(i+1);
    if(i===0){for(let k=0;k<4;k++)t[k]=L[k];}
    else qmul(t,0,t,0,L,4*i);
    qrot(t,4,t,0,c.off[j],c.off[j+1],c.off[j+2]);
    forward+=t[4]*x+t[6]*z; rise+=t[5];
  }
  const pitch=load*clamp(lean+.78*Math.atan2(forward,rise),.12,.48);
  // Counter-rotate through a parent frame. This keeps each local bone
  // length, the two-hand grip and the release direction intact.
  function counter(parent,j,angle){
    qaxis(t,8,-z,0,x,-angle);
    qmul(t,8,t,8,parent,0);
    qinvmul(t,8,parent,0,t,8);
    qmul(L,j*4,t,8,L,j*4);
  }
  counter(t,B.Neck,pitch*.75);
  counter(t,B.LShoulder,pitch*.91);
  counter(t,B.RShoulder,pitch*.91);
  // Keep the loaded feet under the body until toe-off. Swing the
  // shooting-side foot farther forward, then recover before contact.
  const lift=smooth(off-.9,Math.max(rel,off+4),f)*(1-smooth(rel+1,land,f));
  counter(L,B.LUpLeg,pitch-lift*(A.mir ? .30 : .21));
  counter(L,B.RUpLeg,pitch-lift*(A.mir ? .21 : .30));
  qaxis(t,8,-z,0,x,pitch);
  qmul(L,0,t,8,L,0);
}

// During a change of direction the centre of mass leads the next step.
// Filter the load in court coordinates so a turn does not flip its sign.
// The leg IK is evaluated after this offset and retains the planted feet.
export function shiftWeight(anim,dt) {
  const {sim,root,b,act}=anim;
  const q=anim.balance || (anim.balance=new Float32Array(3));
  if(anim.fresh || dt<=0 || dt>.08 || anim.pin || anim.hipY || anim.fall){
    q.fill(0);anim.load=anim.hit=anim.contacts=anim.landing=anim.flow=null;return;
  }
  if(anim.hit)recover(anim,dt);
  settleLanding(anim,dt);
  const twist=carryTurn(anim,dt);
  const support=!act && !anim.air && anim.airH<=.001 && !anim.over;
  const rate=support?1-Math.exp(-dt*15):1-Math.exp(-dt*24);
  const force=len2(sim.ax,sim.az);
  const weight=support ? .083/Math.max(force,9) : 0;
  q[0]+=(sim.ax*weight-q[0])*rate;
  q[1]+=(sim.az*weight-q[1])*rate;
  const speed=len2(sim.vx,sim.vz);
  const stop=clamp(-(sim.ax*sim.vx+sim.az*sim.vz)/(Math.max(1.2,speed)*10));
  const receive=transfer(anim,dt,support?stop:0);
  const reaction=anim.reaction;
  if(reaction?.feel && (reaction.settle || reaction.pairReady || reaction.feel.drop>.0001 ||
      reaction.feel.rock>.0001 || reaction.feel.travel>.0001))reaction.feel.feet(anim,reaction,dt);
  const dip=support?Math.min(.027,.019*stop+.009*clamp(force/10)):0;
  q[2]+=(dip-q[2])*(1-Math.exp(-dt*(dip>q[2]?18:10)));
  // Fade from the hips into the release. Blend back before landing so
  // recovery steps and grounded foot IK retain the recorded orientation.
  const hit=anim.hit;
  const hx=hit?.x||0,hz=hit?.z||0;
  if(hit)braceShoulders(anim,hit,dt);
  let x=q[0]+.119*hx,z=q[1]+.119*hz,landingFold=0;
  if(anim.landing){
    // The pelvis accepts load on the first foot, the chest carries on
    // in the direction of travel, then unwinds as the second foot lands.
    const l=anim.landing,travel=.068*l.load*l.tail;
    x+=travel*l.x;z+=travel*l.z;
    b.root[1]+=l.rise*l.tail*anim.k;
    landingFold=(.064*l.fold-1.25*l.rise)*l.tail;
  }
  let shotFold=0;
  if(act?.rangeForm && anim.f<act.ev.rel){
    const load=rangeDrive(act,anim.f);
    b.root[1]-=.061*load*anim.k;
    b.root[0]-=Math.sin(root.yaw)*.026*load*anim.k;
    b.root[2]-=Math.cos(root.yaw)*.026*load*anim.k;
    shotFold=.125*load+.046*act.rangeForm.power*smooth(act.from,act.ev.off,anim.f)*(1-smooth(act.ev.off,act.ev.rel,anim.f));
  }
  if(act?.rangeForm && anim.f>act.ev.off && anim.f<act.ev.land){
    // A long one-motion jumper swings the feet underneath the hips
    // as the arms go up. Release the extra swing before floor IK.
    const {off,rel,land}=act.ev;
    const sweep=act.rangeForm.power*smooth(off,rel+1,anim.f)*(1-smooth(rel+1,land,anim.f));
    const {L}=b;
    const x=-Math.cos(root.yaw),z=Math.sin(root.yaw);
    for(let h=0;h<2;h++){
      const j=4*(h ? B.RUpLeg : B.LUpLeg);
      const lead=act.mir ? !h : h;
      qaxis(t,0,x,0,z,sweep*(lead ? .18 : .12));
      qmul(t,0,t,0,L,0);
      qinvmul(t,0,L,0,t,0);
      qmul(L,j,t,0,L,j);
    }
  }
  if(act?.fadeAway)fadePose(b,act,anim.f);
  // When the hips brake, the upper ribs carry on briefly over the
  // supporting foot. A double check can compress the ribs even when
  // the two pushes cancel. Keep these offsets out of the foot solver.
  const {carryX,carryZ}=anim.load;
  const carry=.067*(Math.abs(carryX)+Math.abs(carryZ));
  const brace=.056*(hit?.shoulders||0);
  const ribsLoad=carry+brace+.055*receive+Math.abs(landingFold)+shotFold;
  if(Math.abs(x)+Math.abs(z)+q[2]+Math.abs(twist)+Math.abs(hit?.twist||0)+ribsLoad<.00005)return;
  const cs=Math.cos(root.yaw),sn=Math.sin(root.yaw);
  b.root[0]+=.22*x*anim.k;b.root[2]+=.22*z*anim.k;
  b.root[1]-=q[2]*anim.k;
  const pitch=z*cs+x*sn,roll=z*sn-x*cs;
  // Keep yielding along the incoming line as the hips square to the rim.
  const side=receive ? receive*(reaction.catchX*cs-reaction.catchZ*sn) : 0;
  const depth=receive ? receive*(reaction.catchZ*cs+reaction.catchX*sn) : 0;
  const fold=brace+shotFold+landingFold+.067*(carryZ*cs+carryX*sn)+.055*depth;
  const bank=.067*(carryZ*sn-carryX*cs)-.042*side;
  const turn=clamp(.073*(hx*cs-hz*sn)+(hit?.twist||0)-.05*side,-.155,.155);
  for(let j=1;j<=3;j++){
    const w=j===1 ? .42 : j===2 ? .34 : .24;
    const ribs=j===1 ? .12 : .44;
    qexp(t,0,pitch*w+fold*ribs,turn*(j===1?.16:.42)+twist*(j===1?.22:.39),roll*w+bank*ribs);
    qmul(b.L,4*j,t,0,b.L,4*j);
  }
  // Let the eyes stay on the play while the shoulders react. The usual
  // gaze tracker and combined head/neck limits still run after FK.
  if(ribsLoad>.0001){
    const steady=-.43*smooth(.0001,.009,ribsLoad);
    qexp(t,0,steady*(fold+pitch),0,steady*(bank+roll));
    qmul(b.L,4*B.Neck,t,0,b.L,4*B.Neck);
  }
}

// The inertial blend can send the inside arm through the ribcage when a
// player turns quickly. Sweep the actual final pose against the moving trunk.
// A swing at the shoulder keeps both link lengths and the wrist axis intact.
// An off-ball hand swinging past the hem can turn edge-on. In that
// pose the thumb and outside fingers extend well beyond a flat palm.
// Sample their actual bends in wrist space once per sweep. The shoulder
// correction rotates the forearm and all of these points together.
const swingPads=new Float64Array(4*6);
function swingEdge(actor,h,k){
  const {fp,c:{off,build}}=actor.body,f=fp[h],s=h?-1:1;
  let j=0;
  for(let i=0;i<=4;i+=2){
    const {k:id,l2,t1,t2}=actor.S.hand[h].fg[i],o=id*3;
    if(!i)qexp(t,0,f[0],f[1]*s,-f[2]*s);
    else qexp(t,0,0,fingerSpread(f,i)*s,-f[3+i]*s);
    const roll=!i && build.hands?smooth(.36,.78,f[0]):0;
    qrot(t,4,t,0,off[o+3],off[o+4],off[o+5]);
    const x=off[o]+t[4],y=off[o+1]+t[5]-.011*roll,z=off[o+2]+t[6]+.009*roll;
    swingPads[j++]=x;swingPads[j++]=y;swingPads[j++]=z;
    swingPads[j++]=t1/k+(i?.011:.016);
    if(!i)qexp(t,4,0,f[3]*.8*s,-f[3]*.5*s);
    else qexp(t,4,0,0,-f[7+i]*s);
    qmul(t,8,t,0,t,4);
    if(!i && build.hands)qrot(t,0,t,8,.025*s,-.0032,.016);
    else qrot(t,0,t,8,l2*s,0,0);
    swingPads[j++]=x+t[0];swingPads[j++]=y+t[1];swingPads[j++]=z+t[2];
    swingPads[j++]=t2/k+.011;
  }
}
const shieldPads=new Float64Array(4*6);
const shieldArm=new Float64Array(9),shieldHead=new Float64Array(6);
function curledTips(f){
  for(let i=0;i<4;i++){
    // Both phalanges bend towards the palm. The thumb crosses the
    // fingertips as the hand closes, so its envelope narrows too.
    const a=f[i+4],b=a+f[i+8],len=i===3?.071:i===1?.094:.088,j=4*i;
    shieldPads[j]=(i===3?.104:.118)+len*(.55*Math.cos(a)+.45*Math.cos(b));
    shieldPads[j+1]=-len*(.55*Math.sin(a)+.45*Math.sin(b));
    shieldPads[j+2]=.036-.024*i;
    shieldPads[j+3]=.027;
  }
  const open=1-smooth(.22,.85,f[0]);
  shieldPads[16]=.071;shieldPads[17]=-.016;shieldPads[18]=.061;shieldPads[19]=.03;
  shieldPads[20]=.111;shieldPads[21]=-.050+.018*open;
  shieldPads[22]=.057+.035*open;shieldPads[23]=.043;
}

export function sweepSleeveless(actor,h,held){
  const {P,D,c}=actor.body, k=c.H/2.14, s=(h?11:7)*3, sign=h?-1:1;
  const x0=P[s],y0=P[s+1],z0=P[s+2];
  // When a tightly folded arm turns back into the chest, the wrist is
  // almost at the shoulder pivot. A shoulder swing alone has no leverage.
  // Open the hinge in its existing plane, keeping the wrist orientation
  // relative to the forearm and the lengths of both links unchanged.
  let opened=false;
  for(let n=0;n<8;n++){
    const x=P[s+3]-x0,y=P[s+4]-y0,z=P[s+5]-z0;
    const u=P[s+6]-P[s+3],v=P[s+7]-P[s+4],w=P[s+8]-P[s+5];
    if(x*u+y*v+z*w>=-.012*k*k)break;
    let near=.24;
    for(let m=0;m<4;m++){
      qrot(t,0,D,(s/3+2)*4,sign*(m*.055)*k,0,0);
      for(let j=0;j<=9;j+=3){
        const a=P[s+6]+t[0]-P[j],b=P[s+7]+t[1]-P[j+1],c=P[s+8]+t[2]-P[j+2];
        const i=P[j+3]-P[j],l=P[j+4]-P[j+1],r=P[j+5]-P[j+2];
        const f=clamp((a*i+b*l+c*r)/(i*i+l*l+r*r+1e-9));
        const dx=a-f*i,dy=b-f*l,dz=c-f*r,d2=dx*dx+dy*dy+dz*dz;
        const reach=(near-m*.011)*k;
        if(reach>0 && d2<=reach*reach+1e-10)
          near=Math.min(near,Math.sqrt(d2)/k+m*.011);
      }
    }
    if(near>=.217)break;
    const X=v*z-w*y,Y=w*x-u*z,Z=u*y-v*x,len=len3(X,Y,Z);
    if(len<1e-6)break;
    qaxis(t,0,X/len,Y/len,Z/len,Math.min(.127,(.217-near)*2.7));
    for(let j=s/3+1;j<=s/3+2;j++)qmul(D,j*4,t,0,D,j*4);
    child(actor.body,s/3+2);
    opened=true;
  }
  // The open hand calling the pick can reach the cheek well before
  // either arm comes down to the jersey. A high elbow may skip the
  // kit, but the hand still has to pass around the jaw and temple.
  const screen=(actor.an.goal?.screenFlow || actor.an.screenLoad>.002) && !actor.bl.on;
  const raised=P[s+4]>y0+.08*k && P[s+7]>y0;
  const cheek=screen && P[s+7]>P[16]-.33*k &&
    len3(P[s+6]-P[15],P[s+7]-P[16],P[s+8]-P[17])<.595*k;
  if(raised && !cheek)return opened;
  if(cheek){
    qrot(t,0,D,20,0,.061*k,.036*k);
    for(let j=0;j<3;j++)shieldHead[j]=P[15+j]+t[j];
    qrot(t,0,D,20,0,.199*k,.023*k);
    for(let j=0;j<3;j++)shieldHead[3+j]=P[15+j]+t[j];
  }
  const ax=(x0-P[9])/(.24*k),ay=(y0-P[10])/(.24*k),az=(z0-P[11])/(.24*k);
  // Swing around the flank first. If a hand is still behind the hip
  // while the chest turns, the nearest radial escape points backwards.
  // Guide the whole arm out on its own side before folding it in front.
  const routing=screen && !actor.an.goal.pickSet && P[s+7]<y0+.055*k;
  const scale=routing ? 1/(len2(ax,az)||1) : 0;
  const xx=scale*ax,zz=scale*az;
  let best,dx,dy,dz,used=0;
  function test(x,y,z,r,upper){
    const X=x-x0,Y=y-y0,Z=z-z0;
    for(let i=cheek && !upper ? -1:0;i<(raised?0:upper?3:pair?7:5);i++){
      const chain=i<0?shieldHead:i<5?P:shieldArm;
      const j=(i<0?0:i<3?i:i===3?14:i===4?18:i-5)*3;
      const ex=chain[j+3]-chain[j],ey=chain[j+4]-chain[j+1],ez=chain[j+5]-chain[j+2];
      const a=x-chain[j],b=y-chain[j+1],c=z-chain[j+2];
      const f=clamp((a*ex+b*ey+c*ez)/(ex*ex+ey*ey+ez*ez+1e-8));
      let nx=a-f*ex,ny=b-f*ey,nz=c-f*ez;
      const rad=i<0 ? .14 : i<3?.227+.006*i:i<5?.185-.027*f:i===5?.069-.015*f:.061;
      let rr=k*(r+rad);
      if(swing && !upper && i>=0 && i<5)
        rr=Math.max(rr,k*r+actor.S.contact[j/3]-(i<3?.006:.013*f))
          +(approach && i<3?.022*k:0);
      const d2=nx*nx+ny*ny+nz*nz;
      if(routing && !upper && i>=0 && i<=4 && d2<.136*k*k){
        const front=sign*(nz*xx-nx*zz)/k;
        const channel=smooth(.203,.061,front)*smooth(-.39,-.185,front);
        if(channel>0){
          rr+=k*channel*(i<3?.051:.023);
          const bias=.28*k*channel;
          nx+=xx*bias;nz+=zz*bias;
        }
      }
      if(d2>rr*rr)continue;
      const distance=Math.sqrt(d2),depth=rr-distance;
      // A crossing behind the waist cannot choose the opposite side.
      if(i>=0 && (upper||distance<rr*.66)){
        const w=.16*k*(upper?1:1-smooth(.26,.66,distance/rr));
        nx+=ax*w;ny+=ay*w;nz+=az*w;
      }
      const u=Y*nz-Z*ny,v=Z*nx-X*nz,w=X*ny-Y*nx;
      const len=len3(u,v,w);
      if(len<1e-6)continue;
      const angle=depth/Math.max(.16*k,len/(len3(nx,ny,nz)||1));
      if(angle>best){best=angle;dx=u/len;dy=v/len;dz=w/len}
    }
  }
  // Keep the two hands on opposite sides of the far cuff, including
  // the transition into and out of the brace. Rotate the whole arm in
  // the same sweep as the jersey so neither correction undoes the other.
  const other=h?24:36;
  const pair=screen && len3(P[s+6]-P[other+3],P[s+7]-P[other+4],P[s+8]-P[other+5])<.56*k;
  if(pair){
    const i=other/3+1;
    for(let j=0;j<6;j++)shieldArm[j]=P[other+j];
    qrot(t,0,D,i*4,-sign*.166*k,-.025*k,0);
    for(let j=0;j<3;j++)shieldArm[6+j]=P[other+3+j]+t[j];
  }
  // The first reach still carries the defensive running swing. Route
  // the curled fingers past the side seam before the hand rises.
  const approach=actor.an.act?.chase && actor.an.f<actor.an.act.ev.off-2;
  const swing=!screen && !held && !actor.bl.on && (actor.mode==='free' || approach) &&
    actor.S?.contact && P[s+7]<P[10]+.114*k &&
    Math.abs(P[s+6]-P[0])<.49*k && Math.abs(P[s+8]-P[2])<.49*k;
  if(swing)swingEdge(actor,h,k);
  if(screen)curledTips(actor.body.fp[h]);
  for(let n=0;n<8;n++){
    best=.0015;
    for(let j=1;j<=5;j++){
      const a=s+(j<=2?0:3),u=j===1?.58:j===2?1:(j-2)/3;
      test(P[a]+u*(P[a+3]-P[a]),P[a+1]+u*(P[a+4]-P[a+1]),P[a+2]+u*(P[a+5]-P[a+2]),
        j<3?(j===1?.079:.063):.069-.019*u,j<3);
    }
    for(let i=0;i<3;i++){
      qrot(t,0,D,(s/3+2)*4,sign*(i?.164:.09)*k,-.014*k,(i-1)*.036*k);
      test(P[s+6]+t[0],P[s+7]+t[1],P[s+8]+t[2],i?.029:.05,false);
    }
    if(swing){
      test(P[s+6],P[s+7],P[s+8],.055,false);
      for(let i=0;i<swingPads.length;i+=4){
        qrot(t,0,D,(s/3+2)*4,swingPads[i],swingPads[i+1],swingPads[i+2]);
        test(P[s+6]+t[0],P[s+7]+t[1],P[s+8]+t[2],swingPads[i+3],false);
      }
    }
    // When folding the hands over a screen or opening to the ball,
    // the tips curl in toward the jersey, off the open-palm plane.
    if(screen){
      test(P[s+6],P[s+7],P[s+8],.054,false);
      for(let i=0;i<shieldPads.length;i+=4){
        qrot(t,0,D,(s/3+2)*4,sign*shieldPads[i]*k,shieldPads[i+1]*k,shieldPads[i+2]*k);
        test(P[s+6]+t[0],P[s+7]+t[1],P[s+8]+t[2],shieldPads[i+3],false);
      }
      for(let j=-1;j<=1;j+=2){
        qrot(t,0,D,(s/3+2)*4,sign*.125*k,-.031*k,.041*j*k);
        test(P[s+6]+t[0],P[s+7]+t[1],P[s+8]+t[2],.037,false);
      }
    }
    // An off-ball offer decays after the screen call. Its residual
    // IK weight is not a grip: the free arm can finish the arc.
    const angle=Math.min(.18,best,(held && !screen ? .68 : .94)-used);
    if(angle<=.0015)break;
    actor.turnArm(h,dx*angle,dy*angle,dz*angle);used+=angle;
  }
  return opened || used>0;
}

// The inbound and outbound arm swings can be on opposite sides of the
// waist during a two-hand gather. A spherical blend between them can pass
// through the pelvis even after the normal sleeve sweep reaches its limit.
// Use the player's own side as the escape direction at the centreline.
export function clearWaist(actor,h){
  const {P,D,c}=actor.body,k=c.H/2.14;
  const a=(h?B.RArm:B.LArm)*3,w=a+6;
  const x=P[w]-P[0],y=P[w+1]-P[1],z=P[w+2]-P[2];
  if(x*x+y*y+z*z>.11*k*k)return false;
  qmul(t,0,D,4,c.Ai,4);
  qrot(t,4,t,0,0,1,0);
  const up=x*t[4]+y*t[5]+z*t[6];
  const radius=Math.sqrt(Math.max(0,x*x+y*y+z*z-up*up))/k;
  if(radius>=.205 || Math.abs(up)>.218*k)return false;
  qrot(t,4,t,0,h?-1:1,0,0);
  const dx=P[w]-P[a],dy=P[w+1]-P[a+1],dz=P[w+2]-P[a+2];
  const nx=dy*t[6]-dz*t[5],ny=dz*t[4]-dx*t[6],nz=dx*t[5]-dy*t[4];
  const len=len3(nx,ny,nz);
  if(len<1e-6)return false;
  const outward=dx*t[4]+dy*t[5]+dz*t[6];
  const side=x*t[4]+y*t[5]+z*t[6];
  // Arc about the shoulder so the elbow, wrist and fingers all describe
  // the same rotation. Neither bone is stretched to meet a point.
  const reach=len2(outward,len);
  const turn=Math.asin(clamp((outward+.328*k-side)/reach,-1,1))-Math.atan2(outward,len);
  const gain=Math.min(.69,Math.max(0,turn))*smooth(.205,.153,radius)*
    smooth(.218,.139,Math.abs(up)/k)/len;
  actor.turnArm(h,gain*nx,gain*ny,gain*nz);
  return true;
}

// Keep an airborne calf on its own side of the other cuff. Rotate both
// links around the hip, leaving the planted foot and flexion angle alone.
const cuffPoints=new Float64Array(12);
export function clearCuffs(body,feet,dt){
  const {P,D,c}=body, k=c.H/2.14;
  // On a change of direction the feet can exchange sides while
  // there is still room fore and aft. Lead a swinging foot round
  // the other shin before the heels draw level. Keep the arc signed
  // in the pelvis frame even when the player is retreating.
  let stride=0;
  if(!feet[0].lock || !feet[1].lock){
    const ax=P[48]-P[60],ay=P[49]-P[61],az=P[50]-P[62];
    const hx=P[42]-P[54],hz=P[44]-P[56],side=ax*hx+az*hz;
    if(side<0 && ax*ax+ay*ay+az*az<.87*.87*k*k){
      const d=(len2(hx,hz)||1)*k;
      const order=side/d,along=Math.abs(ax*hz-az*hx)/d;
      const narrow=smooth(.61,.258,along)*smooth(.265,.118,Math.abs(ay)/k);
      stride=Math.min(.255,(.064-.59*order)*smooth(0,-.127,order))*narrow;
    }
  }
  for(let side=0;side<2;side++){
    const hip=side?18:14,alt=side?14:18,F=feet[side],o=hip*3;
    const ground=P[o+7]-c.jp[o+7];
    // A clip can mark touchdown while the shoe is still descending
    // through its last 3 cm. Avoid snapping a lifted, crossing leg
    // back through its support leg at the change of contact bit.
    const carry=F.lock && F.held<.025 && F.cuffTurn>.03 ?
      smooth(.011,.033,(F.lift||0)/k)*(1-smooth(0,.025,F.held)) : 0;
    F.clearance=carry;
    const free=F.lock?carry:smooth(.015,.119,ground/k);
    // This turn is multiplied by free. Reset it for a planted leg, but
    // still handle the two-knee clearance below after both sides.
    if(free===0){F.cuffTurn=0;continue}
    const a=o+3,b=alt*3+3;
    for(let j=0;j<4;j++){
      const v=Math.abs((j-1)*.21),n=j===0?b-3:b+3;
      for(let d=0;d<3;d++)cuffPoints[j*3+d]=P[b+d]+(P[n+d]-P[b+d])*v;
    }
    let pressure=0;
    for(let i=0;i<4;i++){
      const u=i*.21,arm=.39+u*.40;
      const x=P[a]+(P[a+3]-P[a])*u;
      const y=P[a+1]+(P[a+4]-P[a+1])*u;
      const z=P[a+2]+(P[a+5]-P[a+2])*u;
      for(let j=0;j<4;j++){
        const dx=x-cuffPoints[j*3],dy=y-cuffPoints[j*3+1],dz=z-cuffPoints[j*3+2];
        const dd=dx*dx+dy*dy+dz*dz;
        const width=.263-.036*(i+j)/4;
        if(dd>width*width*k*k+1e-10)continue;
        pressure=Math.max(pressure,(width-Math.sqrt(dd)/k)/arm);
      }
    }
    const prev=F.cuffTurn||0;
    const arc=F.lock?0:stride*smooth(.008,.044,Math.max(ground,(F.lift||0))/k);
    F.cuffTurn=Math.max(arc,free*clamp(Math.max(.98*pressure,prev*Math.exp(-17*dt)),0,.27));
    if(F.cuffTurn<.0001)continue;
    const dx=P[o]-P[3*alt],dz=P[o+2]-P[3*alt+2];
    const inv=1/(len2(dx,dz)||1);
    qaxis(t,0,-dz*inv,0,dx*inv,F.cuffTurn);
    for(let j=hip;j<hip+2;j++){
      qmul(D,j*4,t,0,D,j*4);
      child(body,j+1);
    }
    child(body,hip+3);
    followShin(body,hip,F.motion);
  }
  // The final foot and cuff rotations can bring both knees back together,
  // especially when the feet cross on a turn. Swivel about each hip-ankle
  // axis, so neither the sole nor the knee's flexion angle has to change.
  separateKnees(body,feet,k,.235,.27);
  // When both knee arcs start nearly tangent, the first turn changes
  // the best direction appreciably. Re-evaluate only the residual gap.
  separateKnees(body,feet,k,.188,.145);
  // At the end of a crossover the two knees can already have traded
  // sides. Only a lifted leg may open at the hip. A flat shoe keeps its
  // world anchor; distinguish the anatomical sides using the hip line.
  const dx=P[45]-P[57],dy=P[46]-P[58],dz=P[47]-P[59];
  const tight=dx*dx+dy*dy+dz*dz<.245*.245*k*k;
  if(!tight && !feet[0].unwind && !feet[1].unwind)return;
  let x=P[42]-P[54],z=P[44]-P[56];
  const span=len2(x,z)||1;x/=span;z/=span;
  const back=dx*z-dz*x;
  const room=tight ? Math.sqrt(Math.max(0,.244*.244*k*k-back*back-dy*dy)) : 0;
  const need=room-dx*x-dz*z;
  let leverage=0;
  for(let side=0;side<2;side++){
    const F=feet[side],i=side?54:42,s=side?-1:1;
    const lift=(P[i+7]-c.jp[i+7])/k;
    const free=F.lock?F.clearance:smooth(.003,.038,Math.max(lift,(F.lift||0)/k));
    const dir=((P[i+3]-P[i])*x+(P[i+5]-P[i+2])*z)*s/k;
    const gap=tight && need>0 ? smooth(.130,-.034,dir)*smooth(0,.115,room/k) : 0;
    // A long planted stride can cross to the opposite hip.
    // Let the swing leg clear that knee even if its own knee
    // already points outwards. Keep the loaded foot in place.
    const opposite=side?48:60;
    const crossed=tight && need>0 && feet[1-side].lock ?
      smooth(.22,.118,len3(dx,dy,dz)/k)*smooth(.028,.12,
        s*((P[opposite]-P[i])*x+(P[opposite+2]-P[i+2])*z)/k) : 0;
    F.open=free*Math.max(gap,crossed);
    leverage+=Math.max(.12*k,P[i+1]-P[i+4])*F.open;
  }
  for(let side=0;side<2;side++){
    const F=feet[side],hip=side?18:14,s=side?-1:1;
    const turn=Math.min(.324,need/Math.max(.327*k,leverage))*F.open;
    const step=F.unwind=(!F.lock || F.clearance) ?
      Math.max(Math.min(turn,(F.unwind||0)+dt*5.1),(F.unwind||0)*Math.exp(-18*dt)) : 0;
    if(step<.001){F.unwind=0;continue}
    qaxis(t,0,-s*z,0,s*x,step);
    for(let j=hip;j<hip+2;j++){
      qmul(D,j*4,t,0,D,j*4);
      child(body,j+1);
    }
    child(body,hip+3);
    followShin(body,hip,F.motion);
  }
}
// Rotate the shoe around the planted ball of the foot and follow
// with the ankle. A hip rotation keeps the knee bend and leg lengths.
function turnHeel(body,hip,F,yaw){
  const {P,D}=body,o=hip*3;
  const dx=P[o+9]-P[o+6],dz=P[o+11]-P[o+8];
  const x=P[o+6]-P[o],z=P[o+8]-P[o+2],y=P[o+7]-P[o+1];
  qaxis(t,0,0,1,0,yaw);
  qrot(t,4,t,0,dx,0,dz);
  const u=x+dx-t[4],v=z+dz-t[6],yy=x*x+z*z+y*y-u*u-v*v;
  if(y>-.31||yy<.07)return;
  for(let j=hip+2;j<hip+4;j++)qmul(D,j*4,t,0,D,j*4);
  qbetween(t,0,x,y,z,u,-Math.sqrt(yy),v);
  for(let j=hip;j<hip+2;j++){
    qmul(D,j*4,t,0,D,j*4);
    child(body,j+1);
  }
  child(body,hip+3);
  followShin(body,hip,F.motion);
}
// The final ankle limit can move the forefoot away from a valid
// ground contact during a quick pivot. Recover that contact at the
// hip before steering a heel or opening a swing leg.
function pinStance(body,h,F,k,w){
  if(!F.lock || !(F.held>0) || F.st || F.lx==null)return;
  const {P,D,c}=body,hip=h?18:14,o=hip*3;
  const ex=F.lx-P[o+9],ez=F.lz-P[o+11];
  const d=len2(ex,ez)/k;
  const v=w*smooth(.009,.036,d)*smooth(.213,.155,d)*
    smooth(.094,.043,(P[o+10]-c.jp[o+10])/k);
  if(!v)return;
  const x=P[o+6]-P[o],y=P[o+7]-P[o+1],z=P[o+8]-P[o+2];
  const u=x+v*ex,a=z+v*ez,r2=x*x+y*y+z*z,yy=r2-u*u-a*a;
  if(y>-.29*k||yy<.055*k*k)return;
  const b=clamp(-Math.sqrt(yy),y-.016*k,y+.016*k);
  qbetween(t,0,x,y,z,u,b,a);
  for(let i=hip;i<hip+2;i++){
    qmul(D,i*4,t,0,D,i*4);
    child(body,i+1);
  }
  child(body,hip+3);
  followShin(body,hip,F.motion);
}
// The sole projects past the ankle and toe joints. In a change of
// direction the heel may already be striking the support shoe while
// the two toe targets are still comfortably apart. Follow the heel,
// instep, ball of the foot and toe cap in the final posed shoe frames.
const steps=new Float64Array(64);
// Skeleton-only poses have no inverse bind palette. Their shoe
// samples are already expressed in the joint frame.
function shoeFrame(D,c,foot){
  const i=4*foot;
  if(c.Ai)qmul(t,0,D,i,c.Ai,i);
  else {t[0]=D[i];t[1]=D[i+1];t[2]=D[i+2];t[3]=D[i+3]}
}
function shoePoints(body,side,k){
  const {P,D,c}=body,foot=side?20:16,o=3*foot,j=side?32:0;
  const s=side?-1:1,shape=footprint(c,side);
  for(let a=0;a<3;a++){
    const u=a*.27,i=j+a*4;
    for(let d=0;d<3;d++)steps[i+d]=P[o+d]+(P[o+d-3]-P[o+d])*u;
    steps[i+3]=(.053+.009*a)*k;
  }
  shoeFrame(D,c,foot);
  if(shape?.every(Boolean)){
    const heel=shape[0];
    shoePoint(P,o,j+12,heel[0],-.061,heel[2]+.005,heel[3],k);
    for(let n=0;n<3;n++){
      const a=shape[n];
      shoePoint(P,o,j+16+n*4,a[0],a[1],a[2],a[3],k);
    }
    const tip=shape[3];
    shoeFrame(D,c,foot+1);
    shoePoint(P,o+3,j+28,tip[0],tip[1],tip[2],tip[3],k);
    return;
  }
  shoePoint(P,o,j+12,-.004*s,-.074,-.037,.060,k);
  shoePoint(P,o,j+16,-.003*s,-.126,-.045,.064,k);
  shoePoint(P,o,j+20,.015*s,-.109,.042,.061,k);
  shoePoint(P,o,j+24,.031*s,-.13,.115,.065,k);
  shoeFrame(D,c,foot+1);
  shoePoint(P,o+3,j+28,.011*s,-.008,.069,.063,k);
}
function shoePoint(P,o,j,x,y,z,r,k){
  qrot(t,4,t,0,x*k,y*k,z*k);
  for(let d=0;d<3;d++)steps[j+d]=P[o+d]+t[4+d];
  steps[j+3]=r*k;
}
// A loaded foot pivots on the forefoot. Recheck just the bottom of
// each shoe after ankle limits: the longest toe and the back of a
// square heel can still meet even when the shin has cleared.
// Turn about the planted points using the normal of that contact.
function swivelHeels(body,L,R,k,oldL,oldR,dt){
  const {P}=body;
  shoePoints(body,0,k);shoePoints(body,1,k);
  let need=0,left=0,right=0;
  for(let i=12;i<32;i+=4)for(let j=44;j<64;j+=4){
    const r=steps[i+3]+steps[j+3]+.018*k;
    const y=steps[i+1]-steps[j+1];
    if(Math.abs(y)>=r)continue;
    const a=steps[i]-steps[j],b=steps[i+2]-steps[j+2];
    const dd=a*a+b*b;
    if(dd+y*y>=r*r || dd<.0004*k*k)continue;
    const d=Math.sqrt(dd),gap=Math.sqrt(r*r-y*y)-d;
    if(gap<=need)continue;
    const x=a/d,z=b/d;
    const u=(steps[i+2]-P[53])*x-(steps[i]-P[51])*z;
    const v=(steps[j]-P[63])*z-(steps[j+2]-P[65])*x;
    const amount=gap/(u*u+v*v+.0009*k*k);
    left=u*amount;right=v*amount;need=gap;
  }
  if(!need)return;
  for(let h=0;h<2;h++){
    const F=h?R:L,now=F.stepYaw||0,last=h?oldR:oldL;
    const target=clamp(now+(h?right:left),-.34,.34);
    const next=clamp(target,last-dt*11.4,last+dt*11.4);
    if(Math.abs(next-now)<.001)continue;
    turnHeel(body,h?18:14,F,next-now);
    F.stepYaw=next;
  }
}
// Open from the hip only while the leg is free. Keep knee flexion,
// sole orientation and any planted pivot. At touchdown remember the
// corrected toe position so that the next step starts there.
export function separateSteps(body,feet,dt,post=false){
  const {P,D,c}=body,k=c.H/2.14,L=feet[0],R=feet[1];
  const dx=P[48]-P[60],dy=P[49]-P[61],dz=P[50]-P[62];
  const near=dx*dx+dy*dy+dz*dz<.49*.49*k*k;
  const ax=P[45]-P[57],ay=P[46]-P[58],az=P[47]-P[59];
  // With both shoes in flight a knee can pass close to the
  // opposite ankle while the two kneecaps stay well apart. Follow
  // the whole shin in that case, including the elevated heel.
  const flying=!L.lock && !R.lock && P[49]>.22*k && P[61]>.22*k;
  const span=flying?.68:.357;
  const legs=ax*ax+ay*ay+az*az<span*span*k*k && (!L.lock||!R.lock);
  if(!near && !legs && (post || !L.stepTurn && !R.stepTurn && !L.stepYaw && !R.stepYaw))return;
  let x=P[42]-P[54],z=P[44]-P[56];
  const width=len2(x,z)||1;
  x/=width;z/=width;
  let need=0,leverage=0,left=0,right=0,best=0;
  let nx=x,nz=z,duress=0,heel=0;
  const yawL=L.stepYaw||0,yawR=R.stepYaw||0;
  for(let h=0;h<2;h++){
    const F=feet[h],o=h?54:42;
    // When a crossing stride first lands, the regular foot IK may
    // still be braking a few centimetres short of the corrected toe
    // mark. Retain only the part it has yet to absorb. Do not move
    // that mark again while the sole is loaded.
    const lift=(F.lift||0)/k;
    const striking=F.lock && F.held>0;
    const swing=striking && F.held<.06 ?
      smooth(.004,.019,lift)*(1-smooth(.024,.060,F.held)) : 0;
    F.stepFree=striking ? .5*swing :
      .38+.62*smooth(0,.08,Math.max(lift,(P[o+7]-c.jp[o+7])/k));
    // When diving for a loose ball the shoes rise above the hips.
    // Project the actual hip-to-ankle vector across the court stance.
    // A horizontal-only rotation reverses the correction in that pose.
    const height=P[o+1]-P[o+7];
    const across=(P[o+8]-P[o+2])*x-(P[o+6]-P[o])*z;
    const arc=across*smooth(.64,.37,height/k);
    const l=len2(height,arc);
    leverage+=F.stepFree*Math.max(.32*k,l? (height*height+arc*across)/l : 0);
  }
  if(post && !leverage)return;
  if(legs && leverage){
    // A long crossing step can miss an ankle-only proximity test.
    // Test halfway up each thigh, and each knee against the closest
    // point on the other calf. Convert that gap to a swing angle
    // using the length of leg actually available at that point.
    const mx=.5*(ax+P[42]-P[54]),my=.5*(ay+P[43]-P[55]),mz=.5*(az+P[44]-P[56]);
    const gap=len3(mx,my,mz);
    if(gap<.188*k && mx*x+mz*z<.152*k)
      need=4.55*(.188*k-gap);
    for(let side=0;side<2;side++){
      const o=side?57:45,s=side?-1:1;
      const a=P[o+3]-P[o],b=P[o+4]-P[o+1],c=P[o+5]-P[o+2];
      const u=clamp(-s*(ax*a+ay*b+az*c)/(a*a+b*b+c*c),0,flying?1:.73);
      const d=len3(ax+u*s*a,ay+u*s*b,az+u*s*c);
      const cuff=flying?.032*smooth(.2,.68,u):0;
      need=Math.max(need,((.194+cuff)*k-d)*1.9);
      if(cuff)heel=Math.max(heel,smooth(.274,.182,d/k)*smooth(.39,.68,u));
    }
  }
  if(near){
    if(!post){
      const w=smooth(.486,.33,len3(dx,dy,dz)/k);
      pinStance(body,0,L,k,w);
      pinStance(body,1,R,k,w);
    }
    shoePoints(body,0,k);shoePoints(body,1,k);
    for(let i=0;i<32;i+=4)for(let j=32;j<64;j+=4){
      if(i<8 && j<40)continue;
      // The square heel and the seams on the toe cap extend past
      // the inscribed spheres. Anticipate that edge during the swing.
      const r=steps[i+3]+steps[j+3]+(i<12 || j<44 ? .067 : .038)*k;
      const y=steps[i+1]-steps[j+1];
      if(Math.abs(y)>=r)continue;
      const a=steps[i]-steps[j],b=steps[i+2]-steps[j+2];
      const sq=a*a+b*b+y*y;
      if(sq>=r*r)continue;
      if(!leverage || L.lock && R.lock){
        // Both forefeet are planted. A turning heel can still swivel
        // out of the other shoe's way without sliding either toe.
        const d=len2(a,b)||1;
        const gap=Math.sqrt(r*r-y*y)-d+.009*k;
        if(gap>best){
          const ux=.45*x+.55*a/d,uz=.45*z+.55*b/d;
          const u=(steps[i+2]-P[53])*ux-(steps[i]-P[51])*uz;
          const v=(steps[j]-P[63])*uz-(steps[j+2]-P[65])*ux;
          const q=gap/(u*u+v*v+.0009*k*k);
          left=clamp(u*q,-.302,.302);right=clamp(v*q,-.302,.302);best=gap;
        }
        if(!leverage)continue;
      }
      const side=a*x+b*z;
      // A crossover or scramble can already have one toe behind
      // the opposite heel. Give along their line of contact instead
      // of steering both shoes through the centre of the other one.
      const short=len2(a,b);
      if(short>.025*k && r-Math.sqrt(sq)>duress){
        // When one heel rises against the opposite shorts the shoe
        // normal can point through the other knee. Open at the hips
        // until the shin is clear, then allow a normal crossover.
        const blend=(1-heel)*smooth(.084,-.02,side/k)*smooth(.43,.81,Math.abs(b*x-a*z)/short);
        duress=r-Math.sqrt(sq);
        nx=x+(a/short-x)*blend;nz=z+(b/short-z)*blend;
        const mag=len2(nx,nz)||1;
        nx/=mag;nz/=mag;
      }
      const extra=Math.sqrt(r*r-sq+side*side)-side;
      need=Math.max(need,extra*smooth(0,.024,(r-Math.sqrt(sq))/k));
    }
  }
  for(let h=0;h<2;h++){
    const F=feet[h],hip=h?18:14,o=3*hip,s=h?-1:1;
    const old=F.stepYaw||0,aim=h?right:left;
    if(!post && (aim||old)){
      const rate=dt*(Math.abs(aim)>Math.abs(old)?11.4:5.7);
      const yaw=clamp(aim,old-rate,old+rate);
      F.stepYaw=Math.abs(yaw)<.0005?0:yaw;
      if(F.stepYaw)turnHeel(body,hip,F,yaw);
    }
    const prev=F.stepTurn||0;
    const used=post?prev:0;
    const landed=F.lock && F.held>0;
    let goal=need>0?Math.min(Math.max(0,.20-used),1.04*need/leverage*F.stepFree):0;
    if(landed && F.stepFree){
      const gap=s*((F.lx-P[o+9])*x+(F.lz-P[o+11])*z);
      // A heel that has not settled yet can open under its own
      // weight. The target for the already loaded forefoot is fixed.
      goal=Math.min(goal,Math.max(.086*F.stepFree,Math.min(prev,Math.max(0,gap)/Math.max(.32*k,P[o+1]-P[o+7]))));
    }
    const rate=6.3+2.8*smooth(.035,.15,goal-prev);
    let turn=F.stepFree ? clamp(goal,post||landed?0:prev*Math.exp(-21*dt),(post?0:prev)+rate*dt) : 0;
    let ux=nx,uz=nz;
    // A foot can clear the heel and encounter the toe on the same
    // stride. Limit the change of direction as well as the amount of
    // swing. On release, unwind along the original line of contact.
    if(!post && prev && turn && F.stepX!=null){
      const a=F.stepX,b=F.stepZ;
      if(!need){ux=a;uz=b}
      else {
        const ex=turn*ux-prev*a,ez=turn*uz-prev*b;
        const d=len2(ex,ez);
        if(d>rate*dt){
          const p=prev*a+ex*rate*dt/d,q=prev*b+ez*rate*dt/d;
          turn=len2(p,q);
          if(turn>.0001){ux=p/turn;uz=q/turn}
        }
      }
    }
    F.stepTurn=turn+used<.0005 ? 0 : turn+used;
    if(turn<.0005)continue;
    F.stepX=ux;F.stepZ=uz;
    const px=P[o+9],pz=P[o+11];
    const height=P[o+1]-P[o+7];
    const arc=((P[o+8]-P[o+2])*ux-(P[o+6]-P[o])*uz)*smooth(.64,.37,height/k);
    const u=s/(len2(height,arc)||1);
    qaxis(t,0,-u*uz*height,u*arc,u*ux*height,turn);
    for(let j=hip;j<hip+2;j++){
      qmul(D,j*4,t,0,D,j*4);
      child(body,j+1);
    }
    child(body,hip+3);
    followShin(body,hip,F.motion);
    if(F.lock && !landed){
      F.lx+=P[o+9]-px;F.lz+=P[o+11]-pz;
      F.px=F.lx;F.pz=F.lz;
    }
  }
  if(!post && best && L.lock && R.lock)swivelHeels(body,L,R,k,yawL,yawR,dt);
}
// Releasing a closing defender can reload the planted knee after
// its regular solve. Remove the residual once for the whole group.
export function settleCuffs(anim){
  const {b,feet}=anim,{P}=b,k=b.c.H/2.14;
  anim.braced=false;
  const dx=P[45]-P[57],dy=P[46]-P[58],dz=P[47]-P[59];
  if(dx*dx+dy*dy+dz*dz>=.245*.245*k*k)return;
  separateKnees(b,feet,k,.258,.255,true);
  b.skin();
}
// Rotate the knee around the hip-to-ankle line only as far as the
// foot can counter-rotate. A braced shoe has already found its support.
function plantedTurn(D,q,x,y,z,angle){
  for(let n=0;n<4;n++){
    qaxis(t,0,x,y,z,angle);qmul(t,4,t,0,D,q+4);
    qinvmul(t,8,t,4,D,q+8);qlog(t,12,t,8);
    if(t[12]>=ankle[0]*rad && t[12]<=ankle[1]*rad &&
       t[13]>=ankle[2]*rad && t[13]<=ankle[3]*rad &&
       t[14]>=ankle[4]*rad && t[14]<=ankle[5]*rad)return angle;
    angle*=.5;
  }
  return 0;
}
function separateKnees(body,feet,k,width,limit,braced=false){
  const {P,D}=body;
  const dx=P[45]-P[57],dy=P[46]-P[58],dz=P[47]-P[59];
  const gap=len3(dx,dy,dz), clearance=width*k;
  if(gap>=clearance)return;
  // In a hard cut the projected knee centres can already have crossed.
  // A radial push would prise them farther apart on the wrong sides.
  // Keep fore/aft clearance but bias the bend toward the hip line.
  const hx=P[42]-P[54],hz=P[44]-P[56],l=len2(hx,hz)||1;
  const correction=Math.max(0,.144*k-(hx*dx+hz*dz)/l)/l;
  const ex=dx+hx*correction,ez=dz+hz*correction;
  const norm=len3(ex,dy,ez)||1;
  for(let side=0;side<2;side++){
    const i=side?54:42, q=side?72:56;
    let x=P[i+6]-P[i],y=P[i+7]-P[i+1],z=P[i+8]-P[i+2];
    const axis=len3(x,y,z);
    if(axis<.1*k)continue;
    x/=axis;y/=axis;z/=axis;
    const a=P[i+3]-P[i],b=P[i+4]-P[i+1],c=P[i+5]-P[i+2];
    const u=y*c-z*b,v=z*a-x*c,w=x*b-y*a;
    const radius=len3(u,v,w);
    if(radius<.025*k)continue;
    const gain=(side?-1:1)*(u*ex+v*dy+w*ez)/(norm*radius);
    // A loaded foot can have no rotation left. Spread a little more of
    // the residual over the other leg, within the same angular budget.
    const share=braced && !feet[side].lock ? .82 : .55;
    let angle=soft(share*(clearance-gap)/radius,limit,.07)*gain*smooth(.025,.07,radius/k);
    if(braced && feet[side].lock)angle=plantedTurn(D,q,x,y,z,angle);
    if(Math.abs(angle)<1e-5)continue;
    qaxis(t,0,x,y,z,angle);
    qmul(D,q,t,0,D,q);qnorm(D,q);
    qmul(D,q+4,t,0,D,q+4);qnorm(D,q+4);
    qrot(t,4,t,0,a,b,c);
    P[i+3]=P[i]+t[4];P[i+4]=P[i+1]+t[5];P[i+5]=P[i+2]+t[6];
    followShin(body,side?18:14,feet[side].motion);
  }
}
