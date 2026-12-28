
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
    S.score[team] += 1; faceEvent('ft', sh.shooter, { made: true, team, shot:sh }); S.stats[team].ftm++; sh.shooter.st.ftm++; sh.shooter.st.pts++; PB.shot = null; ftCall(true); sfx.cheer(team === 0 ? 0.5 : 0.15); if (S.phase === 'ft') { S.ft.made = true; ball.state = 'dead'; showGoal(s, 1, sh); return; }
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
  ball.state = 'dead'; ball.shot = null; ball.missed = false; S.poss = 1 - team; S.lastScoreSide = s; S.phase = 'dead'; S.timer = S.highlight ? 1.7 : 0.75; S.runClock = !(S.quarter >= 4 && S.clock <= S.qlen / 6);
  if (crossed) showGoal(s, pts, sh);
  if (andOne) { S.next = { ft: true, shooter, n: 1 }; S.pendingFT = null; S.timer = 1.8; } else if (S.pendingEnd) { S.next = 'end'; S.timer = 1.8; } else S.next = { team: 1 - team, kind: 'baseline', x: s * (HX + 0.5), z: 1.9, live: true };
}
function outOfBounds(x, z, lastTeam) {
  sfx.whistle(); const team = 1 - lastTeam; PB.shot = null; pbpOut(team, !!(ball.pass && ball.pass.from && ball.pass.from.team === lastTeam)); refSignal('out', { dir: S.attack[team] }); if (ball.holder) { S.stats[lastTeam].tov++; ball.holder.st.tov++; } let ix, iz;
  if (Math.abs(x) > HX && Math.abs(z) < HZ) { ix = Math.sign(x) * (HX + 0.45); iz = Math.abs(z) < 1.4 ? 1.9 * (z < 0 ? -1 : 1) : clamp(z, -HZ + 0.5, HZ - 0.5); } else { iz = Math.sign(z) * (HZ + 0.45); ix = clamp(x, -12.5, 12.5); } deadBall({ team, kind: 'side', x: ix, z: iz, keepClock: team === S.poss }, 1.2);
}
function deadBall(next, t) {
  S.runClock = false; S.phase = 'dead'; S.timer = t; S.next = next; if (!next.ft && next !== 'end') S.poss = next.team; if (ball.holder && (downed(ball.holder) || airborne(ball.holder))) { const h = ball.holder; releaseBall(h, 'dead'); ball.vel.set(h.vel.x * 0.4, 0, h.vel.z * 0.4); } rbStart(next);
  if (ball.holder) { const h = ball.holder; if (h.A.an.act && h.jy < 0.05 && ['shoot', 'ftshoot', 'pass', 'move', 'layup', 'fake', 'jab'].includes(h.action)) h.A.an.endAct(); if (S.rb) { h.drib = false; h.usedDrib = true; h.passTo = null; if (h.action === 'pass') h.action = null; if (h.A.bl.on) h.A.bl.m = 'hold'; ball.vel.set(0, 0, 0); } else { releaseBall(h, 'dead'); ball.vel.set(h.vel.x * 0.4, 0, h.vel.z * 0.4); } } if (!ball.holder) { ball.vel.y = Math.min(0, ball.vel.y); ball.state = 'dead'; } ball.shot = null; ball.pass = null; for (const p of players) { if (p.action === 'move') p.action = null; p.queue = null; p.appr = null; p.moveOn = 0; p.mv = null; p.sbk = null; p.post = null; p.oop = null; p.biteT = p.breakT = 0; }
}
function startInbound(n) {
  if (S.rb && S.rb.ft) rbShift(n); if (!n.live && !S.rb) rbReady(n, n.cut); S.phase = 'inbound'; const tm = teams[n.team]; let thrower; if (n.kind === 'baseline') { const gx = n.live ? ball.pos.x : n.x, gz = n.live ? ball.pos.z : n.z, cost = p => (p.role >= 3 ? 0 : 3) + hyp(p.pos.x - gx, p.pos.z - gz); thrower = tm.slice().sort((a, b) => cost(a) - cost(b))[0]; }   /* 進球後：離球近的去撿；裁判遞球的：離發球點近的去發 */ else { let bd = 1e9; for (const p of tm) { const d = hyp(p.pos.x - n.x, p.pos.z - n.z); if (d < bd && p.idx !== 0) { bd = d; thrower = p; } } } if (!thrower) thrower = tm[tm.length > 1 ? 1 : 0];
  const receiver = thrower.idx === 0 ? tm[1] : tm[0], spot = V3(n.x, 0, n.z), inward = V3(-Math.sign(n.x) * (Math.abs(n.x) > HX ? 1 : 0), 0, -Math.sign(n.z) * (Math.abs(n.z) > HZ ? 1 : 0)).normalize(); if (!S.rb) { ball.state = 'dead'; ball.holder = null; } ball.shot = null;
  if (!n.live && !S.rb) { ball.vel.set(0, 0, 0); ball.pos.set(n.x + inward.x * 0.1, BALL_R, n.z + inward.z * 0.1); CAM.cut = true; }
  S.ib = { thrower, receiver, spot, inward, t: 0, step: S.rb ? 'ref' : 'fetch', kind: n.kind, team: n.team }; const keep = n.keepClock && S.poss === n.team; if (S.poss !== n.team || !keep) S.shotClock = n.keepClock ? Math.max(S.shotClock, 14) : 24;
  S.poss = n.team; S.fc = false; S.bcT = 0; S.ibFront = inFront(n.team, n.x); if (S.ibFront) S.fc = true; if (n.team === 0 && Math.random() < (S.clutch ? 0.4 : 0.12)) sfx.goTeam(); if (humans.length) followBall(receiver, true, null); else if (n.team === 0) ctrl = receiver; else ctrl = guardOf(receiver);
}
function updateInbound(dt) {
  const ib = S.ib; ib.t += dt; const th = ib.thrower;
  if (ib.step === 'ref') { if (!S.rb && ib.step === 'ref') { ib.step = 'fetch'; ib.t = 0; } }
  else if (ib.step === 'fetch') {
    const d = hyp(th.pos.x - ball.pos.x, th.pos.z - ball.pos.z); if (!th.action && ball.pos.y < 1.3 && d < 1.5 && ib.t > 0.15) startPickup(th, true); if (th.action === 'pickup' && th.act && th.A.an.f >= th.act.ev.grab - 0.3) ibTake(th); else if (ib.t > 5 && !th.action) { ball.pos.set(th.pos.x + Math.sin(th.facing) * 0.35, 0.9, th.pos.z + Math.cos(th.facing) * 0.35); ibTake(th); } else if (d < 0.9 && ball.pos.y > 0.55 && ball.pos.y < 1.8 && !th.action && handsOn(th, ib.nb = (ib.nb || 0) + dt)) ibTake(th);
  } else if (ib.step === 'wait' && ib.t > 5) { sfx.whistle(); pbpViolation('發球 5 秒'); S.stats[ib.team].tov++; ib.thrower.st.tov++; releaseBall(th, 'dead'); S.ib = null; deadBall({ team: 1 - ib.team, kind: ib.kind, x: ib.spot.x, z: ib.spot.z }, 1.3); return; }
  else if (ib.step === 'wait') {
    if (th.action) { ib.t = Math.min(ib.t, 0.1); return; } const at = hyp(th.pos.x - ib.spot.x, th.pos.z - ib.spot.z) < 0.55; if (!at && !ib.at && ib.t < 4) { ib.w = (ib.w || 0) + dt; if (ib.w < 4) ib.t = 0.05; return; } ib.at = true;
    const seats = ibSeats(ib.team);
    if (seats) {   // 這隊有真人：由真人決定傳給誰（按手掌傳給自己操作的人、或點隊友）
      if (!ib.hinted) { ib.hinted = true; if (ib.team === 0 && PB.ibn++ < 2) cast(['ibhint'], { pri: 3, ttl: 1.5 }); else for (const h of seats) h.tell('由你這隊發球：按「手掌」或直接點隊友（5 秒內）'); }
      for (const h of seats) if (h.p === th) h.p = seats.some(k => k.p === ib.receiver) ? teams[ib.team].find(q => q !== th && !seats.some(k => k.p === q)) || h.p : ib.receiver;
      const go = seats.find(h => h.inp.b2Down); if (go || ib.tapTo) { let to = ib.tapTo || go.p; if (to === th) to = ib.receiver; if (to === th) return; ib.receiver = to; ibPass(th, to); if (!seats.some(h => h.p === to)) { const h = ib.tapBy && seats.find(k => k.p === ib.tapBy) || go || seats[0]; h.p = to; } }
    }
    else if (ib.t > 0.7) { const pl = ibPlan(); if (pl) { const q = ibRead(th, ib.t); if (q) { ib.receiver = q; ibPass(th, q); return; } if (ib.t < 3.6) return; } const rec = ib.receiver, open = nearestOpp(rec)[1]; if (open > 0.8 || ib.t > 2.2) ibPass(th, rec); }
  } else if (ib.step === 'passed') { if (ball.state === 'held' && ball.holder === th && !th.action && !th.queue && ib.t > 0.5) { ib.step = 'wait'; ib.t = 0.4; ib.at = true; } else if ((ball.state === 'loose' && ib.t > 2.0) || (ball.state === 'held' && ball.holder !== th)) { S.phase = 'live'; S.ib = null; } }
}
function ibTake(th) { const ib = S.ib; ball.state = 'held'; ball.holder = th; ball.lastTeam = th.team; ball.shot = null; th.drib = false; th.usedDrib = true; th.A.take(ball.pos.x, ball.pos.y, ball.pos.z, th.act && th.act.c.b != null ? 'act' : 'hold'); ib.step = 'wait'; ib.t = 0; ib.w = 0; }
function ibPass(th, to) { th.usedDrib = false; doPass(th, to, 10); S.ib.step = 'passed'; S.ib.t = 0; th.noGrabT = 0.8; }

// ================= 換人與體力 =================
// Fixed, read-only seat locations shared by substitutions and bench poses.
const seats=[-1,1].map(side=>Array.from({length:8},(_,i)=>V3(side*(4.2+i*.78),0,-(HZ+2.25))));
const CHAIRS=t=>seats[t];
function benchSeat(p) { const used = new Set(roster[p.team].filter(q => !q.onCourt && q !== p).map(q => q.chair)), chairs = CHAIRS(p.team); for (let i = 0; i < chairs.length; i++) if (!used.has(i)) { p.chair = i; return chairs[i]; } p.chair = 0; return chairs[0]; }
// A scene cut skips the usual unseat blend. Clear its weights too, or
// leanOn / foldArms can override the very first pass reception after a swap.
// Live subs instead walk out of the pose via amb(p, null).
function clearBenchPose(p) {
  p.amb = p.benchLook = null;
  if (!p.A) return;
  p.A.seat = p.A.fold = p.A.hands = null;
  p.A.sl = p.A.fw = 0;
}
function doSub(out, inn) {
  if (!out.onCourt || inn.onCourt || inn.st.pf >= 6 || !inn.A) return false; inn.onCourt = true; inn.idx = out.idx; inn.chair = -1; inn.walkTo = null; amb(inn, null); inn.benchLook = null; inn.action = null; inn.cheerT = 0;
  out.onCourt = false; out.idx = -1; if (out.A && out.A.an.act) out.A.an.endAct(); out.action = null; out.walkTo = benchSeat(out); if (ctrl === out) ctrl = inn; for (const k of humans) if (k.p === out) k.p = inn; if (ball.holder === out) { ball.holder = inn; out.A.drop(); inn.A.take(inn.pos.x, 1, inn.pos.z, 'hold'); } rebuildLists(); return true;
}
function autoSubs() {
  const msgs = [];
  for (let t = 0; t < 2; t++) { if (t === 0 && !S.autoSub && !AUTO) continue;
    for (const p of teams[t].slice()) { if (S.ft && S.ft.shooter === p) continue; const fouledOut = p.st.pf >= 6; if (!fouledOut && p.sta > 0.42) continue; const cands = roster[t].filter(q => !q.onCourt && q.A && q.st.pf < 6 && (fouledOut || q.sta > 0.82)).sort((a, b) => (b.role === p.role) - (a.role === p.role) || b.sta - a.sta); if (cands[0] && doSub(p, cands[0])) msgs.push([p, cands[0]]); }
    for (const q of roster[t]) { if (q.onCourt || roster[t].indexOf(q) >= 5 || q.sta < 0.92 || q.st.pf >= 6) continue; const cur = teams[t].find(p => p.role === q.role && roster[t].indexOf(p) >= 5 && p.sta < 0.7); if (cur && !(S.ft && S.ft.shooter === cur) && doSub(cur, q)) msgs.push([cur, q]); } }
  for (const [o, i] of S.subQueue) if (doSub(o, i)) msgs.push([o, i]); S.subQueue = []; msgs.slice(0, 2).forEach(([o, i], k) => pbpSub(o, i, k === 0));
}

// ================= 暫停 =================
// 發球那隊的真人（單機就是玩家自己）；沒有真人回傳 null，照電腦的方式發
function ibSeats(t) {
  if (AUTO) return null; const L = []; if (ctrl && ctrl.team === t && (!LINK.host || t === 0)) L.push({ get p() { return ctrl; }, set p(v) { ctrl = v; }, inp, tell: say });
  for (const h of humans) if (h.p && h.p.team === t) L.push({ get p() { return h.p; }, set p(v) { h.p = v; }, inp: h.inp, tell: m => tellSeat(h, m) }); return L.length ? L : null;
}
function canUserTimeout() { if (S.timeouts[0] <= 0 || !['live', 'dead', 'inbound'].includes(S.phase)) return false; if (S.phase === 'dead' && (S.next === 'end' || (S.next && S.next.ft))) return false; if (S.phase === 'live') return ball.state === 'held' && ball.holder.team === 0; return true; }
function callTimeout(team) {
  S.timeouts[team]--; sfx.whistle(); { const d = S.score[team] - S.score[1 - team], ok = () => S.phase === 'timeout'; cast(['to_t'], { team, pri: 6, ttl: 2.5, then: [chain(statLines(1), () => { talk(S.quarter >= 4 && Math.abs(d) <= 6 ? ['toclose', 'to'] : d <= -9 ? ['tolead', 'to'] : 'to', { pri: 5, ok, wait: 0.3, gap: 400 }) || cast(['kto'], { side: true, pri: 6, ttl: 1 }); })] }); } let resume;
  if (S.phase === 'live') { const bp = ball.holder.pos; resume = { team: 0, kind: 'side', x: clamp(bp.x, -12, 12), z: (bp.z < 0 ? -1 : 1) * (HZ + 0.45), keepClock: true }; } else if (S.phase === 'inbound' && S.ib) resume = { team: S.ib.team, kind: S.ib.kind, x: S.ib.spot.x, z: S.ib.spot.z, keepClock: true }; else resume = S.next;
  S.toResume = resume; S.rb = null; if (ball.holder) releaseBall(ball.holder, 'dead'); ball.state = 'dead'; ball.holder = null; S.phase = 'timeout'; S.runClock = false; for (const p of [...roster[0], ...roster[1]]) p.sta = Math.min(1, p.sta + 0.12);
  for (const t of [0, 1]) teams[t].forEach((p, i) => { const a = i / 5 * Math.PI * 2; p.huddle = V3((t === 0 ? -1 : 1) * 6.4 + Math.cos(a) * 0.95, 0, -(HZ + 0.6) + Math.sin(a) * 0.62); });
  S.toTeam = team; S.showB = VO.side.length ? 4.6 : 0; S.showT = AUTO ? 0 : 6.6 + S.showB; document.body.classList.toggle('tshow', S.showT > 0); if (S.showT <= 0) openSubPanel(true);
}
function updateHuddle(dt) {
  if (S.showT > 0) { S.showT -= dt; if (S.showT <= 0) { openSubPanel(true); document.body.classList.remove('tshow'); } }
  for (const p of players) { if (!p.huddle) continue; const c = (p.team === 0 ? -1 : 1) * 6.4; walkTo(p, p.huddle.x, Math.abs(p.huddle.x - p.pos.x) > 2.8 ? Math.max(p.huddle.z, -4.8) : p.huddle.z, hyp(p.huddle.x - p.pos.x, p.huddle.z - p.pos.z) > 3 ? 4.3 : 2.2, Math.atan2(c - p.pos.x, -(HZ + 0.6) - p.pos.z)); p.A.look = null; p.A.setMode('rest'); stepActor(p, dt); }
}
addEventListener('pointerdown', () => { if (S.phase === 'timeout' && S.showT > 0) { S.showT = 0; openSubPanel(true); document.body.classList.remove('tshow'); } }, true);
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
function endTimeout() { cast(['to_end'], { pri: 4, ttl: 1.5 }); $('subp').classList.remove('show'); S.showT = 0; for (const p of [...roster[0], ...roster[1]]) p.huddle = null; extras.clear(); /* 啦啦隊和吉祥物直接回底線外：畫面切回球場時不能還在球員中間 */ autoSubs(); const r = S.toResume; S.toResume = null; if (r && r.ft) startFT(r.shooter, r.n, r.keep); else if (r === 'end') endQuarter(); else { const n = { ...(r || { team: S.poss, kind: 'side', x: 0, z: -(HZ + 0.45) }), live: false, cut: true }; setForInbound(n); startInbound(n); } }
let subSel = null;
function openSubPanel(isTO) { const el = $('subp'); el.classList.add('show'); $('subTitle').textContent = isTO ? `暫停　剩 ${S.timeouts[0]} 次` : '陣容與換人'; $('subGo').textContent = isTO ? '回到比賽' : '關閉'; subSel = null; renderSubPanel(); }
function renderSubPanel() {
  const row = (p, onC) => { const queued = S.subQueue.some(([o, i]) => o === p || i === p), pct = Math.round(p.sta * 100); return `<button class="pl${subSel === p ? ' sel' : ''}${queued ? ' q' : ''}${p.st.pf >= 6 ? ' out' : ''}" data-n="${p.num}" data-c="${onC ? 1 : 0}"><b>#${p.num}</b> ${p.name} <span class="ps2">${POS_NAMES[p.role]}</span> <em class="arch">${p.arch}</em> <span class="bar"><i style="width:${pct}%;background:${pct > 60 ? '#5dd36b' : pct > 40 ? '#f2c14e' : '#ff5a4a'}"></i></span> <small>${p.st.pts}分 ${p.st.pf}犯</small><i class="rt">${topRatings(p)}</i></button>`; };
  $('subCourt').innerHTML = teams[0].map(p => row(p, true)).join(''); $('subBench').innerHTML = roster[0].filter(p => !p.onCourt).map(p => row(p, false)).join(''); $('autoSub').textContent = '電腦自動換人：' + (S.autoSub ? '開' : '關'); $('subQ').textContent = S.subQueue.length ? '待換：' + S.subQueue.map(([o, i]) => `#${i.num}↔#${o.num}`).join('　') + '（下一次死球生效）' : '先點場上球員，再點板凳球員';
}
$('subp').addEventListener('click', e => { const b = e.target.closest('.pl'); if (!b) return; const p = roster[0].find(q => q.num === +b.dataset.n); if (p.st.pf >= 6) return; if (b.dataset.c === '1') subSel = subSel === p ? null : p; else if (subSel) { S.subQueue = S.subQueue.filter(([o, i]) => o !== subSel && i !== p); S.subQueue.push([subSel, p]); subSel = null; } renderSubPanel(); });
$('autoSub').addEventListener('click', () => { S.autoSub = !S.autoSub; renderSubPanel(); });
$('subGo').addEventListener('click', () => { if (S.phase === 'timeout') endTimeout(); else { $('subp').classList.remove('show'); if (S.paused) togglePause(); } });

// ================= 節次 =================
function placeTeams() { S.rb = null; for (const p of players) { if (p.A && p.A.an.act) p.A.an.endAct(); if (p.A) { p.A.drop(); p.A.reach[0] = p.A.reach[1] = null; p.A.an.pin = null; p.A.an.ov = null; } p.vel.set(0, 0, 0); p.jy = 0; p.action = null; p.fallen = false; p.mv = null; p.biteT = p.breakT = 0; p.slowT = 0; p.ftSpot = null; p.drib = false; p.usedDrib = false; p.queue = null; p.appr = null; p.post = null; p.moveOn = 0; } }
function startTipoff(ot) {
  S.phase = 'tipoff'; S.timer = 0; placeTeams();
  // 其他八個人圍在中圈（半徑 1.83 m）外面，兩隊交錯站、壓低重心等球；跳球的兩個人側身，右肩（撥球的手）靠中線
  const ring = [[2.16, 0.14], [2.14, 0.74], [2.16, -1.84], [2.7, -0.84]]; // 靠鏡頭的正前方留空，看得到跳球的人
  for (const p of players) {
    const side = -S.attack[p.team]; p.tipYaw = null; if (p.idx === 4) { setPos(p, side * 0.52, 0, 0); p.facing = p.tipYaw = Math.atan2(-side, 0) + 1.1; } else { const [r, a] = ring[p.idx], th = a + (side < 0 ? Math.PI : 0); setPos(p, Math.cos(th) * r, Math.sin(th) * r, 0); p.facing = Math.atan2(-p.pos.x, -p.pos.z); }
    p.A.an.place(p.pos.x, p.pos.z, p.facing);
  }
  settle('low'); for (const t of teams) { const c = t[4], q = act(c, 'tipset', 'fTip', { from: 6 + Math.random() * 60 | 0, rate: 0.9 }); q.lp = [q.c.s + 6, q.c.s + 90]; q.hold2 = 99; c.A.an.root.x = c.pos.x; c.A.an.root.z = c.pos.z; }
  ball.state = 'toss'; ball.holder = null; ball.pos.set(0, 1.35, -0.62); ball.vel.set(0, 0, 0); S.tip = { tossed: false, res: false, aiJump: [rand(2.18, 2.3), rand(2.16, 2.33)] }; if (referee.A) { amb(referee, null); setPos(referee, 0.3, -0.82, -0.279); seq(referee, 'rToss', { start: 8, sync: true, hold: { f: db.by.rToss.s + 9, r: 0.02 } }); } ctrl = teams[0][4]; cast(['tip'], { pri: 7, ttl: 2, flush: true }); document.body.classList.add('tiphint');
}
function updateTipoff(dt) {
  S.timer += dt; const tip = S.tip; const RA = referee.A, tf = RA && RA.an.act && RA.an.act.name === 'rToss' ? RA.an.f - RA.an.act.c.s : -1; if (tf >= 0 && S.timer > 0.5 && RA.an.act.hold) RA.an.act.hold = null; if (!tip.tossed && RA) { RA.inHand(1, _ph); ball.pos.set(_ph[0], _ph[1], _ph[2]); } // 裁判蹲低、把球往上拋
  if (!tip.tossed && (tf >= 50 || S.timer > 2.2)) { tip.tossed = true; if (S.quarter === 1) cast(['tipgo'], { pri: 4, ttl: 1 }); const T = 1.05, y = ball.pos.y; ball.vel.set(-ball.pos.x / T, Math.sqrt(2 * G * Math.max(0.6, 3.95 - y)), -ball.pos.z / T); }
  for (let t = 0; t < 2; t++) { const c = teams[t][4]; if (isUser(c)) { if (inp.b1Down && tip.tossed && tipOk(c)) tipJump(c); } else if (S.timer > tip.aiJump[t] && tipOk(c) && !tip['j' + t]) { tip['j' + t] = 1; tipJump(c); } }
  const td = [0, 1].map(t => { const c = teams[t][4]; return tip.tossed && c.tipped && airborne(c) ? topHand(c).distanceTo(ball.pos) + rand(0, 0.05) : 9; });
  if (tip.tossed && !tip.res && ball.vel.y < 0 && (Math.min(td[0], td[1]) < 0.21 || ball.pos.y < 2.72)) { // 手真的碰到球的那一刻才撥走
    tip.res = true; const h = t => td[t] < 9 ? 9 - td[t] : teams[t][4].reach + rand(0, 0.12), w = h(0) >= h(1) ? 0 : 1, mate = teams[w][1]; ball.state = 'loose'; ball.lastTeam = w; const T = 0.85; ball.vel.set((mate.pos.x - ball.pos.x) / T, (1.3 - ball.pos.y + 0.5 * G * T * T) / T, (mate.pos.z - ball.pos.z) / T); if (S.quarter === 1) S.arrow = 1 - w; S.phase = 'live'; S.poss = -1; S.shotClock = 24; document.body.classList.remove('tiphint'); sfx.cheer(0.4); for (const q of [teams[0][4], teams[1][4]]) { q.noGrabT = 1.6; if (q.action === 'tipset') q.A.an.endAct(); } /* 跳球的兩個人撥完不能自己接 */ 
  }
}
const tipOk = c => !!c.A && !airborne(c) && (!c.action || c.action === 'tipset');
function tipJump(c) { const n = c.team ? 'gt2' : 'gt1', off = db.by[n].i.off; act(c, 'block', n, { from: isUser(c) ? off - 9 : off - 12, key: 'apex', tgt: { x: Math.sign(c.pos.x) * 0.47, z: 0, yaw: Math.atan2(-c.pos.x, 0) + 1.12 }, gain: 1.6, hs: clamp(c.A.an.hopFor(n, 'apex', 3.2 - c.reach, 1.1), 0.9, 2), rate: 1.1, on: k => { if (k === 'land') { c.landT = 0.2; c.A.hands = null; } } }); c.act.ws = c.act.ev.off - 2; c.tipped = true; c.reachBall = 1; c.A.hands = ['relax', 'open']; } // 右手撥球，左手壓低或收在肚子前
function startQuarter() {
  stage.clearRibbon();
  S.hornQuarter=0;
  rally.reset();
  placeTeams(); S.teamFouls = [0, 0]; S.pendingEnd = false; autoSubs(); if (S.quarter >= 5) { S.clock = Math.max(60, Math.round(S.qlen * 5 / 12)); startTipoff(true); cast(['ot'], { pri: 7.5, ttl: 2 }); return; }
  const team = S.quarter === 4 ? 1 - S.arrow : S.arrow; for (const p of players) { const dir = S.attack[p.team], sp = SPOTS[p.idx], w = toWorld(p.team, sp[0], sp[1]); setPos(p, p.team === team ? w.x * 0.3 : -dir * (3 + p.idx * 1.2), p.team === team ? w.z : (p.idx - 2) * 2.3, p.team === team ? Math.atan2(dir, 0) : Math.atan2(-dir, 0)); }
  // 發底線球的長人直接站在線外、接球的控球後衛站在前面幾公尺：原本五個人都從中線附近開始，發球的人要走十八公尺，裁判等不及就把球丟到場內給他
  { const dir = S.attack[team]; setPos(teams[team][4], -dir * (HX + 0.42), 1.9, Math.atan2(dir, 0)); setPos(teams[team][0], -dir * (HX - 4.4), 3.1, Math.atan2(-dir, -0.4)); }
  extras.clear(); settle('ready'); S.clock = S.qlen; { const q = S.quarter; if (!(TK.d = null, talk('pq' + q, { pri: 3, gap: 60, wait: 0.2 }))) cast(['q' + q], { pri: 7, ttl: 2, flush: true }); } startInbound({ team, kind: 'baseline', x: -S.attack[team] * (HX + 0.45), z: 1.9, cut: true });
}
function endQuarter() {
  periodHorn(S,sfx); S.pendingEnd = false; S.pendingFT = null; S.phase = 'break'; scoutSave(); if (ball.holder) releaseBall(ball.holder, 'dead'); ball.state = 'dead'; ball.holder = null; ball.shot = null; const q = S.quarter, over = q >= 4 && S.score[0] !== S.score[1]; if (over) {
    scoutSave(); S.phase = 'over'; const win = S.score[0] > S.score[1]; faceEvent('end', null, { win: win ? 0 : 1 }); $('brkTitle').textContent = win ? '勝利！' : '比賽結束'; $('brkBtn').textContent = '再來一場'; for (const p of teams[win ? 0 : 1]) emote(p, pick(['fist', 'clap', 'arms']), rand(0, 1.5));
    if (S.mode === 'series') { const sr = S.series; sr.wins[win ? 0 : 1]++; const done = sr.wins[0] >= 4 || sr.wins[1] >= 4; $('brkTitle').textContent = done ? (sr.wins[0] >= 4 ? '🏆 總冠軍！' : '系列賽落敗') : `第 ${sr.game} 戰${win ? '勝利' : '落敗'}`; $('brkBtn').textContent = done ? '開始新的系列賽' : `第 ${sr.game + 1} 戰`; S.seriesTxt = `　系列賽 ${TEAM_INFO[0].name} ${sr.wins[0]}:${sr.wins[1]} ${TEAM_INFO[1].name}`; if (done) S.series = { wins: [0, 0], game: 1 }; else sr.game++; store.set('series', S.series); }
    sfx.cheer(win ? 1 : 0.3); stage.cheer(win ? 1 : 0.3);
  } else { $('brkTitle').textContent = q === 2 ? '中場休息' : (q >= 4 ? '平手！進入延長賽' : QNAME(q) + '結束'); $('brkBtn').textContent = '繼續'; }
  $('brkSub').textContent = `${TEAM_INFO[0].name} ${S.score[0]} : ${S.score[1]} ${TEAM_INFO[1].name}` + (q === 2 && !over ? '　下半場交換場地' : '') + (over && S.seriesTxt ? S.seriesTxt : ''); S.seriesTxt = '';
  if (over) { const all = [...roster[0], ...roster[1]].filter(p => p.st.sec > 0), gs = p => p.st.pts + p.st.reb * 1.2 + p.st.ast * 1.5 + (p.st.stl + p.st.blk) * 2 - p.st.tov + (p.team === (S.score[0] > S.score[1] ? 0 : 1) ? 4 : 0), mvp = S.mvp = all.sort((a, b) => gs(b) - gs(a))[0]; if (mvp) $('brkSub').textContent += `\n全場最佳：${TEAM_INFO[mvp.team].name} #${mvp.num} ${mvp.name}　${mvp.st.pts} 分 ${mvp.st.reb} 籃板 ${mvp.st.ast} 助攻`; }
  pbpBreak(); boxTab = 0; renderBox(); if (over) setTimeout(() => $('brk').classList.add('show'), AUTO ? 0 : 1800); else if (AUTO || MANUAL || !VO.side.length) showBreak(); else S.brkT = 6.5; for (const p of [...roster[0], ...roster[1]]) p.sta = Math.min(1, p.sta + (q === 2 ? 0.5 : 0.2));
}
