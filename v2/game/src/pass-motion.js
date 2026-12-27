// Player-local +x is the left hand. Aim the pass at the catch point, not
// the receiver's feet, and keep that line fixed once the ball is free.
import {smooth,clamp,lerp,wrap} from './skel.js';
import {HX,HZ,G} from './const.js';

export function catchPoint(out,p,to,kind,from){
  const d=Math.hypot(to.pos.x-from.x,to.pos.z-from.z);
  const bounce=kind==='passB',high=kind==='high'||kind==='oop';
  const rate=bounce?.84:kind==='outlet'?1.18:kind==='behind'?.86:1;
  let T=clamp(d/(p.passSpd*(.9+.1*p.pass)*rate),.21,1.4);
  const y=(bounce?.99:high?1.56:kind==='behind'?1.13:1.22)*to.scale;
  if(high){
    const apex=Math.max(2.70,from.y+.45,y+.66);
    T=Math.sqrt(2*(apex-from.y)/G)+Math.sqrt(2*(apex-y)/G);
  }
  const lead=kind==='lead'?1:high?.73:.92;
  out.x=clamp(to.pos.x+to.vel.x*T*lead+Math.sin(to.facing)*.3,-HX+.6,HX-.6);
  out.z=clamp(to.pos.z+to.vel.z*T*lead+Math.cos(to.facing)*.3,-HZ+.6,HZ-.6);
  out.y=y;
  return T;
}

export function passHand(lane,p,kind){
  if(kind==='passO'||kind==='high'||kind==='oop')return -1;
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
    this.high=kind==='passO'||kind==='high'||kind==='oop';
    this.bounce=kind==='passB';
    this.wrap=kind==='wrap';
    this.trim=trim;
    this.start=p.facing;
    this.x=b.x-P[9];this.y=b.y-P[10];this.z=b.z-P[11];
    this.target={};this.grips=[{},{}];
    this.aim();
    this.lastX=P[9];this.lastZ=P[11];this.crossSpeed=0;
    this.pending=false;
  }
  aim(){
    if(!this.sent){
      const p=this.p,q=this.target;
      catchPoint(q,p,this.to,this.kind,p.A.bl);
      const raw=Math.atan2(q.x-p.pos.x,q.z-p.pos.z);
      // Do not reverse a near-180-degree pivot at the angle seam.
      this.angle=this.angle==null ? this.start+wrap(raw-this.start) : this.angle+wrap(raw-this.angle);
    }
    return this.angle-this.trim;
  }
  hips(){
    const step=this.angle-this.start;
    return this.start+clamp(step*.71,-1.77,1.77);
  }
  // Gather in the pocket, let the shoulders turn, then extend through the
  // receiver's line. Use the actual skeleton to scale the stroke.
  carry(dt,out){
    const a=this.p.A,P=a.body.P,c=this.clip;
    const u=this.u=clamp(((c===a.an.ov?c.f:a.an.f)-this.from)/(c.ev.rel-this.from));
    const load=smooth(0,.52,u),push=smooth(.44,1.065,u),guide=1-smooth(.31,.71,u);
    const k=a.k,side=this.sign;
    const half=this.one ? .5*(1+side*-.84) : .5;
    const x=lerp(P[21],P[33],half),y=lerp(P[22],P[34],half),z=lerp(P[23],P[35],half);
    const q=this.target;
    const raw=Math.atan2(q.x-x,q.z-z);
    // The gather stays in front of the ribs, even on a pass to a trailer.
    const start=a.an.root.yaw;
    const yaw=start+wrap(raw-start)*(.48+.52*smooth(.23,.80,u));
    const sn=Math.sin(yaw),cs=Math.cos(yaw);
    const reach=a.aA+a.aB;
    const carry=this.high ? .36 : this.bounce ? -.12 : this.kind==='outlet' ? .19 : -.085;
    const release=this.high ? .39 : this.bounce ? -.32 : this.wrap ? -.19 : this.kind==='outlet' ? .21 : -.035;
    const dy=lerp(carry,release,push)*k;
    const extension=reach+(this.one?.07:.018)*k;
    const d=lerp((this.high?.32:.355)*k,Math.sqrt(Math.max(.09,extension*extension-dy*dy)),push);
    // Load a little ahead of the running chest. Otherwise its sideways
    // drift carries the hand across the intended release line.
    if(dt>0){
      const speed=((P[9]-this.lastX)*cs-(P[11]-this.lastZ)*sn)/dt;
      this.crossSpeed+=(clamp(speed,-4,4)-this.crossSpeed)*(1-Math.exp(-dt*21));
    }
    this.lastX=P[9];this.lastZ=P[11];
    const lead=clamp(.064*this.crossSpeed,-.159,.159);
    const arc=lead*smooth(.16,.55,u)*(1-smooth(.64,1,u))+
      (this.wrap ? side*k*.205*Math.sin(Math.PI*push) : 0);
    out[0]=lerp(P[9]+this.x,x+sn*d+cs*arc,load);
    out[1]=lerp(P[10]+this.y,y+dy,load);
    out[2]=lerp(P[11]+this.z,z+cs*d-sn*arc,load);
    for(let h=0;h<2;h++){
      const grip=this.grips[h],sign=h?-1:1;
      const lead=this.hand===h;
      grip.w=this.one && !lead ? guide : 1;
      const wide=sign*lerp(.93,lead?.115:.65,push);
      const back=lerp(-.36,lead?-.98:-.77,push);
      const up=this.bounce?.45*push:this.high?-.35:-.15*(1-push);
      const r=1/Math.hypot(wide,back,up);
      grip.x=(cs*wide+sn*back)*r;grip.z=(cs*back-sn*wide)*r;grip.y=up*r;
    }
    return this;
  }
  // Keep extending after release, then hand control back to the captured
  // motion. These targets are shoulder-relative, never attached to a ball.
  follow(a,dt){
    if(!this.sent || (this.age+=dt)>.2 || a.bl.on || a.an.fall || a.rim)return;
    const w=1-smooth(.033,.19,this.age);
    const P=a.body.P,sn=Math.sin(this.angle),cs=Math.cos(this.angle);
    for(let h=0;h<2;h++){
      if(this.one && this.hand!==h || a.reach[h])continue;
      const s=h?33:21,g=this.grips[h];
      const d=(a.aA+a.aB)*(.93+.09*smooth(0,.065,this.age));
      const y=this.high?.28*this.p.scale:this.bounce?-.30*this.p.scale:this.kind==='outlet'?.16:-.048;
      const len=Math.sqrt(Math.max(.04,d*d-y*y)),inward=this.one?0:(h?1:-1)*.048;
      a.palmTo(h,P[s]+sn*len+cs*inward,P[s+1]+y,P[s+2]+cs*len-sn*inward,
        -g.x,-g.y,-g.z,w,.62);
    }
  }
}
