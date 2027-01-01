// ================= 記住玩家的習慣 =================
// 對方（電腦）會記得玩家怎麼打：愛往哪一側切、愛從哪個點投、常傳給誰、是不是老用同一招或一直假投，然後慢慢針對。
// 記在 SCM（自己這支手機，存起來下一場還記得）；連線的其他真人各記各的（humans[].sc）。
// 每記一筆，舊的就打一點折扣，所以換打法之後十幾球就會跟著改。用的地方一律先問 scoutRead(持球的人)，不是真人、或看得還不夠多就是 null。
const fresh3 = t => globalThis.OLD3 !== t && globalThis.OLD3 !== 2;   // 測試用：OLD3＝哪一隊用這一輪之前的打法
const scNew = () => ({ act: {}, sd: {}, sp: {}, to: {}, mv: {}, fk: {}, df: {}, xy: {} });
let SCM = Object.assign(scNew(), store.get('scout', null) || {});
for (const g in SCM) if (g !== 'xy' && g !== 'rd' && g !== 'us') for (const k in SCM[g]) SCM[g][k] *= 0.5; SCM.rd = SCM.us = null;   // 隔了一場：記得，但沒那麼肯定
const scoutSave = () => store.set('scout', { ...SCM, rd: null, us: null }), scoutReset = () => { SCM = scNew(); for (const h of humans) h.sc = null; };
const scMem = p => p === ctrl ? SCM : (h => h ? h.sc || (h.sc = scNew()) : null)(humans.find(q => q.p === p));
function scNote(p, g, k, keep = 0.94) { if (AUTO || S.mode === 'practice' || S.mode === 'tutorial' || !isUser(p)) return; const M = scMem(p); if (!M) return; const o = M[g]; for (const q in o) { o[q] *= keep; if (o[q] < 0.02) delete o[q]; } o[k] = (o[k] || 0) + 1; M.rd = M.us = null; }
const scSum = o => { let s = 0; for (const k in o) s += o[k]; return s; };
const scSpot = (x, z, t) => { const s = S.attack[t], a = Math.atan2(z * s, Math.max(0.2, BASKET_X - x * s)); return (isThreeSpot(x, z, t) ? 't' : 'm') + clamp(Math.round(a / 0.62), -2, 2); };   // 三分線外、線內各五個方位
// 記下出手的點（以籃框為準，兩邊半場通用），同一個方位取平均
function scShot(p, x, z, three) { const k = scSpot(x, z, p.team), s = S.attack[p.team], M = scMem(p); scNote(p, 'act', three ? 't' : 'm', 0.95); scNote(p, 'sp', k, 0.94); if (!M || AUTO) return; const u = BASKET_X - x * s, v = z * s, o = M.xy[k]; M.xy[k] = o ? [lerp(o[0], u, 0.3), lerp(o[1], v, 0.3)] : [u, v]; }
const SCW = { shade: 0.4, gap: 0, pack: 1, help: 1 };   // 各項針對的力道（test/user_habit.py 用隨機搭配測出來的：收縮、提早協防各少失 0.05 分左右，偏站太多反而沒用）
function scoutRead(p) {
  if (!p || !isUser(p) || AUTO || globalThis.NOSCOUT) return null; const M = scMem(p); if (!M) return null; if (M.rd) return M.rd;
  const lv = LINK.vs ? 1 : [0.35, 1, 1.2][S.diff] ?? 1, share = (o, k, n) => (o[k] || 0) / (scSum(o) + n), L = M.sd.l || 0, R = M.sd.r || 0; let top = null, tv = 0; for (const k in M.to) { const v = share(M.to, k, 3); if (v > tv) { tv = v; top = +k; } }
  let fav = null, fv = 0; const sn = scSum(M.sp) + 4; for (const k in M.sp) { const v = clamp((M.sp[k] / sn - 0.16) / 0.45, 0, 1) * lv; if (v > fv && M.xy[k]) { fv = v; fav = { k: v, u: M.xy[k][0], v: M.xy[k][1] }; } }
  const bias = (R - L) / (R + L + 2.5);
  return M.rd = { lv, side: Math.sign(bias) * Math.max(0, Math.abs(bias) - 0.18) / 0.72 * lv, drive: Math.max(0, share(M.act, 'd', 4) - 0.3) / 0.6 * lv, three: Math.max(0, share(M.act, 't', 4) - 0.25) / 0.6 * lv, hog: clamp((share(M.act, 'd', 4) - 0.42) / 0.4, 0, 1) * clamp(1.2 - 2.4 * share(M.act, 'p', 0.01), 0, 1) * lv, spots: M.sp, sn, fav,
    lob: clamp((share(M.act, 'l', 4) - 0.08) / 0.25, 0, 1) * lv, top: tv > 0.34 ? top : null, topK: clamp((tv - 0.3) / 0.45, 0, 1) * lv, fake: Math.max(0, share(M.fk, 'f', 3) - 0.18) / 0.6 * lv, mv: M.mv, mvn: scSum(M.mv) + 3, reach: share(M.df, 's', 4), leap: share(M.df, 'j', 4) };
}
// 隊友也認識玩家：同一份習慣拿來配合，不是拿來針對（0～1；看得還不夠多就接近 0）。
// three 愛投三分、drive 愛自己切、pass 愛傳球、side 愛往哪一側（+1 右、-1 左，照進攻方向看）
const NOSTYLE = { three: 0, drive: 0, pass: 0, side: 0 };
function userStyle(h) {
  if (!h || AUTO || globalThis.NOHABIT || !isUser(h)) return NOSTYLE; const M = scMem(h); if (!M) return NOSTYLE; if (M.us) return M.us;
  const A = M.act, n = scSum(A), c = smooth(2.5, 8, n), sh = k => (A[k] || 0) / (n || 1), L = M.sd.l || 0, R = M.sd.r || 0, b = (R - L) / (R + L + 2);
  return M.us = { three: c * smooth(0.22, 0.55, sh('t')), drive: c * smooth(0.28, 0.6, sh('d')), pass: c * smooth(0.3, 0.62, sh('p')), side: Math.sign(b) * smooth(0.15, 0.7, Math.abs(b)) };
}
// 這個點是不是他的熱點（0～1）
const scHot = (R, x, z, t) => R ? clamp(((R.spots[scSpot(x, z, t)] || 0) / R.sn - 0.16) / 0.45, 0, 1) * R.lv : 0;
const scMove = (R, kind) => R ? clamp(((R.mv[kind] || 0) / R.mvn - 0.34) / 0.5, 0, 1) * R.lv : 0;
// 每一格看真人持球：什麼時候從外圍開始往裡攻、切的是哪一側
function scoutTick() {
  if (AUTO || S.phase !== 'live' || !S.fc) return; const p = ball.holder; if (!p || !isUser(p) || S.poss !== p.team) return;
  const d = distB(p), bx = basketX(p.team); let T = p.scT; if (!T || T.c !== p.catchT) T = p.scT = { c: p.catchT, x: p.pos.x, z: p.pos.z, on: d > 5.8 };
  if (d > 7 && speedOf(p) < 1.2) { T.x = p.pos.x; T.z = p.pos.z; T.on = true; } if (!T.on || d > 5.2) return;
  const ux = bx - T.x, uz = -T.z, l = hyp(ux, uz) || 1, lat = ((p.pos.x - T.x) * uz - (p.pos.z - T.z) * ux) / l; T.on = false; scNote(p, 'act', 'd', 0.95); if (Math.abs(lat) > 0.45) scNote(p, 'sd', lat > 0 ? 'r' : 'l', 0.92);
}

// ================= 最後兩分鐘 =================
// 落後：算還差幾球、剩多少時間，決定要多快出手、要不要找三分；守的時候時間不夠就故意犯規停錶。領先：把進攻時間磨掉。每一節最後：來得及打兩波就早一點出手。
// 球隊的打法（roster.js 的 ai）：tempo 小＝早一點出手、三分看得比較重、空手切入比較勤；沒寫的隊伍就是一般打法
// 王牌單打的球隊（ai.star＝那位球員的 uid）：他在場上的話回傳他
const starOf = t => { const u = clubAI(t).star; return u && teams[t].find(p => p.uid === u && !downed(p)) || null; };
// 球隊的防守性格：line＝守外線和持球人的力道、paint＝守籃下的力道（0 普通、1 銅牆鐵壁、負的＝弱點）
const lineD = t => clubAI(t).line || 0, paintD = t => clubAI(t).paint || 0;
// 對手籃下弱：聰明的球隊會一直往裡面打。自己本來就靠長人的隊（ai.big）平常就這樣打
const goInside = t => !!clubAI(t).big || paintD(1 - t) < -0.5;
const clubAI = t => globalThis.NOCLUB === t || globalThis.NOCLUB === 2 ? {} : CLUBS[S.clubs[t]].ai || {};
const lateWin = () => Math.min(120, S.qlen * 0.4);
function lateGame(t) {
  const L = S.lateG || (S.lateG = []); if (L[t] && L[t].at === S.gameT) return L[t]; const o = L[t] = { at: S.gameT, eff: S.shotClock, hurry: false, burn: 0, w2: 1, w3: 1 }; { const A = clubAI(t); if (A.tempo) o.eff = Math.max(2.5, S.shotClock - (1 - A.tempo) * 26 * smooth(8, 16, S.shotClock)); if (A.tempo) o.burn = (A.tempo - 1) * 0.6; if (A.three) o.w3 = 1 + (A.three - 1) * 0.32; } if (!fresh3(t) || S.phase !== 'live' && S.phase !== 'inbound' || ['practice', 'tutorial', 'three', 'dunk'].includes(S.mode)) return o;
  const c = S.clock, d = S.score[t] - S.score[1 - t], used = 24 - S.shotClock;
  if (S.quarter >= 4 && c < lateWin()) {
    if (d < 0) {
      const need = Math.ceil(-d / 3), per = (c - (need - 1) * 7) / need;   // 每一波大概能用幾秒（中間要留給對方罰球、發球）
      if (need > 1 || c > 24) { if (per < 19) { o.eff = Math.min(o.eff, Math.max(2.4, per * 0.72 - used)); o.hurry = true; } }
      if (d === -3 && c < 13) o.w2 = 0.35; else if (need > 1 && c < 16 * need) { o.w3 = 1.14; o.w2 = c < 9 * need ? 0.86 : 0.95; }
    } else if (d > 0 && S.shotClock > 7 && c > 5) o.burn = 0.34 * smooth(7, 13, S.shotClock) * (d > 9 ? 0.6 : 1);
  }
  if (!o.hurry && o.burn <= 0 && c > 27 && c < 41 && c - S.shotClock > 4) { o.eff = Math.min(o.eff, Math.max(2.5, c - 30)); o.hurry = true; }   // 一節快結束：現在出手，等一下還拿得到最後一波
  return o;
}
// 守方要不要故意犯規：落後、對方可以把時間拖完、而且還追得上
function foulNow(t) {
  if (!(t === 1 || AUTO) || LINK.vs || !fresh3(t) || S.quarter < 4 || S.phase !== 'live' || S.poss !== 1 - t) return false; const c = S.clock, d = S.score[1 - t] - S.score[t]; if (d <= 0 || c < 1.2 || d > 3 + c / 3.6) return false;
  const need = Math.ceil(d / 3); return c - S.shotClock < 2.5 && c < 26 || need > 1 && c < Math.min(44, 13 * need);
}
function takeFoul(p) {
  const h = ball.holder; if (!h || h.team === p.team || !foulNow(p.team) || isUser(p) || !canAct(p) || p.stealCD > 0 || airborne(h) || ['shoot', 'layup', 'dunk'].includes(h.action)) return; const d = hyp(h.pos.x - p.pos.x, h.pos.z - p.pos.z); if (d > 1.25) return;
  p.stealCD = 1; p.action = 'steal'; p.actT = 0; const a = wrap(Math.atan2(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) - p.facing); p.stealHand = a > 0 ? 0 : 1; p.A.an.overlay('gst', { from: 15, to: 32, rate: 1.35, bones: 13, inT: 0.05, outT: 0.16, mir: p.stealHand === 0 }); if (Math.random() < 0.85) callFoul(p, h, 'reach');
}
// 領先三分、剩不到十秒：守三分線，不去補切入的人
const guardLine = t => fresh3(t) && S.quarter >= 4 && S.clock < 10 && S.score[t] - S.score[1 - t] === 3;
// 運球穿過人群：從旁邊經過的防守者伸手撥球（不是防他的那個人），一次切入最多撥一次
function digSteal(p, dt) {
  const h = ball.holder; if (!h || h.team === p.team || S.phase !== 'live' || !fresh3(p.team) || !h.drib || !S.fc || h.action || airborne(h) || guardOf(h) === p || !canAct(p) || p.stealCD > 0 || S.gameT - (h.digAt || -9) < 1.4 || speedOf(h) < 2.6) return; const dx = h.pos.x - p.pos.x, dz = h.pos.z - p.pos.z, d = hyp(dx, dz); if (d > 1.12 || d < 0.3) return;
  if (hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) > d + 0.12) return; h.digAt = S.gameT; if (Math.random() < 0.34 * (1 + 0.5 * lineD(p.team)) * p.def * D().steal) doSteal(p, globalThis.NODG ? 1 : 2.2);   // 球在靠他這一側才撥得到
}

// ================= 手感燙就包夾 =================
// 玩家連續投進外線：電腦派第二個人上來一起守他，逼他把球傳出去。離開的那個隊友會空掉，傳得出來就有好機會（隊友也會過來接應，10d_spacing.js 的 ballNeed）。
// 難度低的對手不會這招；球一傳出去、他切進去、或過了兩秒多就解除，照 rotateOnPass 重新分對位
function heatNote(p, made, three) { if (p && isUser(p)) p.hotN = made ? Math.min(4, (p.hotN || 0) + (three ? 1 : 0.7)) : Math.max(0, (p.hotN || 0) - 1); }
function trapTick() {
  const h = ball.holder, T = S.trap;
  if (T) { if (h === T.on && S.phase === 'live' && S.fc && distB(h) > 4.4 && S.gameT - T.t0 < 2.6 && !downed(T.q) && !isUser(T.q)) return; S.trap = null; S.trapAt = S.gameT + rand(2.5, 5); }
  if (AUTO || !h || !isUser(h) || S.poss !== h.team || S.phase !== 'live' || !S.fc || (S.diff === 0 && !LINK.vs) || S.gameT < (S.trapAt || 0) || S.shotClock < 3 || S.clock < 4 || h.post || h.action || h.holdT < 0.35 || S.trans || S.defense[1 - h.team] === 'zone') return;
  const hot = h.hotN || 0, d = distB(h), sc = S.screen[h.team]; if (hot < 1.7 || d < 6 || d > 9.8 || sc && sc.stage !== 'set' || Math.random() > S.dt * (0.8 + 0.7 * (hot - 1.7))) return;
  const g = guardOf(h); let best = null, bc = 9; if (!g || isUser(g)) return;
  for (const q of teams[1 - h.team]) { if (q === g || isUser(q) || !canAct(q) || downed(q) || airborne(q)) continue; const m = manOf(q), w = trapSpot(h, g, q), e = eta(q, w.x, w.z, 0.3); if (e > 1.05 || !m) continue; const c = e + (distB(m) < 3.6 ? 0.9 : 0) + Math.max(0, m.three - 0.95) * (isThreeSpot(m.pos.x, m.pos.z, m.team) ? 1.6 : 0) + (q.role >= 4 ? 0.25 : 0); if (c < bc) { bc = c; best = q; } }
  if (best && bc < 1.5) S.trap = { on: h, q: best, t0: S.gameT };
}
// 第二個人站的位置：跟原本守他的人夾成一個角，擋在他往籃框和往中間的那一側，留一步的距離不撞上去
function trapSpot(h, g, q) {
  const gx = g.pos.x - h.pos.x, gz = g.pos.z - h.pos.z, gl = hyp(gx, gz) || 1, B = toRim(h); let sx = -B.z, sz = B.x; if ((q.pos.x - h.pos.x) * sx + (q.pos.z - h.pos.z) * sz < 0) { sx = -sx; sz = -sz; } if ((gx * sx + gz * sz) / gl > 0.45) { sx = -sx; sz = -sz; }
  const x = B.x * 0.45 + sx * 0.9, z = B.z * 0.45 + sz * 0.9, l = hyp(x, z) || 1; return { x: clamp(h.pos.x + h.vel.x * 0.2 + x / l * 0.92, -HX + 0.4, HX - 0.4), z: clamp(h.pos.z + h.vel.z * 0.2 + z / l * 0.92, -HZ + 0.4, HZ - 0.4) };
}
