// ================= 轉播台：三個人同一場一起播 —— A 主播明峰、C 來賓阿翔（退役球員）、D 球評雅琪 =================
// 主播負責播球；來賓跟主播一來一往聊天（talk），出手、得分、犯規時主播直接插進來喊，兩位來賓跟著叫（yell），喊完再把話接回去。
// 語音檔在背景慢慢載，還沒載到就先只出字幕。
// cast(['in3:p', 'in3b:p', 'in3'], { p, pri, ttl, then }) 從幾種說法裡挑一句：「:p」＝喊球員名字、「_t」＝喊隊名、其餘＝一般台詞（挑最近沒講過的）
import VT from './voice.json';
import {watchMove,readMoveCall,moveCurrent} from './move-call.js';
import { voice } from './audio.js';
const CREW = { A: ['明峰', '#ffd34d', 0], C: ['阿翔', '#86d8ff', -0.34], D: ['雅琪', '#ffabcb', 0.34] }, VTXT = {}, VVAR = {}, PID = {}, TD = VT.talk || { D: [], B: {}, Y: {}, W: {}, U: [] };
VT.s ||= VT.n;   // 聊天時叫的名字（冠廷、子恆…）
VT.n.forEach((x, i) => { PID[x] = i; for (const k in VT.N) VTXT[k + ':' + i] = VT.N[k].replace('{n}', VT.s[i]); for (const k in TD.W) VTXT[k + ':' + i] = TD.W[k][1].replace('{n}', VT.s[i]); });
for (const k in VT.T) VT.t.forEach((x, i) => { VTXT[k + '_t' + i] = VT.T[k].replace('{t}', x); });
TD.U.forEach((y, k) => VT.t.forEach((x, i) => { VTXT[`up${k + 1}_t${i}`] = y.replace('{t}', x); }));
for (const k in VT.G) VVAR[k] = VT.G[k].map((x, i) => { VTXT[k + '.' + i] = x; return k + '.' + i; });
// Keep original audio IDs when selecting contact finishes.
VVAR.in3Contact=VVAR.in3.filter(id=>!VTXT[id].includes('空心'));
const TALKS = {}; for (const [id, ctx, ts] of TD.D) (TALKS[ctx] = TALKS[ctx] || []).push({ id, ctx, t: ts.map(([v, ov, x], i) => { const k = `T${id}.${i}`; VTXT[k] = x; return [v, ov, k]; }) });
for (const k in TD.K || {}) for (const v in TD.K[k]) TD.K[k][v].forEach((t, i) => { VTXT[`Tk_${k}.${i}`] = VTXT[`Tk_${k}.${i}`] || {}; VTXT[`Tk_${k}.${i}`][v] = t; });
const vtx = (v, k) => { const t = VTXT[k]; return t && typeof t === 'object' ? t[v] || '' : t || ''; };
const VO = { main: 'A', side: ['C', 'D'], P: {}, want: [], busy: false, fail: 0, any: false };
// 語音包：X_g＝播球、X_s＝短評、X_n＝喊名字、X_d＝對話（球賽中）、X_e＝對話（節間、暫停、介紹球員）、X_w＝來賓喊名字與比數；A_t＝教學
// 台北、高雄以外的球隊（X_c2＝新竹…）：喊名字、隊名、介紹球員，那一隊上場才下載；換掉的隊伍從記憶體清掉
function clubVo() { for (const f in VO.P) { const c = f.match(/_c(\d+)$/); if (c && !S.clubs.includes(+c[1])) delete VO.P[f]; } VO.want = VO.want.filter(f => !/_c\d+$/.test(f)); return S.clubs.filter(c => c > 1).flatMap(c => ['A_c' + c, 'C_c' + c, 'D_c' + c]); }
async function voLoad(...fs) {
  for (const f of fs) if (!VO.P[f] && !VO.want.includes(f) && VT.f && VT.f.includes(f)) VO.want.push(f);
  if (VO.busy || !SET.voice || (MANUAL && !params.has('vo'))) return; VO.busy = true;
  while (VO.want.length) {
    const f = VO.want[0], u = `vo${f}.bin`;
    try { const r = await fetch('assets/' + u + (__VER__[u] ? '?v=' + __VER__[u] : '')); if (!r.ok) throw new Error(u); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true); VO.P[f] = { ix: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), b, o: 4 + n }; VO.any = true; VO.want = VO.want.filter(x => x !== f); }
    catch (e) { if (++VO.fail > 8) { VO.want.length = 0; break; } VO.want.push(...VO.want.splice(VO.want.indexOf(f) < 0 ? VO.want.length : VO.want.indexOf(f), 1)); await new Promise(q => setTimeout(q, 2500)); }
  }
  VO.busy = false;
}
function voFind(v, key) { for (const s of ['l', 'g', 's', 'd', 'n', 'e', 'w', 'u', 't', 'c' + S.clubs[0], 'c' + S.clubs[1]]) { const P = VO.P[v + '_' + s]; if (P && P.ix[key]) return { P, c: P.ix[key] }; } return null; }
async function sndLoad() { // 現場音效（真人觀眾、拍球、球鞋、喇叭）
  if (MANUAL && !params.has('vo')) return; const u = 'snd.bin';
  for (let k = 0; k < 5; k++) { try { const r = await fetch('assets/' + u + (__VER__[u] ? '?v=' + __VER__[u] : '')); if (r.ok) { loadSounds(await r.arrayBuffer()); return; } } catch (e) { } await new Promise(q => setTimeout(q, 2500)); }
}
// 誰坐在轉播台：平常三個人一起，設定可以改成只有主播
function booth(solo) { VO.side = solo || SET.caster === 'A' ? [] : ['C', 'D']; voLoad('A_l', 'A_g', 'C_l', 'D_l', ...clubVo(), 'A_u', 'A_s', 'C_s', 'D_s', 'A_d', 'C_d', 'D_d', 'A_n', 'A_e', 'C_e', 'D_e', 'A_w', 'C_w', 'D_w'); }

const CA = { t: 0, cur: null, q: [], fx: [], free: 0, hist: [], who: 0, cd: {}, duck: 0 };
// ---------- 開口、閉嘴（每個人一條聲道，可以疊在一起） ----------
const SP = { A: null, C: null, D: null }, speaking = v => SP[v] && SP[v].end > CA.t ? SP[v] : null, anyone = () => speaking('A') || speaking('C') || speaking('D');
const later = (s, fn) => CA.fx.push([CA.t + s, fn]);
const clipDur = (v, k) => { const c = voFind(v, k); return c ? c.c[2] / 1000 : 0.4 + vtx(v, k).length * 0.165; };
function subtitle(v, t, sec) { const el = $('sub'), c = CREW[v]; el.textContent = t; if (c && VO.side.length) { const b = document.createElement('b'); b.textContent = c[0]; b.style.color = c[1]; el.prepend(b); } el.className = 'show'; clearTimeout(say.t); say.t = setTimeout(() => { if (S.tut && S.tut.text) el.textContent = S.tut.text; else el.className = ''; }, sec * 1000); }
function hush(v, t = 0.07) { const s = SP[v]; if (s && s.h && s.end > CA.t) voice.stop(s.h, t); SP[v] = null; }
// 被打斷時自然收口：在接下來 hi 秒內找說話的停頓（音量最小的地方）收住；duck＝先壓低到幾成（別人疊上來講）。回傳還要幾秒才安靜
function soften(v, hi = 0.9, duck = 0.5) {
  const s = speaking(v); if (!s) { SP[v] = null; return 0; } if (s.ks) { let i = 0; while (i + 1 < s.ks.length && s.t0 + s.B[i + 1] <= CA.t) i++; s.end = Math.min(s.end, s.t0 + s.B[i] + s.D[i]); } const left = s.end - CA.t; if (left < 0.22) return left; const E = s.h && s.h.env, i0 = Math.round((CA.t - s.t0) * 40); let cut = Math.min(left, hi * 0.6), b = 1e9;
  if (E) { const n = Math.min(Math.round(hi * 40), E.length - i0 - 1); for (let i = 3; i <= n; i++) { const e = ((E[i0 + i - 1] || 0) + 2 * (E[i0 + i] || 0) + (E[i0 + i + 1] || 0)) / 4, c = e + i / n * 0.12; if (c < b) { b = c; cut = i / 40; } if (e < 0.05) break; } }
  if (s.h) voice.fade(s.h, duck, cut); s.end = CA.t + cut; s.off = true; if (window.__cast) window.__cast.push([CA.t, v, '~~', cut, '（收口）']); return cut;
}
const linkKey = (k, v) => { const L = ((TD.K && TD.K[k] || {})[v] || []).map((t, i) => `Tk_${k}.${i}`).filter(x => (voFind(v, x) || !VO.any) && x !== linkKey[k + v]); if (!L.length) return null; return linkKey[k + v] = pick(L); };
// 接下來大概有幾秒比較平靜、可以聊天：快出手、快攻、球在空中時先不開口，才不會講到一半一直被切斷
function lull() {
  const ph = S.phase; if (ph !== 'live') return ph === 'dead' ? (S.next && S.next.live ? 5 : 8) : ph === 'ft' ? 3.6 : ph === 'inbound' ? 5.5 : 30; if (!['held', 'pass'].includes(ball.state)) return 0; const h = ball.holder, o = h || (ball.pass && ball.pass.to); if (!o) return 0; const d = distB(o), bx = basketX(o.team), tv = o.vel.x * Math.sign(bx - o.pos.x);
  if (!S.fc) return tv > 5 && opp(o).filter(q => Math.abs(q.pos.x - bx) < Math.abs(o.pos.x - bx)).length < 3 ? 0.8 : 6; if (S.shotClock < 7) return 0.5; if (o.post || (h && h.drib && speedOf(h) > 2.8 && d < 8)) return 0.3; return clamp((S.shotClock - 8) * 0.42, 0.8, 5.5) * (d < 4.5 ? 0.4 : 1);
}
function utter(v, key, o = {}) { if (typeof lvUse === 'function') lvUse(key); linkEvent('say', [v, key, o.txt || null]);
  const c = voFind(v, key), txt = o.txt || vtx(v, key), dur = clipDur(v, key); hush(v, 0.05); let h = null; if (c && SET.voice && !muted && (!MANUAL || params.has('vo'))) h = voice.play(v + key, () => c.P.b.slice(c.P.o + c.c[0], c.P.o + c.c[0] + c.c[1]), o.gain || 1, CREW[v][2]);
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
  for (const k of L.list) { const ks = k.endsWith(':p') ? (L.o.p && PID[L.o.p.name] != null ? [k.slice(0, -1) + PID[L.o.p.name]] : []) : k.endsWith('_t') ? [k + S.clubs[L.o.team || 0]] : VVAR[k] || (VTXT[k] || k.startsWith('tut') ? [k] : []), ok = VO.any && VO.P[VO.main + '_g'] || L.o.v ? ks.filter(x => voFind(v, x)) : ks; if (ok.length) all.push(ok); }
  if (!all.length) return null; const fresh = all.map(a => a.filter(x => !CA.hist.includes(x))).filter(a => a.length); if (fresh.length) return pick(pick(fresh));
  let best = null, b = 1e9; for (const x of all.flat()) { const i = CA.hist.lastIndexOf(x); if (i < b) { b = i; best = x; } } return best;
}
function castStart(L) {
  if (L.alts) { const v = VO.main; if (L.o.ok && !L.o.ok()) return false; const ks = seqPick(L.alts, L.o, v); if (!ks) return false; for (const k of ks) if (!plainKey(k)) lvUse(k); if (ks.every(plainKey)) LV.at['~' + ks[0]] = CA.t; const dur = utterSeq(v, ks, L.o); CA.cur = { L, key: ks[0], v, t0: CA.t, end: CA.t + dur, pri: L.pri }; if (L.o.yell) yell(L.o.yell, L.o.ypr); return true; }
  let v = L.o.v || VO.main, key = null; if (L.o.side) { const W = VO.side.slice(); if (!W.length) return false; if (L.o.who == null ? CA.who++ % 2 : L.o.who) W.reverse(); for (const x of W) { if (speaking(x)) continue; key = castPick(L, x); if (key) { v = x; break; } } } else key = castPick(L, v); if (!key) return false;
  const dur = utter(v, key, { txt: L.o.txt }); CA.cur = { L, key, v, t0: CA.t, end: CA.t + dur, pri: L.pri }; CA.hist.push(key); if (CA.hist.length > 60) CA.hist.shift(); if (L.o.yell) yell(L.o.yell, L.o.ypr); if (!voFind(v, key) && VO.fail > 8 && !VO.any) robot(L.o.txt || VTXT[key]); return true;
}
// 主播在喊的同時，旁邊兩位跟著叫：yes 進球、wow 灌籃火鍋、no 沒進、up 出手
function yell(k, pr = 0.85) { let d = rand(0.12, 0.4); for (const v of Math.random() < 0.5 ? VO.side : VO.side.slice().reverse()) { const n = ((TD.Y[k] || {})[v] || []).length, ks = []; for (let i = 0; i < n; i++) if (voFind(v, `Ty_${k}.${i}`)) ks.push(`Ty_${k}.${i}`); if (!ks.length || Math.random() > pr) continue; const key = ks.length > 1 ? pick(ks.filter(x => x !== yell['l' + v])) : ks[0]; yell['l' + v] = key; later(d, () => utter(v, key, { gain: 0.62, sub: false })); d += rand(0.1, 0.45); } }
// 附和：0 嗯、對…  1 笑
const LAUGH = /哈哈/; function backch(v, laugh, full) { const L = (TD.B[v] || []).map((t, i) => [t, `Tb.${i}`]).filter(([t, k]) => LAUGH.test(t) === !!laugh && k !== backch['l' + v] && voFind(v, k)); if (!L.length || speaking(v)) return; const k = pick(L)[1]; backch['l' + v] = k; utter(v, k, full ? {} : { gain: laugh ? 0.62 : 0.5, sub: false }); }

// ---------- 三人對話 ----------
const TK = { d: null, i: 0, at: 0, end: 0, v: null, cut: 0, until: 0, pri: 0, ok: null, then: null, last: {}, seen: store.get('tkseen', []) };
const talkDur = d => d.t.reduce((s, [v, , k]) => s + clipDur(v, k) + 0.12, 0), talkable = d => VO.any && VO.P.A_g ? d.t.every(([v, , k]) => voFind(v, k)) : true;
// 起一段對話。ctx＝場合；pr 機率；max 最多幾秒；gap 同一段至少隔幾秒才能再講；ok() 變成 false 就不講了；wait 停多久才開口
function talk(ctx, o = {}) {
  if (!VO.side.length || (TK.d && (o.pri || 0) <= TK.pri && !TK.until) || (o.pr != null && Math.random() > o.pr) || $('title').classList.contains('show')) return false;
  const L = []; for (const c of [].concat(ctx)) for (const d of TALKS[c] || []) if (CA.t - (TK.last[d.id] ?? -1e9) > (o.gap ?? 600) && talkable(d) && talkOK(d) && !(o.max && talkDur(d) > o.max + (d.id[0] === 'x' ? 3.5 : 0)) && !(o.id && d.id !== o.id)) L.push(d);
  if (!L.length) return false; const old = d => TK.seen.lastIndexOf(d.id) > TK.seen.length - 45 && TK.seen.includes(d.id), x0 = L.filter(d => d.id[0] === 'x' && !old(d)), xs = Math.random() < 0.7 ? x0 : []; if (o.max && L.every(old) && Math.random() < 0.6) return false;   /* 最近幾場才聊過的，多半改講單句 */ if (xs.length) L.splice(0, L.length, ...xs); const nw = L.filter(d => !TK.seen.includes(d.id)), d = nw.length ? pick(nw) : L.sort((a, b) => TK.seen.lastIndexOf(a.id) - TK.seen.lastIndexOf(b.id))[0];
  if (TK.d) for (const v in SP) { const q = speaking(v); if (q && q.key.startsWith('T' + TK.d.id + '.')) soften(v, 0.8, 0.4); }
  TK.seen.push(d.id); if (TK.seen.length > 100) TK.seen.shift(); store.set('tkseen', TK.seen); TK.last[d.id] = CA.t; Object.assign(TK, { d, i: 0, at: CA.t + (o.wait ?? 0.12), end: 0, v: null, cut: 0, until: 0, rep: -1, pri: o.pri || 0, ok: o.ok || null, then: o.then || null, redo: 0, w0: 0, cutT: 0 }); return true;
}
function endTalk() { const f = TK.then, done = TK.d && TK.i >= TK.d.t.length; TK.d = null; TK.v = null; TK.until = 0; TK.then = null; CA.free = CA.t; if (f && done) f(); }
function cutTalk(n) { // 主播插進來：來賓聲音壓低、講到停頓才收；主播自己在聊的話也等這半句講完。沒講完的那句等一下接回去重講。回傳主播要等幾秒才開口
  const T = TK; let w = 0; for (const v of ['A', 'C', 'D']) { const s = speaking(v); if (!s || s.off || !s.key.startsWith('T' + T.d.id + '.')) continue; if (v === T.v && (CA.t - s.t0) / s.dur < 0.22 && T.rep !== T.i) { T.rep = T.i; T.i--; T.redo = 1; } const c = soften(v, v === 'A' ? (n.pri >= 6 ? 0.25 : 0.42) : 1.0, v === 'A' ? 1 : 0.45); if (v === 'A') w = c; else if (n.pri < 6 && Math.random() < 0.4) { const k = linkKey('in', v); if (k) later(c + 0.04, () => { if (!speaking(v)) utter(v, k, { gain: 0.6, sub: false }); }); } }
  const nx = T.d.t[T.i]; T.v = null; T.cutT = CA.t; T.until = CA.t + 13; if (++T.cut > 2 || !nx || /^a/.test(T.d.ctx) || (nx[1] && !T.redo) || VTXT[nx[2]].length < 6 || LAUGH.test(VTXT[nx[2]])) endTalk(); return w;
}
function talkTick() {
  const T = TK; if (!T.d) return; if (T.ok && !T.ok()) { if (!speaking(T.v || 'A') || CA.t > T.end) endTalk(); return; }
  if (T.until) { if (CA.t > T.until) { endTalk(); return; } if (CA.cur || CA.q.length || anyone() || CA.t - CA.free < 0.45 || ball.state === 'shot' || lull() < 2.2) return; T.until = 0; T.w0 = 0; T.at = CA.t + rand(0.05, 0.3); const nx = T.d.t[T.i]; if (nx && T.i > 0 && (T.redo || CA.t - T.cutT > 5) && Math.random() < 0.5) { const v = nx[0] !== 'A' && Math.random() < 0.35 ? 'A' : nx[0], k = linkKey('bk', v); if (k) T.at = CA.t + utter(v, k) + 0.05; } T.redo = 0; }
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
    // A conversation can stretch the relative TTL. A live call still
    // has to belong to this possession when the announcer starts it.
    const staleSteal=o.id==='stl' && (CA.t-t0>1.05 || S.phase!=='live' || S.poss!==o.p.team);
    if(staleSteal || CA.t-t0>ttl || (o.moveCall && (S.phase!=='live' || ball.state!=='held' ||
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
  if (T) { const mid = CA.t < TK.end - 0.12; if (n.pri < 3 || n.o.ins) { if (n.pri < 3 || mid) { talkTick(); return; } } else { const s = ['C', 'D', 'A'].map(speaking).find(x => x && !x.off && x.key.startsWith('T' + TK.d.id + '.')); if (n.pri <= 4 && s && s.end - CA.t < 0.95) return; /* 快講完了，讓他講完 */ let w = cutTalk(n); if (n.pri < 6 && /^(drive|beat|oreb)/.test(n.list[0]) && Math.random() < 0.3) { const k = linkKey('in', 'A'); if (k) { later(w, () => utter('A', k)); w += clipDur('A', k) + 0.02; } } if (w > 0.03) { n.ttl += w + 0.1; CA.hold = CA.t + w; return; } } } // 聊天中：小事不插嘴；罰球進不進在句子中間插一句；大事直接打斷
  const idle = CA.t - CA.free; if (!T && (idle < (n.alts ? (n.pri <= 1 ? 0.12 : 0) : n.pri <= 1 ? 0.8 : n.pri === 2 ? 0.35 : 0) || (!n.alts && n.pri <= 2 && CA.t - n.t0 < 0.1))) return;
  Q.splice(Q.indexOf(n), 1); if (!castStart(n)) for (const x of n.o.then || []) if (typeof x === 'function') x();
}
const SIDE = (list, pr, o) => [list, { side: true, pr, pri: 3, ttl: 0.5, ...o }], CHAT = (ctx, pr, o) => () => talk(ctx, { pr, pri: 2, ...o });
