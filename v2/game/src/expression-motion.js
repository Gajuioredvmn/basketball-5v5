import {len2} from './skel.js';
// Gesture indices are stable across teams and devices. The five accents
// affect the path of the trunk and both shoulders, not the playback speed.
import {clamp, smooth, qexp, qmul} from './skel.js';
import {releaseWeight} from './wrist-control.js';
const clips = [3,11,7,23,34,0,8,15,20,42,101,105,109,121,133,102,110,114,125,150];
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
  return {id,clip:'ce'+clips[Math.floor(id/500)],style,l,r,
    left:signs[l],right:signs[r],peak:accents[style][5]};
}
// Relatively prime stride walks the entire library before repeating.
// No calls to the random stream used by game physics.
export function nextCelebration(p,signature=false) {
  const s=p.sid ?? p.num+100*p.team;
  const old=p.celebrationIndex ?? Math.max(0,clips.indexOf(s))*500+((s*113+21)%500);
  const id=p.celebrationIndex=signature && !p.usedSignature ? old : (old+3571)%POSE_COUNT;
  p.usedSignature=true;
  return celebration(id);
}
export function signAt(pose,phase,h){
  const i=h?pose.r:pose.l, t=phase-pose.peak+(h?-.041:.041);
  if(t<-.24 || t>.40)return 'relax';
  if(t<-.12)return beats[i];
  if(t>.23)return i===0||i===7?'flick':'relax';
  return signs[i];
}
const tmp=new Float32Array(4);
function bend(L,b,x,y,z){
  qexp(tmp,0,x,y,z);
  qmul(L,b*4,L,b*4,tmp,0);
}
// Local rotations before FK keep bone lengths intact. The planted feet
// and the free arm in a carry continue to use the normal IK constraints.
export function articulate(anim,dt){
  if(!anim.b.c.build?.parts)return;
  const L=anim.b.L,o=anim.ov,v=o?.variant;
  const t=anim.handClock=(anim.handClock||0)+dt;
  const seed=anim.handSeed ??= [...anim.b.c.name].reduce((a,c)=>(a*31+c.charCodeAt(0))%97,1)*.73;
  const r=anim.reaction;
  if(r && !anim.pin && !anim.fall && !anim.bq && (!anim.act || anim.act.amb)){
    const turn=r.turn*r.lean*.115;
    bend(L,2,r.chest*.51,turn*.45,r.sway*.42);
    bend(L,3,r.chest*.49,turn*.55,r.sway*.58);
    bend(L,4,r.nod-r.chest*.4,0,-r.sway*.38);
    // Small differences in shoulder timing avoid a bilateral shrug.
    const offset=r.side*r.sway*.28;
    bend(L,6,0,0,r.raise+offset);
    bend(L,10,0,0,-r.raise+offset);
  }
  if(v){
    const [pitch,yaw,roll,up,turn,peak]=accents[v.style];
    const f=(o.f-o.c.s)/(o.c.l-1);
    const pulse=d=>smooth(peak-.29,peak,f-d)*(1-smooth(peak+.055,peak+.35,f-d));
    const a=o.w*(pulse(-.047)-.24*pulse(.18));
    for(let j=1;j<=3;j++)bend(L,j,pitch*a/3,yaw*a/3,roll*a/3);
    bend(L,4,-pitch*a*.36,-yaw*a*.39,roll*a*.25);
    for(let h=0;h<2;h++){
      const s=h?-1:1,b=h?10:6,w=o.w*pulse(h?.04:0);
      const index=h?v.r:v.l;
      bend(L,b,0,-yaw*w*.17,up*s*w*.32);
      bend(L,b+1,turn*s*w*.32,(index-4.5)*.038*w*s,up*s*w);
      bend(L,b+2,turn*s*w*.46,0,-s*w*.032*(index%4));
      bend(L,b+3,turn*s*w,.034*s*w*(index%3-1),s*.10*o.w*(pulse(.072)-pulse(-.075)));
    }
    return;
  }
  if(anim.act && !anim.act.amb || anim.pin || anim.fall || anim.bq)return;
  const u=Math.sin(t*1.96+seed),w=Math.sin(t*2.85+.78*seed);
  const k=anim.act?.amb ? 1 : .46/(1+len2(anim.sim.vx,anim.sim.vz));
  for(let j=1;j<=3;j++)bend(L,j,k*.006*u,k*.012*w,k*.008*Math.sin(seed+t*1.64));
  if(anim.act?.c?.b!=null)return;
  for(let h=0;h<2;h++){
    const i=h?10:6,s=h?-1:1,q=t*(1.73+h*.35)+seed+2.1*h;
    bend(L,i,k*.016*u,0,s*k*.022*Math.sin(q));
    bend(L,i+1,k*.035*Math.cos(q),k*.036*Math.sin(q+.23),s*k*.023*u);
    bend(L,i+2,k*.054*Math.sin(q-.34),0,-s*k*.042*Math.cos(q-.32));
    bend(L,i+3,s*k*.10*Math.sin(q-.58),k*.05*Math.sin(q-.36),s*k*.082*Math.cos(q-.57));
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
  const name=released?'relax':explicit || gesture || (actor.rw[h]>.4?'open':'relax');
  if(!b.c.build?.parts){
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
      const w=released?landing:off?d.balanceWeight:intensity*smooth(0,onset+.063,age)*(1-smooth(.64,1.16,age));
      const fan=released ? ((d.two || h===d.hand) ? .72 : .34)*raised :
        off?d.balanceOpen:1-smooth(onset,.46+onset,age);
      for(let i=0;i<4;i++){
        const release=smooth(onset+.035*(3-i),onset+.26+.035*(3-i),phase);
        const curl=(.24+.082*i+.07*release)*(1-.69*fan);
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
