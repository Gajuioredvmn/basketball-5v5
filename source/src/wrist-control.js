// Shared guard for each player's left and right wrist. Test contact
// independently of the clip: a dunk continues well after the rim is clear.
import {smooth,lerp,qrot,qbetween,qmul,qnlerp,qexp} from './skel.js';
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


// Keep the fingers and wrist trailing the forearm, including through
// the transition from follow-through or a contested shot to a celebration.
export function softenWrist(a,h,history,dt,reset){
  if(a.last[h][6]>.1 || a.hook?.[h] || a.receiveT || a.fold || a.seat)return false;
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
    return !!limitWrist(a.body.D,h,.42,.45,.20);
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
