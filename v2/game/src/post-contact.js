import {B,clamp,len2,smooth,wrap} from './skel.js';
import {absorbContact} from './body-motion.js';

// Inside the last two metres, a moving reference and short slide steps
// keep the primary defender from stopping at the normal walkTo dead band.
// No position correction here: the game still resolves both bodies.
export function markPost(g,h,bx,slow){
  if(!h.drib || h.action || g.action || g.screening || g.boxing || g.fallen ||
     g.landT>0 || g.slowT>0 || g.rimT>0 || g.scripted || g.A.an.pin)return;
  const x=bx-h.pos.x,z=-h.pos.z,r=len2(x,z);
  const dx=g.pos.x-h.pos.x,dz=g.pos.z-h.pos.z,d=len2(dx,dz);
  if(d>2.25 || d<.15 || r<.55 || x*dx+z*dz<.42*d*r)return;
  const nx=x/r,nz=z/r,side=h.A.hand?1:-1;
  const gap=globalThis.ROUND ? .34*(g.scale+h.scale)+.048 : .22*(g.scale+h.scale);
  // Shade the dribbling side a few centimetres. Leave the far hip
  // available for a spin, and allow an actual drop step to beat the mark.
  const along=nx*dx+nz*dz,lateral=nz*dx-nx*dz;
  const back=clamp((gap-along)*4.7,-2.05,1.22);
  const slide=clamp((side*.10-lateral)*4.5,-1.92,1.92);
  const k=slow*Math.min(1,2.2/Math.max(.01,len2(back,slide)));
  const out=h.post.mark??={};
  out.vx=(nx*back+nz*slide)*k;
  out.vz=(nz*back-nx*slide)*k;
  out.yaw=wrap(Math.atan2(-dx,-dz)-side*(.12+.22*smooth(.26,1.2,Math.abs(back))));
  return out;
}

const target=()=>({n:[0,0,0],hl:.045,o:.61});
function ready(p){
  const a=p.A?.an;
  return a && p.onCourt && !p.action && !p.hidden && !p.fallen && !p.pairing &&
    !p.scripted && !a.pin && !a.air && !a.fall && (!a.act || a.act.post);
}

// Read the recorded release and plant, including mirrored takes. poB hits
// the back foot at 9 and 27. On poI both feet stay down through the fake.
export function stagePost(h,g,dt){
  if(!h.drib || !ready(h))return;
  const an=h.A.an,a=an.act,p=h.post;
  const d=p.duel??={attack:{look:{}},defend:{look:{},hands:[target(),target()]},load:0,give:0};
  const side=(a ? !a.mir : h.A.hand)?1:-1;
  const push=a?.name==='poB';
  const f=a ? an.f-a.c.s : 0;
  const ev=a?.c.ev;
  const from=ev && f>=ev[1][0] ? ev[1] : ev?.[0];
  const t=from ? (f-from[0])/(from[2]-from[0]) : 0;
  const beat=smooth(-.1,.56,t)*(1-smooth(.62,1.34,t));
  // 背框往後撞的節奏：拍球前沉肩收一下，腳一蹬整個背撞出去
  const soft=1-Math.exp(-dt*26),pull=push ? smooth(-.75,-.1,t)*(1-smooth(.18,.48,t)) : 0,slam=push ? smooth(.22,.58,t)*(1-smooth(.82,1.45,t)) : 0;
  d.pull=(d.pull||0)+(pull-(d.pull||0))*soft;d.slam=(d.slam||0)+(slam-(d.slam||0))*soft;
  const o=an.postPose=d.attack;
  o.turn=side*(.235+.106*beat);
  o.roll=side*(.031-.067*beat);
  o.pitch=-.058*beat;
  const yaw=h.facing+side*(1.22+.26*beat);
  o.look.x=h.pos.x+1.8*Math.sin(yaw);
  o.look.z=h.pos.z+1.8*Math.cos(yaw);
  o.look.y=h.A.body.P[B.UpperChest*3+1]+.27;
  o.look.w=.78;
  if(!g || !ready(g) || g.team===h.team || g.screening || g.boxing || g.A.an.act ||
     g.A.bl.on || g.biteT>0 || g.shoveT>0 || g.sprint || g.landT>0)return;
  const dx=h.pos.x-g.pos.x,dz=h.pos.z-g.pos.z,r=len2(dx,dz);
  if(r<.15 || r>1.69)return;
  const nx=dx/r,nz=dz/r;
  const back=nx*Math.sin(h.facing)+nz*Math.cos(h.facing);
  const front=nx*Math.sin(g.facing)+nz*Math.cos(g.facing);
  const k=g.A.k,l=h.A.k,space=r-(globalThis.ROUND ? .33 : .235)*(h.scale+g.scale);
  const w=smooth(.32,.83,back)*smooth(.37,.89,front)*(1-smooth(.43,.84,space));
  if(!w)return;
  if(d.last!==g){d.give=d.load=0;d.last=g}
  const close=1-smooth(.055,.34,space);
  // Hips take the pressure, then the defender's ribs give and recover.
  // Filter the previous load so a missed seal never triggers a recoil.
  d.give+=(d.load-d.give)*(1-Math.exp(-dt*15));
  d.load+=(w*close*beat*(push?1:.32)-d.load)*(1-Math.exp(-dt*24));
  const load=d.load*close,give=d.give*close;
  // Each recorded plant is a shove with the hips. The heavier, stronger
  // back wins a half-step; a stout defender only rocks and holds.
  const m=g.A.an.sim;
  if(m && push && !globalThis.NOPB && t>0 && !(d.beatT>0) && close>.35 && w>.45){
    const mass=p=>p.scale**3*(1+.6*((p.postA||1)-1)+.35*(p.def-1)),v=clamp(.95*mass(h)/mass(g),.45,1.5);
    m.vx-=nx*v;m.vz-=nz*v;
    d.bump=v;d.bx=-nx;d.bz=-nz;
    absorbContact(g.A.an,h.A.an,-nx,-nz,1.1+1.3*v,.7);
    absorbContact(h.A.an,g.A.an,nx,nz,1.5,.3);
  }
  d.beatT=t;
  o.turn+=.057*side*load;
  o.pitch-=.049*load;
  const b=g.A.an.postPose=d.defend;
  b.turn=w*clamp(wrap(Math.atan2(nx,nz)-g.facing)*.63,-.27,.27);
  b.pitch=w*(.091-.148*give);
  b.roll=w*side*(.042-.107*give);
  const u=B.UpperChest*3,P=h.A.body.P;
  b.look.x=P[u];b.look.y=P[u+1]+.06;b.look.z=P[u+2];b.look.w=.88*w;
  for(let i=0;i<2;i++){
    const q=b.hands[i],sign=i?-1:1,check=sign===side;
    // Keep one forearm bent in front of the sternum and the other
    // outside the shooting shoulder. Never chase the ball through a back.
    const out=sign*(check?.145:.465+.052*give)*k;
    const chest=(P[u]-g.pos.x)*nx+(P[u+2]-g.pos.z)*nz;
    const depth=check ? Math.min((.49-.063*give)*k,Math.min(r,chest)-.245*l) : .27*k;
    q.x=g.pos.x+nx*depth+nz*out;
    q.z=g.pos.z+nz*depth-nx*out;
    q.y=g.A.body.P[u+1]+(check?-.104+.061*give:.145+.17*beat)*k;
    q.n[0]=nx-nz*sign*.31;q.n[1]=check?.04:.3;q.n[2]=nz+nx*sign*.31;
    q.w=w*(check?.91:.81);
  }
}

// Blend out separately from the clip. No pose changes to legs, the ball
// hand or the active shooting arm. The normal reach solver runs after FK.
export function leanPost(anim,dt,bend){
  const p=anim.postPose;
  const s=anim.postLean??={turn:0,pitch:0,roll:0};
  if(anim.fresh || anim.pin || anim.fall || anim.air || dt>.2){
    anim.postLean=null;
    return;
  }
  const t=1-Math.exp(-dt*(p?18:31));
  s.turn+=((p?.turn??0)-s.turn)*t;
  s.pitch+=((p?.pitch??0)-s.pitch)*t;
  s.roll+=((p?.roll??0)-s.roll)*t;
  if(!p && Math.abs(s.turn)+Math.abs(s.pitch)+Math.abs(s.roll)<.001){
    anim.postLean=null;
    return;
  }
  bend(anim.b.L,B.Chest,s.pitch*.46,s.turn*.43,s.roll*.46);
  bend(anim.b.L,B.UpperChest,s.pitch*.54,s.turn*.57,s.roll*.54);
}
