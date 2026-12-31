import {clamp,len2,smooth} from './skel.js';
import {BALL_R} from './const.js';

// A descending block can catch a runner with the ball still on
// the shooting hand. If its exit leads straight down that forearm,
// let the ball glance off the open side of the two wrists. Apply
// this once at impact, retaining the speed and vertical impulse.
export function glanceOffArm(ball,blocker,hand){
  const {vel:v,pos:p}=ball;
  if(v.y>-.75)return;
  const speed=len2(v.x,v.z);
  if(speed<.1)return;
  const a=ball.shot.shooter.A,P=a.body.P,Q=blocker.A.body.P;
  const j=hand?39:27;
  for(let i=27;i<=39;i+=12){
    const x=p.x-P[i],z=p.z-P[i+2],span=len2(x,z);
    if(span<.05 || span>.29 || Math.abs(p.y-P[i+1])>.206)continue;
    const ux=x/span,uz=z/span;
    const approach=-(v.x*ux+v.z*uz)/speed;
    if(approach<.65)continue;
    // Only the arm below a live shooting hand can obstruct this
    // path. Ignore a nearby off hand and every free-flight block.
    const depth=p.y-P[i-2];
    if(depth<.104)continue;
    const n=a.contactProbe??=new Float32Array(3);
    const distance=a.handContact(i===39?1:0,n,null,p);
    if(distance>BALL_R+.012)continue;
    const cross=(v.x*uz-v.z*ux)/speed;
    const room=(p.x-Q[j])*uz-(p.z-Q[j+2])*ux;
    const side=Math.sign(cross+room/.15) || (hand?1:-1);
    const w=smooth(.65,.971,approach)*smooth(BALL_R+.012,BALL_R+.002,distance)*
      smooth(.104,.217,depth);
    const dx=(1-w)*v.x+w*speed*side*uz;
    const dz=(1-w)*v.z-w*speed*side*ux;
    const k=speed/(len2(dx,dz)||speed);
    v.x=k*dx;v.z=k*dz;
    return;
  }
}

// A double clutch uses its own release clock. The original takeoff
// clip can already be at release while the player is hiding the
// ball, or still gathering when the new scoop is exposed.
export function swatWindow(p,clipLeft){
  if(p.action==='shoot')return clipLeft<=.20;
  if(p.action!=='layup')return false;
  return p.clutched ? p.act.scoopLift>0 && p.act.scoopLeft<=.20 : clipLeft<=.37;
}

// Intercept from a shoulder, never through the back of a moving shooter.
// All distances and velocities are resolved along and across the drive.
export function chaseBlock(p,h,basket,ball,left,stick=null) {
  const dx=h.pos.x-p.pos.x,dz=h.pos.z-p.pos.z,speed=len2(p.vel.x,p.vel.z);
  if(speed<1.22)return null;
  const rx=basket-h.pos.x,rz=-h.pos.z,d=len2(rx,rz);
  const ux=p.vel.x/speed,uz=p.vel.z/speed,gap=dx*ux+dz*uz;
  // On a baseline drive, the direction to the rim can be almost
  // perpendicular to BOTH runners, then flip in a single frame.
  // Keep the stride of a trailing defender. A head-on closeout
  // still uses the normal jump.
  const toRim=rx*ux+rz*uz,drive=h.vel.x*ux+h.vel.z*uz;
  // A pull-up can leave a sprinting chaser just beyond the shooter.
  // Load the outside foot and turn the shoulders. The hips cannot
  // reverse at the apex to reach a target already behind that foot.
  const flank=dx*uz-dz*ux;
  const parallel=drive>.72;
  const pull=drive>-.72 && (toRim>0 || d<.22) &&
    (ball.holder===h || h.act?.ev?.rel!=null || ball.state==='shot');
  // After steering around a screen the runner's actual velocity can
  // point diagonally across the held stick. Take the direction at
  // the press, not later inputs in mid-air or a different user's pad.
  const mag=stick?.mag>.19 ? len2(stick.x,stick.z) : 0;
  const facing=mag>.1?(stick.x*ux+stick.z*uz)/mag:0;
  const oblique=facing>.18 && facing<.87;
  // Near the end of a diagonal cut the ball can still be barely
  // ahead of the feet while already behind the held direction. A
  // head-on closeout needs a forward component of .23 (see below).
  // Carry that shallow angle into the braking plant as well.
  const turn=facing>.18 && dx*stick.x+dz*stick.z<-.36*mag &&
    gap<Math.max(.06,.23*len2(dx,dz));
  const steer=oblique ? (stick.x*uz-stick.z*ux)/mag : 0;
  const pathX=facing>.18?stick.x/mag:ux,pathZ=facing>.18?stick.z/mag:uz;
  // A runner can cut across the lane after the defender has
  // passed him. Even outside arm's reach, a player still holding
  // the run direction has to brake on the floor. Sending him to
  // the regular jump marker would drive both feet back in flight.
  const overrun=facing>.18 && dx*pathX+dz*pathZ<-.36;
  if((gap<=-.36 || turn) && (overrun || (gap>-2.4 && Math.abs(flank)<1.85)) &&
     (parallel || pull)){
    const load=11,coast=Math.max(.24,speed-11*load/34.2);
    const side=Math.sign(flank || (ball.pos.x-p.pos.x)*uz-(ball.pos.z-p.pos.z)*ux) || 1;
    const yaw=Math.atan2(ux,uz)+side*Math.min(1.92,Math.atan2(Math.abs(flank),gap));
    // While turning, plant outside the path of the shooter's rising
    // elbow. Keep this small lateral step on the ground so the hips
    // don't have to recoil once the outside knee is in flight.
    const room=smooth(1.4,.89,Math.abs(flank))*smooth(.19,.61,Math.abs(flank))*
      smooth(.74,2.5,drive)*smooth(1.9,1.2,-gap);
    const away=side*room*Math.min(.98,coast*1.06);
    return {load,yaw,steer,facing,pathX,pathZ,braking:true,fx:Math.sin(yaw),fz:Math.cos(yaw),ux,uz,
      originX:p.pos.x,originZ:p.pos.z,hand:side>0?0:1,
      initialX:p.vel.x,initialZ:p.vel.z,x:coast*ux-away*uz,z:coast*uz+away*ux};
  }
  const tracking=gap>-.36 && Math.abs(flank)<1.5+Math.max(0,gap)*.55 &&
    (parallel || pull);
  const cross=tracking && (d<.22 || toRim<.84*d || speed*toRim<1.22*d ||
    dx*rx+dz*rz<-.44*d);
  if(!cross && d<.22)return null;
  const x=cross?ux:rx/d,z=cross?uz:rz/d;
  const ahead=dx*x+dz*z,side=dx*z-dz*x;
  const forward=p.vel.x*x+p.vel.z*z,lateral=p.vel.x*z-p.vel.z*x;
  if(ahead<-.44 || forward<1.22 || forward<.65*Math.abs(lateral) ||
     Math.abs(side)>1.55+Math.max(0,ahead)*.55)return null;
  const moving=ball.holder===h && (h.action==='layup' || h.action==='dunk');
  const shot=moving || h.action==='shoot' || ball.state==='shot';
  // Leave time to load the last foot. A delayed press shortens the
  // plant, not the flight or the height of the jump.
  // For a running scoop the ball passes the shooter's shoulder
  // before the release. Leave enough flight to contest that rise.
  const scoop=moving && h.action==='layup';
  const load=shot?clamp(Math.round(34.2*(left-(scoop?.30:.225))),scoop?4:5,10):9;
  const t=load/34.2,reach=t+.23;
  const to=moving && h.act?.tgt;
  const use=to && to.x!=null && to.z!=null && left>.04;
  const lead=use?Math.min(1.22,reach/left):0;
  const vx=h.vel.x*x+h.vel.z*z;
  const advance=use?((to.x-h.pos.x)*x+(to.z-h.pos.z)*z)*lead :
    Math.max(0,vx)*reach*(shot?.32:1);
  const drift=use?((to.x-h.pos.x)*z-(to.z-h.pos.z)*x)*lead :
    (h.vel.x*z-h.vel.z*x)*reach*(shot?.32:1);
  const offset=(ball.pos.x-h.pos.x)*z-(ball.pos.z-h.pos.z)*x;
  // A defender already closing along one shoulder should not cut
  // through the shooter's hips to reach a ball on the other side.
  // Use the ball to break a tie only on a truly central approach.
  const clear=side*flank>0 && Math.abs(flank)>.23;
  const inside=Math.sign(Math.abs(side)>.18 || clear?side:Math.abs(offset)>.07?-offset:side)||1;
  // Limit the change in velocity the takeoff foot can produce.
  // Going up early, late or too far away must still miss the ball.
  const carry=Math.min(5.25,forward);
  const fwd=clamp((ahead+advance+.19-carry*t*.5)/(reach-t*.5),
    Math.max(.75,carry-9*t),Math.min(5.25,carry+4.5*t));
  // A dribbler turning along the baseline still has a long last step.
  // Pass the outside shoulder with room for that stride. When he
  // gathers, the shot path itself is the more accurate lead.
  // A hard close on a pull-up can reach the shooter's shoulder
  // before the defender reaches his apex. Pass just outside that
  // shoulder, leaving the reach to the near hand and the landing to
  // the far foot. Never turn a late block back after takeoff.
  const pullUp=ball.holder===h && h.action==='shoot';
  const runningPull=pullUp ? smooth(3.62,5.17,forward)*smooth(.50,.30,ahead/forward) : 0;
  // Nearly level on an oblique pull-up, the shooter is still stepping
  // into the release while the defender rises. Give the outside leg
  // space first. Squeezing both hips toward the ball here forces a
  // second, backwards separation once the two knees come up.
  const shoulder=pullUp ? smooth(.42,.71,Math.abs(side))*
    smooth(.32,.12,Math.abs(ahead)/forward)*smooth(2.32,4,forward) : 0;
  // When a moving shooter plants just in front of a slower pursuer,
  // their knees and shorts can still occupy the same lane at takeoff.
  // Step past his shoulder on the last stride. Once he is stationary,
  // farther ahead or already off to one side there is no need to veer.
  const stacked=pullUp ? smooth(.65,2.15,vx)*smooth(.55,.28,Math.abs(ahead)/forward)*
    smooth(.65,.32,Math.abs(side)) : 0;
  // A fast chaser can draw level before either player leaves the
  // floor. Leave space for the near knee and the shooter's guide
  // arm. Cutting in to reach the ball with the chest here makes an
  // elbow or the guide fingers shove the defender backwards in air.
  const beside=!pullUp && !cross && ball.holder===h ?
    smooth(3.1,5.2,forward)*smooth(.29,.11,ahead/forward)*smooth(.28,.64,Math.max(Math.abs(side),clear?Math.abs(flank):0)) : 0;
  const lane=cross && !shot ? .56+.29*smooth(1.4,4.6,forward) :
    .56+Math.max(.216*runningPull,.32*shoulder,.211*stacked,(moving?.23:.10)*beside);
  const width=1.9+.36*stacked;
  const across=clamp((side+drift-inside*lane-lateral*t*.5)/(reach-t*.5),-width,width);
  const leftward=clamp(across,lateral-12*t,lateral+12*t);
  const yaw=Math.atan2(x,z)+inside*clamp(.12+.22*(1-ahead),-.04,.32);
  const vx0=x*fwd+z*leftward,vz0=z*fwd-x*leftward;
  const plan={load,yaw,steer,facing,pathX,pathZ,fx:x,fz:z,ux,uz,originX:p.pos.x,originZ:p.pos.z,
    hand:inside>0?0:1,initialX:p.vel.x,initialZ:p.vel.z};
  return carryStride(plan,vx0,vz0,.44,plan);
}

// A second defender can still protect the opposite shoulder. If his
// last step would put him in a running teammate's flight path, keep
// his feet and show the hands instead of launching into that player.
export function occupiedLane(p,q){
  const block=q.act,c=block?.chase;
  if(!c || q.action!=='block' || q.A.an.f>=block.ev.apex+.5)return false;
  const x=p.pos.x-q.pos.x,z=p.pos.z-q.pos.z;
  if(x*x+z*z>1.56*1.56)return false;
  const flight=block.bal||c;
  const vx=flight.x-p.vel.x,vz=flight.z-p.vel.z;
  const closing=vx*x+vz*z;
  const t=clamp(closing/Math.max(.001,vx*vx+vz*vz),0,.28);
  const dx=x-t*vx,dz=z-t*vz;
  return closing>0 && dx*dx+dz*dz<.65*.65;
}

// Clothes, knees and the shooter's outstretched fingers can touch
// in several solver passes in one update. All of them must share the
// forward travel left in this step. A glancing contact can exhaust
// it, then the defender slips past the shoulder. Never reverse the run
// in mid-flight or add energy to the separation. The shooter, free
// ball, rim anchors and takeoff velocity are left alone.
export function brushPast(c,at,dx,dz){
  const x=c.pathX,z=c.pathZ;
  const back=-dx*x-dz*z;
  if(!(back>0))return false;
  const travel=Math.max(0,(at.x-c.stepX)*x+(at.z-c.stepZ)*z);
  if(!(back>travel))return false;
  const side=dx*z-dz*x;
  const length=dx*dx+dz*dz;
  // Soft tissue absorbs most of a head-on hit. Keep the original
  // tangent, with only a small deflection when it is oblique. Rotating
  // the entire excess impulse sideways can stall a crossing step.
  const maxSide=Math.sqrt(Math.max(0,length-travel*travel));
  const across=clamp(side*(1+.31*(back-travel)/back),-maxSide,maxSide);
  c.slipX=z*across-x*travel;
  c.slipZ=-x*across-z*travel;
  return true;
}

// A defender may be running at an angle to the stick after sidestepping
// a screen. A plant redirects the stride within about 54 degrees. Less
// sideways impulse is available when the foot is already braking.
function carryStride(c,x,z,min,out){
  const along=Math.max(min,x*c.ux+z*c.uz);
  const cap=(c.braking?.32:1.4)*along;
  let side=clamp(x*c.uz-z*c.ux,-cap,cap);
  // The stride and the stick must both have a forward component.
  // Clip only the opposing side of the turn, never add thrust.
  if(c.steer && side*c.steer<along*(.085-c.facing))
    side=along*(.085-c.facing)/c.steer;
  const m=Math.min(1,5.5/Math.sqrt(along*along+side*side));
  out.x=(c.ux*along+c.uz*side)*m;
  out.z=(c.uz*along-c.ux*side)*m;
  return out;
}

// If the ball handler steps across the last loaded foot, contact can
// redirect the hips before takeoff. Check that step once while the
// shoe still has purchase. Never accelerate into the shooter's back.
export function chaseTakeoff(c,at,rate) {
  const t=c.load/(30*rate);
  const x=(c.initialX+c.x)*.5*t-(at.x-c.originX);
  const z=(c.initialZ+c.z)*.5*t-(at.z-c.originZ);
  // On a braking step the shoulders have turned toward the ball
  // but it is the incoming stride that determines the foot's load.
  const fx=c.braking?c.ux:c.fx,fz=c.braking?c.uz:c.fz;
  const front=clamp((x*fx+z*fz)*2.15,-.55,.42);
  const side=clamp((x*fz-z*fx)*3.95,-1.35,1.35);
  const u=c.x+fx*front+fz*side,v=c.z+fz*front-fx*side;
  // A contact from the side can spend the last forward momentum.
  // Keep the load and the takeoff on the incoming side of vertical,
  // even if a pull-up has stopped the shooter several metres out.
  return carryStride(c,u,v,.24,{});
}

// A closeout from the other side of the shooter can cover the
// intended apex before the last shoe even leaves the ground. Do not
// pull the hips backwards to an out-of-date marker. A crowded plant
// can bleed off the run completely, but it cannot launch in reverse.
export function closeoutStep(v,x,z,start=null,runner=null){
  const speed=len2(v.x,v.z);
  if(speed<.95 || v.x*x+v.z*z<.23*speed)return null;
  const ux=v.x/speed,uz=v.z/speed;
  if(!runner)return {ux,uz,speed};
  // A driver can still be gathering as we leave the floor. The ball
  // and both hands will rise past the lead knee. Shorten the last
  // step and keep the outside lane open before lifting that knee.
  const dx=runner.pos.x-start.x,dz=runner.pos.z-start.z;
  const gap=dx*ux+dz*uz,side=dx*uz-dz*ux;
  const closing=-(runner.vel.x*ux+runner.vel.z*uz);
  const brake=smooth(.52,1.28,closing)*smooth(1.05,.58,Math.abs(side))*smooth(3.06,2.5,gap);
  return {ux,uz,speed,brake,side};
}

export function closeoutTakeoff(c,at,goal,player){
  const x=goal.x-at.x,z=goal.z-at.z;
  if(x*c.ux+z*c.uz>.015 && !(c.brake>.15))return null;
  const dx=player.x-at.x,dz=player.z-at.z;
  const room=smooth(.86,1.94,len2(dx,dz));
  const brake=c.brake||0;
  const carry=Math.min(.68,c.speed*.16)*room*(1-.97*brake);
  const side=clamp((x*c.uz-z*c.ux)*2.6,-.68,.68)*room*(1-brake);
  return {x:c.ux*carry+c.uz*side,z:c.uz*carry-c.ux*side};
}

// Reach through the space above the shooter's shoulder. Use a local
// target so a delayed wrist filter does not trail a sprinting torso.
export function chaseReach(a,act,ball) {
  const c=act.chase,j=c.hand ? 33 : 21,P=a.body.P,f=a.an.f,e=act.ev;
  // Finish one follow-through. Don't send the wrist after the rebound
  // or down toward a new ball handler before the feet are back down.
  if(c.follow){
    c.follow.w=c.weight*(1-smooth(c.swat,c.swat+6,f));
    return c.follow;
  }
  // Start raising the lead hand on the last plant. The wrist filter
  // takes a fraction of a stride to extend. Waiting until the shoe is
  // airborne leaves it below the ball on the quick side of a layup.
  const gather=ball.holder && (ball.holder.action==='layup' || ball.holder.action==='shoot');
  if(gather && f<=e.off)c.raised=true;
  const w=(c.raised?smooth(e.off-6,e.off+.2,f):smooth(e.off-4,e.off+2,f))*
    (1-smooth(e.apex+1,e.apex+7,f));
  // After a late takeoff the ball may already be well above the
  // fingertips. Carry the arm under the rim over the rest of the
  // approach instead of folding the elbow only at the last instant.
  if(ball.state==='shot' && ball.pos.y>P[j+1]+a.aA+a.aB+.365)c.past=true;
  const x=ball.pos.x-P[j],z=ball.pos.z-P[j+2];
  const high=Math.max(.34,ball.pos.y-P[j+1]+clamp(ball.vel.y*.055,0,.21));
  const ahead=clamp(x*c.fx+z*c.fz,c.raised?.015:.10,.92);
  const across=clamp(x*c.fz-z*c.fx,-.88,.88);
  const dx=ahead*c.fx+across*c.fz,dz=ahead*c.fz-across*c.fx;
  const m=((a.aA+a.aB)*.995+.085*a.k)/Math.sqrt(dx*dx+high*high+dz*dz);
  const target=c.target??={anchor:j,n:[c.fx*.97,-.243,c.fz*.97],o:.7};
  target.dx=dx*m;target.dy=high*m;target.dz=dz*m;target.w=w;
  return target;
}
