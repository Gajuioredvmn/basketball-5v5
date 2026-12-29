
// ================= 玩家拿球時，隊友看他在做什麼來配合 =================
// 電腦拿球時大家照戰術本跑；玩家拿球時戰術本停掉（10f_playbook.js），平常的隊形、擋拆、無球掩護照樣有，另外再加上這裡的：
//   傳切：玩家傳完球，操作權跳到接球的人身上，原本那個人不會站在原地看，防他的人一轉頭就往籃下切；切不進去就換到另一邊的空位。
//   擺脫：被人貼著守、等了一下還是沒空檔，就先往籃下頂兩步再彈出來接球（一次一個人做，其他人站好自己的位置，場上才不會亂）。
//   要球：真的有空檔的人停下來舉手，讓玩家一眼看到該傳給誰（同一時間只有一個人舉）。
// 傳得到的人：從球到他身上的路線沒被擋住、距離不會太遠、自己身上沒黏著人
function outletOf(h, q) {
  const o = S.off && S.off[h.team]; if (q === h || q.team !== h.team || downed(q) || q.action || airborne(q) || q.cutting > 0 || q.vcutT > 0 || o && o.stage !== 'show' && (o.run === q || o.big === q)) return false; const l = hyp(q.pos.x - h.pos.x, q.pos.z - h.pos.z); if (l < 2 || l > 9.4 || q.pos.x * S.attack[q.team] < 0.5) return false;
  if (q.outH === h && S.gameT >= q.outAt && S.gameT - q.outAt < 0.09) return q.outV; q.outAt = S.gameT; q.outH = h; return q.outV = nearestOpp(q)[1] > 0.55 && bestOdds(h, q) < 0.06;
}
// 要去切、去跑掩護之前先看：我（們）離開之後，玩家手上還有沒有至少一個傳得到的人。沒有就先留著當接應
const leaveOutlet = (h, ...go) => !isUser(h) || globalThis.NOVALVE || teams[h.team].some(q => !go.includes(q) && outletOf(h, q));
// 玩家手上一個傳得到的人都沒有：離球最近、手邊沒事的外圍隊友（一個就好）去接應
function valveOf(h) {
  if (!isUser(h) || h.post || globalThis.NOVALVE) return null; const V = S.valve; if (V && V.at === S.gameT) return V.h === h ? V.q : null;
  let q = null, bd = 99; if (!teams[h.team].some(m => outletOf(h, m))) for (const m of teams[h.team]) { if (m === h || downed(m) || m.action || m.oop || m.post || S.screen[h.team]?.screener === m) continue; const d = hyp(m.pos.x - h.pos.x, m.pos.z - h.pos.z) + (m.role >= 3 && m.three < 0.95 ? 3 : 0) - (V && V.q === m ? 1.5 : 0); if (d < bd) { bd = d; q = m; } }
  const t = q ? V && V.q ? V.t + S.dt : 0 : 0; S.valve = { at: S.gameT, h, q, t }; return t > 0.12 ? q : null;
}
function helpUser(p, dt) {
  const h = ball.holder; if (!h || h === p || h.team !== p.team || !S.fc) return;
  if (p.gg != null) {
    if (S.gameT - p.gg > 1.6) p.gg = null;
    else if (h.holdT > 0.08) { p.gg = null; giveGo(p, h); }
  }
  { const on = isUser(h) && S.phase === 'live' && !p.action && !p.post && speedOf(p) < 3 && outletOf(h, p), g = on && guardOf(p); if (g && !(p.openH > 0.1)) p.openS = (g.pos.x - p.pos.x) * Math.cos(p.facing) - (g.pos.z - p.pos.z) * Math.sin(p.facing); p.openH = clamp((p.openH || 0) + (on ? 3 : -3.6) * dt, 0, 1); }
  if (!isUser(h) || S.trans || h.action || p.action || p.cutting > 0 || S.phase !== 'live') return;
  if (p.vcutT <= 0) p.vc = null; getFree(p, h, dt);
  const T = S.want || (S.want = [0, 0]); if (S.gameT < T[p.team] || S.gameT - (p.wantAt ?? -9) < 7) return;
  const d = distB(p), o = nearestOpp(p)[1], shot = isThreeSpot(p.pos.x, p.pos.z, p.team) && p.three >= 0.95 && d < 8.3 && o > 2.3, rim = d < 3.4 && o > 1.5;
  p.opT = shot || rim ? (p.opT || 0) + dt : 0; if (p.opT < 0.25 || speedOf(p) > 3) return;
  p.wantAt = S.gameT; T[p.team] = S.gameT + 2.4; p.opT = 0; signal(p, rim && p.canDunk && distB(h) > 3.4 ? 'lob' : 'want');
}
// 切進去的路上和終點附近已經有自己人：不切，免得三個人擠在籃下
function cutFree(p, side) {
  const e = toWorld(p.team, 1.1, side); for (const q of teams[p.team]) if (q !== p && q !== ball.holder) for (const u of [0.55, 0.8, 1]) if (hyp(lerp(p.pos.x, e.x, u) - q.pos.x - q.vel.x * 0.3, lerp(p.pos.z, e.z, u) - q.pos.z - q.vel.z * 0.3) < 2) return false;
  return true;
}
function giveGo(p, h) {
  const d = distB(p), g = guardOf(p), bx = basketX(p.team); if (d < 3.4 || d > 10.5 || h.post && d < 4.5) return;
  const ux = (bx - p.pos.x) / d, uz = -p.pos.z / d, ex = g ? g.pos.x - p.pos.x : 9, ez = g ? g.pos.z - p.pos.z : 9, front = ex * ux + ez * uz, side = Math.abs(ex * uz - ez * ux);
  const open = !g || downed(g) || front < 0.2 || side > 0.9 || hyp(ex, ez) > 2.4;   // 防他的人不在他和籃框中間、或離得夠遠：起步就能甩開
  if (canCut(p) && leaveOutlet(h, p) && cutFree(p, clamp(h.pos.z * 0.2, -1, 1)) && Math.random() < (open ? 0.85 : 0.4) * (d > 8.8 ? 0.6 : 1)) { p.cutting = 1.7; p.cutSide = clamp(h.pos.z * 0.2, -1, 1); return; }   // 往球的那一側切，接球的人一眼就看得到
  p.relocT = 3; p.reloc = [rand(-1.5, 1.0), (h.pos.z > p.pos.z ? -1 : 1) * rand(1.0, 2.2)];
}

// 被貼住的人擺脫：往籃下頂，防守的人跟著退，再急停彈出來。彈出來的點往「防守的人在的那一側」的反方向挪一步
function getFree(p, h, dt) {
  const g = guardOf(p), d = distB(p), sc = S.screen[p.team], o = S.off && S.off[p.team]; if (globalThis.NOFREE || !g || p.vcutT > 0 || p.oop || p.relocT > 2.2 || p.post || d < 4.6 || d > 9.4 || (basketX(p.team) - p.pos.x) * S.attack[p.team] < 2.6 || drivePressure(h) > 0.25 || sc && sc.screener === p || o && (o.run === p || o.big === p)) { p.tgT = 0; return; }
  const gd = hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z); p.tgT = gd < 1.55 && !downed(g) ? (p.tgT || 0) + dt : Math.max(0, (p.tgT || 0) - 2 * dt);
  const F = S.freeAt || (S.freeAt = [0, 0]); if (p.tgT < 0.5 || S.gameT < F[p.team] || S.shotClock < 3 || hyp(h.pos.x - p.pos.x, h.pos.z - p.pos.z) < 3 || teams[p.team].some(q => q !== p && (q.vcutT > 0 || q.cutting > 0)) || !leaveOutlet(h, p)) return;
  const bx = basketX(p.team), ux = (bx - p.pos.x) / d, uz = -p.pos.z / d, deny = ((g.pos.x - p.pos.x) * (h.pos.x - p.pos.x) + (g.pos.z - p.pos.z) * (h.pos.z - p.pos.z)) > 0.35 * gd;
  F[p.team] = S.gameT + 2.2; p.tgT = 0;
  if (deny && canCut(p) && cutFree(p, clamp(p.pos.z * 0.15, -1, 1)) && Math.random() < 0.6) { p.cutting = 1.6; p.cutSide = clamp(p.pos.z * 0.15, -1, 1); return; }   // 整個人擋在傳球路線上：直接從他背後切
  const sd = Math.sign((g.pos.x - p.pos.x) * -uz + (g.pos.z - p.pos.z) * ux) || (p.pos.z > 0 ? 1 : -1), L = 2.1, out = { x: p.pos.x + uz * sd * 1.3, z: p.pos.z - ux * sd * 1.3 };
  out.x = clamp(out.x, -HX + 0.9, HX - 0.9); out.z = clamp(out.z, -HZ + 0.7, HZ - 0.7); if (isThreeSpot(p.pos.x, p.pos.z, p.team) && !isThreeSpot(out.x, out.z, p.team)) { out.x = p.pos.x; out.z = p.pos.z; }
  p.vc = { in: { x: p.pos.x + ux * L, z: p.pos.z + uz * L }, out, pop: 0.85 }; p.vcutT = 1.5;
}
