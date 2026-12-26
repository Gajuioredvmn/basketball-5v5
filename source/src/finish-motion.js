// The arm that is not dunking balances takeoff and follows the swing.
// Work in the shoulder frame, so turning in the air doesn't pin a hand
// in court space. Blend out of the gather and back into the landing clip.
import {clamp,smooth,lerp} from './skel.js';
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
  const side=.49+.27*arc+.11*trail+.07*seed+.15*swing-.13*hang;
  const up=-.60+.36*arc-.04*trail+.19*swing-.14*hang;
  const fore=.47-.71*trail+.47*hang-.78*swing;
  // Vary the elbow angle independently of the direction of the swing.
  const reach=.76+.16*smooth(.06,.76,t)-.085*hang+.043*swing+.018*seed;
  const r=(a.aA+a.aB)*reach/Math.hypot(side,up,fore);
  const pole=d.balancePole ||= [0,0,0];
  pole[0]=cs*sg*.45-sn;pole[1]=-.45-.36*arc;pole[2]=-sn*sg*.45-cs;
  a.pole=pole;
  a.armIK(h,P[i]+r*(cs*sg*side+sn*fore),P[i+1]+r*up,P[i+2]+r*(cs*fore-sn*sg*side),w,w);
  a.pole=null;
  a.looseArm=h;
}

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
  const pulse=Math.sin((an.handClock||0)*5+(an.handSeed||0)+h*2.2);
  const ext=lerp(.98,(off?.20:.29)+.055*pulse,amount);
  const flex=lerp(.87,(off?.25:.34)-.052*pulse,amount);
  const dev=lerp(.38,.16,amount);
  const D=a.body.D;
  if(!reset)followPalm(D,h,history,dt,false,[ext,flex]);
  limitWrist(D,h,ext,flex,dev);
  return true;
}
