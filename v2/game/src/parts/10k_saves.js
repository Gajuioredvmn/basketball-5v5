// ================= 快出界的球：撥回來、救回來，不准站到界外去接 =================
// 球在界外落地才算出界。只要球還在空中、伸手的人腳還踩在界內（或從界內跳起來），把它撥回場內就還能打。
// 1 追球的人只跑到線邊為止，到線之前會先煞車（lineBrake）
// 2 已經踩在界外的人不准碰球（offCourt）：以前會站在界外把球接住，直接變成對方的球
// 3 來不及站穩接、可是手搆得到：單手把球撥向場內的隊友（swat）
const _sv = V3(), overLine = (x, z, m = 0) => Math.abs(x) > HX + m || Math.abs(z) > HZ + m;
const offCourt = p => S.phase === 'live' && !airborne(p) && overLine(p.pos.x, p.pos.z, -0.06);
// 沒人的球什麼時候過線（cross）、什麼時候在界外落地（land）；不會出去就是 null
function outTime(max = 1.1) {
  if (!(ball.state === 'loose' || ball.state === 'shot' && ball.missed)) return null; let cross = -1;
  for (let t = 0; t <= max; t += 0.0334) { const B = ballAt(t, _sv); if (cross < 0) { if (overLine(B.x, B.z, 0.02)) cross = t; } if (cross >= 0 && B.y <= BALL_R + 0.03 && overLine(B.x, B.z)) return { cross, land: t }; }
  return cross < 0 ? null : { cross, land: max };
}
// 傳球飛過頭了（接的人沒接到、球正在離他遠去）：馬上算沒人的球，大家才會去追。以前要再等 0.45 秒，球早就出界了
function flownBy(ps) {
  const t = ps.to; if (S.phase !== 'live' || ps.lob || t.oop || ps.t < ps.T + 0.04) return false; const dx = ball.pos.x - t.pos.x, dz = ball.pos.z - t.pos.z, d = hyp(dx, dz);
  return d > 0.55 && dx * (ball.vel.x - t.vel.x) + dz * (ball.vel.z - t.vel.z) > 2 * d;
}
// 往線外跑的速度上限：照人煞得住的距離算（玩家自己操作的人不管，要踩出去是他的選擇）
// 平常跑動提早收；自己隊的球要出去了就用衝的，衝到線邊才收，不然還沒到就先慢下來，眼睜睜看球出去
function lineBrake(p, g) {
  if (S.phase !== 'live' || isUser(p) || airborne(p) || p.action === 'dive' || p.savT > S.gameT) return; const h = p === ball.holder, k = h ? 0.62 : 0.4, lag = h ? 0.42 : 0.2;   // 運球的人煞得比較慢，早一點收
  for (const [a, v, L] of [['x', 'vx', HX], ['z', 'vz', HZ]]) {
    const s = Math.sign(p.pos[a]) || 1, o = p.vel[a] * s, d = L - k - Math.abs(p.pos[a]) - Math.max(0, o) * lag, m = d > 0 ? Math.sqrt((h ? 6.4 : 9) * d) : -1.6; if (g[v] * s > m) g[v] = m * s;
    if (h && o > m + 0.6 && o > 1) { const b = -clamp((o - m) * 1.5, 0.8, 3.4); if (g[v] * s > b) { g[v] = b * s; g.tx = g.tz = null; g.hl = Math.min(g.hl, 0.1); } }   // 動作還在往外衝：往回用力才停得住
    if (h && !globalThis.NOEG) { const room = L - 0.5 * p.scale - Math.abs(p.pos[a]); if (room < 1.3 && o > 0) { const q = Math.max(0, room + 0.09), c = s * Math.max(0.01, Math.min(Math.sqrt(15 * q), 4.8 * q)); if (a === 'x') g.edgeX = c; else g.edgeZ = c; } }   // 最後一步也不准跨出去：沿著線的速度留著，只收住往外的那一份
  }
}
// 追沒人的球：來不及走過去就一路用衝的，不要快到了先放慢（以前離球兩公尺半以內會變成防守小碎步，看起來就是擋在那裡不去拿）
function chaseRun(p, tgt, d, v) {
  const g = p.A.an.goal, O = ball.lastTeam === p.team ? outTime(1.4) : null; if (O) p.savT = S.gameT + 0.1; if (d < 0.05) return;
  const need = d / Math.max(0.1, tgt.chase - 0.05); if (need < 0.45 * v) return; const s = need > 0.75 * v ? v : Math.min(v, Math.max(1.2, need * 1.3)), dx = tgt.x - p.pos.x, dz = tgt.z - p.pos.z;
  g.tx = g.tz = null; g.edgeX = g.edgeZ = null; g.vx = dx / d * s; g.vz = dz / d * s; g.hl = 0.11; avoid(p, g); lineBrake(p, g);
}
// 照現在往線外的速度，接住球一定會踩出去：那就不要抱住，用撥的
function carryOut(p) {
  if (globalThis.NCO || S.phase !== 'live' || airborne(p) || p.action === 'dive') return false; let bad = false;
  for (const [a, L] of [['x', HX], ['z', HZ]]) { const s = Math.sign(p.pos[a]) || 1, v = p.vel[a] * s; if (v > 1.5 && L - Math.abs(p.pos[a]) < 0.3 + v * 0.06 + v * v / 19) bad = true; }
  return bad && !!outTime(1);   // 對手最後碰到的也一樣：抱住踩出去反而變成對方的球，不如讓它出界
}
// 單手撥回來：找一個手搆得到、那一刻腳還在界內的時間點
function planSwat(p, at = 0.24) {
  const O = outTime(0.75); if (!O) return null; let best = null; const G0 = p.A.an.goal, ax = G0.vx - p.vel.x, az = G0.vz - p.vel.z, dv = hyp(ax, az) || 1;   // 起步、煞車都要時間，照現在的速度慢慢變到想要的速度來估
  for (let t = at < 0.24 ? 0.04 : 0.1; t <= Math.min(0.48, O.land - 0.02); t += 0.0334) {
    const B = ballAt(t, _sv), k2 = Math.min(1, 7 * t / dv) * t * 0.5, x = p.pos.x + p.vel.x * t + ax * k2, z = p.pos.z + p.vel.z * t + az * k2; if (overLine(x, z, -0.1) || B.y < 0.62 || B.y > p.reach + 0.02) continue;
    const K = p.A.k, c = Math.cos(p.facing) * 0.19 * K, n = Math.sin(p.facing) * 0.19 * K, dy = B.y - 1.46 * K, d = hyp(B.x - x, B.z - z), R = Math.min(hyp(B.x - x - c, dy, B.z - z + n), hyp(B.x - x + c, dy, B.z - z - n));   // 離近的那邊肩膀多遠
    if (R > 0.69 * K || d < 0.4 || Math.abs(wrap(Math.atan2(B.x - x, B.z - z) - p.facing)) > 1.25) continue;   // 直接飛向身體的用雙手接；跑到側後面的不反手去撈
    const sc = Math.abs(R - 0.5) + Math.abs(t - at) * 1.2; if (!best || sc < best.sc) best = { sc, t, x: B.x, y: B.y, z: B.z };
  }
  return best;
}
// 撥給誰：場內、不會太近、身邊人少的隊友；沒有就往場中央撥
function swatTo(p) {
  let to = null, bs = 1e9; for (const t of teams[p.team]) { if (t === p || downed(t) || overLine(t.pos.x, t.pos.z, -0.5)) continue; const d = hyp(t.pos.x - p.pos.x, t.pos.z - p.pos.z), o = nearestOpp(t)[1], L = d || 1, ux = (t.pos.x - p.pos.x) / L, uz = (t.pos.z - p.pos.z) / L; let cut = 9; for (const q of opp(p)) { const qx = q.pos.x - p.pos.x, qz = q.pos.z - p.pos.z, k = clamp(qx * ux + qz * uz, 0.4, L); cut = Math.min(cut, hyp(qx - ux * k, qz - uz * k)); } const sc = Math.abs(d - 3.6) * 0.35 - Math.min(o, 3) * 0.6 + Math.max(0, 0.9 - cut) * 2.2; if (d > 1.3 && d < 8.5 && sc < bs) { bs = sc; to = t; } }
  return to;
}
function startSwat(p) {
  if (globalThis.NSW) return false;
  if (!canAct(p) || p.noGrabT > 0.25 || ball.holder || p.swat || airborne(p) || offCourt(p)) return false; const B = planSwat(p); if (!B) return false; p.swat = { t: B.t, age: 0, h: null }; p.sprint = false; return true;
}
// 每一格：手伸到球的路上，手掌真的碰到球才撥得回來
function runSwat(p, dt) {
  const W = p.swat; if (!W) return; W.t -= dt; W.age += dt;
  if (W.done != null) { W.done += dt; if (W.done > 0.24 || downed(p) || p.action || ball.holder === p) p.swat = null; return; }   // 撥出去之後手順著球的方向送完
  if (S.phase !== 'live' || ball.holder || !['loose', 'shot'].includes(ball.state) || downed(p) || p.action || W.t < -0.14) { p.swat = null; return; }
  if (W.t > 0.05) { const B = planSwat(p, W.t); if (B) W.t = B.t; }   // 人邊跑邊修正：什麼時候碰得到球
  const [gap] = palmSweep(p, dt); W.mg = Math.min(W.mg ?? 9, gap); if (gap > 0.05 + Math.min(0.05, 1.8 * dt)) return;
  if (carryOut(p) || hyp(ball.vel.x, ball.vel.z) > 6 || (outTime(0.4)?.cross ?? 9) < 0.3) batBack(p); else p.swat = null;   // 接得住就用接的（tryGrab）
}
// 手掌已經碰到球：撥回場內
function batBack(p) {
  const to = swatTo(p), v = ball.vel, W = p.swat ||= { t: 0, age: 0.1, h: null }; W.done = 0; p.noGrabT = 0.4;
  const tx = to ? to.pos.x + to.vel.x * 0.35 : p.pos.x * 0.55, tz = to ? to.pos.z + to.vel.z * 0.35 : p.pos.z * 0.45, dx = tx - ball.pos.x, dz = tz - ball.pos.z, d = hyp(dx, dz) || 1, sp = clamp(3.4 + d * 0.55, 4, 7), T = d / sp, y1 = to ? 1.25 : 0.4;
  sfx.poke(ball.pos, camera); ball.state = 'loose'; ball.missed = false; ball.shot = null; ball.pass = null; ball.lastTeam = p.team; v.set(dx / d * sp, clamp((y1 - ball.pos.y) / T + 0.5 * G * T, 0.6, 5.2), dz / d * sp); W.dx = dx / d; W.dz = dz / d; S.swats = (S.swats || 0) + 1;
  cast(['save'], { pri: 3, ttl: 0.6, pr: 0.8, cd: 12 });
}
// 彎腰撿球沒撿到：以前會彎著腰再停 0.4 秒，看著球從旁邊滾出去。現在手一撲空就起身繼續追；手有擦到球的話球會被撥慢，下一下就撿得到
function pickupMiss(p) {
  const A = p.act; if (p.action !== 'pickup' || !A || A.gone || S.phase !== 'live' || ball.holder === p || A.ev.grab == null) return; const f = p.A.an.f, e = A.ev.grab;
  if (ball.holder) { A.gone = true; A.to = Math.min(A.to, Math.max(f + 2, Math.min(e, f + 5))); return; }
  if (f > e - 3) A.mg = Math.min(A.mg ?? 9, palmGap(p)); if (f < e + (floorPickup() ? 3.8 : 1.8)) return; A.gone = true; A.to = Math.min(A.to, f + 1.5); p.rbT = 0.06;
  if (A.mg > 0.1 || ball.state !== 'loose' || offCourt(p) || hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) > 1.3) return;
  const v = ball.vel; v.x *= 0.3; v.z *= 0.3; v.y = Math.max(v.y * 0.3, 0.7); for (const [a, L] of [['x', HX], ['z', HZ]]) { const s = Math.sign(ball.pos[a]) || 1; if (L - Math.abs(ball.pos[a]) < 1.6 && v[a] * s > -0.7) v[a] = -0.7 * s; } ball.lastTeam = p.team; sfx.poke(ball.pos, camera); S.fumbles = (S.fumbles || 0) + 1;
}
// 球已經在手上、人煞不住會踩出去：腳還沒踩到線之前馬上丟回給場內的隊友
function groundSave(p) {
  if (ball.holder !== p || S.phase !== 'live' || airborne(p) || p.holdT > 0.85 || p.holdT < 0.04 || p.passTo || p.action && !['pickup', 'rebound', 'save'].includes(p.action)) return; let bad = 0;
  for (const [a, L] of [['x', HX], ['z', HZ]]) { const s = Math.sign(p.pos[a]) || 1, v = p.vel[a] * s, room = L - Math.abs(p.pos[a]); if (v > 1.8 && room < 0.22 + v * v / 22) bad = Math.max(bad, room < 0.3 + v * 0.07 ? 2 : 1); else if (room < 0.43 && v > (p.action === 'pickup' ? -0.8 : 0.2)) bad = 2; }
  if (!bad) return; const to = swatTo(p); if (!to) { if (bad > 1) { releaseBall(p, 'loose'); batBack(p); } return; } if (bad === 1 && !p.action) { p.noGrabT = 0; doPass(p, to, 9.5); if (p.passTo) return; }
  if (bad < 2) return; p.passTo = to; p.passSpd = 8.5; p.passKind = 'passC'; p.wantLob = false; throwPass(p); p.noGrabT = 0.8; S.gsaves = (S.gsaves || 0) + 1; cast(['save'], { pri: 3, ttl: 0.6, pr: 0.7, cd: 12 });
}
// 電腦：自己隊最後碰到球、球要出去了。先看能不能正常接住（人在界內、時間夠），不行就撥
function saveTick(p, dt) {
  runSwat(p, dt); groundSave(p); pickupMiss(p); if ( p.swat || S.phase !== 'live' || ball.holder || ball.lastTeam !== p.team || !canAct(p) || hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) > 3.4) return;
  p.swCD = (p.swCD || 0) - dt; if (p.swCD > 0) return; p.swCD = 0.05; startSwat(p);
}
