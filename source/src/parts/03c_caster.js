// ================= 轉播台：三個人同一場一起播 —— A 主播明峰、C 來賓阿翔（退役球員）、D 球評雅琪 =================
// 主播負責播球；來賓跟主播一來一往聊天（talk），出手、得分、犯規時主播直接插進來喊，兩位來賓跟著叫（yell），喊完再把話接回去。
// 語音檔在背景慢慢載，還沒載到就先只出字幕。
// cast(['in3:p', 'in3b:p', 'in3'], { p, pri, ttl, then }) 從幾種說法裡挑一句：「:p」＝喊球員名字、「_t」＝喊隊名、其餘＝一般台詞（挑最近沒講過的）
import VT from './voice.json';
import {watchMove,readMoveCall,moveCurrent,layupReply} from './move-call.js';
import { voice } from './audio.js';
const CREW = { A: ['明峰', '#ffd34d', 0], C: ['阿翔', '#86d8ff', -0.34], D: ['雅琪', '#ffabcb', 0.34] }, VTXT = {}, VVAR = {}, PID = {}, TD = VT.talk || { D: [], B: {}, Y: {}, W: {}, U: [] };
VT.n.forEach((x, i) => { PID[x] = i; for (const k in VT.N) VTXT[k + ':' + i] = VT.N[k].replace('{n}', x); for (const k in TD.W) VTXT[k + ':' + i] = TD.W[k][1].replace('{n}', x); });
for (const k in VT.T) VT.t.forEach((x, i) => { VTXT[k + '_t' + i] = VT.T[k].replace('{t}', x); });
TD.U.forEach((y, k) => VT.t.forEach((x, i) => { VTXT[`up${k + 1}_t${i}`] = y.replace('{t}', x); }));
for (const k in VT.G) VVAR[k] = VT.G[k].map((x, i) => { VTXT[k + '.' + i] = x; return k + '.' + i; });
// Keep original audio IDs when selecting contact finishes.
VVAR.in3Contact=VVAR.in3.filter(id=>!VTXT[id].includes('空心'));
const TALKS = {}; for (const [id, ctx, ts] of TD.D) (TALKS[ctx] = TALKS[ctx] || []).push({ id, ctx, t: ts.map(([v, ov, x], i) => { const k = `T${id}.${i}`; VTXT[k] = x; return [v, ov, k]; }) });
const VO = { main: 'A', side: ['C', 'D'], P: {}, want: [], busy: false, fail: 0, any: false };
// 語音包：X_g＝播球、X_s＝短評、X_n＝喊名字、X_d＝對話（球賽中）、X_e＝對話（節間、暫停、介紹球員）、X_w＝來賓喊名字與比數；A_t＝教學
async function voLoad(...fs) {
  for (const f of fs) if (!VO.P[f] && !VO.want.includes(f) && VT.f && VT.f.includes(f)) VO.want.push(f);
  if (VO.busy || !SET.voice || (MANUAL && !params.has('vo'))) return; VO.busy = true;
  while (VO.want.length) {
    const f = VO.want[0], u = `vo${f}.bin`;
    try { const r = await fetch('assets/' + u + (__VER__[u] ? '?v=' + __VER__[u] : '')); if (!r.ok) throw new Error(u); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true); VO.P[f] = { ix: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), b, o: 4 + n }; VO.any = true; VO.want.shift(); }
    catch (e) { if (++VO.fail > 8) { VO.want.length = 0; break; } VO.want.push(VO.want.shift()); await new Promise(q => setTimeout(q, 2500)); }
  }
  VO.busy = false;
}
function voFind(v, key) { for (const s of ['g', 's', 'd', 'n', 'e', 'w', 't']) { const P = VO.P[v + '_' + s]; if (P && P.ix[key]) return { P, c: P.ix[key] }; } return null; }
async function sndLoad() { // 現場音效（真人觀眾、拍球、球鞋、喇叭）
  if (MANUAL && !params.has('vo')) return; const u = 'snd.bin';
  for (let k = 0; k < 5; k++) { try { const r = await fetch('assets/' + u + (__VER__[u] ? '?v=' + __VER__[u] : '')); if (r.ok) { loadSounds(await r.arrayBuffer()); return; } } catch (e) { } await new Promise(q => setTimeout(q, 2500)); }
}
// 誰坐在轉播台：平常三個人一起，設定可以改成只有主播
function booth(solo) { VO.side = solo || SET.caster === 'A' ? [] : ['C', 'D']; voLoad('A_g', 'A_d', 'C_d', 'D_d', 'A_s', 'C_s', 'D_s', 'A_n', 'A_e', 'C_e', 'D_e', 'A_w', 'C_w', 'D_w'); }

const CA = { t: 0, cur: null, q: [], fx: [], free: 0, hist: [], who: 0, cd: {}, duck: 0 };
// ---------- 開口、閉嘴（每個人一條聲道，可以疊在一起） ----------
const SP = { A: null, C: null, D: null }, speaking = v => SP[v] && SP[v].end > CA.t ? SP[v] : null, anyone = () => speaking('A') || speaking('C') || speaking('D');
const later = (s, fn) => CA.fx.push([CA.t + s, fn]);
const clipDur = (v, k) => { const c = voFind(v, k); return c ? c.c[2] / 1000 : 0.4 + (VTXT[k] || '').length * 0.165; };
function subtitle(v, t, sec) { const el = $('sub'), c = CREW[v]; el.textContent = t; if (c && VO.side.length) { const b = document.createElement('b'); b.textContent = c[0]; b.style.color = c[1]; el.prepend(b); } el.className = 'show'; clearTimeout(say.t); say.t = setTimeout(() => { if (S.tut && S.tut.text) el.textContent = S.tut.text; else el.className = ''; }, sec * 1000); }
function hush(v, t = 0.07) { const s = SP[v]; if (s && s.h && s.end > CA.t) voice.stop(s.h, t); SP[v] = null; }
// 被打斷時自然收口：在接下來 hi 秒內找說話的停頓（音量最小的地方）收住；duck＝先壓低到幾成（別人疊上來講）。回傳還要幾秒才安靜
function soften(v, hi = 0.9, duck = 0.5) {
  const s = speaking(v); if (!s) { SP[v] = null; return 0; } const left = s.end - CA.t; if (left < 0.22) return left; const E = s.h && s.h.env, i0 = Math.round((CA.t - s.t0) * 40); let cut = Math.min(left, hi * 0.6), b = 1e9;
  if (E) { const n = Math.min(Math.round(hi * 40), E.length - i0 - 1); for (let i = 3; i <= n; i++) { const e = ((E[i0 + i - 1] || 0) + 2 * (E[i0 + i] || 0) + (E[i0 + i + 1] || 0)) / 4, c = e + i / n * 0.12; if (c < b) { b = c; cut = i / 40; } if (e < 0.05) break; } }
  if (s.h) voice.fade(s.h, duck, cut); s.end = CA.t + cut; s.off = true; if (window.__cast) window.__cast.push([CA.t, v, '~~', cut, '（收口）']); return cut;
}
const linkKey = (k, v) => { const L = ((TD.K && TD.K[k] || {})[v] || []).map((t, i) => `Tk_${k}.${i}`).filter(x => (voFind(v, x) || !VO.any) && x !== linkKey[k + v]); if (!L.length) return null; return linkKey[k + v] = pick(L); };
// 接下來大概有幾秒比較平靜、可以聊天：快出手、快攻、球在空中時先不開口，才不會講到一半一直被切斷
function lull() {
  const ph = S.phase; if (ph !== 'live') return ph === 'dead' ? (S.next && S.next.live ? 5 : 8) : ph === 'ft' ? 3.6 : ph === 'inbound' ? 5.5 : 30; if (!['held', 'pass'].includes(ball.state)) return 0; const h = ball.holder, o = h || (ball.pass && ball.pass.to); if (!o) return 0; const d = distB(o), bx = basketX(o.team), tv = o.vel.x * Math.sign(bx - o.pos.x);
  if (!S.fc) return tv > 5 && opp(o).filter(q => Math.abs(q.pos.x - bx) < Math.abs(o.pos.x - bx)).length < 3 ? 0.8 : 6; if (S.shotClock < 7) return 0.5; if (o.post || (h && h.drib && speedOf(h) > 2.8 && d < 8)) return 0.3; return clamp((S.shotClock - 8) * 0.42, 0.8, 5.5) * (d < 4.5 ? 0.4 : 1);
}
function utter(v, key, o = {}) { linkEvent('say', [v, key, o.txt || null]);
  const c = voFind(v, key), txt = o.txt || VTXT[key] || '', dur = clipDur(v, key); hush(v, 0.05); let h = null; if (c && SET.voice && !muted && (!MANUAL || params.has('vo'))) h = voice.play(v + key, () => c.P.b.slice(c.P.o + c.c[0], c.P.o + c.c[0] + c.c[1]), o.gain || 1, CREW[v][2]);
  SP[v] = { key, h, t0: CA.t, end: CA.t + dur, dur }; if (!CA.duck) { CA.duck = 1; voice.duck(true); } if (o.sub !== false) { subtitle(v, txt, dur + 0.5); (window.__log = window.__log || []).push(`${S.gameT.toFixed(1)} [${v}] ${txt}`); } if (window.__cast) window.__cast.push([CA.t, v, key, dur, txt || '♪' + key]); return dur;
}
function castReset() { for (const v in SP) hush(v); CA.cur = null; CA.q.length = CA.fx.length = 0; CA.cd = {}; CA.free = CA.t; CA.duck = 0; CA.hold = 0; TK.d = null; TK.last = {}; voice.duck(false); }
function cast(list, o = {}) {
  if ($('title').classList.contains('show') || (o.pr != null && Math.random() > o.pr) || ((o.pri || 1) < 3 && ['timeout', 'break', 'over', 'intro', 'replay'].includes(S.phase))) return null;
  if (o.cd) { const c = o.cdk || list[0]; if ((CA.cd[c] || 0) > CA.t) return null; CA.cd[c] = CA.t + o.cd; }
  if (o.flush) CA.q.length = 0; const L = { list, o, t0: CA.t, pri: o.pri || 1, ttl: o.ttl ?? 0.6 }; CA.q.push(L); return L;
}
function castPick(L, v) {
  const all = [];
  for (const k of L.list) { const ks = k.endsWith(':p') ? (L.o.p && PID[L.o.p.name] != null ? [k.slice(0, -1) + PID[L.o.p.name]] : []) : k.endsWith('_t') ? [k + (L.o.team || 0)] : VVAR[k] || (VTXT[k] || k.startsWith('tut') ? [k] : []), ok = VO.any && VO.P[VO.main + '_g'] || L.o.v ? ks.filter(x => voFind(v, x)) : ks; if (ok.length) all.push(ok); }
  if (!all.length) return null; const fresh = all.map(a => a.filter(x => !CA.hist.includes(x))).filter(a => a.length); if (fresh.length) return pick(pick(fresh));
  let best = null, b = 1e9; for (const x of all.flat()) { const i = CA.hist.lastIndexOf(x); if (i < b) { b = i; best = x; } } return best;
}
function castStart(L) {
  let v = L.o.v || VO.main, key = null; if (L.o.side) { const W = VO.side.slice(); if (!W.length) return false; if (L.o.who == null ? CA.who++ % 2 : L.o.who) W.reverse(); for (const x of W) { if (speaking(x)) continue; key = castPick(L, x); if (key) { v = x; break; } } } else key = castPick(L, v); if (!key) return false;
  const dur = utter(v, key, { txt: L.o.txt }); CA.cur = { L, key, v, t0: CA.t, end: CA.t + dur, pri: L.pri }; CA.hist.push(key); if (CA.hist.length > 60) CA.hist.shift(); if (L.o.yell) yell(L.o.yell, L.o.ypr); if (!voFind(v, key) && VO.fail > 8 && !VO.any) robot(L.o.txt || VTXT[key]); return true;
}
// 主播在喊的同時，旁邊兩位跟著叫：yes 進球、wow 灌籃火鍋、no 沒進、up 出手
function yell(k, pr = 0.85) { let d = rand(0.12, 0.4); for (const v of Math.random() < 0.5 ? VO.side : VO.side.slice().reverse()) { const n = ((TD.Y[k] || {})[v] || []).length, ks = []; for (let i = 0; i < n; i++) if (voFind(v, `Ty_${k}.${i}`)) ks.push(`Ty_${k}.${i}`); if (!ks.length || Math.random() > pr) continue; const key = ks.length > 1 ? pick(ks.filter(x => x !== yell['l' + v])) : ks[0]; yell['l' + v] = key; later(d, () => utter(v, key, { gain: 0.62, sub: false })); d += rand(0.1, 0.45); } }
// 附和：0 嗯、對…  1 笑
const LAUGH = /哈哈/; function backch(v, laugh) { const L = (TD.B[v] || []).map((t, i) => [t, `Tb.${i}`]).filter(([t, k]) => LAUGH.test(t) === !!laugh && k !== backch['l' + v] && voFind(v, k)); if (!L.length || speaking(v)) return; const k = pick(L)[1]; backch['l' + v] = k; utter(v, k, { gain: laugh ? 0.62 : 0.5, sub: false }); }

// ---------- 三人對話 ----------
const TK = { d: null, i: 0, at: 0, end: 0, v: null, cut: 0, until: 0, pri: 0, ok: null, then: null, last: {}, seen: store.get('tkseen', []) };
const talkDur = d => d.t.reduce((s, [v, , k]) => s + clipDur(v, k) + 0.12, 0), talkable = d => VO.any && VO.P.A_g ? d.t.every(([v, , k]) => voFind(v, k)) : true;
// 起一段對話。ctx＝場合；pr 機率；max 最多幾秒；gap 同一段至少隔幾秒才能再講；ok() 變成 false 就不講了；wait 停多久才開口
function talk(ctx, o = {}) {
  if (!VO.side.length || (TK.d && (o.pri || 0) <= TK.pri && !TK.until) || (o.pr != null && Math.random() > o.pr) || $('title').classList.contains('show')) return false;
  const L = []; for (const c of [].concat(ctx)) for (const d of TALKS[c] || []) if (CA.t - (TK.last[d.id] ?? -1e9) > (o.gap ?? 200) && talkable(d) && !(o.max && talkDur(d) > o.max) && !(o.id && d.id !== o.id)) L.push(d);
  if (!L.length) return false; const nw = L.filter(d => !TK.seen.includes(d.id)), d = nw.length ? pick(nw) : L.sort((a, b) => TK.seen.lastIndexOf(a.id) - TK.seen.lastIndexOf(b.id))[0];
  if (TK.d) for (const v in SP) { const q = speaking(v); if (q && q.key.startsWith('T' + TK.d.id + '.')) soften(v, 0.8, 0.4); }
  TK.seen.push(d.id); if (TK.seen.length > 100) TK.seen.shift(); store.set('tkseen', TK.seen); TK.last[d.id] = CA.t; Object.assign(TK, { d, i: 0, at: CA.t + (o.wait ?? 0.12), end: 0, v: null, cut: 0, until: 0, rep: -1, pri: o.pri || 0, ok: o.ok || null, then: o.then || null, redo: 0, w0: 0, cutT: 0 }); return true;
}
function endTalk() { const f = TK.then, done = TK.d && TK.i >= TK.d.t.length; TK.d = null; TK.v = null; TK.until = 0; TK.then = null; CA.free = CA.t; if (f && done) f(); }
function cutTalk(n) { // 主播插進來：來賓聲音壓低、講到停頓才收；主播自己在聊的話也等這半句講完。沒講完的那句等一下接回去重講。回傳主播要等幾秒才開口
  const T = TK; let w = 0; for (const v of ['A', 'C', 'D']) { const s = speaking(v); if (!s || s.off || !s.key.startsWith('T' + T.d.id + '.')) continue; if (v === T.v && (CA.t - s.t0) / s.dur < 0.6 && T.rep !== T.i) { T.rep = T.i; T.i--; T.redo = 1; } const c = soften(v, v === 'A' ? (n.pri >= 6 ? 0.25 : 0.42) : 1.0, v === 'A' ? 1 : 0.45); if (v === 'A') w = c; else if (n.pri < 6 && Math.random() < 0.4) { const k = linkKey('in', v); if (k) later(c + 0.04, () => { if (!speaking(v)) utter(v, k, { gain: 0.6, sub: false }); }); } }
  const nx = T.d.t[T.i]; T.v = null; T.cutT = CA.t; T.until = CA.t + 13; if (++T.cut > 3 || !nx || (nx[1] && !T.redo) || VTXT[nx[2]].length < 6 || LAUGH.test(VTXT[nx[2]])) endTalk(); return w;
}
function talkTick() {
  const T = TK; if (!T.d) return; if (T.ok && !T.ok()) { if (!speaking(T.v || 'A') || CA.t > T.end) endTalk(); return; }
  if (T.until) { if (CA.t > T.until) { endTalk(); return; } if (CA.cur || CA.q.length || anyone() || CA.t - CA.free < 0.45 || ball.state === 'shot' || lull() < 2.2) return; T.until = 0; T.w0 = 0; T.at = CA.t + rand(0.05, 0.3); const nx = T.d.t[T.i]; if (nx && (T.redo || CA.t - T.cutT > 5) && Math.random() < 0.85) { const v = nx[0] !== 'A' && Math.random() < 0.35 ? 'A' : nx[0], k = linkKey('bk', v); if (k) T.at = CA.t + utter(v, k) + 0.05; } T.redo = 0; }
  if (CA.t < T.at || CA.cur) return; if (T.i >= T.d.t.length) { endTalk(); return; }
  const [v, , k] = T.d.t[T.i], s = speaking(v); if (s) { T.at = s.end + 0.06; return; } if (T.d.ctx[0] !== 'a' && clipDur(v, k) * 0.75 > lull()) { T.w0 = T.w0 || CA.t; if (CA.t - T.w0 > 11) endTalk(); else T.at = CA.t + 0.12; return; } if (T.w0 && CA.t - T.w0 > 3.5 && T.i > 0) { T.w0 = 0; const l = Math.random() < 0.6 && linkKey('bk', v); if (l) { T.at = CA.t + utter(v, l) + 0.05; return; } } T.w0 = 0; const dur = utter(v, k), nx = T.d.t[++T.i], o = ['A', 'C', 'D'].filter(x => x !== v && (!nx || x !== nx[0])); T.v = v; T.end = CA.t + dur; T.at = T.end + (nx ? nx[1] ? -Math.min(0.32, dur * 0.16) : rand(0.03, 0.24) : 0.1);
  if (LAUGH.test(VTXT[k])) { if (o.length && Math.random() < 0.7) later(rand(0.12, 0.35), () => backch(pick(o), true)); } else if (dur > 2 && o.length && Math.random() < 0.36) later(dur * rand(0.55, 0.86), () => backch(pick(o), false));
}
function castTick(dt) {
  if (S.paused) { if (CA.cur || TK.d || anyone()) { for (const v in SP) hush(v); CA.cur = null; CA.q.length = CA.fx.length = 0; TK.d = null; } return; }
  CA.t += S.slowmo > 0 && !MANUAL ? dt / 0.4 : dt;   // 慢動作時語音照正常速度播
  for (let i = CA.fx.length - 1; i >= 0; i--) if (CA.t >= CA.fx[i][0]) CA.fx.splice(i, 1)[0][1]();
  if (CA.t < (CA.hold || 0)) return;   // 等前一個人收完口
  const Q=CA.q;
  for(let i=Q.length-1;i>=0;i--){
    const {o,t0,ttl}=Q[i];
    if(CA.t-t0>ttl || (o.moveCall && (S.phase!=='live' || ball.state!=='held' ||
        !moveCurrent(o.moveCall,ball.holder))))Q.splice(i,1);
  }
  const c = CA.cur; let n = null; for (const L of Q) if (!n || L.pri > n.pri) n = L;
  if (c) {
    const left = c.end - CA.t, done = left <= (c.L.o.then ? 0.1 : 0);
    if (done) { CA.cur = null; CA.free = CA.t; for (const x of c.L.o.then || []) if (typeof x === 'function') x(); else cast(x[0], x[1]); return; }
    if (n && n.pri > c.pri && left > 0.28) { const w = soften(c.v, n.pri >= 6 ? 0.24 : 0.4, 1); CA.cur = null; CA.free = CA.t - 9; n.ttl += w; CA.hold = CA.t + w; if (window.__cast) window.__cast.push([CA.t, c.v, '--', 0, '（被打斷）']); } else return;
  }
  if (CA.duck && !anyone() && !Q.length && CA.t - CA.free > 0.35 && (!TK.d || TK.until)) { CA.duck = 0; voice.duck(false); }
  const T = TK.d && !TK.until; if (!n) { talkTick(); return; }
  if (T) { const mid = CA.t < TK.end - 0.12; if (n.pri < 3 || n.o.ins) { if (n.pri < 3 || mid) { talkTick(); return; } } else { const s = ['C', 'D', 'A'].map(speaking).find(x => x && !x.off && x.key.startsWith('T' + TK.d.id + '.')); if (n.pri <= 4 && s && s.end - CA.t < 0.95) return; /* 快講完了，讓他講完 */ let w = cutTalk(n); if (n.pri < 6 && /^(drive|fast|stl|int|oreb|shook|post)/.test(n.list[0]) && Math.random() < 0.5) { const k = linkKey('in', 'A'); if (k) { later(w, () => utter('A', k)); w += clipDur('A', k) + 0.02; } } if (w > 0.03) { n.ttl += w + 0.1; CA.hold = CA.t + w; return; } } } // 聊天中：小事不插嘴；罰球進不進在句子中間插一句；大事直接打斷
  const idle = CA.t - CA.free; if (!T && (idle < (n.pri <= 1 ? 0.8 : n.pri === 2 ? 0.35 : 0) || (n.pri <= 2 && CA.t - n.t0 < 0.1))) return;
  Q.splice(Q.indexOf(n), 1); if (!castStart(n)) for (const x of n.o.then || []) if (typeof x === 'function') x();
}
const SIDE = (list, pr, o) => [list, { side: true, pr, pri: 3, ttl: 0.5, ...o }], CHAT = (ctx, pr, o) => () => talk(ctx, { pr, pri: 2, ...o });

// ---------- 什麼時候講什麼 ----------
// 重要程度：1 傳導球權、2 招式與比數、3 出手與短評、4 籃板犯規、5 沒進與抄截、6 得分與火鍋、7 節次與勝負
const PB = { hot: {}, p10: {}, fillT: 0, drive: 0, tight: 0, last10: false, close: 0, ten: 0, run: 0, ball: null, shot: null, sc: false, ibn: 0, tut: 0, cold: 0, pf: {}, up: 0 };
const NAMED1 = (v, k, p, pr, o) => [[k + ':p'], { v, p, pr, pri: 3, ttl: 0.6, ...o }];   // 來賓喊球員名字
function pbpReset() { castReset(); resetMoveCall(); PB.hot = {}; PB.p10 = {}; PB.pf = {}; PB.fillT = CA.t + 6; PB.last10 = false; PB.ten = PB.run = PB.close = PB.up = -99; PB.shot = null; PB.ibn = PB.cold = 0; PB.sc = false; }
function pbpShotUp(p, three) { // 起跳就先喊人，球進或沒進再接下一句
  cast(three ? ['up3:p'] : ['up2:p', 'pull'], { p, pri: 3, ttl: 0.22, pr: three ? 0.85 : 0.62, yell: three && nearestOpp(p)[1] > 1.6 ? 'up' : null, ypr: 0.22 });
}
// 進球後：主播喊 → 兩位來賓跟著叫 → 接著討論剛剛那一球（或主播點名問他們）
function pbpAfter(p, ctx, pr, o = {}) { return () => { if (p && Math.random() < 0.16 && cast(['ask:p'], { p, pri: 3, ttl: 0.8, cd: 50, cdk: 'ask', then: [CHAT(ctx === 'a3' ? ['ans3', 'ans'] : ctx === 'adunk' ? ['ansd', 'ans'] : ['ans'], 1, { gap: 300 })] })) return; if (talk(ctx, { pr, pri: 2, ...o })) return; if (o.side) cast(o.side, { side: true, p, pri: 3, ttl: 0.6 }); }; }
function pbpScore(team, p, pts, sh, andOne, passer) {
  PB.shot = null; PB.cold = 0; if (S.phase === 'ft') return; const k = sh ? sh.kind : 'jump', oth = 1 - team, d1 = S.score[team] - S.score[oth], d0 = d1 - pts, late = S.quarter >= 4 && S.clock < 1.5 && d0 <= 0 && d1 > 0; let L, replyId, ctx = null, side = null, pr = 0.5, x = null;
  const far = p && sh && pts === 3 && hyp((p.shotX ?? p.pos.x) - basketX(team), p.shotZ ?? p.pos.z) > 8.6;
  if (p) PB.hot[p.name] = (PB.hot[p.name] || 0) + 1;
  if (late) { L = ['win3']; side = ['cwow:p', 'wow']; x = 'wow'; } else if (sh && sh.buzzer) { L = ['buzz']; side = ['cwow:p', 'wow']; x = 'wow'; } else if (andOne) { L = ['and1']; ctx = 'aand1'; side = ['ka', 'wow']; pr = 0.65; x = 'wow'; }
  else if (pts === 3) { L = far ? ['deep', 'in3:p', 'in3b:p'] : ['in3:p', 'in3b:p', sh?.finish==='clean'?'in3':'in3Contact']; ctx = 'a3'; side = far ? ['cwow:p'] : ['k3', 'cgo:p', 'dsm:p']; pr = 0.55; x = 'yes'; }
  else if (k === 'dunk') { L = null; }
  else if (k === 'layup') {
    const cl=p && p.clutched, euro=calledFinish(sh,'euro') && !cl && !p?.reverse;
    L=p?.reverse?['rev']:euro?['euro']:cl?['clu']:sh.cd!=null && sh.cd<.75?['tough','lay:p']:['lay:p','lay:p','lay'];
    ({ctx,side,id:replyId}=layupReply(euro,sh.cd,cl));
    pr=cl?.8:.36;
    x=cl || p?.reverse || euro?'yes':null;
  }
  else if (k === 'tip') { L = ['tipin']; side = ['ko', 'cgo:p', 'wow']; ctx = 'aoreb'; pr = 0.6; x = 'yes'; } else if (k === 'hook') L = ['hook']; else { L = p && p.fade ? ['fade'] : sh && sh.float ? ['float'] : calledFinish(sh,'stepb') ? ['step', 'in2:p'] : ['in2:p', 'in2:p', 'in2']; ctx = 'amid'; pr = 0.3; side = ['cgo:p', 'dsm:p']; }
  const st = pbpStatus(team, d0, d1), hot = p && PB.hot[p.name] >= 3 && p.st.pts >= 9, then = [];
  if (hot && Math.random() < 0.75) { then.push([['hot:p'], { p, pri: 4, ttl: 0.6, cd: 45, cdk: 'hot', yell: 'yes', ypr: 0.4, then: [Math.random() < 0.5 ? NAMED1('C', 'chot', p) : NAMED1('D', 'dhot', p)] }]); PB.hot[p.name] = 0; } else if (ctx) then.push(pbpAfter(p, ctx, pr, { id:replyId, side: Math.random() < 0.55 ? side : null })); else if (side) then.push(SIDE(side, 1, { p })); else if (passer) then.push(SIDE(['kp'], 0.25)); if (st) then.unshift([st, { team, pri: 3.5, ttl: 4.5 }]);
  if (L) cast(L, { p, team, pri: x ? 6 : 5.5, ttl: 1.3, then, yell: x, ypr: x === 'wow' ? 1 : 0.7 }); else if (st) cast(st, { team, pri: 2, ttl: 6 });
}
// 比數變化：追平、超前、拉開、追近
function pbpStatus(team, d0, d1) {
  const g = S.gameT; if (d1 === 0) return ['tie']; if (d0 < 0 && d1 > 0) return ['lead_t']; if (d0 === 0 && d1 > 0 && S.score[1 - team] > 0 && Math.random() < 0.6) return ['lead_t'];
  if (d1 >= 10 && d0 < 10 && g - PB.ten > 90) { PB.ten = g; return ['ten_t']; } if (S.run[team] >= 8 && g - PB.run > 60) { PB.run = g; return ['run_t']; }
  if (S.clutch && d1 < 0 && d1 >= -3 && g - PB.close > 40) { PB.close = g; return ['close']; } if (d0 <= -8 && d1 >= -6 && g - PB.close > 60) { PB.close = g; return ['back']; } return null;
}
function pbpDunk(p, made, oop) {
  PB.shot = null; if (!made) { cast(['dmiss'], { pri: 5, ttl: 0.8, yell: 'no' }); return; } const st = p.dunk && VVAR['d_' + p.dunk.style] ? 'd_' + p.dunk.style : null;
  const g = nearestOpp(p), post = g[0] && g[1] < 0.95 && (airborne(g[0]) || g[1] < 0.7); cast(oop ? ['oop'] : post ? ['dposter'] : st ? [st, st, 'dunk:p'] : ['dunk:p'], { p, pri: 6, ttl: 0.8, yell: 'wow', ypr: 1, then: [Math.random() < 0.3 ? NAMED1('C', 'cwow', p) : pbpAfter(p, oop ? 'aoop' : 'adunk', 0.8, { side: ['kd', 'wow'] })] });
}
function pbpBlock(q) { faceEvent('block', q, { on: ball.shot && ball.shot.shooter }); PB.shot = null; cast(['blk:p', 'blk:p', 'blk'], { p: q, pri: 6, ttl: 0.6, yell: 'wow', ypr: 0.8, then: [pbpAfter(null, 'ablk', 0.55, { side: ['kb', 'wow'] })] }); }
function pbpSteal(q, pass) { faceEvent('steal', q, { on: ball.pass ? ball.pass.from : ball.holder }); cast(pass ? ['int', 'stl:p'] : ['stl:p', 'stl:p', 'stl'], { p: q, pri: 5, ttl: 0.7, then: [pbpAfter(null, pass ? ['ato', 'astl'] : 'astl', 0.4, { side: Math.random() < 0.5 ? ['ks'] : null })] }); }
function pbpRebound(p, off) { if (PB.shot) pbpMiss(); if (off) cast(['oreb:p', 'oreb:p', 'oreb'], { p, pri: 4, ttl: 1.3, pr: 0.9, then: [pbpAfter(null, 'aoreb', 0.3, { side: Math.random() < 0.3 ? ['ko'] : null })] }); else cast(['reb:p', 'reb:p', 'reb'], { p, pri: 4, ttl: 1.3, pr: 0.7 }); }
function pbpFoul(def, kind, bonus) {
  const n = def.st.pf, type = { shoot: ['fshot'], charge: ['foff', 'chg'], reach: ['freach'], loose: ['floose'], block: ['fblock'] }[kind] || ['freach'], tk = CHAT('afoul', 0.55, { side: ['kf'] }), then = n >= 6 ? [[['f6'], { pri: 4, ttl: 2 }]] : [[['foul:p'], { p: def, pri: 4.5, ttl: 1, pr: 0.7, then: n === 5 ? [[['f5'], { pri: 3, ttl: 3, then: [CHAT('af5', 0.8)] }]] : n === 4 ? [NAMED1('D', 'dfoul', def, 0.8)] : bonus ? [[['bonus'], { pri: 3, ttl: 3 }]] : [tk] }]];
  cast(type, { pri: kind === 'shoot' && ball.state === 'shot' ? 4 : 5, ttl: 1.2, then });
}
function pbpViolation(t) {
  const k = /24/.test(t) ? 'v24' : /8 秒/.test(t) ? 'v8' : /回場/.test(t) ? 'vback' : /背身/.test(t) ? 'v5p' : /3 秒/.test(t) ? 'v3' : /5 秒/.test(t) ? 'v5' : /罰球/.test(t) ? 'vft' : 'vtrav';
  cast([k], { pri: 5, ttl: 1.2, then: [[['ball_t'], { team: 1 - Math.max(0, S.poss), pri: 3, ttl: 1.6, pr: 0.5 }], CHAT(['dead', 'ato'], 0.4)] });
}
let moveRead=null,seenLayup=null,moveFinish=null;
function resetMoveCall(){moveRead=seenLayup=moveFinish=null}
function pbpMove(p,kind){
  resetMoveCall();
  if(S.phase==='live' && ball.holder===p)
    moveRead=watchMove(p,guardOf(p),kind,basketX(p.team));
}
function calledFinish(sh,key){
  return !!sh && moveFinish?.shot===sh && moveFinish.key===key;
}
function checkMoveCall(dt){
  if(S.phase!=='live'){resetMoveCall();return}
  if(S.paused)return;
  const h=ball.state==='held'?ball.holder:null;
  // Bind step-backs and Euro steps to the shot that follows. A pump fake
  // also sets openT, and selecting a layup can still end in a jumper.
  if(moveFinish){
    const f=moveFinish;
    if(ball.state==='shot' && ball.shot?.shooter===f.p)f.shot??=ball.shot;
    else if(h!==f.p || f.shot || (f.left-=dt)<=0 ||
      (f.key==='euro' && (h.act!==f.act || h.clutched)))moveFinish=null;
  }
  if(h?.action==='layup' && h.act && h.act!==seenLayup){
    seenLayup=h.act;
    const euro=h.act.name==='gl2' || h.act.c?.j?.bs==='gl2';
    moveRead=euro?watchMove(h,guardOf(h),'euro',basketX(h.team)):null;
  }
  if(!moveRead)return;
  const moveCall=moveRead;
  let key=readMoveCall(moveCall,h,dt);
  if(key===null)return;
  moveRead=null;
  if(!key)return;
  if(key==='stepb' || key==='euro')moveFinish={key,p:h,act:h.act,left:1.1};
  if(key==='euro')return; // Only the made-basket line says the defender was beaten.
  if(key==='dream' && S.gameT>=h.wantDrop && S.gameT-h.wantDrop<1.8)key='dropm';
  const emphatic=key==='shook' || key==='dream' || key==='dropm';
  const pr=emphatic ? .55 : key==='hesi' ? .2 : .36;
  cast([key],{moveCall,pri:emphatic?3:2,ttl:.28,pr,cd:7,cdk:'mv'});
}
function pbpCatch(p, d) { // 傳球接到：偶爾報名字，空檔時喊空檔
  if (d > 2.4 && isThreeSpot(p.pos.x, p.pos.z, p.team) && S.fc) { cast(['open3'], { pri: 2, ttl: 0.2, pr: 0.35, cd: 12 }); return; }
  cast(Math.random() < 0.72 ? ['to:p'] : ['swing'], { p, pri: 1, ttl: 0.2, pr: S.fc ? 0.36 : 0.12, cd: 3.2, cdk: 'to' });
}
function pbpMiss() { // 沒進（籃外空心另外喊）
  const q = PB.shot, p = q.shooter; q.said = true; PB.shot = null; PB.hot[p.name] = 0; faceEvent(q.kind === 'ft' ? 'ft' : 'miss', p, { made: false }); if (q.kind !== 'ft') PB.cold++; const tight = q.three && Math.random() < 0.5 || S.clutch;
  if (q.kind === 'ft') cast(['ftout'], { pri: 5, ttl: 0.6, pr: 0.9, yell: 'no', ypr: 0.35, then: [CHAT('ftmiss', 0.3)] }); else cast([q.kind === 'jump' && !ball.rimTouched && ball.boardT < -0.8 ? 'air' : 'miss'], { pri: 5, ttl: 0.5, pr: 0.85, yell: tight ? 'no' : null, ypr: 0.5, then: [CHAT('amiss', 0.16)] });
}
// 半場陣地、沒什麼大事的時候：三個人聊天。依比分、時間、戰術、誰拿球挑話題；偶爾由主播報一下比數
function pbpFill(h, u) {
  if ((PB.fillT || 0) > CA.t) return; PB.fillT = CA.t + rand(1.2, 2.6); const m = Math.abs(S.score[0] - S.score[1]), ld = S.score[0] > S.score[1] ? 0 : 1, tot = S.score[0] + S.score[1], room = clamp(S.shotClock - (S.fc ? 4 : 1), 3.5, 13), k = [];
  if (h.st.pts >= 10 && !PB.p10[h.name]) { PB.p10[h.name] = 1; cast(['pt10:p'], { p: h, pri: 1, ttl: 0.4, then: [Math.random() < 0.5 ? NAMED1('C', 'chot', h) : NAMED1('D', 'dhot', h)] }); return; }
  if (m > 0 && m <= 15 && tot > 8 && CA.t - PB.up > 38 && Math.random() < 0.4) { PB.up = CA.t; cast([`up${m}_t`], { team: ld, pri: 1, ttl: 0.4, then: [CHAT(m <= 4 && tot >= 20 ? 'close' : m >= 12 ? 'lead' : 'live', 0.6, { max: room, gap: 900 })] }); return; }
  if (VO.side.length && Math.random() < 0.8) {
    const sc = S.screen[h.team]; if (sc && Math.random() < 0.6 && talk('pnr', { max: room, gap: 300 })) return; if (h.post && talk('post', { max: room, gap: 300 })) return; if (S.defense[1 - h.team] === 'zone' && Math.random() < 0.5 && talk('zone', { max: room, gap: 500 })) return;
    if (PB.cold >= 4 && talk('cold', { max: room, gap: 500 })) { PB.cold = 0; return; } if (PID[h.name] != null && Math.random() < 0.34 && talk('pl', { id: 'pl' + PID[h.name], max: room, gap: 1500 })) return;
    if (S.quarter === 1 && S.clock > S.qlen * 0.62) k.push('early', 'early'); if (tot >= 20 && m <= 4) k.push('close', 'close'); if (m >= 12) k.push('lead', 'lead'); if (S.quarter >= 4) k.push('late', 'late'); if (Math.max(...S.run) >= 7) k.push('run', 'run'); k.push('live', 'live', 'live');
    if (talk(pick(k), { max: room, gap: 900 }) || talk('live', { max: room, gap: 900 }) || talk('pl', { id: 'pl' + PID[h.name], max: room, gap: 900 })) return;
  }
  const one = []; if (tot >= 24 && m <= 4) one.push('kg'); if (m >= 12) one.push('ku'); if (S.quarter >= 3) one.push('ke'); one.push('kz', 'kz', 'fill', 'look'); PB.fillT = CA.t + rand(2.5, 4.5); cast(one, { pri: 1, ttl: 0.4, side: Math.random() < 0.7 && VO.side.length > 0, then: [[['kr'], { pri: 2, ttl: 0.8, pr: 0.35 }]] });
}
// 每格檢查：過半場、切入、最後幾秒、貼身防守、冷場時聊天
function pbpTick(dt) {
  if(S.phase!=='live')resetMoveCall();
  castTick(dt); const live = S.phase === 'live'; if (S.paused || !(live || S.phase === 'ft')) { PB.tight = 0; PB.shot = null; return; }
  const sh = ball.shot; if (sh && sh !== PB.shot && ball.state === 'shot' && !ball.missed && sh.kind !== 'dunk' && !sh.said) PB.shot = sh; // 記住這一球，看它進不進
  if (PB.shot && ball.pos.y < RIM_H - 0.22 && (ball.vel.y < 0 || ball.state === 'held') && (ball.missed || ball.state !== 'shot')) {
    pbpMiss(); }
  if (!live) return; const h = ball.holder;
  if (S.quarter >= 4 && !PB.last10 && S.clock < 10.6 && S.clock > 7 && Math.abs(S.score[0] - S.score[1]) <= 6) { PB.last10 = true; cast(['last10'], { pri: 4, ttl: 1.5 }); }
  if (S.shotClock < 5.3 && S.shotClock > 4.4 && S.clock > 7 && ball.state === 'held') { if (!PB.sc) { PB.sc = true; cast(['sc5'], { pri: 3, ttl: 0.5, pr: 0.8 }); } } else if (S.shotClock > 8) PB.sc = false;
  if (!h) return; const s = S.attack[h.team], v = speedOf(h), d = distB(h), u = h.pos.x * s;
  if (h !== PB.ball) { PB.ball = h; PB.tight = 0; PB.pu = u; }
  if (h.drib && PB.pu < 0 && u >= 0) { const back = opp(h).filter(q => q.pos.x * s > u + 0.5).length; if (v > 4.6 && back <= 1) cast(['fast'], { pri: 3, ttl: 0.4, pr: 0.8, cd: 14 }); else cast(['half:p', 'bring:p', 'bring:p'], { p: h, pri: 1, ttl: 0.6, pr: 0.5, cd: 9, cdk: 'br' }); } PB.pu = u;
  if (h.drib && !h.post && !h.action && u > 3 && d < 7.4 && d > 2.6 && v > 3.7 && ((basketX(h.team) - h.pos.x) * h.vel.x - h.pos.z * h.vel.z) / Math.max(0.1, d * v) > 0.8) cast(['drive:p'], { p: h, pri: 2, ttl: 0.3, pr: 0.5, cd: 7, cdk: 'dr' });
  if (h.post && !h._ps) { h._ps = 1; cast(['post'], { pri: 2, ttl: 0.8, pr: 0.6, cd: 14 }); } else if (!h.post) h._ps = 0;
  PB.tight = nearestOpp(h)[1] < 0.95 && S.fc ? PB.tight + dt : 0; if (PB.tight > 2) { PB.tight = -6; cast(['tight'], { pri: 1, ttl: 0.5, pr: 0.6, cd: 25 }); }
  if (!TK.d && !CA.cur && !CA.q.length && CA.t - CA.free > (VO.side.length ? 0.7 : 2.2) && ball.state === 'held' && S.shotClock > 7 && !(S.clutch && S.clock < 25)) pbpFill(h, u);
}
// 節間、暫停、賽後：完整的對話
function pbpBreak() { const q = S.quarter, w = S.score[0] > S.score[1] ? 0 : 1, over = q >= 4 && S.score[0] !== S.score[1], in_ = () => S.phase === 'break' || S.phase === 'over'; TK.d = null;
  if (!over) { cast(['e' + Math.min(q, 4)], { pri: 7, ttl: 3, yell: q >= 4 ? 'wow' : null, then: [() => talk(q === 1 ? 'q1' : q === 2 ? 'half' : q === 3 ? 'q3' : 'ot', { pri: 6, ok: in_, wait: 0.4, gap: 60 })] }); return; }
  const m = Math.abs(S.score[0] - S.score[1]), mvp = S.mvp, end = () => talk(q > 4 ? 'eot' : m <= 8 ? 'eclose' : 'ebig', { pri: 6, ok: in_, wait: 0.5, gap: 60 });
  cast(['win_t'], { team: w, pri: 7, ttl: 3, yell: 'wow', ypr: 1, then: [[['grats_t'], { team: w, pri: 6, ttl: 3, then: [() => { if (!(mvp && PID[mvp.name] != null && cast(['mvp:p'], { p: mvp, pri: 6, ttl: 2, then: [() => { if (!talk('mvp', { pri: 6, ok: in_, then: end, gap: 60 })) end(); }] }))) end(); }] }]] });
}
