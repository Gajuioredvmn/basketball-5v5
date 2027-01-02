import {indirectPass} from './passing.js';

// ================= AI =================
// ================= AI =================
const SPOTS = [[7.9, 0], [6.1, 5.0], [6.1, -5.0], [1.0, 7.05], [1.6, -2.95]];
function toWorld(team, u, v) { const s = S.attack[team]; return { x: s * BASKET_X - s * u, z: v }; }
// ================= 快攻跑道 =================
// 誰跑哪一條看現在站在哪裡，不看位置號碼（原本固定照號碼，右邊的人常常斜著橫切到左邊，擠在持球人身邊）：
// 左右兩翼先往邊線拉開再往前衝、一個人直衝籃下（走持球人的另一側）、最後面那個跟在弧頂。持球的人換了就重分，原本的跑道優先留著
const PERM4 = (() => { const o = []; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) for (let c = 0; c < 4; c++) for (let d = 0; d < 4; d++) if (new Set([a, b, c, d]).size === 4) o.push([a, b, c, d]); return o; })();
function transRoles(t, h) {
  const T = S.trans; if (!T || !h) return null; if (T.h === h && T.R) return T.R; const old = T.R, L = teams[t].filter(p => p !== h), bx = basketX(t), s = S.attack[t], hs = h.pos.z >= 0 ? 1 : -1; if (L.length < 4) return null;
  // 0 左翼（z 負）、1 右翼、2 衝籃下、3 跟進
  const cost = (p, k) => { const u = (bx - p.pos.x) * s, big = p.role >= 3, keep = old && old.get(p) === k ? -1.6 : 0; return keep + (k < 2 ? Math.abs(p.pos.z - (k ? 6.2 : -6.2)) * 0.75 + u * 0.22 + (big ? 3.2 : 0) - (p.three - 1) * 2.5 : k === 2 ? u * 0.42 + (big ? -2.2 : 0.6) - (p.canDunk ? 0.8 : 0) + (Math.sign(p.pos.z) === hs ? 0.6 : 0) : -u * 0.3 + (big ? 0 : 0.4)); };
  let best = null, bc = 1e9; for (const P of PERM4) { let c = 0; for (let i = 0; i < 4; i++) c += cost(L[i], P[i]); if (c < bc) { bc = c; best = P; } }
  T.h = h; T.side = hs; T.R = new Map(L.map((p, i) => [p, best[i]])); return T.R;
}
function transLane(p) {
  const t = p.team, bs = ball.state === 'pass' && ball.pass ? ball.pass.to : ball.holder, R = transRoles(t, bs && bs.team === t ? bs : null) || S.trans.R, k = R ? R.get(p) ?? 3 : [3, 1, 0, 3, 2][p.idx], bx = basketX(t), s = S.attack[t], u = (bx - p.pos.x) * s, hs = S.trans.side || 1;
  if (k < 2) { const z = k ? 1 : -1; if (u < 10 && u > .5 && !globalThis.NOSTRIDE && breakOpen(p) && !teams[t].some(m => m !== p && m !== bs && distB(m) < distB(p) && distB(m) < 6)) return toWorldZ(t, 1.1, z * .8);   /* 前面沒有人：不跑去底角，直接往籃下切 */ if (u > 8.5) return { x: p.pos.x + s * 6.5, z: z * 6.35 }; const w = toWorld(t, 1.5, 6.7); return { x: w.x, z: z * 6.7 }; }
  if (k === 2) return u > 6 ? { x: p.pos.x + s * 6, z: -hs * 2.3 } : toWorldZ(t, p.keyT > 0.9 ? 1.4 : 1.2, -hs * (p.keyT > 0.9 ? 3.0 : 1.0));
  return toWorldZ(t, 8.2, -hs * 2.8);
}
const toWorldZ = (t, u, z) => ({ x: basketX(t) - S.attack[t] * u, z });
function offenseSpot(p) {
  if (p.keyT > 1.2 && ball.holder !== p && ball.state !== 'shot') { const sd = Math.abs(p.pos.z) > 0.3 ? Math.sign(p.pos.z) : p.cutSide > 0 || p.idx % 2 ? 1 : -1; if (p.cutting > 0) p.cutting = 0; return { x: p.pos.x, z: sd * (KEY_HALF + 0.75), run: true }; } // 3 秒：不管在跑什麼戰術，在禁區待太久就先出來
  if (p.fkT > 0 && p.fk) return { x: p.fk.x, z: p.fk.z, run: true };   // 先往球的方向上來騙一下（10i_mates.js）
  if (p.cutting > 0) return p.cutWay != null && isUser(ball.holder) ? cutAround(p, cutTarget(p)) : cutTarget(p);
  // 快攻：兩翼沿邊線衝到底角／側翼，大個子一個衝籃下、一個在後面跟
  const tr = S.trans;
  if (tr && tr.team === p.team && ball.holder !== p) {
    return transLane(p);
  }
  if (p.vcutT > 0 && p.vc) { const c = p.vcutT > p.vc.pop ? p.vc.in : p.vc.out; return { x: c.x, z: c.z, run: true }; }
  if (p.vcutT > 0) { const base = SPOTS[p.idx]; return p.vcutT > 0.6 ? toWorld(p.team, Math.max(1.2, base[0] - 2.4), base[1] * 0.75) : toWorld(p.team, base[0] + 0.4, base[1] * 1.05); }
  const scr = S.screen[p.team];
  if (scr && scr.screener === p) return screenSpot(p, scr);
  { const bs = bookSpot(p); if (bs) return bs; }   // 正在跑戰術（10f_playbook.js）
  const ob = offSpot(p); if (ob) return ob;
  const h = ball.holder;
  const play = S.play[p.team];
  const slot = play !== 'three' && floorSlot(p, h);
  let [u, v] = slot || SPOTS[p.idx];
  const bs = h ? (h.pos.z >= 0 ? 1 : -1) : 1;
  if (play === 'post') {
    if (p.role === 4) { u = 1.7; v = bs * (KEY_HALF + 0.5); }
    else if (slot) ;   // 低位一對一：其他人照樣站開，底角和弱側都留人
    else if (p.role === 3) { u = 5.4; v = -bs * 1.8; }
    else if (p.idx === 2) { u = 1.0; v = -bs * 7.05; }
  } else if (play === 'pnr' && globalThis.NOSLOT) {
    if (p.role === 3) { u = 1.0; v = 7.05; } else if (p.idx === 2) { u = 1.0; v = -7.05; }
  } else if (play === 'three' && (p.idx === 1 || p.idx === 2)) {
    // 射手繞掩護：在籃下與側翼／底角之間來回
    p.runT = (p.runT || 0) + S.dt;
    const ph = Math.floor((p.runT + p.idx * 1.6) / 3.2) % 2;
    const sd = p.idx === 1 ? 1 : -1;
    if (ph === 0) { u = 1.6; v = sd * 1.9; } else { u = p.idx === 1 ? 6.6 : 0.9; v = sd * (p.idx === 1 ? 4.6 : 7.0); }
  } else if (play === 'three' && p.role >= 3) { u = 4.2; v = (p.role === 3 ? 1 : -1) * 3.0; }
  let w = toWorld(p.team, u, v);
  if (h && h !== p && h.team === p.team) {
    const d = hyp(h.pos.x - w.x, h.pos.z - w.z);
    if (d < 2.8) { const away = Math.sign(v - h.pos.z) || 1; w = toWorld(p.team, Math.max(1.0, u - 1.5), clamp(v + away * 2.6, -7.1, 7.1)); }
  }
  if (p.relocT > 0) { const k = slot ? .3 : 1; w = toWorld(p.team, clamp(u + p.reloc[0] * k, 0.9, 8.2), clamp(v + p.reloc[1] * k, -7.1, 7.1)); } // 傳球後換位置
  // 拉開空間：跟隊友站太近（3m 內）就往外推開
  for (const t of teams[p.team]) {
    if (t === p || t === h) continue;
    const dx = w.x - t.pos.x, dz = w.z - t.pos.z, d = hyp(dx, dz);
    if (d < 3.0 && d > 0.01) { const k = (3.0 - d) * 0.6; w = { x: w.x + dx / d * k, z: clamp(w.z + dz / d * k, -7.2, 7.2) }; }
  }
  // 原本站三分線外的人，推開後也要留在線外（射手不要被擠進線內）
  const base = toWorld(p.team, u, v);
  if (isThreeSpot(base.x, base.z, p.team) && !isThreeSpot(w.x, w.z, p.team)) {
    const bx2 = basketX(p.team), dx = w.x - bx2, dz = w.z, dd = hyp(dx, dz) || 1;
    if (Math.abs(dz) >= THREE_SIDE - 0.3 && Math.abs(dx) < 4.2) w = { x: w.x, z: Math.sign(dz) * 7.05 };
    else w = { x: bx2 + dx / dd * 7.75, z: clamp(dz / dd * 7.75, -7.2, 7.2) };
  }
  // 3 秒：在禁區待太久就出來
  if (p.keyT > 1.6) w = { x: w.x, z: (p.pos.z < 0 ? -1 : 1) * (KEY_HALF + 0.7) };
  // 位置換了就小跑過去，不要用走的：還沒到位球又傳走，場地永遠拉不開
  if (slot) { w.slot = true; if (hyp(w.x - p.pos.x, w.z - p.pos.z) > (p.slotRun ? .9 : 2.1)) w.run = p.slotRun = true; else p.slotRun = false; }
  return w;
}
// 同一時間只有一個人可以離開自己的人去幫忙擋持球人：已經指派協防的、籃下負責封的、弱側縮進來的優先，都沒有就挑離切入路線最近的那個。
// 原本「站在路線上的人不用讓開」對五個人都成立，持球人一往裡切，全部的人都留在他身邊
function soleHelper(h) {
  const t = 1 - h.team, K = S.soleH || (S.soleH = {}); if (K.at === S.gameT && K.h === h) return K.p;
  const prim = guardOf(h), hs = S.helpRot && S.helpRot[t]; let best = null, bs = 1e9;
  if (hs && hs.handler === h && hs.helper) best = hs.helper;
  else if (S.back && S.back.team === h.team && S.back.rim) best = S.back.rim;   // 回防時守籃下的那個
  else if (S.defense[t] === 'zone' && teams[t][4]) best = teams[t][4];
  else for (const q of teams[t]) {
    if (q === prim || !solid(q) || downed(q)) continue; const hd = distB(h) || 1, lx = (basketX(h.team) - h.pos.x) / hd, lz = -h.pos.z / hd, ex = q.pos.x - h.pos.x, ez = q.pos.z - h.pos.z, a = ex * lx + ez * lz;
    const c = (a < 0.3 ? 6 : 0) + Math.abs(ex * lz - ez * lx) + 0.35 * Math.max(0, a) - (q.rimT > 0 ? 3 : 0) - (S.lowMan && S.lowMan.p === q ? 1.2 : 0) - (K.p === q ? 0.6 : 0); if (c < bs) { bs = c; best = q; }
  }
  K.at = S.gameT; K.h = h; K.p = best; return best;
}
// 區域防守（照位置守，同時認人）：球一離手就往接球的人那邊移，不等他接到；每個人顧自己那一區裡最近的對手，離球一個傳球的往他身上靠、弱側的縮回來。
// 原本只看持球人的位置平移，射手站在兩個人的區域中間就沒人管，空檔出手將近一半
const ZONE = [[6.3, 2.0], [6.3, -2.0], [2.6, 4.4], [2.6, -4.4], [1.6, 0]];
function zonePlan(t) {
  const o = 1 - t, K = (S.zoneP || (S.zoneP = [null, null])); if (K[t] && K[t].at === S.gameT) return K[t]; const H = ball.holder && ball.holder.team === o ? ball.holder : ball.state === 'pass' && ball.pass && ball.pass.to.team === o && !ball.pass.lob ? ball.pass.to : null;
  const A = K[t] = { at: S.gameT, H, on: null, m: [null, null, null, null, null] }; if (!H) return A; const W_ = ZONE.map(z => toWorld(o, z[0], z[1])); let bd = 5.2;
  for (const q of teams[t]) { if (isUser(q) || downed(q)) continue; const w = W_[q.idx], d = hyp(w.x - H.pos.x, w.z - H.pos.z) * 0.65 + hyp(q.pos.x - H.pos.x, q.pos.z - H.pos.z) * 0.35 - (S.zoneBall === q ? 0.7 : 0); if (d < bd) { bd = d; A.on = q; } }
  const L = []; for (const q of teams[t]) if (q !== A.on) for (const e of teams[o]) { if (e === H) continue; const w = W_[q.idx], d = hyp(w.x - e.pos.x, w.z - e.pos.z); if (d < 5.2) L.push([d + (ball.holder ? 0 : 0) - 0.03 * hyp(e.pos.x - H.pos.x, e.pos.z - H.pos.z), q, e]); }
  L.sort((a, b) => a[0] - b[0]); const used = new Set(); for (const [, q, e] of L) if (!A.m[q.idx] && !used.has(e)) { A.m[q.idx] = e; used.add(e); }
  if (fresh3(t)) for (const e of teams[o]) { if (e === H || used.has(e) || distB(e) < 3.6) continue; let b = null, bq = 9; for (const q of teams[t]) { if (q === A.on || A.m[q.idx] || q.idx === 4) continue; const w = W_[q.idx], d = hyp(w.x - e.pos.x, w.z - e.pos.z); if (d < bq) { bq = d; b = q; } } if (b) { A.m[b.idx] = e; used.add(e); } }   // 一區擠了兩個人：離得最近、手上沒人的隊友也要認一個
  S.zoneBall = A.on; return A;
}
// 區域防守的補防：外圍那個人被過了、球往籃下來，離補防點最近的（通常是中鋒）站出去擋，他原本顧的那個人由最近的隊友縮進來接手
function zoneHelp(t, A, H) {
  if (A.hz !== undefined) return A.hz; A.hz = null; if (H !== ball.holder || S.phase !== 'live') return null; const d = distB(H) || 1, bx = basketX(H.team), into = ((bx - H.pos.x) * H.vel.x - H.pos.z * H.vel.z) / d, on = A.on, front = on && ((on.pos.x - H.pos.x) * (bx - H.pos.x) + (on.pos.z - H.pos.z) * -H.pos.z) / d > 0.35 && hyp(on.pos.x - H.pos.x, on.pos.z - H.pos.z) < 1.7;
  if (!(into > 1.6 && d < 7 || d < 3.4) || front && d > 3.4 && into < 3) return null; const hp = helpSpot(H); let a = null, ad = 4.6, b = null, bd = 5; for (const q of teams[t]) { if (q === on || isUser(q) || downed(q) || !solid(q)) continue; const e = hyp(q.pos.x - hp.x, q.pos.z - hp.z) - (q.idx === 4 ? 0.6 : 0); if (e < ad) { ad = e; a = q; } } if (!a) return null;
  const m = A.m[a.idx]; for (const q of teams[t]) { if (q === on || q === a || isUser(q) || downed(q) || !solid(q)) continue; const e = m ? hyp(q.pos.x - m.pos.x, q.pos.z - m.pos.z) : hyp(q.pos.x - bx, q.pos.z); if (e < bd) { bd = e; b = q; } } return A.hz = { a, b, m, x: hp.x, z: hp.z };
}
function zoneSmart(p) {
  const o = 1 - p.team, A = zonePlan(p.team), H = A.H; if (!H) return null; const bx = basketX(o), w = toWorld(o, ZONE[p.idx][0], ZONE[p.idx][1]);
  if (A.on === p) { const gx = bx - H.pos.x, gz = -H.pos.z, g = hyp(gx, gz) || 1, l = g < 9 ? 1.0 : 1.5, far = hyp(H.pos.x - p.pos.x, H.pos.z - p.pos.z); if (H === ball.holder && far < 2.4 && !H.post && !H.action) return onBallSpot(p, H, { x: gx / g, z: gz / g }, (H.vel.x * gx + H.vel.z * gz) / g, l); return { x: H.pos.x + gx / g * l, z: H.pos.z + gz / g * l, face: H, run: far > 2.4 }; }
  if (fresh3(p.team)) { const hz = zoneHelp(p.team, A, H); if (hz) { if (hz.a === p) return { x: hz.x, z: hz.z, face: H, run: true, spd: 1 }; if (hz.b === p) { const m = hz.m; return m ? { x: m.pos.x * 0.72 + bx * 0.28, z: m.pos.z * 0.72, face: H, run: true, spd: 1 } : { x: bx - Math.sign(bx) * 1.3, z: Math.sign(p.pos.z || 1) * 0.9, face: H, run: true }; } } }
  let x = w.x + clamp((H.pos.x - w.x) * 0.25, -1.4, 1.4), z = w.z + clamp((H.pos.z - w.z) * 0.3, -1.6, 1.6); const e = A.m[p.idx]; if (!e) return { x, z, face: H };
  if (fresh3(p.team) && distB(e) < 4.2) { const rx = bx - e.pos.x, rz = -e.pos.z, r = hyp(rx, rz) || 1, qx = H.pos.x - e.pos.x, qz = H.pos.z - e.pos.z, q = hyp(qx, qz) || 1, k = globalThis.ZI || [0.5, 0.4]; return { x: e.pos.x + e.vel.x * 0.15 + rx / r * Math.min(k[0], r * 0.4) + qx / q * k[1], z: e.pos.z + e.vel.z * 0.15 + rz / r * Math.min(k[0], r * 0.4) + qz / q * k[1], face: H, run: hyp(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > 1.6 }; }   // 籃下的人：站在球和他中間、靠籃框半步，不讓球輕鬆塞進來
  if (fresh3(p.team)) {   // 認了人：縮在自己那一區沒關係，但球傳過去時要來得及伸手干擾。離球越近（傳球越快）就要站得越近；不會投的人可以放遠一點
    const Z = globalThis.ZT || [1.4, 0.12, 2.4, 0.6], near = hyp(e.pos.x - H.pos.x, e.pos.z - H.pos.z), out = isThreeSpot(e.pos.x, e.pos.z, e.team), sl = p.idx === 4 && distB(e) > 5 ? 3.4 : distB(e) < 3.6 ? 0.9 : clamp(Z[0] + Z[1] * (near - 3.5), 1.2, Z[2]) + (out && e.three < 0.95 ? Z[3] : out ? 0 : 0.35), ex = x - e.pos.x, ez = z - e.pos.z, l = hyp(ex, ez) || 1;
    if (l > sl) { x = e.pos.x + ex / l * sl; z = e.pos.z + ez / l * sl; } return { x, z, face: H, run: hyp(x - p.pos.x, z - p.pos.z) > 1.8 };
  }
  const dx = bx - e.pos.x, dz = -e.pos.z, l = hyp(dx, dz) || 1, tx = e.pos.x + dx / l * 1.3, tz = e.pos.z + dz / l * 1.3, near = hyp(e.pos.x - H.pos.x, e.pos.z - H.pos.z), f = (near < 6 ? 0.62 : near < 9 ? 0.42 : 0.26) + (e.three > 1.05 && isThreeSpot(e.pos.x, e.pos.z, e.team) ? 0.1 : 0) - (p.idx === 4 && l > 5 ? 0.35 : 0);
  x = lerp(x, tx, f); z = lerp(z, tz, f); return { x, z, face: H, run: hyp(x - p.pos.x, z - p.pos.z) > 2.2 };
}
function zoneSpot(p) {
  if (fresh(p.team)) { const r = zoneSmart(p); if (r) return r; }
  const h = ball.holder, offT = 1 - p.team;
  const Z = [[6.3, 2.0], [6.3, -2.0], [2.6, 4.4], [2.6, -4.4], [1.6, 0]];
  const [u, v] = Z[p.idx];
  const w = toWorld(offT, u, v);
  const bp = h ? h.pos : ball.pos;
  // 整個區域往球的方向移動
  const dx = clamp((bp.x - w.x) * 0.25, -1.4, 1.4), dz = clamp((bp.z - w.z) * 0.3, -1.6, 1.6);
  let x = w.x + dx, z = w.z + dz;
  if (h && h.team === offT) {
    // 球進到誰的區域，誰就上前防持球者
    let best = null, bd = 1e9;
    for (const q of teams[p.team]) { const ww = toWorld(offT, Z[q.idx][0], Z[q.idx][1]); const d = hyp(ww.x - h.pos.x, ww.z - h.pos.z) - (S.zoneBall === q ? 0.8 : 0); if (d < bd) { bd = d; best = q; } }
    S.zoneBall = best;   // 球在兩個區域中間時由同一個人守到底，不會兩個人一起上來
    if (best === p && bd < 4.2) { const bx = basketX(offT); const toB = new THREE.Vector3(bx - h.pos.x, 0, -h.pos.z).normalize(); x = h.pos.x + toB.x * 1.2; z = h.pos.z + toB.z * 1.2; }
  }
  return { x, z, face: h || null };
}
// 對方起手投籃：離他最近的人往前踏一大步、舉手封，站到他身前一個手臂的距離（留落地的空間，不撞上去）。
// 原本只有「機率起跳」這一種反應，沒起跳的人就站在一公尺半外看他投
function closeOut(p) {
  const sh = p.contestOf; if (!(p.upAt > 0) || !fresh(p.team) || !sh || S.gameT < p.upAt) return null;
  if (S.gameT - p.upAt > 1.1 || sh.action !== 'shoot' || !(ball.holder === sh || ball.shot && ball.shot.shooter === sh && ball.state === 'shot' && S.gameT - p.upAt < 0.75)) { p.upAt = 0; return null; }
  const bx = basketX(sh.team), dx = p.pos.x - sh.pos.x, dz = p.pos.z - sh.pos.z, d = hyp(dx, dz) || 1, gx = bx - sh.pos.x, gz = -sh.pos.z, g = hyp(gx, gz) || 1, ux = dx / d * 0.6 + gx / g * 0.4, uz = dz / d * 0.6 + gz / g * 0.4, u = hyp(ux, uz) || 1;
  if (ball.holder === sh && d < 2.1 && !p.action) p.handsUp = Math.max(p.handsUp || 0, 0.42);
  const r = 0.94 - 0.12 * lineD(p.team); return { x: sh.pos.x + ux / u * r, z: sh.pos.z + uz / u * r, face: sh, spd: 1, lunge: true };
}
// 守持球人：看他的速度預判，他一起步就往他要去的那條線前面擋（原本要等目標點偏了 0.7 公尺才動，每次都慢半拍被一步過）。
// 難度低的對手預判得少
// 他做招式的時候有沒有看穿：看穿就照樣跟著他的重心走，沒看穿就慢半拍。一直用同一招（10h_scout.js 記的 mv）越來越容易被看穿
function readMove(p, h) {
  const M = h.action === 'move' && (h.mv || h.sbk); if (!M) return false;
  if (M.seen == null) M.seen = Math.random() < clamp(0.22 * p.def / (p.team === 1 ? D().react : 1) + 0.8 * scMove(scoutRead(h), h.mv ? h.mv.kind : 'stepback'), 0, 0.92);
  return M.seen;
}
function onBallSpot(p, m, toB, into, gap) {
  const sp = hyp(m.vel.x, m.vel.z), R = scoutRead(m), dB = distB(m), hot = scHot(R, m.pos.x, m.pos.z, m.team), OB = globalThis.OB || [1, 1], WL = lineD(p.team), L = 0.22 * (1 + 0.5 * WL) * clamp(p.def, 0.8, 1.25) / (p.team === 1 ? D().react : 1) * (fresh3(p.team) && dB > 6.6 && into < 2.4 ? OB[0] : 1); let ux = toB.x, uz = toB.z;
  // 被過了（人已經跟他平行或落在後面、他還在往裡切）：轉身全速跑回籃框前面那一點，從他旁邊搶回身位。
  // 原本還是要跑到「他前面一步」，那條線從他身上穿過去，人就一直在他背後煞車，越追越慢
  if (!globalThis.NOREC) { const rx = p.pos.x - m.pos.x, rz = p.pos.z - m.pos.z, ahead = rx * toB.x + rz * toB.z, lat = rx * toB.z - rz * toB.x;
    if (into > 1.4 && dB > 1.5 && dB < 9.5 && ahead < (p.recT > S.gameT ? 0.75 : 0.3)) { p.recT = S.gameT + 0.3; const r = clamp(dB * 0.35, 0.7, 1.4), w = clamp(lat || 0.01, -0.45, 0.45), bx = basketX(m.team); return { x: bx - toB.x * r + toB.z * w, z: -toB.z * r - toB.x * w, face: m, run: true }; } }
  // 已經擋在他正前方、他還往裡面衝：站住，只跟著左右移，用身體把他頂在這裡。原本會照他的速度一直往後退，人擋在前面卻等於陪他走到籃下
  if (!globalThis.NOHOLD && dB > 1.6 && dB < 6 && into > 0.8) { const rx = p.pos.x - m.pos.x, rz = p.pos.z - m.pos.z, a = rx * toB.x + rz * toB.z, l = rx * toB.z - rz * toB.x, vl = m.vel.x * toB.z - m.vel.z * toB.x;
    if (a > 0.3 && a < 1.9 && Math.abs(l) < 0.85) { const al = Math.max(0.62, a - 0.25 * smooth(1, 1.7, a)), w = vl * 0.24; return { x: m.pos.x + toB.x * al + toB.z * w, z: m.pos.z + toB.z * al - toB.x * w, face: m, onb: Math.max(2, Math.abs(vl)) }; } }
  if (WL && dB < 9) gap *= 1 - 0.22 * WL;   // 防守型的球隊貼得更近，他一起步就更早擋到他要走的線上
  if (guardLine(p.team)) gap = Math.min(gap, 0.85); if (R) gap = clamp(gap - 0.14 * R.three - 0.16 * hot + SCW.gap * R.drive * smooth(5, 7, dB) * (1 - hot), 0.8, 1.7);   // 愛投的貼近一點，愛切的退半步
  // 越靠近籃框，他最後一定往籃框轉：不要照他現在往底線衝的方向去堵，會衝過頭、把裡面讓出來
  const nr = globalThis.NONR ? 1 : smooth(2.2, 6.6, dB);
  if (sp > 1.4 && into > 0.4) { const k = clamp((into - 0.4) / 2.6, 0, 1) * 0.55 * nr * (1 + 0.3 * WL) * (fresh3(p.team) && dB > 6.6 && into < 2.4 ? OB[1] : 1) * (1 - 0.5 * hot); ux = ux * (1 - k) + m.vel.x / sp * k; uz = uz * (1 - k) + m.vel.z / sp * k; const l = hyp(ux, uz) || 1; ux /= l; uz /= l; }
  if (R && R.fav && R.fav.k > 0.15) {   // 他正往最愛的那個點走：先到那裡等，不是跟在旁邊跑
    const s = S.attack[m.team], fx = s * (BASKET_X - R.fav.u), fz = R.fav.v * s, ex = fx - m.pos.x, ez = fz - m.pos.z, e = hyp(ex, ez) || 1, go = (m.vel.x * ex + m.vel.z * ez) / e;
    if (e < 5.2 && (go > 1 || e < 1)) { const bx = basketX(m.team), g = hyp(bx - fx, fz) || 1, w = Math.min(0.85, R.fav.k * 1.1) * smooth(5.2, 3.4, e), q = e < 1 ? 0.82 : 0.6; return { x: lerp(m.pos.x + m.vel.x * L + ux * gap, fx + (bx - fx) / g * q, w), z: lerp(m.pos.z + m.vel.z * L + uz * gap, fz - fz / g * q, w), face: m, onb: sp }; }
  }
  let sx = 0, sz = 0; if (R && R.side) { const w = R.side * SCW.shade * smooth(3.5, 6, dB); sx = toB.z * w; sz = -toB.x * w; }   // 知道他愛往哪一側切：先站偏那一側，逼他走另一邊
  const vt = (m.vel.x * toB.z - m.vel.z * toB.x) * L * (nr - 1);   // 橫向的提前量也跟著收
  return { x: m.pos.x + m.vel.x * L + ux * gap + sx + toB.z * vt, z: m.pos.z + m.vel.z * L + uz * gap + sz - toB.x * vt, face: m, onb: sp };
}
// 弱側低位的人縮進去多深：對方在外面運球時縮一半，正往裡切、背框、或已經到罰球線附近才整個縮到籃下
function lowIn(h, t) {
  const want = !h || h.post || S.helpNeed ? 1 : Math.max(0.48 + 0.15 * paintD(t), smooth(0.15, 0.7, drivePressure(h)), smooth(7.4, 5.6, distB(h))), L = S.lowA || (S.lowA = [0.5, 0.5]);
  return L[t] = clamp(lerp(L[t], want, 1 - Math.exp(-S.dt / (want > L[t] ? 0.12 : 0.4))), 0.3, 1);
}
// 防高球：會灌籃、外線不準的人站在籃下兩到五公尺，持球的人又看得到他的時候，守他的人要站在他和籃框之間深一點，球拋起來才來得及跳過去撥。
// 對方很愛傳高球（10h_scout.js 記的 lob）就再深一點
function lobSag(h, man, dB) {
  if (!h || h.team !== man.team || !man.canDunk || man.three >= 0.95 || dB < 1.6 || dB > 5.6 || !S.fc) return 0; const d = distB(h); if (d < 3 || d > 11) return 0;
  const R = scoutRead(h); return (0.13 + 0.12 * (R ? R.lob : 0)) * smooth(5.6, 4.4, dB);
}
const h0f = p => ball.holder && ball.holder.team !== p.team && guardOf(ball.holder) === p && !isUser(p) && foulNow(p.team);
function defenseSpot(p) {
  const sch = S.defense[p.team];
  if (sch === 'zone' && !foulNow(p.team) && S.fc && S.poss === 1 - p.team) return zoneSpot(p);
  if (sch === 'press' && pressing(p.team)) { const ps = pressSpot(p); if (ps) return ps; }
  if (p.rimT > 0 && p.contestOf && (ball.holder === p.contestOf || (ball.shot && ball.shot.shooter === p.contestOf))) { const sh = p.contestOf, rx = basketX(sh.team), dx = sh.pos.x - rx, dz = sh.pos.z, l = hyp(dx, dz) || 1, r = Math.min(0.9, l * 0.5), R0 = S.gameT - (p.rimAt ?? 0) > 0.14 * (p.team === 1 ? D().react : 1) ? finishAt(sh) : null; if (R0) return { x: R0.x, z: R0.z, face: sh, run: true }; return { x: rx + dx / l * r, z: dz / l * r, face: sh, run: true }; }   // 對方起步上籃或灌籃，這個人是籃下負責封的（notifyShot）：擋到他和籃框之間
  { const cv = screenCover(p); if (cv) return cv; }   // 對付持球掩護（10f_playbook.js）
  if (h0f(p)) { const h = ball.holder; return { x: h.pos.x + h.vel.x * 0.2, z: h.pos.z + h.vel.z * 0.2, face: h, run: true, spd: 1 }; }   // 要故意犯規停錶：直接上去抱
  const man = manOf(p);   // 照對位；玩家操作的人自己上去防別人防的持球人時兩個人換防（userSwitch），原本防持球人的電腦隊友改去顧玩家丟下的那個人
  const bx = basketX(1 - p.team), s = S.attack[1 - p.team];
  const toB = new THREE.Vector3(bx - man.pos.x, 0, -man.pos.z); const dB = toB.length(); toB.normalize();
  let x, z, hurry = false, jog = false;   // hurry：這個位置要全速跑過去（協防）；jog：用一般跑步的速度過去，不套滑步防守的速度上限
  const manBack = (man.pos.x * s) < -1;
  const h = ball.holder;
  if (h === man) {
    if (manBack) { const w = toWorld(1 - p.team, 10.5, man.pos.z * 0.6); return { x: w.x, z: w.z, face: man }; }
    // 在他的射程內要貼到一個手臂的距離，不然拔起來投就是空檔；他起速往裡衝時退半步。不會投的人放遠一點防切入
    const into = (man.vel.x * toB.x + man.vel.z * toB.z), range = man.three >= 1.05 ? 9.2 : man.three >= 0.9 ? 8.5 : 6.2, gap = dB < range && man === ball.holder && fresh(p.team) ? clamp(0.98 + Math.max(0, into) * 0.13, 0.98, 1.5) : clamp(dB * 0.15 + 0.9, 1.0, 1.6);
    if (fresh(p.team) && !h.post && (!h.action || readMove(p, h))) return onBallSpot(p, man, toB, into, h.action ? Math.min(gap, 0.9) : gap);
    x = man.pos.x + toB.x * gap; z = man.pos.z + toB.z * gap;
  } else {
    const bp = h ? h.pos : ball.pos, low = S.lowMan && S.lowMan.p === p ? S.lowMan : null;
    if (low) { const a = lowIn(h, p.team), mx = lerp(man.pos.x, bx, 0.12), mz = man.pos.z * 0.88; x = lerp(mx, low.x, a); z = lerp(mz, low.z, a); jog = hyp(x - p.pos.x, z - p.pos.z) > 2; }   // 弱側低位的人：縮到禁區邊（pickLow）；離得遠就用跑的過去，不是一路滑步
    else {
    // 外線射手只放半步，弱側長人才縮進禁區。
    const shooter = isThreeSpot(man.pos.x, man.pos.z, man.team) && man.three >= .95;
    const sr = h && h.team !== p.team ? scoutRead(h) : null, hog = sr ? sr.hog * SCW.pack : 0;   // 一直自己切、很少傳的人：大家往禁區縮，逼他把球傳出來
    const sag = shooter ? (.105 + .15 * hog) * (1 - .55 * lineD(p.team)) : .205 + .13 * hog + .05 * paintD(p.team)+ lobSag(h, man, dB), LA = .32 * lineD(p.team), mx = man.pos.x + man.vel.x * LA, mz = man.pos.z + man.vel.z * LA;   // 防守型的球隊跟著對手的跑動提前移動，不是等他跑開了才追
    x = mx + (bx - mx) * sag; z = mz * (1 - sag);
    const tb = hyp(bp.x - x, bp.z - z) || 1;
    const deny = sr && sr.top === man.num && distB(man) > 3.5 ? sr.topK : 0, help = Math.min(shooter ? (.48 + .5 * hog) * (1 - .5 * lineD(p.team)) : .87 + .4 * hog, tb * (.13 + .07 * hog));
    if (deny) { x = lerp(x, man.pos.x + (bp.x - man.pos.x) / (tb + 0.5) * 1.05, 0.75 * deny); z = lerp(z, man.pos.z + (bp.z - man.pos.z) / (tb + 0.5) * 1.05, 0.75 * deny); }   // 他最愛傳的那個人：站進傳球路線
    x += (bp.x - x) / tb * help; z += (bp.z - z) / tb * help;
    // 無球側若有隊友即將補到同一點，往自己的對位靠回，讓出協防路線。
    if (S.fc && h && h.team !== p.team) {
      let separation = 0;
      for (const q of teams[p.team]) {
        if (p === q || !solid(q)) continue;
        const d = hyp(x-q.pos.x-.22*q.vel.x, z-q.pos.z-.22*q.vel.z);
        separation = Math.max(separation, 1-smooth(1.25, 2.65, d));
      }
      const gap = hyp(x-man.pos.x, z-man.pos.z);
      const back = separation * clamp(1-.78/(gap || 1), 0, 1);
      x += (man.pos.x-x)*back; z += (man.pos.z-z)*back;
    }
    }
    // Read the actual cutter instead of waiting for a pass while he
    // runs across the lane. Trail the inside shoulder, with room to go
    // over or under the stationary body. Low help still has priority.
    const pair=h && (S.off?.[h.team] || S.book?.[h.team]?.pk);
    if(!low && pair?.pad?.handler===man && pair.stage!=='show' && S.fc){
      const v=speedOf(man), lead=smooth(.7,3.4,v);
      const aim=pair.stage==='run' ? .86 : .38+.38*lead;
      const x1=man.pos.x+man.vel.x*.155+.68*toB.x;
      const z1=man.pos.z+man.vel.z*.155+.68*toB.z;
      x=lerp(x,x1,aim);z=lerp(z,z1,aim);
      if(hyp(p.pos.x-x,p.pos.z-z)>.92 && v>1.05)hurry=true;
    }
    // 協防與包夾：持球者切入禁區，或在低位持球太久
    // 不是在防持球人的人，不能站到持球人身邊（那等於包夾）：外線至少離他 2.8 公尺，他越靠近籃框範圍越小（禁區裡本來就該縮過去）；自己防的人本來就在持球人旁邊時，最近只能到「那個人離持球人距離」的八成五；自己防的人正在幫持球人擋人時可以近一點（退在掩護的後面等，不貼上去）。協防、輪轉另外算
    const keepOff = () => { if (h && h.team !== p.team && S.phase === 'live') {
      if (p === soleHelper(h)) { const hd = distB(h) || 1, lx = (basketX(h.team) - h.pos.x) / hd, lz = -h.pos.z / hd; if (h.vel.x * lx + h.vel.z * lz > 1.2 && (x - h.pos.x) * lx + (z - h.pos.z) * lz > 0.3 && Math.abs((x - h.pos.x) * lz - (z - h.pos.z) * lx) < 1.5) return; }   // 他正往籃框切、這個人就站在他的路上：不讓開
      const sc = S.screen[h.team], md = hyp(man.pos.x - h.pos.x, man.pos.z - h.pos.z), rm = Math.min(clamp(distB(h) * 0.42, 0.9, 2.8), Math.max(0.9, md * 0.85), sc && sc.screener === man && sc.stage !== 'roll' && sc.stage !== 'pop' ? 1.9 : 9), ex = x - h.pos.x, ez = z - h.pos.z, e = hyp(ex, ez);
      if (e < rm) {
        const dx = man.pos.x - x, dz = man.pos.z - z, qa = dx * dx + dz * dz;
        if (qa > 0.01 && md > rm + 0.05) { const qb = 2 * (ex * dx + ez * dz), t = Math.min(1, (-qb + Math.sqrt(qb * qb - 4 * qa * (e * e - rm * rm))) / (2 * qa)); x += dx * t; z += dz * t; }   // 往自己防的人那邊退到範圍外（他本來就該在那個人附近）。沿半徑往外推的話，被推出去的幾個人會擠在持球人防守者的背後
        else { let ux = ex, uz = ez, ul = e; if (e < 0.25) { ux = man.pos.x + (bx - man.pos.x) * 0.3 - h.pos.x; uz = man.pos.z * 0.7 - h.pos.z; ul = hyp(ux, uz) || 1; } x = h.pos.x + ux / ul * rm; z = h.pos.z + uz / ul * rm; }
      }
    } };
    keepOff();
    const hs=S.helpRot?.[p.team];
    if(hs?.helper===p && h===hs.handler){   // 協防是這一格開頭指派的；輪到這個人想的時候持球人可能已經把球傳出去或投出去（h 是空的），那就不再去補
      // 協防的人擋在持球人和籃框之間、靠籃框這一頭等他（helpSpot），稍微偏向自己來的那一側
      const hp = helpSpot(h), lane = hp.lane, side = Math.sign((p.pos.z-h.pos.z)*lane.x - (p.pos.x-h.pos.x)*lane.z) || 1;
      x = hp.x - lane.z*side*.3; z = hp.z + lane.x*side*.3; hurry = true;   // 用跑的到位：慢慢滑過去的話他已經上完籃了
    }
    // The second line stays in its passing lane. Do not send a third
    // defender into a double-team or pull the on-ball defender away.
    if (h && S.fc && h.team!==p.team && p!==hs?.helper && !low) {
      let sx=0,sz=0;
      for(const q of teams[p.team]){
        if(q===p || !solid(q) || downed(q))continue;
        const dx=x-q.pos.x-.18*q.vel.x,dz=z-q.pos.z-.18*q.vel.z;
        const dist=hyp(dx,dz),w=1-smooth(.95,2.55,dist);
        const tangent=(-toB.z*dx+toB.x*dz)/(dist||1);
        const sign=Math.abs(tangent)>.16?Math.sign(tangent):Math.sign(p.idx-q.idx);
        sx-=toB.z*w*sign;sz+=toB.x*w*sign;
      }
      const gain=Math.min(.60,.72/(hyp(sx,sz)||1));
      x=clamp(x+sx*gain,-HX+.48,HX-.48);
      z=clamp(z+sz*gain,-HZ+.48,HZ-.48);
      keepOff();   // 往旁邊錯開之後可能又站進持球人身邊：再推出去一次
    }
    // 輪轉：有人去協防時，離得最近的隊友補到協防者原本盯的人和籃框之間
    if(hs?.rot===p){
      const m=hs.man, a=distB(m)<3?.7:.45;
      x=lerp(x,m.pos.x*.84+bx*.16,a);z=lerp(z,m.pos.z*.84,a); keepOff();   // 去補隊友的人，不是去夾持球的人
      jog=hyp(x-p.pos.x,z-p.pos.z)>1;   // 用跑的過去：滑步過去的話球都傳到了人還在半路
    }
  }
  // 剛換對位、剛協防完，離自己的人太遠：用跑的回去。原本是蹲著慢慢滑過去，那幾秒他就站在持球人旁邊、自己的人沒人守
  if (h !== man && h && h.team !== p.team && !hurry && !(S.lowMan && S.lowMan.p === p) && distB(man) < 9.6) { const g = hyp(p.pos.x - man.pos.x, p.pos.z - man.pos.z), far = hyp(x - p.pos.x, z - p.pos.z); if (g > 2.7 && far > 0.9) jog = true; if (g > 4 && far > 1.6) hurry = true; }
  // 防守 3 秒：沒貼人就別一直待在禁區
  if (!(hurry && helpStay(p)) && p.dkeyT > 1.4 && (inKey(x, z, S.attack[1 - p.team]) || inKey(p.pos.x, p.pos.z, S.attack[1 - p.team]))) { z = (p.pos.z < 0 ? -1 : 1) * (KEY_HALF + 0.6); x = p.pos.x; return { x, z, face: h || null, run: p.dkeyT > 2.2 }; }
  if ((x - bx) * -s > 15) x = bx - s * 15;
  return { x, z, face: h || null, run: hurry, jog };
}
function predictLanding() {
  const p = ball.pos.clone(), v = ball.vel.clone();
  for (let i = 0; i < 60; i++) { if (v.y < 0 && p.y < 2.6) break; v.y -= G * 0.03; p.addScaledVector(v, 0.03); }
  p.x = clamp(p.x, -HX + 0.3, HX - 0.3); p.z = clamp(p.z, -HZ + 0.3, HZ - 0.3);   // 落點在界外：在線內等，不要跑到界外去站著接
  return p;
}
// 誰去追沒人的球、追到哪裡：把球接下來兩秒多的路線算出來，看每個人最早在哪一點攔得到，朝那一點跑（跑向球「現在」的位置會永遠跟在球後面）。
// 快出界的球：最後碰到球的那隊一定要去救，追不到也要追到線邊；另一隊等它出界就是自己的球，攔得到才去
const _route = [], _cb = V3();
function chasers() {
  const lp = predictLanding(), res = new Set(), at = new Map(), loose = ball.state === 'loose'; let out = 9; _route.length = 0;
  if (loose) for (let i = 1; i <= 24; i++) { const t = i * 0.1, B = ballAt(t, _cb); if (out > 8 && (Math.abs(B.x) > HX + BALL_R || Math.abs(B.z) > HZ + BALL_R)) out = t; _route.push({ t, x: B.x, y: B.y, z: B.z }); if (t > out + 0.35) break; }
  for (const t of teams) {
    const s = t.slice().sort((a, b) => hyp(a.pos.x - lp.x, a.pos.z - lp.z) - hyp(b.pos.x - lp.x, b.pos.z - lp.z));
    if (!s.length) continue;
    if (!loose || reboundPhase()) { const near = s.filter(q => !isUser(q)), two = ball.missed || ball.state === 'shot'; if (isUser(s[0])) res.add(s[0]); for (const q of near.slice(0, two ? 2 : 1)) res.add(q); continue; }   /* 玩家操作的人不算在這兩個名額裡：他不一定會去搶，隊友不能因為他站得近就不去 */   // 投籃後讓第二人進來卡位
    const L = s.map(q => { let hit = null; if (!downed(q) && q.noGrabT < 0.5) for (const R of _route) if (R.y < 2.3 && eta(q, R.x, R.z, 0.5) <= R.t) { hit = R; break; } const e = hit || _route[_route.length - 1] || lp; return { q, e, k: hit ? hit.t : 5 + hyp(q.pos.x - e.x, q.pos.z - e.z) * 0.2 }; }).sort((a, b) => a.k - b.k);
    if (!L.length) continue;   // 練習模式只有一個人，另一隊是空的
    const mine = ball.lastTeam === t[0].team, go = c => { res.add(c.q); at.set(c.q, { x: clamp(c.e.x, -HX + 0.2, HX - 0.2), z: clamp(c.e.z, -HZ + 0.2, HZ - 0.2), t: Math.min(c.e.t ?? 1, out) }); };
    if (out < 9 && !mine && L[0].k > out) continue;   // 對方碰出去的、攔不到：讓它出界
    go(L[0]); if (isUser(L[0].q) && L[1]) go(L[1]); if (out < 9 && !globalThis.N2C) { let n = null, nd = 2.6; for (const c of L) { const d = hyp(c.q.pos.x - ball.pos.x, c.q.pos.z - ball.pos.z); if (d < nd && !downed(c.q)) { nd = d; n = c; } } if (n && !res.has(n.q)) go(n); }   // 最近的是玩家操作的人：他不一定會去追，隊友也要去
  }
  return { set: res, lp, at };
}
function reboundPhase() {
  if (S.phase !== 'live') return false;
  if (ball.state === 'shot') return ball.missed || (ball.shot && ball.shot.kind !== 'ft' && ball.shot.t > 0.15 && ball.shot.kind !== 'dunk');
  return ball.state === 'loose' && ball.missed && ball.pos.y > 1.4;
}
// 卡位：球一出手就分好誰擋誰。不是「各自找自己防的人」——補防之後站的位置早就亂了，還去追自己的人就會跟在他背後跑，人家已經站在籃下。
// 五個防守者對五個進攻者，挑「在他衝到籃下之前擋得到他前面」的分法；玩家操作的人只有真的站在對手前面才算數，不然那個對手由隊友去擋
function boxDuty(t, offT, bx) {
  const B = S.boxD; if (B && B.sh === ball.shot && B.t === t && S.gameT - B.at < 0.35) return B;
  const rim = { x: bx - S.attack[offT] * 0.8, z: 0 }, need = teams[offT].map(m => {
    const x = m.pos.x + m.vel.x * 0.25, z = m.pos.z + m.vel.z * 0.25, dx = rim.x - x, dz = -z, d = hyp(dx, dz) || 1, k = Math.min(0.75, d * 0.6), go = eta(m, rim.x, rim.z, 0.8);
    return { m, d, go, x: x + dx / d * k, z: z + dz / d * k, w: downed(m) ? 0.1 : clamp(2.1 - 0.75 * go, 0.25, 1.8) * (m.role >= 3 ? 1.15 : 1) * (0.7 + 0.3 * m.reb) };
  });
  const cost = teams[t].map((q, i) => need.map(n => { const user = isUser(q), e = eta(q, n.x, n.z, 0.35), behind = distB(q, offT) > n.d + 0.5; if (user) return e < 0.35 && !behind ? 0 : n.w * 1.6; return n.w * Math.pow(e + (behind ? 0.25 : 0), 1.3) + (manOf(q) === n.m ? 0 : 0.06) + (B && B.sh === ball.shot && B.of[i] === n.m ? -0.12 : 0); }));
  let best = null, bc = 1e9; for (const P of PERM5) { let c = 0; for (let i = 0; i < 5; i++) c += cost[i][P[i]]; if (c < bc) { bc = c; best = P; } }
  return S.boxD = { sh: ball.shot, t, at: S.gameT, of: best.map(j => teams[offT][j]), rim };
}
// 球一碰框，落點就看得出來了。隊上離落點最快的那個人直接過去接，其他人繼續把對手擋在身後。
// 以前要等球掉到 2.6 公尺以下、人又在 1.8 公尺內才會去搶，長籃板常常沒有人動，看著對手跑過去撿
function pursue(p, ch, lp, bx) {
  if (!ball.missed || !ch || !ch.set.has(p) || globalThis.NPUR) return null;
  const near = q => eta(q, lp.x, lp.z, 0.35) - (q === S.rbGo?.[p.team] ? 0.12 : 0), me = near(p);
  for (const q of teams[p.team]) if (q !== p && !isUser(q) && !downed(q) && near(q) < me) return null;
  S.rbGo = S.rbGo || []; S.rbGo[p.team] = p;
  const m = p.boxing, d = hyp(lp.x - p.pos.x, lp.z - p.pos.z);
  // 正頂著人、球又會掉在自己這一側：頂著慢慢退到落點，不要一轉身就把他放進來
  if (m && d < 1.5 && hyp(m.pos.x - p.pos.x, m.pos.z - p.pos.z) < 0.95 && hyp(m.pos.x - lp.x, m.pos.z - lp.z) > d + 0.2) return null;
  p.boxing = null; const l = d || 1, k = d > 0.5 ? 0.12 / l : 0;
  return { x: clamp(lp.x + (p.pos.x - lp.x) * k, 0.4 - HX, HX - 0.4), z: clamp(lp.z + (p.pos.z - lp.z) * k, 0.4 - HZ, HZ - 0.4), spd: 1, sprint: d > 0.9 };
}
// 愛跑快攻的球隊（ai.run）：防外線投籃的那個後衛撲完就直接往前場跑，籃板交給隊友；搶到就長傳給他。沒搶到的話就少一個人搶籃板，這是跑這種打法要付的代價
function leakOut(p) {
  const sh = ball.shot, A = clubAI(p.team); if (!sh || !sh.shooter || !sh.origin || sh.kind === 'ft' || S.phase !== 'live' || !S.fc || globalThis.NOLEAK) return null;
  if (sh.leak === undefined) {   // 遠一點的跳投：撲他的人；籃下出手：防的人站得最外面的那個後衛
    const far = sh.kind === 'jump' && hyp(sh.origin.x - basketX(sh.team), sh.origin.z) > 4.6, ok = q => q && q.role <= 2 && !isUser(q) && !downed(q);
    let q = far ? guardOf(sh.shooter) : null; if (!ok(q)) q = teams[p.team].filter(o => ok(o) && distB(manOf(o)) > 5.5).sort((a, b) => distB(b, sh.team) - distB(a, sh.team))[0] || null;
    sh.leak = q && Math.random() < (A.run ? 0.46 * A.run : A.tempo > 1.1 ? 0 : 0.14) ? q : null;   // 其他隊偶爾也會偷跑一次，慢慢磨的球隊不會
  }
  if (sh.leak !== p || airborne(p) || sh.t < 0.18) return null;
  p.boxing = null; const w = toWorld(p.team, 4.5, p.pos.z > 0 ? 4.6 : -4.6); return { x: w.x, z: w.z, spd: 1, sprint: true, run: true };
}
function boxOut(p, offT, bx, lp) {
  if (teams[p.team].length < 5 || teams[offT].length < 5) return null;
  const B = boxDuty(p.team, offT, bx), m = B.of[p.idx], gx = ball.missed ? lp.x : B.rim.x, gz = ball.missed ? lp.z : 0, md = distB(m), pd = distB(p, offT), run = (m.vel.x * (gx - m.pos.x) + m.vel.z * (gz - m.pos.z)) / (hyp(gx - m.pos.x, gz - m.pos.z) || 1);
  // 看球看到忘了卡位：真人每場都會有幾次，球出手了就抬頭看，人從身邊溜過去。頂尖防守隊很少犯，電腦的強度越低越常犯
  const sh = ball.shot, sleep = sh && ((sh.sleep || (sh.sleep = new Map())).get(p) ?? (sh.sleep.set(p, Math.random() < (globalThis.NSLP ? 0 : teams[p.team].some(isUser) ? 0.06 : [0.42, 0.27, 0.14][S.diff] ?? 0.27) * (1 - 0.5 * lineD(p.team)) * (p.role >= 3 ? 0.8 : 1.2) * (2 - p.reb)), sh.sleep.get(p)));
  if (sleep && !ball.missed) { p.boxing = null; return { x: p.pos.x + p.vel.x * 0.1, z: p.pos.z + p.vel.z * 0.1, spd: 0.5, face: ball }; }
  // 他要衝的人站在外面沒有要進來：不用出去頂他，往籃下縮、幫忙收球，留意他突然衝進來
  if (md > 6.8 && run < 2.2) { p.boxing = null; const a = Math.atan2(p.pos.z - gz, p.pos.x - gx), R = p.role >= 3 ? 1.6 : 2.6, x = gx + Math.cos(a) * R, z = gz + Math.sin(a) * R; return pd > R + 0.5 ? { x, z, spd: 1, sprint: pd > R + 2.2, face: null } : null; }
  // 他已經在我和球中間：貼在背後擋不到。繞到球那一側去搶，不要跟著他跑
  const dx = gx - m.pos.x, dz = gz - m.pos.z, d = hyp(dx, dz) || 1, ahead = ((p.pos.x - m.pos.x) * dx + (p.pos.z - m.pos.z) * dz) / d;
  if (ahead < -0.25 && d > 0.8) { p.boxing = null; const sd = Math.sign((p.pos.x - m.pos.x) * -dz + (p.pos.z - m.pos.z) * dx) || 1; const k = Math.min(1.1, d * 0.7), x = m.pos.x + dx / d * k - dz / d * 0.7 * sd, z = m.pos.z + dz / d * k + dx / d * 0.7 * sd; return { x, z, spd: 1, sprint: true }; }
  // 他還在外面、離我有一段：不用跑出去貼他。站在他進籃下的那條線上、離籃框兩步的地方等，他一衝過來就用身體頂住，球掉下來也搶得到
  { const R = p.role >= 3 ? 1.75 : p.role === 2 ? 2.2 : 2.7, gap = hyp(p.pos.x - m.pos.x, p.pos.z - m.pos.z); if (!globalThis.NLINE && !ball.missed && d > R + 0.9 && gap > (globalThis.ROUND || d > 5 ? 0.8 : 1.9)) { p.boxing = gap < 1.5 ? m : null; const r = Math.max(R, d - 0.7 - clamp(run, 0, 5) * 0.62), tx = gx - dx / d * Math.min(r, R + 0.5), tz = gz - dz / d * Math.min(r, R + 0.5), l = hyp(tx - p.pos.x, tz - p.pos.z); return { x: tx, z: tz, spd: 1, sprint: l > 1.1 }; } }
  p.boxing = m; const lead = clamp(run, 0, 4) * 0.22, k = Math.min((globalThis.ROUND ? 0.62 : 0.40) + lead, Math.max(0.35, d * 0.75)), tx = m.pos.x + dx / d * k, tz = m.pos.z + dz / d * k;
  return { x: tx, z: tz, spd: 1, sprint: hyp(tx - p.pos.x, tz - p.pos.z) > 0.9 };
}
// Commit once on release. If every big and every cutter aims for the
// same point, even a make leaves four bodies under the wrong basket.
// Keep a weak-side rebounder, an outlet and at least one safety. The
// team that attacks the glass can also pursue the long rebound.
function crashLanes(p,lp,ch,low){
  const sh=ball.shot,t=p.team;
  if(!sh || sh.team!==t || !sh.shooter || sh.kind==='ft' || sh.kind==='dunk' ||
     !S.fc || S.poss!==t || teams[t].length!==5 || ball.state!=='shot')return null;
  const s=S.attack[t],bx=BASKET_X*s;
  let plan=sh.crash;
  if(!plan){
    const strength=q=>hyp(q.pos.x-bx,q.pos.z)-.38*q.role+(downed(q)?16:0);
    const a=teams[t].filter(q=>q!==sh.shooter).sort((a,b)=>strength(a)-strength(b));
    if(a.length!==4)return null;
    const sign=a[1].pos.z>=a[0].pos.z?1:-1;
    plan=sh.crash={near:a[0],weak:a[1],wing:a[2],back:a[3],sign};
  }
  const passive=p===plan.back || p===plan.wing;
  // A long miss or a block can fall into the outlet's lap. Hand that
  // read back to the chasers; don't run past an available rebound.
  if(ball.missed && ch?.set.has(p) && (low || hyp(lp.x-bx,lp.z)>2.4) &&
     hyp(lp.x-p.pos.x,lp.z-p.pos.z)<2.1)return null;
  let x,z;
  if(passive){
    const deep=p===plan.back,glass=clubAI(t).glass;
    const side=plan.sign*(deep?1:-1);
    x=bx-s*(deep?14.2:glass?4.7:9.8);
    z=side*(deep?1.65:glass?2.4:3.1);
  }else{
    if(p!==plan.near && p!==plan.weak)return null;
    const weak=p===plan.weak,sd=weak?plan.sign:-plan.sign;
    // The ballistic landing estimate ignores the backboard. Until an
    // actual miss, don't run through the basket to follow that estimate.
    const end=ball.missed?lp.x:clamp(lp.x,bx-.75,bx+.75);
    x=end-s*(weak?.74:.26);
    z=(ball.missed?lp.z:clamp(lp.z,-.75,.75))+sd*(weak?.96:.32);
    const box=opp(p).find(o=>o.boxing===p && hyp(o.pos.x-p.pos.x,o.pos.z-p.pos.z)<1);
    if(box && !(p.beatBoxT>0)){const q=globalThis.ROUND?.91:.26;z=box.pos.z+sd*q;x=box.pos.x}   // 被擋住就貼上去頂，找空隙再鑽，不是隔著一步繞
  }
  // Nobody knows it is a miss yet. A shooter's team mate looks up
  // first, then goes; the man guarding him has already turned.
  if(!passive && !ball.missed && !globalThis.NREAD){
    const k=p===plan.near?'n':'w',eager=clubAI(t).glass||0;
    const wait=(plan.wait||(plan.wait={}))[k]??=rand(.1,.34)*(1-.85*eager)*(teams[t].some(isUser)?.35:1)+(k==='w' && !teams[t].some(isUser)?.12:0);   // 玩家的隊友比較積極去衝籃板
    if(sh.t<.15+wait)return {x:p.pos.x+p.vel.x*.12,z:p.pos.z+p.vel.z*.12,spd:.5,face:ball};
  }
  x=clamp(x,.6-HX,HX-.6);z=clamp(z,.6-HZ,HZ-.6);
  return {x,z,spd:1,sprint:hyp(x-p.pos.x,z-p.pos.z)>2,run:true};
}
// 玩家（或愛搶進攻籃板的球隊）收球要投了：離籃框最近的兩個隊友不等球出手就先往籃下找位置（一人一邊）。等球飛到一半才動，裡面早就被卡滿了
function glassStep(p) {
  const h = ball.holder; if (!h || h === p || h.team !== p.team || !isUser(h) && !clubAI(h.team).glass || h.action !== 'shoot' || S.phase !== 'live' || !S.fc || p.action || p.role < 2 || globalThis.NGLS) return null;
  const a = h.sh || h.act; if (!a) return null; let plan = a.glassG; if (!plan) plan = a.glassG = teams[p.team].filter(q => q !== h && q.role >= 2 && !downed(q)).sort((x, y) => distB(x) - 0.5 * x.role - distB(y) + 0.5 * y.role).slice(0, 2);
  const i = plan.indexOf(p); if (i < 0 || distB(p) > 8.5) return null;
  const s = S.attack[p.team], bx = BASKET_X * s, o = plan[1 - i], sd = o ? (p.pos.z >= o.pos.z ? 1 : -1) : Math.sign(p.pos.z) || 1, x = bx - s * (i ? 1.9 : 1.1), z = sd * 1.35;
  return { x, z, spd: 1, sprint: hyp(x - p.pos.x, z - p.pos.z) > 1.6, run: true };
}
// 有人貼在我和籃框中間，才值得背框；前面沒人就直接攻
function onBack(p) { if (globalThis.NOPA) return true; const bx = basketX(p.team) - p.pos.x, bz = -p.pos.z, l = hyp(bx, bz) || 1; return opp(p).some(o => { const dx = o.pos.x - p.pos.x, dz = o.pos.z - p.pos.z, d = hyp(dx, dz); return !downed(o) && d < 1.45 && dx * bx + dz * bz > 0.45 * d * l; }); }
// 搶籃板：防守方轉身用屁股把自己的人卡在外面；進攻方長人衝籃下
function reboundTarget(p, ch) {
  const offT = reboundTeam(), bx = basketX(offT);
  const lp = ch ? ch.lp : ball.pos;
  const low = ball.missed && ball.pos.y < 2.6 && ball.vel.y < 0;
  if (p.team !== offT) {
    if (globalThis.OLDBOX) { const man = manOf(p); if (low && ch && ch.set.has(p) && hyp(lp.x - p.pos.x, lp.z - p.pos.z) < 1.8) { p.boxing = null; return null; } if (man && hyp(man.pos.x - bx, man.pos.z) < 6.8) { const dx = bx - man.pos.x, dz = -man.pos.z, d = hyp(dx, dz) || 1; p.boxing = man; const tx = man.pos.x + dx / d * 0.62, tz = man.pos.z + dz / d * 0.62; return { x: tx, z: tz, spd: 1, sprint: hyp(tx - p.pos.x, tz - p.pos.z) > 1.4 }; } return null; }
    if (low && ch && ch.set.has(p) && hyp(lp.x - p.pos.x, lp.z - p.pos.z) < 1.8) { p.boxing = null; return null; } // 球下來了，離得近就去搶
    { const L = leakOut(p); if (L) return L; }
    { const go = pursue(p, ch, lp, bx); if (go) return go; }
    return boxOut(p, offT, bx, lp);
  }
  const sh = ball.shot ? ball.shot.shooter : null;
  const lane=crashLanes(p,lp,ch,low);
  if(lane)return lane;
  if (p !== sh && (p.role >= (clubAI(p.team).glass ? 2 : 3) || hyp(p.pos.x - bx, p.pos.z) < (clubAI(p.team).glass ? 5.6 : 4.2))) {
    // 繞過卡位的人往落點擠
    const b = opp(p).find(o => o.boxing === p && hyp(o.pos.x - p.pos.x, o.pos.z - p.pos.z) < 1.0);
    let tx = lp.x, tz = lp.z;
    if (b && (p.beatBoxT || 0) <= 0) { const sd = p.pos.z > b.pos.z ? 1 : -1; tz = b.pos.z + sd * (globalThis.ROUND ? 0.9 : 0.26); tx = b.pos.x; }
    return { x: tx, z: tz, spd: 1, sprint: true };
  }
  return null;
}
// 電腦球員避免 3 秒：進攻時在禁區待超過 1.4 秒，不管原本要去哪裡，都先走到禁區外最近的地方
// 防守 3 秒：附近沒有人可以貼的時候，提早從最近的邊跨出禁區再回來，或是去貼住旁邊的進攻球員（貼著人就不算）
function keyExit(p) {
  const s = S.attack[1 - p.team]; if (S.phase !== 'live' || S.poss !== 1 - p.team || ball.state === 'shot' || ball.state === 'loose') { p.d3o = null; return null; }
  // 往哪邊出去、多早開始走，看的是半秒後會到的位置：正橫越禁區的人照現在的位置挑最近的邊會掉頭往回走，轉身那一下就來不及
  const x = p.pos.x, z = p.pos.z, inn = inKey(x, z, s), outX = s * (FT_X - 0.5), lz = clamp(z + p.vel.z * 0.45, -KEY_HALF, KEY_HALF), lx = x + p.vel.x * 0.45, eZ = KEY_HALF + 0.45 - Math.abs(lz), eX = Math.abs(outX - lx) + 0.3; let o = p.d3o;
  if (o && (S.gameT > o.until || (o.q ? !(p.dkeyT > 0) && S.gameT > o.t0 + 0.5 : !inn && hyp(o.x - x, o.z - z) < 0.35))) o = p.d3o = null;
  if (o && o.q) { const q = o.q, dx = x - q.pos.x, dz = z - q.pos.z, d = hyp(dx, dz) || 1; if (d > 3.8 || airborne(q) || (q === ball.holder && guardOf(q) !== p)) o = p.d3o = null; else { o.x = q.pos.x + q.vel.x * 0.3 + dx / d * 1.15; o.z = q.pos.z + q.vel.z * 0.3 + dz / d * 1.15; } }   // 選定了就走到底，不要左右搖擺
  // 走了一下還在原地：有人擋在前面（0.35 秒）、或怎麼都走不動（0.75 秒），兩個人頂著原地踏步的話會一直數到三秒。換一個方向。
  // 前面沒人就多等一下：從站著到走起來本來就要半秒，0.35 秒就換方向的話會一直在起步、哪邊都沒走成
  if (o && S.gameT - o.ct > (players.some(q => { if (q === p || q === o.q || !q.onCourt || !solid(q)) return false; const ex = q.pos.x - x, ez = q.pos.z - z, l = hyp(ex, ez), m = hyp(o.x - x, o.z - z) || 1; return l < 1 && ex * (o.x - x) + ez * (o.z - z) > 0.4 * l * m; }) ? 0.35 : 0.75)) { if (hyp(x - o.cx, z - o.cz) < 0.25 && !(o.q && hyp(o.x - x, o.z - z) < 0.5)) { p.d3bad = { a: Math.atan2(o.x - x, o.z - z), t: S.gameT }; o = p.d3o = null; } else { o.ct = S.gameT; o.cx = x; o.cz = z; } }
  if (!o) {
    if (!(p.dkeyT > clamp(2.2 - Math.min(eZ, eX) / 2.1, 0.6, 1.35))) return null;   // 站得越裡面越早開始往外走。從站著到走起來要半秒，方向也不一定一次就對，留一秒半的餘裕
    const side = lz < 0 ? -1 : 1, C = [{ x, z: side * (KEY_HALF + 0.45), d: eZ }, { x, z: -side * (KEY_HALF + 0.45), d: 2 * KEY_HALF + 0.9 - eZ }, { x: outX, z, d: eX }];
    for (const q of teams[1 - p.team]) { if (q === ball.holder && guardOf(q) !== p) continue; /* 不去貼持球的人：那等於包夾 */ const dx = x - q.pos.x - q.vel.x * 0.4, dz = z - q.pos.z - q.vel.z * 0.4, d = hyp(dx, dz) || 1; if (d < 3.4 && !airborne(q)) C.push({ x: q.pos.x + dx / d * 1.15, z: q.pos.z + dz / d * 1.15, d: Math.max(0.1, d - 1.35) + speedOf(q) * 0.25, q }); }
    for (const c of C) {   // 出去的路上一公尺半內站了別人（隊友也算）：這個方向比較不划算；剛剛走不動的方向也是
      const dx = c.x - x, dz = c.z - z, l = hyp(dx, dz) || 1; for (const q of players) { if (q === p || q === c.q || !q.onCourt || !solid(q)) continue; const ex = q.pos.x - x, ez = q.pos.z - z, t = (ex * dx + ez * dz) / l; if (t > 0 && t < Math.min(l, 1.5) && Math.abs(ex * dz - ez * dx) / l < 0.62) { c.d += 1.3; break; } }
      if (p.d3bad && S.gameT - p.d3bad.t < 1.5 && Math.abs(wrap(Math.atan2(dx, dz) - p.d3bad.a)) < 0.7) c.d += 3;
    }
    C.sort((a, b) => a.d - b.d); o = p.d3o = { ...C[0], t0: S.gameT, until: S.gameT + 2.4, ct: S.gameT, cx: x, cz: z };
  }
  const d = hyp(o.x - x, o.z - z); if (d > 0.2) p._arr = false; return { x: o.x, z: o.z, spd: 1, face: ball.holder || null, out: clamp(d / Math.max(0.3, 2.4 - p.dkeyT) + 0.6, 2.6, 5.2) };
}
// 最後一關：持球人身邊只留「守他的人」和「一個協防的人」，其他防守者不管哪條規則叫他過去，都要離球一段距離、待在自己的人旁邊。
// 站位規則有七八條（協防、輪轉、回防、區域、縮進禁區……），各自都有理由往球靠，加起來就變成每個人都去追球
function giveSpace(p, t) {
  const h = ball.holder; if (S.phase !== 'live' || !h || h.team === p.team || S.poss !== h.team || !S.fc || p.rimT > 0 || p.contestT > 0 || p.upAt > 0 || isUser(p)) return t;
  const zone = S.defense[p.team] === 'zone', prim = zone ? S.zoneBall : guardOf(h); if (p === prim || p === guardOf(h) && !zone) return t;
  // 協防的人只有在他真的往籃框攻、或已經到籃下時才可以靠過去；他在外圍運球時一樣保持距離
  { const d = distB(h) || 1, in_ = ((basketX(h.team) - h.pos.x) * h.vel.x - h.pos.z * h.vel.z) / d, hs = S.helpRot && S.helpRot[p.team]; if (p === soleHelper(h) && (in_ > 1.4 || d < 4.2 || hs && hs.handler === h && hs.helper === p)) return t; }
  { const C = S.cover && S.cover[p.team]; if (C && C.b === p && C.sc.handler === h && !C.k2 && S.gameT - C.t0 < 3.2) return t; }   // 正在延誤或沉退的長人
  const m = manOf(p), md = hyp(m.pos.x - h.pos.x, m.pos.z - h.pos.z), ring = clamp(1.7 + 0.40 * distB(h), 2.3, 3.8), R = zone ? ring : Math.min(ring, Math.max(1.3, md - 0.1)), far = (x, z) => hyp(x - h.pos.x, z - h.pos.z);
  if (far(t.x, t.z) >= R) return t;
  const bx = basketX(h.team); let ax, az;
  if (zone) { const Z = [[6.3, 2.0], [6.3, -2.0], [2.6, 4.4], [2.6, -4.4], [1.6, 0]][p.idx], w = toWorld(h.team, Z[0], Z[1]); ax = w.x; az = w.z + Math.sign(w.z || p.idx - 1.5) * 0.8; }
  else { ax = lerp(m.pos.x, bx, 0.16); az = m.pos.z * 0.84; }
  let x = t.x, z = t.z; for (let u = 0.2; u <= 1.001 && far(x, z) < R; u += 0.2) { x = lerp(t.x, ax, u); z = lerp(t.z, az, u); }
  const e = far(x, z); if (e < R) { const ux = e > 0.2 ? (x - h.pos.x) / e : 0, uz = e > 0.2 ? (z - h.pos.z) / e : (p.idx % 2 ? 1 : -1); x = h.pos.x + ux * R; z = h.pos.z + uz * R; }
  return { ...t, x: clamp(x, -HX + 0.5, HX - 0.5), z: clamp(z, -HZ + 0.5, HZ - 0.5) };
}
// On a made basket the next possession starts before the throw-in.
// Don't chase yesterday's mark to the baseline or send all five men
// through the centre circle. Fan out first, then pick up the runners.
function recoverLane(p){
  const t=p.team,o=1-t;
  if(S.poss!==o || t<0 || pressing(t) && pressPlan(t).up.includes(p))return null;
  const ph=S.phase,dead=ph==='dead' && S.next?.live && S.next.team===o;
  const inbound=ph==='inbound' && S.ib?.team===o && !S.ibFront;
  const h=ball.holder,s=S.attack[o];
  if(!dead && !inbound && !(ph==='live' && !S.fc && (h?.team===o ||
     ball.state==='pass' && ball.pass?.to?.team===o && !ball.pass.lob)))return null;
  const pos=dead?S.next:inbound?S.ib.spot:(h||ball).pos;
  if(pos.x*s> -1.9 || foulNow(t) || S.trap?.q===p)return null;
  const man=manOf(p);
  if(!man || man.pos.x*s>1.4 || S.back?.rim===p)return null;
  const at=p.pos.x*s;
  // Keep the floor balanced even when a defender is already back.
  // A fixed cutoff would send him back across midcourt as soon as he
  // reaches the spot. A lead pass to his man still needs a closeout.
  if(!dead && !inbound && ball.state==='pass' && ball.pass?.to===man &&
     ball.pass.tgt?.x*s>1.4)return null;
  let rank=0;
  for(const q of teams[t]){
    if(q===p)continue;
    if(q.pos.z<p.pos.z || q.pos.z===p.pos.z && q.idx<p.idx)rank++;
  }
  const lane=(rank-2)*2.6,defender=h===man || inbound && S.ib.receiver===man;
  const x=defender?1.6:Math.min(5.8,3.6+Math.max(0,man.pos.x*s)+.45*(p.role-2));
  const z=lerp(lane,clamp(man.pos.z+.24*man.vel.z,-5.6,5.6),smooth(-7,.6,at)*.55);
  const dist=hyp(x-at,z-p.pos.z);
  return {x:x*s,z,spd:1,sprint:dist>2.4,run:true,face:h || man};
}
// 腳要站在三分線後面：踩線或只差半步就是全場最不划算的位置。原本落位常落在線上，接球往前迎半步就變成兩分
function lineGap(x, z, t) { const s = S.attack[t], c = BASKET_X - Math.sqrt(THREE_R ** 2 - THREE_SIDE ** 2); return x * s > c ? Math.abs(z) - THREE_SIDE : hyp(x - basketX(t), z) - THREE_R; }
function behindLine(p, t) {
  if (globalThis.NOBL || !t || S.phase !== 'live' || S.poss !== p.team || !S.fc || ball.holder === p || p.cutting > 0 || p.screening || p.action || p.three < 0.8 || S.screen[p.team]?.screener === p || ball.state === 'shot' || ball.state === 'loose') return t;
  const g = lineGap(t.x, t.z, p.team), rec = ball.state === 'pass' && ball.pass && ball.pass.to === p; if (g >= 0.42 || g <= (p.three >= 0.92 && p.role < 4 && !rec && !t.curl ? -1.35 : -0.5)) return t;   // 會投三分的人沒事不站在線內一步
  if (rec && (ball.pass.lob || lineGap(p.pos.x, p.pos.z, p.team) < -0.1)) return t;   // 球往他跑的前方傳：照球走
  const k = 0.45 - g, s = S.attack[p.team], bx = basketX(p.team), c = BASKET_X - Math.sqrt(THREE_R ** 2 - THREE_SIDE ** 2); if (rec && k > 0.5) return t;
  if (t.x * s > c) return { ...t, z: clamp(t.z + Math.sign(t.z) * k, 0.42 - HZ, HZ - 0.42) };
  const dx = t.x - bx, dz = t.z, L = hyp(dx, dz) || 1; return { ...t, x: t.x + dx / L * k, z: clamp(t.z + dz / L * k, 0.42 - HZ, HZ - 0.42) };
}
function aiTarget(p, ch) {
  const reset=recoverLane(p);
  if(reset)return reset;
  if (S.trap && S.trap.q === p && ball.holder === S.trap.on) { const h = S.trap.on, w = trapSpot(h, guardOf(h) || p, p), d = hyp(w.x - p.pos.x, w.z - p.pos.z); return { x: w.x, z: w.z, spd: 1, sprint: d > 1.4, face: h, onb: d < 2.4 ? speedOf(h) : null }; }   // 包夾（10h_scout.js）
  { const h = ball.holder, C = h && h.action === 'pass' && h.passTo && h.team !== p.team && h.laneCut; if (C && C.q === p) return { ...besideLane(p, C, h.passTo.pos.x - h.pos.x, h.passTo.pos.z - h.pos.z), spd: 1, sprint: true, run: true, face: h }; }   // 看出他要傳到哪：先往球路上移（10j_passcut.js）
  { const C = ball.state === 'pass' && ball.pass && ball.pass.cut; if (C && C.q === p && !(C.jump && C.j)) return { ...besideLane(p, C, ball.vel.x, ball.vel.z), spd: 1, sprint: true, run: true, face: ball }; }   // 看到球要飛過去的地方，移過去攔
  { const H = ball.holder, C = ball.state === 'pass' && ball.pass ? ball.pass.cov : H && H.passTo && H.passKind === 'oop' ? H.lobCv : null; if (C && C.q === p && !C.j) return { x: C.x, z: C.z, spd: 1, sprint: true, run: true, face: ball.holder ? ball.holder.passTo : ball.pass.to }; }   // 去破壞高球（05_dunk_pass.js 的 lobGuard）
  // 正在協防切入的人、或對方起步上籃時負責封的人：先顧球，不去管防守三秒（那是在防持球的人，規則上不算）。
  // 原本只要在禁區站了一秒左右、身邊沒貼著人，就會被這裡叫去貼自己的人或走出禁區，而且一走就走到底——對方切進來時籃下的人正好在往外走
  const helping = helpStay(p);
  const ke = !helping && S.poss === 1 - p.team && !(ball.holder && guardOf(ball.holder) === p && hyp(ball.holder.pos.x - p.pos.x, ball.holder.pos.z - p.pos.z) < 2.2) ? keyExit(p) : (p.d3o = null); if (ke) return ke;
  const t = giveSpace(p, aiTarget0(p, ch));
  if (S.phase === 'live' && S.poss === p.team && ball.holder !== p && (p.keyT || 0) > 1.25 && !(ball.state === 'pass' && ball.pass && ball.pass.to === p)) {
    const s = S.attack[p.team];
    if (inKey(t.x, t.z, s) || inKey(p.pos.x, p.pos.z, s)) {
      const outZ = (p.pos.z < 0 ? -1 : 1) * (KEY_HALF + 0.6), outX = s * (FT_X - 0.6);
      const dz = Math.abs(outZ - p.pos.z), dx = Math.abs(outX - p.pos.x);
      return dz < dx ? { x: p.pos.x, z: outZ, spd: 1, sprint: (p.keyT || 0) > 1.6 } : { x: outX, z: p.pos.z, spd: 1, sprint: (p.keyT || 0) > 1.6 };
    }
  }
  return behindLine(p, t);
}
// 快攻時他前面沒有人：沒有防守的人比他更靠近籃框，往籃框的路也是空的
function breakOpen(p) { const d = distB(p); return opp(p).every(o => downed(o) || distB(o, p.team) > d - 0.2) && rimOpen(p); }
// 正往對方籃框跑（快攻、切入）
// Stay in the lane on the first two strides of a break. Turning
// back to the passer while both players accelerate can put their
// hands on the same ball before the throwing motion has finished.
function breakLane(p,h,start=false){
  const s=S.attack[p.team];
  return p.vel.x*s>(start?1.17:1.64) && h.vel.x*s>2.35 && (p.pos.x-h.pos.x)*s>.38 &&
    Math.abs(p.pos.z-h.pos.z)<2.8 && distB(p)>5 && !p.post;
}
function inStride(p) { const d = distB(p) || 1, br = !!(S.trans && S.trans.team === p.team) || !S.fc, v = Math.max(((basketX(p.team) - p.pos.x) * p.vel.x - p.pos.z * p.vel.z) / d, br ? p.vel.x * S.attack[p.team] : 0); return v > 2.6 && d > 2.2 && (!!(S.trans && S.trans.team === p.team) || !S.fc || p.cutting > 0 || v > 3.4); }
// 持球的人已經開始做傳球動作、要傳給自己防的人：防守好的人看得出來（每一次傳球只判斷一次）
function passRead(p) {
  const h = ball.holder; if (!h || h.team === p.team || h.action !== 'pass' || !h.passTo || h.passKind === 'oop' || h.passTo !== manOf(p)) { p.prd = null; return false; }
  if (!p.prd || p.prd.to !== h.passTo) p.prd = { to: h.passTo, ok: Math.random() < clamp(0.75 * p.def / (p.team === 1 ? D().react : 1), 0.2, 0.95) };
  return p.prd.ok && hyp(h.passTo.pos.x - p.pos.x, h.passTo.pos.z - p.pos.z) > 1.35;
}
const _ibB = V3();
// 去攔傳球的人站哪：球路旁邊半步、手伸得到的地方，不是整個人站到球路正中間（那樣球一定打到身體，等於每一球都被攔下來）
function besideLane(p, C, dx, dz) {
  if (globalThis.OLDLANE) return { x: C.x, z: C.z }; const l = hyp(dx, dz) || 1, ux = dx / l, uz = dz / l, lat = (p.pos.x - C.x) * uz - (p.pos.z - C.z) * ux, r = 0.47 * (p.scale || 1), sd = Math.sign(lat) || (p.idx % 2 ? 1 : -1), k = Math.abs(lat) < r ? lat : sd * r;   // 本來就站在球路上的人不用讓開
  return { x: C.x + uz * k, z: C.z - ux * k };
}
function aiTarget0(p, ch) {
  const ph = S.phase;
  if (['tipoff', 'break', 'over', 'title', 'intro', 'timeout', 'replay'].includes(ph)) return { x: p.pos.x, z: p.pos.z, spd: 0 };
  if (p.ftSpot && (ph === 'ft' || (ph === 'live' && ball.state === 'shot' && ball.shot && ball.shot.kind === 'ft' && ball.vel.y > 0))) return { x: p.ftSpot.x, z: p.ftSpot.z, spd: ph === 'ft' && S.ft && S.ft.shooter === p && S.ft.stage === 'setup' && hyp(p.pos.x - p.ftSpot.x, p.pos.z - p.ftSpot.z) > 5 ? 0.8 : 0.55, face: ball.holder || null };
  if (ph === 'inbound' && S.ib) {
    const ib = S.ib;
    if (p === ib.thrower && ib.step === 'fetch') { const d = hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z), B = ballAt(clamp(d / 5 - 0.1, 0, 0.8), _ibB); return { x: B.x, z: B.z, spd: 1, sprint: d > 4 }; }   // 往球會到的地方跑，不是跟在球後面追
    if (p === ib.thrower) {
      const mark=ib.stance;
      return {x:mark.x,z:mark.z,spd:hyp(mark.x-p.pos.x,mark.z-p.pos.z)>(ib.made?1.1:2.2)?.95:.6};
    }
    // Once the pass leaves the sideline the cutter has to meet the
    // actual pass. Running on to the next playbook mark can carry the
    // chest across the flight just before the ball reaches the palms.
    if(ball.state==='pass' && ball.pass?.to===p && ball.pass.feet){
      const {x,z}=ball.pass.feet;
      return {x,z,spd:1,sprint:hyp(x-p.pos.x,z-p.pos.z)>1.5};
    }
    { const w = ibSpot(p); if (w) return w; }
    if (p === ib.receiver) {
      const r = ib.spot.clone().addScaledVector(ib.inward, 3.6); r.x = clamp(r.x, -HX + 1, HX - 1);
      if (Math.abs(ib.spot.x) > HX) r.z = ib.spot.z > 0 ? 3.5 : -3.5; else r.x += S.attack[p.team] * (S.ibFront ? 1.2 : -1.5);
      return { x: r.x, z: r.z, spd: 0.8 };
    }
  }
  { const g = glassStep(p); if (g) return g; }
  { const h = ball.holder; if (h && h.passTo === p && h.passKind === 'oop' && h.lobPl && h.team === p.team) return { x: h.lobPl.x, z: h.lobPl.z, spd: 1, sprint: true }; }   // 隊友正要拋高球過來：先往起跳點跑
  { const h = ball.holder; if (h && h.passTo === p && h.action === 'pass' && h.passKind !== 'oop' && h.team === p.team && S.phase === 'live' && S.fc && !S.trans && !inStride(p) && !(p.cutting > 0) && !globalThis.NOMEET) {   // 球要傳給我：迎上去接，把守我的人擋在身後，不站在原地等球飛過來
    // A bounce around raised arms is aimed at the outside shoulder.
    // Meet that side before turning upcourt, or the ball runs behind
    // the cutter. Keep the running catch on a clear path to the rim.
    if (isUser(h) && !h.bounceLane && !globalThis.NORIM) { const w = catchIn(p, h); if (w) return w; }
    const g = guardOf(p), dx = h.pos.x - p.pos.x, dz = h.pos.z - p.pos.z, l = hyp(dx, dz) || 1; if (l > 3.2 && g && hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z) < 2.6) { const ex = g.pos.x - p.pos.x, ez = g.pos.z - p.pos.z, BL = h.passKind === 'passB' && h.bounceLane, side = BL ? -Math.sign((BL.side ?? BL.sign) || 1) : (ex * dz - ez * dx) / l > 0 ? -1 : 1; /* 地板傳球已經決定從哪一邊過來：往那一邊迎，不要往另一邊閃，球會從背後過去 */ return { x: p.pos.x + dx / l * 1.5 + dz / l * side * 0.5, z: p.pos.z + dz / l * 1.5 - dx / l * side * 0.5, spd: 1, sprint: false, run: true, face: h }; } } }
  if (p.oop && ball.state === 'pass' && ball.pass && ball.pass.lob && ball.pass.to === p) return { x: p.oop.spot.x, z: p.oop.spot.z, spd: 1, sprint: true };
  if (ball.state === 'pass' && ball.pass && ball.pass.to === p && !ball.pass.lob && !ball.pass.feet && !ball.pass.outside && !globalThis.NORIM && isUser(ball.pass.from) && distB(p) < 4.6 && rimFront(p) > 1.2) { const w = catchIn(p, ball); if (w) return w; }   // 邊接邊往籃框去
  { const h = ball.holder; if (!globalThis.NOSTRIDE && ph === 'live' && h && h.passTo === p && h.action === 'pass' && h.passKind !== 'oop' && h.team === p.team && (S.trans && S.trans.team === p.team || !S.fc) && (inStride(p) || breakLane(p,h) || h.runThrough)) { const v = speedOf(p) || 1, d = distB(p) || 1, k = distB(p) < 11 && breakOpen(p) ? .45 : .12, ux = lerp(p.vel.x / v, (basketX(p.team) - p.pos.x) / d, k), uz = lerp(p.vel.z / v, -p.pos.z / d, k), n = hyp(ux, uz) || 1; return { x: clamp(p.pos.x + ux / n * 5, -HX + 1.6, HX - 1.6), z: clamp(p.pos.z + uz / n * 5, -HZ + 0.8, HZ - 0.8), spd: 1, sprint: true, run: true }; } }   // 快攻：球要傳過來了，照跑不減速；前面沒有人就順便往籃下彎
  // 正在往前跑的人接球：邊跑邊接，不要在接球點停下來（原本快到接球點就一路減速，快攻傳出去等於自己踩煞車）
  if (!globalThis.NOSTRIDE && ph === 'live' && ball.state === 'pass' && ball.pass && ball.pass.to === p && !ball.pass.lob && !ball.pass.feet && !ball.pass.outside && ball.pass.tgt && inStride(p)) { const g2 = ball.pass.tgt, v = speedOf(p) || 1, l = hyp(g2.x - p.pos.x, g2.z - p.pos.z), k = clamp(l / 3, 0.15, 1), ux = lerp(p.vel.x / v, (g2.x - p.pos.x) / (l || 1), k), uz = lerp(p.vel.z / v, (g2.z - p.pos.z) / (l || 1), k), n = hyp(ux, uz) || 1; if (ux * p.vel.x + uz * p.vel.z > 0) return { x: clamp(p.pos.x + ux / n * 5, -HX + 1, HX - 1), z: clamp(p.pos.z + uz / n * 5, -HZ + 0.8, HZ - 0.8), spd: 1, sprint: true, run: true }; }
  if (ball.state === 'pass' && ball.pass && ball.pass.to === p) { const g2 = ball.pass.feet || ball.pass.tgt; if (g2) return { x: g2.x, z: g2.z, spd: 1, sprint: hyp(g2.x - p.pos.x, g2.z - p.pos.z) > 1.5 }; return { x: p.pos.x + (ball.pos.x - p.pos.x) * 0.15, z: p.pos.z + (ball.pos.z - p.pos.z) * 0.15, spd: 0.5 }; } // 接球的人跑到球會到的位置
  // The tip is aimed in front of the guard. Running to its first
  // airborne intercept point would put his chest in the catch pocket.
  const tip=S.tip;
  if(S.poss<0 && tip?.res && ball.state==='loose' && ball.freeT<tip.until && p.idx!==4){
    // Whoever got to the landing spot first can plant and meet it.
    // A defender already in the lane must not run past the ball.
    if(p.team===tip.win && p.idx===tip.to ||
       hyp(p.pos.x-tip.x,p.pos.z-tip.z)<.55)return {x:tip.x,z:tip.z,spd:.6};
  }
  if (reboundPhase()) { const rt = reboundTarget(p, ch); if (rt) return rt; }
  if ((ball.state === 'loose' || (ball.state === 'shot' && ball.shot && ball.shot.t > 0.3)) && ch && ch.set.has(p)) {
    const t = ch.at && ch.at.get(p) || (ball.pos.y < 1.2 ? ball.pos : ch.lp);
    return { x: clamp(t.x, -HX + 0.2, HX - 0.2), z: clamp(t.z, -HZ + 0.2, HZ - 0.2), spd: 1, sprint: true, chase: ch.at && ch.at.get(p) && S.phase === 'live' && S.poss >= 0 ? t.t : null };
  }
  // 跳球還沒分出球權時，外圍球員先沿兩側展開，避免十人同時穿越中圈。
  if (S.poss < 0 && ball.state === 'loose' && Math.abs(ball.pos.x) < 3 && !ball.missed) {
    const side = Math.sign(p.pos.z) || (p.idx % 2 ? 1 : -1);
    return { x: p.pos.x - S.attack[p.team]*.6, z: side * (p.idx === 4 ? 1.4 : 3.8), spd: .65 };
  }
  { const gb = getBack(p); if (gb) return gb; }   // 自己隊出手：兩個外圍的人先往回退
  { const w = breakPress(p); if (w) return { x: w.x, z: w.z, spd: 1, sprint: hyp(w.x - p.pos.x, w.z - p.pos.z) > 1.6 }; }
  if (S.poss === p.team) {
    const w = !(p.keyT > 1.6) && ball.holder && rimSpot(p, ball.holder) || (bookOf(p) && ball.holder !== p && !(p.keyT > 1.2) ? offenseSpot(p) : ballRoom(p, spreadSpot(p, offenseSpot(p))));
    const back = p.pos.x * S.attack[p.team] < 0, fb = S.trans && S.trans.team === p.team;
    return { x: w.x, z: w.z, spd: back || fb || p.cutting > 0 || p.vcutT > 0 || w.run ? 1 : 0.8, sprint: back || fb || p.cutting > 0 || !!w.run };
  }
  if (S.poss < 0) { const d = defenseSpot(p); return { x: d.x, z: d.z, spd: 1 }; }
  // 補防衝出去封：快到時放慢、手舉高
  // 球正傳向自己防的人、而自己離他還有一段（弱側縮進去的人、剛協防完的人）：球一離手就撲，不等他接到。等接到才動的話他已經出手了
  { const c = closeOut(p); if (c) return c; }
  // 傳球的起手動作也看得出來（passRead）：球還沒離手，腳步就先往自己的人那邊移
  const early = ph === 'live' && S.poss === 1 - p.team && globalThis.NOEARLY == null && passRead(p), toMine = early || ph === 'live' && S.poss === 1 - p.team && ball.state === 'pass' && ball.pass && !ball.pass.lob && ball.pass.to === manOf(p) && hyp(ball.pass.to.pos.x - p.pos.x, ball.pass.to.pos.z - p.pos.z) > (globalThis.NOEARLY == null ? 1.35 : 1.8);
  if ((p.closeT > 0 || toMine) && (S.fc || pressing(p.team) && pressPlan(p.team).up.includes(p) || distB(manOf(p)) < 11)) {   // 對方還在自己後場傳球（守下籃板後的第一傳）：不用衝到那麼遠去撲，照樣往回退
    const man = manOf(p), bx = basketX(man.team);
    const dx = bx - man.pos.x, dz = -man.pos.z, dd = hyp(dx, dz) || 1, tx = man.pos.x + dx / dd * 0.9, tz = man.pos.z + dz / dd * 0.9;
    const gap = hyp(tx - p.pos.x, tz - p.pos.z);
    const W = lineD(p.team); return { x: tx, z: tz, spd: gap < 1.6 - 0.6 * W ? 0.45 + 0.2 * W : 1, sprint: gap > 2.2 - 0.9 * W, face: man };
  }
  // 對方快攻：先退回來再說（10e_rotate.js）。放在撲防後面：球傳給自己防的人就出去撲，籃下換下一個離得最近的人守
  { const tb = transSpot(p); if (tb) return tb; }
  // 回防結束之後、自己防的人還沒過半場時，最後面的人先在罰球線內側多留一下（10d_spacing.js）
  const safety=transitionSafety(p,ball.holder);
  if(safety)return safety;
  let d = defenseSpot(p);
  const fbk = S.trans && S.trans.team !== p.team, sw = p.swAt != null && S.gameT - p.swAt < 2.2;   // sw：剛跟玩家換防（userSwitch）——用跑的去找新的對位，不要在持球人旁邊慢慢滑過去
  const far = hyp(d.x - p.pos.x, d.z - p.pos.z) > (ball.holder && guardOf(ball.holder) === p ? 1.8 : fbk || sw ? 1.5 : 4);
  return { x: d.x, z: d.z, spd: 1, sprint: far || !!d.run, run: !!d.run || !!d.jog, face: d.face, onb: d.onb };
}
// 我現在起手投，球離手那一刻（大約半秒後）防守的人會離我多遠。只看當下的距離會以為自己有空檔，其實人已經在撲過來了
function roomAtRelease(p, wind = 0.5) {
  let first = 9; for (const q of opp(p)) { if (downed(q)) continue; first = Math.min(first, eta(q, p.pos.x, p.pos.z, 0.7)); }
  if (globalThis.OLDDEF === p.team || globalThis.OLDDEF === 2) return clamp(1.5 + (first - wind) * 3.2, 0.5, 2.9);
  return clamp(-0.24 + 1.2 * Math.min(first, 1.2) + 0.55 * Math.min(nearestOpp(p)[1], 4), 0.5, 3.1);   // 用 780 次實際出手校正（test/calibrate.py）：原本的算法平均高估半公尺，常把有人守的球當成空檔
}
// 傳給 t 之後他出手的期望得分：算進球飛過去的時間，以及防守的人補到他面前要多久
function mateChance(p, t) {
  const td = distB(t), t3 = isThreeSpot(t.pos.x, t.pos.z, t.team), fly = hyp(t.pos.x - p.pos.x, t.pos.z - p.pos.z) / 11 + (td < 2.5 ? 0.35 : 0.6);
  let first = 9; for (const q of opp(p)) { if (downed(q)) continue; first = Math.min(first, eta(q, t.pos.x, t.pos.z, 0.7)); }
  // 接球投：用 400 次實際傳球後的出手校正。原本低估了將近 0.8 公尺，隊友有空也不傳
  const room = td < 2.5 || globalThis.OLDDEF === p.team || globalThis.OLDDEF === 2 ? clamp(1.5 + (first - fly) * 3.2, 0.5, 2.9) : clamp(1.73 + 1.38 * Math.min(first, 1.5) - (fly - 0.6) - 0.15 * Math.min(nearestOpp(t)[1], 5), 0.5, 3.1); return shotProb(t, td, room, t3, td < 2.5 ? 'layup' : 'jump') * (t3 ? 3 : 2);
}
// 要出手了：旁邊有人的話，跟每個隊友的機會比一比。隊友明顯比較好、傳球路線又乾淨就傳，不硬投。
// 時間快到、剛傳過來的球、已經很空的時候都不用想，直接投
// 測試用：window.OLDAI＝哪一隊用舊的判斷（test 裡讓新舊對打比勝負）
const smart = p => globalThis.OLDAI !== p.team;
// ================= 起手之前的最後把關：這球值不值得投 =================
// 決定要投的地方有十幾處，標準各不相同，結果三球裡就有一球是時間還多、卻被貼著硬投的（期望得分不到 0.9）。
// 現在電腦要起手之前都先過這一關：估出手那一刻防守的人會離多近（用 500 次實際出手擬合，test/shot_choice.py），算出值幾分，跟「繼續打下去」能拿到的比。
const GO_BAR = [[0, 0], [3.5, .30], [5.5, .68], [8, .86], [12, .98], [17, 1.04], [24, 1.08]];   // 剩幾秒：至少要值幾分
function goBar(c) { let k = 0; while (k < GO_BAR.length - 2 && c > GO_BAR[k + 1][0]) k++; return lerp(GO_BAR[k][1], GO_BAR[k + 1][1], clamp((c - GO_BAR[k][0]) / (GO_BAR[k + 1][0] - GO_BAR[k][0]), 0, 1)); }
function roomThen(p) {
  let e = 9, cl = 0; for (const q of opp(p)) { if (downed(q)) continue; const t = eta(q, p.pos.x, p.pos.z, .7); if (t < e) { e = t; const x = p.pos.x - q.pos.x, z = p.pos.z - q.pos.z; cl = (x * q.vel.x + z * q.vel.z) / (hyp(x, z) || 1); } }
  return clamp(.24 + .32 * Math.min(nearestOpp(p)[1], 4) + 1.45 * Math.min(e, 1.2) - .06 * clamp(cl, -2, 5), .4, 3);
}
function shotWorth(p, read) {
  const d = distB(p), bx = basketX(p.team), three = isThreeSpot(p.pos.x, p.pos.z, p.team), toward = ((bx - p.pos.x) * p.vel.x - p.pos.z * p.vel.z) / (d || 1), cd = nearestOpp(p)[1];
  if (p.post) { const hook = p.postPick === 'hook'; return { rim: false, post: true, v: 2 * (shotProb(p, d, roomThen(p) + .15, false, hook ? 'hook' : 'jump') + (hook ? 0 : .05)) }; }
  if (read !== 'fade' && read !== 'pull' && (d < 1.9 || d < 5.7 && toward > 1.6)) return { rim: true, v: 2 * clamp(.50 + .04 * d + .12 * smooth(.8, 2, cd) - .15 * laneCrowd(p) + .5 * (p.H - (nearestOpp(p)[0]?.H || p.H)) * smooth(1.6, .8, cd), .1, .97) };
  return { rim: false, v: (shotProb(p, d, roomThen(p), three, 'jump') + (read === 'fade' ? .05 : 0)) * (three ? 3 : 2) };
}
// 球傳過去被攔掉的機會（算到球飛到的時候他人在哪）
const laneRisk = (p, t) => { const T = .25 + hyp(t.pos.x - p.pos.x, t.pos.z - p.pos.z) / 13; return spotOdds(p, t.pos.x + t.vel.x * T * .8, t.pos.z + t.vel.z * T * .8, null, t.scale); };
function aiShot(p, read) {
  const go = (why = 'free') => { if (globalThis.SQL) { p.sq = null; p.gw = why + (w ? ' ' + w.v.toFixed(2) + '/' + bar.toFixed(2) : ''); } return read === undefined ? startShot(p) : startShot(p, read); }; let w = null, bar = 0;
  const gated = globalThis.NOGATE !== p.team && globalThis.NOGATE !== 2 && S.phase === 'live' && !isUser(p) && ball.holder === p && canAct(p);
  // 禁區三秒快到、背框太久：不得不處理球，也先看有沒有人可以傳，不閉著眼睛往上扔
  if (gated && ((p.keyT || 0) > 2.3 || (p.backT || 0) > 3.6) && S.shotClock > 4 && !p.wantStep && S.gameT - (p.pasT || -9) > .45 && shotWorth(p, read).v < .86) {
    const out = teams[p.team].filter(t => t !== p && !t.action && !airborne(t) && inFront(t.team, t.pos.x) && nearestOpp(t)[1] > 1.1 && canFeed(p, t) && laneRisk(p, t) < .3).sort((a, b) => mateChance(p, b) - mateChance(p, a))[0];
    if (out) { p.pasT = S.gameT; p.post = null; return doPass(p, out); }
  }
  if (!gated || S.phase !== 'live' || isUser(p) || S.shotClock < 2.6 || S.clock < 2.6 || (p.keyT || 0) > 2.3 || (p.backT || 0) > 3.6 || p.wantStep || p.sbShot ||
      p.forceMake != null || p.forceJS || p.forceLU || p.forceDK || p.forceStyle || ball.holder !== p || !canAct(p) || rimOpen(p) && distB(p) < 5 && (nearestOpp(p)[1] > 1.25 || speedOf(p) > 2.2 && p.vel.dot(toRim(p)) > 1.8)) return go();   // 前面沒人也沒人貼著才算空籃；旁邊有人貼著的時候停下來投一點都不空
  w = shotWorth(p, read); const d = distB(p), c = Math.min(S.shotClock, S.clock), brk = S.trans && S.trans.team === p.team, [nd, cd] = nearestOpp(p);
  // 籃下的機會不容易再來一次，標準放低；快攻不用等
  bar = goBar(c) - (w.rim ? .16 : 0) - (w.post ? .10 : 0) - (brk ? .06 : 0) - (p.openT > 0 ? .12 : 0);
  if (w.v >= bar) return go('ok');
  p.passUp = S.gameT;
  let best = null, bv = Math.max(w.v + .12, .84);
  for (const t of teams[p.team]) { if (t === p || !inFront(t.team, t.pos.x) || airborne(t) || t.action || hyp(t.pos.x - p.pos.x, t.pos.z - p.pos.z) > 11 || t === p.gotFrom && p.holdT < .8 || !canFeed(p, t)) continue; const v = mateChance(p, t) - 1.5 * laneRisk(p, t); if (v > bv) { bv = v; best = t; } }
  if (best && S.gameT - (p.pasT || -9) > .45) { p.pasT = S.gameT; p.post = null; return doPass(p, best); }
  if (w.post) { if (S.gameT - (p.shakeT || -9) > 1.5) { p.shakeT = S.gameT; return dreamShake(p); } return go('post'); }
  if (d < 3.2) {   // 籃下被擋住：先假投把他騙起來，騙不到就傳出去重新組織，都不行才硬上
    if (!p.drib && nd && !airborne(nd) && cd < 1.6 && (p.pumpCD || 0) <= 0 && S.shotClock > 4) { p.pumpT = .6; p.pumpCD = 5; p.drive = { x: p.pos.x, z: p.pos.z }; return pumpFake(p); }
    const out = (p.keyT || 0) > .6 && teams[p.team].filter(t => t !== p && distB(t) > 4.5 && nearestOpp(t)[1] > 1.5 && !t.action && canFeed(p, t) && laneRisk(p, t) < .25).sort((a, b) => nearestOpp(b)[1] - nearestOpp(a)[1])[0];
    if (out && c > 5) { p.post = null; return doPass(p, out); }
    // 球還活著：別在人堆裡硬拔，往外帶一步重新來
    if (p.drib && (p.keyT || 0) < 1.7 && c > 7 && cd < 1.3 && S.gameT - (p.outAt ?? -9) > 4) {
      const sd = Math.abs(p.pos.z) > .4 ? Math.sign(p.pos.z) : p.idx % 2 ? 1 : -1; p.outAt = S.gameT; p.post = null;
      p.plan = { k: 'probe', t: 1.1, u: 6.6, v: sd * 4.6 }; const o = toWorld(p.team, 4.6, sd * 4.4); p.drive = { x: o.x, z: o.z, sprint: true, spd: 1 }; p.decT = .55; return;
    }
    return go('rim');
  }
  // 外圍：防守的人貼上來或撲過來，就從他旁邊切；中間有人堵著就先往外拉、看下一步
  if (p.usedDrib && !p.drib) { const out = teams[p.team].filter(t => t !== p && !t.action && inFront(t.team, t.pos.x) && canFeed(p, t)).sort((a, b) => nearestOpp(b)[1] - nearestOpp(a)[1])[0]; if (out) return doPass(p, out); if (p.holdT > 2.5 || c < 6) return go('dead'); p.drive = { x: p.pos.x, z: p.pos.z }; return; }
  p.triT = 0; if (laneCrowd(p) < 2 && cd < 2.2 && d > 3.2) { p.plan = { k: 'drive', t: 1.2, sp: true }; p.burstT = Math.max(p.burstT || 0, .3); attack(p, basketX(p.team)); p.decT = .3; }
}
function shootOrShare(p, read, shotValue) {
  if (!smart(p)) return aiShot(p);
  const [, cd] = nearestOpp(p), d = distB(p);
  if ((!read && (p.A.bl.fly || cd > 2.2)) || S.shotClock < 3 || S.clock < 3 || p.holdT < 0.22) return aiShot(p,read);
  const three = isThreeSpot(p.pos.x, p.pos.z, p.team), going = (basketX(p.team) - p.pos.x) * p.vel.x - p.pos.z * p.vel.z > 1.6 * d, kind = !read && (d < 5.7 && going || d < 1.9) ? 'layup' : 'jump';
  // Keep the same release window, including separation on a fade.
  const mine = shotValue ?? shotProb(p, d, kind === 'jump' ? roomAtRelease(p) : contest(p)[1], three, kind) * (three ? 3 : 2);
  let best = null, bv = mine + (p.pass > 1.12 ? 0.10 : 0.18) + (p.slash ? 0.05 : 0) - (clubAI(p.team).pass || 0) * 1.3;
  for (const t of teams[p.team]) { if (t === p || !inFront(t.team, t.pos.x) || airborne(t) || t.action || !canFeed(p, t) || hyp(t.pos.x - p.pos.x, t.pos.z - p.pos.z) > 11) continue; const v = mateChance(p, t); if (v > bv) { bv = v; best = t; } }
  if (best && S.gameT - (S.shareT || -9) > 0.9) { S.shareT = S.gameT; p.post = null; return doPass(p, best); }
  return aiShot(p,read);
}
// Read the guard at the gather, before committing to a layup. A soft
// drop leaves braking room. A close-out over the shooting shoulder
// calls for separation, provided the shooter has already slowed down.
function midrangeRead(p,guard,gap,d,bx) {
  if (!smart(p) || S.phase!=='live' || d<=1.9 || d>=6.8 || !guard || downed(guard) ||
      airborne(guard) || p.post || p.wantStep || p.sbShot || p.forceJS || p.forceLU ||
      p.forceDK || p.forceStyle || p.lastMove==='spin' && p.lastMoveT>0) return;
  const x=(bx-p.pos.x)/d, z=-p.pos.z/d;
  const dx=guard.pos.x-p.pos.x,dz=guard.pos.z-p.pos.z;
  if(dx*x+dz*z<.45*gap)return; // trailers cannot take away the lane
  const u=dx+.24*guard.vel.x, w=dz+.24*guard.vel.z;
  const front=u*x+w*z, side=Math.abs(u*z-w*x);
  if(front<.35 || front>d+.4 || side>1.25)return;
  const speed2=p.vel.x*p.vel.x+p.vel.z*p.vel.z,toward=p.vel.x*x+p.vel.z*z;
  if(speed2<2.1**2 && toward<1.25 && gap<2.3 && u*u+w*w<1.52**2 &&
     Math.abs(p.pos.x-.85*x)<HX-.4 && Math.abs(p.pos.z-.85*z)<HZ-.4)return 'fade';
  if(p.drib && d>(p.slash || p.floatSk>1 ? 5.25 : 3.85) && gap>1.35 &&
     toward>1.5 && toward*toward>.48*speed2 && front>1.2)return 'pull';
}
// 切入路線上（自己到籃框，左右各 1.2 公尺）有幾個防守者站得住；正在貼身防我的那個不算
function laneCrowd(p) {
  const bx = basketX(p.team), dx = bx - p.pos.x, dz = -p.pos.z, L = hyp(dx, dz) || 1, near = nearestOpp(p)[0]; let n = 0;
  for (const q of opp(p)) { if (q === near || downed(q)) continue; const ex = q.pos.x - p.pos.x, ez = q.pos.z - p.pos.z, t = (ex * dx + ez * dz) / L; if (t > 0.4 && t < L + 0.6 && Math.abs(ex * dz - ez * dx) / L < 1.2) n++; }
  return n;
}
// 接到球的第一眼（0.1～0.55 秒內就決定，跟真的球員一樣）：
// ・有空間、又投得進：馬上出手，不要等人補上來才投　・防守的人整個人衝過來：從他旁邊下球過掉他　・在籃下附近又沒人貼著：直接攻，不要背對著空氣卡位
function catchRead(p, d, cd, nd, three, back) {
  if (globalThis.NCR2 === p.team || globalThis.NCR2 === 2 || back || p.drib || p.post || !nd || p.A.bl.fly || p.holdT < 0.1 || p.holdT > 0.55 || p.gotFrom == null || S.shotClock < 2.2) return null;
  const s = S.attack[p.team], bx = basketX(p.team), x = (bx - p.pos.x) / (d || 1), z = -p.pos.z / (d || 1), room = roomAtRelease(p, 0.4), v = d < 8.7 ? shotProb(p, d, room, three, 'jump') * (three ? 3 : 2) + lookTaste(p, d, three) : 0;
  const vx = nd.vel.x, vz = nd.vel.z, ex = p.pos.x - nd.pos.x, ez = p.pos.z - nd.pos.z, close = (vx * ex + vz * ez) / (cd || 1);   // 他衝過來多快
  if (cd > 1.7) p.triT = 0;   // 面前沒有人，不用試探
  if (d < 5 && p.role >= 2 && cd > 1.5 && laneCrowd(p) < 2 && d > 1.9) { p.plan = { k: 'drive', t: 1.1, sp: true }; p.burstT = Math.max(p.burstT || 0, 0.3); return attack(p, bx); }
  const bar = Math.min(barAt(S.shotClock), 1.13) - 0.05 + moreMove(p, d) + (d < 7 && !three && d > 4 ? 0.04 : 0);
  if (cd > 1.55 && room > 1.35 && v > bar) { aiShot(p); return p.drive; }
  if (cd < 3 && cd > 0.9 && close > 2.6 && d > 3.2 && laneCrowd(p) < 2 && Math.random() < 0.5 + (p.slash ? 0.25 : 0) - (p.role >= 4 ? 0.3 : 0)) {   // 衝過頭的人煞不住：往他重心的反方向切
    const side = Math.sign(vx * z - vz * x) || (Math.random() < 0.5 ? 1 : -1), a = 0.62; p.triT = 0; p.plan = { k: 'drive', t: 1.2, sp: true }; p.burstT = Math.max(p.burstT || 0, 0.35);
    const ux = x * Math.cos(a) - z * side * Math.sin(a), uz = z * Math.cos(a) + x * side * Math.sin(a); p.drive = { x: clamp(p.pos.x + ux * 3, 0.6 - HX, HX - 0.6), z: clamp(p.pos.z + uz * 3, 0.6 - HZ, HZ - 0.6), sprint: true, spd: 1 }; p.decT = 0.3; return p.drive;
  }
  return null;
}
// 接到球先看一眼（投、傳、切）才下球。原本接到 0.13 秒就照「接球前的目的地」開始運，大空檔的射手也把球往地上拍，空檔就沒了。
// 正在往前跑著接、後場搶到球推進的人不用停下來看
function firstLook(p) { if (!globalThis.NOFL && p.holdT < 0.9 && (HX - Math.abs(p.pos.x) < 0.75 || HZ - Math.abs(p.pos.z) < 0.6) && !isUser(p)) return false;   /* 貼著線拿到球：先站穩轉進來，不要馬上跨步下球踩出去 */
  return globalThis.NOFL || p.lookT === p.catchT || p.holdT > 0.45 || speedOf(p) > 2.8 || p.pos.x * S.attack[p.team] < 0.5; }
function aiHandler(p, dt) {
  p.decT -= dt;
  const bx = basketX(p.team), s = S.attack[p.team];
  const back = p.pos.x * s < 0.5;
  if (!p.drive) p.drive = { x: p.pos.x, z: p.pos.z };
  if (S.phase !== 'live' || p.action || airborne(p) || p.mv || p.moveOn > 0 || p.queue || p.appr) return p.drive;
  if ((p.backT || 0) > 3.6) { p.post = null; aiShot(p); return p.drive; } // 快到 5 秒背身運球就出手
  if ((p.keyT || 0) > 2.3) { p.post = null; aiShot(p); return p.drive; } // 拿球在禁區快 3 秒：直接出手
  if (p.decT > 0) return p.drive;
  p.decT = rand(0.18, 0.32); p.lookT = p.catchT;
  const d = distB(p);
  const [nd, cd] = nearestOpp(p);
  const three = isThreeSpot(p.pos.x, p.pos.z, p.team);
  if (!p.drib && S.gameT - (p.fakeT || -9) < 1.35 && d < 3.5 && nd && (airborne(nd) || nd.landT > 0 || cd > 1.0)) { p.wantStep = true; aiShot(p); p.wantStep = false; return p.drive; } // 對方被騙起來：跨一步從旁邊放進
  if (p.pumpT > 0) return p.drive;
  // 前面沒人擋（快攻跑在最前面、把防守的人甩在身後、或接到球時面前是空的）：自己攻到底——不分球、不試探、不背框、不等隊友來擋，到距離就起步上籃或灌籃。
  // 原本只看「身邊有幾個防守者」和「跳投的期望得分」，被人從後面追的空籃也會被當成被包夾而往後傳
  if (!p.post && d < 20 && rimOpen(p)) {   // 不管快攻狀態還在不在（它只維持 4.5 秒，跑全場常常不夠）
    const toward = (p.vel.x * (bx - p.pos.x) - p.vel.z * p.pos.z) / (d || 1);
    if (p.holdT > 0.1 && (d < 2.6 || (d < 4.9 && toward > 1.8))) { aiShot(p); return p.drive; }
    p.plan = { k: 'drive', t: 1.2, sp: true }; p.burstT = Math.max(p.burstT || 0, 0.3); p.drive = { x: bx - s * 1.0, z: p.pos.z * 0.25, sprint: true, spd: 1 }; return p.drive;
  }
  { const r = catchRead(p, d, cd, nd, three, back); if (r) return r; }
  // 到收球完成時再看一次補防，空籃仍優先走上面的切入路線。
  if (p.setCatch != null && p.setCatch === p.catchT && p.holdT < .46 &&
      !p.drib && !p.post && !back && cd > 2 && d < 8.6 &&
      shotProb(p,d,cd,three,'jump') * (three ? 3 : 2) + lookTaste(p,d,three) >= 1.05) {
    aiShot(p); return p.drive;
  }
  if (back) { const q = beatTrap(p); if (q) { doPass(p, q); return p.drive; } }
  if (!back && fresh3(p.team) && !p.post && nd && nd.slowT > 0.18 && cd < 1.9 && d > 3 && p.drib && S.shotClock > 2.5) { p.plan = { k: 'drive', t: 1.0, sp: true }; p.burstT = Math.max(p.burstT || 0, 0.3); if (d > 4) return attack(p, bx); }   // 防我的人剛撲空、伸手沒抄到：趁他失去重心馬上切
  if (!back && lastShot(p.team) && !p.post && d > 5 && globalThis.NOBOOK !== p.team && globalThis.NOBOOK !== 2) { const w = toWorld(p.team, 9.6, clamp(p.pos.z, -2.5, 2.5)); p.plan = null; p.drive = { x: w.x + Math.sin(S.gameT * 1.3) * 0.5, z: w.z + Math.sin(S.gameT * 0.9 + p.num) * 1.2, spd: 0.4 }; return p.drive; }   // 磨到剩八秒再打
  // A screen is a commitment for two players. Once the big has started
  // up, time the dribble to his last step before looking for a different
  // set. An open rim, an open catch-and-shoot and the clock still win.
  const screen=S.screen[p.team];
  if(screen?.handler===p && !back && S.shotClock>5.6 && !p.post){
    const drive=playHighScreen(p,screen,d,cd,three,bx,s);
    if(drive)return p.drive=drive;
  }
  if (!back && !p.post && d > 4.5 && p.role < 3 && !rimOpen(p) && feedPost(p.team, p)) return p.drive;
  if (!back && !p.post && d > 4.5 && starOf(p.team) && !rimOpen(p)) {
    if (feedStar(p.team, p)) return p.drive;
    const q = starOf(p.team), F = S.star[p.team];   // 還沒交到王牌手上：往他那邊帶、等他甩開，不急著自己打
    if (q !== p && F.go && !F.n && p.holdT < 3.2 && lateGame(p.team).eff > 11 && !(S.trans && S.trans.team === p.team)) { const gx = q.pos.x - p.pos.x, gz = q.pos.z - p.pos.z, g = hyp(gx, gz) || 1, k = clamp((g - 4.2) / g, 0, 1); p.plan = null; p.drive = { x: p.pos.x + gx * k, z: p.pos.z + gz * k, spd: 0.55 }; return p.drive; }
  }
  if (!back && !p.post && clubAI(p.team).pass) { const q = swingTo(p, d, cd, three); if (q) { doPass(p, q); return p.drive; } }
  if (!back && bookOn(p.team)) { const r = bookHandler(p, d, cd, three); if (r) return r; }
  if (!back && !p.post && useBook(p.team)) { const r = freeRead(p, d, cd, three); if (r) return r; }
  // 三威脅：在外圍接到球、有人貼著，不急著下球，先面對籃框站好，用試探步看他怎麼反應
  if (p.triT > 0) { p.drive = { x: p.pos.x, z: p.pos.z }; if (!p.drib && cd < 1.9 && p.holdT > 0.25 && Math.random() < 0.45 && jabStep(p)) { if (nd.biteT > 0) { p.triT = 0.3; p.plan = { k: 'drive', t: 1.3, sp: true }; } return p.drive; }
    // 偶爾做個傳球假動作：把防守者的重心帶過去，再從另一邊下球
    if (cd < 2.4 && p.holdT > 0.35 && S.shotClock > 6 && S.gameT - (p.pfT || -9) > 6 && Math.random() < 0.2) { const m = teams[p.team].filter(q => q !== p && q.onCourt !== false && hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 9).sort((a, b) => Math.abs(wrap(dirTo(p, a.pos.x, a.pos.z) - p.facing)) - Math.abs(wrap(dirTo(p, b.pos.x, b.pos.z) - p.facing)))[0]; if (m && passFake(p, m)) { if (nd.biteT > 0) { p.triT = 0.35; p.plan = { k: 'drive', t: 1.3, sp: true }; } return p.drive; } } }
  // 投籃假動作：防守者衝過來補防時，舉球假投（真人動作），防守者有機會被騙跳起來
  if (!back && !p.post && nd && !airborne(nd) && cd < 1.7 && cd > (d < 3.3 ? 0.4 : 0.6) && ((hyp(nd.vel.x, nd.vel.z) > 2.2 && (three || d < 6.5) || d < 3.3) && !p.drib || d < 3.1 && p.role >= 1 && cd < 1.2 && p.holdT > 0.35) && (p.pumpCD || 0) <= 0 && S.shotClock > 4 && Math.random() < 0.3 * clamp(p.bag.pump, .5, 1.9) + (isUser(nd) ? 0.5 * ((scMem(nd).df.j || 0) / (scSum(scMem(nd).df) + 4)) : 0)) {
    p.pumpT = 0.6; p.pumpCD = 5; p.drive = { x: p.pos.x, z: p.pos.z }; pumpFake(p); if (Math.random() < 0.45 && canAct(nd)) { nd.contestT = 0.18; nd.contestOf = p; }
    return p.drive;
  }
  if (!back && S.shotClock < 2.2) { aiShot(p); return p.drive; }
  { const o = S.off && S.off[p.team]; if (o && !back && !p.post && d > 6 && S.shotClock > 7 && cd > 0.75 && (o.stage === 'set' || (o.stage === 'run' && o.t < 0.8))) { p.drive = { x: p.pos.x + Math.sin(S.gameT * 1.7) * 0.3, z: p.pos.z + Math.sin(S.gameT * 2.3 + p.num) * 0.5, spd: 0.3 }; return p.drive; } } // 射手正在繞掩護：先控球等他出來
  if (!back && d < 2.5 && p.holdT > 0.12) {   // 人在籃下
    // 身邊 1.5 公尺內的防守者。自己正在跑（快攻、切入）時，從後面追上來的不算——他們擋不到，為了他們往後傳反而把空籃送掉
    const tbx = (bx - p.pos.x) / (d || 1), tbz = -p.pos.z / (d || 1), going = speedOf(p) > 2;
    const tight = opp(p).filter(o => !downed(o) && hyp(o.pos.x - p.pos.x, o.pos.z - p.pos.z) < 1.5 && (!going || (o.pos.x - p.pos.x) * tbx + (o.pos.z - p.pos.z) * tbz > -0.3)).length;
    if (tight >= 2 && S.shotClock > 2.6 && (p.keyT || 0) < 1.9 && p.holdT < 2.2) {   // 被兩個以上的人圍住：外面有人空檔就傳出去，不硬投
      const out = teams[p.team].filter(t => t !== p && nearestOpp(t)[1] > 2.2 && canFeed(p, t)).sort((a, b) => nearestOpp(b)[1] - nearestOpp(a)[1])[0];
      if (out) { doPass(p, out); return p.drive; }
    }
    if (p.holdT > 0.3 || tight === 0) { shootOrShare(p); return p.drive; }   // 身邊沒人：接到就放進去，不要等人圍上來
  }
  // 剛搶到球、前場有人跑出去而且沒人跟上：馬上長傳給他，不要自己慢慢運過去。跑快攻的球隊一定先看前面，其他隊偶爾
  if (back && S.trans && S.trans.team === p.team && p.holdT > 0.22 && !p.A.bl.fly && !globalThis.NOLEAK && Math.random() < (clubAI(p.team).run ? 0.9 : 0.3)) {
    const q = teams[p.team].filter(t => t !== p && !airborne(t) && !t.action && (t.pos.x - p.pos.x) * s > 5 && hyp(t.pos.x - p.pos.x, t.pos.z - p.pos.z) < 19 && nearestOpp(t)[1] > 2.4 && opp(p).filter(o => (o.pos.x - t.pos.x) * s > 0.5).length <= 2 && laneClear(p, t)).sort((a, b) => distB(a) - distB(b))[0];
    if (q) { doPass(p, q, 15); return p.drive; }
  }
  if (back) { const w = toWorld(p.team, 7.8, clamp(p.pos.z * 0.6, -3.5, 3.5)), rush = lateGame(p.team).hurry || clubAI(p.team).tempo < 0.9 || clubAI(p.team).run || S.bcT > 4 || (S.trans && S.trans.team === p.team) || S.shotClock < 15; p.plan = null; p.drive = { x: w.x, z: w.z, sprint: rush, spd: rush ? 1 : 0.86 }; return p.drive; }
  if (!p.post && p.role >= 3 && d < (S.gameT - (p.postUp ?? -9) < 3 ? 5.6 : 5.0) && p.holdT < 1.0 && (cd < 1.7 || globalThis.NCR2 != null) && Math.random() < (p.postA > 1.2 || S.gameT - (p.postUp ?? -9) < 3 ? 0.95 : p.three > 1.1 ? 0.35 : 0.75) && onBack(p)) enterPost(p);
  if (p.post) {
    // 背後沒有人可以背：不要對著空氣往後坐，轉過來面對籃框直接打
    if (!globalThis.NOPA) { const near = opp(p).some(o => !downed(o) && hyp(o.pos.x - p.pos.x, o.pos.z - p.pos.z) < 1.75); p.airT = near ? 0 : (p.airT || 0) + 0.22; if (p.airT > 0.3) { p.airT = 0; p.post = null; p.plan = { k: 'drive', t: 1.2, sp: true }; p.burstT = Math.max(p.burstT || 0, 0.3); return attack(p, bx); } }
    const doubled = opp(p).filter(o => hyp(o.pos.x - p.pos.x, o.pos.z - p.pos.z) < (globalThis.NOPA ? 2.0 : 1.4)).length >= 2;   // 第二個人真的貼上來才算包夾，站在兩公尺外協防的不算
    if ((doubled && p.post.t > 0.6) || p.post.t > p.post.dur || p.holdT > 6) { // 真的背著人頂了一陣子才做決定
      if (doubled) {
        let best = null, bd = 0; for (const t of teams[p.team]) { if (t === p) continue; const od = nearestOpp(t)[1]; if (od > bd && canFeed(p, t)) { bd = od; best = t; } }
        if (best) { p.post = null; doPass(p, best); return p.drive; }
      }
      const g = p.bag, near = d < 4.4 ? 1 : 0, w = [g.hook * near * 1.1, g.turn, g.shake * .55, g.drop * .6 * near, .35]; let r = Math.random() * (w[0] + w[1] + w[2] + w[3] + w[4]), k = 0; while (k < 4 && (r -= w[k]) > 0) k++;   // 低位的選擇：小勾射、翻身後仰、夢幻轉身、轉身強攻、傳回去重來
      if (k < 2) { p.postPick = k ? 'turn' : 'hook'; shootOrShare(p); return p.drive; }
      if (k < 4) { dreamShake(p); if (k === 3) p.plan = { k: 'drive', t: 1.1, sp: true }; return p.drive; }
      p.post = null;
    } else { p.drive = { x: basketX(p.team) - S.attack[p.team] * 1.2, z: p.pos.z * 0.6 }; return p.drive; }
  }
  // 快攻：前面的防守人比我們少就直接殺籃框；有隊友跑在前面而且空檔就往前傳
  if (S.trans && S.trans.team === p.team) {
    const ahead = q2 => (basketX(p.team) - q2.pos.x) * s < (bx - p.pos.x) * s;
    const defAhead = opp(p).filter(ahead).length, mates = teams[p.team].filter(t => t !== p && ahead(t));
    const gun = clubAI(p.team).run, lead = mates.filter(t => nearestOpp(t)[1] > (gun ? 1.5 : 2.0) && distB(t) < distB(p) - 3 && laneClear(p, t)).sort((a, b) => distB(a) - distB(b))[0];
    if (lead && Math.random() < (gun ? 0.85 : 0.45)) { doPass(p, lead, 14); return p.drive; }
    if (defAhead <= mates.length) { p.drive = { x: bx - s * 1.0, z: p.pos.z * 0.3, sprint: true }; return p.drive; }
  }
  // 切入分球：殺進禁區引來第二個防守者，就分給外線空檔的人
  if (d < 8.8 && p.holdT > 0.2) {
    const tbx = (bx - p.pos.x) / (d || 1), tbz = -p.pos.z / (d || 1), going = speedOf(p) > 2;
    const near = opp(p).filter(o => { const ex = o.pos.x - p.pos.x, ez = o.pos.z - p.pos.z; return hyp(ex, ez) < 1.9 && (!going || ex * tbx + ez * tbz > -0.3); }).length;   // 正在往前衝的時候，在身後追的人不算
    if (near >= 2 && S.shotClock > 2.6) {
      const kick = teams[p.team].filter(t => t !== p && nearestOpp(t)[1] > 2.2 && canFeed(p, t)).sort((a, b) => (isThreeSpot(b.pos.x, b.pos.z, b.team) - isThreeSpot(a.pos.x, a.pos.z, a.team)) || (nearestOpp(b)[1] - nearestOpp(a)[1]))[0];
      if (kick) { doPass(p, kick); return p.drive; }
    }
  }
  // 用「期望得分」決定出手：空檔三分 > 籃下 > 空檔中距離；時間越少要求越低
  const cdR = smart(p) ? Math.min(cd + 0.4, roomAtRelease(p)) : cd, q = shotProb(p, d, cdR, three, 'jump'), ev = q * (three ? 3 : 2) + lookTaste(p, d, three), setT = 24 - S.shotClock, late = S.shotClock < 8, run2 = S.screen[p.team] || (S.off && S.off[p.team]), brk = S.trans && S.trans.team === p.team, thr = (late ? 0.66 : brk ? 1.1 : setT < 5 ? 1.36 : setT < 9 ? 1.2 : setT < 13 ? 1.08 : 0.97) - (three ? 0.09 : 0) + (run2 && !late ? 0.06 : 0); // 前幾秒先跑戰術，除非真的大空檔；時間越少標準越低
  const read = midrangeRead(p,nd,cd,d,bx);
  // A marked fade used to require an open shot first. Account for the
  // same tight-contest bonus as releaseShot, still comparing teammates.
  const fade = read==='fade', value = fade ? (q + (cdR<1.4 ? .06 : -.04)) * (three ? 3 : 2) : ev;
  if (!useBook(p.team) && d < 8.9 && p.holdT > 0.18 && (fade || cd > (three ? 1.15 : 1.0)) && value > thr - (p.openT > 0 ? .15 : 0) &&
      Math.random() < (!p.drib && p.holdT < 1.0 && cd > 2.0 ? 0.92 : (cd > 1.8 ? 0.62 : 0.4) * (three ? 1.3 : 0.9) * (setT < 9 && !brk ? 0.6 : 1))) {
    shootOrShare(p,read,read ? value : undefined); return p.drive;
  }
  if (late && d < 7.8 && cd > 0.9 && Math.random() < 0.25) { aiShot(p); return p.drive; }
  // 被貼身防守時用運球招式
  if (cd < 1.75 && p.drib && p.moveCD <= 0 && !p.mv && Math.random() < 0.22 * p.handle * p.bag.rate) { dribbleRead(p, nd, cd, d); return p.drive; }
  for (const t of teams[p.team]) if (t !== p && lobOK(p, t) && Math.random() < (p.pass > 1.15 ? 0.2 : 0.13)) { p.wantLob = true; doPass(p, t); return p.drive; } // 空中接力
  { const c = S.screen[p.team], o = S.off && S.off[p.team], q = c && (c.stage === 'roll' || c.stage === 'pop') ? c.screener : o && (o.stage === 'show' || (o.stage === 'run' && o.t > 0.8)) ? o.run : null; if (q && q !== p && canFeed(p, q)) { const od = nearestOpp(q)[1], dq = distB(q), t3 = isThreeSpot(q.pos.x, q.pos.z, q.team); if ((dq < 3.2 && od > 1.0) || (t3 && od > 1.7 && q.three > 0.95) || (dq < 5 && od > 1.8)) { if (Math.random() < 0.4) { doPass(p, q); return p.drive; } } } } // 擋拆後切入／外彈、繞掩護出來的射手有空檔就給
  // 低位戰術：把球餵給低位
  if (S.play[p.team] === 'post' && setT > 2) { const c = teams[p.team].find(t => t.role >= 3 && t !== p && distB(t) < 4.4); if (c && p.holdT > 0.7 && nearestOpp(c)[1] > 0.7 && canFeed(p, c) && Math.random() < 0.5) { doPass(p, c); return p.drive; } }
  let best = null, bq = -1; for (const t of teams[p.team]) { if (t === p || (S.fc && !inFront(t.team, t.pos.x))) continue; const od = nearestOpp(t)[1], td = distB(t), t3 = isThreeSpot(t.pos.x, t.pos.z, t.team), tq = smart(p) ? mateChance(p, t) + Math.min(od, 3) * 0.05 : shotProb(t, td, od, t3, 'jump') * (t3 ? 3 : 2) + (td < 2.5 && od > 1.2 ? 0.45 : 0) + Math.min(od, 3) * 0.05; if (tq > bq && canFeed(p, t)) { bq = tq; best = t; } }
  // 被貼著、站著找人傳的時候，偶爾先往另一個隊友做個傳球假動作，把防守者帶開
  if (best && !p.drib && p.holdT > 0.45 && cd < 1.9 && S.shotClock > 5 && S.gameT - (p.pfT || -9) > 6 && Math.random() < 0.16) { const o = teams[p.team].find(t => t !== p && t !== best && hyp(t.pos.x - p.pos.x, t.pos.z - p.pos.z) < 9 && Math.abs(wrap(dirTo(p, t.pos.x, t.pos.z) - p.facing)) < 1.2); if (o && passFake(p, o)) return p.drive; }
  if (best && p.holdT > 0.45 && ((bq > value + 0.18 && bq > 0.95 && Math.random() < 0.5) || p.holdT > 3.2 + rand(0, 2.2) || (p.holdT > 1.1 && setT < 13 && nearestOpp(best)[1] > 1.3 && Math.random() < 0.17))) { doPass(p, best); return p.drive; }
  if (p.triT > 0) return p.drive;
  // 進攻節奏：先在弧頂組織，再突破
  const toB = new THREE.Vector3(bx - p.pos.x, 0, -p.pos.z).normalize(), dirNd = new THREE.Vector3(nd.pos.x - p.pos.x, 0, nd.pos.z - p.pos.z), ndd = dirNd.length(); dirNd.normalize(); const scr = S.screen[p.team];
  if (!p.plan || p.plan.t <= 0) { const drv = p.role >= 4 ? 0.25 : clamp(0.04 + setT * 0.045, 0.08, 0.66) + (cd > 2.4 ? 0.3 : 0) + (p.slash ? 0.12 : 0) + (smart(p) ? [0.14, -0.06, -0.24, -0.34][Math.min(3, laneCrowd(p))] : 0); p.plan = Math.random() < drv ? { k: 'drive', t: rand(0.9, 1.5), sp: Math.random() < 0.65 } : { k: 'probe', t: rand(0.7, 1.4), v: clamp(p.pos.z + rand(1.4, 2.8) * (Math.random() < 0.5 ? -1 : 1), -5.2, 5.2), u: clamp(d + rand(-0.8, 0.8), 7.4, 9.2) }; } p.plan.t -= 0.25;
  if (globalThis.CAL && p.plan.k === 'drive') calDrive(p, d);
  let tx = bx - s * 1.0, tz = 0, spd = 1, sprint = p.plan.sp;
  if (p.plan.k === 'probe' && d > 5.5) { const w = toWorld(p.team, Math.sqrt(Math.max(4, p.plan.u ** 2 - p.plan.v ** 2)), p.plan.v); tx = w.x; tz = w.z; spd = 0.5; sprint = false; }
  else if (ndd < 1.6 && dirNd.dot(toB) > 0.72) { const gap = driveGap(p, toB); tx = p.pos.x + gap.x * 2.8; tz = p.pos.z + gap.z * 2.8; }
  if (S.fc) tx = s > 0 ? Math.max(tx, 0.8) : Math.min(tx, -0.8); p.drive = { x: clamp(tx, -HX + 0.6, HX - 0.6), z: clamp(tz, -HZ + 0.6, HZ - 0.6), sprint, spd }; return p.drive;
}
// 自己和籃框之間有沒有人擋：切入路線左右各 1.3 公尺（靠近籃框那一段放寬到 1.8）、從自己前面半公尺到籃框後面一點，裡面沒有站得住的防守者＝空的。
// 在身後追的、並排跑的不算擋
function rimOpen(p) {
  const bx = basketX(p.team), dx = bx - p.pos.x, dz = -p.pos.z, d = hyp(dx, dz) || 1, ux = dx / d, uz = dz / d;
  for (const o of opp(p)) { if (downed(o) || !solid(o)) continue; const ex = o.pos.x + o.vel.x * 0.2 - p.pos.x, ez = o.pos.z + o.vel.z * 0.2 - p.pos.z, t = ex * ux + ez * uz; if (t < 0.5 || t > d + 0.5) continue; if (Math.abs(ex * uz - ez * ux) < (t > d - 1.6 ? 1.8 : 1.3)) return false; }
  return true;
}
function canFeed(p,to) {
  if(!passOption(to))return false;
  if(laneClear(p,to))return true;
  // Don't bank on a window that may close before the ball returns from a dribble.
  if(S.phase!=='live' || !smart(p) || isUser(p) || p.A.bl.fly ||
     S.shotClock<2.6 || S.clock<2.6 || to.action || airborne(to) || downed(to) ||
     (S.fc && !inFront(p.team,to.pos.x)))return false;
  return indirectPass(p,to,opp(p));
}
function laneClear(a, b) {
  if(!passOption(b))return false;
  const ax = a.pos.x, az = a.pos.z, dx = b.pos.x - ax, dz = b.pos.z - az, L2 = dx * dx + dz * dz;
  for (const q of opp(a)) {
    const t = clamp(((q.pos.x - ax) * dx + (q.pos.z - az) * dz) / L2, 0, 1);
    if (hyp(ax + dx * t - q.pos.x, az + dz * t - q.pos.z) < 0.9 && t > 0.1) return false;
  }
  return true;
}

// 投籃假動作：真人的假投（球舉過眉毛、膝蓋跟著伸），防守者可能被騙跳起來；同一波一直做就不靈了
function pumpFake(p) {
  if (p.drib) pickUp(p); const one = p.num % 2, n = one ? 'pf1' : 'pf2', A = act(p, 'fake', n, { match: one ? [6, 14] : [5, 13], late: 0.05, rate: 1.75, tgt: { yaw: dirTo(p, basketX(p.team), 0) }, key: 'top', gain: 1.6 }); A.to = A.ev.top + 14; p.shotKind = null; p.fakes = S.gameT - (p.fakeT || -9) < 6 ? (p.fakes || 0) + 1 : 1; p.fakeT = S.gameT; if (!isUser(p)) return A; tutEv('fake'); scNote(p, 'fk', 'f', 0.93); const sr = scoutRead(p), wise = sr ? 1.1 - 0.95 * sr.fake : 1;
  for (const q of opp(p)) { if (isUser(q) || !canAct(q) || q.contestT > 0) continue; const d = hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z), three = isThreeSpot(p.pos.x, p.pos.z, p.team); if (d > 2.7) continue; const rush = hyp(q.vel.x, q.vel.z) > 2 ? 0.22 : 0, ch = (0.22 + 0.17 * (three ? p.three : p.shoot) + rush + (S.shotClock < 4 ? 0.15 : 0)) * [1.2, 1, 0.8][S.diff] / clamp(q.def, 0.8, 1.4) * Math.pow(0.5, p.fakes - 1) * (d > 1.9 ? 0.55 : 1) * wise; if (Math.random() < ch) { q.bitFake = 1; q.contestT = rand(0.13, 0.24); q.contestOf = p; } else q.handsUp = 0.55; }
  return A;
}
