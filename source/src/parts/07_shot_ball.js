
// ================= 出手與球物理 =================
function notifyShot(shooter) { const near = nearestOpp(shooter)[0];
  // 上籃或灌籃：起步時人還在三四公尺外，原本只通知他身邊 2.6 公尺內的防守者（而且只有離他最近的那個比較會跳，通常是被甩在身後的人），
  // 站在籃下的人就看著他放進去。找一個擋得到的人：比出手的人靠近籃框、離「他和籃框之間、框前 0.9 公尺」那一點最近（3.4 公尺內）、不是玩家操作的。
  // 這段時間他跑到那一點（defenseSpot 的 rimT），出手的人到的時候起跳封
  if (shooter.action === 'layup' || shooter.action === 'dunk') { const bx = basketX(shooter.team), A = shooter.act, rel = A ? secTo(A, A.ev.rel ? 'rel' : 'apex') : 0.5, sx = shooter.pos.x - bx, sz = shooter.pos.z, sl = hyp(sx, sz) || 1, mx = bx + sx / sl * Math.min(0.9, sl * 0.5), mz = sz / sl * Math.min(0.9, sl * 0.5); let rp = null, rd = 3.4;
    for (const q of opp(shooter)) { if (isUser(q) || !canAct(q) || downed(q) || (hyp(q.pos.x - bx, q.pos.z) > sl + 0.2 && sl > 1.6)) continue; const r = hyp(q.pos.x - mx, q.pos.z - mz); if (r < rd) { rd = r; rp = q; } }   // 出手的人已經在框下（接到就放）：不限「比他靠近籃框」，附近的人都算
    if (rp) { rp.rimT = rel + 0.25; rp.contestT = Math.max(0.03, rel - 0.40 + rand(0.0, 0.14) * D().react); rp.contestOf = shooter; } }
  for (const q of opp(shooter)) { if (q.rimT > 0 && q.contestOf === shooter) continue; if (isUser(q)) continue; const d = hyp(q.pos.x - shooter.pos.x, q.pos.z - shooter.pos.z); if (d < 2.6) { const A = shooter.act, rel = A ? secTo(A, A.ev.rel ? 'rel' : 'apex') : 0.5; q.contestT = Math.max(0.03, rel - 0.42 + rand(0.0, 0.16) * D().react); q.contestOf = shooter; } else if (q === near && d < 4.6 && canAct(q)) { q.closeT = 0.9; q.contestT = 0.12; q.contestOf = shooter; } /* 離比較遠：衝過去、手舉高 */ } }
function meterFlash(kind) { S.meterHold = 0.55; if (kind === 'perfect') { sfx.perfect(); buzz(35); if (S.phase !== 'live' && S.phase !== 'ft') cast(['perfect'], { pri: 4, ttl: 0.2, pr: 0.45, cd: 6 }); } else buzz(12); const m = $('meter'); m.dataset.r = kind; m.classList.add('flash'); clearTimeout(meterFlash.t); meterFlash.t = setTimeout(() => m.classList.remove('flash'), 550); }
// 出手落點（相對籃框中心，單位公尺；數值用彈跳模擬挑過）：進球＝空心或打後框滾進；沒進＝短打前框、長打後框、偏左右
function aimShot(tgt, toS, perp, d, make, perfect, err) {
  const go = (along, side) => tgt.addScaledVector(toS, -along).addScaledVector(perp, side), sg = Math.random() < 0.5 ? 1 : -1; // along>0＝長
  if (make) { if (perfect || Math.random() < 0.55) go(rand(0, 0.035), rand(-0.015, 0.015)); else if (Math.random() < 0.7) go(rand(0.08, 0.15), rand(-0.02, 0.02)); else go(rand(0.02, 0.05), sg * rand(0.035, 0.065)); return; }
  const far = d > 9 ? rand(0, 0.35) : 0, r = Math.random(), long = err ? err > 0 : r >= 0.4 && r < 0.78, short = err ? err < 0 : r < 0.4;
  if (short) go(-rand(d < 3.5 ? 0.24 : 0.2, 0.3) - far, rand(-0.04, 0.04)); else if (long) go((d < 5 || Math.random() < 0.5 ? rand(0.335, 0.385) : rand(0.236, 0.262)) + far, rand(-0.03, 0.03)); else go(rand(-0.03, 0.03), sg * (rand(d < 3.5 ? 0.2 : 0.17, 0.25) + far));
}
// 出手後手臂停在高處、手腕下壓，看著球到籃框才放下
// 出手後手舉著看球：手臂照片段裡「舉著、慢慢放鬆一點」的那一段播（不是完全定格），球碰到籃框或時間到就放下
function followThrough(p) { const A = p.A.an.act; if (!A || A.ev.rel == null) return; const f = A.ev.rel - A.c.s + 4, j = A.c.j, max = Math.min(j?.fh||1.25, .56+.095*Math.sin(p.A.an.handSeed||0)), to = Math.max(f + 2.4, Math.min(j && j.ft != null ? j.ft : f + 2.4, A.c.e - A.c.s - 2)); p.follow = { clip: A.name, mir: A.mir, at: A.ev.rel + 4, f, to, rate: clamp((to - f) / (30 * max), 0.05, 0.6), t: 0, O: null, max }; }
function updateFollow(p, dt) {
  const F = p.follow, an = p.A.an; if (!F.O) { if (an.act && an.f < F.at) return; if (an.ov || (p.action && !['shoot', 'ftshoot'].includes(p.action))) { p.follow = null; return; } F.O = an.overlay(F.clip, { from: F.f, to: F.to, rate: F.rate, mir: F.mir, arms: true, inT: 0.1, outT: 0.23 }); return; }
  F.t += dt; if (an.ov !== F.O) { p.follow = null; return; } if ((ball.state !== 'shot' && F.t > Math.min(0.3, F.max)) || (ball.missed && F.t > 0.45) || F.t > F.max || speedOf(p) > 1.4 || hyp(an.goal.vx, an.goal.vz) > 1.8 || (p.action && !['shoot', 'ftshoot'].includes(p.action))) { F.O.out = true; p.follow = null; }   // 一開始跑（搶籃板、回防）手就放下，不會舉著手邊走
}
function releaseShot(p) {
  p.released = true; if (p.shotKind === 'jump') followThrough(p); const kind = p.shotKind, bx = basketX(p.team), s = S.attack[p.team], b = p.A.bl, from = V3(b.x, b.y, b.z), d = hyp(p.pos.x - bx, p.pos.z), three = kind === 'jump' && isThreeSpot(p.shotX ?? p.pos.x, p.shotZ ?? p.pos.z, p.team), [nd, cd] = contest(p), user = isUser(p), q = p.sh;
  let prob = shotProb(p, d, kind === 'hook' ? cd * 1.6 : cd, three, kind); p.shotGrade = null; p.timingErr = 0;
  if (kind === 'jump') {
    if (user && q && q.tap) { p.shotGrade = null; } else if (user && q) { const err = (q.up ?? q.t) - q.T; p.timingErr = err; if (Math.abs(err) <= q.win) { p.shotGrade = 'perfect'; tutEv('perfect'); prob = cd < 0.9 ? 0.72 : cd < 1.5 ? 0.88 : 0.97; if (d > 8.6) prob *= clamp(1 - (d - 8.6) * 0.16, 0.05, 0.9); meterFlash('perfect', p); } else if (Math.abs(err) <= q.win * 2.3) { p.shotGrade = 'good'; prob += 0.05; meterFlash('good'); } else { p.shotGrade = 'bad'; prob *= 0.45; meterFlash('bad'); } }
    else prob += (D().ai - 1) * 0.6 * (1 - openness(cd)) + rand(-0.03, 0.03);   // 難度主要影響有人防守的球；空檔不管哪個難度都該常進
    if (p.fade) prob += cd < 1.4 ? 0.06 : -0.04;
  } else if (p.team === 1) prob += (D().ai - 1) * 0.4 * (1 - openness(cd));
  let fouled = false; if (nd && !p.fade && cd < 0.85 && (airborne(nd) || nd.action === 'contest' || nd.action === 'steal' || nd.action === 'block')) { const fc = (kind === 'jump' ? 0.2 : 0.26) * (cd < 0.6 ? 1.3 : 1); if (Math.random() < fc) { fouled = true; prob -= 0.12; } }
  prob = clamp(prob, 0.02, p.shotGrade === 'perfect' ? 0.97 : kind === 'dunk' ? 0.99 : 0.96); let make = Math.random() < prob; if (kind === 'dunk' && p.dunk && p.dunk.mk != null) make = p.dunk.mk; if (p.forceMake != null) { make = p.forceMake; p.forceMake = null; }
  (window.__shots = window.__shots || []).push({ k: kind, d: +d.toFixed(1), cd: +cd.toFixed(1), p: +prob.toFixed(2), make, team: p.team, res: null, role: p.role, three, sc: +S.shotClock.toFixed(0), y: +from.y.toFixed(2), h: +hyp(from.x - bx, from.z).toFixed(2), c: p.act ? p.act.c.n : '' }); ball.shotRec = window.__shots[window.__shots.length - 1];
  const rimC = V3(bx, RIM_H, 0), tgt = rimC.clone(), toShooter = V3(from.x - bx, 0, from.z); if (toShooter.length() < 0.05) toShooter.set(-s, 0, 0); toShooter.normalize(); const perp = V3(-toShooter.z, 0, toShooter.x);
  if (kind === 'jump') aimShot(tgt, toShooter, perp, d, make, p.shotGrade === 'perfect', p.shotGrade && p.shotGrade !== 'perfect' ? p.timingErr : 0);
  else if (make) { tgt.x += rand(-0.03, 0.03); tgt.z += rand(-0.03, 0.03); }
  else { const r = Math.random(), m = kind === 'layup' ? rand(0.26, 0.34) : rand(0.335, 0.385); if (r < 0.45) tgt.addScaledVector(toShooter, kind === 'layup' ? m : rand(0.24, 0.3)); else if (r < 0.8) tgt.addScaledVector(toShooter, -m); else tgt.addScaledVector(perp, (kind === 'layup' ? m : rand(0.2, 0.25)) * (Math.random() < 0.5 ? 1 : -1)); }
  S.stats[p.team].fga++; p.st.fga++; if (three) { S.stats[p.team].tpa++; p.st.tpa++; } ball.hRec = { team: p.team, num: p.num, dep: HX - p.pos.x * s, v: p.pos.z * s, three, made: false }; (S.shots = S.shots || []).push(ball.hRec);
  releaseBall(p, 'shot'); ball.rimTouched = false; ball.missed = false; ball.shot = { team: p.team, shooter: p, three, t: 0, tried: new Set(), kind, make, cd, buzzer: S.clock < 1.2, glow: user && p.shotGrade === 'perfect' }; for (const o of players) o.keyT = 0; p.noGrabT = 0.5; ball.netV = kind === 'dunk' ? 5 : 2.4;
  if (kind === 'dunk') {
    ball.pos.set(bx + clamp(from.x - bx, -0.1, 0.1), Math.max(from.y, RIM_H + (make ? 0.02 : 0.06)), clamp(from.z, -0.1, 0.1)); ball.vel.set((bx - ball.pos.x) * (make ? 8 : 3), make ? -7 : 2.4, -ball.pos.z * (make ? 8 : 3)); if (!make) ball.vel.addScaledVector(toShooter, 2.6); ball.prevY = ball.pos.y;
    let blk = null; if (!make) { ball.missed = true; let bd = 0.5; for (const q of opp(p)) { if (!airborne(q)) continue; const dH = topHand(q).distanceTo(from); if (dH < bd) { bd = dH; blk = q; } } }
    if (blk) { const away = V3(from.x - bx, 0, from.z); if (away.length() < 0.05) away.copy(toShooter); away.normalize(); ball.pos.copy(from); ball.vel.set(away.x * rand(3, 5) + rand(-1.5, 1.5), rand(0.4, 2.2), away.z * rand(3, 5) + rand(-1.5, 1.5)); ball.prevY = ball.pos.y; ball.state = 'loose'; ball.lastTeam = blk.team; S.stats[blk.team].blk++; blk.st.blk++; if (ball.shotRec) ball.shotRec.res = 'blk'; pbpBlock(blk); sfx.board(0.8); sfx.oh(); if (blk.team === 0) buzz(40); p.oopGo = false; S.shake = 0.3; }
    else { pbpDunk(p, make, p.oopGo); p.oopGo = false; if (make) { sfx.slam(); sfx.cheer(1); } else { sfx.rim(1); sfx.board(0.8); } stage.cheer(make ? 1 : 0.3); rimFlex[bx > 0 ? 1 : 0] = 0.5; S.slowmo = AUTO || !make ? 0 : 0.35; S.shake = 0.35; if (make) startHang(p); }
  } else if (kind === 'layup') ball.vel.copy(p.floater ? launch(from, tgt, clamp(0.85 + 0.42 * hyp(from.x - bx, from.z), 1.4, 2.7)) : layArc(from, tgt, s, make, !!(p.act && p.act.c.j && p.act.c.j.rvs))); // 拋投：越遠拋得越高，像彩虹一樣落進去
  else if (kind === 'hook') ball.vel.copy(launch(from, tgt, 0.75)); else ball.vel.copy(launch(from, tgt, 0.95 + 0.115 * d));
  if (kind !== 'dunk' && ball.state === 'shot') {   // 確認這一球照物理跑下去的結果跟判定一致
    if (make) { const f = from.clone(); if (sureMake(f, ball.vel, s, kind)) { if (f.distanceTo(from) > 1e-4) { ball.pos.copy(f); ball.prevY = f.y; } } else if (ball.shotRec) ball.shotRec.nofix = 1; }
    else for (let i = 0; i < 10 && (trialShot(from, ball.vel, s, kind, false) || trialShot(from, ball.vel, s, kind, false, 1 / 150)); i++) { const t2 = rimC.clone(), r = Math.random(), m = rand(0.3, 0.4); if (r < 0.4) t2.addScaledVector(toShooter, rand(0.24, 0.32)); else if (r < 0.75) t2.addScaledVector(toShooter, -m); else t2.addScaledVector(perp, rand(0.22, 0.3) * (Math.random() < 0.5 ? 1 : -1)); ball.vel.copy(launch(from, t2, kind === 'jump' ? 0.95 + 0.115 * d : kind === 'hook' ? 0.75 : rand(0.3, 0.6))); }
  }
  if (fouled) callFoul(nd, p, 'shoot', three ? 3 : 2);
}
// 上籃的球路：試幾種弧度和擦板點，挑一條從籃框旁邊繞上去、不會從下面穿過籃框的
const _lp = V3(), _lv = V3();
function pathClear(from, v, s, make) { // 沿路離鐵框最近多少；進不了籃框回傳 -1
  const cx = s * BASKET_X, dt = 1 / 120; _lp.copy(from); _lv.copy(v); let min = 9, hit = false; for (let i = 0; i < 240; i++) {
    _lv.y -= G * dt; _lp.addScaledVector(_lv, dt); if (!hit && _lp.x * s > BOARD_X - BALL_R && _lv.x * s > 0) { if (_lp.y < BOARD_BOTTOM - 0.05) return -1; _lv.x *= -0.6; _lv.multiplyScalar(0.92); hit = true; }
    const hd = hyp(_lp.x - cx, _lp.z), r = hyp(hd - RIM_R, _lp.y - RIM_H); if (_lv.y < 0 && _lp.y < RIM_H + (make ? 0.17 : 0.3)) return !make || hd < RIM_R * 0.8 ? min : -1; min = Math.min(min, r); } return -1; }
// 這條球路照物理彈下去會不會進（決定「沒進」的球要挑真的不會彈進去的路線）
const _sp = V3(), _sv = V3(), _st = V3(), _sn = V3();
function willScore(from, v, s) {
  const cx = s * BASKET_X, h = 1 / 240, x0 = s > 0 ? BOARD_X : -BOARD_X - 0.03, x1 = x0 + 0.03; _sp.copy(from); _sv.copy(v);
  for (let i = 0; i < 480; i++) { const py = _sp.y; _sv.y -= G * h; _sp.addScaledVector(_sv, h); const dx = _sp.x - cx, dz = _sp.z, hd = hyp(dx, dz);
    if (hd > 1e-5 && Math.abs(_sp.y - RIM_H) < 0.3) { _st.set(cx + dx / hd * RIM_R, RIM_H, dz / hd * RIM_R); _sn.copy(_sp).sub(_st); const dist = _sn.length(), minD = BALL_R + 0.009; if (dist < minD) { _sn.divideScalar(dist); _sp.copy(_st).addScaledVector(_sn, minD); const vn = _sv.dot(_sn); if (vn < 0) { _sv.addScaledVector(_sn, -1.55 * vn); _sv.multiplyScalar(0.9); } } }
    _st.set(clamp(_sp.x, x0, x1), clamp(_sp.y, BOARD_BOTTOM, BOARD_BOTTOM + BOARD_H), clamp(_sp.z, -BOARD_W / 2, BOARD_W / 2)); _sn.copy(_sp).sub(_st); const bd = _sn.length(); if (bd < BALL_R) { if (bd < 1e-5) _sn.set(-s, 0, 0); else _sn.divideScalar(bd); _sp.copy(_st).addScaledVector(_sn, BALL_R); const vn = _sv.dot(_sn); if (vn < 0) { _sv.addScaledVector(_sn, -1.6 * vn); _sv.multiplyScalar(0.92); } }
    if (py >= RIM_H && _sp.y < RIM_H && _sv.y < 0 && hd < RIM_R - 0.035) return true; if (_sp.y < RIM_H - 0.45 && _sv.y < 0) return false; }
  return false;
}
// 試射：用跟比賽同一套物理（鐵框、籃板四邊、會進的上籃往上時不撞框）把這一球跑完，回傳會不會進。出手前用它確認「判定進的球真的會進、判定不進的真的不會進」
function trialShot(from, v, s, kind, make, h = 1 / 240) {
  const cx = s * BASKET_X, x0 = s > 0 ? BOARD_X : -BOARD_X - 0.03, x1 = x0 + 0.03, lay = make && (kind === 'layup' || kind === 'hook'); _sp.copy(from); _sv.copy(v);
  for (let i = 0, n = Math.round(3 / h); i < n; i++) { const py = _sp.y; _sv.y -= G * h; _sp.addScaledVector(_sv, h); const dx = _sp.x - cx, dz = _sp.z, hd = hyp(dx, dz);
    if (hd > 1e-5 && Math.abs(_sp.y - RIM_H) < 0.3 && !(lay && (_sv.y > 0 || hd < RIM_R - 0.02))) { _st.set(cx + dx / hd * RIM_R, RIM_H, dz / hd * RIM_R); _sn.copy(_sp).sub(_st); const dist = _sn.length(), minD = BALL_R + 0.009; if (dist < minD) { _sn.divideScalar(dist); _sp.copy(_st).addScaledVector(_sn, minD); const vn = _sv.dot(_sn); if (vn < 0) { _sv.addScaledVector(_sn, -1.55 * vn); _sv.multiplyScalar(0.9); } } }
    _st.set(clamp(_sp.x, x0, x1), clamp(_sp.y, BOARD_BOTTOM, BOARD_BOTTOM + BOARD_H), clamp(_sp.z, -BOARD_W / 2, BOARD_W / 2)); _sn.copy(_sp).sub(_st); const bd = _sn.length(); if (bd < BALL_R) { if (bd < 1e-5) _sn.set(-s, 0, 0); else _sn.divideScalar(bd); _sp.copy(_st).addScaledVector(_sn, BALL_R); const vn = _sv.dot(_sn); if (vn < 0) { _sv.addScaledVector(_sn, -1.6 * vn); _sv.multiplyScalar(0.92); } }
    if (Math.abs(_sp.z) < 0.25 && s * _sp.x > BOARD_X && s * _sp.x < HX + 2.9 && Math.abs(_sp.y - (BOARD_BOTTOM + BOARD_H / 2 + 0.1)) < 0.22) _sv.y = -Math.abs(_sv.y) * 0.5;
    if (py >= RIM_H && _sp.y < RIM_H && _sv.y < 0 && hd < RIM_R - 0.035) return true; if (_sp.y < RIM_H - 0.5 && _sv.y < 0) return false; if (_sp.y < BALL_R) return false; }
  return false;
}
// 判定「會進」的球如果照原本的球路進不了（出手點太貼框、在籃板後面…），換一條真的會進的：先試不同弧度與擦板，都不行才把出手點往場內挪一點再試
function sureMake(from, vel, s, kind) {
  const ok = (f, v) => trialShot(f, v, s, kind, true) && trialShot(f, v, s, kind, true, 1 / 150); if (ok(from, vel)) return true; const C = V3(s * BASKET_X, RIM_H, 0), d = hyp(from.x - C.x, from.z), far = kind === 'jump' ? 0.95 + 0.115 * d : 0.4, AX = [0, 0.1, -0.1, 0.22, -0.2, 0.38, 0.55, 0.75, 1.0, 1.3], OF = [[0, 0], [0.04, 0], [-0.03, 0], [0.07, 0], [0, 0.03], [0, -0.03]], tx = V3();
  const tryAll = f => { const dir = V3(C.x - f.x, 0, -f.z); if (dir.length() > 1e-3) dir.normalize(); for (const o of OF) { tx.set(C.x + dir.x * o[0] - dir.z * o[1], RIM_H, dir.z * o[0] + dir.x * o[1]); for (const a of AX) { const ax = Math.max(0.16, far + a), v = launch(f, tx, ax); if (ok(f, v)) { vel.copy(v); return true; } } }
    if (kind !== 'jump' && Math.abs(f.z) > 0.16) { const plane = BOARD_X - BALL_R, dx = plane - f.x * s, dist = plane - BASKET_X; if (dx > 0.05) for (let ty = RIM_H + 0.2; ty <= RIM_H + 0.62; ty += 0.07) for (let t1 = 0.16; t1 < 0.62; t1 += 0.05) { const vx = dx / t1, vy = (ty - f.y + 0.5 * G * t1 * t1) / t1, t2 = dist / (vx * 0.6 * 0.92), v = V3(vx * s, vy, -f.z / (t1 + t2 / 0.92)); if (ok(f, v)) { vel.copy(v); return true; } } }   // 擦板
    return false; };
  if (tryAll(from)) return true;
  const f = from.clone(); for (const m of [0.14, 0.26, 0.4, 0.55]) { f.copy(from); const lim = BOARD_X - BALL_R - m; if (f.x * s > lim) f.x = s * lim; const ox = f.x - C.x, oz = f.z, hd = hyp(ox, oz), need = RIM_R + BALL_R + 0.03 + m * 0.5; if (hd < need && f.y < RIM_H + 0.2) { if (hd < 1e-3) { f.x = C.x - s * need; } else { f.x = C.x + ox / hd * need; f.z = oz / hd * need; } if (f.x * s > lim) f.x = s * lim; } if (tryAll(f)) { from.copy(f); return true; } }
  return false;
}
function layArc(from, tgt, s, make, soft) {   // soft＝反手：球往上畫高一點的弧、輕輕擦板
  const need = BALL_R + 0.016, side = Math.abs(from.z), front = BASKET_X - from.x * s; let best = null, bw = 1e9, alt = null, am = -9; const tryIt = (v, w) => { const c = pathClear(from, v, s, make); if (c >= need && (make || !willScore(from, v, s))) { if (w < bw) { bw = w; best = v; } } else if (c > am) { am = c; alt = v; } };
  for (const ax of [0.2, 0.27, 0.35, 0.45, 0.58, 0.75, 0.95, 1.2]) tryIt(launch(from, tgt, ax), make ? Math.abs(ax - (soft ? 0.5 : 0.38)) + (soft ? 0.3 : 0) : Math.abs(ax - 0.3));   // 看得到球往上再落進去的弧度，不是貼著框塞進去
  if (make && side > 0.16) { const plane = BOARD_X - BALL_R, dx = plane - from.x * s, dist = plane - BASKET_X, ang = side / Math.max(0.2, front + 0.3), pref = ang > 0.35 && ang < 2.4 ? -0.35 : 0.1; if (dx > 0.05) for (let ty = RIM_H + 0.22; ty <= RIM_H + 0.7; ty += 0.06) for (let t1 = 0.16; t1 < 0.62; t1 += 0.04) { const vx = dx / t1, vy = (ty - from.y + 0.5 * G * t1 * t1) / t1, vyi = vy - G * t1, vy2 = vyi * 0.92, t2 = dist / (vx * 0.6 * 0.92), y2 = ty + vy2 * t2 - 0.5 * G * t2 * t2; if (vy2 - G * t2 > -0.8 || Math.abs(y2 - (RIM_H + 0.05)) > 0.07) continue; tryIt(V3(vx * s, vy, -from.z / (t1 + t2 / 0.92)), Math.abs(t1 + t2 - (soft ? 0.68 : 0.6)) * 0.8 + 0.25 + (soft ? -0.5 : pref)); } }
  if (window.__lay) window.__lay.push([!!best, +am.toFixed(2)]); return best || alt || launch(from, tgt, 0.34);
}
const tmp = V3(), tmp2 = V3(), rimFlex = [0, 0];
function collideRims() {
  for (const s of [-1, 1]) {
    const cx = s * BASKET_X, dx = ball.pos.x - cx, dz = ball.pos.z, hd = hyp(dx, dz); const thru = ball.shot && ball.shot.make && ball.state === 'shot' && !ball.missed && (ball.shot.kind === 'layup' || ball.shot.kind === 'hook') && (ball.vel.y > 0 || hd < RIM_R - 0.02);
    if (hd > 1e-5 && Math.abs(ball.pos.y - RIM_H) < 0.3) { tmp.set(cx + dx / hd * RIM_R, RIM_H, dz / hd * RIM_R); tmp2.copy(ball.pos).sub(tmp); const dist = tmp2.length(), minD = BALL_R + 0.009; if (dist < minD && !thru && !(ball.shot && ball.shot.kind === 'dunk' && !ball.missed && ball.vel.y < -3)) { tmp2.divideScalar(dist); ball.pos.copy(tmp).addScaledVector(tmp2, minD); const vn = ball.vel.dot(tmp2); if (vn < 0) { ball.vel.addScaledVector(tmp2, -1.55 * vn); ball.vel.multiplyScalar(0.9); if (ball.rimT <= 0) { sfx.rim(clamp(-vn / 4, 0.2, 1)); ball.rimT = 0.12; rimFlex[s > 0 ? 1 : 0] = Math.max(rimFlex[s > 0 ? 1 : 0], 0.16); } } ball.rimTouched = true; if (ball.state === 'shot') ball.missed = true; } }
    const x0 = s > 0 ? BOARD_X : -BOARD_X - 0.03, x1 = x0 + 0.03; tmp.set(clamp(ball.pos.x, x0, x1), clamp(ball.pos.y, BOARD_BOTTOM, BOARD_BOTTOM + BOARD_H), clamp(ball.pos.z, -BOARD_W / 2, BOARD_W / 2)); tmp2.copy(ball.pos).sub(tmp); const bd = tmp2.length();
    if (bd < BALL_R) { if (bd < 1e-5) tmp2.set(-s, 0, 0); else tmp2.divideScalar(bd); ball.pos.copy(tmp).addScaledVector(tmp2, BALL_R); const vn = ball.vel.dot(tmp2); if (vn < 0) { ball.vel.addScaledVector(tmp2, -1.6 * vn); ball.vel.multiplyScalar(0.92); if (ball.boardT <= 0) { sfx.board(clamp(-vn / 5, 0.2, 1)); ball.boardT = 0.12; } } if (ball.state === 'shot' && ball.shot.kind !== 'layup') ball.missed = true; }
    if (Math.abs(ball.pos.z) < 0.25 && s * ball.pos.x > BOARD_X && s * ball.pos.x < HX + 2.9 && Math.abs(ball.pos.y - (BOARD_BOTTOM + BOARD_H / 2 + 0.1)) < 0.22) ball.vel.y = -Math.abs(ball.vel.y) * 0.5;
    if (hd < RIM_R && ball.pos.y < RIM_H - 0.05 && ball.pos.y > RIM_H - 0.5) { const nv = -(ball.netV || 2.4); if (ball.vel.y < nv) ball.vel.y += (nv - ball.vel.y) * 0.3; ball.vel.x *= 0.9; ball.vel.z *= 0.9; ball.vel.x += (cx - ball.pos.x) * 0.15; ball.vel.z += (-ball.pos.z) * 0.15; }
  }
}
// 沒人拿的球（進球後掉下來、被拍掉、滾在地上）碰到人會彈開，不會從身體裡穿過去。手臂不算（手是去拿球的）；正在撿球、搶籃板的人不算。身體是軟的：彈得不遠；死球（進球後、哨聲後）更不會亂滾
const _bb = [0, 0, 0], BSEG = [...LEGS_, ...TORSO_];
function collideBodies() {
  const b = ball.pos; if (b.y > 2.95) return; const L = S.phase === 'practice' || S.phase === 'contest3' || S.phase === 'contestD' ? players : players.concat(refs);
  for (const p of L) { const A = p.A; if (!A || p.hidden) continue; const dx = b.x - p.pos.x, dz = b.z - p.pos.z; if (dx * dx + dz * dz > 1.7) continue; if (p.action === 'pickup' || p.action === 'rebound' || p.action === 'dive' || p.action === 'save' || p.action === 'steal' || p.action === 'block' || (p === ball.lastH && ball.freeT < 0.12)) continue;
    _bb[0] = b.x; _bb[1] = b.y; _bb[2] = b.z; if (pushOut(A.S, A.body, _bb, BALL_R, BSEG, false, 2) < 0.003) continue; let nx = _bb[0] - b.x, ny = _bb[1] - b.y, nz = _bb[2] - b.z; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; b.set(_bb[0], _bb[1], _bb[2]);
    const ux = p.vel.x, uz = p.vel.z, vx = ball.vel.x - ux, vy = ball.vel.y, vz = ball.vel.z - uz, vn = vx * nx + vy * ny + vz * nz; if (vn >= 0) continue; const dead = ball.state === 'dead', j = -(dead ? 1.14 : 1.3) * vn, tf = dead ? 0.7 : 0.86; ball.vel.set(ux + (vx + j * nx) * tf, vy + j * ny, uz + (vz + j * nz) * tf); if (dead) { const m = hyp(ball.vel.x, ball.vel.z); if (m > 1.3) { ball.vel.x *= 1.3 / m; ball.vel.z *= 1.3 / m; } }   // 進球後掉下來的球被路過的人碰到只會慢慢彈開；原本會帶著那個人跑步的速度飛出去，發球的人要追七八公尺才撿得到
    if (vn < -2.2 && ball.rimT < -0.2) { sfx.bounce(clamp(-vn / 14, 0.05, 0.3)); ball.rimT = 0; } }
}
function stepBall(dt) {
  ball.rimT -= dt; ball.boardT -= dt;
  if (ball.state === 'held') { ball.lastH = ball.holder; ball.freeT = 0; const b = ball.holder.A.bl; ball.pos.set(b.x, b.y, b.z); ball.vel.set(b.vx || 0, b.vy || 0, b.vz || 0); if (ball.holder.pathRel) { ball.holder.pathRel = false; if (!ball.holder.released) releaseShot(ball.holder); } return; }
  if (ball.state === 'toss' && ball.pos.y < 1.75 && ball.vel.y <= 0) { ball.vel.set(0, 0, 0); return; }
  // Practice retains the shot for its shot chart even after a make. Once the
  // pilot clears the rim, the returning ball must still hit his swinging body.
  const madePilotDunk = S.phase === 'practice' && ball.state === 'shot' &&
    ball.shot?.kind === 'dunk' && S.pr.counted === ball.shot && ball.shot.shooter?.A?.body.c.build?.parts;
  ball.freeT = (ball.freeT || 0) + dt; const n = 4, h = dt / n, free = (madePilotDunk || ball.state === 'dead' || ball.state === 'loose') && (!S.rb || S.rb.st === 'loose') && !(S.pr && S.pr.ret);
  for (let i = 0; i < n; i++) {
    ball.prevY = ball.pos.y; ball.vel.y -= G * h; ball.pos.addScaledVector(ball.vel, h); collideRims(); if (free && !window.NOBB) collideBodies();
    if (ball.prevY >= RIM_H && ball.pos.y < RIM_H && ball.vel.y < 0) for (const s of [-1, 1]) if (hyp(ball.pos.x - s * BASKET_X, ball.pos.z) < RIM_R - 0.035) scored(s);
    if (ball.pos.y < BALL_R) { ball.pos.y = BALL_R; if (ball.vel.y < -0.6) { sfx.bounce(clamp(-ball.vel.y / 6, 0.1, 0.8)); ballSquash(-ball.vel.y, 0); } ball.vel.y = -ball.vel.y * 0.76; ball.vel.x *= 0.88; ball.vel.z *= 0.88; if (Math.abs(ball.vel.y) < 0.4) ball.vel.y = 0; if (ball.state === 'shot') { ball.missed = true; ball.state = 'loose'; } if (ball.state === 'pass') { if (ball.pass && ball.pass.bounce && !ball.pass.bounced) ball.pass.bounced = true; else ball.state = 'loose'; } if (S.phase === 'live' && (Math.abs(ball.pos.x) > HX || Math.abs(ball.pos.z) > HZ)) outOfBounds(ball.pos.x, ball.pos.z, ball.lastTeam); }
    if (ball.pos.y <= BALL_R + 0.001) { const f = Math.max(0, 1 - (ball.state === 'dead' ? 2.4 : 0.7) * h); ball.vel.x *= f; ball.vel.z *= f; }
    if (Math.abs(ball.pos.z) > HZ + 1.9 && ball.pos.y < 1.0) { ball.pos.z = Math.sign(ball.pos.z) * (HZ + 1.9); ball.vel.z *= -0.4; } if (Math.abs(ball.pos.x) > 18.5) { ball.pos.x = Math.sign(ball.pos.x) * 18.5; ball.vel.x *= -0.4; } if (Math.abs(ball.pos.z) > 10.8) { ball.pos.z = Math.sign(ball.pos.z) * 10.8; ball.vel.z *= -0.4; }
  }
  // 球停在籃框後緣、靠著籃板不動（框和板之間比球窄，球會架在上面；真的比賽偶爾也有）：那個高度沒人搆得到，底下的人會一直跳、一直抓不到。
  // 停超過零點三秒就讓它往旁邊滾下來（往場內、往球偏的那一側，帶一點往上，剛好越過框緣掉在框外）
  if ((ball.state === 'loose' || ball.state === 'shot') && ball.pos.y > RIM_H + 0.04 && ball.pos.y < RIM_H + 0.45 && ball.vel.lengthSq() < 0.16 && Math.abs(Math.abs(ball.pos.x) - BASKET_X) < RIM_R + 0.16 && Math.abs(ball.pos.z) < RIM_R + 0.16) {
    ball.sitT = (ball.sitT || 0) + dt;
    if (ball.sitT > 0.3) { const sx = Math.sign(ball.pos.x), sz = Math.abs(ball.pos.z) > 0.02 ? Math.sign(ball.pos.z) : (Math.random() < 0.5 ? -1 : 1); ball.vel.set(-sx * rand(0.6, 0.9), rand(0.6, 0.9), sz * rand(1.0, 1.3)); ball.sitT = 0; ball.sitN = (ball.sitN || 0) + 1; }
  } else ball.sitT = 0;
  if (ball.state==='shot' && ball.freeT<.21 && ball.shot.kind!=='dunk') {
    ball.shot.shooter?.A?.clearShot(ball.shot,ball.pos,dt);
  }
  if (ball.state === 'shot' && ball.shot.kind !== 'ft') {
    const sh = ball.shot; sh.t += dt;
    if (sh.kind !== 'dunk') for (const q of opp(sh.shooter)) { if (!airborne(q) || sh.tried.has(q)) continue; const hd = topHand(q), dH = hd.distanceTo(ball.pos);   // 灌籃的結果在出手前就定了：進的不能再被拍掉，沒進的在出手那一刻就判定是被蓋還是砸框
      if (sh.t > 0.3 && ball.vel.y < 0 && !ball.missed && ball.pos.y > RIM_H + 0.08 && dH < 0.3 && hyp(ball.pos.x - basketX(sh.team), ball.pos.z) < 1.6) { sh.tried.add(q); goaltend(sh, q); return; }
      if (sh.t < 0.4 && dH < 0.36) { sh.tried.add(q); if (Math.random() < 0.5 * q.blk * (sh.kind === 'dunk' ? 0.35 : sh.kind === 'layup' ? 0.7 : 1)) { const bx = basketX(sh.team), away = V3(ball.pos.x - bx, 0, ball.pos.z).normalize(); ball.vel.set(away.x * rand(3, 5) + rand(-2, 2), rand(0, 2.2), away.z * rand(3, 5) + rand(-2, 2)); ball.state = 'loose'; ball.missed = true; ball.lastTeam = q.team; S.stats[q.team].blk++; q.st.blk++; if (ball.shotRec) ball.shotRec.res = 'blk'; pbpBlock(q); sfx.board(0.8); sfx.oh(); if (q.team === 0) buzz(40); break; } } }
  }
  if (ball.state === 'pass') {
    const ps = ball.pass; ps.t += dt;
    for (const q of opp(ps.from)) { // 傳球路線旁的防守者：球快經過身邊時伸手去撈；撈到的那一刻才算抄截，沒撈到就是揮空
      const w = q.lane;
      if (w && w.ps === ps) {
        w.tc -= dt;
        // A lane read starts a reach. A missed reach must not steal a lob or a low bounce.
        if (w.tc < -.1) q.lane = null;
        else if (w.ok && palmGap(q) < .05) {
          S.stats[q.team].stl++; q.st.stl++;
          S.stats[ps.from.team].tov++; ps.from.st.tov++;
          pbpSteal(q, true); sfx.steal(); sfx.oh(); giveBall(q, 'steal'); return;
        }
        continue;
      }
      if (ps.tried.has(q)) continue; const rx = ball.pos.x - q.pos.x, rz = ball.pos.z - q.pos.z, vx = ball.vel.x - q.vel.x, vz = ball.vel.z - q.vel.z, tc = clamp(-(rx * vx + rz * vz) / (vx * vx + vz * vz + 1e-3), 0, 9); if (tc > 0.24 || hyp(rx, rz) > 4) continue;
      const dc = hyp(rx + vx * tc, rz + vz * tc), y = ball.pos.y + ball.vel.y * tc - 4.9 * tc * tc; if (dc > 0.8 || y > q.reach + 0.1 + q.jy) continue; ps.tried.add(q); if (tc === 0 && dc > 0.6) continue; q.lane = { ps, tc, ok: dc < 0.6 && Math.random() < 0.12 * q.def / (ps.from.pass || 1) * (q.team === 1 ? D().steal : 1) }; }
    const t = ps.to; if (ps.lob) { { const left = ps.T - ps.t, H = airborne(t) ? oopSpot(t, _op) : null; if (H) { const pv = ps.hp; if (pv && left > 0.02 && left < 0.4) { const tl = Math.max(left, 0.05), ax = (H.x + (H.x - pv.x) / dt * left - ball.pos.x) / tl - ball.vel.x, ay = (Math.max(H.y + (H.y - pv.y) / dt * left * 0.6, ps.tgt.y - 0.22) - ball.pos.y + 4.9 * tl * tl) / tl - ball.vel.y, az = (H.z + (H.z - pv.z) / dt * left - ball.pos.z) / tl - ball.vel.z, l = Math.hypot(ax, ay, az), m = Math.min(1, 16 * dt / (l || 1)); ball.vel.x += ax * m; ball.vel.y += ay * m; ball.vel.z += az * m; } ps.hp = (ps.hp || V3()).copy(H); } else ps.hp = null;
      const d = H ? H.distanceTo(ball.pos) : airborne(t) ? topHand(t).distanceTo(ball.pos) : 9, l = ps.near ?? 9; ps.near = d; if (d < (H ? 0.34 : 0.46) && (d < (H ? 0.07 : 0.17) || d > l) && (!H || ball.pos.y > ps.tgt.y - 0.38)) { oopCatch(t); return; } } /* 手離球最近的那一刻才接 */ } else { // 接球：球真的飛到手上那一刻才算接到（不會隔空吸過去）；接球的人臨時變向時，球在飛行途中微調落點，修正量小到看不出來
      const c = chest(t), near = c.distanceTo(ball.pos), left = ps.T - ps.t; if (left > 0.05 && (!ps.bounce || ps.bounced)) { let ax = (c.x + t.vel.x * left * 0.92 - ball.pos.x) / left - ball.vel.x, az = (c.z + t.vel.z * left * 0.92 - ball.pos.z) / left - ball.vel.z; const l = hyp(ax, az), m = Math.min(1, 9 * dt / (l || 1)); ball.vel.x += ax * m; ball.vel.z += az * m; }
      if ((!ps.bounce || ps.bounced) && near < 0.95 && (palmGap(t) < 0.05 || left < dt * 0.6 || near < 0.3)) { giveBall(t, 'pass'); return; } for (const o of teams[ps.from.team]) if (o !== t && o !== ps.from && ps.t > ps.T && chest(o).distanceTo(ball.pos) < 0.6) { giveBall(o, 'pass'); return; } }
    if (ps.t > ps.T + 0.45) ball.state = 'loose';
  }
  if (ball.state === 'loose' || ball.state === 'shot') tryGrab();
}
const chest = p => p.A ? V3(p.A.body.P[BN.UpperChest * 3] + Math.sin(p.facing) * 0.28, p.A.body.P[BN.UpperChest * 3 + 1] - 0.12, p.A.body.P[BN.UpperChest * 3 + 2] + Math.cos(p.facing) * 0.28) : V3(p.pos.x, 1.3 * p.scale, p.pos.z);
const _th = [new Float32Array(3), new Float32Array(3)];
const palmGap = p => { p.A.palm(0, _th[0]); p.A.palm(1, _th[1]); return Math.min(hyp(_th[0][0] - ball.pos.x, _th[0][1] - ball.pos.y, _th[0][2] - ball.pos.z), hyp(_th[1][0] - ball.pos.x, _th[1][1] - ball.pos.y, _th[1][2] - ball.pos.z)) - BALL_R; };   // 最近的手掌離球面多遠
const _op = V3();
function topHand(p) { p.A.palm(0, _th[0]); p.A.palm(1, _th[1]); const h = _th[0][1] > _th[1][1] ? _th[0] : _th[1]; return V3(h[0], h[1] + 0.06, h[2]); }
// 抓球：搶籃板動作在「抓到」那一格前後一格半由手掌真的碰到球決定（最晚到那一格之後）；其餘情況手搆得到就抓
// 死球時去撿球的人（發底線球的、撿給裁判的）：球還在彈就先伸手，手碰到才算拿到。等太久（wait 秒）才照原本的距離判定，免得卡住
const handsOn = (p, wait) => palmGap(p) < 0.10 || wait > 1.2;
const fetching = p => !ball.holder && (S.phase === 'inbound' && S.ib && S.ib.step === 'fetch' && S.ib.thrower === p || !!(S.rb && S.rb.st === 'loose' && S.rb.f === p));
function tryGrab() {
  if (S.phase === 'ft' || S.pendingFT) return; if (ball.state === 'shot' && !(ball.missed && ball.vel.y < 0) && ball.pos.y > 2.0) return; if (S.phase !== 'live' && S.phase !== 'tipoff') return;
  if (ball.state === 'shot') { const bx = Math.sign(ball.pos.x) * BASKET_X; if (hyp(ball.pos.x - bx, ball.pos.z) < 0.5 && ball.pos.y > RIM_H - 0.15) return; }
  let best = null, bd = 1e9;
  for (const p of players) {
    if (p.noGrabT > 0 || !p.A || ['shoot', 'layup', 'dunk', 'hang', 'pass', 'fall'].includes(p.action)) continue; const d = hyp(p.pos.x - ball.pos.x, p.pos.z - ball.pos.z); if (d > 1.25) continue;
    const grab = p.action === 'rebound' || p.action === 'pickup' || p.action === 'dive' || p.action === 'save', A = p.act, hot = grab && A && Math.abs(A.ev.grab - p.A.an.f) < 1.6, h = topHand(p), dh = Math.min(h.distanceTo(ball.pos), palmGap(p) + BALL_R + 0.03, grab && A && A.c.i.off != null ? 9 : chest(p).distanceTo(ball.pos)); let ok;
    if (grab) ok = hot && dh < 0.42 && (palmGap(p) < 0.09 || p.A.an.f > A.ev.grab + 0.9); else if (airborne(p)) ok = dh < 0.3; else { if (d < 0.38) { if (S.gameT - (p.nearBT ?? -9) > 0.3) p.nearB0 = S.gameT; p.nearBT = S.gameT; } ok = ball.pos.y > 0.55 && ball.pos.y < p.reach + 0.05 && d < 0.8 && (palmGap(p) < 0.1 || d < 0.38 && S.gameT - p.nearB0 > 0.12) && hyp(ball.vel.x, ball.vel.z) < 9; } if (!ok) continue;   // 球就在身邊：手先伸過去，碰到才算拿到
    const sc = dh - p.reb * 0.15 + rand(0, 0.1) - (p.boxing ? 0.08 : 0) + (p.boxedT > 0 ? 0.1 : 0) - (grab ? 0.25 : 0) + ((ball.state === 'shot' || ball.missed) && p.team === ball.lastTeam ? 0.14 : 0); if (sc < bd) { bd = sc; best = p; }
  }
  if (!best) return;
  if ((ball.state === 'shot' || ball.missed) && best.boxedT > 0 && airborne(best)) { const bx = players.find(q => q.team !== best.team && q.boxing && hyp(q.pos.x - best.pos.x, q.pos.z - best.pos.z) < 0.7 && hyp(q.pos.x - ball.pos.x, q.pos.z - ball.pos.z) < hyp(best.pos.x - ball.pos.x, best.pos.z - ball.pos.z)); if (bx && Math.random() < 0.35) { ball.state = 'loose'; callFoul(best, bx, 'loose'); return; } }
  if (best.action === 'rebound' && (ball.state === 'shot' || ball.missed) && tipIn(best)) return;
  giveBall(best, (ball.state === 'shot' || ball.missed) ? 'rebound' : 'loose');
}
