// The move button requests a clip. Only a completed move against the same
// defender can earn a call. Keep the original rim line fixed through a spin.
function unavailable(g){
  return !g?.A || g.hidden || g.onCourt===false || g.fallen ||
    g.action==='fall' || g.action==='getup' || g.action==='dive' || g.breakT>0;
}

// A higher-priority line may still be playing when the read completes.
// Discard stale calls before they can interrupt a turnover or an ankle breaker.
export function moveCurrent(m,holder){
  const p=m.p;
  return p===holder && !unavailable(p) && !unavailable(m.g) && p.A.bl.on!==false &&
    (!p.mv || !m.move || p.mv===m.move);
}

export function watchMove(p,g,kind,rimX){
  if(unavailable(g) || !p.A)return null;
  const {x,z}=p.pos,d=Math.hypot(rimX-x,z);
  if(d<.6)return null;
  const ux=(rimX-x)/d,uz=-z/d;
  const dx=g.pos.x-x,dz=g.pos.z-z;
  const ahead=dx*ux+dz*uz,side=dx*uz-dz*ux;
  if(ahead<.22 || ahead>2.15 || Math.abs(side)>1.05)return null;
  return {p,g,kind,x,z,d,ux,uz,side,gap:Math.hypot(dx,dz),
    post:Math.sin(p.facing)*ux+Math.cos(p.facing)*uz<-.45,
    hand:p.A.hand,changes:0,yaw:p.A.an.root.yaw,turn:0,
    elapsed:0,settled:0,beaten:0,met:false,swung:false,slow:false,ready:false,move:null};
}

// null = keep observing, false = cancelled, otherwise the verified voice ID.
export function readMoveCall(m,holder,dt){
  const {p,g,kind,x,z,d,ux,uz}=m;
  m.elapsed+=dt;
  if(m.elapsed>1.75 || !moveCurrent(m,holder))return false;
  const dx=p.pos.x-x,dz=p.pos.z-z,forward=dx*ux+dz*uz,side=dx*uz-dz*ux;
  const gx=g.pos.x-p.pos.x,gz=g.pos.z-p.pos.z;
  const ahead=gx*ux+gz*uz,lateral=gx*uz-gz*ux;
  const {an,bl,hand}=p.A;
  if(kind==='euro'){
    if(p.action!=='layup' || p.act!==an.act || p.clutched || p.reverse)return false;
  }else{
    if(!p.drib || (p.action && p.action!=='move'))return false;
    if(kind==='stepback'){
      const step=p.sbk;
      if(!step || (step.A && step.A!==an.act))return false;
      if(!step.A || an.f<step.end)return null;
      return forward<-.48 && Math.hypot(gx,gz)>m.gap+.32?'stepb':false;
    }
    const mv=p.mv;
    if(mv && (mv.A.stationary || mv.kind!==kind))return false;
    if(mv && an.act===mv.A){
      m.move=mv;
      if(!bl.fly && hand!==m.hand){m.hand=hand;m.changes++}
      if(kind==='spin'){
        const yaw=an.root.yaw;
        m.turn+=Math.atan2(Math.sin(yaw-m.yaw),Math.cos(yaw-m.yaw));
        m.yaw=yaw;
      }
      // Never credit the approach, a ball still in flight or a broken chain.
      if(an.f>=mv.c && !bl.fly && (kind==='hesi' || m.changes>=(kind==='dbl'?2:1)))m.ready=true;
    }else if(!m.ready || an.act || (m.settled+=dt)>.4)return false;
    if(kind==='hesi'){
      const v=Math.hypot(p.vel.x,p.vel.z);
      if(v<1.8)m.slow=true;
      if(m.slow && v>2.6)m.swung=true;
    }
  }
  // Pass within a stride, gain ground under the handler's own power and
  // hold the advantage. A defender backing off or one-frame contact is not enough.
  if(Math.abs(ahead)<.38 && Math.abs(lateral)>.36 && Math.abs(lateral)<1.8)m.met=true;
  const past=m.met && ahead<-.25 && forward>.83 && Math.hypot(d-forward,side)<d-.6;
  m.beaten=past?m.beaten+dt:0;
  if(m.beaten<.075)return null;
  if(kind==='euro')return 'euro';
  if(!m.ready)return null;
  if(kind==='spin')return Math.abs(m.turn)>1.85?(m.post?'dream':'spin'):null;
  if(kind==='hesi')return m.swung?'hesi':null;
  if(kind==='behind')return 'behind';
  if(kind==='cross')return 'legs';
  if(kind!=='xover' && kind!=='dbl')return false;
  const guardShift=lateral+side-m.side;
  return Math.abs(side)>.4 && Math.sign(side)*guardShift<-.32?'shook':'cross';
}

// "ala" and "kl" describe beating the primary defender with no timely help.
// These voices can play separately after the original call.
export function layupReply(beat, distance, clutched){
  if(clutched)return {ctx:'aclu',side:['cgo:p','dsm:p']};
  if(beat && distance>1.6)return {ctx:'alay',id:'ala',side:['kl','cgo:p','dsm:p']};
  return {ctx:'alay',id:'alb',side:['cgo:p','dsm:p']};
}
