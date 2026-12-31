// Shared guard for each player's left and right wrist. Test contact
// independently of the clip: a dunk continues well after the rim is clear.
import {guardHand,openArm} from './joint-limits.js';
import {smooth,lerp,qinvmul,qnorm,qrot,qbetween,qmul,qnlerp,qexp} from './skel.js';
import {limitWrist} from './shape.js';
import {followPalm} from './arm-motion.js';

const T=new Float64Array(16);

// The palm first clears the rim horizontally. Its old reach target
// fades for another 0.09 s, while the fingers and wrist take over.
export function releaseWeight(a,h){
  const d=a.dunkPose;
  if(!d?.releasedGrip || a.hook?.[h] || a.bl.on || a.receiveT || a.last[h][6]>.1)return 0;
  if(!d.two && h!==d.hand)return 1;
  return smooth(.106,.20,a.unhookAge);
}


// Measure swing in the palm's axes, including after pronation. The hand
// trails changes in forearm direction, not changes in world position. No
// inertia from pure roll, a cut to a new pose or an interrupted grip.
function carryPalm(a,h,dt,continuous,guard=false){
  const D=a.body.D,j=h?52:36,sg=h?-1:1;
  // Previous forearm quaternion, two loads, live flag and displayed angles.
  const u=(a.palmCarry ??= [new Float32Array(9),new Float32Array(9)])[h];
  qinvmul(T,0,D,j,D,j-4);
  qrot(T,4,T,0,sg,0,0);
  const x=T[4],y=T[5],z=T[6];
  let bend=0,side=0;
  if(continuous){
    qinvmul(T,0,D,j,u,0);
    qrot(T,7,T,0,sg,0,0);
    const w=1-Math.exp(-dt*26);
    // Resolve the two independent tangent directions. A quick change
    // of direction loads the heel of the palm before it recoils.
    bend=lerp(u[4],.033*sg*(y*T[7]-x*T[8])/dt,w);
    side=lerp(u[5],.022*(z-T[9])/dt,w);
  }
  for(let i=0;i<4;i++)u[i]=D[j-4+i];
  u[4]=bend;u[5]=side;u[6]=1;
  // Approach the stop progressively. Hard clamping here used to hold
  // the same wrist angle through an entire change of stride.
  const f=Math.atan2(y,sg*x)+bend,v=Math.asin(Math.max(-1,Math.min(1,z)))+side;
  const range=f<0?.42:.45;
  let flex=range*Math.tanh(f/range),dev=.20*Math.tanh(v/.20);
  if(guard){
    flex=-.11+.212*Math.tanh((f+.11)/.28);
    dev=.06+.123*Math.tanh((v-.06)/.17);
  }
  if(!continuous && guard && a.hq0 && a.armStart && !a.fr_){
    // A pointing signal or a steal can end inside a defensive shuffle.
    // Resume from the previous local bend, not the new clip's default.
    const q=a.hq0,P=a.armStart,i=6*h+3,k=4*h;
    const x=P[i],y=P[i+1],z=P[i+2],d=Math.sqrt(x*x+y*y+z*z);
    if(d>.01){
      T[0]=-q[k];T[1]=-q[k+1];T[2]=-q[k+2];T[3]=q[k+3];
      qrot(T,4,T,0,x/d,y/d,z/d);
      u[7]=Math.atan2(T[5],sg*T[4]);
      u[8]=Math.asin(Math.max(-1,Math.min(1,T[6])));
      continuous=true;
    }
  }
  if(continuous){
    // A quick plant or a reversal of the palm normal can otherwise add
    // the whole change in load to a single frame. Limit only wrist swing
    // in its two local axes. Arm travel and forearm roll still pass through.
    const df=flex-u[7],dv=dev-u[8],w=1-Math.exp(-65*dt),rate=w/(5.25*dt);
    const step=w/Math.sqrt(1+(df*df+dv*dv)*rate*rate);
    flex=u[7]+step*df;
    dev=u[8]+step*dv;
  }
  u[7]=flex;u[8]=dev;
  const c=Math.cos(dev);
  qbetween(T,0,sg*c*Math.cos(flex),c*Math.sin(flex),Math.sin(dev),x,y,z);
  qmul(D,j,D,j,T,0);
  qnorm(D,j);
  return true;
}

// Keep the fingers and wrist trailing the forearm, including through
// the transition from follow-through or a contested shot to a celebration.
export function softenWrist(a,h,history,dt,reset){
  const live=a.palmCarry?.[h][6];
  if(live)a.palmCarry[h][6]=0;
  if(a.last[h][6]>.1 || a.hook?.[h] || a.receiveT || a.fold || a.seat)return false;
  const low=guardHand(a,h);
  const arm=a.reach[h],signal=a.an.ov;
  const chase=a.an.act?.chase;
  if(dt>0 && chase && chase.hand!==h && !arm && !a.bl.on){
    carryPalm(a,h,dt,live && !reset,true);
    return true;
  }
  const leaving=signal?.out && signal.w<.7 && !arm && (a.mode==='low' || a.an.goal?.shading);
  const prepare=arm?.contest || arm?.cup!=null;
  if(dt>0 && (low || openArm(a,h) && (leaving || (!signal || signal.name==='sgF') &&
      (prepare || a.an.goal?.screenFlow || a.offerArm || a.rw[h]>.1 || arm?.cover!=null)))){
    carryPalm(a,h,dt,live && !reset,low || prepare || arm?.cover!=null || !arm);
    return true;
  }
  const off=a.looseArm===h,landing=releaseWeight(a,h);
  const d=a.dunkPose;
  // Retain the rim solver until the fingers have actually passed it.
  if(!off && d?.grip && (d.two || d.hand===h) && (d.g || a.fixU>.14) && !landing)return false;
  // The 300 ms release window belongs to the shooting hand only.
  if(!off && !landing && (a.snapT>0 || a.rim || a.dunkPose || a.fix || a.reach[h] || a.bl.on))return false;
  const an=a.an,p=a.body.P,i=h?33:21;
  const goal=a.scoreAge!=null && a.scoreAge<3 && !an.act;
  const raised=smooth(-.22,.18,(p[i+7]-p[i+1])/a.k);
  // A celebration can still be in full swing when the score timer
  // ends. Crossfade without dropping wrist control between the two.
  const score=goal?smooth(0,.19,a.scoreAge)*(1-smooth(2.6,3,a.scoreAge)):0;
  const gesture=!an.act && an.ov?.gs ? raised*an.ov.w : 0;
  const amount=Math.max(off?d.balanceWeight:0,score,gesture,landing);
  // A free hand must still have a safe range if no named overlay owns
  // it. Keep active throws, catches, dribbles and posed signs intact.
  if(!amount){
    if(an.act || a.rw[h]>.1 || an.ov?.gs || a.fp?.[h])return false;
    if(a.passFinish || an.over || a.hands?.[h] && a.hands[h]!=='relax' || !(dt>0))
      return !!limitWrist(a.body.D,h,.42,.45,.20);
    return carryPalm(a,h,dt,live && !reset);
  }
  const D=a.body.D,j=(h?13:9)*4,sg=h?-1:1;
  // Retain forearm pronation from the clip. Swing the long axis of the
  // palm towards the forearm without forcing the thumb to face a world axis.
  qrot(T,0,D,j,sg,0,0);
  qrot(T,3,D,j-4,sg,0,0);
  qbetween(T,6,T[0],T[1],T[2],T[3],T[4],T[5]);
  qmul(T,6,T,6,D,j);
  // Transport the last palm to the new arm direction first. Limit
  // only the remaining twist so a fast turn can still carry the arm.
  if((off || landing) && !reset){
    qrot(T,0,history,h*4,sg,0,0);
    qbetween(T,10,T[0],T[1],T[2],T[3],T[4],T[5]);
    qmul(T,10,T,10,history,h*4);
    const dot=Math.abs(T[6]*T[10]+T[7]*T[11]+T[8]*T[12]+T[9]*T[13]);
    const turn=Math.acos(Math.min(1,dot));
    if(turn>.0001){
      const w=Math.min(1-Math.exp(-15*dt),3.8*dt/turn);
      qnlerp(T,6,T,6,T,10,amount*(1-w));
    }
  }
  // Blend from the arm's extension at release to the current height
  // of the wrist. Never tie relaxation to the end of a landing clip.
  const open=off ? lerp(raised,d.balanceOpen,d.balanceWeight) : raised;
  const rest=.12+.03*Math.sin((an.handSeed||0)+h*2.2);
  qexp(T,10,0,sg*(.045-.075*open),-sg*(rest-.17*open));
  qmul(T,6,T,6,T,10);
  qnlerp(D,j,D,j,T,6,amount*(off?1:gesture?.72:.90));
  // Relaxation lags the elbow. Ease the world-space rotation, then keep
  // the result inside the moving wrist's anatomical range.
  const ext=lerp(goal?.42:.98,.21+.08*open,amount);
  const flex=lerp(goal?.45:.87,.29+.04*raised,amount);
  const dev=lerp(goal?.20:.38,.16,amount);
  if(!reset){
    qnlerp(D,j,D,j,history,h*4,amount*Math.exp(-dt*(off?21:27)));
    followPalm(D,h,history,dt,false,[ext,flex]);
  }
  limitWrist(D,h,ext,flex,dev);
  return true;
}
