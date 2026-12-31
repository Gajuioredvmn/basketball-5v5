import {passFingers} from './pass-motion.js';
import {sellCut} from './cut-read.js';
import {leanPost} from './post-contact.js';
import {turnInside} from './screen-stance.js';
import {applyReactionGesture} from './reaction-gesture.js';
// Gesture indices are stable across teams and devices. The five accents
// affect the path of the trunk and both shoulders, not the playback speed.
import {clamp, smooth, qexp, qmul, len2} from './skel.js';
import {fittedPoses} from './hand-poses.js';
import {releaseWeight} from './wrist-control.js';
const clips = [3,11,7,23,34,0,8,15,20,42,101,105,109,121,133,102,110,114,125,150,204,230,206,212,255,213,217,224,231,244,
  302,322,316,332,345,301,319,327,335,352,
  412,477,433,440,499,403,428,421,441,466,505,511,525,544,588,507,520,529,536,554];
const accents = [
  // pitch, turn, roll, arm elevation, forearm roll, time of peak
  [.10,.16,-.06,.09,.11,.36], [-.12,-.10,.06,.16,-.17,.51],
  [.04,.29,.09,-.09,.24,.43], [.11,-.24,-.11,.05,-.24,.60],
  [-.05,.03,.00,-.13,.13,.29]
];
const signs=['fist','point','two','three','thumb','four','ok','phone','horns','open'];
const beats=['grip','pinch','hook','ok','fist','beak','pinch','clasp','grip','flick'];
export const POSE_COUNT=clips.length*accents.length*signs.length**2;
export function celebration(index){
  const id=((Math.trunc(index)%POSE_COUNT)+POSE_COUNT)%POSE_COUNT;
  const l=Math.floor(id/10)%10,r=id%10,style=Math.floor(id/100)%5;
  // A pointing hand with a compact counter-hand can make two
  // distinct beats. A raised thumb can instead open out of a chest fist.
  const point=l===1 && (r===0||r===4) ? 0 : r===1 && (l===0||l===4) ? 1 : -1;
  const sweep=l===4 && (r===0||r===3||r===9) ? 0 : r===4 && (l===0||l===3||l===9) ? 1 : -1;
  return {id,clip:'ce'+clips[Math.floor(id/500)],style,l,r,point,sweep,
    left:signs[l],right:signs[r],peak:accents[style][5]};
}
const own=s=>Math.max(0,clips.indexOf(s))*500+((s*113+21)%500);
// The gesture this athlete is known for, without advancing his cycle.
export const trademark=p=>celebration(own(p.uid));
// Relatively prime stride walks the entire library before repeating.
// No calls to the random stream used by game physics.
export function nextCelebration(p,signature=false) {
  const s=p.uid;
  const old=p.celebrationIndex ?? own(s);
  const id=p.celebrationIndex=signature && !p.usedSignature ? old : (old+3571)%POSE_COUNT;
  p.usedSignature=true;
  return celebration(id);
}
export function signAt(pose,phase,h){
  const i=h?pose.r:pose.l, t=phase-pose.peak+(h?-.041:.041);
  const u=phase-pose.peak;
  if(pose.point===h && u>=-.22 && u<.29){
    if(u<-.11)return 'pinch';
    if(u>.064 && u<.159)return 'grip';
    return 'point';
  }
  if(pose.sweep===h && u>=-.255 && u<-.064)return 'fist';
  if(t<-.24 || t>.40)return 'relax';
  if(t<-.12)return beats[i];
  if(t>.23)return i===0||i===7?'flick':'relax';
  return signs[i];
}
// Aim relative to the current shoulder line so the same gesture
// travels with a running player. Never claim a catching or carrying arm.
export function accentHands(a,o){
  const v=o.variant,point=v.point>=0,h=point?v.point:v.sweep;
  if(!(h>=0) || a.bl.on || a.reach[0] || a.reach[1] || a.rim || a.fix ||
     a.passFinish || a.fold || a.seat || a.an.fall || a.an.pin || a.an.act && !a.an.act.amb)return;
  const t=(o.f-o.c.s)/(o.c.l-1)-v.peak;
  const w=o.w*smooth(-.28,-.10,t)*(1-smooth(point?.25:.13,point?.39:.33,t));
  if(!(w>0))return;
  const P=a.body.P,s=h?-1:1,k=a.k;
  const dx=P[21]-P[33],dz=P[23]-P[35],r=Math.hypot(dx,dz);
  if(r<.1)return;
  const x=.5*(P[21]+P[33]),y=.5*(P[22]+P[34]),z=.5*(P[23]+P[35]);
  const cs=dx/r,sn=-dz/r;
  const beat=point ? smooth(-.126,.014,t)*(1-smooth(.036,.132,t))+
    smooth(.136,.239,t)*(1-smooth(.26,.38,t)) : smooth(-.19,.075,t);
  const side=s*(point?.14+.045*beat:-.065+.416*beat)*k;
  const depth=point?.32*k+.48*(a.aA+a.aB)*beat:(.28+.039*Math.sin(beat*Math.PI))*k;
  const lift=(point?.07-.13*beat:-.103+.112*beat)*k;
  a.palmTo(h,x+cs*side+sn*depth,y+lift,z-sn*side+cs*depth,
    -s*cs,-.16,s*sn,w,.76);
  if(point){
    const near=-s*.107*k,d=.238*k;
    a.palmTo(1-h,x+cs*near+sn*d,y-k*(.112-.045*beat),z-sn*near+cs*d,
      s*cs,.08,-s*sn,w,.60);
  }
}
const tmp=new Float32Array(4);
function bend(L,b,x,y,z){
  qexp(tmp,0,x,y,z);
  qmul(L,b*4,L,b*4,tmp,0);
}
// Stand differently while watching a play. Each player settles over the
// support side and counter-rotates the rib cage. This only adds upper-body
// rotations, before FK, the arm clearance pass and the wrist limits.
function stance(anim,r,dt,speed){
  const active=r.freePose && !anim.pin && !anim.fall && !anim.bq && !anim.air &&
    !anim.over && !anim.ov && (!anim.act || anim.act.amb && anim.act.c?.b==null);
  const prev=r.stance;
  if(!active){
    if(prev){
      // A signature gesture fades in over the outgoing reaction. A
      // grab, fall or new play must never inherit a raised elbow.
      if(prev.active)prev.outgoing=anim.ov?.variant;
      prev.active=false;
    }
    return null;
  }
  const a=prev ?? (r.stance={});
  if(!a.active || r.time<a.time || dt>.25){
    a.ready=a.lift=a.loss=a.arm=a.open=a.lag=a.pump=0;
    a.outgoing=null;
    a.active=true;
  }
  a.time=r.time;
  const w=(1-smooth(.45,4.2,speed))*(.72+.28*r.flair)*(1-.85*r.impact);
  const fast=1-Math.exp(-18*dt),slow=1-Math.exp(-10*dt);
  a.ready+=(w*r.ready-a.ready)*fast;
  a.lift+=(w*r.joy-a.lift)*fast;
  a.loss+=(w*r.regret-a.loss)*slow;
  // Elbows trail the sternum, and fingers open in anticipation of a
  // catch. A quick accent rebounds once as the shoulder comes to rest.
  a.arm+=(a.lift-a.arm)*slow;
  a.open+=(a.ready-a.open)*slow;
  const left=anim.feet?.[0].lock,right=anim.feet?.[1].lock;
  const planted=left===right?0:left?1:-1;
  const shift=Math.sin(r.breath*.69+r.phase);
  const weight=.55*r.side+.45*shift;
  const weightShift=w*r.relax*(planted || weight);
  a.lag+=(weightShift-a.lag)*(1-Math.exp(-dt*4.6));
  const fiery=r.signature===1,playful=r.signature===2,quiet=r.signature===0;
  const stir=w*r.surprise;
  const show=w*(r.intro?r.accent:0);
  const ease=r.seated ? .65 : 1;
  const lift=a.lift+.44*(a.lift-a.arm);
  a.pitch=ease*((quiet ? -.072 : -.115)*lift+(.159+.036*r.load)*a.loss+
    .066*a.ready+.044*w*r.load*r.relax-.058*stir-.065*show);
  // The chin dips after a miss, followed by a small "no". The
  // existing eye target can keep following the rebound independently.
  const mood=r.feel.mood, wear=r.feel.wear;
  a.pitch+=ease*w*r.relax*(.084*wear-.045*mood);
  a.roll=ease*(-.078*a.lag+(playful ? .106 : .046)*r.side*(lift+show)-.035*r.side*a.loss);
  a.yaw=ease*(.087*w*r.intent*r.turn+.054*a.lag+.072*r.side*(lift+show));
  a.nod=.131*a.loss-(quiet ? .09 : .05)*lift-.045*stir;
  a.nod+=ease*(.048*wear*w*r.relax-.047*mood*w*r.relax);
  a.shake=a.loss*.145*Math.sin(16*r.playTime+.35*r.side)*smooth(.14,.35,r.playTime);
  // Claps and seated reactions already have recorded hand contact.
  // Keep these palms, and the recorded gesture clips, on their own paths.
  const choreographed=r.seated || anim.act?.amb && !r.intro;
  const loose=choreographed ? 0 : anim.act?.amb ? .47 : 1;
  a.shoulder=loose*(.045*stir+.044*show+.049*a.ready+(fiery ? .104 : .063)*lift-.071*a.loss);
  a.forward=loose*(.070*a.ready+.072*a.loss-.052*lift);
  a.flex=loose*((fiery ? .40 : quiet ? .19 : .30)*a.arm+.15*show);
  // One beat of the leading fist, then let it fall before the smile
  // fades. Stay compact while running or waiting for the next rebound.
  const beat=smooth(.08,.35,r.playTime)*(1-smooth(.46,.94,r.playTime));
  const emphatic=loose*beat*a.lift*(fiery ? 1.19 : playful ? .85 : quiet ? .51 : .76);
  a.pump+=(emphatic-a.pump)*fast;
  a.question=loose*a.loss*(fiery || playful ? .52 : .23);
  a.invite=loose*(.17*a.open+.08*stir);
  a.fan=loose*clamp(.69*a.ready+.38*a.loss+.26*stir+(playful ? .60 : 0)*a.arm);
  a.squeeze=clamp(loose*(fiery ? 1.18 : playful ? 0 : quiet ? .54 : .39)*a.lift+.27*a.pump);
  return a;
}
// Local rotations before FK keep bone lengths intact. The planted feet
// and the free arm in a carry continue to use the normal IK constraints.
export function articulate(anim,dt){
  if(!anim.b.c.build?.parts)return;
  if(anim.cutRead || anim.cutLean || anim.act?.cut)sellCut(anim,bend,dt);
  if(anim.postPose || anim.postLean)leanPost(anim,dt,bend);
  if(anim.squeeze)turnInside(anim,bend);
  const L=anim.b.L,o=anim.ov,v=o?.variant;
  const t=anim.handClock=(anim.handClock||0)+dt;
  const seed=anim.handSeed ??= [...anim.b.c.name].reduce((a,c)=>(a*31+c.charCodeAt(0))%97,1)*.73;
  const r=anim.reaction;
  const speed=anim.sim && !v && (!anim.act || anim.act.amb) ? len2(anim.sim.vx,anim.sim.vz) : 0;
  let a=r && stance(anim,r,dt,speed);
  // Shared by authored responses and the ordinary recovery stride.
  const reply=r?.exchange;
  if(reply?.focus && !anim.act && !anim.pin && !anim.fall && !anim.bq){
    bend(L,2,0,.42*reply.yaw,0);
    bend(L,3,-.45*reply.lift,.58*reply.yaw,0);
    bend(L,4,reply.pitch,.5*reply.yaw,0);
  }
  if(o?.response)return applyReactionGesture(anim,dt,speed);
  let mix=1;
  if(v && !o.out && o.w<1 && r?.stance?.outgoing===v && !anim.act && !anim.pin && !anim.fall && !anim.bq){
    mix=1-smooth(0,1,o.w);
    a=r.stance;
  }
  if(r && !anim.pin && !anim.fall && !anim.bq && (!anim.act || anim.act.amb)){
    let turn=r.turn*r.lean*.115+(a ? mix*a.yaw : 0);
    let pitch=r.chest+(a ? mix*a.pitch : 0),roll=r.sway+(a ? mix*a.roll : 0);
    // Hinge into a box-out above the planted hips. The contact-side
    // shoulder sets back first, then the ball-side shoulder leads up.
    const board=r.board;
    let lead=0;
    if(board?.weight){
      const w=board.weight;
      lead=w*board.side*board.rise;
      pitch+=w*(.116*board.box-.067*board.rise);
      turn+=.112*w*board.brace-.087*lead;
      roll+=.053*w*board.brace+.047*lead;
    }
    bend(L,2,pitch*.51,turn*.45,roll*.42);
    bend(L,3,pitch*.49,turn*.55,roll*.58);
    bend(L,4,r.nod+(a ? mix*a.nod : 0)-pitch*.4,a ? mix*(a.shake-.27*a.yaw) : 0,-roll*.38);
    // Small differences in shoulder timing avoid a bilateral shrug.
    const offset=r.side*(r.sway*.28+.39*(a ? mix*a.shoulder : 0))+.057*lead;
    const raise=r.raise+(a ? mix*a.shoulder : 0),front=a ? mix*a.forward : 0;
    bend(L,6,0,-front,raise+offset);
    bend(L,10,0,front,-raise+offset);
  }
  if(r?.pairReady && !anim.act && !anim.pin && !anim.bq){
    const t=r.feel.pair,open=Math.max(0,t),load=Math.max(0,-t);
    // Draw both elbows behind the ribs and the chin back. The sternum
    // reaches forward, the shoulder line opens, then each side settles.
    // Hinge above the pelvis. Sliding the whole rig forward makes the
    // knees collide before the players' chests can reach each other.
    const forward=r.feel.lean*open;
    bend(L,1,forward+.060*load,0,0);
    bend(L,2,.085*open+.063*load,0,0);
    bend(L,3,-.188*open-forward,0,0);
    bend(L,4,-.244*open+.05*load,.071*open,.037*open);
    for(let h=0;h<2;h++){
      const s=h?-1:1,i=h?10:6;
      bend(L,i,0,.13*s*open,.063*s*open);
      bend(L,i+1,0,.45*s*open,s*(.59*open+.09*load));
      bend(L,i+2,0,-s*(.39*open+.28*load),0);
    }
  }
  if(v){
    const [pitch,yaw,roll,up,turn,peak]=accents[v.style];
    const f=(o.f-o.c.s)/(o.c.l-1);
    const pulse=d=>smooth(peak-.29,peak,f-d)*(1-smooth(peak+.055,peak+.35,f-d));
    const accent=o.w*(pulse(-.047)-.24*pulse(.18));
    if(v.sweep>=0){
      const turn=(v.sweep?-1:1)*o.w*(pulse(.05)-.28*pulse(-.15));
      bend(L,3,-.04*turn*turn,.115*turn,0);
      bend(L,4,.016*turn*turn,.18*turn,0);
    }
    for(let j=1;j<=3;j++)bend(L,j,pitch*accent/3,yaw*accent/3,roll*accent/3);
    bend(L,4,-pitch*accent*.36,-yaw*accent*.39,roll*accent*.25);
    for(let h=0;h<2;h++){
      const s=h?-1:1,b=h?10:6,w=o.w*pulse(h?.04:0);
      const index=h?v.r:v.l;
      bend(L,b,0,-yaw*w*.17,up*s*w*.32);
      bend(L,b+1,turn*s*w*.32,(index-4.5)*.038*w*s,up*s*w);
      bend(L,b+2,turn*s*w*.46,0,-s*w*.032*(index%4));
      bend(L,b+3,turn*s*w,.034*s*w*(index%3-1),s*.10*o.w*(pulse(.072)-pulse(-.075)));
    }
    if(!a)return;
  }
  if(anim.act && !anim.act.amb || anim.pin || anim.fall || anim.bq)return;
  const u=Math.sin(t*1.96+seed),w=Math.sin(t*2.85+.78*seed);
  const k=anim.act?.amb ? 1 : .46*mix/(1+speed);
  for(let j=1;j<=3;j++)bend(L,j,k*.006*u,k*.012*w,k*.008*Math.sin(seed+t*1.64));
  if(anim.act?.c?.b!=null)return;
  for(let h=0;h<2;h++){
    const i=h?10:6,s=h?-1:1,q=t*(1.73+h*.35)+seed+2.1*h;
    bend(L,i,k*.016*u,0,s*k*.022*Math.sin(q));
    // On the lead side the shoulder comes up first, the elbow folds,
    // then the palm rolls. Stop adding flexion to an already folded arm.
    const lead=a && r.side===s;
    const curl=a ? mix*(a.flex*(lead?1:.31)+a.invite*(lead ? .78 : 1)) : 0;
    const pump=a ? mix*a.pump*(lead?1:.11) : 0;
    const ask=a ? mix*a.question*(lead ? .63 : 1) : 0;
    const elbow=(curl+pump+ask)*(1-smooth(.66,.88,Math.abs(L[(i+2)*4+1])));
    bend(L,i+1,k*.035*Math.cos(q),k*.036*Math.sin(q+.23)-s*(.32*curl+.12*pump+.28*ask),s*(k*.023*u+.36*curl+.04*pump+.29*ask));
    bend(L,i+2,k*.054*Math.sin(q-.34),-s*elbow,-s*k*.042*Math.cos(q-.32));
    bend(L,i+3,s*(k*.10*Math.sin(q-.58)-.35*curl-.18*pump+.51*ask),k*.05*Math.sin(q-.36),s*k*.082*Math.cos(q-.57));
  }
}

// Delays are measured from the last cue, in seconds. A new cue starts
// from the actual pose, even if a gesture was interrupted midway through.
function gestureBlend(t,i,closing,littleFirst){
  if(i===12)return smooth(closing?0:.049,closing?.10:.205,t);
  if(i<4){
    // On release clear the thumb before unfolding the index. On closing
    // let the distal thumb settle across already flexed fingers.
    const delay=(closing?.058:0)+(i===3?.024:0);
    return smooth(delay,delay+(closing?.132:.103),t);
  }
  const d=(i-4)%4;
  const lead=closing && littleFirst?3-d:d;
  const delay=(closing?0:.037)+lead*.023+(i>=8?.024:0);
  return smooth(delay,delay+.122,t);
}

// Free hands form a relaxed cascade. The leading bend is at the knuckle,
// with lag at the second joint and progressively more closure on the ulnar side.
export function shapeHand(actor,h,dt){
  const b=actor.body,an=actor.an,explicit=actor.fp[h];
  const gesture=actor.hands?.[h];
  const landing=releaseWeight(actor,h);
  const released=landing>0 && !explicit && (!gesture || gesture==='relax' || gesture==='open');
  const rest=actor.coach && actor.benchPose?.rest>.14;
  const name=rest && (actor.coach.id&1)!==h ? 'fist' :
    released?'relax':explicit || gesture || (actor.rw[h]>.4?'open':'relax');
  if(!b.c.build?.parts && !actor.coach){
    b.setFingers(h,name,1-Math.pow(.5,dt/.045));return;
  }
  const t=an.handClock||0,seed=(an.handSeed||0)+h*4.28;
  const side=h?-1:1;
  const speed=Math.min(1,len2(an.sim.vx,an.sim.vz)/5);
  const pose=b.fp[h];
  const hands=actor.gestureState ||= [];
  const state=hands[h] ||= {from:new Float32Array(16),old:new Float32Array(16),age:0};
  const old=state.old;
  old.set(pose);
  const grip=actor.last[h][6]>.15 || actor.hook?.[h] || (actor.rim && (actor.rim.two || actor.rim.hand===h));
  const free=!grip && (released || actor.looseArm===h || !explicit && (!gesture||gesture==='relax') && actor.rw[h]<.25);
  const tracked=grip || explicit==='ball';
  const timed=!tracked && !explicit && (gesture || actor.rw[h]<.25);
  if(!timed)state.name=null;
  else if(state.name!==name){
    state.from.set(pose);
    state.age=state.name==null && free?.3:0;
    state.name=name;
    state.littleFirst=Math.sin(seed+1.7*t)>.28;
  }
  state.age+=dt;
  b.setFingers(h,name,1);
  if(free){
    const e=(h?12:8)*3, P=b.P;
    const raised=clamp((P[e+4]-P[e-2]+.38)/.56);
    const pulse=Math.sin(t*(2.2+.27*Math.cos(seed))+seed);
    const base=.115+.052*pulse+.06*Math.sin(seed)+speed*.12;
    const flex=(.8-.38*raised)*(.46+.54*Math.sin(t*1.48+seed*1.7));
    pose[0]+=.12*flex;pose[1]-=.11+.065*Math.cos(t*1.9+seed);pose[2]+=.11*flex;pose[3]+=.18*flex;
    for(let i=0;i<4;i++){
      const lead=.042*Math.sin(t*3.6+seed+i*.89);
      const curl=base+.055*i+.14*flex+lead;
      pose[4+i]=(.18+.06*i+curl)*(1-.40*raised);
      pose[8+i]=(.27+.067*i+1.22*curl+.024*Math.sin(seed+i+t*2.3))*(1-.31*raised);
    }
    pose[12]=.036+.016*Math.sin(t*1.6+seed)+.017*raised;
    // Mild, asynchronous tightening of the two outer fingers as the
    // hand swings. The thumb keeps its own opposition rhythm.
    const outer=smooth(.38,1,Math.sin(t*2.11+seed));
    pose[6]+=.061*outer;pose[7]+=.137*outer;
    pose[10]+=.079*outer;pose[11]+=.174*outer;
    // The thumb can oppose while the index stays extended. Pick up
    // the previous wrist load, then let the outer pair settle first.
    const carry=actor.palmCarry?.[h];
    if(carry?.[6] && !actor.bl.on && !actor.reach[h] && !actor.receiveT && !actor.fr_ &&
       !actor.fold && !actor.seat && !actor.rim && !actor.fix &&
       !actor.passFinish && !an.act && !an.ov?.gs && !explicit && !released && actor.looseArm!==h){
      const fold=Math.tanh(3.6*carry[4]),edge=Math.tanh(5*carry[5]);
      pose[1]+=.18*edge;
      pose[3]+=.10*edge;
      pose[6]-=.092*fold;
      pose[7]-=.155*fold;
      pose[10]-=.115*fold;
      pose[11]-=.18*fold;
      pose[12]+=.016*fold;
      // On a straight run the leading elbow brings a loosely cupped hand
      // up with it. Relax on the way back, letting the wrist load and the
      // existing per-joint lag carry the fingers through each reversal.
      if(speed>.55 && (actor.mode==='ready' || actor.mode==='free') &&
         !an.reaction?.stance?.active && !(actor.scoreAge!=null && actor.scoreAge<3)){
        const {vx,vz}=an.sim, yaw=an.root.yaw;
        const forward=vx*Math.sin(yaw)+vz*Math.cos(yaw);
        const run=smooth(2.75,4.9,forward);
        // The midpoint of the elbow swing lies behind the shoulder
        // (~13 cm at 5.8 m/s), even when moving straight ahead.
        const swing=Math.tanh(.76+((P[e]-P[e-3])*vx+(P[e+2]-P[e-1])*vz)/actor.k);
        const close=.56+.13*swing-.085*fold+.035*pulse;
        for(let i=0;i<4;i++){
          const curl=close+.068*i-.019*i*fold;
          pose[4+i]+=run*(curl-pose[4+i]);
          pose[8+i]+=run*(.125+1.21*curl-pose[8+i]);
        }
        pose[0]+=run*(.41*close-pose[0]);
        pose[1]+=run*(-.13+.09*edge-pose[1]);
        pose[2]+=run*(.15+.1*close-pose[2]);
        pose[3]+=run*(.56*close+.06*edge-pose[3]);
        pose[12]+=run*(.031-.019*close-pose[12]);
      }
    }
    const r=an.reaction,a=r?.stance;
    if(a?.active && !actor.bl.on && !actor.reach[h] && !actor.receiveT &&
      !actor.fold && actor.looseArm!==h && !explicit && !released){
      const lead=r.side===side;
      const fan=a.fan*(lead ? .75 : 1),close=a.squeeze*(lead?1:.25);
      // Use the fitted fist, including thumb opposition and adduction.
      // The thumb follows the other fingers on the way in.
      const fist=fittedPoses.fist;
      const thumb=smooth(.17,1,close);
      for(let i=0;i<4;i++){
        pose[i]+=thumb*(fist[i]-pose[i]);
        const open=fan*(1-.085*i);
        pose[4+i]+=close*(fist[4+i]-pose[4+i])-open*(pose[4+i]-.072);
        pose[8+i]+=close*(fist[8+i]-pose[8+i])-open*(pose[8+i]-.12);
      }
      pose[1]-=.24*fan;
      pose[12]+=.085*fan-close*pose[12];
    }
    // Spread on the backswing, then let the little and ring fingers
    // settle first. A made basket has its own short unloading phase.
    // Explicit signs, a live reach and the hand on the rim have priority.
    const off=actor.looseArm===h;
    const age=actor.scoreAge;
    const rest=age!=null && !an.act && !actor.bl.on && !actor.reach[h] && !actor.receiveT && !actor.fold;
    if(off || rest || released){
      const d=actor.dunkPose;
      const phase=released?actor.unhookAge:off?d.t:age;
      // Only the shooting hand completes the full release. A dropped
      // off-ball arm keeps its gait rather than mirroring the shooter.
      const shooting=actor.scoreHand===h;
      const onset=.067+.042*Math.sin(seed);
      const intensity=shooting?1:actor.scoreHand>=0?.43:.61*raised;
      // The release cue relaxes a raised shooting hand. Once a new
      // fist closes, preserve its thumb and finger targets instead.
      const ease=a?.active && r.side===side ? 1-smooth(.04,.67,a.squeeze) : 1;
      const w=released?landing:off?d.balanceWeight:ease*intensity*smooth(0,onset+.063,age)*(1-smooth(.64,1.16,age));
      const fan=released ? ((d.two || h===d.hand) ? .72 : .34)*raised :
        off?d.balanceOpen:1-smooth(onset,.46+onset,age);
      for(let i=0;i<4;i++){
        const release=smooth(onset+.035*(3-i),onset+.26+.035*(3-i),phase);
        const load=off && !released ? d.balanceLoad||0 : 0;
        const curl=(.24+.082*i+.07*release)*(1-.69*fan)
          +load*(.025+.066*i+.026*Math.sin(seed+i*1.53));
        pose[4+i]+=w*(curl-pose[4+i]);
        pose[8+i]+=w*(.065+1.18*curl-pose[8+i]);
      }
      pose[1]+=w*(-.065-.23*fan-pose[1]);
      pose[3]+=w*(.24-.17*fan-pose[3]);
      pose[12]+=w*(.029+.087*fan-pose[12]);
    }
  }else if(name==='open'&&!grip){
    for(let i=0;i<4;i++){
      const u=.05+.03*Math.sin(t*4.2+seed-i*.33);
      pose[4+i]+=(1+i*.38)*u;pose[8+i]+=(1+i*.24)*u;
    }
    if(gesture && !explicit && actor.rw[h]<.25){
      // Spread and adduction are independent of flexion. A flat palm
      // can gather all four fingers, then fan out in two pairs.
      const gather=smooth(-.38,.78,Math.sin(4.36*t+seed));
      pose[12]=.17-.166*gather;
      pose[1]+=.42*smooth(-.41,.82,Math.sin(4.36*t+seed-.56));
      pose[2]+=.12*gather;
      pose[3]+=.19*gather;
    }else pose[12]+=.012*Math.sin(t*3.3+seed);
  }
  const screen=actor.reach?.[h];
  if(screen?.close && !grip && !explicit && !actor.bl.on){
    // Fold the trailing fingers first. The outer hand cups the opposite
    // wrist while the inner one rests against the waistband.
    const w=screen.close;
    const curl=(screen.cover ? .43:.59)+.082*Math.sin(t*2.66+seed);
    for(let i=0;i<13;i++){
      const m=i>=4 && i<=11?curl+.041*((i-4)%4):i===12?1:curl;
      pose[i]+=w*(fittedPoses.relax[i]+m*(fittedPoses.grip[i]-fittedPoses.relax[i])-pose[i]);
    }
  }
  // A box-out uses the body to hold space. Only open into a catch
  // as the ball comes down, before the actual grab owns the fingers.
  const board=an.reaction?.board;
  if(board?.weight && actor.reach?.[h]===board.targets[h] && !actor.bl.on &&
     !an.act && !explicit && !gesture && !released && !grip){
    const cup=board.targets[h].cup,w=smooth(.03,.55,actor.rw[h]);
    const loose=fittedPoses.relax,catching=fittedPoses.ball;
    for(let i=0;i<13;i++){
      const goal=loose[i]+cup*(catching[i]-loose[i]);
      pose[i]+=w*(goal-pose[i]);
    }
  }
  const scale=.92+.12*Math.sin(seed);
  const cue=timed && state.age<.27*scale;
  // Avoid an extra frame-dependent filter on a cue.
  if(cue){
    const a=state.from;
    const closing=pose[4]+pose[5]+pose[6]+pose[7]>a[4]+a[5]+a[6]+a[7];
    for(let i=0;i<13;i++){
      const w=gestureBlend(state.age/scale,i,closing,state.littleFirst);
      pose[i]=a[i]+(pose[i]-a[i])*w;
    }
    // Clear the path of the curling fingertips before the thumb crosses.
    const arc=smooth(.26,1.1,Math.abs(a[4]-pose[4])+Math.abs(a[5]-pose[5]));
    pose[1]-=.32*arc*Math.sin(Math.PI*clamp(state.age/(.21*scale)));
  }else{
    for(let i=0;i<13;i++){
      const lag=tracked?.045:i<4?.056:i<8?.031+.006*(i-4):i<12?.047+.006*(i-8):.041;
      pose[i]=old[i]+(pose[i]-old[i])*(1-Math.pow(.5,dt/lag));
    }
  }
  if(actor.passFinish && !grip && !actor.reach?.[h])passFingers(actor.passFinish,h,pose);
  // Limit independent splay to extended fingers. Paired adduction keeps
  // ring and little fingers together while the middle/index pair opens.
  const split=name==='open' && timed ? .105*smooth(.22,1,Math.sin(5.2*t+seed)) : 0;
  for(let i=0;i<3;i++){
    const d=i===0?0:i+1;
    const wobble=.022*Math.sin(2.3*t+seed+side*i);
    const fan=tracked?0:(wobble+(i?split:0))*clamp(1-pose[4+d])*clamp(pose[12]/.04);
    pose[13+i]=old[13+i]+(fan-old[13+i])*(1-Math.exp(-30*dt));
  }
}
