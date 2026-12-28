// Shared with the film room. No control, locomotion, referee or score writes.
import {Rally, responseCards, profileOf} from './response-book.js';
import {planExchange,exchangeStep} from './score-exchange.js';
const rally=new Rally();
const reactionsOf=p=>p?.A?.an?.reaction?.feel?.responses;
function performResponse(p,card){
  const state=reactionsOf(p),an=p?.A?.an,c=db.by[card?.clip];
  if(!state || !c || !card || card.id!==state.profile?.id || an.ov || p.action ||
    p.A.bl.on || p.fallen || p.dunk || p.post || p.follow || p.pairing ||
    p.A.rim || p.A.fold || p.face?.talk)return false;
  const duration=(c.l-1)/30;
  if(!p.face?.respond(card,duration,4))return false;
  if(!gesture(p,card.clip,{mir:!!p.lefty,inT:.155,outT:.22})){
    p.face.ev=null;
    return false;
  }
  // Play the complete take once, including the authored hold and return.
  an.ov.lp=null;
  an.ov.response=card;
  state.played(card,S.gameT);
  return true;
}
function cueResponse(p,key,delay,to=null,priority=1,three=false){
  const r=reactionsOf(p);
  if(!r?.profile || p.hidden || !p.onCourt || p.fallen)return;
  if(r.pending?.until>S.gameT && r.pending.priority>priority)return;
  r.pending={key,to,priority,three,start:S.gameT+delay,
    until:S.gameT+(key==='stop'||key==='mistake'?4.1:2.45)};
}
function onCourtEvent(k,p,o){
  if(['tutorial','practice','dunk','three'].includes(S.mode))return;
  const t=o.team??p?.team;
  if(t!==0 && t!==1)return;
  const r=reactionsOf(p),now=S.gameT;
  if(k==='score'||(k==='ft'&&o.made)){
    // A confirmed score supersedes any earlier reply to a miss or stop.
    for(const q of players){
      const state=reactionsOf(q);
      if(state)state.pending=null;
      if(q.A?.an.reaction)q.A.an.reaction.exchange=null;
    }
    const strength=rally.score(t,k==='ft'?1:o.three?3:2,S.quarter,now,S,o.shot);
    if(o.short)return;
    if(strength>0)sfx.runLift(strength*(t===0?1:.68),rally.moment,S);
    if(k==='score'){
      const e=o.exchange=planExchange(p,teams[t],o,now,!!rally.moment?.clutch);
      cueResponse(p,'finish',e?.delay??.10,e?.partner,3,o.three);
      if(e)cueResponse(e.partner,e.assisted?'assist':'rally',e.reply,p,2);
      else if(o.asst)cueResponse(o.asst,'assist',.20,null,2);
    }
    // Stagger the responders, leaving the shooter and passer their own beat.
    let lead=null,weight=-1;
    if(strength>.29)for(const q of teams[t]){
      const a=reactionsOf(q)?.profile;
      if(!a||q===p||q===o.asst||q===o.exchange?.partner||q.hidden||q.fallen)continue;
      const w=.57*a.empathy+.43*a.fire+.24*Math.sin(a.actor+rally.points);
      if(w>weight){weight=w;lead=q}
    }
    if(lead)cueResponse(lead,'rally',.24+.15*(1-strength),p,2);
    return;
  }
  if(k==='block'||k==='steal'){
    cueResponse(p,'stop',.15);
    cueResponse(o.on,'mistake',.28);
  }else if(k==='miss'||k==='viol'||k==='ft'){
    cueResponse(p,'mistake',.20);
  }else if(k==='foul'&&r){
    const q=o.on,other=reactionsOf(q);
    if(!other)return;
    const hard=o.kind==='charge'||o.kind==='shoot'?1:.44;
    const by=r.contact(other.profile.id,now,hard*.68);
    const on=other.contact(r.profile.id,now,hard);
    const distance=Math.hypot(p.pos.x-q.pos.x,p.pos.z-q.pos.z);
    const dispute=(by||on) && now-rally.lastDispute>24 && distance<3.6 &&
      !p.fallen && !q.fallen && p.onCourt && q.onCourt;
    cueResponse(p,'whistle',dispute?.24:.33,dispute?q:null,3);
    cueResponse(q,'contact',dispute?.10:.47,dispute?p:null,3);
    if(dispute){
      rally.lastDispute=now;
      r.disputeUntil=other.disputeUntil=now+40;
      // One nearby teammate signals calm. Never move the players together.
      let helper=null,weight=0;
      const upset=on?q:p;
      for(const m of teams[upset.team]){
        if(m===upset||m.fallen||m.hidden)continue;
        const a=reactionsOf(m)?.profile;
        const d=Math.hypot(m.pos.x-upset.pos.x,m.pos.z-upset.pos.z);
        if(!a||d>4.5)continue;
        const w=a.empathy+.42*a.poise-.18*d;
        if(w>weight){weight=w;helper=m}
      }
      if(helper)cueResponse(helper,'talk',.43,upset,3);
    }
  }
}
function responseStep(p,dt,free){
  const an=p.A.an,r=reactionsOf(p);
  if(!r?.profile || (!an.ov?.response && !r.pending))return false;
  if(S.phase==='live' && r.pending && r.pending.key!=='stop' && r.pending.key!=='mistake'){
    r.pending=null;
    if(!an.ov?.response)return false;
  }
  const live=S.phase==='live',ft=S.phase==='ft';
  const hazard=p===ball.holder || p.A.bl.on || p.action || p.fallen || p.follow ||
    p.pairing || p.dunk || p.screening || p.post || p.boxing || p.chat ||
    (ball.state==='pass' && ball.pass?.to===p) ||
    (ft && (S.ft?.shooter===p||S.ft?.stage==='flight')) ||
    (S.phase==='inbound'&&(S.ib?.thrower===p||S.ib?.receiver===p)) ||
    (isUser(p)&&inp.mag>.10);
  if(an.ov?.response){
    if(live||hazard||S.phase==='tipoff'){
      an.ov.out=true;
      p.face?.releaseResponse?.();
      if(p.lookQ?.response)p.lookQ=null;
      return false;
    }
    if(p.lookQ&&(p.lookQ.t-=dt)<=0)p.lookQ=null;
    return true;
  }
  const cue=r.pending;
  if(!cue)return false;
  if(S.gameT>cue.until || (cue.to && (!cue.to.onCourt||cue.to.hidden))){
    r.pending=null;
    return false;
  }
  if(live || hazard || p.cel || an.ov || an.act || S.gameT<cue.start ||
     (S.phase!=='dead'&&S.phase!=='inbound'&&!ft&&S.phase!=='over') ||
     (free<.42 && S.phase!=='dead' && S.phase!=='inbound') || speedOf(p)>3.7)return false;
  // Keep the existing full signature celebration on alternating big makes.
  // A deferred signature must never start on the next possession.
  if(cue.key==='finish' && p.emo?.kind==='sig' && r.signatureNext){
    r.signatureNext=false;
    r.pending=null;
    return false;
  }
  const exchange=an.reaction.exchange?.event;
  // An ordinary assisted basket gets a direct thank-you. Save a big
  // scorer's signature for the finish, and let the passer answer it.
  const thank=exchange?.assisted && cue.key==='finish' && !cue.three &&
    !exchange.clutch && !S.next?.ft && !p.unhook;
  const card=r.choose(thank?'assist':cue.key,c=>{
    if(thank)return c.clip==='gPass' || c.clip==='gThumb' || c.clip==='wChest';
    if(exchange && cue.key==='assist')return c.clip==='gClap' || c.clip==='gClap2' ||
      c.clip==='wHi' || c.clip==='dUp' || c.clip==='wClasp';
    if(c.clip==='gThree2')return cue.three;
    if(c.clip==='gAnd1')return !!S.next?.ft || !!S.ft;
    if(c.clip==='gMadClap'||c.clip==='aInsist'||c.clip==='aThrow')return !!cue.to || r.heat>.65;
    return true;
  },rally.replies);
  if(!performResponse(p,card))return false;
  // Record only on-court event responses that actually started. Keep
  // idle poses, the bench and film-room previews out of this history.
  rally.replies.push(card.slot);
  if(rally.replies.length>10)rally.replies.shift();
  if(cue.key==='finish' && p.emo?.kind==='sig')r.signatureNext=true;
  if(cue.key==='finish'||cue.key==='assist'||cue.key==='rally')p.emo=null;
  if(!exchange && cue.to && cue.to!==p)p.lookQ={q:cue.to,t:1.12,response:true};
  // Expire the generic event gesture replaced by this more specific cue.
  // Explicit pass acknowledgements and pair cues keep their own targets.
  if(p.blq)p.blq=p.blq.filter(e=>e.o.to||e.o.keep);
  return true;
}
function idleResponse(p,free,tired){
  const r=reactionsOf(p);
  if(!r?.profile || r.pending || S.gameT-r.lastCue<4 || free<1.55 || S.phase==='tipoff' ||
     p.chat || p.lookQ || p.cel || p.A.an.act || p.A.bl.on || p.action)return false;
  const m=p.A.an.reaction.feel;
  // Point out positioning to an available teammate during a longer break.
  // Leave pauses for existing team chats, pair greetings and signature idles.
  if(Math.random()>.64)return false;
  let mate=null;
  if(!tired && free>1.8 && Math.random()<.22+.28*r.profile.empathy){
    let best=3.6;
    for(const q of teams[p.team]){
      if(q===p||q.hidden||blBusy(q)||q.chat||q.lookQ||q===ball.holder||blFree(q)<1.2)continue;
      const d=hyp(q.pos.x-p.pos.x,q.pos.z-p.pos.z);
      if(d>1 && d<best){best=d;mate=q}
    }
  }
  const key=mate?'talk':tired||m.wear>.38||m.wet>.48?'rest':'pause';
  // All these takes affect the upper body only. An interruption blends
  // them out, so a long recovery tail need not exclude a gesture forever.
  const card=r.choose(key,c=>!BLQ.hist.includes(c.clip));
  if(!card||!performResponse(p,card))return false;
  if(mate){
    p.lookQ={q:mate,t:1.28,response:true};
    mate.lookQ={q:p,t:1.08,response:true};
  }
  BLQ.hist.push(card.clip);
  if(BLQ.hist.length>22)BLQ.hist.shift();
  m.lastHabit=card.clip;m.habits++;
  return true;
}
