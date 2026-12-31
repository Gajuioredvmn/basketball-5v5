// Live reads share the existing six face vectors, including replay and
// remote clients. The brow, mouth and cheeks have separate effort curves
// in FacePerformance. None of these reads rolls the gameplay RNG.
export const COURT_FACES={
  survey:   {bi:-.13,bo:.24,as:.23,wd:.19,jw:.10,ll:.06,fu:.16},
  shield:   {bi:-.44,bo:-.1,fu:.66,sq:.31,cu:-.12,co:-.18,ll:-.23,ur:-.28,ck:.25},
  squeeze:  {bi:-.57,fu:.68,sq:.46,nw:.42,jw:.21,ur:.29,cu:-.21,ck:.49},
  warn:     {bi:.18,bo:.46,as:.19,fu:.22,wd:.49,jw:.48,ll:.28,co:-.36,ur:.29},
  chase:    {bi:-.38,bo:.15,fu:.51,sq:.27,nw:.29,jw:.27,ur:.17,ll:.22},
  show:     {bi:.19,bo:.43,wd:.36,jw:.33,co:-.55,ll:.24,ur:.11},
  catchEye: {bi:.21,bo:.19,fu:.09,wd:.56,jw:.14,co:-.21,ll:.12},
  catchSet: {bi:-.36,bo:-.07,fu:.42,sq:.25,co:-.31,ck:.18,ll:-.26,ur:-.23},
  feed:     {bi:-.22,as:.21,wd:.27,fu:.22,co:-.47,jw:.20,ll:.17,pf:.12},
  track:    {bi:.12,bo:.31,fu:.17,wd:.35,jw:.16,co:-.21,as:.12},
  settle:   {bi:.08,bo:-.12,lid:.16,co:-.59,pf:.29,jw:.19,ll:.09},
  lineSet:  {bi:-.27,bo:.08,fu:.39,ck:.16,sq:.19,cu:-.14,ur:-.18,ll:-.28},
  ready:    {bi:-.14,bo:.17,fu:.27,wd:.21,as:-.14,ck:.22,jw:.19,co:-.09},
  boxOut:   {bi:-.52,bo:-.05,fu:.62,sq:.34,nw:.28,ur:-.19,ll:-.19,cu:-.16,ck:.31},
};

function matchup(p,s,q){
  const assignment=p.team ? s.dmapB : s.dmap;
  return q && (assignment?.[p.idx]??p.idx)===q.idx;
}

// Off-ball cuts can use two stationary teammates in succession. The
// first defender chases the shooter while each big calls his own pick.
function awayRole(p,s,h,speed){
  const book=s.book?.[h.team];
  const pair=s.off?.[h.team] || book?.pk;
  if(pair?.stage==='show')return p===pair.run && (p.openH>.1 || p.A.an.ov?.name==='sgF')?'show':null;
  const first=pair?.pad;
  if(!first)return null;
  const next=book?.stack?.pad;
  const runner=first.handler;
  if(p===runner){
    if(first.stage==='hold' && speed>2)return p.openH>.12?'show':'chase';
    return 'survey';
  }
  if(p===first.screener || next?.screener===p)
    return p.screening || p.A.an.goal.brace>.31?'shield':'survey';
  if(p.team===h.team || s.defense?.[p.team]==='zone')return null;
  if(matchup(p,s,runner))return speed>1.5?'chase':'ready';
  const pick=next && matchup(p,s,next.screener)?next:matchup(p,s,first.screener)?first:null;
  if(pick && pick.stage==='set' && pick.screener.A.an.goal.brace>.13)return 'warn';
  return null;
}

export function freeThrowExpression(p,ft,action){
  if(!ft || action)return null;
  if(p!==ft.shooter){
    if(!p.ftSpot)return null;
    if(ft.stage==='flight')return 'track';
    if(ft.stage==='aim')return ft.shooter.action==='ftshoot'?'ready':'survey';
    if(ft.b?.serve || ft.b?.to)return 'track';
    return p.sta<.52?'settle':'survey';
  }
  if(ft.b?.serve || ft.b?.to)return 'catchEye';
  if(ft.stage==='flight')return 'track';
  if(ft.stage==='aim'){
    if(ft.t<.22)return 'catchSet';
    if(p.drib || ft.t<.56)return 'settle';
    return 'lineSet';
  }
  return ft.stage==='between'?'settle':'survey';
}

// Follow the person about to cross a shoulder. Keeping everyone's
// eyes locked to the bounce can turn the screener's head past a cutter.
export function screenFocus(p,s,h){
  if(!h || p.action || h.passTo || h.sh || p===h)return null;
  const sc=s.screen?.[h.team];
  if(sc && sc.handler===h){
    if(p===sc.screener)return h;
    if(p.team===h.team || s.defense?.[p.team]==='zone')return null;
    const view=s.cover?.[p.team];
    if(view?.sc===sc && view.k==='switch' && sc.used && !view.done){
      if(view.g===p)return sc.screener;
      if(view.b===p)return h;
    }
    if(matchup(p,s,h))return h;
    if(matchup(p,s,sc.screener))return sc.stage==='hold'?h:sc.screener;
    return null;
  }
  const book=s.book?.[h.team];
  const pair=s.off?.[h.team] || book?.pk;
  // A cutter showing for the catch has cleared the pick. Release both
  // bigs' gaze so they can read the ball or find the next assignment.
  if(pair?.stage==='show')return pair.run===p?h:null;
  const pad=pair?.pad;
  if(!pad)return null;
  const big=book?.stack?.pad?.screener;
  if(p===pad.screener || p===big)return pad.handler;
  if(p===pad.handler)return pad.stage==='hold'?h:pad.screener;
  if(p.team!==h.team && s.defense?.[p.team]!=='zone' &&
     (matchup(p,s,pad.handler) || matchup(p,s,pad.screener) || matchup(p,s,big)))
    return pad.handler;
  return null;
}

// A gesture or a shout belongs to a phase of a play, not a team-wide
// emote. Never signal a switch while a big is still dropping to the rim.
export function liveExpression(p,s,ball,action,overlay,speed){
  const h=ball.holder,an=p.A.an,react=an.reaction;
  if(p.action==='pass' && !p.released)return 'feed';
  if(action)return null;
  const incoming=ball.state==='pass' && ball.pass?.to===p;
  if(incoming || h?.action==='pass' && h.passTo===p)return 'catchEye';
  if(p===h && (p.A.receiveT>0 || react?.receive>.33))return 'catchSet';
  if(p.screenHitT>.97 || react?.impact>.63)return 'squeeze';
  if(ball.state==='shot'){
    if(p.boxing || react?.box>.43)return 'boxOut';
    return 'track';
  }
  if(ball.state==='loose')return speed>2?'chase':'catchEye';
  if(!h)return ball.state==='pass'?'track':null;
  if(p!==h && p.team!==h.team && p.guard && h.post && matchup(p,s,h))return 'shield';
  const sc=s.screen?.[h.team];
  if(sc && sc.handler===h){
    const {stage,t,used,screener:q}=sc;
    const read=s.cover?.[p.team],cover=read?.sc===sc?read:null;
    if(p===q){
      if(stage==='set')return an.goal.brace>.27?'shield':overlay==='sgF'?'call':'survey';
      if(stage==='hold')return sc.checked && t-sc.bumpAt<.22?'squeeze':'shield';
      if(t<.28)return 'chase';
      if(t<.89 && (p.openH>.04 || sc.lb || overlay.startsWith('sg')))return 'show';
      return 'catchEye';
    }
    if(p===h)return stage==='hold' && speed>1.65?'chase':'survey';
    if(p.team!==h.team && s.defense?.[p.team]!=='zone'){
      const first=cover?cover.g===p:matchup(p,s,h);
      const help=cover?cover.b===p:matchup(p,s,q);
      if(help && stage==='set' && q.A.an.goal.brace>.09)return 'warn';
      if(cover?.k==='switch' && used && (help||first))
        return (stage==='hold' || t<.24)?(help?'warn':'chase'):'focus';
      if(first && stage!=='set')return (used || sc.slip || speed>1.8)?'chase':'survey';
      if(help && stage!=='set')return cover?.k==='hedge'&&stage==='hold'?'chase':'survey';
    }
  }
  if(!sc){
    const away=awayRole(p,s,h,speed);
    if(away)return away;
  }
  if(overlay.startsWith('sg'))return 'call';
  if(p===h){
    if(s.trap?.on===p || s.shotClock<3.5)return 'shield';
    return speed>3.25?'chase':p.drib?'survey':'focus';
  }
  if(h.team===p.team){
    if(p.screening)return 'shield';
    if(p.cutting>0 || p.oop)return p.openH>.18?'show':'catchEye';
    return speed>3.65?'run':p.openH>.23?'track':'focus';
  }
  if(s.trap?.on===h && (s.trap.q===p || matchup(p,s,h)))return 'squeeze';
  if(p.guard && matchup(p,s,h))return speed>2?'chase':'shield';
  return speed>3.4?'run':p.guard?'focus':'survey';
}

export function setCourtRead(face,role,r){
  face.situation=role;
  if(!role)return;
  const quick=role==='catchSet'||role==='catchEye'||role==='warn'||role==='squeeze';
  const gain=r?.flair??.5;
  face.base=role;
  face.amt=(role==='warn'||role==='show' ? .82 : .74)+gain*.28;
  face.readTime=(quick ? .028 : .068)+(r?.notice??.1)*.16;
}

// A hard 15 px cut made the whole face switch off as the camera moved.
// Hysteresis keeps active players readable without animating tiny spectators.
export function courtFaceVisible(px,active,wasOn){
  return px>(active ? (wasOn ? 8 : 10.25) : 15);
}
