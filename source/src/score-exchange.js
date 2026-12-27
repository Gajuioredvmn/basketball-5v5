// A shared timestamp keeps the two parts in order even when the passer
// is updated before the scorer. Nothing here advances a gameplay clock.
import {clamp,smooth,wrap} from './skel.js';

function available(p){
  return !!p?.A?.an?.reaction && p.onCourt && !p.hidden && !p.fallen && !p.pairing;
}

export function planExchange(leader,squad,info,now,clutch){
  if(!available(leader))return null;
  const assisted=!!info.asst;
  if(!assisted && !clutch && !info.big)return null;
  // Prefer the actual passer. Never give credit to a stand-in if the
  // assist came from beyond earshot or the passer has left the court.
  let partner=null,best=Infinity;
  for(const q of squad){
    if(q===leader || q.team!==leader.team || (assisted && q!==info.asst) ||
       !available(q) || q.chat || q.dunk || q.A.rim)continue;
    const dx=q.pos.x-leader.pos.x,dz=q.pos.z-leader.pos.z;
    const d=Math.sqrt(dx*dx+dz*dz);
    if(d<.65 || d>(assisted?10:clutch?7:4.5))continue;
    const profile=q.A.an.reaction.feel?.responses?.profile;
    const distance=d-.75*(profile?.empathy??.5)-.45*(profile?.fire??.5);
    if(distance<best){best=distance;partner=q}
  }
  if(!partner)return null;
  const a=leader.A.an.reaction,b=partner.A.an.reaction;
  const delay=.065+.22*a.notice+(leader.dunk?.grip ? .31 : 0);
  const reply=delay+.102+.19*b.notice+(clutch ? .086 : 0);
  const e={leader,partner,assisted,clutch,at:now,delay,reply};
  a.exchange={event:e,mate:partner,delay,focus:0,yaw:0,pitch:0,lift:0};
  b.exchange={event:e,mate:leader,delay:reply,focus:0,yaw:0,pitch:0,lift:0};
  return e;
}

// Gaze arrives first. A short chin dip follows the turn and the other
// player's reply has a distinct lift. Keep the lower-body motion intact.
export function exchangeStep(p,match,ball,dt,controlled){
  const r=p.A.an.reaction,x=r.exchange;
  const t=match.gameT-x.event.at;
  const other=x.mate;
  if(t<0 || t>x.delay+1.16 || !available(p) || !available(other) ||
     (match.phase!=='dead' && match.phase!=='inbound') || controlled ||
     ball.holder===p || p.A.bl.on || p.chat || p.post || p.screening ||
     match.phase==='inbound' && (match.ib?.thrower===p || match.ib?.receiver===p ||
     match.ib?.step==='passed')){
    r.exchange=null;
    return;
  }
  const u=t-x.delay;
  if(u<=0 || p.dunk || p.unhook || p.follow || p.action || p.A.rim ||
     p.A.an.act || p.A.an.pin || p.A.an.fall || p.A.an.air || p.A.an.over ||
     p.A.reach?.[0] || p.A.reach?.[1]){
    x.focus=x.yaw=x.pitch=x.lift=0;
    return;
  }
  const dx=other.pos.x-p.pos.x,dz=other.pos.z-p.pos.z;
  const theta=wrap(Math.atan2(dx,dz)-p.facing);
  const visible=(1-smooth(1.58,2.44,Math.abs(theta)))*(1-smooth(81,121,dx*dx+dz*dz));
  const rise=smooth(0,.14,u),settle=1-smooth(.56,1.12,u);
  const strength=visible*rise*settle;
  const first=p===x.event.leader;
  const profile=r.feel.responses.profile;
  if(!profile){r.exchange=null;return}
  const drive=(x.event.clutch?1:.82)*(.69+.48*profile.fire);
  // When the passer started behind the shooter, save the nod until
  // the turn brings the other player into view.
  if(visible>.2 && x.seenAt===undefined)x.seenAt=u;
  const pulse=u-(x.seenAt??u)-.038*profile.poise;
  const nod=smooth(.045,.19,pulse)*(1-smooth(.19,.38,pulse));
  const up=smooth(.19,.36,pulse)*(1-smooth(.36,.64,pulse));
  const mobile=1-.68*smooth(1,4,Math.hypot(p.vel.x,p.vel.z));
  const k=1-Math.exp(-dt*24);
  const w=strength*drive*mobile;
  x.focus+=(strength-x.focus)*k;
  x.pitch+=((first?(.091*nod-.044*up):(.139*nod-.067*up))*w-x.pitch)*k;
  // Allow close eyes and head motion, but give the contact solver and
  // authored two-hand poses exclusive control of a crowded torso.
  const space=p.A.near?.length || r.impact>.18 ? 0:w;
  x.yaw+=(clamp(theta,-1,1)*.139*space-x.yaw)*k;
  x.lift+=((first?-.028*nod:.065*up)*space-x.lift)*k;
}
