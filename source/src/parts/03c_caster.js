// ================= 轉播台：三位主播（A、C、D）的錄音 =================
// 每場輪流由一位播球，另外兩位在旁邊接話、驚呼。語音檔在背景慢慢載，還沒載到就先只出字幕。
// cast(['in3:p', 'in3b:p', 'in3'], { p, pri, ttl, then }) 從幾種說法裡挑一句：「:p」＝喊球員名字、「_t」＝喊隊名、其餘＝一般台詞（挑最近沒講過的）
import VT from './voice.json';
import { voice } from './audio.js';
const BOOTH = VT.v.length ? VT.v : ['A'], VTXT = {}, VVAR = {}, PID = {};
VT.n.forEach((x, i) => { PID[x] = i; for (const k in VT.N) VTXT[k + ':' + i] = VT.N[k].replace('{n}', x); });
for (const k in VT.T) VT.t.forEach((x, i) => { VTXT[k + '_t' + i] = VT.T[k].replace('{t}', x); });
for (const k in VT.G) VVAR[k] = VT.G[k].map((x, i) => { VTXT[k + '.' + i] = x; return k + '.' + i; });
const VO = { main: BOOTH[0], side: [], P: {}, want: [], busy: false, fail: 0 };
// 語音包：X_s＝接話與比數、X_g＝一般台詞、X_n＝喊名字；A_t＝教學
async function voLoad(...fs) {
  for (const f of fs) if (!VO.P[f] && !VO.want.includes(f)) VO.want.push(f);
  if (VO.busy || !SET.voice || (MANUAL && !params.has('vo'))) return; VO.busy = true;
  while (VO.want.length) {
    const f = VO.want[0], u = `vo${f}.bin`;
    try { const r = await fetch('assets/' + u + (__VER__[u] ? '?v=' + __VER__[u] : '')); if (!r.ok) throw new Error(u); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true); VO.P[f] = { ix: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), b, o: 4 + n }; VO.want.shift(); }
    catch (e) { if (++VO.fail > 8) { VO.want.length = 0; break; } VO.want.push(VO.want.shift()); await new Promise(q => setTimeout(q, 2500)); }
  }
  VO.busy = false;
}
function voFind(v, key) { for (const s of ['s', 'g', 'n', 't']) { const P = VO.P[v + '_' + s]; if (P && P.ix[key]) return { P, c: P.ix[key] }; } return null; }
async function sndLoad() { // 現場音效（真人觀眾、拍球、球鞋、喇叭）
  if (MANUAL && !params.has('vo')) return; const u = 'snd.bin';
  for (let k = 0; k < 5; k++) { try { const r = await fetch('assets/' + u + (__VER__[u] ? '?v=' + __VER__[u] : '')); if (r.ok) { loadSounds(await r.arrayBuffer()); return; } } catch (e) { } await new Promise(q => setTimeout(q, 2500)); }
}
// 排班：設定裡固定誰播就誰播，不然每場輪流
function booth(next) {
  let i = BOOTH.indexOf(SET.caster); if (i < 0) { i = store.get('booth', 0) % BOOTH.length; if (next) store.set('booth', i + 1); }
  VO.main = BOOTH[i]; VO.side = VT.sv.filter(v => v !== VO.main); voLoad(VO.main + '_g', VO.main + '_s', ...VO.side.map(v => v + '_s'), VO.main + '_n');
}
function boothAhead() { if (BOOTH.includes(SET.caster)) return; const v = BOOTH[store.get('booth', 0) % BOOTH.length]; voLoad(v + '_g', v + '_n'); } // 先把下一場的主播載好

const CA = { t: 0, cur: null, q: [], free: 0, hist: [], who: 0, cd: {}, duck: 0 };
function castReset() { if (CA.cur && CA.cur.h) voice.stop(CA.cur.h); CA.cur = null; CA.q.length = 0; CA.cd = {}; CA.free = CA.t; voice.duck(false); }
function cast(list, o = {}) {
  if ($('title').classList.contains('show') || (o.pr != null && Math.random() > o.pr) || ((o.pri || 1) < 3 && ['timeout', 'break', 'over', 'intro', 'replay'].includes(S.phase))) return null;
  if (o.cd) { const c = o.cdk || list[0]; if ((CA.cd[c] || 0) > CA.t) return null; CA.cd[c] = CA.t + o.cd; }
  if (o.flush) CA.q.length = 0; const L = { list, o, t0: CA.t, pri: o.pri || 1, ttl: o.ttl ?? 0.6 }; CA.q.push(L); return L;
}
function castPick(L, v) {
  const has = VO.P[v + '_g'], all = [];
  for (const k of L.list) { const ks = k.endsWith(':p') ? (L.o.p && PID[L.o.p.name] != null ? [k.slice(0, -1) + PID[L.o.p.name]] : []) : k.endsWith('_t') ? [k + (L.o.team || 0)] : VVAR[k] || (VTXT[k] || k.startsWith('tut') ? [k] : []), ok = has || L.o.v ? ks.filter(x => voFind(v, x)) : ks; if (ok.length) all.push(ok); }
  if (!all.length) return null; const fresh = all.map(a => a.filter(x => !CA.hist.includes(x))).filter(a => a.length); if (fresh.length) return pick(pick(fresh));
  let best = null, b = 1e9; for (const x of all.flat()) { const i = CA.hist.lastIndexOf(x); if (i < b) { b = i; best = x; } } return best;
}
function subtitle(t, sec) { const el = $('sub'); el.textContent = t; el.className = 'show'; clearTimeout(say.t); say.t = setTimeout(() => { if (S.tut && S.tut.text) el.textContent = S.tut.text; else el.className = ''; }, sec * 1000); }
function castStart(L) {
  let v = L.o.v || VO.main; if (L.o.side) { const s = VO.side.filter(x => VO.P[x + '_s']); if (s.length) v = s[L.o.who != null ? L.o.who % s.length : CA.who++ % s.length]; else if (VO.P[VO.main + '_g']) return false; }
  const key = castPick(L, v); if (!key) return false; const c = voFind(v, key), txt = L.o.txt || VTXT[key], dur = c ? c.c[2] / 1000 : 0.45 + txt.length * 0.17;
  let h = null; if (c && SET.voice && !muted && (!MANUAL || params.has('vo'))) h = voice.play(v + key, () => c.P.b.slice(c.P.o + c.c[0], c.P.o + c.c[0] + c.c[1]));
  CA.cur = { L, key, v, t0: CA.t, end: CA.t + dur, h, pri: L.pri }; CA.hist.push(key); if (CA.hist.length > 60) CA.hist.shift(); if (!CA.duck) { CA.duck = 1; voice.duck(true); }
  subtitle(txt, dur + 0.5); (window.__log = window.__log || []).push(`${S.gameT.toFixed(1)} [${v}] ${txt}`); if (window.__cast) window.__cast.push([CA.t, v, key, dur]);
  if (!c && VO.fail > 8 && !VO.P[VO.main + '_g']) robot(txt); return true;
}
function castTick(dt) {
  if (S.paused) { if (CA.cur) { if (CA.cur.h) voice.stop(CA.cur.h); CA.cur = null; CA.q.length = 0; } return; }
  CA.t += S.slowmo > 0 && !MANUAL ? dt / 0.4 : dt;   // 慢動作時語音照正常速度播
  const Q = CA.q; for (let i = Q.length - 1; i >= 0; i--) if (CA.t - Q[i].t0 > Q[i].ttl) Q.splice(i, 1);
  const c = CA.cur; let n = null; for (const L of Q) if (!n || L.pri > n.pri) n = L;
  if (c) {
    const left = c.end - CA.t, done = left <= (c.L.o.then ? 0.1 : 0);
    if (done) { CA.cur = null; CA.free = CA.t; for (const [l, o] of c.L.o.then || []) cast(l, o); return; }
    if (n && n.pri > c.pri && left > 0.28) { if (c.h) voice.stop(c.h); CA.cur = null; CA.free = CA.t - 9; if (window.__cast) window.__cast[window.__cast.length - 1][3] = CA.t - c.t0; } else return;
  }
  if (CA.duck && !CA.cur && !Q.length && CA.t - CA.free > 0.35) { CA.duck = 0; voice.duck(false); }
  if (!n) return; const idle = CA.t - CA.free; if (idle < (n.pri <= 1 ? 0.8 : n.pri === 2 ? 0.35 : 0) || (n.pri <= 2 && CA.t - n.t0 < 0.1)) return;
  Q.splice(Q.indexOf(n), 1); castStart(n);
}
const SIDE = (list, pr, o) => [list, { side: true, pr, pri: 3, ttl: 0.5, ...o }];

// ---------- 什麼時候講什麼 ----------
// 重要程度：1 傳導球權、2 招式與比數、3 出手與接話、4 籃板犯規、5 沒進與抄截、6 得分與火鍋、7 節次與勝負
const PB = { hot: {}, p10: {}, fillT: 0, drive: 0, tight: 0, last10: false, close: 0, ten: 0, run: 0, ball: null, shot: null, sc: false, ibn: 0, tut: 0 };
function pbpReset() { castReset(); PB.hot = {}; PB.p10 = {}; PB.fillT = CA.t + 6; PB.last10 = false; PB.ten = PB.run = PB.close = -99; PB.shot = null; PB.ibn = 0; PB.sc = false; }
function pbpShotUp(p, three) { // 起跳就先喊人，球進或沒進再接下一句
  cast(three ? ['up3:p'] : ['up2:p', 'pull'], { p, pri: 3, ttl: 0.22, pr: three ? 0.85 : 0.62 });
}
function pbpScore(team, p, pts, sh, andOne, passer) {
  PB.shot = null; if (S.phase === 'ft') return; const k = sh ? sh.kind : 'jump', oth = 1 - team, d1 = S.score[team] - S.score[oth], d0 = d1 - pts, late = S.quarter >= 4 && S.clock < 1.5 && d0 <= 0 && d1 > 0; let L, side = null, spr = 0.3, x = false;
  const far = p && sh && pts === 3 && hyp((p.shotX ?? p.pos.x) - basketX(team), p.shotZ ?? p.pos.z) > 8.6;
  if (p) PB.hot[p.name] = (PB.hot[p.name] || 0) + 1;
  if (late) { L = ['win3']; side = ['wow']; spr = 1; x = true; } else if (sh && sh.buzzer) { L = ['buzz']; side = ['wow']; spr = 0.9; x = true; } else if (andOne) { L = ['and1']; side = ['ka', 'wow']; spr = 0.6; x = true; }
  else if (pts === 3) { L = far ? ['deep', 'in3:p', 'in3b:p'] : ['in3:p', 'in3b:p', 'in3']; side = ['k3', 'k3', 'wow']; spr = 0.42; x = true; }
  else if (k === 'dunk') { L = null; }
  else if (k === 'layup') { L = p && p.reverse ? ['rev'] : p && p.act && p.act.name === 'gl2' ? ['euro'] : p && p.clutched ? ['clu'] : sh && sh.cd != null && sh.cd < 0.75 ? ['tough', 'lay:p'] : ['lay:p', 'lay:p', 'lay']; side = ['kl']; spr = 0.22; }
  else if (k === 'hook') L = ['hook']; else L = p && p.fade ? ['fade'] : sh && sh.float ? ['float'] : p && p.openT > 0 ? ['step', 'in2:p'] : ['in2:p', 'in2:p', 'in2'];
  const st = pbpStatus(team, d0, d1), hot = p && PB.hot[p.name] >= 3 && p.st.pts >= 9;
  const then = []; if (hot && Math.random() < 0.75) { then.push(SIDE(['hot:p'], 1, { p, cd: 45, cdk: 'hot' })); PB.hot[p.name] = 0; } else if (side) then.push(SIDE(side, spr)); else if (passer) then.push(SIDE(['kp'], 0.25)); if (st) then.push([st, { team, pri: 2, ttl: 4.5 }]);
  if (L) cast(L, { p, team, pri: x ? 6 : 5.5, ttl: 1.3, then }); else for (const [l, o] of then) if (!o.side) cast(l, { ...o, ttl: 6 });
}
// 比數變化：追平、超前、拉開、追近
function pbpStatus(team, d0, d1) {
  const g = S.gameT; if (d1 === 0) return ['tie']; if (d0 < 0 && d1 > 0) return ['lead_t']; if (d0 === 0 && d1 > 0 && S.score[1 - team] > 0 && Math.random() < 0.6) return ['lead_t'];
  if (d1 >= 10 && d0 < 10 && g - PB.ten > 90) { PB.ten = g; return ['ten_t']; } if (S.run[team] >= 8 && g - PB.run > 60) { PB.run = g; return ['run_t']; }
  if (S.clutch && d1 < 0 && d1 >= -3 && g - PB.close > 40) { PB.close = g; return ['close']; } if (d0 <= -8 && d1 >= -6 && g - PB.close > 60) { PB.close = g; return ['back']; } return null;
}
function pbpDunk(p, made, oop) {
  PB.shot = null; if (!made) { cast(['dmiss'], { pri: 5, ttl: 0.8 }); return; } const st = p.dunk && VVAR['d_' + p.dunk.style] ? 'd_' + p.dunk.style : null;
  cast(oop ? ['oop'] : st ? [st, st, 'dunk:p'] : ['dunk:p'], { p, pri: 6, ttl: 0.8, then: [SIDE(['kd', 'wow'], 0.8, { ttl: 1 })] });
}
function pbpBlock(q) { PB.shot = null; cast(['blk:p', 'blk:p', 'blk'], { p: q, pri: 6, ttl: 0.6, then: [SIDE(['kb', 'wow'], 0.55)] }); }
function pbpSteal(q, pass) { cast(pass ? ['int', 'stl:p'] : ['stl:p', 'stl:p', 'stl'], { p: q, pri: 5, ttl: 0.7, then: [SIDE(['ks'], 0.35)] }); }
function pbpRebound(p, off) { if (PB.shot) pbpMiss(); if (off) cast(['oreb:p', 'oreb:p', 'oreb'], { p, pri: 4, ttl: 1.3, pr: 0.9, then: [SIDE(['ko'], 0.25)] }); else cast(['reb:p', 'reb:p', 'reb'], { p, pri: 4, ttl: 1.3, pr: 0.7 }); }
function pbpFoul(def, kind, bonus) {
  const n = def.st.pf, type = { shoot: ['fshot'], charge: ['foff'], reach: ['freach'], loose: ['floose'], block: ['fblock'] }[kind] || ['freach'], then = n >= 6 ? [[['f6'], { pri: 4, ttl: 2 }]] : [[['foul:p'], { p: def, pri: 4.5, ttl: 1, pr: 0.7 }], n === 5 ? [['f5'], { pri: 3, ttl: 3 }] : bonus ? [['bonus'], { pri: 3, ttl: 3 }] : SIDE(['kf'], 0.35, { ttl: 2.6, cd: 20 })];
  cast(type, { pri: kind === 'shoot' && ball.state === 'shot' ? 4 : 5, ttl: 1.2, then });
}
function pbpViolation(t) {
  const k = /24/.test(t) ? 'v24' : /8 秒/.test(t) ? 'v8' : /回場/.test(t) ? 'vback' : /背身/.test(t) ? 'v5p' : /3 秒/.test(t) ? 'v3' : /5 秒/.test(t) ? 'v5' : /罰球/.test(t) ? 'vft' : 'vtrav';
  cast([k], { pri: 5, ttl: 1.2, then: [SIDE(['kt'], 0.35, { cd: 30 }), [['ball_t'], { team: 1 - Math.max(0, S.poss), pri: 2, ttl: 1.6, pr: 0.5 }]] });
}
const MOVE_SAY = { xover: 'cross', dbl: 'cross', cross: 'legs', behind: 'behind', spin: 'spin', hesi: 'hesi', stepback: 'stepb' };
function pbpMove(p, kind) { const k = MOVE_SAY[kind]; if (k) cast([k], { pri: 2, ttl: 0.3, pr: kind === 'hesi' ? 0.2 : 0.36, cd: 7, cdk: 'mv' }); }
function pbpCatch(p, d) { // 傳球接到：偶爾報名字，空檔時喊空檔
  if (d > 2.4 && isThreeSpot(p.pos.x, p.pos.z, p.team) && S.fc) { cast(['open3'], { pri: 2, ttl: 0.2, pr: 0.35, cd: 12 }); return; }
  cast(Math.random() < 0.72 ? ['to:p'] : ['swing'], { p, pri: 1, ttl: 0.2, pr: S.fc ? 0.36 : 0.12, cd: 3.2, cdk: 'to' });
}
function pbpMiss() { // 沒進（籃外空心另外喊）
  const q = PB.shot, p = q.shooter; q.said = true; PB.shot = null; PB.hot[p.name] = 0;
  if (q.kind === 'ft') cast(['ftout'], { pri: 5, ttl: 0.6, pr: 0.9 }); else cast([q.kind === 'jump' && !ball.rimTouched && ball.boardT < -0.8 ? 'air' : 'miss'], { pri: 5, ttl: 0.5, pr: 0.85, then: [SIDE(['km'], 0.12, { cd: 25 })] });
}
// 冷場：多半由旁邊的搭檔依照場上狀況分析一句，主播偶爾接話；有人得分破十也會提
function pbpFill(h, u) {
  if ((PB.fillT || 0) > CA.t) return; PB.fillT = CA.t + rand(3.4, 5.5); const m = Math.abs(S.score[0] - S.score[1]), tot = S.score[0] + S.score[1], sd = VO.side.some(v => VO.P[v + '_s']) || !VO.P[VO.main + '_g'], k = [];
  if (h.st.pts >= 10 && !PB.p10[h.name]) { PB.p10[h.name] = 1; cast(['pt10:p'], { p: h, pri: 1, ttl: 0.4, then: [SIDE(['k3', 'kr'], 0.7, { pri: 2 })] }); return; }
  if (Math.random() < (sd ? 0.24 : 0.5)) { cast(u > 5 ? ['look', 'swing'] : ['fill'], { pri: 1, ttl: 0.4, cd: 9, cdk: 'look' }); return; }
  if (tot >= 24 && m <= 4) k.push('kg'); if (m >= 12) k.push('ku'); if (S.quarter >= 3) k.push('ke'); if (Math.max(...S.run) >= 7) k.push('kn'); k.push('kz', 'kz', 'kz'); if (Math.random() < 0.3) k.push('fill');
  cast(k, { pri: 1, ttl: 0.4, side: sd, then: sd ? [[['kr'], { pri: 2, ttl: 0.8, pr: 0.35 }]] : [] });
}
// 每格檢查：過半場、切入、最後幾秒、貼身防守、冷場時補一句
function pbpTick(dt) {
  castTick(dt); const live = S.phase === 'live'; if (S.paused || !(live || S.phase === 'ft')) { PB.tight = 0; PB.shot = null; return; }
  const sh = ball.shot; if (sh && sh !== PB.shot && ball.state === 'shot' && !ball.missed && sh.kind !== 'dunk' && !sh.said) PB.shot = sh; // 記住這一球，看它進不進
  if (PB.shot && ball.pos.y < RIM_H - 0.22 && (ball.vel.y < 0 || ball.state === 'held') && (ball.missed || ball.state !== 'shot')) {
    pbpMiss(); }
  if (!live) return; const h = ball.holder;
  if (S.quarter >= 4 && !PB.last10 && S.clock < 10.6 && S.clock > 7 && Math.abs(S.score[0] - S.score[1]) <= 6) { PB.last10 = true; cast(['last10'], { pri: 4, ttl: 1.5 }); }
  if (S.shotClock < 5.3 && S.shotClock > 4.4 && S.clock > 7 && ball.state === 'held') { if (!PB.sc) { PB.sc = true; cast(['sc5'], { pri: 3, ttl: 0.5, pr: 0.8 }); } } else if (S.shotClock > 8) PB.sc = false;
  if (!h) return; const s = S.attack[h.team], v = speedOf(h), d = distB(h), u = h.pos.x * s;
  if (h !== PB.ball) { PB.ball = h; PB.tight = 0; PB.pu = u; }
  if (h.drib && PB.pu < 0 && u >= 0) { const back = opp(h).filter(q => q.pos.x * s > u + 0.5).length; if (v > 4.6 && back <= 1) cast(['fast'], { pri: 2, ttl: 0.4, pr: 0.8, cd: 14 }); else cast(['half:p', 'bring:p', 'bring:p'], { p: h, pri: 1, ttl: 0.6, pr: 0.5, cd: 9, cdk: 'br' }); } PB.pu = u;
  if (h.drib && !h.post && !h.action && u > 3 && d < 7.4 && d > 2.6 && v > 3.7 && ((basketX(h.team) - h.pos.x) * h.vel.x - h.pos.z * h.vel.z) / Math.max(0.1, d * v) > 0.8) cast(['drive:p'], { p: h, pri: 2, ttl: 0.3, pr: 0.5, cd: 7, cdk: 'dr' });
  if (h.post && !h._ps) { h._ps = 1; cast(['post'], { pri: 2, ttl: 0.8, pr: 0.6, cd: 14 }); } else if (!h.post) h._ps = 0;
  PB.tight = nearestOpp(h)[1] < 0.95 && S.fc ? PB.tight + dt : 0; if (PB.tight > 2) { PB.tight = -6; cast(['tight'], { pri: 1, ttl: 0.5, pr: 0.6, cd: 25 }); }
  if (!CA.cur && !CA.q.length && CA.t - CA.free > 2.2 && ball.state === 'held' && S.shotClock > 7 && !S.clutch) pbpFill(h, u);
}
