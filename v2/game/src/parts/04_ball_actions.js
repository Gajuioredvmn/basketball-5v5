
// ================= 動作播放 =================
const downed = p => !!p && (p.action === 'fall' || p.action === 'getup' || p.fallen); // 跌坐在地或正在爬起來
const canAct = p => !!p && !p.action && !!p.A && !airborne(p);
// 播一段全身真人動作；o.on(事件) 對應片段裡的關鍵時刻（起跳、出手、落地、抓到球…）
function act(p, name, clip, o = {}) {
  p.action = name; p.actT = 0; p.evs = {}; p.sh = null; p.dunk = null; p.reachBall = null; p.A.an.ov = null; if (p.A.bl.on && !o.keepBall) p.A.bl.m = 'act';
  p.act = p.A.an.play(clip, { ...o, on: (k, a) => { p.evs[k] = p.actT; o.on && o.on(k, a); }, end: a => { p.action = null; p.act = null; p.reachBall = null; o.end && o.end(a); } }); return p.act;
}
const evFrame = (clip, k) => db.by[clip].i[k];
const secTo = (A, k) => { const q = A.fast ? clamp(A.fast.to - A.from, 0, Math.max(0, A.ev[k] - A.from)) : 0; return Math.max(0, (A.ev[k] - A.from - q) / 30 / A.spd + (q ? q / 30 / A.spd / A.fast.r : 0)); };
// 球落點預測：t 秒後球的位置（含彈地）
function ballAt(t, o = V3()) { const p = o.copy(ball.pos); let vx = ball.vel.x, vy = ball.vel.y, vz = ball.vel.z; const n = Math.max(1, Math.ceil(t / 0.033)), h = t / n; for (let i = 0; i < n; i++) { vy -= G * h; p.x += vx * h; p.y += vy * h; p.z += vz * h; if (p.y < BALL_R) { p.y = BALL_R; vy = Math.abs(vy) * 0.76; vx *= 0.88; vz *= 0.88; } } return p; }

// ================= 球權 =================
function setPoss(team) { if (team !== S.poss) { S.shotClock = 24; S.poss = team; S.fc = false; S.bcT = 0; for (const p of players) { p.keyT = 0; p.dkeyT = 0; p.post = null; } S.screen = [null, null]; if (team >= 0) aiCoach(team); } }
function aiCoach(offTeam) {
  if (offTeam === 1 || AUTO) { const r = Math.random(); S.play[offTeam] = r < 0.4 ? 'motion' : r < 0.7 ? 'pnr' : r < 0.88 ? 'post' : 'three'; }
  const dt = 1 - offTeam;
  if (dt === 1 || AUTO) { const old = S.defense[dt], late = S.quarter >= 4 && S.clock < S.qlen * 0.3; if (late && S.score[dt] < S.score[offTeam] - 2) S.defense[dt] = 'press'; else if (Math.random() < 0.25) { const r = Math.random(); S.defense[dt] = r < 0.65 ? 'man' : r < 0.9 ? 'zone' : 'press'; } if (old !== S.defense[dt] && dt === 1 && !AUTO) setTimeout(() => msg(`${TEAM_INFO[1].name}改打${DEF_NAMES[S.defense[1]]}`), 900); }
}
const DEF_NAMES = { man: '人盯人', zone: '2-3 區域聯防', press: '全場緊迫盯人' }, PLAY_NAMES = { motion: '自由進攻', pnr: '擋拆', post: '低位單打', three: '三分戰術' };
function giveBall(p, how) {
  if (S.pendingFT) return; // 犯規後的球等罰球
  const changed = p.team !== S.poss, wasShot = ball.state === 'shot' || ball.missed, passer = ball.pass ? ball.pass.from : null;
  if (wasShot && how === 'rebound' && p.team === 1 && ball.lastTeam === 0 && S.phase === 'live') sfx.groan();
  if (wasShot && how === 'rebound' && S.phase === 'live') { if (p.team === ball.lastTeam) { S.stats[p.team].oreb = (S.stats[p.team].oreb || 0) + 1; if (Math.random() < 0.6) say(pick(['進攻籃板！', '搶下進攻籃板，二次進攻！', `${p.name} 搶到進攻籃板`]), 1); } else if (p.boxing && Math.random() < 0.3) say(pick(['卡位漂亮，籃板到手', '防守籃板']), 1); }
  ball.state = 'held'; ball.holder = p; ball.shot = null; ball.pass = null; ball.lastTeam = p.team; ball.vel.set(0, 0, 0);
  p.holdT = 0; p.decT = rand(0.15, 0.35); p.drib = false; p.usedDrib = false; p.catchT = S.gameT; p.moveOn = 0; p.closeT = 0;
  p.A.take(ball.pos.x, ball.pos.y, ball.pos.z, p.act && p.act.c.b != null ? 'act' : 'hold'); p.A.reach[0] = p.A.reach[1] = null;
  if (how === 'rebound' || (wasShot && how !== 'pass')) { S.stats[p.team].reb++; p.st.reb++; if (p.team === S.poss && ball.rimTouched) { if (S.shotClock < 14) S.shotClock = 14; } else setPoss(p.team); S.fc = inFront(p.team, p.pos.x); } else setPoss(p.team);
  if (how === 'loose' || how === 'steal') S.fc = inFront(p.team, p.pos.x);
  if (S.phase === 'live' && changed && (how === 'steal' || how === 'loose' || (how === 'rebound' && wasShot))) S.trans = { team: p.team, t: 4.5 };
  if (how === 'pass' && S.phase === 'live') { const g = guardOf(p); if (g && hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z) > 1.8) g.closeT = 1.1; }
  ball.missed = false; ball.rimTouched = false;
  if (how === 'pass' && passer && passer.team === p.team) { S.assist = { passer, to: p, t: S.gameT }; if (S.phase === 'live' && S.fc && !inFront(p.team, p.pos.x)) { violation('回場違例'); return; } }
  if (S.phase === 'inbound') { S.phase = 'live'; S.ib = null; if (inFront(p.team, p.pos.x) && S.ibFront) S.fc = true; }
  if (S.phase === 'tipoff') S.phase = 'live';
  if (p.team === 0) ctrl = p; else if (changed || !ctrl) ctrl = guardOf(p);
}
function guardOf(handler) { return teams[1 - handler.team][handler.idx]; }
function releaseBall(p, state) { const b = p.A.bl; ball.pos.set(b.x, b.y, b.z); p.A.drop(); ball.state = state; ball.holder = null; ball.lastTeam = p.team; p.drib = false; p.usedDrib = false; }
function startDribble(p, hand) { if (p.drib || p.usedDrib || ball.holder !== p || p.action) return false; const A = p.A; p.drib = true; A.bl.m = 'drib'; if (hand == null) { const g = nearestOpp(p)[0]; hand = A.hand; if (g && S.phase === 'live') { const a = wrap(dirTo(p, g.pos.x, g.pos.z) - p.facing); if (Math.abs(a) > 0.35 && Math.abs(a) < 2.4) hand = a > 0 ? 1 : 0; } } A.hand = hand; A.bl.h = hand; A.mode = ''; A.setMode('drib'); A.an.startDrib = 1; return true; }
function pickUp(p) { if (p.drib) { p.drib = false; p.usedDrib = true; } if (p.A.bl.on) p.A.bl.m = 'hold'; }
function launch(from, target, apexExtra) { const H = Math.max(from.y, target.y) + apexExtra, vy = Math.sqrt(2 * G * (H - from.y)), t = vy / G + Math.sqrt(2 * (H - target.y) / G); return V3((target.x - from.x) / t, vy, (target.z - from.z) / t); }

// ================= 投籃 =================
function shotProb(p, d, cd, three, kind) {
  let b;
  if (kind === 'dunk') b = 0.94; else if (kind === 'layup') b = 0.8;
  else if (d < 3) b = 0.58; else if (d < 5) b = 0.5; else if (d < 7.24) b = 0.46; else if (d < 8.6) b = 0.395; else if (d < 10.4) b = 0.16; else b = 0.04;
  if (kind === 'hook') b = (d < 2.5 ? 0.56 : d < 4 ? 0.48 : 0.36) * p.shoot;
  if (kind === 'jump') b *= three ? p.three : p.shoot;
  if (p.openT > 0) cd += 1.0;
  const cPen = kind === 'dunk' ? 0.5 : (kind === 'layup' ? 0.7 : 1), nd = nearestOpp(p)[0], dq = nd ? nd.def : 1;
  if (cd < 0.9) b -= 0.18 * cPen * dq; else if (cd < 1.4) b -= 0.08 * cPen * dq; else if (cd < 2.2) b -= 0.03 * cPen * dq;
  if ((kind === 'layup' || kind === 'dunk') && nd && nd.blk > 1.6 && hyp(nd.pos.x - basketX(p.team), nd.pos.z) < 2.2 && cd < 1.8) b -= kind === 'dunk' ? 0.06 : 0.08;
  if (kind === 'layup' && p.slash) b += 0.04; if (kind === 'hook') b *= p.postA; b -= (1 - p.sta) * 0.1; return b;
}
// 甜蜜點寬度（秒）：距離越遠、防守越近、跑動中、體力越低 → 越窄；射手能力越好 → 越寬
function shotWindow(p, d, cd, three, moving) { let w = 0.062 * (three ? p.three : p.shoot); w *= d < 5 ? 1.15 : d < 7.24 ? 1.0 : d < 8.6 ? 0.88 : 0.6; const nd = nearestOpp(p)[0], dq = nd ? clamp(nd.def, 0.9, 1.35) : 1; w *= cd < 0.9 ? 0.68 / dq : cd < 1.5 ? 0.84 / Math.sqrt(dq) : 1; if (moving) w *= 0.85; w *= (0.85 + 0.15 * p.sta) * [1.4, 1.15, 1][S.diff]; return clamp(w, 0.028, 0.1); }
// 跳投片段：from＝切入點範圍（片段幀）、az＝球飛出去的方向相對身體朝向（度）、rate＝速度
const JS = { js1: { from: [7, 13], az: -21, rate: 1.06 }, js2: { from: [4, 10], az: -19, rate: 1.0 }, js3: { from: [9, 15], az: -19, rate: 1.06 }, js4: { from: [15, 26], az: -6, rate: 1.24 }, js5: { from: [46, 53], az: -9, rate: 1.12 }, js6: { from: [5, 16], az: 6, rate: 1.1 }, js7: { from: [14, 26], az: -28, rate: 1.16 }, ss5: { from: [11, 16], az: -21, rate: 1.05 }, ss6: { from: [12, 17], az: -25, rate: 1.05 } };
const STYLE = [['js1', 'js1'], ['js2', 'js2'], ['js3', 'js3'], ['js1', 'ss5'], ['js3', 'ss6'], ['js2', 'js1']];
const GATHER = { js4: 1.62, js5: 1.36, js6: 1.5, js7: 1.5, js1: 1.12, js3: 1.12, ss5: 1.15, ss6: 1.15 };
function jumpShot(p, fade) {
  const bx = basketX(p.team), d = distB(p), three = isThreeSpot(p.pos.x, p.pos.z, p.team), az = dirTo(p, bx, 0), v = speedOf(p), m = v > 0.4 ? wrap(Math.atan2(p.vel.x, p.vel.z) - az) : 0; let clip;
  if (v > 2.0 && !fade) clip = Math.abs(m) < 0.85 ? (p.drib ? (v > 3 || p.style % 2 ? 'js4' : 'js7') : 'js7') : Math.abs(m) > 2.3 ? 'js5' : m < 0 ? 'js6' : 'js5'; else clip = STYLE[p.style][three ? 1 : 0];
  if (p.drib) pickUp(p); const J = JS[clip], az2 = () => dirTo(p, bx, 0) - J.az * D2R;
  p.shotKind = 'jump'; p.fade = !!fade; p.released = false;
  const A = act(p, 'shoot', clip, { match: J.from, late: 0.02, key: 'rel', tgt: { yaw: az2() }, gain: 1.9, rate: J.rate, on: k => { if (k === 'rel' && !p.released && ball.holder === p) releaseShot(p); if (k === 'off' && p.fade) A.push = { x: -Math.sin(az) * 1.35, z: -Math.cos(az) * 1.35 }; if (k === 'land') { A.push = null; p.landT = 0.2; } }, end: () => { p.sh = null; } });
  A.az = az2; if (A.ev.land) A.to = Math.min(A.to, A.ev.land + 9); if (A.ev.load && GATHER[clip]) A.fast = { to: A.ev.load, r: GATHER[clip] }; // 收球、停步加快，起跳到出手維持真人速度
  p.sh = { t: 0, T: secTo(A, 'rel'), up: null, win: shotWindow(p, d, nearestOpp(p)[1], three, v > 2) }; if (isUser(p)) setZone(p.sh.win / p.sh.T); notifyShot(p);
}
const METER = 1.18; // 力道條全長＝理想出手時間的 1.18 倍
// 弧形力道條：小籃球沿著弧線往上跑，在綠色區放開
function setZone(w) { $('meter').classList.remove('flash'); setMeter(0); $('mz').setAttribute('stroke-dasharray', `0 ${((1 - w) / METER * 100).toFixed(2)} ${(2 * w / METER * 100).toFixed(2)} 200`); }
function setMeter(u) { u = clamp(u, 0, 1); $('mf').setAttribute('stroke-dasharray', `${(u * 100).toFixed(2)} 200`); const a = (-38 + 76 * u) * D2R; $('mb').setAttribute('transform', `translate(${(-40 + 84 * Math.cos(a)).toFixed(2)} ${(64 - 84 * Math.sin(a)).toFixed(2)}) rotate(${(u * 300).toFixed(0)})`); }
// 上籃片段：along／right＝出手時身體相對籃框的位置（沿路線方向／路線右側）、yaw＝出手時身體朝向相對路線
const LU = { lu1: { from: [15, 32], along: -0.10, right: 0.58, yaw: 91, rate: 1.14, smax: 1.4 }, lu2: { from: [12, 34], along: -0.74, right: 0.10, yaw: 44, rate: 1.32, smax: 1.45 }, lu3: { from: [13, 40], along: 0.42, right: 0.30, yaw: -51, rate: 1.2, smax: 1.35 } };
function pathPlan(p, name, mir, rim, U) { // 算出從現在位置到出手點的路線、最合適的切入幀與步幅
  const sg = mir ? -1 : 1; let ux = rim.x - p.pos.x, uz = rim.z - p.pos.z, l = hyp(ux, uz) || 1, T; ux /= l; uz /= l;
  for (let i = 0; i < 4; i++) { const rx = -uz * sg, rz = ux * sg; T = { x: rim.x + ux * U.along * p.scale + rx * U.right * p.scale, z: rim.z + uz * U.along * p.scale + rz * U.right * p.scale }; ux = T.x - p.pos.x; uz = T.z - p.pos.z; l = hyp(ux, uz) || 1; ux /= l; uz /= l; }
  const c = db.by[name], rel = Math.round(c.s + (c.i.rel ?? c.i.apex)), an = p.A.an, D_ = {}; let best = null; for (let f = c.s + U.from[0]; f <= c.s + U.from[1]; f++) { db.rootDelta(f, rel, mir, D_); const n = hyp(D_.x, D_.z) * p.A.k, sc = l / Math.max(0.2, n), e = Math.log(sc), cost = e * e * 9 + an.poseCost(f, mir) * 0.05 + (f - c.s - U.from[0]) * 0.002; if (!best || cost < best.cost) best = { cost, f: f - c.s, sc, n }; }
  return { ...best, T, yaw: Math.atan2(ux, uz) + U.yaw * D2R * sg, dist: l, ux, uz };
}
function startShot(p) {
  if (!canAct(p) || ball.holder !== p) return;
  if (p.A.bl.fly && !p.post) { p.queue = { fn: () => startShot(p), t: 0.24, shot: true }; return; } // 球還在地上彈：等球回到手上再收球出手
  const d = distB(p), [nd0, cd] = nearestOpp(p), bx = basketX(p.team), B = V3(bx - p.pos.x, 0, -p.pos.z).normalize(), v = speedOf(p), toward = p.vel.x * B.x + p.vel.z * B.z;
  if (p.post) { const L = V3(B.z, 0, -B.x), lat = isUser(p) ? inp.x * L.x + inp.z * L.z : (Math.random() < 0.6 ? (Math.random() < 0.5 ? 1 : -1) : 0); p.post = null; if (Math.abs(lat) > 0.4 && d < 4.4) return hookShot(p, Math.sign(lat)); return jumpShot(p, true); }
  const wantBack = isUser(p) ? (inp.mag > 0.5 && inp.x * B.x + inp.z * B.z < -0.5) : (cd < 1.2 && v < 1.5 && Math.random() < 0.3);
  if (d < 1.9 && toward < 2) return closeShot(p);
  if (d < 5.7 && toward > 1.6 && toward > v * 0.62) return layup(p);
  jumpShot(p, wantBack && v < 2.4);
}
// 離籃框還太遠、收球兩步搆不到：先照原本速度再運一兩步，距離剛好才收球起跳（不會劈腿跨大步）
function approach(p, P, fn) { if (P.sc <= 1.42 || !p.drib || (p.appr && p.appr.t > 0.75)) { p.appr = null; return false; } if (!p.appr) p.appr = { t: 0 }; p.appr.fn = fn; p.appr.x = P.ux; p.appr.z = P.uz; return true; }
function layup(p) {
  const s = S.attack[p.team], bx = basketX(p.team), rim = V3(bx, RIM_H, 0), d = distB(p), cd = nearestOpp(p)[1], lat = p.pos.z * s, user = isUser(p); // lat>0：從進攻方的右側切入
  const reach = RIM_H + 0.17 - p.reach, can = p.canDunk && reach < 0.97 * p.jmp && p.sta > 0.28 && speedOf(p) > 2.6, dunk = p.forceStyle || (can && (user ? inp.sprintHeld : d < 5 && cd > 0.8 && Math.random() < (p.slash ? 0.34 : 0.2)));
  if (dunk) return runDunk(p);
  let mir = Math.abs(lat) < 0.7 ? p.A.hand === 0 : lat < 0, name = Math.abs(lat) < 1.3 && Math.abs(bx - p.pos.x) > 1.5 ? (Math.random() < 0.5 ? 'lu2' : 'lu1') : 'lu1'; p.reverse = false;
  if (user && inp.mag > 0.5 && Math.abs(p.pos.x) > HX - 3.4 && Math.sign(inp.z) === -Math.sign(p.pos.z) && Math.abs(p.pos.z) > 0.8) { p.reverse = true; name = 'lu1'; tutEv('reverse'); setTimeout(() => say('反手上籃！', 1), 500); }
  const U = { ...LU[name] }; if (p.reverse) { U.along = 0.55; U.right = 0.5; }
  const P = pathPlan(p, name, mir, rim, U); if (approach(p, P, () => layup(p))) return; if (P.sc > 1.9) return jumpShot(p, false); if (p.drib) pickUp(p); p.released = false; p.shotKind = 'layup'; p.sh = null;
  const A = act(p, 'layup', name, { mir, from: P.f, key: 'rel', tgt: { x: P.T.x, z: P.T.z, yaw: P.yaw }, gain: 1.5, scale: clamp(P.sc, 0.74, 1.24), rate: U.rate, hs: p.jmp, on: k => { if (k === 'rel' && !p.released && !p.clutched && ball.holder === p) releaseShot(p); if (k === 'land') p.landT = 0.2; } });
  A.maxWarp = 3.2; p.clutched = false; A.to = Math.min(A.to, A.ev.land + 11); p.euro = null; notifyShot(p);
}
// 籃下：不跑動，雙腳起跳直接放進（或雙手灌籃）
function closeShot(p) {
  const bx = basketX(p.team), s = S.attack[p.team], cd = nearestOpp(p)[1], reach = RIM_H + 0.17 - p.reach, dk = p.forceStyle || (p.canDunk && reach < 0.86 * p.jmp && p.sta > 0.3 && (isUser(p) ? inp.sprintHeld || p.role >= 3 : cd > 0.7 && Math.random() < (cd > 1.2 ? 0.26 : 0.08))); if (dk) return standDunk(p);
  if (p.drib) pickUp(p); p.shotKind = 'layup'; p.released = false; p.sh = null; const mir = p.pos.z * s < -0.25, hand = mir ? 0 : 1; let ox = p.pos.x - bx, oz = p.pos.z; if (ox * s > -0.12) ox = -s * 0.12; if (hyp(ox, oz) < 0.35) ox = -s * 0.5; const ol = hyp(ox, oz), yaw = Math.atan2(-ox, -oz), T = V3(bx + ox / ol * 0.92, 0, oz / ol * 0.92);
  const A = act(p, 'layup', 'jp1', { keepBall: true, from: 6, mir, key: 'apex', tgt: { x: T.x, z: T.z, yaw }, gain: 1.6, rate: 1.08, hs: 0.85 * p.jmp, on: k => { if (k === 'land') p.landT = 0.2; } }); A.maxWarp = 3.4; handPath(p, hand, (u, q, R) => { const f = p.A.an.f - A.c.s, off = evFrame('jp1', 'off'), ap = evFrame('jp1', 'apex'), h = smooth(off - 3, ap - 1, f); return { up: h, two: 1 - smooth(off + 1, off + 5, f), done: f >= ap - 1.5 }; }); notifyShot(p);
}
function hookShot(p, side) { // side：沿著籃框方向的左(+)右(-)側出手
  const bx = basketX(p.team), yaw = dirTo(p, bx, 0), mir = side < 0; if (p.drib) pickUp(p); p.shotKind = 'hook'; p.released = false; p.sh = null; p.fade = false; act(p, 'shoot', 'lu4', { mir, from: 30, key: 'rel', tgt: { yaw: yaw + (mir ? -1 : 1) * 52 * D2R }, gain: 1.7, rate: 1.35, scale: 0.55, on: k => { if (k === 'rel' && !p.released && ball.holder === p) releaseShot(p); if (k === 'land') p.landT = 0.2; } }); notifyShot(p);
}
// 球的路徑由程式指定（籃下放球、灌籃）：手和手臂用 IK 跟著球
function handPath(p, hand, fn) { p.A.bl.m = 'path'; p.A.bl.src = 'p'; const c = V3(); p.A.path = (dt, q) => { const A = p.A, an = A.an, y = an.root.yaw, sn = Math.sin(y), cs = Math.cos(y), k = A.k, P = A.body.P, r = fn(0, q), sh = (hand ? BN.RArm : BN.LArm) * 3, sd = hand ? -1 : 1, U = BN.UpperChest * 3, lx = P[U] + sn * 0.33 * k, ly = P[U + 1] - 0.18 * k, lz = P[U + 2] + cs * 0.33 * k, L = (A.aA + A.aB) * 0.96 + 0.06 * k; c.set(P[sh] + sn * 0.16 * k + cs * sd * 0.02, P[sh + 1] + L, P[sh + 2] + cs * 0.16 * k - sn * sd * 0.02); q[0] = lerp(lx, c.x, r.up); q[1] = lerp(ly, c.y, r.up) + Math.sin(r.up * Math.PI) * 0.05; q[2] = lerp(lz, c.z, r.up); if (r.done && !p.released && ball.holder === p) { p.pathRel = true; } return { l: hand ? r.two : 1, r: hand ? 1 : r.two, up: r.up }; }; }

// 拉桿：跳起來後把球收回胸前，換另一隻手再放
function clutchLayup(p) {
  const A = p.A, an = A.an, e = an.act && an.act.ev; if (p.clutched || p.released || !e || !an.act.air || an.f > e.land - 7) return; p.clutched = true; tutEv('clutch'); an.act.hs *= 1.16; const hand = an.mir ? 1 : 0, P0 = [A.bl.x, A.bl.y, A.bl.z], c = V3(), left = (e.land - an.f) / 30 / an.act.r, k0 = clamp(left / 0.46, 0.6, 1.15); let t = 0; A.bl.m = 'path'; A.bl.src = 'p'; A.bl.ox = A.bl.oy = A.bl.oz = 0;
  A.path = (dt, q) => { t += dt / k0; const y = an.root.yaw, sn = Math.sin(y), cs = Math.cos(y), k = A.k, P = A.body.P, U = BN.UpperChest * 3, sh = (hand ? BN.RArm : BN.LArm) * 3, sd = hand ? -1 : 1, dn = smooth(0, 0.14, t), up = smooth(0.17, 0.36, t), L = (A.aA + A.aB) * 0.95 + 0.06 * k, bx = basketX(p.team); c.set(P[sh] + sn * 0.2 * k + cs * sd * 0.05, P[sh + 1] + L, P[sh + 2] + cs * 0.2 * k - sn * sd * 0.05); const lx = P[U] + sn * 0.3 * k, ly = P[U + 1] - 0.22 * k, lz = P[U + 2] + cs * 0.3 * k; q[0] = lerp(lerp(P0[0], lx, dn), c.x, up); q[1] = lerp(lerp(P0[1], ly, dn), c.y, up); q[2] = lerp(lerp(P0[2], lz, dn), c.z, up); if (t > 0.37 && !p.released && ball.holder === p) p.pathRel = true; const o = 1 - smooth(0.17, 0.24, t); return { l: hand ? o : 1, r: hand ? 1 : o, up }; };
}
