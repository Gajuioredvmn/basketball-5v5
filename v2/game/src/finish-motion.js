// The arm that is not dunking balances takeoff and follows the swing.
// Work in the shoulder frame, so turning in the air doesn't pin a hand
// in court space. Blend out of the gather and back into the landing clip.
import {clamp,smooth,lerp,qrot,qbetween,qmul,qnlerp,qexp} from './skel.js';
import {limitWrist} from './shape.js';
import {followPalm} from './arm-motion.js';

export function counterSwing(a,dt) {
  const d=a.dunkPose,an=a.an,ev=an.act?.ev;
  a.looseArm=null;
  if(!d?.grip || d.two || !ev || ev.rel==null)return;
  const h=1-d.hand,sg=h?-1:1;
  const off=ev.off??ev.rel-10;
  const t=d.g?1:clamp((an.f-off)/Math.max(1,ev.rel-off));
  const enter=d.g?1:smooth(off-3,off+3,an.f);
  // Load the hand only once it has actually left the ball.
  const free=1-smooth(.02,.56,a.last[h][6]);
  const exit=d.releasedGrip?1-smooth(.015,.2,a.unhookAge):1;
  const w=d.balanceWeight=lerp(d.balanceWeight||0,enter*free*exit,1-Math.exp(-dt*23));
  if(w<.003 || !free)return;
  const P=a.body.P,i=(h?11:7)*3;
  const yaw=an.root.yaw,cs=Math.cos(yaw),sn=Math.sin(yaw);
  const hang=smooth(0,.31,d.t),seed=Math.sin(an.handSeed||0);
  const arc=Math.sin(t*Math.PI),trail=smooth(.28,.98,t);
  const swing=d.ch?Math.sin((d.ch.th-.065*d.ch.v.th)*Math.PI/180)*hang:0;
  // The elbow folds after the shoulder changes direction. The wrist
  // continues past the hip before coming back under the shoulder.
  const sweep=d.ch?clamp(d.ch.v.th/145,-1,1)*hang:0;
  const catchUp=smooth(.035,.23,d.t)*(1-smooth(.23,.53,d.t));
  const drop=d.releasedGrip?smooth(0,.16,a.unhookAge):0;
  d.balanceOpen=clamp(.77*arc+.41*trail*(1-hang)+.29*Math.abs(sweep)+.68*drop);
  const side=.49+.1*drop+.27*arc+.11*trail+.07*seed+.15*swing-.13*hang;
  const up=-.60+.36*arc-.04*trail+.19*swing-.19*hang+.075*catchUp;
  const fore=.47-.71*trail+.55*hang-.78*swing-.17*sweep;
  // Vary the elbow angle independently of the direction of the swing.
  const reach=.76+.16*smooth(.06,.76,t)-.051*hang+.043*swing+.018*seed
    -.092*catchUp-.051*sweep-.065*drop;
  const r=(a.aA+a.aB)*reach/Math.hypot(side,up,fore);
  const pole=d.balancePole ||= [0,0,0];
  const flare=sg*(.42+.18*arc+.10*sweep-.13*hang);
  pole[0]=cs*flare-sn;pole[1]=-.45-.36*arc+.21*hang;pole[2]=-sn*flare-cs;
  a.pole=pole;
  a.armIK(h,P[i]+r*(cs*sg*side+sn*fore),P[i+1]+r*up,P[i+2]+r*(cs*fore-sn*sg*side),w,w);
  a.pole=null;
  a.looseArm=h;
}

const T=new Float64Array(16);

// Keep the fingers and wrist trailing the forearm, including through
// the transition from follow-through or a contested shot to a celebration.
export function softenWrist(a,h,history,dt,reset){
  if(a.last[h][6]>.1 || a.hook?.[h] || a.receiveT || a.fold || a.seat)return false;
  const off=a.looseArm===h;
  // The 300 ms release window belongs to the shooting hand only.
  if(!off && (a.snapT>0 || a.rim || a.dunkPose || a.fix || a.reach[h] || a.bl.on))return false;
  const an=a.an,p=a.body.P,i=h?33:21;
  const goal=a.scoreAge!=null && a.scoreAge<3 && !an.act;
  const raised=smooth(-.22,.18,(p[i+7]-p[i+1])/a.k);
  // A celebration can still be in full swing when the score timer
  // ends. Crossfade without dropping wrist control between the two.
  const score=goal?smooth(0,.19,a.scoreAge)*(1-smooth(2.6,3,a.scoreAge)):0;
  const gesture=!an.act && an.ov?.gs ? raised*an.ov.w : 0;
  const amount=off ? a.dunkPose.balanceWeight : Math.max(score,gesture);
  if(!amount)return false;
  const D=a.body.D,j=(h?13:9)*4,sg=h?-1:1;
  // Retain forearm pronation from the clip. Swing the long axis of the
  // palm towards the forearm without forcing the thumb to face a world axis.
  qrot(T,0,D,j,sg,0,0);
  qrot(T,3,D,j-4,sg,0,0);
  qbetween(T,6,T[0],T[1],T[2],T[3],T[4],T[5]);
  qmul(T,6,T,6,D,j);
  // Transport the last palm to the new arm direction first. Limit
  // only the remaining twist so a fast turn can still carry the arm.
  if(off && !reset){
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
  const open=off?a.dunkPose.balanceOpen:raised;
  const rest=.12+.03*Math.sin((an.handSeed||0)+h*2.2);
  qexp(T,10,0,sg*(.045-.075*open),-sg*(rest-.17*open));
  qmul(T,6,T,6,T,10);
  qnlerp(D,j,D,j,T,6,amount*(off?1:gesture?.72:.90));
  // Relaxation lags the elbow. Ease the world-space rotation, then keep
  // the result inside the moving wrist's anatomical range.
  const ext=lerp(.98,.21+.08*open,amount);
  const flex=lerp(.87,.29+.04*raised,amount);
  const dev=lerp(.38,.16,amount);
  if(!reset){
    qnlerp(D,j,D,j,history,h*4,amount*Math.exp(-dt*(off?21:27)));
    followPalm(D,h,history,dt,false,[ext,flex]);
  }
  limitWrist(D,h,ext,flex,dev);
  return true;
}
