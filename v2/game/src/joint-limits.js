// Elbow swivel is undefined on a straight arm. Use the signed location
// of the elbow around shoulder -> wrist in a frame carried by the ribs.
// At rest the positive bend is forward, on a reach it rotates with the
// reach. This is a pose measure, not a fixed world-space angle.
import {B,clamp,smooth,len3,qrot,qnorm,qbetween,qmul,qaxis,wrap} from './skel.js';

const t=new Float64Array(16), rad=Math.PI/180;

// Open to a passer, protect the abdomen, or turn through traffic.
// No physical hand contact is driving these actions. An active catch,
// pass, dribble, shot or rail grip retains its own end effector.
export function openArm(a,h){
  if(a.bl.on || a.last[h][6]>.1 || a.hook?.[h] || a.receiveT || a.fold ||
      a.seat || a.fix || a.rim || a.dunkPose || a.passFinish || a.snapT>0 ||
      a.an.act || a.an.over)return false;
  const r=a.reach[h];
  return !r || r.tuck || r.cover!=null || r.contest || a.offerArm ||
    r.cup!=null || r===a.an.postPose?.hands?.[h];
}

// The off arm folds as a sprinter reaches for a block. When the
// upper arm is trailing, a deep fold turns the thumb through the
// jersey on the way down. Open in the actual elbow plane, carrying
// the wrist and fingers with the forearm. The swatting hand keeps
// its full reach and any new grip takes priority.
export function balanceHinge(a,act){
  if(a.bl.on || act.boardGrip || a.rim)return false;
  const h=act.chase.hand^1, j=h?33:21, p=a.body.P;
  const x=p[j+3]-p[j],y=p[j+4]-p[j+1],z=p[j+5]-p[j+2];
  const u=p[j+6]-p[j+3],v=p[j+7]-p[j+4],w=p[j+8]-p[j+5];
  const d=x*u+y*v+z*w;
  if(d>=0)return false;
  const r=(x*x+y*y+z*z)*(u*u+v*v+w*w);
  if(d*d<.30*r)return false;
  const ax=v*z-w*y,ay=w*x-u*z,az=u*y-v*x;
  const n=len3(ax,ay,az);
  if(n<1e-6)return false;
  const extra=Math.atan2(n,d)-124*rad;
  if(extra<=0)return false;
  const ease=smooth(0,4,a.an.f-act.ev.off)*smooth(0,5,act.ev.land-a.an.f);
  if(!ease)return false;
  const zone=10*rad, roll=(extra-zone*Math.tanh(extra/zone))*ease/n;
  a.turnArm(h,ax*roll,ay*roll,az*roll,1);
  return true;
}

export function guardHand(a,h){
  const r=a.reach[h],an=a.an;
  return !a.bl.on && (!r || r.tuck) && (a.mode==='low' || an.squeeze || an.goal?.shading) &&
    !an.act && !an.over && !an.ov && !a.fold && !a.seat && !a.rim && !a.fix &&
    !a.passFinish && !a.receiveT && !a.dunkPose && a.last[h][6]<.1;
}

export function elbowPlane(body,h,out){
  const {P,D}=body,i=(h?B.RArm:B.LArm)*3,sg=h?-1:1;
  const x=P[i+6]-P[i],y=P[i+7]-P[i+1],z=P[i+8]-P[i+2],d=len3(x,y,z);
  if(d<1e-5)return false;
  const ix=P[i]-P[i+3],iy=P[i+1]-P[i+4],iz=P[i+2]-P[i+5];
  const j=B.UpperChest*4;
  t[0]=-D[j];t[1]=-D[j+1];t[2]=-D[j+2];t[3]=D[j+3];
  qrot(t,4,t,0,x/d,y/d,z/d);
  qrot(t,7,t,0,ix,iy,iz);
  const a=t[4],b=t[5],c=t[6];
  if(b>.9999)return false;
  const k=(t[7]*a+t[9]*c)/(1-b)-t[8];
  const side=sg*(t[7]-k*a),front=t[9]-k*c;
  out[0]=x/d;out[1]=y/d;out[2]=z/d;
  out[3]=Math.atan2(side,front);out[4]=b;out[5]=side*side+front*front;
  return true;
}

const frame=new Float64Array(6);
export function guideElbow(a,h,final=false){
  const {body}=a;
  if(!elbowPlane(body,h,frame))return false;
  const p=frame[3],reach=frame[4];
  // Don't trap an overhead contest or flip the pole at full extension.
  const u=smooth(.001,.005,frame[5]/(a.k*a.k))*smooth(.79,.25,reach);
  // The two representations of a backward pole (+/-pi) must meet at
  // the same target. Clipping signed angles independently can send
  // the elbow around opposite sides of the shoulder in adjacent ticks.
  const bad=smooth(81*rad,162*rad,Math.abs(p));
  const desired=final ? clamp(p,-81*rad,62*rad) : clamp(p,-74*rad,49*rad);
  const excess=p-(desired+(-24*rad-desired)*bad);
  if(!u || Math.abs(excess)<.001)return false;
  const turn=(h?-1:1)*u*excess;
  const {P,D}=body,i=(h?B.RForeArm:B.LForeArm)*3,j=(h?B.RHand:B.LHand)*4;
  const x=P[i+3]-P[i],y=P[i+4]-P[i+1],z=P[i+5]-P[i+2];
  a.swivel(h,turn,frame[0],frame[1],frame[2]);
  // Carry the palm with the corrected forearm. Swivel holds the wrist
  // position but otherwise leaves the hand in the original world frame.
  qbetween(t,0,x,y,z,P[i+3]-P[i],P[i+4]-P[i+1],P[i+5]-P[i+2]);
  qmul(D,j,t,0,D,j);qnorm(D,j);
  return true;
}

// Parallel transport the palm normal to the forearm axis. The component
// around that axis is pronation/supination, independent of wrist flexion.
function normal(D,j,sg,x,y,z,k){
  qrot(t,8,D,j,sg,0,0);
  qrot(t,k,D,j,0,-1,0);
  const d=1+t[8]*x+t[9]*y+t[10]*z;
  if(d<1e-5)return false;
  const a=(t[k]*x+t[k+1]*y+t[k+2]*z)/d;
  t[k]-=a*(t[8]+x);t[k+1]-=a*(t[9]+y);t[k+2]-=a*(t[10]+z);
  return true;
}

// At a 90 degree bend, thumbs up is neutral. Near extension the
// reference plane vanishes, but the change since last tick is valid.
export function armRoll(body,h,prior,out){
  const {P,D}=body,sg=h?-1:1,i=(h?B.RForeArm:B.LForeArm)*3,j=(h?B.RHand:B.LHand)*4;
  const dx=P[i+3]-P[i],dy=P[i+4]-P[i+1],dz=P[i+5]-P[i+2],d=len3(dx,dy,dz);
  if(d<1e-5)return false;
  const x=dx/d,y=dy/d,z=dz/d;
  if(!normal(D,j,sg,x,y,z,0))return false;
  const u=P[i]-P[i-3],v=P[i+1]-P[i-2],w=P[i+2]-P[i-1];
  const ax=v*z-w*y,ay=w*x-u*z,az=u*y-v*x;
  const e=u*x+v*y+w*z;
  out[0]=x;out[1]=y;out[2]=z;
  out[3]=Math.atan2((u-e*x)*t[0]+(v-e*y)*t[1]+(w-e*z)*t[2],sg*(ax*t[0]+ay*t[1]+az*t[2]));
  out[4]=(ax*ax+ay*ay+az*az)/(u*u+v*v+w*w+1e-12);
  out[5]=0;
  if(prior && normal(prior,h*4,sg,x,y,z,4)){
    out[5]=Math.atan2(sg*(x*(t[1]*t[6]-t[2]*t[5])+y*(t[2]*t[4]-t[0]*t[6])+z*(t[0]*t[5]-t[1]*t[4])),
      t[0]*t[4]+t[1]*t[5]+t[2]*t[6]);
  }
  return true;
}

export function easeRoll(body,h,prior,dt){
  if(!armRoll(body,h,prior,frame))return;
  const a=frame[3],load=smooth(.034,.28,frame[4]);
  const last=frame[5],from=wrap(a+last);
  const goal=a+load*(clamp(a,-63*rad,71*rad)-a);
  let turn=goal-a;
  if(prior){
    const delta=load>.8?goal-from:wrap(goal-from);
    turn=last+clamp(delta*(1-Math.exp(-26*dt)),-7*dt,7*dt);
  }
  if(Math.abs(turn)<1e-6)return;
  const i=(h?B.RHand:B.LHand)*4;
  qaxis(t,0,frame[0],frame[1],frame[2],h?-turn:turn);
  qmul(body.D,i,t,0,body.D,i);qnorm(body.D,i);
}

// Limit the angle travelled since the displayed pose. Do not include
// the shoulder's translation in this budget. A translated skeleton must
// not pull its wrist away from the forearm.
export function paceArm(a,h,dt){
  const {P,D}=a.body,s=h?B.RArm:B.LArm,prior=a.armStart;
  if(!prior || dt>.08)return false;
  let moved=false;
  for(let j=0;j<2;j++){
    const i=3*(s+j),k=h*6+j*3;
    const x=P[i+3]-P[i],y=P[i+4]-P[i+1],z=P[i+5]-P[i+2];
    const u=prior[k],v=prior[k+1],w=prior[k+2];
    const len=x*x+y*y+z*z,d=(u-x)**2+(v-y)**2+(w-z)**2;
    const max=(j ? 15 : 12)*dt;
    if(d<=max*max*len*.92 || len<1e-8)continue;
    const turn=Math.acos(clamp((x*u+y*v+z*w)/len,-1,1));
    if(turn<=max)continue;
    qbetween(t,0,x,y,z,u,v,w);
    // Opposite directions have no preferred rotation. The fallback
    // must still be perpendicular to this bone in its current frame.
    if(t[3]===0){
      if(Math.abs(x)>Math.abs(z)){t[0]=-y;t[1]=x;t[2]=0}
      else {t[0]=0;t[1]=-z;t[2]=y}
      qnorm(t,0);
    }
    const r=Math.sin((turn-max)*.5)/(Math.sin(max*.5)+Math.sin((turn-max)*.5));
    t[0]*=r;t[1]*=r;t[2]*=r;t[3]=1+r*(t[3]-1);qnorm(t,0);
    qrot(t,4,t,0,x,y,z);
    for(let n=i+3;n<=3*s+6;n+=3){
      P[n]+=t[4]-x;P[n+1]+=t[5]-y;P[n+2]+=t[6]-z;
    }
    const at=4*(s+j);
    qmul(D,at,t,0,D,at);qnorm(D,at);
    if(j) {
      qmul(D,at+4,t,0,D,at+4);qnorm(D,at+4);
    }
    moved=true;
  }
  return moved;
}

// A dribbler can still be on the old hip when the chest turns toward
// a new lane. Swivel the elbow around the shoulder-wrist ray. Keep the
// ball, wrist and all finger contacts fixed. The forward component of
// the rotating upper arm is A + B*cos(angle) + C*sin(angle).
export function shoulderRoom(a,h){
  const {P,D}=a.body,i=3*(h?B.RArm:B.LArm),sg=h?-1:1;
  const x=P[i+3]-P[i],y=P[i+4]-P[i+1],z=P[i+5]-P[i+2];
  qrot(t,0,D,B.UpperChest*4,0,0,1);
  const fx=t[0],fy=t[1],fz=t[2],front=x*fx+y*fy+z*fz;
  if(front>=0 || front*front<=.54*.54*(x*x+y*y+z*z))return false;
  const dx=P[i+6]-P[i],dy=P[i+7]-P[i+1],dz=P[i+8]-P[i+2];
  const d=len3(dx,dy,dz);
  if(d<1e-4)return false;
  const u=dx/d,v=dy/d,w=dz/d;
  const base=(u*fx+v*fy+w*fz)*(u*x+v*y+w*z);
  const cos=front-base,sin=fx*(v*z-w*y)+fy*(w*x-u*z)+fz*(u*y-v*x);
  const r=Math.sqrt(cos*cos+sin*sin);
  if(r<.012*a.k)return false;
  const length=len3(x,y,z);
  const target=-length*(.54+.205*Math.tanh((-front/length-.54)/.205));
  const arc=Math.acos(clamp((target-base)/r,-1,1));
  const dir=Math.atan2(sg*sin,cos);
  // Prefer to open away from the flank when both arcs are similar.
  const turn=dir<0 ? (dir< -2.86 ? dir+2*Math.PI-arc : dir+arc) : dir-arc;
  if(Math.abs(turn)<.001)return false;
  a.swivel(h,sg*clamp(turn,-1.25,1.25),u,v,w);
  return true;
}

// On the first step out of a screen, the elbow can pass through near
// extension while a palm is opening towards the ball. The bend plane
// may then rotate faster than the forearm can turn. Give some of that
// turn to the upper arm instead, swivelling about the line from shoulder
// to wrist. Only use the already displayed hand to choose the correction.
export function shareRoll(a,h,prior,dt,bounce=false,defending=false){
  if(!armRoll(a.body,h,prior,frame))return false;
  // The arm on the inside of a screen is about to fold tightly.
  // Begin turning the upper arm before the elbow passes the ribs.
  // Keep the same angular budget at the palm during the tuck.
  const old=wrap(frame[3]+frame[5]),start=(bounce?52:defending?49:60)*rad;
  if(Math.abs(old)<start || frame[4]<.018)return false;
  const {P}=a.body,j=h?33:21;
  const X=P[j+6]-P[j],Y=P[j+7]-P[j+1],Z=P[j+8]-P[j+2];
  const d=len3(X,Y,Z);
  if(d<.16*a.k)return false;
  const x=X/d,y=Y/d,z=Z/d;
  const along=x*frame[0]+y*frame[1]+z*frame[2];
  if(along<.22)return false;
  // Near extension the elbow travels a much shorter arc. Use its
  // actual radius when budgeting the distance travelled in this step.
  const radius=Math.sqrt(Math.max(0,1-along*along))*a.aB;
  const limit=Math.min(.88,dt*(bounce ? 3.34 : defending ? 2.54 : 1.98)*a.k/Math.max(.038*a.k,radius));
  const excess=(old-clamp(old,-start,start))*smooth(.018,defending?.135:.20,frame[4]);
  const angle=clamp(excess/along,-limit,limit);
  if(Math.abs(angle)<.0002)return false;
  a.swivel(h,h ? -angle : angle,x,y,z);
  return true;
}

// On a drive the ribs can turn under a loaded wrist just before the
// bounce. Share that turn with the elbow first, then roll the palm into
// range *before* seating the fingertips. This is a pure axial rotation:
// the wrist bend and side angle in palm space are unchanged.
export function cushionRoll(body,h,prior,dt){
  if(!armRoll(body,h,prior,frame))return false;
  const a=frame[3],last=frame[5],old=wrap(a+last);
  const load=smooth(.047,.31,frame[4]);
  if(!load || Math.abs(a)<53*rad && Math.abs(old)<67*rad)return false;
  const target=old+wrap(a-old);
  const limit=target<0 ? 71*rad : 77*rad;
  const edge=Math.max(0,Math.abs(target)-53*rad),zone=limit-53*rad;
  const goal=target-Math.sign(target)*(edge-zone*Math.tanh(edge/zone))*load;
  const rate=14*dt;
  const turn=last+clamp(goal-old,-rate,rate);
  if(Math.abs(turn)<1e-5)return false;
  const i=h?52:36;
  qaxis(t,0,frame[0],frame[1],frame[2],h?-turn:turn);
  qmul(body.D,i,t,0,body.D,i);qnorm(body.D,i);
  return true;
}
