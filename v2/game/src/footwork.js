// Additive Blender actions in the player's facing frame. The matched clip
// remains responsible for stride, contacts and hand/ball timing.
import {plant, slide, retreat} from './footwork-curves.js';
import {smooth, lerp, qmul, qexp, qnlerp} from './skel.js';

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

// Brake on the inside foot, step toward the receiver and transfer
// weight before following through. The clip was recorded from a wide
// split. Its two contact tags can both be in swing during a live cut.
// Use a court-space toe mark so the heel is free to pivot around it.
export function passStep(anim,h,target,toe){
  const {act:a,b,k}=anim,side=Math.sign(a.turn);
  const u=(anim.f-a.from)/(a.ev.rel-a.from);
  let step=a.passStep;
  if(!step){
    const s=Math.sin(a.stroke.start),c=Math.cos(a.stroke.start);
    const x=b.P[0],z=b.P[2];
    step=a.passStep={x,z,px:x+(.10*s-.136*c*side)*k,pz:z+(.10*c+.136*s*side)*k};
  }
  if(h===(side>0?1:0)){
    const load=smooth(.028,.26,u)*(1-smooth(.55,.92,u));
    target[0]+=load*(step.px-toe[0]-target[0]);
    target[2]+=load*(step.pz-toe[2]-target[2]);
    // Let the trailing knee come through on push-off. An overlong
    // stride would lift the foot high behind a player who never jumped.
    const x=target[0]-b.P[0],z=target[2]-b.P[2],d=Math.hypot(x,z)/k;
    if(d>.38){
      const shorten=(1-(.38+.078*(1-Math.exp((.38-d)/.078)))/d)*smooth(.55,.78,u);
      target[0]-=shorten*x;target[2]-=shorten*z;
    }
    if(target[1]>b.c.ankleY+.12*k){
      const rise=(target[1]-b.c.ankleY)/k;
      target[1]-=(rise-.12-.045*(1-Math.exp((.12-rise)/.045)))*k*smooth(.54,.78,u);
    }
    return smooth(.025,.25,u)*(1-smooth(.575,.81,u));
  }
  // Shorten the outside step before it lands, then leave the toe
  // in place. The root and shoulders still complete the full turn.
  const x=target[0]-step.x,z=target[2]-step.z,r=Math.hypot(x,z)/k;
  if(r>.61){
    const trim=(1-(.61+.143*(1-Math.exp((.61-r)/.143)))/r)*
      smooth(0,.24,u)*(1-smooth(1.05,1.54,u));
    target[0]-=x*trim;
    target[2]-=z*trim;
  }
  if(u>=.46){
    step.lx??=target[0]+toe[0];
    step.lz??=target[2]+toe[2];
    const hold=1-smooth(1.04,1.53,u);
    target[0]+=hold*(step.lx-toe[0]-target[0]);
    target[2]+=hold*(step.lz-toe[2]-target[2]);
  }
  return smooth(.31,.51,u)*(1-smooth(1.06,1.5,u));
}

// Keep the shoe on a single, court-space plant mark while the hip
// rolls forward. Both sides use the athlete's actual limb lengths.
export function driveKnee(an,tg){
  const {act,b,f}=an,{ux,uz,hand,pace,reach,px,pz}=act.runner;
  const {off,land,rel}=act.ev;
  const load=smooth(act.from,off-1.75,f);
  const trail=smooth(off+.75,rel-.8,f);
  const up=smooth(off-2.6,rel-1.85,f);
  const ease=1-smooth(rel+.5,land+1,f);
  const w=load*ease;
  if(!w)return;
  const P=b.P,j=hand ? 42:54,len=hand ? an.lenA+an.lenB:an.rightA+an.rightB;
  const ankle=b.c.ankleY;
  // Carry the vertical impulse in the centre of mass. Blending the
  // previous sprint's hip velocity into the jump a second time lifts
  // both soles in the gather, before the official take-off.
  const extend=smooth(off-3.1,off+.8,f);
  const dx=(P[j]-px)/len,dz=(P[j+2]-pz)/len;
  // Reserve ankle travel for a plant that falls ahead or wide of
  // the hip. Recover that extension progressively as the heel rolls.
  const reachY=Math.sqrt(Math.max(.78**2,.942**2-dx*dx-dz*dz));
  const rise=.842+.124*extend;
  const y=ankle+len*lerp(Math.min(rise,reachY),rise,smooth(off-1.65,off+1.5,f))+an.airH;
  const shift=(y-P[j+1])*w;
  b.root[1]+=shift;
  for(let i=1;i<66;i+=3)P[i]+=shift;
  for(let h=0;h<2;h++){
    const lead=hand===h,i=h?54:42,g=h?-1:1;
    const A=h?an.rightA:an.lenA,B=h?an.rightB:an.lenB;
    const t=tg[h];
    const side=(lead?.085:.051)*g*A;
    const ahead=lead ? A*lerp(-.15,.58+.16*reach+.09*pace,up) : -B*(.51+.21*pace);
    const depth=lead ? B+A*lerp(.80,.36+.12*reach-.08*pace,up) : A+.81*B;
    let x=P[i]+ux*ahead+uz*side,y=P[i+1]-depth,z=P[i+2]+uz*ahead-ux*side;
    if(!lead){
      x=lerp(px,x,trail);z=lerp(pz,z,trail);
      y=lerp(ankle+an.airH,y,trail);
      const m=w*(1-trail);
      const yaw=Math.atan2(ux,uz)*.5,k=(h?20:16)*4;
      rotation[0]=rotation[2]=0;rotation[1]=Math.sin(yaw);rotation[3]=Math.cos(yaw);
      qnlerp(b.D,k,b.D,k,rotation,0,m);
    }
    const weight=w*(lead?.9:.998);
    t[0]=lerp(t[0],x,weight);t[1]=lerp(t[1],y,weight);t[2]=lerp(t[2],z,weight);
  }
}
