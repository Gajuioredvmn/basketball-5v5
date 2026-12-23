
// ================= 灌籃 =================
const DUNKS = { one: ['單手灌籃', 7.0], two: ['雙手暴扣', 7.4], windmill: ['風車灌籃', 8.6], '360': ['360 轉身灌籃', 9.0], reverse: ['背扣', 8.3] };
const RIMV = s => V3(s * BASKET_X, RIM_H, 0);
const DCLIP = { one: ['gd1', 'gd2'], two: ['gd6'], windmill: ['gd3'], '360': ['gd4'], reverse: ['gd5'] };
function runDunk(p) {
  const s = S.attack[p.team], rim = RIMV(s), lat = p.pos.z * s, left = Math.abs(lat) < 0.8 ? p.A.hand === 0 : lat < 0; let style = p.forceStyle, K = p.appr && p.dkpick && (!style || p.dkpick.style === style) ? p.dkpick : null; p.forceStyle = null;
  if (!K) {
    let L; const own = !style && sig(p, 'dD');
    if (own) { // 招牌灌籃；籃下有人就在空中拉桿再灌；沒人追的快攻偶爾秀大風車、背扣、轉身灌
      const rg = rimGuard(p), cd = nearestOpp(p)[1], alone = !rg && cd > 2.6, base = Math.abs(p.pos.x - rim.x) < 1.6 && Math.abs(p.pos.z) > 1.6; L = [[own, rg ? 0.5 : 0], [sig(p, 'dE'), rg ? -0.5 : alone ? 0.1 : 0.55]]; if (alone && p.slash) L.push(['gd3', 0.25], ['gd4', 0.45]); if (base || (alone && Math.random() < 0.3)) L.push(['gd5', base ? -0.3 : 0.3]);
    } else L = (DCLIP[style || (style = Math.random() < 0.6 ? 'one' : 'two')]).map(n => [n, 0]);
    if (p.forceDK) L = [[sig(p, p.forceDK) || p.forceDK, 0]];
    for (const [n, w] of L) { const U = glParam(n), j = db.by[n].j, mir = j ? (!!p.lefty) !== (Math.abs(lat) > 2.2 && (lat < 0) !== !!p.lefty && !U.two) : U.two ? lat < 0 : left !== !!U.left, P = pathPlan(p, n, mir, rim, U), c = P.cost + w + rand(0, 0.6); if (!K || c < K.c) K = { n, U, mir, P, c, style: style || (j ? j.lb : { gd3: 'windmill', gd4: '360', gd5: 'reverse' }[n]) || 'one' }; }
  } else K.P = pathPlan(p, K.n, K.mir, rim, K.U);
  const { n, U, mir, P } = K; p.dkpick = K; if (approach(p, P, () => runDunk(p))) return; p.dkpick = null; if (p.drib) pickUp(p); dunkGo(p, n, { mir, from: P.f, tgt: { x: P.T.x, z: P.T.z, yaw: P.yaw }, scale: clamp(P.sc, 0.72, 1.24), rate: U.rate }, K.style, P);
}
function standDunk(p) { const own = sig(p, 'dS'), n = own || 'gd7', mir = !!(own && p.lefty), sg = mir ? -1 : 1, s = S.attack[p.team], yaw = dirTo(p, s * BASKET_X, 0), U = glParam(n), ux = Math.sin(yaw), uz = Math.cos(yaw), T = V3(s * BASKET_X + ux * U.along * p.scale - uz * sg * U.right * p.scale, 0, uz * U.along * p.scale + ux * sg * U.right * p.scale); p.forceStyle = null; if (p.drib) pickUp(p); dunkGo(p, n, { mir, from: own ? U.from[0] + 1 : 6, tgt: { x: T.x, z: T.z, yaw: yaw + U.yaw * D2R * sg }, rate: U.rate }, own ? db.by[n].j.lb : 'two', { T, ux, uz }); }
function dunkGo(p, clip, o, style, P) {
  const A0 = p.A.an, s = S.attack[p.team], rim = RIMV(s), need = RIM_H + 0.2 - p.reach, peak = A0.airPeak(clip), hs = clamp(need / peak, 0.92, 2.3), U = glOf(clip); p.shotKind = 'dunk'; p.released = false; p.sh = null;
  const hand = !!U.left !== !!o.mir ? 0 : 1, two = !!U.two, A = act(p, 'dunk', clip, { ...o, key: 'rel', gain: 1.6, hs, on: k => { if (k === 'land') p.landT = 0.25; }, end: () => { p.dunk = null; p.A.an.pin = null; p.A.fix = null; } }); A.maxWarp = 4;
  p.dunk = { style, hand, two, t: 0, slam: false, dir: V3(-P.ux, 0, -P.uz), rim }; const e = A.ev;
  // 球跟著真人的手，快到籃框時修正到籃框正上方，再往下扣進去
  p.A.fix = q => { if (p.released) return; const f = p.A.an.f, go = smooth(e.rel - 7, e.rel - 0.4, f), dn = smooth(e.rel + 0.2, e.rel + 2.6, f), d0 = p.dunk ? p.dunk.dir : V3(); q[0] = lerp(q[0], rim.x + d0.x * 0.04, go); q[1] = lerp(q[1], RIM_H + 0.2, go) - dn * 0.36; q[2] = lerp(q[2], d0.z * 0.04, go); if (f >= e.rel + 1.7 && ball.holder === p) p.pathRel = true; };
  notifyShot(p);
}
// 灌進後抓框：身體吊在籃框下，再放手落地
function startHang(p) {
  const A = p.A, an = A.an, d = p.dunk; if (!d || !an.act) return; const P = A.body.P, two = d.two, sh = two ? (P[BN.LArm * 3 + 1] + P[BN.RArm * 3 + 1]) / 2 : P[(d.hand ? BN.RArm : BN.LArm) * 3 + 1], drop = sh - P[1];
  p.action = 'hang'; p.actT = 0; d.t = 0; d.T = two ? 0.6 : 0.42; d.from = { x: P[0], y: P[1], z: P[2] }; d.to = { x: d.rim.x + d.dir.x * 0.44, y: RIM_H + 0.03 - (A.aA + A.aB) * 0.97 - 0.05 * A.k - drop, z: d.dir.z * 0.44 }; an.act.hold = { f: 0, r: 0.12 }; an.pin = { ...d.from }; d.side = V3(-d.dir.z, 0, d.dir.x);
}
function updateHang(p, dt) {
  const d = p.dunk, A = p.A, an = A.an; if (!d || !an.pin) return; d.t += dt; const u = smooth(0, 0.13, d.t), sw = Math.sin(d.t * 7) * 0.05 * Math.min(1, d.t * 4); an.pin.x = lerp(d.from.x, d.to.x, u) + d.dir.x * sw; an.pin.z = lerp(d.from.z, d.to.z, u) + d.dir.z * sw; an.pin.y = lerp(d.from.y, d.to.y, u); an.root.x = an.pin.x; an.root.z = an.pin.z;
  for (let h = 0; h < 2; h++) if (d.two || h === d.hand) { const g = d.two ? (h ? -0.14 : 0.14) : 0, sd = d.side; A.reach[h] = { x: d.rim.x + d.dir.x * RIM_R + sd.x * g, y: RIM_H + 0.035, z: d.dir.z * RIM_R + sd.z * g, w: 1, hl: 0.012, n: [d.dir.x * -0.55, -0.6, d.dir.z * -0.55] }; }
  if (d.t > d.T) { A.reach[0] = A.reach[1] = null; an.unpin(); if (an.act) { an.act.hold = null; an.act.on = k => { if (k === 'land') p.landT = 0.3; }; } p.action = 'dunk'; }
}

// ================= 傳球 =================
function passTarget(p, dir) { let best = null, bs = 1e9; for (const t of teams[p.team]) { if (t === p) continue; const dx = t.pos.x - p.pos.x, dz = t.pos.z - p.pos.z, d = hyp(dx, dz); let s = d * 0.05; if (dir) { const a = Math.acos(clamp((dx * dir.x + dz * dir.z) / (d || 1), -1, 1)); s += a * 2.2; } if (s < bs) { bs = s; best = t; } } return best; }
function passKind(p, to) {
  const d = hyp(to.pos.x - p.pos.x, to.pos.z - p.pos.z); if (p.post || d > 10.5) return 'passO';
  for (const q of opp(p)) { const ax = to.pos.x - p.pos.x, az = to.pos.z - p.pos.z, t = ((q.pos.x - p.pos.x) * ax + (q.pos.z - p.pos.z) * az) / (d * d); if (t > 0.2 && t < 0.8 && hyp(p.pos.x + ax * t - q.pos.x, p.pos.z + az * t - q.pos.z) < 1.1 && d < 8.5) return 'passB'; }
  return 'passC';
}
const PS = [['ps1', 2.5, -4], ['ps2', 10, 10], ['ps3', 10, -13]], PSO = ['gps1', 17, 18], PSL = ['gps3', 13, 22];
function doPass(p, to, speed = 12.5) {
  if (!to || ball.holder !== p || p.action || !p.A) return; if (p.A.bl.fly) { p.queue = { fn: () => doPass(p, to, speed), t: 0.3 }; return; }
  const kind = passKind(p, to), [clip, from, az] = kind !== 'passO' ? PS[(p.num + (kind === 'passB' ? 1 : 0)) % 3] : hyp(to.pos.x - p.pos.x, to.pos.z - p.pos.z) > 11 ? PSL : PSO, yaw = () => dirTo(p, to.pos.x + to.vel.x * 0.3, to.pos.z + to.vel.z * 0.3) - az * D2R; p.passTo = to; p.passSpd = speed; p.passKind = kind; if (p.drib) pickUp(p); p.post = null;
  const rel = () => { if (ball.holder === p && p.passTo) throwPass(p); };
  const turn = Math.abs(wrap(yaw() - p.facing));
  if (speedOf(p) < 1.5 && turn < 2.0) { const A = act(p, 'pass', clip, { from, key: 'rel', tgt: { yaw: yaw() }, gain: 2.2, rate: 1.15, on: k => { if (k === 'rel') rel(); } }); A.az = yaw; A.to = A.ev.rel + 9; }
  else { p.action = 'pass'; p.actT = 0; p.passYaw = yaw; const O = p.A.an.overlay(clip, { from, rate: 1.25, inT: 0.07, outT: 0.2, to: evFrame(clip, 'rel') + 8, on: k => { if (k === 'rel') rel(); }, end: () => { if (p.action === 'pass') p.action = null; } }); O.yaw = yaw(); p.A.bl.m = 'ov'; }
}
function throwPass(p) {
  const to = p.passTo, speed = p.passSpd, kind = p.passKind; p.passTo = null; const scr = S.screen[to.team], rolling = to.cutting > 0 || (scr && scr.screener === to && scr.stage === 'roll');
  if (S.phase === 'live' && to.canDunk && to.sta > 0.3 && rolling && canAct(to) && distB(to) < 4.4 && distB(p) > 3.5 && nearestOpp(to)[1] > 1.2 && (isUser(p) ? inp.sprintHeld : Math.random() < 0.12)) return lobPass(p, to);
  const b = p.A.bl, from = V3(b.x, Math.max(b.y, (kind === 'passB' ? 0.95 : 1.1) * p.scale), b.z); let tgt = V3(to.pos.x, 0, to.pos.z); const d = hyp(tgt.x - from.x, tgt.z - from.z);
  let T = clamp(d / (speed * (0.9 + 0.1 * p.pass) * (kind === 'passB' ? 0.85 : 1)), 0.18, 1.35); tgt.addScaledVector(to.vel, T * 0.92); tgt.x += Math.sin(to.facing) * 0.3; tgt.z += Math.cos(to.facing) * 0.3; tgt.y = 1.22 * to.scale; tgt.x = clamp(tgt.x, -HX + 0.6, HX - 0.6); tgt.z = clamp(tgt.z, -HZ + 0.6, HZ - 0.6);
  let v = tgt.clone().sub(from).divideScalar(T); v.y += 0.5 * G * T; let bounce = false;
  if (kind === 'passB') { const Dd = hyp(tgt.x - from.x, tgt.z - from.z), vh = Dd / T; let best = null; for (let f = 0.45; f <= 0.8; f += 0.05) { const T1 = f * Dd / vh, T2 = (1 - f) * Dd / (0.88 * vh), u = (1.0 - BALL_R + 0.5 * G * T2 * T2) / T2, vimp = u / 0.76, vy0 = -vimp + G * T1, err = Math.abs(from.y + vy0 * T1 - 0.5 * G * T1 * T1 - BALL_R); if (!best || err < best.err) best = { err, vy0, T: T1 + T2 }; } v = V3((tgt.x - from.x) / Dd * vh, best.vy0, (tgt.z - from.z) / Dd * vh); T = best.T; bounce = true; tgt.y = 1.0; }
  releaseBall(p, 'pass'); ball.pos.copy(from); ball.vel.copy(v); ball.pass = { from: p, to, t: 0, T, tried: new Set(), bounce, tgt: tgt.clone() };
  if (S.phase === 'live' && S.fc && !isUser(p)) { if (p.role <= 2 && distB(p) > 5 && Math.random() < 0.3) { p.cutting = 1.5; p.cutSide = clamp(-p.pos.z * 0.2, -1, 1); } else { p.relocT = 3; p.reloc = [rand(-1.5, 1.0), (to.pos.z > p.pos.z ? -1 : 1) * rand(1.0, 2.2)]; } } p.noGrabT = 0.35;
}
function lobPass(p, to) {
  const bx = basketX(to.team), dir = V3(to.pos.x - bx, 0, to.pos.z); if (dir.x * S.attack[to.team] > -0.2) dir.x = -S.attack[to.team]; dir.normalize(); const b = p.A.bl, from = V3(b.x, Math.max(b.y, 1.5 * p.scale), b.z), tgt = V3(bx + dir.x * 0.5, RIM_H + 0.32, dir.z * 0.5), T = clamp(from.distanceTo(tgt) / 9, 0.85, 1.2), v = tgt.clone().sub(from).divideScalar(T); v.y += 0.5 * G * T;
  releaseBall(p, 'pass'); ball.pos.copy(from); ball.vel.copy(v); ball.pass = { from: p, to, t: 0, T, tried: new Set(), lob: true, tgt: tgt.clone() }; to.oop = { t: 0, T, spot: V3(bx + dir.x * 0.62, 0, dir.z * 0.62), dir }; p.noGrabT = 0.4;
}

function dunkFromAir(p, o) {
  const A = p.A, an = A.an, rim = RIMV(S.attack[p.team]), e = an.act.ev, P0 = [ball.pos.x, ball.pos.y, ball.pos.z], d0 = o.dir.clone(); let t = 0; p.action = 'dunk'; p.actT = 0; p.shotKind = 'dunk'; p.released = false; p.sh = null; p.reachBall = null; p.dunk = { style: 'two', hand: 1, two: true, t: 0, dir: d0, rim }; A.bl.m = 'path'; A.bl.src = '';
  A.path = (dt, q) => { t += dt; const u = smooth(0, 0.15, t), dn = smooth(0.15, 0.25, t); q[0] = lerp(P0[0], rim.x + d0.x * 0.05, u); q[1] = lerp(P0[1], RIM_H + 0.27, u) - dn * 0.42; q[2] = lerp(P0[2], d0.z * 0.05, u); if (t > 0.21 && !p.released && ball.holder === p) p.pathRel = true; return { l: 1, r: 1, up: 1, dir: [d0.x * 0.75, 0.62, d0.z * 0.75] }; };
}
