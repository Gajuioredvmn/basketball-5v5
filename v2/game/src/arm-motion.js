import {len3,qmul,qrot} from './skel.js';
// A flexion plane for an overhead reach. The hand can pronate to catch the
// ball without folding the elbow behind the shoulder. Work in thorax space
// so this also follows a turn, a left-handed takeoff or the opposite basket.
import {B, smooth, qnlerp} from './skel.js';
import {limitWrist} from './shape.js';

export function overheadPole(body, hand, x, y, z, out) {
  const {P}=body, m=body.sk.data;
  const c=B.UpperChest*16, shoulder=3*(hand?B.RArm:B.LArm);
  const dx=x-P[shoulder],dy=y-P[shoulder+1],dz=z-P[shoulder+2];
  const reach=len3(dx,dy,dz);
  if(reach<1e-5)return false;
  const up=(dx*m[c+4]+dy*m[c+5]+dz*m[c+6])/reach;
  const high=smooth(.24,.92,up);
  // Low hands put the elbow below the wrist. During elevation the elbow
  // opens laterally and then forward as the hand travels above the head.
  const lateral=(hand?-1:1)*(.66+.21*high);
  const forward=-.30+.94*high, lower=1-.92*high;
  for(let j=0;j<3;j++){
    out[j]=lateral*m[c+j]+forward*m[c+8+j]-lower*m[c+4+j];
  }
  return true;
}

// During the last dribble into a pull-up, the support hand travels forward
// and around the lead thigh before it meets the ball. Keep the wrist on
// the shooting side free. Work in the chest frame during a change of yaw.
export function gatherGuide(actor,h) {
  const a=actor.an.act, b=actor.bl;
  if(!a?.pullUp || !b.on || b.fly || h!==(a.mir?1:0))return false;
  const {P,sk}=actor.body,c=B.UpperChest*16,M=sk.data,sg=h?-1:1;
  const k=actor.body.c.H/2.14;
  const low=1-smooth(.26,.48,(b.y-P[1])/k);
  if(!low)return false;
  const w=(h?B.RHand:B.LHand)*3;
  const dx=P[w]-P[0],dy=P[w+1]-P[1],dz=P[w+2]-P[2];
  const along=(i)=>(dx*M[c+i]+dy*M[c+1+i]+dz*M[c+2+i])/k;
  const u=along(0)*sg,v=along(4),f=along(8);
  const wn=smooth(.42,.08,u);
  const side=sg*Math.max(0,.109-u)*low;
  const up=Math.max(0,.16-v)*low*wn;
  const out=Math.max(0,.39-f)*low*wn;
  if(Math.abs(side)+up+out<.001)return false;
  const goal=j=>P[w+j]+k*(side*M[c+j]+up*M[c+4+j]+out*M[c+8+j]);
  // Constrain the plane of flexion too. Moving just the wrist leaves
  // the elbow behind the ribs as the torso swings around the ball.
  const previous=actor.pole,weight=actor.poleW;
  const pole=actor.guidePole || (actor.guidePole=new Float32Array(3));
  for(let i=0;i<3;i++)pole[i]=sg*.82*M[c+i]-.63*M[c+4+i]-.18*M[c+8+i];
  actor.pole=pole;actor.poleW=.91*low*wn;
  actor.armIK(h,goal(0),goal(1),goal(2));
  actor.pole=previous;actor.poleW=weight;
  return true;
}

// The final arm IK can leave the hand pointing back along the forearm.
// Choosing a fresh wrist limit from that pose every frame can alternate
// between opposite sides of the joint. Approach the requested orientation
// from the last *visible* hand, then fit to the current forearm. Small
// tracking changes pass through exactly, including at high refresh rates.
export function followPalm(D,h,prior,dt,contact,limits) {
  const i=(h?B.RHand:B.LHand)*4,j=h*4;
  const dot=Math.abs(D[i]*prior[j]+D[i+1]*prior[j+1]+D[i+2]*prior[j+2]+D[i+3]*prior[j+3]);
  // Quaternion arc angles are half the physical rotation.
  const start=(contact?13:12)*dt;
  if(dot>=Math.cos(start))return false;
  const angle=Math.acos(dot),zone=(contact?6:4)*dt;
  const step=start+zone*(1-Math.exp((start-angle)/zone));
  const w=Math.sin(step);
  qnlerp(D,i,prior,j,D,i,w/(w+Math.sin(angle-step)));
  limitWrist(D,h,limits[0],limits[1]);
  return true;
}

// Recover a sprint swing through the side of the ribcage. Blending a
// low, trailing wrist straight into a high block can lift the elbow
// behind the shoulder with the hand still pointed at the floor. Guide
// the entire chain around the chest before the ordinary arm springs.
const driveAxes=new Float64Array(16);
export function pumpFromStride(a){
  const an=a.an,act=an.act,step=act?.chase;
  if(a.bl.on || a.fix || a.rim || a.seat || a.fold || a.passFinish || a.receiveT || a.dunkPose)return;
  if(!step && (act || an.ov || an.over))return;
  const gain=step ? 1-smooth(act.ev.off-4,act.ev.off,an.f) :
    smooth(5.2,14,an.vx*an.vx+an.vz*an.vz);
  if(!(gain>0))return;
  const {P,D,c}=a.body,T=driveAxes;
  qmul(T,0,D,4*B.UpperChest,c.Ai,4*B.UpperChest);
  qrot(T,4,T,0,0,1,0);qrot(T,8,T,0,0,0,1);
  for(let h=0;h<2;h++){
    if(!step && (a.reach[h] || a.rw[h]>.1 || a.last[h][6]>.1))continue;
    const i=h?33:21;
    const x=P[i+3]-P[i],y=P[i+4]-P[i+1],z=P[i+5]-P[i+2];
    const back=-(T[8]*x+T[9]*y+T[10]*z);
    if(back<=.032*a.k)continue;
    const down=-(T[4]*x+T[5]*y+T[6]*z);
    const angle=Math.atan2(back,down);
    if(angle<=.82)continue;
    const drop=(P[i+1]-P[i+7])*T[5]+(P[i]-P[i+6])*T[4]+(P[i+2]-P[i+8])*T[6];
    const weight=gain*smooth(.032,.148,back/a.k)*smooth(-.045,.145,drop/a.k);
    const swing=weight*(angle-.82-.205*Math.tanh((angle-.82)/.205));
    if(swing>.001){
      qrot(T,12,T,0,1,0,0);
      a.turnArm(h,-T[12]*swing,-T[13]*swing,-T[14]*swing);
    }
  }
}

// 沒事做的手臂自然垂在身體旁邊。動作捕捉換到我們的骨架之後手肘會往外開 26～31 度（真人走路、跑步大約 10～18 度），
// 十個人都架著手臂，看起來很僵、有稜有角。只收上臂往外開的那一部分，手肘彎度、手腕、前後擺動都不變；防守張手、接球、投籃時不動
export function relaxArms(a,dt){
  const an=a.an,busy=a.bl.on || an.act || an.ov || an.over || a.fix || a.rim || a.seat || a.fold || a.passFinish || a.receiveT || a.dunkPose || a.mode==='low' || a.mode==='ready' && an.screenStance;
  const {P,D,c}=a.body,T=driveAxes,R=a.relax ||= new Float32Array(2);
  qmul(T,0,D,4*B.UpperChest,c.Ai,4*B.UpperChest);
  qrot(T,4,T,0,0,1,0);qrot(T,8,T,0,0,0,1);qrot(T,12,T,0,1,0,0);
  for(let h=0;h<2;h++){
    const want=busy || a.reach[h] || a.rw[h]>.05 || a.last[h][6]>.05 ? 0 : 1;
    R[h]=a.fr_?want:R[h]+(want-R[h])*(1-Math.exp(-dt*(want?5:an.act?.chase?48:14)));
    if(R[h]<.01)continue;
    const i=h?33:21,s=h?-1:1,x=P[i+3]-P[i],y=P[i+4]-P[i+1],z=P[i+5]-P[i+2];
    const side=s*(x*T[12]+y*T[13]+z*T[14]),down=-(x*T[4]+y*T[5]+z*T[6]);
    // 每個人手臂離身體多開、前後擺多大不一樣（persona.js）
    const who=globalThis.NOPERS?null:an.persona,rest=.19+(who?who.arm:0);
    const fore=Math.atan2(x*T[8]+y*T[9]+z*T[10],Math.max(.02,down));
    if(side>0){
      const out=Math.atan2(side,Math.max(.02,down)),turn=-s*R[h]*(out>rest?(out-rest)*.55*smooth(1.25,.75,out):who && who.arm>0?(out-rest)*.6:0);
      if(Math.abs(turn)>.002)a.turnArm(h,T[8]*turn,T[9]*turn,T[10]*turn);
    }
    if(who){
      const turn=-R[h]*(who.swing-1)*Math.max(-.5,Math.min(.55,fore))*smooth(1.2,.7,Math.abs(fore));
      if(Math.abs(turn)>.003)a.turnArm(h,T[12]*turn,T[13]*turn,T[14]*turn);
    }
  }
}

// The stride spring and the two-bone rate limiter can retain a
// trailing elbow even after the target hand has started its ascent.
// Sweep the upper arm forward around the ribs while the wrist is
// still low. Rotate the whole chain, leaving the hinge, palm and
// finger angles untouched. A vertical reach needs no further turn.
export function gatherSwat(a,h,weight,dt){
  const {P,D,c}=a.body,i=h?33:21,s=h?-1:1,T=driveAxes;
  qmul(T,0,D,4*B.UpperChest,c.Ai,4*B.UpperChest);
  qrot(T,4,T,0,0,1,0);
  const x=P[i+3]-P[i],y=P[i+4]-P[i+1],z=P[i+5]-P[i+2];
  const up=(x*T[4]+y*T[5]+z*T[6])/a.k;
  if(up<-.12)return false;
  const low=((P[i+3]-P[i+6])*T[4]+(P[i+4]-P[i+7])*T[5]+(P[i+5]-P[i+8])*T[6])/a.k;
  if(low<.062)return false;
  qrot(T,8,T,0,0,0,1);
  const back=-(x*T[8]+y*T[9]+z*T[10])/a.k;
  if(back<.049)return false;
  qrot(T,12,T,0,1,0,0);
  const side=s*(x*T[12]+y*T[13]+z*T[14])/a.k;
  const gain=weight*smooth(-.12,.038,up)*smooth(.062,.205,low)*smooth(.114,.252,side);
  const yaw=-s*gain*Math.min(7.6*dt,Math.atan2(back-.049,Math.max(.14,side)));
  if(Math.abs(yaw)<.0001)return false;
  a.turnArm(h,T[4]*yaw,T[5]*yaw,T[6]*yaw);
  return true;
}

// A trailing defender plants, brings the free arm forward and lets it
// swing out for balance as the contesting shoulder goes up. Without a
// separate path, the mirrored two-arm windup brings the fingers through
// the other wrist and back past the temple before the ball even arrives.
// Pose this before the pickup IK so a rebound can still use either hand.
export function balanceSwat(a,act){
  const {ev,chase,boardGrip}=act,h=1-chase.hand;
  const f=a.an.f;
  // Open the recovery elbow with the lead shoulder. Waiting for
  // the last two running steps can sweep the guide fingertips through
  // the rising hand while both wrists are still below the chest.
  const drive=smooth(ev.off-9,ev.off-2.5,f);
  const clear=smooth(ev.off-2,ev.apex+2,f);
  const settle=1-smooth(ev.apex+2,ev.land,f);
  const take=boardGrip ? 1-smooth(.015,.153,boardGrip.t) : 1;
  const w=.94*drive*settle*take;
  // A low dribble leaves the block target at zero strength until the
  // end of the plant. Bring the leading forearm up outside the cheek
  // during that wind-up. The contact reach takes over at the jump.
  const lead=smooth(ev.off-9,ev.off-3.65,f)*(1-smooth(ev.off-.35,ev.off+3.5,f));
  if(lead>.001 && !boardGrip){
    const arm=chase.hand,i=arm?33:21,sign=arm?-1:1;
    const {P,sk}=a.body,M=sk.data;
    const height=smooth(ev.off-6.2,ev.off+1,f);
    const goal=j=>P[i+j]+(a.aA+a.aB)*
      (sign*(.195-.155*height)*M[48+j]+(.01+.64*height)*M[52+j]+.642*M[56+j]);
    const old=a.pole,weight=a.poleW;
    const pole=a.pole=a.guidePole??=new Float32Array(3);
    for(let j=0;j<3;j++)pole[j]=sign*.71*M[48+j]-.69*M[52+j]-.1*M[56+j];
    a.poleW=.91*lead;
    a.armIK(arm,goal(0),goal(1),goal(2),.92*lead);
    a.pole=old;a.poleW=weight;
  }
  if(w<.001 || boardGrip?.h===h || a.reach[h])return;
  const {P,sk}=a.body,M=sk.data,j=h?33:21,s=h?-1:1;
  const span=a.aA+a.aB;
  // Leave room for both fingertips when the ball switches side.
  const side=s*(.164+.185*clear),rise=.059-.399*clear,front=.645-.197*clear;
  const goal=i=>P[j+i]+span*(side*M[48+i]+rise*M[52+i]+front*M[56+i]);
  const old=a.pole,weight=a.poleW;
  const pole=a.pole=a.guidePole??=new Float32Array(3);
  for(let i=0;i<3;i++)pole[i]=s*.77*M[48+i]-.73*M[52+i]-.25*M[56+i];
  a.poleW=.95*w;
  a.armIK(h,goal(0),goal(1),goal(2),w);
  a.pole=old;a.poleW=weight;
}

// The defending hand is attached to the shoulder. At running speed a
// low-pass filter in court space leaves it several decimetres behind.
// Keep the same frame on the way down, until a real reach takes over.
export function contestTarget(a,h,r,dt){
  if(r?.anchor!=null){
    const j=r.anchor,P=a.body.P;
    r.x=P[j]+r.dx;r.y=P[j+1]+r.dy;r.z=P[j+2]+r.dz;
    r.local=true;
    if(a.raisedReach?.h===h)a.raisedReach=null;
    return r;
  }
  let t=a.raisedReach;
  if(!r?.contest){
    if(!t || t.h!==h)return r;
    if(r || a.fr_ || a.bl.on || a.an.act || !(a.rw[h]>.02)){
      a.raisedReach=null;
      return r;
    }
    t.w=0;
  }else{
    if(!t || t.h!==h || a.fr_){
      t=a.raisedReach={h,lift:a.fr_?r.lift:0,n:[0,0,0],pole:[0,0,0],local:true};
    }
    t.w=r.w;
  }
  const g=a.an.root,yaw=g.yaw,c=Math.cos(yaw),s=Math.sin(yaw);
  const side=h?-1:1, P=a.body.P,j=h?33:21;
  t.lift+=((r?.lift||0)-t.lift)*(1-Math.exp(-28*dt));
  const u=t.lift,out=side*(.30-.12*u),front=.61-.24*u;
  const length=(a.aA+a.aB)*.99;
  t.x=P[j]+length*(s*front+c*out);
  t.y=P[j+1]+length*(.16+.89*u);
  t.z=P[j+2]+length*(c*front-s*out);
  t.n[0]=s-.17*side*c;t.n[1]=-.15+.11*u;t.n[2]=c+.17*side*s;
  t.pole[0]=side*.31*c+.13*s;
  t.pole[1]=-1;
  t.pole[2]=-side*.31*s+.13*c;
  return t;
}
