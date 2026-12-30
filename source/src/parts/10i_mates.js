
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
  // 切到有空檔了：舉手要球，玩家一眼就知道可以傳
  if (isUser(h) && p.cutting > 0 && !p.action && !h.action && S.phase === 'live' && distB(p) < 5.6 && S.gameT - (p.wantAt ?? -9) > 3 && cutWorth(h, p) > 1.1) { p.wantAt = S.gameT; signal(p, 'want'); }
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
  if (canCut(p) && leaveOutlet(h, p) && cutFree(p, clamp(h.pos.z * 0.2, -1, 1)) && Math.random() < (open ? 0.85 : 0.4 + 0.25 * userStyle(h).pass) * (d > 8.8 ? 0.6 : 1)) { p.cutting = 1.7; p.cutSide = clamp(h.pos.z * 0.2, -1, 1); return; }   // 往球的那一側切，接球的人一眼就看得到
  p.relocT = 3; p.reloc = [rand(-1.5, 1.0), (h.pos.z > p.pos.z ? -1 : 1) * rand(1.0, 2.2)];
}

// 被貼住的人擺脫：往籃下頂，防守的人跟著退，再急停彈出來。彈出來的點往「防守的人在的那一側」的反方向挪一步
function getFree(p, h, dt) {
  const g = guardOf(p), d = distB(p), sc = S.screen[p.team], o = S.off && S.off[p.team]; if (globalThis.NOFREE || !g || p.vcutT > 0 || p.oop || p.relocT > 2.2 || p.post || d < 4.6 || d > 9.4 || (basketX(p.team) - p.pos.x) * S.attack[p.team] < 2.6 || drivePressure(h) > 0.25 || sc && sc.screener === p || o && (o.run === p || o.big === p)) { p.tgT = 0; return; }
  const gd = hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z); p.tgT = gd < 1.55 && !downed(g) ? (p.tgT || 0) + dt : Math.max(0, (p.tgT || 0) - 2 * dt);
  const F = S.freeAt || (S.freeAt = [0, 0]); if (p.tgT < 0.5 || S.gameT < F[p.team] || S.shotClock < 3 || hyp(h.pos.x - p.pos.x, h.pos.z - p.pos.z) < 3 || teams[p.team].some(q => q !== p && (q.vcutT > 0 || q.cutting > 0)) || !leaveOutlet(h, p)) return;
  const bx = basketX(p.team), ux = (bx - p.pos.x) / d, uz = -p.pos.z / d, deny = ((g.pos.x - p.pos.x) * (h.pos.x - p.pos.x) + (g.pos.z - p.pos.z) * (h.pos.z - p.pos.z)) > 0.35 * gd;
  F[p.team] = S.gameT + 2.2 * (1 - 0.35 * userStyle(h).pass); p.tgT = 0;
  if (deny && canCut(p) && cutFree(p, clamp(p.pos.z * 0.15, -1, 1)) && Math.random() < 0.6) { p.cutting = 1.6; p.cutSide = clamp(p.pos.z * 0.15, -1, 1); return; }   // 整個人擋在傳球路線上：直接從他背後切
  const sd = Math.sign((g.pos.x - p.pos.x) * -uz + (g.pos.z - p.pos.z) * ux) || (p.pos.z > 0 ? 1 : -1), L = 2.1, out = { x: p.pos.x + uz * sd * 1.3, z: p.pos.z - ux * sd * 1.3 };
  out.x = clamp(out.x, -HX + 0.9, HX - 0.9); out.z = clamp(out.z, -HZ + 0.7, HZ - 0.7); if (isThreeSpot(p.pos.x, p.pos.z, p.team) && !isThreeSpot(out.x, out.z, p.team)) { out.x = p.pos.x; out.z = p.pos.z; }
  p.vc = { in: { x: p.pos.x + ux * L, z: p.pos.z + uz * L }, out, pop: 0.85 }; p.vcutT = 1.5;
}

// ================= 籃下的配合 =================
// 防守的人擋不擋在 p 和籃框中間（回傳最近的那個離 p 幾公尺；沒有就 9）
function rimFront(p, wide = 0.75) { const d = distB(p) || 1, ux = (basketX(p.team) - p.pos.x) / d, uz = -p.pos.z / d; let f = 9; for (const o of opp(p)) { if (downed(o)) continue; const ex = o.pos.x + o.vel.x * 0.15 - p.pos.x, ez = o.pos.z + o.vel.z * 0.15 - p.pos.z, a = ex * ux + ez * uz; if (a > -0.1 && a < d + 0.4 && Math.abs(ex * uz - ez * ux) < wide) f = Math.min(f, Math.max(0.1, a)); } return f; }
// 玩家的球要傳給籃下附近的人：邊接邊往籃框去，接到就能上，不要往外迎。正前方有人擋著就往空的那一側繞
function catchIn(p, h) {
  const d = distB(p); if (d > 5.2 || d < 1.1) return null; const bx = basketX(p.team), ux = (bx - p.pos.x) / d, uz = -p.pos.z / d, f = rimFront(p); let x = bx - ux * 0.95, z = -uz * 0.95;
  if (f < 1.5) { const g = nearestOpp(p)[0], sd = g && (g.pos.x - p.pos.x) * -uz + (g.pos.z - p.pos.z) * ux > 0 ? -1 : 1; if (d > 3.4) return null; x = p.pos.x + ux * 0.7 - uz * sd * 1.1; z = p.pos.z + uz * 0.7 + ux * sd * 1.1; }
  return { x, z, spd: 1, sprint: d > 2.2, run: true, face: h };
}
// 玩家往裡切、防守的人過來補的時候，籃下的隊友該移到哪：補防的人看不到、玩家又傳得到、接到一步就能上的那一點；不擋玩家的路，也不站在禁區裡等三秒
const RIMSPOTS = [[0.2, 2.75], [1.3, 2.8], [2.5, 3.0], [0.3, 3.8]];
function rimSpot(p, h) {
  if (globalThis.NORIM || !isUser(h) || h === p || !S.fc || S.trans || h.post || p.oop || p.cutting > 0 || p.screening || p.action || h.action && h.action !== 'move') return null;
  const dh = distB(h), drv = drivePressure(h), d = distB(p); if (drv < 0.3 || dh > 8.2 || d > 5.4 || S.screen[p.team] && S.screen[p.team].screener === p) { p.rsp = null; return null; }
  const R = p.rsp; if (R && S.gameT >= R.at && S.gameT - R.at < 0.16) return R; const bx = basketX(p.team), s = S.attack[p.team], hx = h.pos.x + h.vel.x * 0.3, hz = h.pos.z + h.vel.z * 0.3, lx = bx - hx, lz = -hz, ll = hyp(lx, lz) || 1; let best = null, bv = -9;
  for (const [u, v] of RIMSPOTS) for (const sd of [-1, 1]) {
    const x = bx - s * u, z = v * sd; if (Math.abs(x) > HX - 0.5) continue; const k = clamp(((x - hx) * lx + (z - hz) * lz) / (ll * ll), 0, 1), lane = hyp(x - hx - k * lx, z - hz - k * lz); let first = 1.2;
    for (const q of opp(p)) { if (downed(q) || q === guardOf(h) && dh > 3) continue; first = Math.min(first, eta(q, bx - s * 0.9, z * 0.45, 0.6)); }
    let mate = 0; for (const q of teams[p.team]) if (q !== p && q !== h) mate = Math.max(mate, 2 - hyp(q.pos.x - x, q.pos.z - z));
    const val = 1.1 * first - 3 * spotOdds(h, x, z, null, p.scale) - 1.6 * Math.max(0, 1.8 - lane) - 0.3 * hyp(x - p.pos.x, z - p.pos.z) - 1.2 * mate + (R && R.u === u && R.sd === sd ? 0.35 : 0); if (val > bv) { bv = val; best = { x, z, u, sd }; }
  }
  return p.rsp = best ? { ...best, run: true, at: S.gameT } : null;
}

// 切入。先騙再切：往球的方向上來兩步，防守的人一跟上來就轉身往籃下；切的時候從防守的人外側繞過去，不是一頭撞上他
function startCut(p, h, fake) {
  const d = distB(p) || 1, bx = basketX(p.team), g = guardOf(p), ux = (bx - p.pos.x) / d, uz = -p.pos.z / d, lat = g ? (g.pos.x - p.pos.x) * -uz + (g.pos.z - p.pos.z) * ux : 0, bl = hyp(h.pos.x - p.pos.x, h.pos.z - p.pos.z) || 1;
  p.cutWay = Math.abs(lat) > 0.12 ? -Math.sign(lat) : Math.sign((h.pos.x - p.pos.x) * -uz + (h.pos.z - p.pos.z) * ux) || 1;   // 從哪一側過去：防守的人偏哪邊就走另一邊；他站正中間就走靠球那邊
  p.cutSide = clamp(p.cutWay * -uz * 1.1 + p.pos.z * 0.12, -1.2, 1.2);
  if (fake) { p.fkT = 0.5; p.fk = { x: clamp(p.pos.x + (h.pos.x - p.pos.x) / bl * 1.7 - ux * 0.5, -HX + 0.8, HX - 0.8), z: clamp(p.pos.z + (h.pos.z - p.pos.z) / bl * 1.7 - uz * 0.5, -HZ + 0.7, HZ - 0.7) }; } else { p.fkT = 0; p.cutting = 1.7; p.cutFor = 0; }
}
// 還在往籃框衝、前面也沒有人擋住：切到底，不要因為時間到了就在半路停下來（原本只給 1.7 秒，從三分線外常常還差三公尺就停了，所以怎麼切都沒有機會）
function cutAlive(p) { const d = distB(p); if (d < 1.4) return false; const v = ((basketX(p.team) - p.pos.x) * p.vel.x - p.pos.z * p.vel.z) / d; return v > 1.6 && rimFront(p) > 0.7; }
// 現在把球傳給正在切的人，值幾分：球到的時候他在哪、到籃下要多久，跟每個防守的人趕到籃框前比。lead 秒之後才出手也算
function cutWorth(h, q) {
  const d = distB(q), bx = basketX(q.team); if (d > 7 || d < 0.6) return 0; const v = ((bx - q.pos.x) * q.vel.x - q.pos.z * q.vel.z) / d; if (v < 1.8) return 0;
  const L = hyp(q.pos.x - h.pos.x, q.pos.z - h.pos.z), tc = 0.3 + L / 12.5, sp = Math.min(5.2, speedOf(q) + 0.8), rest = Math.max(0, d - sp * tc - 1.7), fin = tc + Math.max(0.12, rest / 4.8) + 0.42, ux = (q.pos.x - bx) / d, uz = q.pos.z / d; let first = 9; for (const o of opp(q)) { if (downed(o)) continue; first = Math.min(first, eta(o, bx + ux * 0.8, uz * 0.8, 0.55)); }
  const t = Math.max(0.02, tc), ghost = { x: q.pos.x + q.vel.x * t * 0.9, z: q.pos.z + q.vel.z * t * 0.9 }, o = spotOdds(h, ghost.x, ghost.z, null, q.scale); return 2 * (0.42 + 0.48 * smooth(-0.45, 0.25, first - fin)) * (1 - o) - 0.6 * o;
}
// 切到一半，防守的人還在前面：先繞過他的肩膀
function cutAround(p, w) {
  const g = guardOf(p); if (!g || p.cutWay == null || downed(g)) return w; const dx = w.x - p.pos.x, dz = w.z - p.pos.z, l = hyp(dx, dz) || 1, ux = dx / l, uz = dz / l, ex = g.pos.x + g.vel.x * 0.12 - p.pos.x, ez = g.pos.z + g.vel.z * 0.12 - p.pos.z, a = ex * ux + ez * uz, lat = ex * -uz + ez * ux;
  if (a < -0.1 || a > 2.2 || a > l || Math.abs(lat) > 0.85) return w; const k = p.cutWay * 0.95; return { ...w, x: p.pos.x + ex + -uz * k, z: p.pos.z + ez + ux * k };
}
