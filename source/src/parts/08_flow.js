
// ================= 得分、死球、發球 =================
function goaltend(sh, q) { sfx.whistle(); cast(['goal'], { pri: 6, ttl: 1 }); refSignal('goal'); const s = S.attack[sh.team]; ball.vel.set(-s * 1.5, -1, rand(-1, 1)); creditBasket(sh.team, sh.shooter, sh.three ? 3 : 2, s, false); }
// 進網的聲音與網子甩動的力道
const netKind = sh => sh && sh.kind === 'dunk' ? 'dunk' : ball.rimTouched ? 'rim' : 'clean';
function scored(s) {
  if (ball.state === 'dead' || ball.state === 'held') return; { const k = netKind(ball.shot); if (ball.state !== 'dead' && ball.state !== 'held') stage.net(s > 0 ? 1 : 0, k === 'dunk' ? 4.8 : k === 'rim' ? 1 : 1.9); }
  if (S.phase === 'contest3') return contest3Scored(); if (S.phase === 'contestD') return contestDScored(); if (S.phase === 'practice') return practiceScored(); if (S.phase !== 'live' && S.phase !== 'ft') return;
  const team = S.attack[0] === s ? 0 : 1, sh = ball.shot;
  // Only a verified crossing sounds the net. Goaltending also awards
  // points via creditBasket, even if the ball never touches the nylon.
  sfx.swish(netKind(sh),ball,camera);
  if (sh && sh.kind === 'ft') {
    relaxAfterScore();
    S.score[team] += 1; S.run[team] += 1; S.run[1 - team] = 0; faceEvent('ft', sh.shooter, { made: true, team, shot:sh }); S.stats[team].ftm++; sh.shooter.st.ftm++; sh.shooter.st.pts++; PB.shot = null; ftCall(true); sfx.cheer(team === 0 ? 0.5 : 0.15); if (S.phase === 'ft') { S.ft.made = true; ball.state = 'dead'; showGoal(s, 1, sh); return; }
    ball.state = 'dead'; ball.shot = null; S.phase = 'dead'; showGoal(s, 1, sh); S.timer = 1.0; S.poss = 1 - team; S.next = S.pendingEnd ? 'end' : { team: 1 - team, kind: 'baseline', x: s * (HX + 0.5), z: 1.9, live: true }; return;
  }
  creditBasket(team, sh && sh.team === team ? sh.shooter : null, sh && sh.team === team && sh.three ? 3 : 2, s);
}
function relaxAfterScore(shooter=ball.shot?.shooter){
  if(S.phase==='practice'||S.phase==='contest3'||S.phase==='contestD'){
    shooter?.A?.an.reaction?.react(.85,.42,.02,1.2);
  }
  // A scored shot can no longer be contested. Fade only the matching
  // shooting overlay, leaving a live rim grip or new gesture untouched.
  for(const p of players){
    if(!p.A)continue;
    p.A.scoreAge=0;
    p.A.scoreHand=p===shooter ? (p.dunk?.hand??p.A.hand) : -1;
    p.contestT=0;p.contestOf=null;
    if(p.handsUp>0)p.handsUp=Math.min(p.handsUp,.18);
    const o=p.follow?.O;
    if(o && o===p.A.an.ov){o.out=true;o.outT=.19;}
    p.follow=null;
  }
}
function celebrate(team, shooter, big, o = {}) {
  relaxAfterScore(shooter);
  if(o.short){
    // Keep the official make and assist. The scorer is still behind at
    // the final horn. Leave the win celebrations to the end-of-game cue.
    onCourtEvent('score',shooter,{team,big,...o});
    for(const q of players){
      const lost=q.team===team;
      q.A?.an.reaction?.react(lost?-.65:.44,.4,.11,1.25);
      emo(q,lost?(q===shooter?'regret':'sigh'):'relief',1.3,3,.14);
    }
    return;
  }
  faceEvent('score', shooter, { team, big, ...o });
  if (shooter) { shooter.celebT = 1.8; if (big) emote(shooter, 'sig', 0.45); else if (Math.random() < 0.22) emote(shooter, 'fist', 0.5); } for (const q of teams[team]) if (q !== shooter && shooter && hyp(q.pos.x - shooter.pos.x, q.pos.z - shooter.pos.z) < 6 && big) emote(q, 'clap', rand(0.4, 0.9)); for (const q of teams[1 - team]) if (shooter && hyp(q.pos.x - shooter.pos.x, q.pos.z - shooter.pos.z) < 3.5) q.dejT = 1.3; benchReact(team, big); coachReact(team, big ? pick(['cFist', 'gPump', 'gPump2', 'gClap2']) : pick(['cClap', 'gClap', 'gThumb']), big ? 0.9 : 0.35); coachReact(1 - team, big ? pick(['cHead', 'cYell', 'gDrop', 'aThrow', 'gPalm']) : pick(['cYell', 'aChop', 'dThere']), big ? 0.7 : 0.25); if (team === 0) extras.cheer(big); photoFlash(big);
}
function emote(p, kind, delay = 0) { p.emo = { kind, t: -delay }; }
// Keep presentation tied to a confirmed basket, independent of the next possession.
function showGoal(side, pts, shot=ball.shot) {
  // Dunks and tips have their own finish and hang cameras. Retain
  // the rim on other made shots even after the possession flips.
  if(shot && shot.kind!=='jump' && shot.kind!=='layup' && shot.kind!=='hook' && shot.kind!=='ft')return;
  const goal=S.goal={side,pts,finish:shot?.finish,phase:S.phase,age:0};
  // A two-shot of the net and scorer is reserved for a tie or lead
  // change that has already been credited. Keep the live shot neutral.
  if(S.phase==='dead' && S.quarter>=4 && S.clock<=24 && shot?.shooter && shot.kind!=='ft'){
    const team=shot.team,margin=S.score[team]-S.score[1-team];
    if(margin>=0 && margin<=pts){
      goal.team=team;
      goal.slot=shot.shooter.idx;
    }
  }
}
function creditBasket(team, shooter, pts, s, crossed=true) {
  if (ball.shotRec) ball.shotRec.res = 'in'; let asst = null; const sh = ball.shot; if (ball.hRec && sh && sh.kind !== 'ft') ball.hRec.made = true; S.score[team] += pts;
  // Wait for the actual basket on a shooting foul, including an
  // and-one awarded on a goaltend. A planned make can still miss.
  if(sh?.fouled && shooter===sh.shooter)fieldAttempt(shooter,sh.three);
  if (shooter) { S.stats[team].fgm++; shooter.st.fgm++; shooter.st.pts += pts; if (pts === 3) { S.stats[team].tpm++; shooter.st.tpm++; } const a = S.assist; if (a && a.to === shooter && S.gameT - a.t < 5 && a.passer.team === team) { a.passer.st.ast++; asst = a.passer; } }
  const andOne = S.pendingFT && shooter && S.pendingFT.shooter === shooter, k = sh ? sh.kind : 'jump';
  const short=S.quarter>=4 && S.pendingEnd && !S.clock && !andOne && S.score[team]<S.score[1-team];
  S.assist = null; S.run[team] += pts; S.run[1 - team] = 0; if (team === 0) buzz(sh && sh.kind === 'dunk' ? 60 : 25);
  if(short)sfx.cheer(team===0 ? .16 : .45);
  else{
    sfx.cheer(team === 0 ? (pts === 3 ? 1 : 0.7) : 0.25);
    stage.cheer((team === 0 ? 1 : 0.45) * (pts === 3 || k==='dunk' || S.clutch ? 0.95 : 0.42));
  }
  pbpScore(team, shooter, pts, sh, andOne, asst);
  if (pts === 3) refSignal('goal3'); else if (andOne) refSignal('goal'); const big = pts === 3 || andOne || k === 'dunk' || (sh && (sh.buzzer || sh.lateRelease)); celebrate(team, shooter, big, { three: pts === 3, asst, short, shot:sh });
  // Only a confirmed basket can replace the arena ribbon or the score.
  hudT=0;
  const cue=arenaPlay(team,pts,sh,rally,rally.moment);
  if(cue)stage.scoreRibbon(team,TEAM_INFO[team].name,cue);
  if(rally.moment && shooter)rally.moment.scorer=shooter.name;
  if (!short && big && sh && S.gameT - S.lastReplay > 40 && !AUTO && !linked()) { S.highlight = { side: s, kind: sh.kind, who: shooter, three: !!sh.three, clean: sh.finish === 'clean', clu: !!(shooter && shooter.clutched) }; S.lastReplay = S.gameT; }
  ball.state = 'dead'; ball.shot = null; ball.missed = false; S.poss = 1 - team; S.lastScoreSide = s; S.phase = 'dead'; S.timer = S.highlight ? 1.7 : 0.45;
  // Rule 5 V. Use the time on the scoreboard even in a short game.
  // A whistle (including a continuation) already stopped the clock.
  S.runClock=crossed && !andOne && S.clock>(S.quarter>=4?120:60);
  if (crossed) showGoal(s, pts, sh);
  if (andOne) { S.next = { ft: true, shooter, n: 1 }; S.pendingFT = null; S.timer = 1.8; } else if (S.pendingEnd) { S.next = 'end'; S.timer = 1.8; } else S.next = { team: 1 - team, kind: 'baseline', x: s * (HX + 0.5), z: 1.9, live: true };
}
// NBA Rules 5, 7 and 8. First legal contact starts both clocks.
// Control, a steal, and a new shot clock still require a real catch.
function invalidTouch(p,ib){
  return p===ib.thrower || !airborne(p) && groundedOutside(p)>=0;
}
function touchInbound(p){
  const ib=S.phase==='inbound'?S.ib:ball.pass?.untouched;
  if(!ib || ib.step!=='passed')return true;
  if(invalidTouch(p,ib)){
    outOfBounds(ball.pos.x,ball.pos.z,ib.team);
    return false;
  }
  S.ib=null;
  S.phase='live';
  if(ball.pass)ball.pass.untouched=null;
  ball.lastTeam=p.team;
  if(p.team===ib.team){
    const back=!inFront(p.team,p.pos.x);
    if(back && frontThrowRequired()){
      violation('回場違例',true);
      return false;
    }
    S.fc=!back;
    if(S.ibFront || !back)S.bcT=0;
  }
  return true;
}
function outOfBounds(x, z, lastTeam) {
  S.outN = (S.outN || 0) + 1; S.outBy = ball.holder;   // 測試用：test/oob.py 看每一次出界前發生什麼事
  sfx.whistle(); const team = 1 - lastTeam; PB.shot = null; pbpOut(team, !!(ball.pass && ball.pass.from && ball.pass.from.team === lastTeam)); refSignal('out', { dir: S.attack[team] });
  // Charge a single turnover for a lost dribble or an uncollected
  // bad pass. No turnover when the defense knocked the pass away.
  const lost=ball.holder || ball.pass?.from;
  if(lost && lost.team===lastTeam && S.poss===lastTeam){
    S.stats[lastTeam].tov++;lost.st.tov++;
  }
  // An untouched throw goes back to the original mark, even when
  // it crosses the entire court and lands beyond the opposite line.
  const ib=S.phase==='inbound'?S.ib:ball.pass?.untouched;
  if(ib?.step==='passed'){
    S.ib=null;
    deadBall({team,kind:'side',x:ib.spot.x,z:ib.spot.z},1.2);
    return;
  }
  let ix,iz;
  if (Math.abs(x) >= HX && Math.abs(z) < HZ) { ix = Math.sign(x) * (HX + 0.45); iz = Math.abs(z) < 1.4 ? 1.9 * (z < 0 ? -1 : 1) : clamp(z, -HZ + 0.5, HZ - 0.5); } else { iz = Math.sign(z) * (HZ + 0.45); ix = clamp(x, -12.5, 12.5); }
  // A defensive touch out of bounds does not buy eight more seconds.
  // Regaining the ball following a miss off the iron does reset to 14.
  const keep=team===S.poss;
  const rebound=keep && ball.rimTouched && (ball.missed || ball.state==='shot');
  if(rebound)S.shotClock=14;
  const backTime=keep && !S.fc && !rebound ? S.bcT : 0;
  deadBall({team,kind:'side',x:ix,z:iz,keepClock:keep,backTime},1.2);
}
function deadBall(next, t) {
  ball.poke=null;
  S.runClock = false; S.phase = 'dead'; S.timer = t; S.next = next; if (!next.ft && !next.jump && next !== 'end') { S.poss = next.team; pressCall(next); } if (ball.holder && (downed(ball.holder) || airborne(ball.holder))) { const h = ball.holder; releaseBall(h, 'dead'); ball.vel.set(h.vel.x * 0.4, 0, h.vel.z * 0.4); } if(next.jump)S.rb=null;else rbStart(next);
  if (ball.holder) { const h = ball.holder; if (h.A.an.act && h.jy < 0.05 && ['shoot', 'ftshoot', 'pass', 'move', 'layup', 'fake', 'jab'].includes(h.action)) h.A.an.endAct(); if (S.rb) { h.drib = false; h.usedDrib = true; h.passTo = null; if (h.action === 'pass') h.action = null; if (h.A.bl.on) h.A.bl.m = 'hold'; ball.vel.set(0, 0, 0); } else { releaseBall(h, 'dead'); ball.vel.set(h.vel.x * 0.4, 0, h.vel.z * 0.4); } } if (!ball.holder) { ball.vel.y = Math.min(0, ball.vel.y); ball.state = 'dead'; } ball.shot = null; ball.pass = null; for (const p of players) { if (p.action === 'move') p.action = null; p.queue = null; p.appr = null; p.moveOn = 0; p.mv = null; p.sbk = null; p.post = null; p.oop = null; p.biteT = p.breakT = 0; }
}
function startInbound(n) {
  pressCall(n);
  ball.poke=null;
  if (S.rb && S.rb.ft) rbShift(n); if (!n.live && !S.rb) rbReady(n, n.cut); S.phase = 'inbound'; const tm = teams[n.team]; let thrower; if (n.kind === 'baseline') { const gx = n.live ? ball.pos.x : n.x, gz = n.live ? ball.pos.z : n.z, cost = p => (p.role >= 3 ? 0 : 3) + hyp(p.pos.x - gx, p.pos.z - gz); thrower = tm.slice().sort((a, b) => cost(a) - cost(b))[0]; }   /* 進球後：離球近的去撿；裁判遞球的：離發球點近的去發 */ else { let bd = 1e9; for (const p of tm) { const d = hyp(p.pos.x - n.x, p.pos.z - n.z); if (d < bd && p.idx !== 0) { bd = d; thrower = p; } } } if (!thrower) thrower = tm[tm.length > 1 ? 1 : 0];
  const receiver = thrower.idx === 0 ? tm[1] : tm[0], spot = V3(n.x, 0, n.z), inward = V3(-Math.sign(n.x) * (Math.abs(n.x) > HX ? 1 : 0), 0, -Math.sign(n.z) * (Math.abs(n.z) > HZ ? 1 : 0)).normalize(); if (!S.rb) { ball.state = 'dead'; ball.holder = null; } ball.shot = null;
  if (!n.live && !S.rb) { ball.vel.set(0, 0, 0); ball.pos.set(n.x + inward.x * 0.1, BALL_R, n.z + inward.z * 0.1); CAM.cut = true; }
  // Leave a shoe length for the lead foot. Keep the official spot for
  // the referee, the playbook, and the next possession after a violation.
  const stance=spot.clone().addScaledVector(inward,-.32*thrower.scale);
  S.ib = { thrower, receiver, spot, stance, inward, t: 0, step: S.rb ? 'ref' : 'fetch', kind: n.kind, team: n.team, made: !!n.live && n.kind === 'baseline' }; const keep = n.keepClock && S.poss === n.team; if (S.poss !== n.team || !keep) S.shotClock = n.keepClock ? Math.max(S.shotClock, 14) : 24;
  S.poss=n.team;
  if(!keep)S.passN=0;
  S.ibFront=n.x*S.attack[n.team]>=0;
  S.fc=S.ibFront;
  S.bcT=S.ibFront?0:n.backTime||0; if (n.team === 0 && Math.random() < (S.clutch ? 0.4 : 0.12)) sfx.goTeam(); if (humans.length) followBall(receiver, true, null); else if (n.team === 0) ctrl = receiver; else ctrl = guardOf(receiver);
}
// Distance of the hips beyond the boundary. The official throw-in
// mark is outside the court and must not be used as the line itself.
function inboundDepth(ib){
  const {pos}=ib.thrower,n=ib.inward;
  return n.x ? -n.x*pos.x-HX : -n.z*pos.z-HZ;
}
const inboundFeet=[BN.LFoot,BN.LToe,BN.RFoot,BN.RToe];
function inboundReady(ib){
  const p=ib.thrower,n=ib.inward,P=p.A.body.P;
  if(inboundDepth(ib)<.56*p.scale)return false;
  // A foot can still be planted in bounds while the body moves back.
  for(const bone of inboundFeet){
    const i=3*bone;
    const d=n.x ? -n.x*P[i]-HX : -n.z*P[i+2]-HZ;
    if(d<.045 && P[i+1]<.13*p.scale)return false;
  }
  return true;
}
// Rule 8 III-e. Keep the automatic read on the legal side of the
// line, including the time the receiver needs to plant and turn.
function frontThrowRequired(){
  return S.ibFront && !(S.quarter>=4 && S.clock<=120);
}
function inboundOption(q){
  if(!passOption(q))return false;
  const s=S.attack[q.team];
  return !frontThrowRequired() || q.pos.x*s+Math.min(0,q.vel.x*s)*.35>.20;
}
function updateInbound(dt) {
  const ib = S.ib; ib.t += dt; const th = ib.thrower;
  if (ib.step === 'ref') { if (!S.rb && ib.step === 'ref') { ib.step = 'fetch'; ib.t = 0; } }
  else if (ib.step === 'fetch') {
    const d = hyp(th.pos.x - ball.pos.x, th.pos.z - ball.pos.z); if (!th.action && ball.pos.y < 1.3 && d < 1.5 && ib.t > 0.15) startPickup(th, true); if (th.action === 'pickup' && th.act && th.A.an.f >= th.act.ev.grab - 0.3) ibTake(th); else if (ib.t > 5 && !th.action) { ball.pos.set(th.pos.x + Math.sin(th.facing) * 0.35, 0.9, th.pos.z + Math.cos(th.facing) * 0.35); ibTake(th); } else if (d < 0.9 && ball.pos.y > 0.55 && ball.pos.y < 1.8 && !th.action && handsOn(th, ib.nb = (ib.nb || 0) + dt)) ibTake(th);
  } else if (ib.step === 'wait' && ib.t > 5) { sfx.whistle(); pbpViolation('發球 5 秒'); S.stats[ib.team].tov++; ib.thrower.st.tov++; releaseBall(th, 'dead'); S.ib = null; deadBall({ team: 1 - ib.team, kind: ib.kind, x: ib.spot.x, z: ib.spot.z }, 1.3); return; }
  else if (ib.step === 'wait') {
    const seats=ibSeats(ib.team),go=seats?.find(h=>h.inp.b2Down);
    // Buffer an early pass button just like a tap on a teammate.
    if(go && !ib.tapTo){
      ib.tapTo=go.p===th?ib.receiver:go.p;
      ib.tapBy=go.p;
    }
    if(th.action){ib.t=Math.min(ib.t,.1);return}
    const at=hyp(th.pos.x-ib.stance.x,th.pos.z-ib.stance.z)<(ib.made?.6:.42);
    if((!at && !ib.at && ib.t<4) || !inboundReady(ib)){
      if(!ib.at){
        ib.w=(ib.w||0)+dt;
        if(ib.w<4)ib.t=.05;
      }
      return;
    }
    ib.at=true;
    if (seats) {   // 這隊有真人：由真人決定傳給誰（按手掌傳給自己操作的人、或點隊友）
      if (!ib.hinted) { ib.hinted = true; if (ib.team === 0 && PB.ibn++ < 2) cast(['ibhint'], { pri: 3, ttl: 1.5 }); else for (const h of seats) h.tell('由你這隊發球：按「手掌」或直接點隊友（5 秒內）'); }
      for (const h of seats) if (h.p === th) h.p = seats.some(k => k.p === ib.receiver) ? teams[ib.team].find(q => q !== th && !seats.some(k => k.p === q)) || h.p : ib.receiver;
      if(ib.tapTo && !inboundOption(ib.tapTo)){
        // The receiver may be returning after the whistle. Keep the
        // request while he runs in. A new tap can choose another player.
        if(!ib.tapTo.onCourt || downed(ib.tapTo))ib.tapTo=null;
        return;
      }
      if (ib.tapTo) { let to = ib.tapTo; if (to === th) to = ib.receiver; if (to === th) return; ib.receiver = to; ibPass(th, to); if (!seats.some(h => h.p === to)) { const h = ib.tapBy && seats.find(k => k.p === ib.tapBy) || go || seats[0]; h.p = to; } }
    }
    else if(ib.t>(ib.made && !pressing(1-ib.team) ? .3 : .7)){
      if(ibPlan()){
        const q=ibRead(th,ib.t);
        if(q){ib.receiver=q;ibPass(th,q);return}
        if(ib.t<3.6)return;
      }
      let rec=ib.receiver;
      if(!inboundOption(rec)){
        // The point guard may still be returning from the backcourt.
        // Don't spend all five seconds waiting while a wing is free.
        if(ib.t<1.5)return;
        let space=-1;
        for(const q of teams[th.team]){
          if(q===th || q.action || !inboundOption(q) || !laneClear(th,q))continue;
          const open=nearestOpp(q)[1];
          if(open>space){space=open;rec=q}
        }
        if(space<0)return;
        ib.receiver=rec;
      }
      if(nearestOpp(rec)[1]>.8 || ib.t>2.2)ibPass(th,rec);
    }
  } else if (ib.step === 'passed') { if (ball.state === 'held' && ball.holder === th && !th.action && !th.queue && ib.t > 0.5) { ib.step = 'wait'; ib.t = 0.4; ib.at = true; } else if (ball.state === 'held' && ball.holder !== th) { S.phase = 'live'; S.ib = null; } }
}
function ibTake(th) { const ib = S.ib; ball.state = 'held'; ball.holder = th; ball.lastTeam = th.team; ball.shot = null; th.drib = false; th.usedDrib = true; th.A.take(ball.pos.x, ball.pos.y, ball.pos.z, th.act && th.act.c.b != null ? 'act' : 'hold'); ib.step = 'wait'; ib.t = 0; ib.w = 0;
  // 對方進球後，底線任何地方都可以發：在撿到球的地方就近踏出去（避開籃板正後方），不用抱著球走四、五公尺到固定的點
  if (ib.made && !globalThis.NOIBN) { const z = th.pos.z, s = z < -0.3 ? -1 : 1; ib.spot.z = ib.stance.z = s * clamp(Math.abs(z), 1.95, 5.2); } }
function ibPass(th, to) { if(!inboundOption(to))return; th.usedDrib = false; doPass(th, to, 10); S.ib.step = 'passed'; S.ib.t = 0; th.noGrabT = 0.8; }

// ================= 換人與體力 =================
// Fixed, read-only seat locations shared by substitutions and bench poses.
const seats=[-1,1].map(side=>Array.from({length:8},(_,i)=>V3(side*(4.2+i*.78),0,-(HZ+2.25))));
const CHAIRS=t=>seats[t];
function benchSeat(p) { const used = new Set(roster[p.team].filter(q => !q.onCourt && q !== p).map(q => q.chair)), chairs = CHAIRS(p.team); for (let i = 0; i < chairs.length; i++) if (!used.has(i)) { p.chair = i; return chairs[i]; } p.chair = 0; return chairs[0]; }
// A scene cut skips the usual unseat blend. Clear its weights too, or
// leanOn / foldArms can override the very first pass reception after a swap.
// Substitutions are a dead-ball cut, just like a timeout restart.
function clearBenchPose(p) {
  p.amb = p.benchLook = null;
  if (!p.A) return;
  p.A.seat = p.A.fold = p.A.hands = null;
  p.A.sl = p.A.fw = 0;
}
// The official admits the substitute at a stoppage. Change the visible
// bodies, slot, defensive assignment, possession and controls together.
// An outgoing uniform must never be crossing a live passing lane.
function changeUniform(p){
  const a=p.A,an=a.an;
  if(an.act)an.endAct();
  a.drop();a.reach[0]=a.reach[1]=null;
  a.rim=a.fix=a.look=null;
  an.pin=an.ov=an.fall=an.cutRead=an.postPose=null;
  an.hipY=0;an.hl=.1;
  clearBenchPose(p);
  p.action=p.act=p.mv=p.sbk=p.buf=p.pre=p.queue=p.quickShot=p.appr=p.sh=null;
  p.gotFrom=p.contestOf=p.boxing=p.lobPl=p.lobCv=null;
  p.contestT=p.rimT=p.upAt=0;p.wantLob=false;
  p.oop=p.dunk=p.post=p.plan=p.pairing=p.cel=p.react=p.passTo=p.follow=p.walkTo=null;
  p.fallen=p.drib=p.usedDrib=p.sprint=false;
  p.jy=p.landT=p.biteT=p.breakT=p.slowT=p.noGrabT=p.moveOn=p.cheerT=0;
  p.cutting=p.keyT=p.dkeyT=p.closeT=p.vcutT=p.relocT=p.boxedT=0;
}
function doSub(out,inn){
  if(!out.onCourt || inn.onCourt || inn.team!==out.team || inn.st.pf>=6 ||
     !inn.A || !out.A || out===S.ft?.shooter)return false;
  const x=clamp(out.pos.x,.65-HX,HX-.65),z=clamp(out.pos.z,.65-HZ,HZ-.65);
  const yaw=out.facing;
  changeUniform(out);changeUniform(inn);
  inn.onCourt=true;inn.idx=out.idx;inn.chair=-1;inn.ftSpot=out.ftSpot;
  out.onCourt=false;out.idx=-1;out.ftSpot=null;
  const c=benchSeat(out);
  setPos(out,c.x,c.z+.05,0);
  // Rebuild the outgoing pose now. Off-camera bench updates can be
  // six frames apart, leaving a second copy of the old lineup visible.
  seq(out,'bLean',{...seatOpt(out,'bLean',c),start:3});
  out.A.seat=out.sitP??={y:.95,z:0};out.sitP.z=c.z-.185;
  out.A.setMode('rest');stepActor(out,1/60);
  setPos(inn,x,z,yaw);inn.A.setMode('ready');
  steer(inn,0,0,yaw);
  if(ctrl===out)ctrl=inn;
  for(const k of humans)if(k.p===out)k.p=inn;
  if(S.rb?.f===out)S.rb.f=inn;
  if(ball.holder===out){
    ball.holder=inn;inn.A.take(ball.pos.x,ball.pos.y,ball.pos.z,'hold');
  }
  rebuildLists();CAM.cut=true;
  return true;
}
function autoSubs(shooter=null,mandatoryOnly=false){
  const msgs=[],reserved=new Set(),pending=[];
  const since=S.subAt??=[-100,-100];
  function swap(out,inn){
    if(!inn || out===shooter || reserved.has(out) || reserved.has(inn) || !doSub(out,inn))return false;
    reserved.add(out);reserved.add(inn);
    since[out.team]=S.gameT;
    msgs.push([out,inn]);
    return true;
  }
  // Honor the user's actual choices before the coach looks for fresh
  // legs. Leave a queued shooter in line until the next legal stoppage.
  const plans=S.subQueue;
  for(const [o,i] of plans){
    if(!o.onCourt || i.onCourt || i.st.pf>=6)continue;
    if((mandatoryOnly && o.st.pf<6) || o===shooter || !i.A)pending.push([o,i]);
    else swap(o,i);
  }
  for(let t=0;t<2;t++){
    const club=roster[t],star=clubAI(t).star;
    const choose=(p,forced)=>club.filter(q=>!q.onCourt && q.A && !reserved.has(q) &&
        q.st.pf<6 && (forced || q.sta>.82))
      .sort((a,b)=>(b.role===p.role)-(a.role===p.role) || b.sta-a.sta)[0];
    // Disqualifications still apply in manual mode, including multiple
    // disqualifications at the same whistle.
    for(const p of teams[t].slice())if(p.st.pf>=6)swap(p,choose(p,true));
    if(mandatoryOnly || !t && !S.autoSub && !AUTO || plans.some(([o])=>o.team===t) ||
       S.gameT-since[t]<Math.min(20,S.qlen*.075))continue;
    // One voluntary change at a time. Five starters can hit the same
    // fatigue threshold on a single possession in a short quarter.
    const margin=p=>p.sta-(p.uid===star?.26:.42);
    const tired=teams[t].filter(p=>p!==shooter && margin(p)<=0)
      .sort((a,b)=>margin(a)-margin(b));
    if(tired.some(p=>swap(p,choose(p,false))))continue;
    for(const q of club.slice(0,5)){
      const ace=q.uid===star;
      if(q.onCourt || q.sta<(ace?.62:.92) || q.st.pf>=6)continue;
      const cur=teams[t].find(p=>p.role===q.role && club.indexOf(p)>=5 && (ace || p.sta<.7));
      if(cur && swap(cur,q))break;
    }
  }
  S.subQueue=pending.filter(([o,i])=>o.onCourt && !i.onCourt);
  if(!msgs.length)return;
  S.trap=S.lowMan=null;S.screen=[null,null];S.off=[null,null];
  msgs.slice(0,2).forEach(([o,i],k)=>pbpSub(o,i,k===0));
  const changes=msgs.filter(([o])=>o.team===myTeam());
  if(changes.length && !AUTO)say(changes.map(([o,i])=>'#'+i.num+' 上場　#'+o.num+' 退場').join('　'));
}

// ================= 暫停 =================
// 發球那隊的真人（單機就是玩家自己）；沒有真人回傳 null，照電腦的方式發
function ibSeats(t) {
  if (AUTO) return null; const L = []; if (ctrl && ctrl.team === t && (!LINK.host || t === 0)) L.push({ get p() { return ctrl; }, set p(v) { ctrl = v; }, inp, tell: say });
  for (const h of humans) if (h.p && h.p.team === t) L.push({ get p() { return h.p; }, set p(v) { h.p = v; }, inp: h.inp, tell: m => tellSeat(h, m) }); return L.length ? L : null;
}
// NBA 5 VI. The game and possession clocks survive a timeout.
function canUserTimeout(){
  if(S.timeouts[0]<=0 || S.pendingEnd)return false;
  if(S.phase==='live')return ball.state==='held' && ball.holder?.team===0;
  if(S.phase==='inbound')return !!S.ib && S.ib.step!=='passed';
  return S.phase==='dead' && S.next?.team!=null && !S.next.ft;
}
function canAdvance(t,n){
  if(S.quarter<4 || S.clock>120 || n?.team!==t || S.attack[t]*n.x>=0)return false;
  if(S.phase==='live'){
    const h=ball.holder;
    return h?.team===t && h.mayAdvance && !h.drib && !h.usedDrib;
  }
  return S.phase==='dead' || (S.phase==='inbound' && S.ib.step!=='passed');
}
function timeoutRestart(){
  if(S.phase==='live'){
    const p=(ball.holder||ball).pos;   // 球剛好在空中、沒人拿著時也要能暫停
    return {team:S.poss,kind:'side',x:clamp(p.x,-FT_X,FT_X),z:(p.z<0?-1:1)*(HZ+.45),
      keepClock:true,backTime:S.fc?0:S.bcT};
  }
  if(S.phase==='inbound' && S.ib){
    const {team,kind,spot}=S.ib;
    return {team,kind,x:spot.x,z:spot.z,keepClock:true,backTime:S.fc?0:S.bcT};
  }
  return S.next;
}
function frontRestart(n){
  const team=n.team;
  return {team,kind:'side',x:S.attack[team]*(HX-28*.3048),
    z:(n.z<0?-1:1)*(HZ+.45),keepClock:n.keepClock};
}
function limitTimeouts(){
  if(S.quarter!==4)return;
  const limit=S.clock<=180 && (S.qlen<720 || S.periodTO>=2) ? 2 : 4;
  for(let t=0;t<2;t++)if(S.timeouts[t]>limit)S.timeouts[t]=limit;
}
// In a full 12-minute period, use an existing whistle. A live
// baseline restart is never interrupted for a broadcast break.
function mandatoryTimeout(n){
  if(S.qlen!==720 || S.quarter>4 || S.clock<=0 || S.pendingEnd ||
     n==='end' || n?.live || S.periodTO>=2 || AUTO || linked())return -1;
  if(S.clock>(S.periodTO ? 179 : 419))return -1;
  const t=S.periodTO ? 1-S.firstTO : 0;
  return S.timeouts[t]>0?t:-1;
}
function callTimeout(team,mandatory=false){
  if(S.timeouts[team]<=0)return;
  if(!S.periodTO)S.firstTO=team;
  S.periodTO++;
  const resume=timeoutRestart();
  S.toAdvance=canAdvance(team,resume);
  S.toMandatory=mandatory;
  S.timeouts[team]--;
  limitTimeouts();
  sfx.whistle(); { const d = S.score[team] - S.score[1 - team], ok = () => S.phase === 'timeout'; cast(['to_t'], { team, pri: 6, ttl: 2.5, then: [chain(statLines(1), () => { talk(S.quarter >= 4 && Math.abs(d) <= 6 ? ['toclose', 'to'] : d <= -9 ? ['tolead', 'to'] : 'to', { pri: 5, ok, wait: 0.3, gap: 400 }) || cast(['kto'], { side: true, pri: 6, ttl: 1 }); })] }); }
  S.toResume = resume; S.rb = null; if (ball.holder) releaseBall(ball.holder, 'dead'); ball.state = 'dead'; ball.holder = null; S.phase = 'timeout'; S.runClock = false; for (const p of [...roster[0], ...roster[1]]) p.sta = Math.min(1, p.sta + 0.12);
  for (const t of [0, 1]) teams[t].forEach((p, i) => { const a = i / 5 * Math.PI * 2; p.huddle = V3((t === 0 ? -1 : 1) * 6.4 + Math.cos(a) * 0.95, 0, -(HZ + 0.6) + Math.sin(a) * 0.62); });
  S.toTeam = team; S.showT = AUTO ? 0 : TOS.lead; timeoutUI(true);
}
function updateHuddle(dt) {
  if (S.showT > 0) S.showT -= dt;
  for (const p of players) { if (!p.huddle) continue; const c = (p.team === 0 ? -1 : 1) * 6.4; walkTo(p, p.huddle.x, Math.abs(p.huddle.x - p.pos.x) > 2.8 ? Math.max(p.huddle.z, -4.8) : p.huddle.z, hyp(p.huddle.x - p.pos.x, p.huddle.z - p.pos.z) > 3 ? 4.3 : 2.2, Math.atan2(c - p.pos.x, -(HZ + 0.6) - p.pos.z)); p.A.look = null; p.A.setMode('rest'); stepActor(p, dt); }
}
addEventListener('pointerdown', e => { if (S.phase === 'timeout' && S.showT > 0 && !e.target.closest('#tos')) S.showT = 0; }, true);   // 點一下：跳過教練講話，直接看啦啦隊
// 暫停結束、轉播切回球場：兩隊已經站好等裁判遞球（發球的人在線外、控球後衛在前面接、其他人在自己的位置、防守的人各自顧著對位）。
// 原本十個人從板凳前圍圈的地方走過來，發球點在對面邊線時要等四秒多，裁判等不及就把球丟到場內
function setForInbound(n) {
  const t = n.team, s = S.attack[t], front = inFront(t, n.x), base = n.kind === 'baseline', th = teams[t][base ? 4 : 2], ix = Math.abs(n.x) > HX ? -Math.sign(n.x) : 0, iz = Math.abs(n.z) > HZ ? -Math.sign(n.z) : 0;
  const put = (p, x, z, fx, fz) => { p.fallen = false; p.action = null; if (p.A.an.act) p.A.an.endAct(); p.walkTo = null; p.jy = 0; setPos(p, x, z, Math.atan2(fx - x, fz - z)); };
  teams[t].forEach((p, i) => {
    let x, z; if (p === th) { x = n.x; z = n.z; }
    else if (i === 0) { x = clamp(n.x + ix * 4.2 + (ix ? 0 : front ? -s * 1.2 : s * 0.8), 1 - HX, HX - 1); z = clamp(n.z + iz * 4.0 + (iz ? 0 : (n.z > 0 ? 1.6 : -1.6)), 1 - HZ, HZ - 1); }
    else { const w = toWorld(t, SPOTS[i][0], SPOTS[i][1]); x = front ? w.x : lerp(w.x, n.x, 0.45); z = w.z; const dx = x - n.x, dz = z - n.z, d = hyp(dx, dz); if (d < 4) { x = clamp(n.x + dx / (d || 1) * 4, 1 - HX, HX - 1); z = clamp(n.z + dz / (d || 1) * 4, 1 - HZ, HZ - 1); } }
    put(p, x, z, p === th ? x + ix : n.x, p === th ? z + iz : n.z);
  });
  const bx = basketX(t); teams[1 - t].forEach((q, i) => { const m = teams[t][i], thr = m === th, dx = thr ? ix : bx - m.pos.x, dz = thr ? iz : -m.pos.z, d = hyp(dx, dz) || 1, r = thr ? 1.5 : 1.5; put(q, m.pos.x + dx / d * r, m.pos.z + dz / d * r, m.pos.x, m.pos.z); });
  settle('ready');
}
function endTimeout() { cast(['to_end'], { pri: 4, ttl: 1.5 }); $('subp').classList.remove('show'); timeoutUI(false); S.showT = 0; for (const p of [...roster[0], ...roster[1]]) p.huddle = null; extras.clear(); /* 啦啦隊和吉祥物直接回底線外：畫面切回球場時不能還在球員中間 */ const r=S.toAdvance && TOS.advance ? frontRestart(S.toResume) : S.toResume; S.toAdvance=false; autoSubs(r?.ft?r.shooter:null,!!r?.ft && (r.n>1 || r.keep)); S.toResume = null; if(r?.jump)startTipoff(false,0,true); else if (r && r.ft) startFT(r.shooter, r.n, r.keep); else if (r === 'end') endQuarter(); else { const n = { ...(r || { team: S.poss, kind: 'side', x: 0, z: -(HZ + 0.45) }), live: false, cut: true }; setForInbound(n); startInbound(n); } }
let subSel = null;
function openSubPanel() { const el = $('subp'); el.classList.add('show'); $('subTitle').textContent = '陣容與換人'; $('subGo').textContent = '關閉'; subSel = null; renderSubPanel(); }   // 從暫停選單看能力和換人；比賽叫暫停時用角落的小背號（08b_timeout.js）
function renderSubPanel() {
  const row = (p, onC) => { const queued = S.subQueue.some(([o, i]) => o === p || i === p), pct = Math.round(p.sta * 100); return `<button class="pl${subSel === p ? ' sel' : ''}${queued ? ' q' : ''}${p.st.pf >= 6 ? ' out' : ''}" data-n="${p.num}" data-c="${onC ? 1 : 0}"><b>#${p.num}</b> ${p.name} <span class="ps2">${POS_NAMES[p.role]}</span> <em class="arch">${p.arch}</em> <span class="bar"><i style="width:${pct}%;background:${pct > 60 ? '#5dd36b' : pct > 40 ? '#f2c14e' : '#ff5a4a'}"></i></span> <small>${p.st.pts}分 ${p.st.pf}犯</small><i class="rt">${topRatings(p)}</i></button>`; };
  $('subCourt').innerHTML = teams[0].map(p => row(p, true)).join(''); $('subBench').innerHTML = roster[0].filter(p => !p.onCourt).map(p => row(p, false)).join(''); $('autoSub').textContent = '電腦自動換人：' + (S.autoSub ? '開' : '關'); $('subQ').textContent = S.subQueue.length ? '待換：' + S.subQueue.map(([o, i]) => `#${i.num}↔#${o.num}`).join('　') + '（下次可換人時生效）' : '先點場上球員，再點板凳球員';
}
$('subp').addEventListener('click', e => { const b = e.target.closest('.pl'); if (!b) return; const p = roster[0].find(q => q.num === +b.dataset.n); if (p.st.pf >= 6) return; if (b.dataset.c === '1') subSel = subSel === p ? null : p; else if (subSel) { S.subQueue = S.subQueue.filter(([o, i]) => o !== subSel && i !== p); S.subQueue.push([subSel, p]); subSel = null; } renderSubPanel(); });
$('autoSub').addEventListener('click', () => { S.autoSub = !S.autoSub; renderSubPanel(); });
$('subGo').addEventListener('click', () => { if (S.phase === 'timeout') endTimeout(); else { $('subp').classList.remove('show'); if (S.paused) togglePause(); } });

// ================= 節次 =================
function placeTeams() { S.rb = null; for (const p of players) { if (p.A && p.A.an.act) p.A.an.endAct(); if (p.A) { p.A.drop(); p.A.reach[0] = p.A.reach[1] = null; p.A.an.pin = null; p.A.an.ov = null; } p.vel.set(0, 0, 0); p.jy = 0; p.action = null; p.fallen = false; p.mv = null; p.biteT = p.breakT = 0; p.slowT = 0; p.ftSpot = null; p.drib = false; p.usedDrib = false; p.queue = null; p.appr = null; p.post = null; p.moveOn = 0; } }
// Sample the same referee pose the camera shows. The game loop updates
// the official after the centres, especially noticeable at 30 Hz.
function holdToss(){
  referee.A.inHand(1,_ph);
  ball.pos.set(_ph[0],_ph[1],_ph[2]);
}
function startTipoff(ot,retoss=0,mid=false) {
  if(mid){
    S.next=null;S.prs=null;S.screen=[null,null];S.back=null;
    ball.rimTouched=false;ball.shotRec=null;ball.hRec=null;
    for(const p of players){
      p.noGrabT=0;p.follow=p.oop=p.cut=p.sh=null;
      p.contestT=p.rimT=0;
    }
  }
  if(!retoss)WD.t=0;
  ball.poke=null;
  // No team controls the toss, including the opening of overtime.
  S.ib=null;S.runClock=false;
  S.phase='tipoff';S.timer=0;S.poss=-1;S.fc=false;S.shotClock=24;hudT=0;
  placeTeams();
  // 其他八個人圍在中圈（半徑 1.83 m）外面，兩隊交錯站、壓低重心等球；跳球的兩個人側身，右肩（撥球的手）靠中線
  const ring = [[2.16, 0.14], [2.14, 0.74], [2.16, -1.84], [2.7, -0.84]]; // 靠鏡頭的正前方留空，看得到跳球的人
  for (const p of players) {
    const side = -S.attack[p.team]; p.tipYaw = null; if (p.idx === 4) { setPos(p, side * 0.52, 0, 0); p.facing = p.tipYaw = Math.atan2(-side, 0) + 1.1; } else { const [r, a] = ring[p.idx], th = a + (side < 0 ? Math.PI : 0); setPos(p, Math.cos(th) * r, Math.sin(th) * r, 0); p.facing = Math.atan2(-p.pos.x, -p.pos.z); }
    p.A.an.place(p.pos.x, p.pos.z, p.facing);
  }
  settle('low'); for (const t of teams) { const c = t[4], q = act(c, 'tipset', 'fTip', { from: 6 + Math.random() * 60 | 0, rate: 0.9 }); q.lp = [q.c.s + 6, q.c.s + 90]; q.hold2 = 99; c.A.an.root.x = c.pos.x; c.A.an.root.z = c.pos.z; }
  ball.missed=false;ball.shot=ball.pass=null;
  ball.state = 'toss'; ball.holder = null; ball.pos.set(0, 1.35, -0.62); ball.vel.set(0, 0, 0); S.tip = { retoss, mid, since:LINK.host?performance.now():0, auto:LINK.vs && retoss>=2, tossed: false, res: false, aiJump: [rand(.30, .42), rand(.28, .45)] };
  if(referee.A){
    amb(referee,null);
    setPos(referee,.3,-.82,-.279);
    seq(referee,'rToss',{start:8,sync:true,hold:{f:db.by.rToss.s+9,r:.02}});
    // The intro can return immediately without another simulation step.
    // Bake frame 8 here, before the first render or network snapshot.
    const A=referee.A;
    A.drop();
    A.reach[0]=A.reach[1]=null;
    // Playing the toss has already consumed the animator's fresh
    // flag. Discard the old arm pose too (previous possession/game).
    A.update(1e-6,false,true);
    holdToss();
  }
  ctrl=teams[0][4];
  // At the start of a match or overtime, each human side needs a
  // jumper. Nobody outside the circle should drive the other centre.
  if(humans.length){
    const away=humans.find(s=>s.team===1),jumper=teams[1][4];
    if(away && away.p!==jumper){
      const old=seatOf(jumper);
      if(old)old.p=away.p;
      away.p=jumper;
    }
    for(const h of humans)if(h.p===ctrl || !h.p?.onCourt || h.team!==h.p.team)seatPick(h);
  }
  // Let both players retry an untouched toss. After two misses the
  // centres contest it automatically, before the dead-ball watchdog.
  if(S.tip.auto){
    const note='雙方都沒碰到球，這次由電腦代跳';
    say(note);
    for(const h of humans)tellSeat(h,note);
  }
  if(!mid)cast(['tip'], { pri: 7, ttl: 2, flush: true });
  document.body.classList.toggle('tiphint',!S.tip.auto);
}
function updateTipoff(dt) {
  if(S.tip.retry){startTipoff(S.quarter>4,S.tip.retoss+1,S.tip.mid);return}
  S.timer += dt; const tip = S.tip; const RA = referee.A, tf = RA && RA.an.act && RA.an.act.name === 'rToss' ? RA.an.f - RA.an.act.c.s : -1; if (tf >= 0 && S.timer > 0.5 && RA.an.act.hold) RA.an.act.hold = null;
  if (!tip.tossed && (tf >= 50 || S.timer > 2.2)) { tip.tossed = true; if (S.quarter === 1 && !tip.mid) cast(['tipgo'], { pri: 4, ttl: 1 }); const T = 1.05, y = ball.pos.y; ball.vel.set(-ball.pos.x / T, Math.sqrt(2 * G * Math.max(0.6, 3.95 - y)), -ball.pos.z / T); }
  if(!tip.tossed)return;
  // The referee's wind-up can span different numbers of samples.
  // Everyone reacts to the actual release, including the CPU.
  tip.releaseT??=S.timer;
  for(let t=0;t<2;t++){
    const c=teams[t][4];
    if(isUser(c) && !tip.auto){
      const seat=c===ctrl?null:seatOf(c);
      if((seat?seat.inp:inp).b1Down && tipOk(c)){
        // LINK.rt is the time of the pose the visitor actually saw.
        // Trim only the preparation. Keep at least five frames before
        // takeoff and never change the flight, reach or contact test.
        const lead=seat?.jumpAt==null ? 0 : clamp((performance.now()-seat.jumpAt)*.033,0,5);
        tipJump(c,lead);
      }
    }else if(S.timer-tip.releaseT>tip.aiJump[t] && tipOk(c) && !tip['j'+t]){
      tip['j'+t]=1;
      tipJump(c);
    }
  }
}
// The toss is still neutral until a raised hand actually touches the
// descending ball. Check the same four flight samples as the rim. With
// two contacts in one sample, take the upper boundary of the two
// hands. Even a coarse tick then shows the ball at the first touch.
function tapToss() {
  const tip=S.tip,b=ball.pos;
  if(!tip?.tossed || tip.res || ball.vel.y>=0 || b.y>3.85)return false;
  let win=-1,top=-Infinity;
  for(let t=0;t<2;t++){
    const c=teams[t][4];
    if(!c.tipped || !airborne(c))continue;
    const y=c.A.tipHeight(b);
    // A late hand moving across the axis above a missed toss never
    // touched it. Require contact at the current height too.
    if(y>=b.y && y>top && c.A.handContact(1,_th[1],null,b)<=BALL_R){
      win=t;top=y;
    }
  }
  if(win<0){
    // Neither jumper touched it. Never award a tip by height or luck.
    if(b.y<2.26)tip.retry=true;
    return false;
  }
  b.y=top;
  tip.fold=[0,0];
  const mate=tipOutlet(win),x=mate.pos.x-b.x,z=mate.pos.z-b.z;
  const d=hyp(x,z)||1,T=clamp(.34+.055*d,.418,.53),rate=(d-.46)/(d*T);
  tip.res=true;tip.win=win;tip.to=mate.idx;
  tip.x=mate.pos.x;tip.z=mate.pos.z;tip.until=T+.08;
  ball.state='loose';ball.freeT=0;ball.lastTeam=win;
  ball.vel.set(x*rate,(1.48*mate.scale-b.y)/T+.5*G*T,z*rate);
  S.phase='live';S.poss=-1;S.shotClock=24;
  document.body.classList.remove('tiphint');
  sfx.poke(b,camera);sfx.cheer(.4);
  for(const t of teams){
    const c=t[4];
    c.noGrabT=1.6;
    if(c.action==='tipset')c.A.an.endAct();
  }
  return true;
}
// Tap back to a guard with space to receive. A fixed, lofted ball
// towards the wing used to give the opposite forward a running catch
// well before it got there. The tap remains a contestable loose ball.
function tipOutlet(team){
  const b=ball.pos;
  let best=-Infinity,mate;
  for(const p of teams[team]){
    if(p.idx===4)continue;
    const x=p.pos.x-b.x,z=p.pos.z-b.z,d=hyp(x,z)||1;
    let lane=3;
    for(const q of teams[1-team]){
      if(q.idx===4)continue;
      const dx=q.pos.x-b.x,dz=q.pos.z-b.z,t=clamp((dx*x+dz*z)/(d*d),.32,1);
      lane=Math.min(lane,hyp(dx-t*x,dz-t*z));
    }
    const score=lane-.5*S.attack[team]*x/d-.22*d;
    if(score>best){best=score;mate=p}
  }
  return mate;
}
const tipOk = c => !!c.A && !airborne(c) && (!c.action || c.action === 'tipset');
function tipJump(c,lead=0) { const n = c.team ? 'gt2' : 'gt1', off = db.by[n].i.off; act(c, 'block', n, { from: isUser(c) && !S.tip.auto ? off - 10 + lead : off - 12, key: 'apex', tgt: { x: Math.sign(c.pos.x) * 0.47, z: 0, yaw: Math.atan2(-c.pos.x, 0) + 1.12 }, gain: 1.6, hs: clamp(c.A.an.hopFor(n, 'apex', 3.2 - c.reach, 1.1), 0.9, 2), rate: 1.1, on: k => { if (k === 'land') { c.landT = 0.2; c.A.hands = null; } } }); c.act.ws = c.act.ev.off - 2; c.tipped = true; c.reachBall = 1; c.A.hands = ['relax', 'open']; } // 右手撥球，左手壓低或收在肚子前
function startQuarter() {
  stage.clearRibbon();
  S.hornQuarter=0;
  rally.reset();
  S.periodTO=0;
  if(S.quarter>=5)S.timeouts=[2,2];
  else if(S.quarter===4){
    S.clock=S.qlen;
    limitTimeouts();
  }
  placeTeams(); S.teamFouls = [0, 0]; S.lateFouls = [0, 0]; S.pendingEnd = false; autoSubs(); if (S.quarter >= 5) { S.clock = Math.max(60, Math.round(S.qlen * 5 / 12)); startTipoff(true); cast(['ot'], { pri: 7.5, ttl: 2 }); return; }
  const team = S.quarter === 4 ? 1 - S.arrow : S.arrow; for (const p of players) { const dir = S.attack[p.team], sp = SPOTS[p.idx], w = toWorld(p.team, sp[0], sp[1]); setPos(p, p.team === team ? w.x * 0.3 : -dir * (3 + p.idx * 1.2), p.team === team ? w.z : (p.idx - 2) * 2.3, p.team === team ? Math.atan2(dir, 0) : Math.atan2(-dir, 0)); }
  // 發底線球的長人直接站在線外、接球的控球後衛站在前面幾公尺：原本五個人都從中線附近開始，發球的人要走十八公尺，裁判等不及就把球丟到場內給他
  { const dir = S.attack[team]; setPos(teams[team][4], -dir * (HX + 0.42), 1.9, Math.atan2(dir, 0)); setPos(teams[team][0], -dir * (HX - 4.4), 3.1, Math.atan2(-dir, -0.4)); }
  extras.clear(); settle('ready'); S.clock = S.qlen; { const q = S.quarter; if (!(TK.d = null, talk('pq' + q, { pri: 3, gap: 60, wait: 0.2 }))) cast(['q' + q], { pri: 7, ttl: 2, flush: true }); } startInbound({ team, kind: 'baseline', x: -S.attack[team] * (HX + 0.45), z: 1.9, cut: true });
}
function endQuarter() {
  ball.poke=null;
  periodHorn(S,sfx); S.pendingEnd = false; S.pendingFT = null; S.phase = 'break'; scoutSave(); if (ball.holder) releaseBall(ball.holder, 'dead'); ball.state = 'dead'; ball.holder = null; ball.shot = null; const q = S.quarter, over = q >= 4 && S.score[0] !== S.score[1]; if (over) {
    scoutSave(); S.phase = 'over'; const win = S.score[0] > S.score[1]; faceEvent('end', null, { win: win ? 0 : 1 }); $('brkTitle').textContent = win ? '勝利！' : '比賽結束'; $('brkBtn').textContent = '再來一場'; for (const p of teams[win ? 0 : 1]) emote(p, pick(['fist', 'clap', 'arms']), rand(0, 1.5));
    if (S.mode === 'series') { const sr = S.series; sr.wins[win ? 0 : 1]++; const done = sr.wins[0] >= 4 || sr.wins[1] >= 4; $('brkTitle').textContent = done ? (sr.wins[0] >= 4 ? '🏆 總冠軍！' : '系列賽落敗') : `第 ${sr.game} 戰${win ? '勝利' : '落敗'}`; $('brkBtn').textContent = done ? '開始新的系列賽' : `第 ${sr.game + 1} 戰`; S.seriesTxt = `　系列賽 ${TEAM_INFO[0].name} ${sr.wins[0]}:${sr.wins[1]} ${TEAM_INFO[1].name}`; if (done) S.series = { wins: [0, 0], game: 1 }; else sr.game++; store.set('series', S.series); }
    sfx.cheer(win ? 1 : 0.3); stage.cheer(win ? 1 : 0.3);
  } else { $('brkTitle').textContent = q === 2 ? '中場休息' : (q >= 4 ? '平手！進入延長賽' : QNAME(q) + '結束'); $('brkBtn').textContent = '繼續'; }
  $('brkSub').textContent = `${TEAM_INFO[0].name} ${S.score[0]} : ${S.score[1]} ${TEAM_INFO[1].name}` + (q === 2 && !over ? '　下半場交換場地' : '') + (over && S.seriesTxt ? S.seriesTxt : ''); S.seriesTxt = '';
  if (over) { const all = [...roster[0], ...roster[1]].filter(p => p.st.sec > 0), gs = p => p.st.pts + p.st.reb * 1.2 + p.st.ast * 1.5 + (p.st.stl + p.st.blk) * 2 - p.st.tov + (p.team === (S.score[0] > S.score[1] ? 0 : 1) ? 4 : 0), mvp = S.mvp = all.sort((a, b) => gs(b) - gs(a))[0]; if (mvp) $('brkSub').textContent += `\n全場最佳：${TEAM_INFO[mvp.team].name} #${mvp.num} ${mvp.name}　${mvp.st.pts} 分 ${mvp.st.reb} 籃板 ${mvp.st.ast} 助攻`; }
  pbpBreak(); boxTab = 0; renderBox(); if (over) setTimeout(() => $('brk').classList.add('show'), AUTO ? 0 : 1800); else if (AUTO || MANUAL || !VO.side.length) showBreak(); else S.brkT = 6.5; for (const p of [...roster[0], ...roster[1]]) p.sta = Math.min(1, p.sta + (q === 2 ? 0.5 : 0.2));
}
