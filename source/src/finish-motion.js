// The arm that is not dunking balances takeoff and follows the swing.
// Work in the shoulder frame, so turning in the air doesn't pin a hand
// in court space. Blend out of the gather and back into the landing clip.
import {clamp,smooth,lerp} from './skel.js';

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
  // The arm opens into the gather. On the way back the ulnar side
  // of the palm relaxes first. A reverse tucks the arm in sooner.
  const draw=d.load?smooth(d.rev?.17:.32,.79,t)*(1-smooth(.05,.38,d.t)):0;
  d.balanceLoad=draw*(.85+.15*seed);
  const side=.49+.1*drop+.27*arc+.11*trail+.07*seed+ .15*swing-.13*hang-.074*draw;
  const up=-.60+.36*arc-.04*trail+.19*swing-.19*hang+.075*catchUp;
  const fore=.47-.71*trail+.55*hang-.78*swing-.17*sweep;
  // Vary the elbow angle independently of the direction of the swing.
  const reach=.76+.16*smooth(.06,.76,t)-.051*hang+.043*swing+.018*seed
    -.092*catchUp-.051*sweep-.065*drop-.052*draw;
  const r=(a.aA+a.aB)*reach/Math.hypot(side,up,fore);
  const pole=d.balancePole ||= [0,0,0];
  const flare=sg*(.42+.18*arc+.10*sweep-.13*hang);
  pole[0]=cs*flare-sn;pole[1]=-.45-.36*arc+.21*hang;pole[2]=-sn*flare-cs;
  a.pole=pole;
  a.armIK(h,P[i]+r*(cs*sg*side+sn*fore),P[i+1]+r*up,P[i+2]+r*(cs*fore-sn*sg*side),w,w);
  a.pole=null;
  a.looseArm=h;
}
