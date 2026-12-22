
// ================= 抄截、背打、運球招式 =================
function doSteal(p) {
  if (p.stealCD > 0 || !canAct(p)) return; p.stealCD = 0.9; p.action = 'steal'; p.actT = 0; p.stealHand = Math.random() < 0.5 ? 0 : 1; const h = ball.holder; if (!h || h.team === p.team || S.phase !== 'live') return;
  const dx = h.pos.x - p.pos.x, dz = h.pos.z - p.pos.z, d = hyp(dx, dz); { const a = wrap(Math.atan2(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) - p.facing); p.stealHand = a > 0 ? 0 : 1; } if (d > 1.6) { p.slowT = 0.3; return; }
  if (airborne(h) || h.action === 'shoot') { if (Math.random() < 0.35) callFoul(p, h, 'shoot', isThreeSpot(h.pos.x, h.pos.z, h.team) ? 3 : 2, true); else p.slowT = 0.5; return; }
  const behind = fwd(h).dot(V3(-dx, 0, -dz).normalize()) < -0.3; let ch = 0.24 * p.def / h.handle * (p.team === 1 ? D().steal : 1); if (!h.drib) ch *= 0.6;
  if (Math.random() < ch) {
    S.stats[p.team].stl++; p.st.stl++; S.stats[h.team].tov++; h.st.tov++; msg('抄截！'); sfx.steal(); sfx.oh(); if (p.team === 0) buzz(35); h.slowT = 0.4; h.noGrabT = 0.5; h.action = h.action === 'pass' ? null : h.action;
    releaseBall(h, 'loose'); ball.lastTeam = p.team; const side = V3(-dz / d, 0, dx / d).multiplyScalar(rand(-1.4, 1.4)); ball.vel.set(-dx / d * 2.2 + side.x, 1.2, -dz / d * 2.2 + side.z); p.noGrabT = 0.12;
  } else { p.slowT = 0.45; if (Math.random() < (behind ? 0.35 : 0.15)) callFoul(p, h, 'reach'); }
}
function enterPost(p) { if (!canAct(p) || ball.holder !== p) return; if (!p.drib) startDribble(p); p.post = { t: 0, dur: rand(1.0, 2.6), away: 0 }; }
function dreamShake(p) { // 夢幻腳步：背打中突然轉身
  if (!canAct(p)) return; const g = guardOf(p), sp = p.A.an.move('s', p.A.hand); p.post = null; p.moveOn = sp || 0.5; p.moveKind = 'spin'; const B = V3(basketX(p.team) - p.pos.x, 0, -p.pos.z).normalize(), sd = p.A.hand ? 1 : -1; p.moveDir = V3(B.x * 0.7 + B.z * sd * 0.6, 0, B.z * 0.7 - B.x * sd * 0.6).normalize(); p.moveSpd = 3.4;
  if (g && hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z) < 2 && Math.random() < 0.42 * p.handle * p.postA / g.def + 0.12) { g.slowT = 0.95; if (Math.random() < 0.3) { msg('夢幻腳步！', 'big'); sfx.oh(); } }
}
// 玩家的運球招式：按「招式」時看搖桿在螢幕上的方向
//  不推＝換手運球　左／右＝換手運球往那邊切　左下／右下＝胯下運球　正下＝背後運球　正上＝猶豫步　左上／右上＝後撤步　連按兩下＝轉身
function userMove(p, dt) {
  if (p.pendXo != null) { p.pendXo -= dt; if (p.pendXo <= 0) { p.pendXo = null; doMove(p, 'xover'); } }
  if (!inp.b4Down) return; if (p.pendXo != null) { p.pendXo = null; doMove(p, 'spin'); return; }
  if (inp.mag < 0.3) { if (p.moveCD <= 0 && canAct(p)) p.pendXo = 0.2; return; }
  const a = Math.atan2(-inp.z, inp.x) * 180 / Math.PI, dir = { x: inp.x / inp.mag, z: inp.z / inp.mag }; let kind;
  if (a > 60 && a < 120) kind = 'hesi'; else if (a < -60 && a > -120) kind = 'behind'; else if ((a >= 30 && a <= 60) || (a >= 120 && a <= 150)) kind = 'stepback'; else if ((a <= -30 && a >= -60) || (a <= -120 && a >= -150)) kind = 'cross'; else kind = 'xover';
  doMove(p, kind, null, dir);
}
const MV = { xover: 'x', cross: 'l', behind: 'b', spin: 's' };
function doMove(p, kind, side, dir) {
  if (p.moveCD > 0 || !canAct(p) || ball.holder !== p) return; if (!p.drib && !startDribble(p)) return; p.moveCD = 0.75;
  const bx = basketX(p.team), B = V3(bx - p.pos.x, 0, -p.pos.z).normalize(), h0 = p.A.hand, lf = V3(Math.cos(p.facing), 0, -Math.sin(p.facing)), toSide = h0 ? 1 : -1; // 換手後往另一隻手那一側
  let Dv = dir ? V3(dir.x, 0, dir.z) : lf.clone().multiplyScalar(toSide * 0.75).addScaledVector(B, 0.65).normalize(); { const t = p.pos.clone().addScaledVector(Dv, 2.2); if (Math.abs(t.z) > HZ - 0.4) Dv.z = -Dv.z; if (Math.abs(t.x) > HX - 0.4) Dv.x = -Dv.x; }
  p.lastMove = kind; p.lastMoveT = 1.2; p.moveKind = kind;
  if (MV[kind]) { const T = p.A.an.move(MV[kind], h0); p.moveOn = (T || 0.4) + 0.12; p.moveDir = Dv; p.moveSpd = kind === 'cross' || kind === 'behind' ? 2.6 : kind === 'spin' ? 3.4 : 3.8; if (kind === 'spin') p.moveDir = B.clone().addScaledVector(lf, toSide * 0.5).normalize(); p.moveBurst = 0.5; }
  else if (kind === 'hesi') { p.moveOn = 0.34; p.moveDir = B; p.moveSpd = 0.6; p.moveBurst = 0.6; }
  else { p.moveOn = 0.42; p.moveDir = B.clone().negate(); p.moveSpd = S.fc && Math.abs(p.pos.x) < 2.2 ? 0.8 : 4.6; p.moveFace = Math.atan2(B.x, B.z); p.openT = 1.1; p.moveBurst = 0; }
  if (isUser(p)) { tutEv('move'); if (kind === 'xover') tutEv('xover'); }
  const g = guardOf(p);
  if (g && hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z) < 1.9) { const ch = 0.34 * p.handle / g.def * (kind === 'stepback' ? 0.6 : (kind === 'hesi' ? 0.8 : 1)) * (isUser(g) ? 0.8 : 1); if (Math.random() < ch) { g.slowT = 0.75; if (Math.random() < 0.22) { g.slowT = 1.3; msg('晃倒了！', 'big'); sfx.oh(); } } else if (Math.random() < 0.06 && hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z) < 1.2) { S.stats[g.team].stl++; g.st.stl++; S.stats[p.team].tov++; p.st.tov++; msg('抄截！'); releaseBall(p, 'loose'); p.noGrabT = 0.6; ball.vel.set((g.pos.x - p.pos.x) * 1.5, 0.6, (g.pos.z - p.pos.z) * 1.5); } }
}

// ================= 犯規與罰球 =================
function callFoul(def, off, kind, nShots) {
  if (S.phase !== 'live') return; sfx.whistle(); (S.fk = S.fk || {})[kind] = (S.fk[kind] || 0) + 1; def.st.pf++; S.stats[def.team].pf++; def.dejT = 1.6; refSignal(kind);
  const offensive = kind === 'charge'; if (!offensive) S.teamFouls[def.team]++; const pfTxt = `（第 ${def.st.pf} 犯）`; if (def.st.pf >= 6) setTimeout(() => msg(`${tag(def)} 6 犯離場`), 1500); if (def.team === 0) buzz(20);
  if (kind === 'shoot') { msg(`投籃犯規 ${tag(def)}${pfTxt}`); if (ball.state === 'shot') S.pendingFT = { shooter: off, n: nShots }; else { S.pendingFT = null; deadBall({ ft: true, shooter: off, n: nShots }, 1.3); } }
  else if (kind === 'charge') { msg(`進攻犯規 ${tag(def)}${pfTxt}`); S.stats[def.team].tov++; def.st.tov++; deadBall({ team: 1 - def.team, kind: 'side', x: clamp(def.pos.x, -12, 12), z: (def.pos.z < 0 ? -1 : 1) * (HZ + 0.45) }, 1.4); }
  else { const bonus = S.teamFouls[def.team] >= 5; msg(`${kind === 'reach' ? '打手犯規' : kind === 'loose' ? '搶籃板犯規（越背）' : '阻擋犯規'} ${tag(def)}${pfTxt}${bonus ? '　加罰' : ''}`); if (bonus) deadBall({ ft: true, shooter: off, n: 2 }, 1.3); else { if (S.shotClock < 14 && inFront(off.team, off.pos.x)) S.shotClock = 14; deadBall({ team: off.team, kind: 'side', x: clamp(off.pos.x, -12, 12), z: (off.pos.z < 0 ? -1 : 1) * (HZ + 0.45), keepClock: true }, 1.3); } }
}
function violation(text) { sfx.whistle(); msg(text); refSignal('viol'); const t = S.poss; if (t >= 0) S.stats[t].tov++; const bp = ball.holder ? ball.holder.pos : ball.pos; if (ball.holder) ball.holder.st.tov++; deadBall({ team: 1 - t, kind: 'side', x: clamp(bp.x, -12, 12), z: (bp.z < 0 ? -1 : 1) * (HZ + 0.45) }, 1.3); }
function startFT(shooter, n, keep) {
  S.phase = 'ft'; S.pendingFT = null; const team = shooter.team, s = S.attack[team]; S.ft = { shooter, n, k: 0, t: 0, stage: 'setup', team, keep: !!keep }; S.poss = team; if (ball.holder) releaseBall(ball.holder, 'dead'); ball.state = 'dead'; ball.shot = null; ball.vel.set(0, 0, 0); ball.pos.set(s * (FT_X - 0.6), BALL_R, 0.4);
  const laneZ = KEY_HALF + 0.42, spot = (u, z) => V3(s * (HX - u), 0, z), off = teams[team].filter(p => p !== shooter).sort((a, b) => b.role - a.role), def = teams[1 - team].slice().sort((a, b) => b.role - a.role);
  if (!keep) { def[0].ftSpot = spot(2.75, laneZ); def[1].ftSpot = spot(2.75, -laneZ); def[2].ftSpot = spot(4.75, laneZ); off[0].ftSpot = spot(3.75, -laneZ); off[1].ftSpot = spot(3.75, laneZ); } else { def[0].ftSpot = spot(9.5, 4); def[1].ftSpot = spot(9.5, -4); def[2].ftSpot = spot(10, 1); off[0].ftSpot = spot(9.8, -2.5); off[1].ftSpot = spot(9.8, 2.5); }
  def[3].ftSpot = spot(10.2, -3.2); def[4].ftSpot = spot(11.5, 2.4); off[2].ftSpot = spot(10.0, 4.6); off[3].ftSpot = spot(11.2, -4.4); shooter.ftSpot = V3(s * (FT_X - 0.35), 0, 0);
  if (team === 0) ctrl = shooter; else ctrl = teams[0].slice().sort((a, b) => b.role - a.role)[0]; msg(`${tag(shooter)} 罰球 ${n} 次`);
}
function ftHold(sh) { ball.state = 'held'; ball.holder = sh; sh.drib = false; sh.usedDrib = false; sh.A.take(ball.pos.x, ball.pos.y, ball.pos.z, 'hold'); }
function updateFT(dt) {
  const ft = S.ft; ft.t += dt; const sh = ft.shooter;
  if (ft.stage === 'setup') { const ready = players.every(p => !p.ftSpot || hyp(p.pos.x - p.ftSpot.x, p.pos.z - p.ftSpot.z) < 0.4); if ((ready && ft.t > 1.2) || ft.t > 4.5) { ball.pos.set(sh.pos.x + Math.sin(sh.facing) * 0.3, 1.1, sh.pos.z + Math.cos(sh.facing) * 0.3); ftHold(sh); ft.stage = 'aim'; ft.t = 0; ft.aiT = rand(1.8, 2.8); } }
  else if (ft.stage === 'aim') {
    if (ft.t > 0.35 && ft.t < 1.2 && !sh.drib && !sh.usedDrib && !sh.action) startDribble(sh, 1); if (sh.drib && ft.t > 1.25 && !sh.A.bl.fly) { pickUp(sh); sh.usedDrib = true; }
    if (ft.t > 10 && !sh.action) { sfx.whistle(); msg(`罰球 10 秒違例 ${tag(sh)}`); S.stats[sh.team].fta++; sh.st.fta++; if (ft.k < ft.n - 1 || ft.keep) { releaseBall(sh, 'dead'); ft.stage = 'between'; ft.t = 0; } else { const s2 = S.attack[sh.team]; S.ft = null; deadBall({ team: 1 - sh.team, kind: 'side', x: s2 * FT_X, z: HZ + 0.45 }, 1.4); } return; }
    if (isUser(sh)) { if (inp.b1Down && !sh.action) ftShoot(sh); } else if (ft.t > ft.aiT && !sh.action && !sh.A.bl.fly) ftShoot(sh);
  } else if (ft.stage === 'flight') { const done = ft.made || (ball.state === 'shot' && ball.missed && ball.pos.y < 2.2) || ball.state === 'loose' || ball.pos.y < 0.5; if (done) { ft.stage = 'between'; ft.t = 0; } }
  else if (ft.stage === 'between') { if (ft.t > 1.4 && !sh.action) { ft.k++; ft.made = false; ball.pos.set(sh.pos.x + Math.sin(sh.facing) * 0.35, 1.1, sh.pos.z + Math.cos(sh.facing) * 0.35); ftHold(sh); ft.stage = 'aim'; ft.t = 0; ft.aiT = rand(1.7, 2.6); } }
}
const FTS = [['ss1', -15, 8], ['ss2', -21, 8], ['ss3', -27, 16], ['ss4', -27, 8]];
function ftShoot(sh) { if (sh.A.bl.fly) return; if (sh.drib) pickUp(sh); const [clip, az, from] = FTS[sh.num % 4], yaw = dirTo(sh, basketX(sh.team), 0) - az * D2R; sh.shotKind = 'ft'; sh.released = false; const A = act(sh, 'ftshoot', clip, { from, key: 'rel', tgt: { yaw }, gain: 1.6, rate: 1.1, on: k => { if (k === 'rel' && !sh.released) releaseFT(sh); }, end: () => { sh.sh = null; } }); sh.sh = { t: 0, T: secTo(A, 'rel'), up: null, win: 0.075 }; if (isUser(sh)) setZone(sh.sh.win / sh.sh.T); }
function releaseFT(sh) {
  const ft = S.ft; sh.released = true; if (!ft) return; let prob = 0.77 * sh.ft * (0.92 + 0.08 * sh.sta); const q = sh.sh;
  if (isUser(sh) && q) { const e = Math.abs((q.up ?? q.t) - q.T); if (e <= q.win) { prob = 0.97; meterFlash('perfect'); } else if (e <= q.win * 2.3) meterFlash('good'); else { prob -= 0.3; meterFlash('bad'); } } else prob += (D().ai - 1) * 0.5;
  const make = Math.random() < clamp(prob, 0.05, 0.97), bx = basketX(sh.team), tgt = V3(bx, RIM_H, 0), toS = V3(sh.pos.x - bx, 0, sh.pos.z).normalize(); if (make) { tgt.x += rand(-0.02, 0.02); tgt.z += rand(-0.02, 0.02); } else tgt.addScaledVector(toS, (Math.random() < 0.5 ? 1 : -1) * rand(0.2, 0.28));
  releaseBall(sh, 'shot'); ball.rimTouched = false; ball.missed = false; ball.shot = { team: sh.team, shooter: sh, three: false, t: 0, tried: new Set(), kind: 'ft' }; ball.vel.copy(launch(ball.pos, tgt, 1.2)); S.stats[sh.team].fta++; sh.st.fta++;
  const last = ft.k >= ft.n - 1; if (last && !ft.keep) { S.phase = 'live'; S.ft = null; for (const p of players) p.ftSpot = null; sh.noGrabT = 0.8; } else { ft.stage = 'flight'; ft.t = 0; }
}
function refSignal(k) { S.refSig = { k, t: 2.4 }; }
