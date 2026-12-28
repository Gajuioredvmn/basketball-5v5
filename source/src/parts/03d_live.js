// ================= 實況：照場上真的發生的事講 =================
// 1 事實：factsOf／LV 記下這一球「真的」怎麼發生的（接球就投還是運球拔起來、有沒有人防、補防到了沒、短了還是長了……）
// 2 主播：動作、名字、數字各是一小段錄音，照事實接起來（live）。同一段話隔很久才會再用；沒有新鮮的講法、又不是大事，就不講，讓現場的聲音出來
// 3 來賓：每一句短評前面都寫著要符合哪些事實（voice.json 的 live.F），全部符合才講，而且一場只講一次
// 重要程度：1 傳導、2 切入與招式、3 出手、4 籃板犯規、5 沒進與抄截、6 得分與火鍋、7 節次與勝負
const LVT = VT.live || { Q: {}, QT: {}, F: [] }, PB = { hot: {}, shot: null, sc: false, ibn: 0, last10: false, ball: null };
for (const k in LVT.Q) VVAR['q' + k] = LVT.Q[k].map((x, i) => { VTXT[`q${k}.${i}`] = x; return `q${k}.${i}`; });
for (const k in LVT.QT) VT.t.forEach((x, i) => { VTXT[`${k}_t${i}`] = LVT.QT[k].replace('{t}', x); });
VT.n.forEach((x, i) => { VTXT['n:' + i] = x + '，'; VTXT['nb:' + i] = x + '。'; VTXT['nm:' + i] = x + '！'; VTXT['nx:' + i] = x + '！！'; });
for (let k = 0; k <= 120; k++) VTXT['d:' + k] = String(k);
LVT.F.forEach(([, , t], i) => { VTXT['F' + i] = t; });
// 以前錄的來賓短評也照事實用：[誰（空的＝兩位都有錄）, 事實, 代號]
const OLDF = [['', 'in three n3', 'k3.0'], ['', 'in three open', 'k3.1'], ['', 'in three cs', 'k3.2'], ['', 'in dunk', 'kd.0'], ['', 'blk', 'kb.0'], ['', 'stl lane', 'ks.0'], ['', 'stl poke', 'ks.1'], ['', 'in lay beat nohelp', 'kl.0'], ['', 'in lay beat', 'kl.1'], ['', 'miss jump early tight', 'km.0'], ['', 'miss jump tight', 'km.1'], ['', 'foul reach', 'kf.0'], ['', 'foul reach', 'kf.1'], ['', 'oreb', 'ko.0'], ['', 'and1', 'ka.0'], ['', 'in dish', 'kp.0'], ['', 'ankle', 'kx.0'], ['', 'close late', 'kg.0'], ['', 'close late', 'kg.1'], ['', 'lead late', 'ku.0'], ['', 'run8', 'kn.0'], ['', 'dreb wastight', 'ky.0'], ['', 'in fb', 'kv.0'], ['', 'tired late', 'ke.0'], ['', 'patient', 'kz.0'], ['', 'close late', 'kc.0'], ['C', 'in hotp', 'chot:p'], ['D', 'in hotp', 'dhot:p'], ['D', 'in open dish', 'dsm:p'], ['C', 'in big', 'cwow:p'], ['D', 'foul f4', 'dfoul:p']];
const FL = [...LVT.F.map(([w, f, t], i) => ({ w, f: f.split(' '), k: 'F' + i })), ...OLDF.map(([w, f, k]) => ({ w, f: f.split(' '), k }))];
const MEM = store.get('vomem', {});   // 每一句最近用過幾次：跨場也輪流，不會每場都聽到同一句
const LV = { used: {}, at: {}, po: null, sf: null, ps: null, say: null, nar: 0, scoreT: 0, scoreN: 0, marks: {}, dr: null, miss: 0, run: [0, 0], swing: 0, lead: 0, ft: null, foul: {}, ms: {}, orb: null, ct: null, chat: 0 };
const lvAge = k => CA.t - (LV.at[k] ?? -1e6), lvUse = k => { LV.at[k] = CA.t; MEM[k] = (MEM[k] || 0) + 1; };
const lvSave = () => { let m = 1e9; for (const k in MEM) m = Math.min(m, MEM[k]); if (m > 3 && m < 1e9) for (const k in MEM) MEM[k] -= m; store.set('vomem', MEM); };
const hasVo = (v, k) => !VO.any || !!voFind(v, k);

// ---------- 把一句話接出來 ----------
// 一種講法是一串小段：'n'／'nm'／'nx'＝名字（平穩／拉高／大喊）、數字＝數字、'=xxx'＝以前錄的整句（可以帶 :p、_t）、其他＝VVAR['q…'] 裡挑一個最久沒用的
function slotKey(s, o, v) {
  if (typeof s === 'number') return s >= 0 && s <= 120 && hasVo(v, 'd:' + s) ? 'd:' + s : null; if (typeof s === 'object') return slotKey(s.s || 'n', { ...o, p: s.p }, v);
  if (s === 'n' || s === 'nb' || s === 'nm' || s === 'nx') { const i = o.p && PID[o.p.name]; if (i == null) return null; let k = s + ':' + i; if (!hasVo(v, k)) k = hasVo(v, 'n:' + i) ? 'n:' + i : null; return k; }
  let L; if (s[0] === '=') { const b = s.slice(1); L = b.endsWith(':p') ? (o.p && PID[o.p.name] != null ? [b.slice(0, -1) + PID[o.p.name]] : []) : b.endsWith('_t') ? [b + (o.team || 0)] : VVAR[b] || (VTXT[b] ? [b] : []); } else if (s.startsWith('t:')) L = [s.slice(2) + '_t' + (o.team || 0)]; else L = VVAR['q' + s] || [];
  L = L.filter(k => hasVo(v, k)); if (!L.length) return null; L = L.slice().sort((a, b) => (LV.at[a] ?? -1e6) - (LV.at[b] ?? -1e6) || (MEM[a] || 0) - (MEM[b] || 0)); return L[Math.floor(Math.random() * Math.random() * Math.min(L.length, 3))];
}
const plainKey = k => /^(n|nb|nm|nx|d):/.test(k);
// 從幾種講法裡挑：越久沒講過的機會越大；全部都在 o.gap 秒內講過就算了（must 除外）
function seqPick(alts, o, v) {
  const C = []; for (const a of alts) { const ks = a.map(s => slotKey(s, o, v)); if (ks.some(k => !k)) continue; let age = 1e6; for (const k of ks) if (!plainKey(k)) age = Math.min(age, lvAge(k) * (k[0] === 'q' ? 1 : 0.3)); if (ks.every(plainKey)) age = lvAge('~' + ks[0]) * 6; C.push([age, ks]); }
  if (!C.length) return null; const F = C.filter(c => c[0] > (o.gap ?? 30)); if (!F.length) return o.must ? C.sort((a, b) => b[0] - a[0])[0][1] : null; let s = 0; for (const c of F) s += c[2] = Math.min(c[0], 240) ** 1.4; let r = Math.random() * s; for (const c of F) if ((r -= c[2]) <= 0) return c[1]; return F[0][1];
}
// 主播講一句：alts＝幾種講法；ok＝開口那一刻還是不是真的
function live(alts, o = {}) {
  if ($('title').classList.contains('show') || o.pr != null && Math.random() > o.pr) return null; if (o.cd) { const c = 'cd' + o.cdk; if ((CA.cd[c] || 0) > CA.t) return null; CA.cd[c] = CA.t + o.cd; }
  const L = { list: [o.id || 'live'], alts, o, t0: CA.t, pri: o.pri || 1, ttl: o.ttl ?? 0.4 }; CA.q.push(L); return L;
}
// 連著播好幾段：由聲音卡的時鐘排好（voice.chain），前後重疊一點點，聽起來是一句話
const seqClips = (v, ks, D_, g) => { if (!SET.voice || muted || MANUAL && !params.has('vo')) return null; const L = ks.map((k, i) => { const c = voFind(v, k); return c && { id: v + k, dur: D_[i], bytes: () => c.P.b.slice(c.P.o + c.c[0], c.P.o + c.c[0] + c.c[1]) }; }); return L.every(x => x) ? voice.chain(L, g, CREW[v][2], 0.05) : null; };
function utterSeq(v, ks, o = {}) {
  linkEvent('seq', [v, ks.join('+')]); const D_ = ks.map(k => clipDur(v, k)), J = 0.05, B = []; let t = 0; for (const d of D_) { B.push(t); t += d - J; } const dur = t + J; hush(v, 0.05);
  const txt = ks.map((k, i) => (/^n:/.test(k) && !ks[i + 1] ? (VTXT[k] || '').replace('，', '。') : /^d:/.test(ks[i + 1] || '') ? (VTXT[k] || '').replace(/。$/, '，') : VTXT[k] || '') + (k.startsWith('d:') && ks[i + 1] && /^(up|q(even|now))/.test(ks[i + 1]) ? '，' : k.startsWith('d:') && !ks[i + 1] ? '。' : '')).join('');
  SP[v] = { key: ks[0], ks, D: D_, B, txt, t0: CA.t, end: CA.t + dur, dur, h: seqClips(v, ks, D_, o.gain || 1) }; if (!CA.duck) { CA.duck = 1; voice.duck(true); }
  if (o.sub !== false) { subtitle(v, txt, dur + 0.5); (window.__log = window.__log || []).push(`${S.gameT.toFixed(1)} [${v}] ${txt}`); } if (window.__cast) window.__cast.push([CA.t, v, ks.join('+'), dur, txt, o.why || '']); return dur;
}

// ---------- 事實 ----------
const rimRel = (p, q) => { const bx = basketX(p.team), d = distB(p) || 1, ux = (bx - p.pos.x) / d, uz = -p.pos.z / d, dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z; return [dx * ux + dz * uz, dx * uz - dz * ux, hyp(dx, dz)]; };   // 在我和籃框這條線上：前後、左右、距離
function regionOf(p) { const s = S.attack[p.team], u = BASKET_X - p.pos.x * s, z = Math.abs(p.pos.z), d = distB(p); if (d < 3.1) return 'low'; if (z > 6 && u < 3.4) return 'corner'; if (d > 6.4 && z < 2.6) return 'top'; if (d > 6.2 && z >= 2.6) return 'wing'; if (d > 3.8 && d < 5.9 && z < 3) return 'elbow'; return null; }
// 起手那一刻看到的一切
function factsOf(p) {
  const F = new Set(), g = guardOf(p), d = distB(p), k = p.shotKind || (p.action === 'dunk' ? 'dunk' : p.action === 'layup' ? 'layup' : 'jump'), three = k === 'jump' && isThreeSpot(p.pos.x, p.pos.z, p.team), [nd, cd] = nearestOpp(p), G = g ? rimRel(p, g) : [9, 9, 9], since = S.gameT - (p.catchT ?? -9), ps = LV.ps, dish = ps && ps.to === p && S.gameT - ps.t < 2.4 && since < 1.9 && !ps.used, helpers = opp(p).filter(q => q !== g && !downed(q)).map(q => rimRel(p, q)).filter(r => r[0] > 0 && r[0] < d + 0.6 && Math.abs(r[1]) < 1.1 && r[2] < 2.2).length;
  const drib = p.drib || S.gameT - (p.pickAt ?? -9) < 1.1; F.k = k; F.p = p; F.t = S.gameT; F.d = d; F.team = p.team; F.three = three;
  if (k === 'jump') { F.add('jump'); F.add(three ? 'three' : 'mid'); if (p.fade) F.add('fade'); if (p.lastMove === 'stepback' && p.lastMoveT > 0) F.add('step'); else if (drib && since > 0.9) F.add('pull'); if (!drib && since < 1.1) F.add('cs'); if (three && d > 8.7) F.add('far'); { const r = three && regionOf(p); if (r === 'corner' || r === 'wing') F.add(r); } }
  else if (k === 'layup') { F.add(p.floater ? 'float' : 'lay'); if (p.reverse) F.add('rev'); if (p.lastMove === 'spin' && p.lastMoveT > 0) F.add('spin'); if (p.slash) F.add('slash'); if (p.act && (p.act.name === 'gl2' || p.act.c?.j?.bs === 'gl2')) F.add('euro'); } else F.add(k);   // dunk、hook、tip
  if (cd > 1.9) F.add('open'); if (cd < 1.05) F.add('tight'); F.cd = cd; if (G[0] < 0.15 && G[2] > 0.6 && (k === 'layup' || k === 'dunk')) F.add('beat'); F.add(helpers ? 'help' : 'nohelp'); if (k === 'jump') { F.delete('nohelp'); F.delete('help'); if (LV.ct && LV.ct.p === p && LV.ct.off > 3.2) F.add('help'); }   // 投籃的 help＝守他的人是跑去補別人才放空的
  if (dish) { F.add('dish'); F.from = ps.from; if (ps.cut && (k === 'layup' || k === 'dunk')) F.add('cutin'); } const T = S.trans && S.trans.team === p.team || S.back && S.back.team === p.team; if (T && LV.po && S.gameT - LV.po.t0 < 6.5 && opp(p).filter(q => distB(q, p.team) < d - 0.3 && !downed(q)).length < 3) F.add('fb');
  if (S.shotClock > 14 && !F.has('fb')) F.add('early'); if (S.shotClock < 3.6) F.add('clocklow'); if (p.sta < 0.5) F.add('tired'); if (LV.orb && LV.orb.p === p && S.gameT - LV.orb.t < 1.6) F.add('put'); if (p.st.tpm >= 2 && three) F.near3 = 1;
  return F;
}
const flightInfo = (sh, F) => { const f = sh && sh.flight, p = F.p; if (!f) return; if (f.boards) F.add('bank'); if (f.rims > 1) F.add('rimmy'); if (!f.boards && !f.rims) F.add('clean'); F.rims = f.rims; if (f.rims) { const dx = basketX(p.team) - (p.shotX ?? p.pos.x), dz = -(p.shotZ ?? p.pos.z), l = hyp(dx, dz) || 1; F.lip = (f.firstX * dx + f.firstZ * dz) / l; } };   // lip：第一次碰框在近的那一邊（-1）還是遠的那一邊（+1）
// 來賓：挑一句事實全部符合、這一場還沒講過的
function factLine(F, o = {}) {
  if (!VO.side.length || !F) return false; const L = []; for (const e of FL) { if (LV.used[e.k + (e.w || '')] || !e.f.every(x => F.has(x))) continue; const k = e.k.endsWith(':p') ? (F.p && PID[F.p.name] != null ? e.k.slice(0, -1) + PID[F.p.name] : null) : e.k; if (!k) continue; for (const v of e.w ? [e.w] : ['C', 'D']) if (VO.side.includes(v) && !speaking(v) && hasVo(v, k) && lvAge(k) > 500) L.push([e, v, k, e.f.length * 2.2 + (v !== LV.lastV ? 1 : 0) - (MEM[k] || 0) * 1.6 + Math.random() * 2.4 - (e.k.startsWith('k') ? 1.5 : 0)]); }
  if (!L.length) return false; L.sort((a, b) => b[3] - a[3]); const [e, v, k] = L[0]; if (o.max && clipDur(v, k) > o.max) return false; LV.used[e.k + (e.w || '')] = 1; lvUse(k); LV.lastV = v; const d = utterSeq(v, [k], { why: [...F].join(' ') }); CA.free = CA.t + d; LV.factT = CA.t + d;
  if (d > 1.6 && Math.random() < 0.22) { const w = ['A', 'C', 'D'].find(x => x !== v && !speaking(x) && x !== 'A'); if (w) later(d * rand(0.7, 0.95), () => backch(w, false)); } return true;
}
const later_ = (F, ttl = 7) => { LV.say = { F, t: CA.t, end: CA.t + ttl }; };   // 等場上緩下來再講剛剛那一球

// ---------- 事件 ----------
function pbpReset() { castReset(); resetMoveCall(); Object.assign(PB, { hot: {}, shot: null, sc: false, ibn: 0, last10: false, ball: null }); Object.assign(LV, { used: {}, at: {}, po: null, sf: null, ps: null, say: null, scoreT: CA.t, scoreN: 0, marks: {}, chat: CA.t, dr: null, miss: 0, swing: 0, lead: 0, ft: null, orb: null, ct: null, ms: {}, last: null, ad: CA.t + 20 }); }
const NAMED1 = (v, k, p, pr, o) => [[k + ':p'], { v, p, pr, pri: 3, ttl: 0.6, ...o }];
// 起跳出手（確定不是假動作了）
function pbpShotUp(p) { const F = LV.sf = factsOf(p); const has = x => F.has(x), A = []; if (S.phase !== 'live') return; const ok = () => LV.sf === F && (ball.holder === p || ball.state === 'shot' && ball.shot && ball.shot.shooter === p && ball.shot.t < 0.35);
  if (has('clocklow') && S.clock > 4) A.push(['late']); if (has('dunk')) A.push(['updunk'], ['nm']); else if (has('three')) { A.push(['up3'], ['nm', 'up3']); if (has('cs')) A.push(['up3cs'], ['up3cs']); if (has('far')) A.push(['up3far'], ['up3far']); if (has('pull')) A.push(['=pull']); }
  else if (has('fade')) A.push(['upfade'], ['n', 'upfade']); else if (has('mid')) { A.push(['upj'], ['nm', 'upj']); if (has('pull')) A.push(['uppull'], ['nm', 'uppull'], ['=up2:p']); } else if (has('hook')) A.push(['uphook'], ['n', 'uphook']); else if (has('float')) A.push(['upfloat'], ['n', 'upfloat']); else if (has('rev')) A.push(['uprev'], ['uplay']); else if (has('lay')) A.push(['uplay'], ['nm', 'uplay'], ['nm']);
  if (A.length) live(A, { p, pri: 3, ttl: 0.14, pr: has('three') ? 0.86 : 0.7, ok, gap: 22, id: 'up', why: [...F].join(' ') });
  if (has('three') && has('open') && F.cd > 2.2 && Math.random() < 0.2) yell('up', 0.6);
}
// 說比數：目前五十二比四十七，台北隊領先五分
function scoreSeq() { const a = S.score[0], b = S.score[1], w = a >= b ? 0 : 1, hi = Math.max(a, b), lo = Math.min(a, b), m = hi - lo, A = []; if (hi > 120) return null; const n = [hi, 'bi', lo]; if (!m) A.push(['even', ...n], [...n, 'even'], ['now', ...n, 'even']); else if (m <= 15) A.push([`=up${m}_t`, ...n], [...n, `=up${m}_t`], ['now', ...n, `=up${m}_t`]); else A.push(['now', ...n], n); return [A, { team: w, gap: 0, must: true }]; }
function statSeq(p, F) { const s = p.st, A = []; if (F && F.three && s.tpm >= 3) A.push(['n', 'n3', s.tpm, '=qball.1']); if (s.pts >= 8) A.push(['n', 'has', s.pts, 'pts'], ['n', 'got', s.pts, 'pts']); if (F && F.from && F.has('dish') && F.from.st.ast >= 4) A.push([{ p: F.from }, 'has', F.from.st.ast, 'asts']); return A.length ? A : null; }
// 得分
function pbpScore(team, p, pts, sh, andOne, passer) {
  PB.shot = null; if (S.phase === 'ft') return; const oth = 1 - team, d1 = S.score[team] - S.score[oth], d0 = d1 - pts, late = S.quarter >= 4 && S.clock < 1.5 && d0 <= 0 && d1 > 0;
  let F = LV.sf; if (!F || !p || F.p !== p || S.gameT - F.t > 5) { F = p ? factsOf(p) : new Set(); F.p = p; } F.delete('miss'); F.add('in'); LV.miss = 0; flightInfo(sh, F); const has = x => F.has(x); F.three = pts === 3; if (sh && sh.kind === 'tip') { F.delete('jump'); F.delete('mid'); F.add('put'); } if (F.has('put')) for (const x of ['lay', 'beat', 'help', 'nohelp', 'tight', 'fb']) F.delete(x);
  if (p) { const m = LV.ms[p.name] = Math.max(0, LV.ms[p.name] || 0) + 1; if (m === 3) F.add('streak3'); F.hot = m; if (m >= 2 && p.st.pts >= 10) F.add('hotp'); if (pts === 3 && p.st.tpm >= 3) F.add('n3'); }
  if (andOne) F.add('and1'); if (S.quarter >= 4 && S.clock < S.qlen * 0.35) F.add('late'); if (d1 === 0) F.add('tie'); if (S.run[team] >= 8) { F.add('run8'); if (S.timeouts[oth] > 0) F.add('canto'); } if (d0 < 0 && d1 > 0 || d0 > 0 && d1 < 0 || d1 === 0) LV.lead++; if (LV.lead >= 4 && Math.abs(d1) <= 3) F.add('swing4');
  LV.scoreN++; const again = LV.last && LV.last.p === p && p && S.gameT - LV.last.t < 60; LV.last = { p, t: S.gameT }; if (has('dunk') || has('and1') || has('buzz') || has('clu') || has('far')) F.add('big');
  if (sh && sh.kind === 'dunk') { LV.afterF = F; return; }   // 灌籃在 pbpDunk 已經喊了
  let A = [], y = null, pri = 6; const cl = p && p.clutched;
  if (late) { A = [['=win3']]; y = 'wow'; } else if (sh && sh.buzzer) { A = [['=buzz'], ['buzz'], ['buzz', 'nx']]; y = 'wow'; } else if (andOne) { A = [['and1'], ['=and1'], ['nx', 'and1']]; y = 'wow'; }
  else if (pts === 3) { A = [['in3'], ['nx', 'in3'], ['in3', 'nx'], ['=in3:p'], ['=in3b:p'], ['=in3.0'], ['=in3.1']]; if (has('clean')) A.push(['clean', 'nm'], ['=in3.2'], ['nm', 'clean']); if (has('rimmy')) A.push(['rimin2', 'nm']); if (has('bank')) A = [['bank', 'nm'], ['in3']]; if (has('far')) A.push(['=deep'], ['=deep']); if (again) A.push(['again', 'in3']); y = 'yes'; }
  else if (has('put')) { A = [['put'], ['nm', 'put'], sh && sh.kind === 'tip' ? ['=tipin'] : ['put', 'nm']]; y = 'yes'; } else if (has('hook')) A = [['hookin'], ['n', 'hookin'], ['=hook']]; else if (has('float')) A = [['floatin'], ['nm', 'floatin'], ['=float']];
  else if (has('lay')) { if (cl) { A = [['=clu']]; y = 'yes'; } else if (has('rev')) A = [['revin'], ['nm', 'revin'], ['=rev']]; else if (has('euro')) A = [['eurin'], ['nm', 'eurin'], ['=euro']]; else { A = [['layin'], ['nm', 'layin'], ['layin', 'n'], ['=lay:p']]; if (has('open')) A.push(['layopen'], ['layopen'], ['=lay.0']); if (has('tight')) A.push(['layhard'], ['nm', 'layhard'], ['=tough']); } if (has('fb')) A.push(['fbin'], ['nm', 'fbin'], ['fbin']); }
  else { A = [['in2'], ['n', 'in2'], ['in2', 'nm'], ['=in2:p'], ['=in2.0']]; if (has('clean')) A.push(['clean'], ['nm', 'clean']); if (has('bank')) A = [['bank'], ['nm', 'bank']]; if (F.rims === 1 && !has('bank')) A.push(['rimin']); if (has('rimmy')) A.push(['rimin2'], ['rimin2', 'n']); if (has('fade')) A.push(['fadein'], ['nm', 'fadein'], ['=fade']); if (has('step')) A.push(['stepin'], ['=step']); if (again) A.push(['again', 'n']); }
  live(A, { p, team, pri, ttl: 1.2, must: true, gap: 26, id: 'in', yell: y, ypr: y === 'wow' ? 1 : 0.6, why: [...F].join(' '), then: afterScore(F, team, d0, d1) });
}
// 進球之後：比分變化 → 來賓講剛剛那一球 → 數據或比數
function afterScore(F, team, d0, d1) {
  const T = [], p = F.p, chg = d1 === 0 || d0 < 0 && d1 > 0; if (d1 === 0) T.push(() => live([['tie'], ['=tie']], { pri: 4, ttl: 2, must: true, gap: 5 })); else if (d0 < 0 && d1 > 0) T.push(() => live([['t:over'], ['=lead_t']], { team, pri: 4, ttl: 2, must: true, gap: 5 })); else if (S.run[team] >= 8 && LV.runN !== S.run[team] && S.score[team] <= 120) { LV.runN = S.run[team]; const r = S.run[team]; T.push(() => live([['run', r, 'zero'], ['=run_t']], { team, pri: 4, ttl: 2, gap: 60 })); }
  else if (d1 >= 10 && d0 < 10 && CA.t - (LV.ten || -99) > 90) { LV.ten = CA.t; T.push(() => live([['=ten_t']], { team, pri: 4, ttl: 2 })); } else if (F.hot === 4) T.push(() => live([['st4'], ['=hot:p']], { p, pri: 4, ttl: 2, gap: 200 })); else if (F.hot === 3) T.push(() => live([['st3'], ['=hot:p']], { p, pri: 4, ttl: 2, gap: 120 }));
  T.push(() => { const st = p && !chg && Math.random() < 0.34 && statSeq(p, F); if (F.has('in') && Math.random() < (st ? 0.45 : 0.72) && talkFact(F)) return; if (st && live(st, { p, pri: 2.5, ttl: 2.5, gap: 20, ok: () => S.phase !== 'live' || !S.fc })) return; later_(F, 6); }); return T;
}
// 先看有沒有整段的三人對話符合這一球，沒有就單句
const EVT = [['ankle', 'aank'], ['and1', 'aand1'], ['clu', 'aclu'], ['oop', 'aoop'], ['dunk', 'adunk'], ['three', 'a3'], ['lay', 'alay'], ['mid', 'amid'], ['blk', 'ablk'], ['stl', 'astl'], ['oreb', 'aoreb'], ['foul', 'afoul']];
function talkFact(F) { if (Math.random() < 0.34) { TKF = F; if (F.has('miss')) { if (talk('amiss', { pri: 2, gap: 2400, max: 6.5 })) { LV.factT = CA.t + 5; return true; } } else for (const [t, c] of EVT) if (F.has(t) && talk(c, { pri: 2, gap: 2400, max: 6.5 })) { LV.factT = CA.t + 5; return true; } } return factLine(F, { max: 4.2 }); }
let TKF = null;
function pbpDunk(p, made, oop) {
  PB.shot = null; let F = LV.sf; if (!F || F.p !== p || S.gameT - F.t > 5) F = factsOf(p); F.add('dunk'); if (oop) F.add('oop'); const has = x => F.has(x);
  if (!made) { F.add('miss'); LV.ms[p.name] = 0; live([['=dmiss'], ['dmiss'], ['nm', 'dmiss']], { p, pri: 5, ttl: 0.8, must: true, yell: 'no', then: [() => later_(F, 6)] }); return; }
  const g = nearestOpp(p), post = g[0] && g[1] < 1.0 && (airborne(g[0]) || g[1] < 0.7) && rimRel(p, g[0])[0] > -0.2, st = p.dunk && VVAR['d_' + p.dunk.style] ? '=d_' + p.dunk.style : null; if (post) F.add('poster'); F.add('in');
  const A = oop ? [['=oop'], ['oop'], ['oop', 'nx'], ['nx', 'oop']] : post ? [['=dposter'], ['nx', '=dposter'], ['poster'], ['nx', 'poster']] : [['dunk'], ['nx', 'dunk'], ['dunk', 'nx'], ['=dunk:p']]; if (st && !oop) A.push([st], ['nx', st]); if (has('fb') && !oop && !post) A.push(['dunkfb'], ['dunkfb', 'nx']); const t = p.team;
  live(A, { p, pri: 6, ttl: 0.8, must: true, gap: 40, yell: 'wow', ypr: 1, id: 'in', why: [...F].join(' '), then: [() => { const f = LV.afterF && LV.afterF.p === p ? LV.afterF : F, d1 = S.score[t] - S.score[1 - t]; for (const x of afterScore(f, t, d1 - 2, d1)) x(); }] });
}
function pbpBlock(q) {
  const sp = ball.shot && ball.shot.shooter || (LV.sf && LV.sf.p); faceEvent('block', q, { on: ball.shot && ball.shot.shooter }); PB.shot = null; const F = new Set(['blk']); F.p = q; if (LV.sf && LV.sf.has('jump')) F.add('jumpb'); if (sp) { const r = rimRel(sp, q); LV.ms[sp.name] = 0; if (r[0] < 0 && hyp(q.vel.x, q.vel.z) > 1.5) F.add('chase'); else if (hyp(q.pos.x - basketX(sp.team), q.pos.z) < 1.9) F.add('rim'); }
  live([['nx', 'blk'], ['blk', 'nx'], ['=blk:p'], ['=blk.0'], ['=blk.1'], ['=blk.2'], ['blk']], { p: q, pri: 6, ttl: 0.6, must: true, gap: 60, yell: 'wow', ypr: 0.8, id: 'blk', then: [() => { if (!talkFact(F)) later_(F, 6); }] });
}
function pbpSteal(q, pass) {
  const h = ball.holder; faceEvent('steal', q, { on: ball.pass ? ball.pass.from : h }); const F = new Set(['stl', pass ? 'lane' : 'poke']); F.p = q; if (!pass && h && guardOf(h) !== q) F.add('dig');
  live(pass ? [['cut', 'nm'], ['nm', 'cut'], ['cut'], ['=int']] : [['poke', 'nm'], ['nm', 'poke'], ['=stl:p'], ['=stl.0'], ['poke']], { p: q, pri: 5, ttl: 0.6, must: true, gap: 50, id: 'stl', then: [() => later_(F, 5)] });
}
function pbpRebound(p, off) {
  if (PB.shot) pbpMiss(); const F = LV.sf && LV.sf.has('miss') && S.gameT - LV.sf.t < 7 ? LV.sf : null; if (off) LV.orb = { p, t: S.gameT }; const G_ = new Set([off ? 'oreb' : 'dreb']); G_.p = p; if (!off && F && F.has('tight') && !F.has('open')) G_.add('wastight'); if (p.role >= 3) G_.add('big');
  live(off ? [['n', 'oreb'], ['nm', 'oreb'], ['oreb', 'n'], ['=oreb:p']] : [['n', 'reb'], ['reb', 'n'], ['nb'], ['=reb:p'], ['=reb.1'], ['n', 'reb']], { p, pri: 4, ttl: 0.85, pr: off ? 0.95 : 0.85, gap: 24, id: off ? 'oreb' : 'reb', ok: () => ball.holder === p });
  if (p.st.reb >= 7 && p.st.reb !== LV.rbN && Math.random() < 0.5) { LV.rbN = p.st.reb; live([['n', 'has', p.st.reb, 'rebs']], { p, pri: 2, ttl: 3.5, gap: 60, ok: () => S.phase === 'live' && lull() > 1.5 }); }
  later_(F && Math.random() < 0.6 ? F : off || G_.has('wastight') || Math.random() < 0.3 ? G_ : F, 6);
}
function pbpMiss() {
  const q = PB.shot, p = q.shooter; q.said = true; PB.shot = null; faceEvent(q.kind === 'ft' ? 'ft' : 'miss', p, { made: false }); if (q.kind === 'ft') { ftCall(false); return; }
  let F = LV.sf; if (!F || F.p !== p || S.gameT - F.t > 5) { F = factsOf(p); } F.add('miss'); flightInfo(q, F); LV.miss++; const m = LV.ms[p.name] = Math.min(0, LV.ms[p.name] || 0) - 1; if (m <= -3) F.add('cold3'); const lay = q.kind === 'layup' || q.kind === 'tip', A = []; let y = null;
  if (F.rims === 0 && !F.has('bank')) { F.add('air'); if (!lay) A.push(['=air'], ['air']); else A.push(['laymiss']); } else if (F.rims >= 3) { F.add('inout'); A.push(['inout'], ['inout']); } else if (!lay && F.lip < -0.5) { F.add('short'); A.push(['short'], ['short']); } else if (!lay && F.lip > 0.5 && !F.has('bank')) { F.add('long'); A.push(['long'], ['long']); } else if (!lay && F.lip != null && Math.abs(F.lip) < 0.35 && !F.has('bank')) { F.add('side'); A.push(['side']); }
  if (lay) A.push(['laymiss'], ['laymiss'], ['rimout']); else if (!F.has('air')) A.push(['rimout'], ['rimout'], ['rimout'], ['=miss.0'], ['=miss.1'], ['=miss.3']); if (S.clutch || F.has('open') && F.three) y = 'no';
  live(A, { p, pri: 5, ttl: 0.45, gap: 18, must: S.clutch, pr: 0.92, id: 'miss', yell: y, ypr: 0.4, why: [...F].join(' ') });
}
// 罰球：第幾罰、進了沒、兩罰合起來怎樣
function ftCall(made) {
  const f = S.ft; if (!f) return; const L = LV.ft && LV.ft.f === f ? LV.ft : LV.ft = { f, r: [] }; L.r.push(made); const k = L.r.length, last = k >= f.n, in_ = L.r.filter(x => x).length, A = []; if (f.n === 2 && last) A.push(...(in_ === 2 ? [['ftall'], ['ft2in']] : in_ === 0 ? [['ftnone']] : [['ftsplit'], [made ? 'ft2in' : 'ft2no']])); else if (f.n > 1) A.push([k === 1 ? made ? 'ft1in' : 'ft1no' : made ? 'ftin' : 'ftno'], [made ? 'ftin' : 'ftno']); else A.push([made ? 'ftin' : 'ftno'], [made ? '=ftin' : '=ftout']);
  live(A, { pri: 5, ttl: 1.4, gap: 8, must: true, ins: true, id: 'ft', yell: made ? null : 'no', ypr: 0.2 }); if (f.n === 2 && last && Math.random() < 0.5) { const F = new Set([in_ === 2 ? 'ftall' : in_ ? 'ftsplit' : 'ftnone']); F.p = f.shooter; later_(F, 5); } if (made) LV.scoreN += 0.5;
}
function pbpFtStart(sh, n) { live(n === 1 ? [['n', 'one'], ['=ft1']] : n === 2 ? [['n', 'two'], ['=ft2'], ['two'], ['=ft:p']] : [['n', 'three'], ['=ft3']], { p: sh, pri: 3, ttl: 3, must: true, gap: 20, then: [() => { if (Math.random() < 0.5) return; const s = sh.team ? 1 : 0; talk('ft', { pr: 0.7, pri: 2, gap: 2400, ok: () => S.phase === 'ft', max: 9 }); }] }); }
function pbpFoul(def, kind, bonus) {
  const pf = def.st.pf, off = ball.holder || ball.shot && ball.shot.shooter || LV.sf && LV.sf.p, intent = kind === 'reach' && foulNow(def.team), F = new Set(['foul', kind === 'loose' ? 'looseb' : kind]); F.p = def; if (kind === 'shoot' && off && guardOf(off) !== def) F.add('helper'); if (pf === 4) F.add('f4'); if (pf === 2 && S.quarter <= 2) F.add('ontwo'); if (intent) { F.delete('reach'); F.add('intent'); }
  const tf = S.teamFouls[def.team], A = intent ? [['ifoul']] : { shoot: [['sfoul'], ['=fshot.0'], ['=fshot.1']], charge: [['=chg'], ['=foff']], reach: [['reach'], ['n', 'reach'], ['=freach']], loose: [['=floose']], block: [['=fblock']] }[kind] || [['foul']];
  live(A, { p: def, pri: kind === 'shoot' && ball.state === 'shot' ? 4 : 5, ttl: 1.2, must: true, gap: 25, id: 'foul', then: [() => {
    if (pf >= 6) cast(['f6'], { pri: 4, ttl: 2 }); else live(pf === 5 ? [['n', 'f5'], ['n', 'f5']] : [['n', 'f' + pf], ['n', 'foul'], ['=foul:p']], { p: def, pri: 4, ttl: 1.6, gap: 20, must: pf >= 4, pr: 0.9, then: [() => { if (bonus && tf === 5) { cast(['bonus'], { pri: 3, ttl: 3 }); return; } if (tf === 4 && kind !== 'charge' && Math.random() < 0.7) { live([['tf4']], { pri: 3, ttl: 2, gap: 100 }); return; } if (Math.random() < 0.6) { if (pf >= 4 && talk('af5', { pri: 2, gap: 2400 })) return; talkFact(F); } }] }); }] });
}
function pbpOut(team, passed) { live(passed ? [['away', '=ball_t'], ['=out', '=ball_t'], ['=out', 't:tball']] : [['=out', '=ball_t'], ['=out', 't:tball'], ['t:tball']], { team, pri: 5, ttl: 1.2, must: true, gap: 12, id: 'out', then: [() => { if (passed && Math.random() < 0.5) factLine(new Set(['tovout'])); else if (Math.random() < 0.3) chatter(['dead']); }] }); }
function pbpViolation(t) {
  const k = /24/.test(t) ? 'v24' : /8 秒/.test(t) ? 'v8' : /回場/.test(t) ? 'vback' : /背身/.test(t) ? 'v5p' : /3 秒/.test(t) ? 'v3' : /5 秒/.test(t) ? 'v5' : /罰球/.test(t) ? 'vft' : 'vtrav', team = 1 - Math.max(0, S.poss);
  live([['=' + k, '=ball_t'], ['=' + k], ['=' + k, 't:tball']], { team, pri: 5, ttl: 1.2, must: true, gap: 0, id: 'viol', then: [() => { if (k === 'v24') factLine(new Set(['tov24'])); }] });
}
function pbpSub(o, i, first) { live(first ? [['subs', { p: i }, 'subin'], ['=sub_t', { p: i }, 'subin']] : [[{ p: i }, 'subin']], { team: i.team, pri: 2, ttl: 5, gap: 0, pr: 0.8, then: Math.random() < 0.4 ? [() => live([[{ p: o }, 'suboff']], { pri: 2, ttl: 1.5, gap: 0 })] : null }); }
// 接到傳球：喊名字；位置、分球、轉移、回傳都要真的是那樣才講
function pbpCatch(p, cd) {
  const ps = LV.ps, from = ps && ps.to === p ? ps : null, d = distB(p), g = guardOf(p), po = LV.po, r = regionOf(p), three = isThreeSpot(p.pos.x, p.pos.z, p.team); LV.ct = { p, t: S.gameT, off: g ? hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z) : 0 }; if (po) { po.np++; po.perim = three && from && from.d > 6 ? po.perim + 1 : 0; }
  if (!S.fc || S.poss !== p.team) return; const ok = () => ball.holder === p && !p.action && S.gameT - p.catchT < 0.9, back = from && LV.lastFrom === p && LV.lastTo === from.from; if (from) { LV.lastFrom = from.from; LV.lastTo = p; } const A = []; let pri = 1, pr = 0.82;
  if (from && from.d < 4.4 && three) { A.push(['kick', 'n'], ['kick'], ['kick', 'n']); if (r === 'corner') A.push(['n', 'corner']); pri = 2; pr = 0.85; } else if (from && from.d > 5.5 && d < 3.1) { A.push(['feed', 'n'], ['feed'], ['n', 'low']); pri = 2; pr = 0.8; } else if (from && hyp(from.x - p.pos.x, from.z - p.pos.z) > 9.5) A.push(['skip', 'n'], ['skip']); else { A.push(['n'], ['n'], ['=to:p']); if (r) A.push(['n', r], ['n', r]); if (back) A.push(['back'], ['back', 'n']); if (po && po.perim >= 3) A.push(['=swing.0']); if (from && from.d < 5.5 && d > 6) A.push(['=swing.2']); }
  if (three && cd > 2.7 && d < 8.4) { A.length = 0; A.push(['open3'], ['n', 'open3'], ['open3', 'n'], ['=open3']); pri = 2; pr = 0.6; } live(A, { p, pri, ttl: 0.22, pr, ok, gap: 20, id: 'pass' });
}

// ---------- 運球招式（要真的甩開或做完才喊） ----------
let moveRead = null, seenLayup = null, moveFinish = null;
function resetMoveCall() { moveRead = seenLayup = moveFinish = null; }
function pbpMove(p, kind) { resetMoveCall(); if (S.phase === 'live' && ball.holder === p) moveRead = watchMove(p, guardOf(p), kind, basketX(p.team)); }
function calledFinish(sh, key) { return !!sh && moveFinish?.shot === sh && moveFinish.key === key; }
const MVQ = { xover: 'cross', cross: 'cross', legs: 'legs', behind: 'behind', spin: 'spin', hesi: 'hesi', stepb: 'stepb', shook: 'shook' };
function checkMoveCall(dt) {
  if (S.phase !== 'live') { resetMoveCall(); return; } if (S.paused) return; const h = ball.state === 'held' ? ball.holder : null;
  if (moveFinish) { const f = moveFinish; if (ball.state === 'shot' && ball.shot?.shooter === f.p) f.shot ??= ball.shot; else if (h !== f.p || f.shot || (f.left -= dt) <= 0 || (f.key === 'euro' && (h.act !== f.act || h.clutched))) moveFinish = null; }
  if (h?.action === 'layup' && h.act && h.act !== seenLayup) { seenLayup = h.act; const euro = h.act.name === 'gl2' || h.act.c?.j?.bs === 'gl2'; moveRead = euro ? watchMove(h, guardOf(h), 'euro', basketX(h.team)) : null; }
  if (!moveRead) return; const mc = moveRead; let key = readMoveCall(mc, h, dt); if (key === null) return; moveRead = null; if (!key) return; if (key === 'stepb' || key === 'euro') moveFinish = { key, p: h, act: h.act, left: 1.1 }; if (key === 'euro') return; if (key === 'dream' && S.gameT >= h.wantDrop && S.gameT - h.wantDrop < 1.8) key = 'dropm';
  const big = key === 'shook' || key === 'dream' || key === 'dropm', q = MVQ[key]; live([['=' + key], ...(q ? [[q], ['nm', q], [q]] : [])], { p: h, moveCall: mc, pri: big ? 3 : 2, ttl: 0.28, pr: big ? 0.8 : 0.5, cd: 4, cdk: 'mv', gap: 40, id: 'move' });
}

// ---------- 聊天：有前提的對話，前提真的成立才聊 ----------
const paintOpen = h => !teams[h.team].some(q => q !== h && distB(q) < 3.4) && opp(h).filter(q => distB(q, h.team) < 3).length < 2, sagN = h => opp(h).filter(q => { const m = manOf(q); return m && m !== h && isThreeSpot(m.pos.x, m.pos.z, m.team) && hyp(q.pos.x - m.pos.x, q.pos.z - m.pos.z) > 2.6; }).length, pace = () => LV.pace && LV.pace.length >= 4 ? LV.pace.reduce((a, b) => a + b, 0) / LV.pace.length : 12, anyScr = () => S.screen[0] || S.screen[1], F_ = x => TKF && TKF.has(x);
const TOK = { g1: h => paintOpen(h), g2: () => players.some(p => S.gameT - (p.swAt ?? -9) < 4 && p.team !== S.poss), g5: () => pace() < 9, g6: h => sagN(h) >= 1 && teams[h.team].some(q => q !== h && regionOf(q) === 'corner'), g8: () => S.quarter >= 2, g9: () => S.chantT > 0 || S.chant, g10: () => false, g11: h => sagN(h) >= 2, g12: () => false, g13: () => S.shotClock > 8, g14: () => !anyScr(), g15: () => pace() > 14, g16: () => LV.po && LV.po.np >= 3, ea2: () => (S.stats[0].fgm + S.stats[1].fgm) < 6, cl2: () => S.quarter >= 4, cl3: () => S.quarter >= 4, ru2: () => S.stats[0].stl + S.stats[1].stl > 1, co1: () => LV.miss >= 4, co2: () => LV.miss >= 4,
  pn1: () => false, pn2: () => anyScr() && anyScr().stage === 'hold', po1: h => !!h.post, po2: h => !!h.post, zo1: () => LV.zoneT && CA.t - LV.zoneT < 25, a3a: () => F_('cs'), a3b: () => TKF && TKF.cd > 1.1 && TKF.cd < 2.3, a3c: () => F_('streak3') || TKF && TKF.hot >= 2, a3d: () => F_('n3'), amb: () => F_('pull'), ama: () => !F_('put'), ala: () => F_('beat') && F_('nohelp'), alb: () => F_('euro') || F_('spin'), alc: () => F_('help') && F_('beat'), adc: () => F_('nohelp') && !F_('poster'), aka: () => true, akb: () => F_('chase'), asa: () => F_('lane'), asb: () => F_('poke'), ata: () => F_('lane'), axa: () => F_('short'), axb: () => F_('open'), afa: () => F_('reach') || F_('shoot'), afb: () => F_('reach'), afd: () => TKF && TKF.p && TKF.p.st.pf >= 4, fta: () => S.ft && S.ft.team === 1, dea: () => S.timeouts[0] + S.timeouts[1] < 14, q1a: () => pace() < 11, rdb: () => false, r3a: () => S.highlight && S.highlight.clean, rla: () => S.highlight && S.highlight.clu, an2: () => false, an1: () => F_('open'), br1: () => false, toa: () => true };
const talkOK = (d, h) => { const f = TOK[d.id]; if (!f) return true; try { const q = h || ball.holder || players[0]; return !!f(q); } catch (e) { return false; } };
function chatter(ctx, o = {}) { const h = ball.holder; if (CA.t - LV.chat < (o.min ?? 0) || !talk(ctx, { pri: 0, gap: 2400, ...o })) return false; LV.chat = CA.t + 4; return true; }

// ---------- 每一格 ----------
function liveTrack(dt) {
  const h = ball.holder; if (ball.state === 'pass' && ball.pass && ball.pass !== LV.psO) { const q = LV.psO = ball.pass; LV.ps = { from: q.from, to: q.to, t: S.gameT, d: distB(q.from), x: q.from.pos.x, z: q.from.pos.z, lob: q.lob, cut: q.to.cutting > 0 || speedOf(q.to) > 3 && distB(q.to) < 4.5 }; }
  if (h && S.phase === 'live' && (!LV.po || LV.po.team !== h.team)) { if (LV.po) { (LV.pace = LV.pace || []).push(clamp(S.gameT - LV.po.t0, 2, 26)); if (LV.pace.length > 6) LV.pace.shift(); } LV.po = { team: h.team, t0: S.gameT, np: 0, perim: 0, dr: 0 }; LV.dr = null; LV.lastFrom = LV.lastTo = null; }
  for (let t = 0; t < 2; t++) { if (LV.def && LV.def[t] !== S.defense[t] && S.defense[t] === 'zone') LV.zoneT = CA.t; } LV.def = S.defense.slice();
}
function pbpTick(dt) {
  if (S.phase !== 'live') resetMoveCall(); liveTrack(dt); castTick(dt); const on = S.phase === 'live'; if (S.paused || !(on || S.phase === 'ft' || S.phase === 'dead' || S.phase === 'inbound')) { PB.shot = null; LV.say = null; return; }
  const sh = ball.shot; if (sh && sh !== PB.shot && ball.state === 'shot' && !ball.missed && sh.kind !== 'dunk' && !sh.said) PB.shot = sh;
  if (PB.shot && (S.pendingFT || S.phase !== 'live' && S.phase !== 'ft') && PB.shot.kind !== 'ft') { PB.shot.said = true; PB.shot = null; }
  if (PB.shot && ball.pos.y < RIM_H - 0.22 && (ball.vel.y < 0 || ball.state === 'held') && (ball.missed || ball.state !== 'shot') && S.phase !== 'dead') pbpMiss();
  const q = !CA.cur && !CA.q.length && !anyone() && !(TK.d && !TK.until), idle = CA.t - CA.free;
  // 剛剛那一球的短評：等場上緩下來再講
  if (LV.say && CA.t > LV.say.end) LV.say = null; if (LV.say && q && idle > 0.25 && lull() > 2.3 && CA.t - (LV.factT || -9) > 5) { const F = LV.say.F; LV.say = null; if (!F || !talkFact(F)) LV.quiet = CA.t; }
  if (S.phase === 'dead' || S.phase === 'inbound') { if (q && idle > 0.9 && S.phase === 'inbound') liveRead(); return; }
  if (!on) return; const h = ball.holder;
  // 時間
  { const c = S.clock, M = [[360, 'm6'], [300, 'm5'], [240, 'm4'], [180, 'm3'], [120, 'm2'], [60, 'm1']], id = S.quarter + ':'; for (const [m, k] of M) if (c <= m && c > m - 6 && S.qlen > m + 20 && !LV.marks[id + m]) { if (q && idle > 0.3 && lull() > 1.4) { LV.marks[id + m] = 1; live([['qn' + Math.min(5, S.quarter), k]], { pri: 2, ttl: 1, gap: 0, must: true }); } } else if (c <= m - 6) LV.marks[id + m] = 1;
    if (c <= 30.5 && c > 26 && !LV.marks[id + 's']) { LV.marks[id + 's'] = 1; live([['s30']], { pri: 4, ttl: 1.2, gap: 0, must: true }); } if (S.quarter >= 4 && c < 10.6 && c > 7 && !LV.marks[id + 't'] && Math.abs(S.score[0] - S.score[1]) <= 6) { LV.marks[id + 't'] = 1; live([['s10'], ['=last10']], { pri: 4, ttl: 1.2, gap: 0, must: true }); } }
  if (S.shotClock < 5.3 && S.shotClock > 4.2 && S.clock > 7 && ball.state === 'held') { if (!PB.sc) { PB.sc = true; live([['sc'], ['=sc5']], { pri: 3, ttl: 0.5, pr: 0.8, gap: 30 }); } } else if (S.shotClock > 8) PB.sc = false;
  if (!h) return; const s = S.attack[h.team], v = speedOf(h), d = distB(h), u = h.pos.x * s, bx = basketX(h.team), into = ((bx - h.pos.x) * h.vel.x - h.pos.z * h.vel.z) / Math.max(0.1, d), g = guardOf(h), G = g ? rimRel(h, g) : [9, 9, 9], mine = () => ball.holder === h && !h.action;
  if (h !== PB.ball) { PB.ball = h; PB.pu = u; LV.dr = null; }
  if (h.drib && PB.pu < 0 && u >= 0) { const back = opp(h).filter(o => o.pos.x * s > u + 0.5 && !downed(o)).length; if (v > 4.6 && back <= 2) live([['push'], ['nm', 'push'], ['=fast.0'], back ? ['nm', 'push'] : ['=fast.1']], { p: h, pri: 3, ttl: 0.4, pr: 0.9, cd: 8, cdk: 'fb', gap: 40, ok: mine }); else if (!(q && idle > 0.3 && liveRead())) live([['n', 'half'], ['=half:p'], ['=bring:p'], ['t:atk'], ['n', 'half']], { p: h, team: h.team, pri: 1, ttl: 0.5, pr: 0.6, gap: 35, ok: mine }); } PB.pu = u;
  // 切入：起步、過了、有人補、停下來
  if (h.drib && !h.post && !h.action && u > 2 && d < 7.8 && d > 2.4 && v > 3.4 && into > 0.78 * v) { if (!LV.dr) { LV.dr = { t: S.gameT, b: 0, h: 0, d }; live([['nm', 'drive'], ['drive'], ['=drive:p'], ['n', 'drive']], { p: h, pri: 2, ttl: 0.25, pr: 0.8, gap: 24, ok: () => mine() && speedOf(h) > 2, id: 'drive' }); } else if (!LV.dr.b && G[0] < 0 && G[2] > 0.7 && d > 2.6) { LV.dr.b = 1; live([['beat'], ['nm', 'beat']], { p: h, pri: 2, ttl: 0.3, pr: 0.6, gap: 35, ok: () => ball.holder === h, id: 'beat' }); } else if (!LV.dr.h && opp(h).some(o => { if (o === g || downed(o)) return false; const r = rimRel(h, o); return r[0] > 0.3 && r[0] < 1.9 && Math.abs(r[1]) < 0.9; })) { LV.dr.h = 1; live([['help']], { pri: 2, ttl: 0.25, pr: 0.35, gap: 60, ok: mine, id: 'help' }); } }
  else if (LV.dr && !h.action && ball.state === 'held' && v < 1.3 && d > 3.2 && S.gameT - LV.dr.t > 0.7) { LV.dr = null; live([['stop'], ['n', 'stop']], { p: h, pri: 1, ttl: 0.5, pr: 0.45, gap: 60, ok: () => mine() && speedOf(h) < 1.8, id: 'stop' }); } else if (LV.dr && S.gameT - LV.dr.t > 3) LV.dr = null;
  if (h.post && h.post.t > 0.35 && !h._ps) { h._ps = 1; live([['n', 'post'], ['post'], ['=post']], { p: h, pri: 2, ttl: 0.6, pr: 0.7, gap: 40, ok: () => !!h.post }); } else if (!h.post) h._ps = 0;
  { const c = S.screen[h.team]; if (c && c !== LV.scr && c.stage === 'hold' && c.handler === h) { LV.scr = c; live([[{ p: c.screener }, 'screen'], ['pnrq'], [{ p: c.screener }, 'screen'], ['n', 'pnrq'], ['=pnr']], { p: h, pri: 1, ttl: 0.35, pr: 0.45, gap: 45, ok: () => S.screen[h.team] === c }); } else if (c && c.stage === 'roll' && c !== LV.rol && speedOf(c.screener) > 2.6) { LV.rol = c; live([[{ p: c.screener }, 'roll']], { pri: 1, ttl: 0.3, pr: 0.35, gap: 60, ok: () => S.screen[h.team] === c }); } }
  if (q && idle > 0.45 && S.shotClock > 7 && !(S.clutch && S.clock < 25)) quietTime(h, g, d, v);
}
// 比數、數據：每進幾球報一次，在推進或發球的時候講
function liveRead() { if (LV.scoreN < 2.5 || CA.t - LV.scoreT < 26 || S.score[0] + S.score[1] < 6) return false; const r = scoreSeq(); if (!r) return false; LV.scoreN = 0; LV.scoreT = CA.t; live(r[0], { ...r[1], pri: 2, ttl: 0.8, id: 'score' }); return true; }
// 場上沒大事的時候：先看有沒有真的值得講的（防守在針對他、陣式、體力），再來才是聊天；都沒有就安靜，讓球場的聲音出來
function quietTime(h, g, d, v) {
  if ((LV.qt || 0) > CA.t || lull() < 1.8) return; LV.qt = CA.t + rand(1.4, 2.8); const F = new Set(), t = 1 - h.team, R = scoutRead(h), L = lateGame(h.team), m = S.score[h.team] - S.score[t]; F.p = h;
  if (R) { if (R.hog > 0.6) F.add('pack'); if (Math.abs(R.side) > 0.5 && d > 6) F.add('shade'); if (R.fav && R.fav.k > 0.4 && g) { const a = S.attack[h.team], fx = a * (BASKET_X - R.fav.u), fz = R.fav.v * a; if (hyp(h.pos.x - fx, h.pos.z - fz) < 3.5 && hyp(g.pos.x - fx, g.pos.z - fz) < hyp(h.pos.x - fx, h.pos.z - fz)) F.add('spot'); } if (R.topK > 0.5) F.add('deny'); }
  if (S.defense[t] === 'zone' && S.fc) F.add('zone'); if (S.defense[t] === 'press' && !S.fc) F.add('press'); { const C = S.cover && S.cover[t]; if (C && C.k === 'switch' && C.done && C.sc.handler === h && S.gameT - C.t0 < 3) F.add('switchd'); } if (h.post) { if (h.H - (g ? g.H : h.H) > 0.05) F.add('postm'); if (h.post.t > 0.7) F.add('postq'); }
  const late = S.quarter >= 4 && S.clock < S.qlen * 0.3; if (late) { F.add('late'); if (m < 0) F.add('trail'); if (m > 0) F.add('lead'); if (Math.abs(m) <= 4) F.add('close'); if (Math.abs(m) <= 6 && S.clock > 18) F.add('near'); if (m === -3 && S.clock < 24) { F.add('lead3'); F.add('last'); } } if (LV.miss >= 6) F.add('dry'); if (Math.abs(m) >= 10) F.add('lead10'); if (F.has('switchd') && g && g.role - h.role >= 2) F.add('mis'); if (opp(h).filter(q => q !== g && inKey(q.pos.x, q.pos.z, S.attack[h.team])).length >= 3) F.add('paint3'); if (players.filter(p => p.sta < 0.5).length >= 4) F.add('tired'); if (LV.po && LV.po.np >= 4 && S.shotClock < 13) F.add('patient');
  if (late && L.burn > 0.15 && Math.random() < 0.4 && live([['slow']], { pri: 1, ttl: 0.5, gap: 60 })) return; if (late && L.hurry && Math.random() < 0.5 && live([['hurry']], { pri: 2, ttl: 0.5, gap: 50 })) return;
  if (CA.t - (LV.factT || -9) > 7 && factLine(F, { max: Math.max(2, lull() * 0.95) })) return; if (S.shotClock > 15 && liveRead()) return;
  if (CA.t - CA.free > 3.6 && S.fc && h.holdT > 1.6) { live([['n', 'still'], ['still'], ['n', 'hold'], ['n']], { p: h, pri: 1, ttl: 0.3, gap: 45, ok: () => ball.holder === h && !h.action }); return; }
  const quiet = CA.t - Math.max(LV.chat, (LV.factT || -9) + 3), room = clamp(S.shotClock - (S.fc ? 5 : 1), 3, 13); if (quiet < 24 || Math.random() > 0.45) { if (d > 6.6 && v < 1.4 && S.fc && h.holdT > 0.8 && Math.random() < 0.3) live([['n', 'hold'], ['hold'], ['n']], { p: h, pri: 1, ttl: 0.3, gap: 50, ok: () => ball.holder === h && !h.action }); return; }
  const k = [], tot = S.score[0] + S.score[1], ma = Math.abs(m), sc = S.screen[h.team]; if (sc) k.push('pnr'); if (h.post) k.push('post'); if (S.defense[t] === 'zone') k.push('zone'); if (LV.miss >= 4) k.push('cold'); if (S.quarter === 1 && S.clock > S.qlen * 0.62) k.push('early'); if (tot >= 20 && ma <= 4) k.push('close'); if (ma >= 12) k.push('lead'); if (S.quarter >= 4) k.push('late'); if (Math.max(...S.run) >= 7) k.push('run');
  if (PID[h.name] != null && Math.random() < 0.4 && chatter('pl', { id: 'pl' + PID[h.name], max: room })) return; if (k.length && Math.random() < 0.7 && chatter(pick(k), { max: room })) return; chatter('live', { max: room });
}
// 節間、暫停：從真的數據裡挑一兩樣講
function statLines(n = 2) {
  const A = [], all = [...roster[0], ...roster[1]], top = all.slice().sort((a, b) => b.st.pts - a.st.pts)[0], x = S.stats; if (top && top.st.pts >= 6 && top.st.pts > Math.max(...all.filter(p => p !== top).map(p => p.st.pts))) A.push([[['top', 'n', 'scored', top.st.pts, 'pts']], { p: top }]);
  const rb = [0, 1].map(t => roster[t].reduce((s, p) => s + p.st.reb, 0)); if (Math.abs(rb[0] - rb[1]) >= 4) { const w = rb[0] > rb[1] ? 0 : 1; A.push([[['t:treb', rb[w], 'bi', rb[1 - w]]], { team: w }]); }
  for (let t = 0; t < 2; t++) { if (x[t].tov >= 6) A.push([[['t:ttov', x[t].tov, 'times']], { team: t }]); if (x[t].fga >= 8) { const q = Math.round(100 * x[t].fgm / x[t].fga); if (q <= 36 || q >= 55) A.push([[['t:tfg', q]], { team: t }]); } }
  A.sort(() => Math.random() - 0.5); return A.slice(0, n);
}
const chain = (L, end) => () => { const c = L.shift(); if (!c) { end && end(); return; } if (!live(c[0], { ...c[1], pri: 6, ttl: 2.5, gap: 0, must: true, then: [chain(L, end)] })) chain(L, end)(); };
// 節間、賽後
function pbpBreak() {
  lvSave(); const q = S.quarter, w = S.score[0] > S.score[1] ? 0 : 1, over = q >= 4 && S.score[0] !== S.score[1], in_ = () => S.phase === 'break' || S.phase === 'over'; TK.d = null; const rd = () => { const r = scoreSeq(); if (r) live(r[0], { ...r[1], pri: 6, ttl: 3, then: [] }); return r; };
  if (!over) { cast(['e' + Math.min(q, 4)], { pri: 7, ttl: 3, yell: q >= 4 ? 'wow' : null, then: [() => { const r = scoreSeq(), nx = () => talk(q === 1 ? 'q1' : q === 2 ? 'half' : q === 3 ? 'q3' : 'ot', { pri: 6, ok: in_, wait: 0.4, gap: 60 }); const st = chain(statLines(q === 2 ? 2 : 1), nx); if (r && q < 4) live(r[0], { ...r[1], pri: 6, ttl: 3, then: [st] }); else st(); }] }); return; }
  const m = Math.abs(S.score[0] - S.score[1]), mvp = S.mvp, end = () => talk(q > 4 ? 'eot' : m <= 8 ? 'eclose' : 'ebig', { pri: 6, ok: in_, wait: 0.5, gap: 60 }), hi = Math.max(...S.score), lo = Math.min(...S.score);
  const mv = () => { if (!(mvp && PID[mvp.name] != null && cast(['mvp:p'], { p: mvp, pri: 6, ttl: 2, then: [() => { if (!live([['n', 'has', mvp.st.pts, 'pts']], { p: mvp, pri: 6, ttl: 2, gap: 0, must: true, then: [() => { if (!talk('mvp', { pri: 6, ok: in_, then: end, gap: 60 })) end(); }] })) end(); }] }))) end(); };
  cast(['win_t'], { team: w, pri: 7, ttl: 3, yell: 'wow', ypr: 1, then: [[['grats_t'], { team: w, pri: 6, ttl: 3, then: [() => { if (hi > 120 || !live([['now', hi, 'bi', lo], [hi, 'bi', lo]], { pri: 6, ttl: 2, gap: 0, must: true, then: [mv] })) mv(); }] }]] });
}
