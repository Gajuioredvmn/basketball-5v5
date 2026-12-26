// Additive Blender actions in the player's facing frame. The matched clip
// remains responsible for stride, contacts and hand/ball timing.
import {plant, slide, retreat} from './footwork-curves.js';
import {smooth, qmul, qexp} from './skel.js';

const rotation=new Float32Array(4);
export function footwork(anim,dt){
  const {sim:s,root:r,set,sets,act,feet,b,k}=anim;
  if(!(dt>0) || dt>.08 || anim.fresh || anim.pin || anim.hipY || anim.fall){
    anim.stepLayer=null;return;
  }
  const c=Math.cos(r.yaw),sn=Math.sin(r.yaw);
  const side=c*s.vx-sn*s.vz,forward=sn*s.vx+c*s.vz;
  const across=c*s.ax-sn*s.az;
  const ground=!act && !anim.air && !anim.airH && !anim.pvOn && !anim.over && !anim.landing;
  const drib=set===sets.dribL || set===sets.dribR;
  const defence=set===sets.def || set===sets.low;
  const back=ground && drib && forward<-.55 && anim.goal.yaw!=null;
  const lateral=ground && defence && Math.abs(side)>.62 && Math.abs(side)>.72*Math.abs(forward);
  const cut=ground && !defence && (drib || set===sets.free || set===sets.ready) &&
    Math.abs(across)>4 && Math.hypot(s.vx,s.vz)>1.25;
  const clip=back?retreat:lateral?slide:cut?plant:null;
  let state=anim.stepLayer;
  if(!clip && !state)return;
  if(!state)state=anim.stepLayer={offset:new Float32Array(12),time:0,clip:null};
  const sideSign=back?(set===sets.dribL?1:-1):Math.sign(lateral?side:across);
  const foot=feet[sideSign>0?1:0];
  // Start at a real footfall. Keep the initial direction through push-off
  // even when acceleration reverses as the player reaches cruising speed.
  const support=foot.lock && !foot.st;
  if(clip && !state.clip && support){
    state.clip=clip;state.sign=sideSign;state.time=0;
    state.weight=back?.58+.42*smooth(.65,1.8,-forward):lateral?
      .5+.5*smooth(.62,2.6,Math.abs(side)):.43+.57*smooth(4,12,Math.abs(across));
    state.rate=back?.94:1+.27*smooth(.9,3.7,Math.abs(side));
  }
  const active=state.clip,sign=state.sign;
  if(active && (!ground || (active!==plant && (active!==clip || sideSign!==sign))))state.clip=null;
  const samples=state.clip;
  if(samples){
    state.time+=dt*state.rate*30;
    if(state.time>=samples.length-1)state.clip=null;
  }
  const o=state.offset,step=state.clip,i=step?Math.floor(state.time):0;
  const blend=1-Math.exp(-dt*(ground?39:53));
  let max=0;
  for(let j=0;j<12;j++){
    let v=0;
    if(step){
      const a=step[i][j],d=step[i+1][j]-a;
      v=(a+d*(state.time-i))*state.weight*.001;
      if(j===0 || j===4 || j===5 || j===6 || j===9)v*=sign;
    }
    // Store a physical left and right foot so a reversal blends without
    // mirroring the outgoing action onto the other shoe.
    const q=j<6 || sign>0?j:j<9?j+3:j-3;
    o[q]+=(v-o[q])*blend;
    max=Math.max(max,Math.abs(o[q]));
  }
  if(!step && max<.00005){anim.stepLayer=null;return}
  b.root[0]+=k*(c*o[0]+sn*o[2]);
  b.root[1]+=k*o[1];
  b.root[2]+=k*(c*o[2]-sn*o[0]);
  for(let j=1;j<=3;j++){
    const w=j===1?.26:.37;
    qexp(rotation,0,o[3]*w,o[4]*w,o[5]*w);
    qmul(b.L,j*4,rotation,0,b.L,j*4);
  }
}

// Only swing feet receive a target. The lift envelope vanishes on both
// sides of contact. The normal reach, cuff and floor limits run afterwards.
export function swingStep(anim,h,target){
  const o=anim.stepLayer.offset,i=6+3*h,yaw=anim.root.yaw;
  const w=anim.k*smooth(.006,.058,(target[1]-anim.b.c.toeY)/anim.k);
  const c=Math.cos(yaw),s=Math.sin(yaw);
  target[0]+=w*(c*o[i]+s*o[i+2]);
  target[1]+=w*o[i+1];
  target[2]+=w*(c*o[i+2]-s*o[i]);
}
