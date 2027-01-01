// Player-local +x is the left hand. Aim the pass at the catch point, not
// the receiver's feet, and keep that line fixed once the ball is free.
import {smooth,clamp,lerp,wrap,qrot,qbetween,qmul,qnlerp} from './skel.js';
import {HX,HZ,G} from './const.js';

// A runner with his back to the ball. A pass at his spine bounces off
// the shirt, so throw it past the shoulder on the passer's side and
// slightly ahead of him, where both hands can meet it on the run.
// Keep the chosen shoulder for the whole pass.
export function runPocket(out,to,x,z,from,side=0){
  const sp=Math.hypot(to.vel.x,to.vel.z);
  if(sp<1.7)return false;
  const fx=to.vel.x/sp,fz=to.vel.z/sp,dx=x-from.x,dz=z-from.z,d=Math.hypot(dx,dz)||1;
  const along=(dx*fx+dz*fz)/d;
  const w=smooth(.26,.65,along)*smooth(1.7,2.8,sp);
  if(!w)return false;
  // Positive is towards the runner's left.
  const across=(from.x-x)*fz-(from.z-z)*fx;
  if(!side && (!to.runSide || Math.abs(across)>1.1))to.runSide=Math.sign(across)||1;
  const R=globalThis.RP||[.53,.38],lat=R[0]*to.scale*(side||to.runSide),fw=R[1]*to.scale;
  out.x=x+fz*lat+fx*fw;out.z=z-fx*lat+fz*fw;out.w=w;
  return true;
}
const pocketAt={x:0,z:0,w:0};
// A cutter can backpedal upcourt with both hands still facing the post.
// In that case lead the chest, not the shoulder on the far side of it.
export function postTarget(to,from,chest=false){
  const x=to.pos.x-from.x,z=to.pos.z-from.z;
  const s=Math.sin(to.facing),c=Math.cos(to.facing);
  // A backpedalling cutter can also be broadside to a short feed.
  // The leading shoulder then lies behind the receiving elbow.
  if(chest && x*x+z*z<3.4**2 && to.vel.x*s+to.vel.z*c<.15*Math.hypot(to.vel.x,to.vel.z))return true;
  return x*s+z*c<-.48*Math.hypot(x,z);
}
export function catchPoint(out,p,to,kind,from){
  const d=Math.hypot(to.pos.x-from.x,to.pos.z-from.z);
  const bounce=kind==='passB'||kind==='pocket',high=kind==='high'||kind==='oop';
  const rate=kind==='shovel'?.57:kind==='skip'?1.09:bounce?.84:kind==='outlet'?1.18:kind==='behind'?.86:1;
  let T=clamp(d/(p.passSpd*(.9+.1*p.pass)*rate),.21,1.4);
  const y=(bounce?.99:kind==='shovel'?1.08:high?1.56:kind==='behind'?1.13:1.22)*to.scale;
  if(high){
    const apex=Math.max(2.70,from.y+.45,y+.66);
    T=Math.sqrt(2*(apex-from.y)/G)+Math.sqrt(2*(apex-y)/G);
  }
  if(kind==='hook'||kind==='skip'){
    // Clear the on-ball defender then descend to chest level. A skip
    // crosses a second defender, so carries further before dropping.
    const top=Math.max(from.y+.11,kind==='skip'?2.64:2.35);
    T=Math.max(T,Math.sqrt(2*(top-from.y)/G)+Math.sqrt(2*(top-y)/G));
  }
  const lead=kind==='lead'||kind==='pocket'?1:high?.73:.92;
  const x=to.pos.x+to.vel.x*T*lead,z=to.pos.z+to.vel.z*T*lead;
  // A runner may have their back to the passer at release. Lead the
  // stride, but aim for the near shoulder when they turn to receive.
  // A short underhand toss arrives before a cutter can finish
  // turning. Present it to the near hip, not the far side of the kit.
  const near=kind==='outlet'?.41:kind==='shovel'?.32:0;
  const back=near ? near/(Math.hypot(x-from.x,z-from.z)||1) : 0;
  // A receiver sprinting at the line needs the last two steps to stop.
  // Put a long lead short of it: catching on the line gives the ball away.
  const roomX=.6+(globalThis.NOLR?0:Math.min(1.9,.3*Math.max(0,to.vel.x*Math.sign(x)-1.5))),roomZ=.6+(globalThis.NOLR?0:Math.min(1.5,.3*Math.max(0,to.vel.z*Math.sign(z)-1.5)));
  out.x=clamp(x+(back?(from.x-x)*back:Math.sin(to.facing)*.3),-HX+roomX,HX-roomX);
  out.z=clamp(z+(back?(from.z-z)*back:Math.cos(to.facing)*.3),-HZ+roomZ,HZ-roomZ);
  if(kind!=='outlet' && !high && !((kind==='passO' || kind==='passC') && postTarget(to,from,kind==='passC')) && !globalThis.NORP && runPocket(pocketAt,to,x,z,from)){
    out.x=clamp(lerp(out.x,pocketAt.x,pocketAt.w),-HX+roomX,HX-roomX);
    out.z=clamp(lerp(out.z,pocketAt.z,pocketAt.w),-HZ+roomZ,HZ-roomZ);
  }
  if(kind==='passB' && p.bounceLane){
    // A high hand leaves the low lane open, but a defender stepping
    // across that lane can meet the pass with the leading knee. Aim
    // wide of the projected stance, to the receiver's free shoulder.
    const lane=p.bounceLane,{q}=lane,dx=out.x-p.pos.x,dz=out.z-p.pos.z;
    const d=Math.hypot(dx,dz)||1,ux=dx/d,uz=dz/d;
    const rx=q.pos.x-p.pos.x,rz=q.pos.z-p.pos.z;
    const t=clamp((rx*ux+rz*uz)/d,.15,.83),lead=Math.min(.27,T*t);
    const shade=(rx+q.vel.x*lead)*uz-(rz+q.vel.z*lead)*ux;
    // Allow for the next step of a moving receiver before planting.
    // Preserve the selected side once the arms begin extending.
    const cross=to.vel.x*uz-to.vel.z*ux;
    // A single recovery step can briefly point across the lane.
    // Only lead a committed cut far enough to switch shoulders.
    const cut=cross*Math.min(.26,t*.52)*smooth(.42,.70,Math.abs(cross));
    if(!lane.committed && lane.sign*(shade-cut)>.025){
      lane.sign=-lane.sign;
      lane.changeAt=lane.u||0;
      lane.committed=true;
    }
    // Steer the ball AND the outside shoulder through the change.
    // A sign flip alone moves a wrist across the belly in one frame.
    const wing=lane.changeAt==null?1:2*smooth(lane.changeAt,lane.changeAt+.34,lane.u||0)-1;
    lane.side=lane.sign*wing;
    // A cutter can take a longer lateral stride. Keep a planted
    // receiver's pocket within a single shoulder reach of the chest.
    // Against a retreating defender, the next knee comes forward
    // into the bounce even when the chest is outside the lane.
    const retreat=smooth(1.1,1.8,q.vel.x*ux+q.vel.z*uz);
    // A lateral velocity while opening the shoulders can be the tail
    // of a plant. Don't lead that half-step a second time: the target
    // already includes the receiver's expected travel during flight.
    const facing=lane.sign*(Math.sin(to.facing)*uz-Math.cos(to.facing)*ux);
    const turned=smooth(-.20,-.63,facing)*(1-smooth(1.05,2.25,Math.hypot(to.vel.x,to.vel.z)));
    const stride=lerp(lerp(.52+.052*retreat,.86,smooth(.2,.85,Math.abs(cross))),.285,turned);
    // When the receiver cuts back towards the ball and across this
    // lane, the target already leads their next stride. Extra width
    // beyond the outside shoulder makes the ball strike the back of
    // the reaching hand. Deliver to that hip before releasing.
    const closing=-(to.vel.x*ux+to.vel.z*uz);
    const into=smooth(.26,.62,cross*lane.side)*smooth(.28,1.28,closing);
    // A receiver coming back to a low pass has one braking step, not
    // a second lateral stride. Lead that step only once. In a short
    // lane aim for the outside of the hip, within the open palm.
    const braking=smooth(1.26,1.93,closing)*smooth(-.06,.18,cross*lane.side)*
      (1-smooth(.38,.64,T));
    // A guard close to the passer needs a wider angle than one
    // arriving beside the receiver, where a hip-width feed suffices.
    const edge=(.52-(.18*smooth(.60,.72,t))*braking)*to.scale;
    const reach=lerp(stride,Math.min(stride,edge),Math.max(into,braking));
    const amount=clamp((.67+shade*lane.sign)/t,0,Math.min(reach,.18*d));
    const open=lane.side*amount;
    out.x=clamp(out.x+open*uz,-HX+.6,HX-.6);
    out.z=clamp(out.z-open*ux,-HZ+.6,HZ-.6);
  }
  out.y=y;
  return T;
}

// A cutter and a retreating guard can meet head-on just as the
// bounce rises. Plant short and outside before the shoulder contact,
// rather than trying to catch across the back of the trailing hand.
// Only plan the feet. Leave the throw and the defender's read intact.
export function bouncePlant(lane,to,tgt,v,T){
  const guard=lane.q,k=to.scale,speed=Math.hypot(v.x,v.z)||1;
  const x=v.x/speed,z=v.z/speed;
  const cut=-to.vel.x*x-to.vel.z*z;
  const retreat=guard.vel.x*x+guard.vel.z*z;
  if(cut<=.65 || retreat<=1.1)return null;
  const t=T*.75;
  const a=to.pos.x-guard.pos.x+(to.vel.x-guard.vel.x)*t;
  const b=to.pos.z-guard.pos.z+(to.vel.z-guard.vel.z)*t;
  const w=smooth(.84,.65,Math.hypot(a,b)/k)*smooth(.38,.14,Math.abs(a*z-b*x)/k)*
    smooth(.65,1.5,cut)*smooth(1.1,1.68,retreat);
  if(!w)return null;
  const brake=.43*k*w,outside=lane.side*.25*k*w;
  return {x:clamp(tgt.x+x*brake+z*outside,.61-HX,HX-.61),
          z:clamp(tgt.z+z*brake-x*outside,.61-HZ,HZ-.61)};
}

// The overhead throw-in starts above the forehead, but a short
// line drive drops through the marker's face. Use the real launch
// point and crossing velocity to put the arc over his reach. Leave
// the receiver's spot fixed and preserve a clear, quick throw.
export function inboundArc(from,to,T,opponents){
  if(T>=1)return T;
  const vx=(to.x-from.x)/T,vz=(to.z-from.z)/T;
  let time=T;
  for(const q of opponents){
    if(!q.onCourt || q.hidden || q.fallen)continue;
    const x=q.pos.x-from.x,z=q.pos.z-from.z;
    const dx=vx-q.vel.x,dz=vz-q.vel.z;
    const s=(x*dx+z*dz)/((dx*dx+dz*dz || .01)*T);
    // A player at the catch point can contest a pass. Floating the
    // final metre only gives the defender time to get there first.
    if(s<=.05 || s>=.78)continue;
    const d=Math.hypot(x-dx*s*T,z-dz*s*T);
    const w=smooth(.53,.25,d/q.scale)*smooth(.05,.15,s)*smooth(.78,.62,s);
    if(!w)continue;
    const y=q.reach+.15-lerp(from.y,to.y,s);
    if(y<=0)continue;
    const clear=Math.sqrt(2*y/(G*s*(1-s)));
    time=Math.max(time,lerp(T,clear,w));
  }
  if(time===T)return T;
  // Keep the apex below the rim on short baseline restarts.
  const limit=Math.sqrt(2*Math.max(0,2.78-from.y)/G)+Math.sqrt(2*Math.max(0,2.78-to.y)/G);
  return Math.max(T,Math.min(time,limit));
}

export function passHand(lane,p,kind){
  if(kind==='passO'||kind==='high'||kind==='oop'||kind==='skip'||kind==='touch')return -1;
  const side=Math.abs(lane.turn)>.23 ? +(lane.turn<0) : p.A.hand;
  // Keep the guide hand through the push for a straight chest or bounce pass.
  if(kind==='passC'||kind==='passB')return Math.abs(lane.turn)>1.13 ? side : -1;
  return side;
}

export class PassStroke {
  constructor(p,to,kind,hand,clip,from,trim){
    const a=p.A,b=a.bl,P=a.body.P;
    this.clip=clip;this.from=clip.c.s+from;
    this.p=p;this.to=to;this.kind=kind;this.hand=hand;
    this.one=hand!==-1;this.sign=hand===0?1:hand===1?-1:0;
    this.high=kind==='passO'||kind==='high'||kind==='oop'||kind==='skip';
    this.hook=kind==='hook';
    this.shovel=kind==='shovel';
    this.bounce=kind==='passB'||kind==='pocket';
    this.wrap=kind==='wrap';
    this.trim=trim;
    this.start=p.facing;
    // Keep the plant and the ball on the same shoulder when a runner's
    // projected catch point crosses the straight-back line before frame 1.
    if(clip.wingStep)this.angle=this.start+clip.turn;
    this.pickup=clip.pickup??-1;
    if(this.pickup>=0){
      this.pads=new Float32Array(9);
      for(let h=0;h<2;h++)a.palm(h,this.pads,h*3);
      this.pads[6]=b.x;this.pads[7]=b.y;this.pads[8]=b.z;
    }
    if(clip.wheel)this.chest=Math.atan2(P[35]-P[23],P[21]-P[33]);
    this.x=b.x-P[9];this.y=b.y-P[10];this.z=b.z-P[11];
    if(this.pickup>=0){
      this.startRadius=Math.hypot(this.x,this.z);
      this.startBearing=wrap(Math.atan2(this.x,this.z)-this.start);
    }
    this.target={};this.grips=[{},{}];
    this.range=Math.hypot(p.pos.x-to.pos.x,p.pos.z-to.pos.z);
    this.aim();
    this.lastX=P[9];this.lastZ=P[11];this.crossSpeed=0;
    this.pending=false;
  }
  aim(){
    if(!this.sent){
      const p=this.p,q=this.target,at=this.clip.lobPoint;
      if(at){q.x=at.x;q.y=at.y;q.z=at.z}
      else catchPoint(q,p,this.to,this.kind,p.A.bl);
      const raw=Math.atan2(q.x-p.pos.x,q.z-p.pos.z);
      // Do not reverse a near-180-degree pivot at the angle seam.
      this.angle=this.angle==null ? this.start+wrap(raw-this.start) : this.angle+wrap(raw-this.angle);
    }
    return this.angle-this.trim;
  }
  hips(){
    const step=this.angle-this.start;
    return this.start+clamp(step*(this.hook?.43:.71),-1.77,1.77);
  }
  // The running overlay only rotates the spine. Ease the underlying
  // stride into the pass when a cross-step is carrying the hips away.
  // Leave the last part of the turn for the shoulders and passing arm.
  openStride(yaw,dt){
    if(this.sent || !this.u)return yaw;
    const turn=this.angle-this.start,side=Math.sign(turn);
    const open=smooth(.38,1.32,Math.abs(turn));
    if(!open)return yaw;
    const behind=side*wrap(this.hips()-yaw);
    if(behind<=.09)return yaw;
    const drive=smooth(.04,.34,this.u)*(1-smooth(.72,1,this.u));
    return wrap(yaw+side*open*drive*Math.min(3.45*dt,(behind-.09)*(1-Math.exp(-10*dt))));
  }
  // Gather in the pocket, let the shoulders turn, then extend through the
  // receiver's line. Use the actual skeleton to scale the stroke.
  carry(dt,out){
    const a=this.p.A,P=a.body.P,c=this.clip;
    const u=this.u=clamp(((c===a.an.ov?c.f:a.an.f)-this.from)/(c.ev.rel-this.from));
    const lane=this.kind==='passB' && this.p.bounceLane;
    if(lane){
      lane.u=u;
      if(u>.55)lane.committed=true;
    }
    const gather=this.pickup>=0;
    const cross=gather && this.one && this.pickup!==this.hand;
    const pivot=cross && c.wingStep && !this.high ? smooth(1.75,2.50,Math.abs(c.turn)) : 0;
    const load=gather ? .4*clamp(u/.64)+.6*smooth(0,.64,u) : smooth(0,.52,u);
    const push=smooth(gather?.52:.44,1.065,u);
    // On a running hook the loading hand passes the temple while the
    // free arm balances the turn. Leave at the sternum instead of
    // folding the guide elbow against the ribs to chase that arc.
    const guide=!gather && (this.hook || this.kind==='outlet') ?
      1-smooth(.11,.415,u) : 1-smooth(gather?.46:.31,.71,u);
    const k=a.k,side=this.sign;
    const half=this.one ? .5*(1+side*-.84) : .5;
    const x=lerp(P[21],P[33],half),y=lerp(P[22],P[34],half),z=lerp(P[23],P[35],half);
    const q=this.target;
    const raw=Math.atan2(q.x-x,q.z-z);
    // The gather stays in front of the ribs, even on a pass to a trailer.
    const start=a.an.root.yaw;
    let yaw=start+wrap(raw-start)*(.48+.52*smooth(.23,.80,u));
    let ox=this.x,oz=this.z;
    if(c.wheel){
      // Rotate the pocket with the actual shoulders. Keep both hands in
      // front of the chest while the lead foot is still turning.
      const chest=Math.atan2(P[35]-P[23],P[21]-P[33]);
      const turn=chest-this.chest,s=Math.sin(turn),b=Math.cos(turn);
      ox=b*this.x+s*this.z;oz=b*this.z-s*this.x;
      const limit=.18+.52*smooth(.42,.92,u);
      yaw=chest+clamp(wrap(raw-chest),-limit,limit);
    }else if(gather){
      const turn=clamp(this.angle-this.start,-2.8,2.8);
      const cap=.30+1.52*smooth(.24,.84,u);
      const delta=turn+wrap(raw-this.start-turn)-wrap(start-this.start);
      // A two-hand push off the opposite hip has to meet the guide
      // thumb in front of the sternum before it can open to the wing.
      // Turning at full reach here would drive the ball through it.
      const across=!this.one && !this.high && (this.pickup===1)===(turn>0);
      const centre=across ? .39*smooth(.28,.74,Math.abs(turn))*(1-smooth(.48,.89,u)) : 0;
      yaw=start+clamp(delta,-cap,cap)*(1-centre);
    }
    const sn=Math.sin(yaw),cs=Math.cos(yaw);
    const reach=a.aA+a.aB;
    const carry=this.hook?.025:this.shovel?-.49:this.kind==='passO'?.43:this.high?.36:this.bounce?-.12:this.kind==='outlet'?.19:-.085;
    const release=this.hook?.485:this.shovel?-.255:this.high?.39:this.bounce?-.32:
      this.wrap?-.19:this.kind==='outlet'?.21:-.035;
    const lift=this.hook?smooth(.19,.94,u):push;
    // On a set free throw the official has room for a chest-high
    // load and a longer forward push than a low pass in traffic.
    const dy=(this.lineFeed?lerp(.092,-.116,lift):lerp(carry,release,lift))*k;
    // A hook comes around the outside of the head before turning in to
    // the passing lane. A shovel stays below the forearm until the lift.
    const sweep=this.hook ? .32*Math.sin(Math.PI*lift)+.105*(1-push) :
      this.wrap ? .205*Math.sin(Math.PI*push) : this.shovel ? .095*(1-push) : 0;
    const outside=side*k*sweep+(lane ? .115*lane.side*smooth(.32,.81,u) : 0);
    // A low push is released on the pads with the elbow still soft.
    const extension=reach+(this.shovel?.01:this.one?(this.bounce && gather?.043:.07):.018)*k;
    const end=Math.sqrt(Math.max(.05,extension*extension-dy*dy-outside*outside));
    const d=lerp((this.hook?.215:this.shovel?.25:this.high?.32:.355)*k,end,push);
    // Load a little ahead of the running chest. Otherwise its sideways
    // drift carries the hand across the intended release line.
    if(dt>0){
      const speed=((P[9]-this.lastX)*cs-(P[11]-this.lastZ)*sn)/dt;
      this.crossSpeed+=(clamp(speed,-4,4)-this.crossSpeed)*(1-Math.exp(-dt*21));
    }
    this.lastX=P[9];this.lastZ=P[11];
    const lead=clamp(.064*this.crossSpeed,-.159,.159);
    const arc=lead*smooth(.16,.55,u)*(1-smooth(.64,1,u))+
      outside;
    out[0]=x+sn*d+cs*arc;
    out[1]=lerp(P[10]+this.y,y+dy,load);
    out[2]=z+cs*d-sn*arc;
    if(gather && load<1){
      // Arc from the loaded dribbling hip around the ribs. A straight
      // chord between opposite hips goes through the waist and the
      // torso collision solver then pushes the ball out behind the back.
      const dx=out[0]-P[9],dz=out[2]-P[11];
      const end=wrap(Math.atan2(dx,dz)-start);
      const bearing=start+lerp(this.startBearing,end,load);
      // Draw the pickup in front of the stomach to transfer it.
      // A straight arm cannot take the long outside arc across a
      // moving chest before the opposite foot finishes its pivot.
      const reach=lerp(this.startRadius,Math.hypot(dx,dz),load);
      // Leave room for the receiving heel as both hands overlap.
      const pocket=clamp(reach,.334*k,.41*k);
      const radius=lerp(reach,pocket,pivot*smooth(.04,.29,u)*smooth(.64,.54,u));
      out[0]=P[9]+Math.sin(bearing)*radius;
      out[2]=P[11]+Math.cos(bearing)*radius;
    }else if(load<1){
      out[0]=lerp(P[9]+ox,out[0],load);
      out[2]=lerp(P[11]+oz,out[2],load);
    }
    if((gather || c.returnGrip) && dt>0){
      // On a cross-body pickup the rising ball and the rotating torso
      // can otherwise add two independent accelerations to one wrist.
      // The last displayed centre already includes jersey clearance.
      // Re-applying it to the next increment punches the ball through
      // the receiving palm as the torso comes around.
      a.bo?.fill(0);
      const b=a.bl,X=out[0]-b.x,Y=out[1]-b.y,Z=out[2]-b.z;
      // Let the receiving palm take the load before accelerating
      // through the pass. An instantaneous speed change here makes
      // the ball hit the base of the approaching hand on the switch.
      // Keep the overhead gather within the dribbling elbow's reach.
      // Let the second hand join, then accelerate through the release.
      // A short return after a whistle starts from a stationary
      // grip, sometimes beside the hip at the end of a pivot.
      const speed=c.returnGrip?lerp(4.2,7.6,smooth(.35,.76,u)):
        this.kind==='oop'?lerp(7.25,9.1,smooth(.46,.9,u)):
        cross?lerp(7.6,9.1,Math.max(pivot*smooth(.13,.34,u),smooth(.63,.86,u))):9.1;
      const dist=Math.hypot(X,Y,Z),cap=speed*dt;
      if(dist>cap){
        const t=cap/dist;
        out[0]=b.x+t*X;out[1]=b.y+t*Y;out[2]=b.z+t*Z;
      }
    }
    for(let h=0;h<2;h++){
      const grip=this.grips[h],sign=h?-1:1;
      const lead=this.hand===h;
      grip.w=this.one && !lead ? guide : 1;
      const paired=!this.one && !this.high;
      const wide=sign*lerp(this.hook?.72:.93,lead?(this.hook?.32:.115):paired?.86:.65,push);
      const back=lerp(-.36,lead?-.98:paired?-.57:-.77,push);
      const up=lead && this.shovel?-.98+.24*push:lead && this.hook?-.52+.20*push:
        this.bounce?.45*push:this.high?-.35:-.15*(1-push);
      const r=1/Math.hypot(wide,back,up);
      grip.x=(cs*wide+sn*back)*r;grip.z=(cs*back-sn*wide)*r;grip.y=up*r;
    }
    return this;
  }
  // Anchor the first free frame to the solved wrists, including any
  // change of launch direction that happened during the gather.
  release(a,velocity){
    const p=a.body.P,D=a.body.D;
    // A wing push uses one hand even when the lane calls for a chest
    // or bounce pass. It finishes through the ball, without the outward
    // thumb turn of a two-handed push.
    this.finishKind=this.one && this.kind==='passC'?'lead':
      this.one && this.kind==='passB'?'pocket':this.kind;
    // In a short underhand toss the palm coasts slower than the ball.
    // Otherwise the running shoulder carries the fingers back into it.
    if(this.shovel && velocity)
      this.coast=clamp(.5*Math.hypot(velocity.x,velocity.y,velocity.z),1.45,6);
    const pitch=slope[this.finishKind];
    const launch=velocity ? velocity.y/Math.max(.1,Math.hypot(velocity.x,velocity.z)) : pitch;
    const dy=pitch+clamp((launch-pitch)*.64,-.19,.43);
    const style=releaseStyle[this.finishKind];
    this.finishRise=style.rise+clamp((dy-pitch)*.27,-.04,.09);
    const sn=Math.sin(this.angle),cs=Math.cos(this.angle);
    for(let h=0;h<2;h++){
      if(this.one && this.hand!==h)continue;
      const g=this.grips[h],o=h?33:21;
      const start=g.start=new Float32Array(14);
      a.palm(h,start);
      // A low pass off the dribble starts with two tracked hands.
      // Keep the last world-space position for the unloaded follow-through.
      if(this.shovel && this.hand===h && !this.clip.releaseGrip)
        this.clip.releaseGrip=start.slice(0,3);
      for(let i=0;i<3;i++)start[i]-=p[o+i];
      const j=h?52:36,sign=h?-1:1,side=sign*style.side;
      qrot(start,3,D,j,0,-1,0);
      // Use the displayed grip as the starting pose. Roll about the
      // extended fingers so both hands agree on the launch direction,
      // but their palms still turn out in opposite directions.
      for(let i=0;i<4;i++){
        start[6+i]=D[j+i];
        // The wrist limiter must resume from the same seated grip.
        if(a.palmHistory)a.palmHistory[4*h+i]=D[j+i];
      }
      const x=sn+side*cs,z=cs-side*sn;
      qrot(temp,0,D,j,sign,0,0);
      qbetween(temp,3,temp[0],temp[1],temp[2],x,dy,z);
      qmul(start,10,temp,3,D,j);
      qrot(temp,0,start,10,0,-1,0);
      const out=sign*style.out,up=this.shovel?1:-1;
      const along=(out*side+up*dy)/(1+side*side+dy*dy);
      qbetween(temp,3,temp[0],temp[1],temp[2],cs*out-x*along,up-dy*along,-sn*out-z*along);
      qmul(start,10,temp,3,start,10);
      // The last pad solve happens after the arm springs. Resume from
      // that pose, not the uncorrected arm one frame before it.
      const hist=a.motionHistory;
      if(hist)for(let i=0;i<6;i++){
        const n=h*12+(i<3?i:i+3);
        hist[n]=p[o+3+i]-p[o+i];
        hist[n+3]*=.5;
      }
    }
    a.passFinish=this;
  }
  follow(a){
    const P=a.body.P,sn=Math.sin(this.angle),cs=Math.cos(this.angle),t=this.age;
    const style=releaseStyle[this.finishKind];
    const w=1-smooth(.090,.304,t),roll=smooth(.004,style.roll,t);
    // A short return needs less extension than a cross-court delivery.
    // Account for the palm beyond the wrist and retain a soft elbow.
    const finish=smooth(-.009,this.high?.092:.078,t);
    const reach=a.aA+a.aB;
    const reachEnd=reach*.977+a.k*(.049+.030*smooth(2.2,6.5,this.range));
    for(let h=0;h<2;h++){
      const start=this.grips[h].start;
      if(!start || a.reach[h])continue;
      const s=h?33:21,sign=h?-1:1;
      const settle=smooth(.110,.29,t);
      const d=lerp(reach*.96,reachEnd,finish)-.112*a.k*settle;
      // The elbows extend toward the bounce point or over the
      // defender. After that effort the arms settle under gravity.
      const drop=this.bounce?.105:this.high?.086:this.hook?.034:.044;
      const y=(this.finishRise-drop*smooth(.068,.172,t)-.16*settle)*a.k;
      const len=Math.sqrt(Math.max(.04,d*d-y*y-style.side*style.side*a.k*a.k));
      // A two-hand chest pass turns the palms apart. An outside hook
      // finishes across the shoulder, the underhand shovel stays cupped.
      const lateral=sign*style.side*a.k;
      const x=sn*len+cs*lateral,z=cs*len-sn*lateral;
      const nx=lerp(start[3],sn+sign*cs*style.out,roll);
      const ny=lerp(start[4],style.tilt,roll);
      const nz=lerp(start[5],cs-sign*sn*style.out,roll);
      const inv=1/Math.max(.001,Math.hypot(nx,ny,nz));
      a.palmTo(h,P[s]+lerp(start[0],x,finish),P[s+1]+lerp(start[1],y,finish),
        P[s+2]+lerp(start[2],z,finish),nx*inv,ny*inv,nz*inv,w,.84);
    }
  }
}

// Relative to the actual launch line. 'rise' and 'side' are the end
// offsets from the throwing shoulder. Roll and release are in seconds.
const style=(rise,side,out,tilt,roll,spread,curl)=>({rise,side,out,tilt,roll,spread,curl});
const releaseStyle={
  passC:style(-.045,-.036,.56,-.73,.080,.115,.29),
  passB:style(-.35,-.048,.27,-1.46,.066,.089,.41),
  passO:style(.23,-.06,.21,-.58,.089,.104,.35),
  high:style(.31,-.052,.10,.22,.096,.115,.28),
  oop:style(.33,-.06,.08,.37,.105,.095,.26),
  outlet:style(.12,-.091,-.47,-.83,.072,.068,.42),
  lead:style(-.053,-.038,-.31,-.46,.077,.087,.35),
  lookaway:style(-.088,.007,-.71,-.38,.067,.075,.36),
  wrap:style(-.22,.094,-.89,-.32,.074,.078,.39),
  hook:style(.415,-.112,-.86,-.31,.082,.101,.38),
  shovel:style(-.19,.018,-.24,1.36,.095,.095,.25),
  pocket:style(-.42,.036,-.40,-1.14,.062,.071,.42),
  skip:style(.19,-.082,.21,-.89,.074,.088,.38),
  touch:style(-.04,-.061,.40,-.34,.055,.104,.25),
  behind:style(0,0,0,0,.056,.072,.45),
  passH:style(0,0,0,0,.108,.125,.20)
};

export function finishPass(a,dt){
  const f=a.passFinish;
  if(a.bl.on || a.an.fall || a.rim || a.an.fresh || a.fix ||
     (a.an.ov!==f.clip && a.an.act!==f.clip && (a.an.ov || a.an.act || !f.grips)) ||
     (f.age+=dt)>=(f.grips?.31:.21)){
    a.passFinish=null;
    return;
  }
  // A handoff and a behind-the-back delivery keep their captured arm arcs.
  f.follow?.(a);
}

// Let the guide peel off towards the ribs as the throwing elbow
// rises. Keeping the hand in the chest frame lets a runner turn through
// the pass without flinging the other arm behind the back.
export function recoverGuide(a){
  const f=a.passFinish;
  const stroke=f || a.an.ov?.stroke || a.an.act?.stroke;
  if(!stroke || !(stroke.hook || stroke.kind==='outlet') || a.reach[stroke.hand^1])return;
  const w=f ? 1-smooth(.04,.253,f.age) : stroke.pads ?
    smooth(.55,.92,stroke.u) : smooth(.13,.54,stroke.u);
  if(w<=0)return;
  const h=stroke.hand^1,s=h?-1:1,P=a.body.P;
  const x=P[21]-P[33],z=P[23]-P[35],len=Math.hypot(x,z);
  if(len<.1)return;
  const cs=x/len,sn=-z/len;
  const side=s*a.k*(.174+.054*(1-w)),depth=.326*a.k;
  a.palmTo(h,(P[21]+P[33])*.5+cs*side+sn*depth,
    (P[22]+P[34])*.5-(.179+.067*(1-w))*a.k,
    (P[23]+P[35])*.5-sn*side+cs*depth,-s*cs,.12,s*sn,w,.7);
}

// Let the thumb release first, with the last pressure along the index and
// middle fingertips. The two outside fingers fold earlier as the wrist rolls.
export function passFingers(f,h,pose){
  const s=releaseStyle[f.finishKind||f.kind];
  if(!s || f.hand>=0 && f.hand!==h)return;
  const t=f.age,open=smooth(0,s.roll*.53,t)*(1-smooth(.121,.301,t));
  const flick=smooth(s.roll*.44,s.roll+.043,t);
  pose[0]=lerp(pose[0],.045,open);
  pose[1]=lerp(pose[1],-.29+.22*flick,open);
  pose[2]=lerp(pose[2],.06+.11*flick,open);
  pose[3]=lerp(pose[3],.09+.13*flick,open);
  const tip=smooth(s.roll*.81,s.roll+.065,t);
  for(let i=0;i<4;i++){
    const delay=i<2?.019-i*.004:.008-(i-2)*.008;
    const fold=smooth(.018+delay,s.roll+delay,t)*s.curl;
    // The pads trail the releasing knuckles. Stay cupped under a
    // shovel, curl over the top at the end of a high one-hand throw.
    const curl=(f.shovel?.115:.034)+.019*i+fold*(f.bounce?.64:1)*(i<2?.34+i*.14:.81+(i-2)*.24);
    pose[4+i]=lerp(pose[4+i],curl,open);
    pose[8+i]=lerp(pose[8+i],.06+curl*(.62+.47*flick)+tip*(f.hook?.21:f.high?.15:.072),open);
  }
  pose[12]=lerp(pose[12],s.spread*(1-(f.bounce?.10:.47)*flick),open);
}

// Contact tests are solved a finger at a time. A missed surface
// returns the end of the search (a fist), including on the release
// frame. Keep the visible grip round and unload from the outside in.
export function settleGrip(a,dt,fake){
  const f=a.bl.on?null:a.passFinish;
  const stroke=a.an.ov?.stroke || a.an.act?.stroke;
  // During a layup the last pad may briefly lose its grip target
  // as the elbow unfolds. Apply the same joint speed limits without
  // replacing the scoop's finger pose with a passing grip.
  const layup=a.bl.on && a.an.act?.layup;
  if(!fake && !f && !stroke && !layup && a.an.act?.rearHand==null)return;
  const load=fake ? smooth(-12,-3,a.an.f-a.an.act.ev.top)*smooth(14,3,a.an.f-a.an.act.ev.top) : 0;
  for(let h=0;h<2;h++){
    if(a.reach[h] || a.hook?.[h])continue;
    const p=a.body.fp[h],prev=a.gestureState[h].old;
    if(!f && !layup && a.last[h][6]>.1){
      const push=stroke?smooth(.72,1,stroke.u):0;
      for(let i=0;i<4;i++){
        const unload=push*(i<2?.012:.036*(i-1));
        p[4+i]=Math.min(p[4+i],.75+.044*i)-unload;
        p[8+i]=Math.min(p[8+i],.36+.043*i)-unload*.62;
        if(load){
          // The ball rises on the pads as in a real shot, but the
          // guide stays on the side. Re-cup on the way back down.
          const lead=h===(a.an.act.mir?0:1);
          const amount=load*(lead?.49:.35);
          p[4+i]=lerp(p[4+i],.36+.054*i,amount);
          p[8+i]=lerp(p[8+i],.13+.04*i,amount);
        }
      }
    }
    // Also ease the support hand as it withdraws. Work from the
    // displayed frame, so a short tap doesn't restart from a preset.
    for(let j=0;j<13;j++){
      const d=p[j]-prev[j],v=j<4?10:j===12?3.8:j<8?13:11;
      const step=v*dt;
      if(Math.abs(d)>step*.65){
        const t=(Math.abs(d)/step-.65)/.35;
        p[j]=prev[j]+Math.sign(d)*step*(1-.35/(1+t));
      }
    }
  }
}

// Align the long axis of the hand separately from its palm normal. During
// the push the fingers point up the ball. Once free they track the pass
// while preserving forearm roll, never chasing a moving ball or receiver.
const slope={passC:-.09,passB:-.52,passO:.06,high:.31,oop:.41,outlet:-.16,
  lead:-.11,lookaway:-.13,wrap:-.26,hook:.14,shovel:.24,pocket:-.59,
  skip:-.14,touch:-.04};
const temp=new Float64Array(16);
export function rollPassWrist(a,h){
  const f=a.passFinish;
  if(f.hand>=0 && f.hand!==h || a.reach[h] || a.bl.on || a.hook?.[h] || a.rim)return false;
  const start=f.grips?.[h].start;
  if(!start)return false;
  const t=f.age,w=1-smooth(.129,.296,t);
  if(!w)return false;
  // Let the elbows start extending before the thumb turns down. Allow
  // extra time for the long arc from an overhead grip or a hook.
  const long=f.high || f.hook;
  const duration=f.hook?.081:f.high?.108:f.bounce?.084:f.finishKind==='passC'?.082:.096;
  const phase=clamp(t/duration);
  const D=a.body.D,o=h?52:36;
  qnlerp(temp,0,start,6,start,10,lerp(phase,smooth(0,1,phase),long?.61:.48));
  // The elbow finishes first. Let the palm follow over the fingertips
  // after the launch line is established. Underhand passes stay palm up.
  if(t>duration && !f.shovel){
    const amount=(f.hook?.35:f.high?.30:f.bounce?.29:.14)*smooth(duration,.158,t);
    const sign=h?-1:1;
    qbetween(temp,4,sign,0,0,sign,-amount,0);
    qmul(temp,0,temp,0,temp,4);
  }
  qnlerp(D,o,D,o,temp,0,w);
  return true;
}
