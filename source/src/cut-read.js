// Time a defender's first step to the fake, then measure how far their
// planted weight actually went. A failed read is not automatically a fall.
import {clamp,smooth} from './skel.js';

export function readCut(g,p,fake,kind,bites,risk){
  const m=p.mv;
  if(!m || m.A.stationary || m.kind!==kind)return null;
  const dx=p.pos.x-g.pos.x,dz=p.pos.z-g.pos.z,d=Math.hypot(dx,dz);
  if(d<.38 || d>2.3 || (dx*Math.sin(g.facing)+dz*Math.cos(g.facing))<-.15*d)return null;
  // A chained move replaces the previous read before the old timer ends.
  // Only release steering that belongs to this cut, never a screen or jab.
  const prior=g.A?.an?.cutRead;
  if(prior && g.biteDir===prior.fake)g.biteT=0;
  const windup=(m.release-m.A.from)/30/m.A.spd;
  return {p,m,fake,bites,risk,age:0,wait:clamp(windup-.115,.035,.38),
    load:clamp((g.vel.x*fake.x+g.vel.z*fake.z)/2.6),
    hand:p.A.hand,changes:0,needed:kind==='dbl'?2:kind==='hesi'?0:1,
    close:1-smooth(1.08,2.18,d),tilt:0,look:{},crossed:0};
}

export function cutStep(r,g,holder,dt,controlled){
  const {p,m,fake}=r;
  r.age+=dt;
  if(holder!==p || g.action || g.fallen || g.pairing || g.post || !p.drib ||
     p.mv && p.mv!==m || p.action && p.action!=='move' || r.age>1.48 ||
     g.shoveT>0 || g.scripted || !g.onCourt || !p.onCourt || g.hidden || p.hidden)return 'done';
  const an=p.A.an,dx=p.pos.x-g.pos.x,dz=p.pos.z-g.pos.z;
  if(p.A.bl.on===false || Math.hypot(dx,dz)>2.9 || an.act!==m.A && !r.crossed)return 'done';
  // Keep eyes on the torso while the ball crosses. Start following the
  // exit hip before the planted foot can redirect the guard's momentum.
  const q=r.look,b=p.A.bl;
  if(!b.fly && p.A.hand!==r.hand){r.hand=p.A.hand;r.changes++}
  const exit=smooth(0,.12,r.crossed),follow=.26-.18*exit;
  q.x=p.pos.x+follow*(b.x-p.pos.x)+.11*exit*m.Dv.x;
  q.z=p.pos.z+follow*(b.z-p.pos.z)+.11*exit*m.Dv.z;
  q.y=p.A.body.P[10]-.09+.07*exit;
  if(!r.plant && (r.age>=r.wait || an.f>=m.release-2)){
    r.plant=r.age;r.x=g.pos.x;r.z=g.pos.z;
    r.px=p.pos.x;r.pz=p.pos.z;
    r.side=fake.x*Math.cos(g.facing)-fake.z*Math.sin(g.facing);
    if(r.bites){
      if(controlled)g.slowT=Math.max(g.slowT||0,.35);
      else{
        g.biteDir=fake;
        r.duration=g.biteT=.215+.09*r.close+.042*r.load;
      }
    }
  }
  if(!r.plant)return;
  // Returning control cancels the AI-only step and its fall eligibility
  // for this exchange, even if control changes back on the next tick.
  if(controlled && r.duration){
    if(g.biteDir===fake)g.biteT=0;
    r.duration=0;
  }
  const t=r.age-r.plant;
  const slipped=(g.pos.x-r.x)*fake.x+(g.pos.z-r.z)*fake.z;
  const weight=smooth(.025,.32,slipped);
  // The outside leg brakes first. Only counter-lean as far as the
  // defender actually travelled. Steer() still owns collision avoidance.
  if(r.duration)r.speed=3.2*(1-smooth(.58,1,(t+.5*dt)/r.duration));
  const rock=smooth(0,.145,t)*(1-smooth(.18,.39,t))
    -.36*weight*smooth(.20,.35,t)*(1-smooth(.35,.53,t));
  r.tilt=r.side*rock*(r.duration?.156:.047);
  if(r.crossed || an.act===m.A && an.f>=m.c-1.5 && !b.fly && r.changes>=r.needed)r.crossed+=dt;
  if(!r.duration || b.fly || !r.crossed || t<.21 || r.crossed>.35 || r.close<.10)return;
  const separation=(p.pos.x-r.px)*m.Dv.x+(p.pos.z-r.pz)*m.Dv.z;
  // A quick feet-first recovery or a stopped attack keeps both players up.
  const overcommit=smooth(.18,.54,slipped);
  const counter=-(m.Dv.x*fake.x+m.Dv.z*fake.z);
  const chance=overcommit*r.close*(.16+.36*r.load+(p.combo>1?.15:0));
  if(counter>.12 && separation>.14 && r.risk<chance)return 'fall';
}

export function sellCut(an,bend,dt=1/60){
  const m=an.act?.cut,read=an.cutRead;
  if(an.pin || an.fall || an.air || an.bq || an.fresh || dt>.2){
    an.cutLean=0;
    return;
  }
  if(m){
    an.cutLean=0;
    const f=an.f;
    const load=smooth(m.A.from,m.release,f)*(1-smooth(m.release,m.c,f));
    const push=smooth(m.release,m.c,f)*(1-smooth(m.c,m.c+8,f));
    const lean=m.toSide*(load-.65*push);
    bend(an.b.L,2,.032*load,-.054*lean,.044*lean);
    bend(an.b.L,3,.024*load,-.07*lean,.051*lean);
    bend(an.b.L,4,0,.06*lean,-.042*lean);
  }else if(an.act || an.ov){
    an.cutLean=0;
  }else{
    // A pass, another fake or a whistle can end the read at peak lean.
    // Ease the ribs out independently, without retaining the old target.
    if(!read && !an.cutLean)return;
    const prev=an.cutLean||0;
    const w=prev+((read?.tilt??0)-prev)*(1-Math.exp(-dt*27));
    an.cutLean=Math.abs(w)>.0001?w:0;
    if(!an.cutLean)return;
    bend(an.b.L,2,.22*Math.abs(w),.32*w,-.53*w);
    bend(an.b.L,3,.23*Math.abs(w),.43*w,-.47*w);
    bend(an.b.L,4,0,-.34*w,.42*w);
  }
}
