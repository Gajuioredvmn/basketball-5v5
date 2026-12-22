
// ================= 移動與動作更新 =================
const RUN = 4.5, SPRINT = 1.36;
function steer(p, vx, vz, yaw = null, hl) { const g = p.A.an.goal; g.vx = vx; g.vz = vz; g.tx = g.tz = null; g.yaw = yaw; g.hl = hl || 0.2; aroundDown(p, g); }
// 有人跌坐在前面：繞過去，不會從他身上踩過去
function aroundDown(p, g) { if (S.phase !== 'live') return; const sp = hyp(g.vx, g.vz); if (sp < 0.5) return; for (const q of players) { if (q === p || !downed(q)) continue; const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, d = hyp(dx, dz); if (d > 1.9 || d < 0.02 || (g.vx * dx + g.vz * dz) / (sp * d) < 0.2) continue; let tx = -dz / d, tz = dx / d; if (tx * g.vx + tz * g.vz < 0) { tx = -tx; tz = -tz; } const w = clamp((1.9 - d) / 0.9, 0, 1), ux = lerp(g.vx / sp, tx, w), uz = lerp(g.vz / sp, tz, w), l = hyp(ux, uz) || 1; g.vx = ux / l * sp; g.vz = uz / l * sp; g.tx = g.tz = null; } }
function walkTo(p, x, z, spd, face = null, tight = false, keepFace = false) {
  const g = p.A.an.goal, dx = x - p.pos.x, dz = z - p.pos.z, d = hyp(dx, dz); if (p._arr && d > (tight ? 0.34 : 0.7)) p._arr = false; else if (!p._arr && d < (tight ? 0.16 : 0.26)) p._arr = true; g.hl = 0.24;
  if (p._arr || spd < 0.05) { g.vx = g.vz = 0; g.tx = g.tz = null; g.yaw = face; } else { g.vx = dx / d * spd; g.vz = dz / d * spd; g.tx = x; g.tz = z; g.yaw = keepFace || (d < 0.9 && spd < 2.4) ? face : null; aroundDown(p, g); } return d;
}
function stepActor(p, dt) { const A = p.A; A.update(dt); p.pos.set(A.an.root.x, 0, A.an.root.z); p.facing = A.an.root.yaw; if (A.an.act) p.vel.set(A.an.vx, 0, A.an.vz); else p.vel.set(A.an.sim.vx, 0, A.an.sim.vz); p.jy = A.an.airH + (A.an.pin ? Math.max(0, A.an.pin.y - A.k) : 0);
  // 急停、變向時球鞋摩擦地板的聲音
  p.sqT = (p.sqT || 0) - dt; const ax = p.vel.x - (p.pvx || 0), az = p.vel.z - (p.pvz || 0); p.pvx = p.vel.x; p.pvz = p.vel.z; p.acc = lerp(p.acc || 0, hyp(ax, az) / Math.max(dt, 1e-3), 0.25);
  if (p.sqT <= 0 && p.acc > 7.5 && p.jy < 0.02 && S.phase === 'live') { p.sqT = rand(0.35, 0.9); const d = hyp(p.pos.x - ball.pos.x, p.pos.z - ball.pos.z); if (Math.random() < 0.55) sfx.squeak(clamp(1.1 - d * 0.09, 0.25, 1)); }
}
// 依真人籃板片段推算：從哪一格開始跳、站到哪裡，手剛好在最高處碰到球
const RB = [['rb1'], ['rb2'], ['rb3'], ['rb4'], ['rb5'], ['rb6'], ['rb7'], ['rb8'], ['rb9'], ['grb1'], ['grb2']].map(x => x[0]), PK = ['pk1', 'pk2', 'pk3', 'pk4', 'pk5', 'pk6', 'pk7'], _B = V3(), _o = {};
function planGrab(p, list, maxT, loose = 1) {
  const k = p.A.k; let best = null; const yaw0 = dirTo(p, ball.pos.x, ball.pos.z), traj = []; for (let i = 0; i <= Math.ceil(maxT / 0.0334); i++) traj.push(ballAt(i * 0.0334, V3()).clone());
  for (const name of list) { const c = db.by[name], g = c.i.grab, off = c.i.off, an = p.A.an, jumpC = off != null, pk = jumpC ? (p['pk_' + name] ||= an.airPeak(name)) : 0;
    for (const mir of [false, true]) { db.ball(c.s + g, mir, _o); const ox = _o.x * k, oy = _o.y * k, oz = _o.z * k; if (_o.wl + _o.wr < 0.1) continue;
      for (let from = Math.max(1, Math.floor(jumpC ? off - 9 : g - 16)); from <= g - 5; from += 2) { const rate = 1.12, t = (g - from) / 30 / rate, i = Math.min(traj.length - 1, Math.round(t / 0.0334)); if (t > maxT) continue; const B = traj[i]; let hs = 1; if (jumpC && pk > 0.05) { hs = clamp(1 + (B.y - oy) / Math.max(0.12, pk * 0.92), 0.55, 1.45 * p.jmp); } const y = oy + (jumpC ? pk * 0.92 * (hs - 1) : 0), dy = B.y - y; if (Math.abs(dy) > 0.24 * loose) continue;
        const yaw = Math.atan2(B.x - p.pos.x, B.z - p.pos.z), near = hyp(B.x - p.pos.x, B.z - p.pos.z) < 0.35, yw = near ? p.facing : yaw, cs = Math.cos(yw), sn = Math.sin(yw), tx = B.x - (cs * ox + sn * oz), tz = B.z - (-sn * ox + cs * oz), dd = hyp(tx - p.pos.x - p.vel.x * t * 0.35, tz - p.pos.z - p.vel.z * t * 0.35); if (dd > (0.5 + 1.9 * t) * loose) continue;
        const sc = dd + Math.abs(dy) * 2 + Math.abs(hs - 1) * 0.3 + t * 0.15; if (!best || sc < best.sc) best = { sc, name, mir, from, t, tx, tz, yaw: yw, hs, rate }; } } }
  return best;
}
function startGrab(p, P, kind) { const A = act(p, kind, P.name, { mir: P.mir, from: P.from, key: 'grab', tgt: { x: P.tx, z: P.tz, yaw: P.yaw }, gain: 1.7, rate: P.rate, hs: P.hs, keepBall: true, on: k => { if (k === 'land') p.landT = 0.15; } }); A.maxWarp = 4.5; A.to = Math.min(A.to, A.ev.grab + (kind === 'rebound' ? 17 : 14)); return A; }
function tryRebound(p, force) {
  if (!canAct(p) || p.noGrabT > 0) return false; const P = planGrab(p, RB, 0.72, force ? 1.7 : p.team === ball.lastTeam ? 0.85 : 1.12); if (P && (force || P.t < 0.62)) { startGrab(p, P, 'rebound'); return true; }
  if (force) { const A = act(p, 'rebound', 'jp3', { from: 10, key: 'apex', gain: 1.4, hs: 1.05 * p.jmp, rate: 1.1, tgt: { yaw: dirTo(p, ball.pos.x, ball.pos.z) }, on: k => { if (k === 'land') p.landT = 0.18; } }); A.ev.grab = A.ev.apex; p.reachBall = 2; return true; } return false;
}
function startPickup(p, still) { if (!canAct(p)) return false; const P = planGrab(p, PK, 0.62, still ? 2.2 : 1.5); if (P) { startGrab(p, P, 'pickup'); return true; } return false; }
function contestJump(p, sh) { const d = hyp(sh.pos.x - p.pos.x, sh.pos.z - p.pos.z), yaw = dirTo(p, sh.pos.x, sh.pos.z), go = clamp(d - 0.72, 0, 0.65); const run = speedOf(p) > 2.6 && go > 0.2, two = !run && p.num % 3 === 1; act(p, 'block', run ? 'gb1' : two ? 'gb2' : 'gb3', { from: run ? 17 : 5, mir: p.num % 3 === 0, key: 'apex', gain: 1.5, hs: (0.85 + 0.12 * p.blk) * p.jmp, rate: 1.14, tgt: { x: p.pos.x + Math.sin(yaw) * go, z: p.pos.z + Math.cos(yaw) * go, yaw }, on: k => { if (k === 'land') p.landT = 0.2; } }); p.act.to = Math.min(p.act.to, p.act.ev.land + 9); p.reachBall = two ? 2 : p.num % 3 === 0 ? 0 : 1; }
// 伸手：接球、抄截、干擾、封阻、卡位、擋拆
function arms(p, dt) {
  const A = p.A; if (p.action === 'hang') return; let L = null, R = null; const s = Math.sin(p.facing), c = Math.cos(p.facing), k = A.k, ps = ball.pass;
  if (ball.state === 'pass' && ps && ps.to === p && !ps.lob) { const left = ps.T - ps.t; if (left < 0.42) { const B = ballAt(Math.max(0, left - 0.01), _B), w = smooth(0.42, 0.14, left), vx = -ball.vel.x, vz = -ball.vel.z, l = hyp(vx, vz) || 1, sx = vz / l, sz = -vx / l, ch = chest(p), dx = clamp(B.x - ch.x, -0.45, 0.45), dz = clamp(B.z - ch.z, -0.45, 0.45), px = ch.x + dx + vx / l * -0.05, pz = ch.z + dz + vz / l * -0.05, py = clamp(B.y, 0.7 * k, 2.2 * k), left1 = sx * c - sz * s > 0 ? 1 : -1; L = { x: px + sx * left1 * BALL_R, y: py, z: pz + sz * left1 * BALL_R, w, n: [-sx * left1, 0.1, -sz * left1] }; R = { x: px - sx * left1 * BALL_R, y: py, z: pz - sz * left1 * BALL_R, w, n: [sx * left1, 0.1, sz * left1] }; } }
  else if (p.action === 'steal' && ball.holder) { const u = Math.sin(clamp(p.actT / 0.34, 0, 1) * Math.PI), T = { x: ball.pos.x, y: Math.max(0.5, ball.pos.y), z: ball.pos.z, w: u, hl: 0.02 }; if (p.stealHand) R = T; else L = T; }
  else if ((p.action === 'block' || p.reachBall === 2 && (p.action === 'rebound' || p.action === 'dunkcatch')) && p.act) { const f = A.an.f, e = p.act.ev, w = smooth(e.off - 3, e.off + 4, f) * (1 - smooth(e.land - 4, e.land + 1, f)), sh = (h) => { const i = (h ? BN.RArm : BN.LArm) * 3, P = A.body.P, bx = ball.pos.x - P[i], by = Math.max(0.35, ball.pos.y - P[i + 1]), bz = ball.pos.z - P[i + 2], l = hyp(bx, by, bz) || 1, r = (A.aA + A.aB) * 0.97, m = Math.min(1, 0.75 / Math.max(0.01, hyp(bx, bz))), ux = bx * m, uz = bz * m, uy = Math.max(by, 0.5), q = hyp(ux, uy, uz); return { x: P[i] + ux / q * r, y: P[i + 1] + uy / q * r, z: P[i + 2] + uz / q * r, w, hl: 0.02 }; }; if (p.reachBall === 2) { L = sh(0); R = sh(1); } else if (p.reachBall) R = sh(1); else L = sh(0); }
  else if (p.handsUp > 0) { p.handsUp -= dt; const P = A.body.P, h = p.num % 2, i = (h ? BN.RArm : BN.LArm) * 3, r = (A.aA + A.aB) * 0.95, T = { x: P[i] + s * r * 0.38, y: P[i + 1] + r * 0.9, z: P[i + 2] + c * r * 0.38, w: smooth(0, 0.15, p.handsUp), hl: 0.04, n: [s, -0.1, c] }; if (h) R = T; else L = T; }
  else if (p.screening) { const P = A.body.P, u = BN.Hips * 3, f = 0.2 * k; L = { x: P[u] + s * f + c * 0.05, y: P[u + 1] + 0.12 * k, z: P[u + 2] + c * f - s * 0.05, w: 1, hl: 0.06, n: [-s, 0, -c] }; R = { x: P[u] + s * (f + 0.04) - c * 0.05, y: P[u + 1] + 0.2 * k, z: P[u + 2] + c * (f + 0.04) + s * 0.05, w: 1, hl: 0.06, n: [-s, 0, -c] }; }
  A.reach[0] = L; A.reach[1] = R;
}
function think(p, dt, ch) { // 決定這一格要做什麼：回傳移動意圖
  const user = isUser(p), live = S.phase === 'live', A = p.A, an = A.an;
  p.slowT -= dt; p.stealCD -= dt; p.noGrabT -= dt; p.landT -= dt; p.moveCD -= dt; p.openT -= dt; p.boxedT = (p.boxedT || 0) - dt; p.beatBoxT = (p.beatBoxT || 0) - dt; p.closeT = (p.closeT || 0) - dt; p.vcutT = (p.vcutT || 0) - dt; p.relocT = (p.relocT || 0) - dt; p.pumpT = (p.pumpT || 0) - dt; p.pumpCD = (p.pumpCD || 0) - dt; p.celebT = (p.celebT || 0) - dt; p.dejT = (p.dejT || 0) - dt; if (p.lastMoveT > 0) { p.lastMoveT -= dt; if (p.lastMoveT <= 0) p.lastMove = null; }
  if (ball.holder === p) p.holdT += dt; if (!reboundPhase() || p.action) p.boxing = null; if (p.action) p.actT += dt; if (p.sh) p.sh.t += dt;
  const F = 720 / S.qlen; if (live) { p.st.sec += dt; p.sta = Math.max(0.05, p.sta - dt * F * (0.0007 + (p.sprint ? 0.0009 : 0))); }
  if (p.action === 'steal' && p.actT > 0.36) p.action = null; if (p.queue) { p.queue.t -= dt; if (p.queue.shot && user && inp.b1Up) p.queue.up = true; if (ball.holder !== p || p.action) p.queue = null; else if (!A.bl.fly || p.queue.t <= 0) { const q = p.queue; p.queue = null; if (A.bl.fly) A.bl.fly = false; q.fn(); if (q.up && p.sh && p.sh.up == null) { p.sh.tap = true; p.sh.up = p.sh.T; } } }
  if (p.appr) { const q = p.appr; q.t += dt; if (ball.holder !== p || p.action || p.post) p.appr = null; else if (!A.bl.fly) q.fn(); }
  // 力道條：放開投籃鍵的時間
  if (p.sh && user && !p.released && p.act) { const h = p.act; if (inp.b1Up && p.sh.up == null) { h.hold = null; if (p.sh.t < 0.17 && p.action === 'shoot') { p.sh.tap = true; p.sh.up = p.sh.T; } else { p.sh.up = p.sh.t; const left = p.sh.T - p.sh.t; if (left > 0.09) h.rush = clamp(left / (0.05 + left * 0.35), 1, 2.4); } } // 輕點＝自動出手；提早放開＝動作跟著加快、球馬上離手
    else if (p.sh.up == null) { h.hold = p.sh.t < p.sh.T + 0.3 ? { f: h.ev.rel - 1.1, r: 0.12 } : null; if (!h.hold) p.sh.up = p.sh.t; } }
  if (an.act && an.act.az) an.act.tgt.yaw = an.act.az(); if (an.ov && p.passYaw && p.action === 'pass') an.ov.yaw = p.passYaw();
  if (p.action === 'hang') updateHang(p, dt); if (p.mv) updateMove(p, dt); if (p.sbk) updateStepBack(p, dt); if (p.follow) updateFollow(p, dt); if (p.pre) { p.pre.t += dt; const Q = p.pre; if (ball.holder !== p || p.action) p.pre = null; else if ((speedOf(p) < Q.max && Q.t > 0.05) || Q.t > 0.3) { Q.done = true; p.moveCD = 0; doMove(p, Q.kind, null, Q.dir); p.pre = null; } } if (p.fallen) updateFallen(p);
  if (p.breakT > 0) { p.breakT -= dt; if (p.breakT <= 0 && canAct(p) && live) { const h = ball.holder; fallDown(p, h ? dirTo(p, h.pos.x, h.pos.z) : null); msg('晃倒了！', 'big'); sfx.oh(); stage.cheer(p.team === 1 ? 0.8 : 0.4); } }
  if (p.action === 'layup' && !p.released && !p.clutched && an.act && an.act.air) { if (user) { if (inp.b4Down) { inp.b4Down = false; clutchLayup(p); } } else if (!p._cl) { p._cl = 1; const g = nearestOpp(p)[0]; if (g && airborne(g) && hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z) < 1.1 && Math.random() < 0.4) clutchLayup(p); } } else if (!p.action) p._cl = 0;
  // 無球跑位：被貼身阻絕就後門切；站太久就 V 字切出來要球
  if (live && S.fc && S.poss === p.team && ball.holder && ball.holder !== p && ball.holder.team === p.team && p.cutting <= 0 && p.vcutT <= 0 && !p.post && !user) { const g = guardOf(p), hb = ball.holder; if (g) { const gd = hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z), deny = gd < 1.2 && ((g.pos.x - p.pos.x) * (hb.pos.x - p.pos.x) + (g.pos.z - p.pos.z) * (hb.pos.z - p.pos.z)) > 0.3; if (deny && distB(p) > 4 && Math.random() < dt * 0.7) { p.cutting = 1.6; p.cutSide = clamp(p.pos.z * 0.15, -1, 1); } else if (gd < 1.6 && speedOf(p) < 1.2 && distB(p) > 5 && Math.random() < dt * 0.35) p.vcutT = 1.3; } }
  if (p.cutting > 0) p.cutting -= dt; else if (S.poss === p.team && ball.holder !== p && live) { p.cutT -= dt; if (p.cutT < 0) { p.cutT = rand(4, 9); if (p.idx !== 0 && S.play[p.team] !== 'post' && Math.random() < (p.canDunk ? 0.75 : 0.5)) { p.cutting = 1.7; p.cutSide = rand(-1.0, 1.0); } } }
  if (p.oop) { p.oop.t += dt; if (!(ball.state === 'pass' && ball.pass && ball.pass.to === p)) p.oop = null; else if (p.oop.t > p.oop.T - 0.46 && canAct(p)) { const o = p.oop; act(p, 'dunkcatch', 'jp4', { from: 5, key: 'apex', tgt: { x: o.spot.x, z: o.spot.z, yaw: Math.atan2(-o.dir.x, -o.dir.z) }, gain: 1.8, rate: 1.05, hs: clamp((RIM_H + 0.3 - p.reach) / an.airPeak('jp4'), 0.9, 2.2), on: k => { if (k === 'land') p.landT = 0.25; } }); p.act.maxWarp = 5; p.reachBall = 2; } }
  if (!user && p.contestT > 0) { p.contestT -= dt; if (p.contestT <= 0) { const sh = p.contestOf; if (sh && (ball.holder === sh || (ball.shot && ball.shot.shooter === sh))) { const d = hyp(sh.pos.x - p.pos.x, sh.pos.z - p.pos.z); if (d < 1.7 && canAct(p) && Math.random() < (p === nearestOpp(sh)[0] ? 0.42 + 0.26 * p.blk : 0.10 + 0.14 * p.blk)) contestJump(p, sh); else p.handsUp = 0.65; } } }
  // 籃板：算準時間起跳
  if (!user && live && canAct(p) && (ball.state === 'loose' || (ball.state === 'shot' && ball.missed)) && ball.pos.y > 1.3 && ball.vel.y < 2.5 && hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 2.6) { p.rbT = (p.rbT || 0) - dt; if (p.rbT <= 0) { const off = p.team === ball.lastTeam; p.rbT = 0.05; if (off && (p.boxedT > 0 || Math.random() < 0.6)) p.rbT = p.boxedT > 0 ? 0.4 : 0.25; else tryRebound(p); } }
  if (live && canAct(p) && ball.state === 'loose' && ball.pos.y < 0.9 && hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 1.9 && p.noGrabT <= 0) { p.rbT = (p.rbT || 0) - dt; if (p.rbT <= 0) { p.rbT = 0.05; startPickup(p); } }
  // 招式還沒做完就先按投籃／傳球：記住，做完馬上接
  if (user && ball.holder === p && (p.mv || p.sbk || p.pre)) { if (inp.b1Down && p.action) p.buf = { k: 1, t: 0.6, sb: !!p.sbk }; if (inp.b2Down && p.action) p.buf = { k: 2, t: 0.5, dir: inp.mag > 0.3 ? { x: inp.x, z: inp.z } : null }; } if (p.buf) { const b = p.buf; b.t -= dt; if (b.k === 1 && inp.b1Up) b.up = true; if (ball.holder !== p || b.t <= 0) p.buf = null; else if (canAct(p) && !A.bl.fly) { p.buf = null; if (b.k === 1) { p.sbShot = b.sb; startShot(p); p.sbShot = false; if (b.up && p.sh) { p.sh.tap = true; p.sh.up = p.sh.T; } } else doPass(p, passTarget(p, b.dir || { x: Math.sin(p.facing), z: Math.cos(p.facing) })); } }
  if (user && live) {
    if (ball.holder === p) { if (inp.b1Down && !p.appr) startShot(p); if (inp.b2Down && !p.action) { const dir = inp.mag > 0.3 ? { x: inp.x, z: inp.z } : { x: Math.sin(p.facing), z: Math.cos(p.facing) }; doPass(p, passTarget(p, dir)); } if (inp.b4Down && (p.post || (distB(p) < 4.6 && S.fc && inp.mag < 0.3))) { if (p.post) dreamShake(p); else enterPost(p); } else userMove(p, dt); }
    else { if (inp.b1Down && canAct(p)) { const reb = !ball.holder && !(ball.state === 'shot' && !ball.missed); if (reb) tryRebound(p, true); else { const h = ball.holder || (ball.shot && ball.shot.shooter); if (h) contestJump(p, h); } } if (inp.b2Down) doSteal(p); }
  }
  let tgt = null; if (ball.holder === p && !user && live) { const dv = aiHandler(p, dt); tgt = { x: dv.x, z: dv.z, spd: dv.spd ?? 1, sprint: dv.sprint }; }
  if (!user && live && ball.holder && ball.holder.team !== p.team && guardOf(ball.holder) === p && canAct(p) && hyp(ball.holder.pos.x - p.pos.x, ball.holder.pos.z - p.pos.z) < 1.35 && Math.random() < dt * 0.05 * p.def * D().steal) doSteal(p);
  move(p, dt, tgt, ch, user);
}
function move(p, dt, tgt, ch, user) {
  const A = p.A, an = A.an, live = S.phase === 'live', h = ball.holder; p.guard = false; p.screening = false; p.sprint = false; if (an.act) return;
  const base = RUN * p.spd * (0.84 + 0.16 * p.sta), slow = (p.slowT > 0 ? 0.42 : 1) * (p.landT > 0 ? 0.5 : 1), mine = h === p, by = dirTo(p, ball.pos.x, ball.pos.z); let mode = 'free';
  if (p.moveOn > 0) { // 運球招式進行中：往招式方向移動
    p.moveOn -= dt; const v = p.moveSpd * p.spd; steer(p, p.moveDir.x * v, p.moveDir.z * v, p.moveKind === 'stepback' ? p.moveFace : null, 0.13); if (p.moveOn <= 0 && p.moveBurst) p.burstT = p.moveBurst; A.setMode('drib'); return; }
  p.burstT = (p.burstT || 0) - dt;
  if (p.pre) { steer(p, p.vel.x * 0.25, p.vel.z * 0.25, null, 0.07); A.setMode('drib'); return; }
  if (p.biteT > 0) { p.biteT -= dt; const g = ball.holder; steer(p, p.biteDir.x * 3.2, p.biteDir.z * 3.2, g ? dirTo(p, g.pos.x, g.pos.z) : null, 0.09); p.guard = true; A.setMode('low'); if (p.biteT <= 0) p.slowT = Math.max(p.slowT, 0.24); return; } // 被假動作騙到：往錯的方向多滑一步
  if (p.appr) { const v = Math.max(base * 1.12, Math.min(speedOf(p), base * SPRINT)); steer(p, p.appr.x * v, p.appr.z * v, null, 0.14); p.sprint = true; A.setMode('drib'); return; }
  const ftStill = S.phase === 'ft' && S.ft && S.ft.shooter === p && S.ft.stage !== 'setup';
  if (ftStill) { steer(p, 0, 0, dirTo(p, basketX(p.team), 0)); mode = p.drib ? 'drib' : mine ? 'hold' : 'free'; }
  else if (p.action === 'pass' || p.action === 'steal') { const g = an.goal; if (p.action === 'steal') { const a = by; steer(p, Math.sin(a) * 1.6, Math.cos(a) * 1.6, a); } else { g.vx *= 0.98; g.vz *= 0.98; g.tx = null; } mode = 'free'; }
  else if (S.phase === 'contest3' && !p.scripted) { steer(p, 0, 0, dirTo(p, basketX(p.team), 0)); mode = mine ? 'hold' : 'free'; }
  else if (p.scripted) { walkTo(p, p.scripted.x, p.scripted.z, 3.4, dirTo(p, basketX(p.team), 0), true); }
  else if (user && (inp.mag > 0.12 || mine || S.phase === 'tipoff') && S.phase !== 'ft' && !(S.phase === 'inbound' && S.ib && S.ib.thrower === p)) {
    const m = inp.mag > 0.12 ? inp.mag : 0, sprint = inp.sprintHeld && p.sta > 0.15 && m > 0.3; p.sprint = sprint; let v = m === 0 ? 0 : m < 0.55 ? lerp(1.0, 2.4, m / 0.55) : lerp(2.4, base, (m - 0.55) / 0.45); if (sprint || (mine && p.burstT > 0 && m > 0.3)) v = base * SPRINT; if (mine) v *= 0.94; v *= slow; let yaw = null;
    if (S.phase === 'tipoff') v = 0;
    if (p.post) { v = Math.min(v, 1.35); yaw = dirTo(p, basketX(p.team), 0) + Math.PI; const B = V3(basketX(p.team) - p.pos.x, 0, -p.pos.z).normalize(); if (m > 0.2 && inp.x * B.x + inp.z * B.z < -0.5) p.post.away += dt; else p.post.away = 0; if (p.post.away > 0.35 || distB(p) > 5.8 || !mine) p.post = null; }
    else if (mine) { if (m === 0) yaw = dirTo(p, basketX(p.team), 0); if (!p.drib && !p.usedDrib && m > 0.2 && (live || S.phase === 'practice' || S.phase === 'contestD') && !p.action) startDribble(p); }
    else if (live && h && h.team !== p.team) { const d = hyp(h.pos.x - p.pos.x, h.pos.z - p.pos.z); if (d < 3.2 && !sprint) { p.guard = true; v = Math.min(v, 3.5); yaw = dirTo(p, h.pos.x, h.pos.z); } else if (m === 0) yaw = by; } else if (m === 0) yaw = by;
    steer(p, inp.x / (inp.mag || 1) * v, inp.z / (inp.mag || 1) * v, yaw, 0.17);
  } else {
    tgt = tgt || aiTarget(p, ch); const dx = tgt.x - p.pos.x, dz = tgt.z - p.pos.z, d = hyp(dx, dz), onBall = live && h && h.team !== p.team && guardOf(h) === p, man = teams[1 - p.team][p.idx], dMan = man ? hyp(man.pos.x - p.pos.x, man.pos.z - p.pos.z) : 9;
    const tight = (ball.state === 'pass' && ball.pass && ball.pass.to === p) || ball.state === 'loose' || ball.state === 'shot' || !live || mine; let v = base * tgt.spd * slow * (mine ? 0.92 : 1), sprint = !!tgt.sprint && d > 1.2; if (sprint || p.burstT > 0) v = base * SPRINT * slow * (mine ? 0.92 : 1); p.sprint = sprint; if (live && S.poss === p.team && !mine && d < 3.5 && !sprint && !(p.cutting > 0) && !(p.vcutT > 0)) v = Math.min(v, 1.1 + d * 1.1); if (!live && S.phase !== 'inbound' && !sprint) v = Math.min(v, d > 5 ? 3.2 : 1.7); if (S.phase === 'inbound' && S.poss !== p.team && d < 5) v = Math.min(v, 3.4);
    let face = null, keep = false;
    if (S.phase === 'ft' && S.ft) face = dirTo(p, basketX(S.ft.team), 0);
    else if (p.boxing) { face = dirTo(p, basketX(p.boxing.team), 0); keep = d < 1.6; p.guard = true; v = Math.min(v, 3.4); }
    else if (p.post && mine) { face = dirTo(p, basketX(p.team), 0) + Math.PI; keep = true; v = Math.min(v, 1.35); }
    else if (mine) { face = dirTo(p, basketX(p.team), 0); if (S.phase === 'inbound' && S.ib) face = Math.atan2(S.ib.inward.x, S.ib.inward.z); }
    else if (S.poss !== p.team && S.poss >= 0 && (live || S.phase === 'inbound')) { const f = tgt.face || h; face = f ? dirTo(p, f.pos.x, f.pos.z) : by; const fast = man && speedOf(man) > 3.7; if (live && (onBall ? dMan < 4.2 : dMan < 3.0 || distB(p, 1 - p.team) < 6.5) && d < 2.6 && !(fast && d > 1.0)) { p.guard = onBall || dMan < 2.4; keep = true; v = Math.min(Math.max(v, 1.5), onBall ? 3.6 : 3.0); if (!onBall && !p.guard) v = Math.min(v, 2.4); } }
    else face = by;
    const scr = S.screen[p.team]; if (scr && scr.screener === p && scr.stage === 'hold') { p.screening = true; p.guard = true; const g = guardOf(scr.handler); if (g) face = dirTo(p, g.pos.x, g.pos.z); }
    if (ball.state === 'pass' && ball.pass && ball.pass.to === p) { face = by; keep = d < 1.1; }
    if (mine && live && !p.drib && !p.usedDrib && !p.action && d > 0.5 && p.holdT > 0.12 && !(p.pumpT > 0)) startDribble(p);
    if (mine && live && !p.drib && p.usedDrib) v = 0; walkTo(p, tgt.x, tgt.z, v, face, tight, keep);
  }
  const gs = hyp(an.goal.vx, an.goal.vz); if (mine) mode = p.drib ? 'drib' : gs > 0.3 ? 'free' : 'hold'; else if (p.guard || S.phase === 'tipoff') mode = 'low'; else if (mode === 'free' && !p.scripted) mode = live || S.phase === 'inbound' || (S.phase === 'ft' && p.ftSpot && distB(p, S.ft ? S.ft.team : p.team) < 6) ? 'ready' : 'rest'; A.setMode(mode); // 沒球時：比賽中屈膝準備，死球時放鬆站
}
function updatePlayers(dt) {
  S.dt = dt; const ch = (ball.state === 'loose' || ball.state === 'shot') ? chasers() : null; if (S.trans) { S.trans.t -= dt; if (S.trans.t <= 0 || S.poss !== S.trans.team || S.phase !== 'live') S.trans = null; }
  S.helpRot = [null, null]; const hh = ball.holder;
  if (hh && S.phase === 'live' && S.fc && (distB(hh) < 4 || (distB(hh) < 5 && hh.holdT > 1.2))) { const dt2 = 1 - hh.team, hp = helper(hh); if (hp) { const man = teams[hh.team][hp.idx]; let rot = null, rd = 1e9; for (const q of teams[dt2]) { if (q === hp || q === guardOf(hh)) continue; const d = hyp(q.pos.x - man.pos.x, q.pos.z - man.pos.z); if (d < rd) { rd = d; rot = q; } } if (man && rot) S.helpRot[dt2] = { helper: hp, man, rot }; } }
  for (const p of players) think(p, dt, ch);
  for (const p of players) { arms(p, dt); lookAt(p); emotes(p, dt); stepActor(p, dt); }
  // 卡位接觸
  for (const p of players) { const o = p.boxing; if (!o || airborne(p)) continue; const bx = basketX(o.team), dx = o.pos.x - p.pos.x, dz = o.pos.z - p.pos.z, d = hyp(dx, dz), behind = (o.pos.x - bx) ** 2 + o.pos.z ** 2 > (p.pos.x - bx) ** 2 + p.pos.z ** 2; if (d < 0.85 && behind && o.beatBoxT <= 0 && !airborne(o)) { o.boxedT = 0.25; o.slowT = Math.max(o.slowT, 0.12); if (d > 0.01) shift(o, dx / d * 0.4 * dt, dz / d * 0.4 * dt); if (Math.random() < dt * 0.9 * o.reb / Math.max(0.5, p.reb) * (o.role >= 3 ? 1.2 : 0.8)) o.beatBoxT = 0.7; } }
  // 身體碰撞與帶球撞人
  S.chargeCD -= dt;
  for (let i = 0; i < players.length; i++) for (let j = i + 1; j < players.length; j++) {
    const a = players[i], b = players[j], dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = hyp(dx, dz), min = 0.33 * (a.scale + b.scale); if (d >= min || d < 1e-4 || a.action === 'hang' || b.action === 'hang' || downed(a) || downed(b)) continue; const nx = dx / d, nz = dz / d;
    if (S.phase === 'live' && S.chargeCD < 0 && a.team !== b.team) { const [h, df, sgn] = ball.holder === a ? [a, b, 1] : (ball.holder === b ? [b, a, -1] : [null]); if (h && !airborne(h) && (h.vel.x * nx + h.vel.z * nz) * sgn > 3.6) { S.chargeCD = 2.5; const dsp = speedOf(df), faceDot = Math.sin(df.facing) * (h.pos.x - df.pos.x) + Math.cos(df.facing) * (h.pos.z - df.pos.z), inRA = hyp(df.pos.x - basketX(h.team), df.pos.z) < RA_R + 0.1, set = dsp < 0.6 && faceDot > 0.15 && df.guard; if (set && !inRA) { if (Math.random() < 0.15) { callFoul(h, df, 'charge'); fallDown(df, dirTo(df, h.pos.x, h.pos.z)); continue; } } else if (Math.random() < (inRA ? 0.15 : 0.07)) { callFoul(df, h, 'block'); if (Math.random() < 0.3 && !(h.A.an.act && h.A.an.act.air)) { h.mv = null; fallDown(h, null); } continue; } } }
    const fa = !!(a.A.an.act && a.action !== 'pickup'), fb = !!(b.A.an.act && b.action !== 'pickup'), wa = a.post && a.team !== b.team ? 0.2 : b.post && a.team !== b.team ? 0.8 : fa && !fb ? 0.2 : fb && !fa ? 0.8 : 0.5, ov = Math.min(min - d, 2.2 * dt); shift(a, -nx * ov * wa, -nz * ov * wa); shift(b, nx * ov * (1 - wa), nz * ov * (1 - wa));
  }
  for (const p of players) { p.screenHitT = (p.screenHitT || 0) - dt; if (!p.screening || S.phase !== 'live') continue; for (const q of opp(p)) if ((q.screenHitT || 0) <= 0 && q.slowT <= 0 && hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 0.75) { q.slowT = 0.45; q.screenHitT = 1.5; } }
  for (const p of players) { const lx = HX + 1.7, lz = HZ + 1.35, x = clamp(p.pos.x, -lx, lx), z = clamp(p.pos.z, -lz, lz); if (x !== p.pos.x || z !== p.pos.z) shift(p, clamp(x - p.pos.x, -2.4 * dt, 2.4 * dt), clamp(z - p.pos.z, -2.4 * dt, 2.4 * dt)); if (ball.holder === p && S.phase === 'live' && !airborne(p) && !p.action && (!isUser(p) || p.moveOn > 0)) { const ox = Math.abs(p.pos.x) - (HX - 0.32), oz = Math.abs(p.pos.z) - (HZ - 0.32); if (ox > 0) shift(p, -Math.sign(p.pos.x) * Math.min(ox, 5 * dt), 0); if (oz > 0) shift(p, 0, -Math.sign(p.pos.z) * Math.min(oz, 5 * dt)); } }
  const h = ball.holder; if (h && S.phase === 'live' && !airborne(h) && (Math.abs(h.pos.x) > HX + 0.05 || Math.abs(h.pos.z) > HZ + 0.05) && !(h.act && ['layup', 'dunk', 'hang'].includes(h.action))) { S.stats[h.team].tov++; h.st.tov++; outOfBounds(h.pos.x, h.pos.z, h.team); }
}
function lookAt(p) { const A = p.A; let t = ball.pos; if (ball.holder === p) { if (p.passTo) t = V3(p.passTo.pos.x, 1.5, p.passTo.pos.z); else if (p.sh || p.shotKind && ['shoot', 'layup', 'dunk', 'ftshoot', 'fake'].includes(p.action) || S.phase === 'ft') t = V3(basketX(p.team), RIM_H + 0.1, 0); else t = V3(basketX(p.team) * 0.92 + p.pos.x * 0.08, 1.9, p.pos.z * 0.3); } else if (ball.state === 'shot' && ball.shot && ball.shot.shooter === p) t = V3(basketX(p.team), RIM_H, 0); A.look = t; }
function emotes(p, dt) { const e = p.emo; if (!e) return; e.t += dt; if (e.t < 0 || p.A.an.ov || p.action || !p.A) return; p.emo = null; const n = EMO[e.kind] && pick(EMO[e.kind]); if (n && db.by[n[0]]) p.A.an.overlay(n[0], { from: n[1] || 0, to: n[2], rate: n[3] || 1, inT: 0.18, outT: 0.3, bones: 13 }); }
const EMO = { fist: [['eChest', 14, 76, 1.05], ['cFist', 12, 74, 1.1]], clap: [['sitClap', 0, 74, 1.1], ['eFive', 6, 60, 1.05]], point: [['eRun3', 58, 112, 1]], three: [['eThree', 2, 64, 1]], arms: [['cheer1', 12, 46, 1], ['cheer2', 0, 62, 1.1]], shrug: [['eRef', 22, 86, 1.05]], head: [['eMad', 5, 60, 1.05]] };
