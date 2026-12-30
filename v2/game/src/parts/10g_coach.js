// ================= 教練：發球戰術、破緊迫、最後一擊、比賽中的學習 =================
// 前場發球：四個人先站好隊形，球一到發球的人手上就開跑（資料在 playbook.js 的 IBOOK）
function ibPlan() {
  const ib = S.ib; if (!ib || !S.ibFront || S.mode === 'practice' || S.mode === 'tutorial' || globalThis.NOBOOK === ib.team || globalThis.NOBOOK === 2) return null; if (ib.play !== undefined) return ib.play;
  const at = Math.abs(ib.spot.x) > HX - 0.2 ? 'baseline' : 'side', L = teams[ib.team].filter(q => q !== ib.thrower && !downed(q)); if (L.length < 4) return ib.play = null; const ids = Object.keys(IBOOK).filter(k => IBOOK[k].at === at), id = pick(ids);
  L.sort((a, b) => a.role - b.role); return ib.play = { id, P: IBOOK[id], m: ib.spot.z >= 0 ? 1 : -1, who: { 1: L[0], S: L[1], F: L[2], B: L[3] }, slot: new Map([[L[0], '1'], [L[1], 'S'], [L[2], 'F'], [L[3], 'B']]) };
}
function ibSpot(p) {
  const K = ibPlan(), ib = S.ib; if (!K) return null; const s = K.slot.get(p); if (!s) return null; let a = K.P.start[s]; const t = ib.step === 'wait' && ib.at || ib.step === 'passed' ? ib.pt = (ib.pt || 0) + (p === K.who[1] ? S.dt || 0 : 0) : 0; if (t > 0) for (const [w, g] of K.P.go) if (t > w && g[s]) a = g[s];
  const u = Math.max(0.9, a[0]), w = toWorld(p.team, u, a[1] * K.m), d = hyp(w.x - p.pos.x, w.z - p.pos.z); return { x: w.x, z: w.z, spd: a[2] === 'run' || d > 3 ? 1 : 0.75, sprint: a[2] === 'run' && d > 1.4, run: true };
}
// 發球的人（電腦）看誰有機會：有好機會馬上給，沒有就給安全的人
function ibRead(th, t) {
  const K = ibPlan(); if (!K) return null; let best = null, bv = 1.18, safe = null, so = 0.9;
  for (const q of teams[th.team]) { if (q === th || q.action || !inboundOption(q)) continue; const L = hyp(q.pos.x - th.pos.x, q.pos.z - th.pos.z), open = nearestOpp(q)[1]; if (L < 1.6 || L > 12 || !laneClear(th, q)) continue; const v = passWorth(th, q); if (v > bv && open > 1.1) { bv = v; best = q; } const o = open + (q === K.who[K.P.safe] ? 0.8 : 0) - (L > 8 ? 0.6 : 0); if (o > so) { so = o; safe = q; } }
  return best || (t > 2.3 ? safe : null);
}
// ================= 全場緊迫 =================
// 只有對方從自己後場發球時才壓得成：發球那一刻就站好壓上去，三個人往前、兩個人留在後面顧籃下。
// 原本不管什麼時候都會壓，而且發球時五個人先退回前場，對方一接到球又全部折返衝回去；進攻方也四個人跟著跑回來，十個人擠在後場
const backIn = (o, x) => x * S.attack[o] < -1;
function pressing(t) {
  if (t < 0 || S.defense[t] !== 'press') return false; const o = 1 - t; if (S.poss !== o) return false;
  if (S.phase === 'dead') return !!S.next && S.next !== 'end' && !S.next.ft && S.next.team === o && backIn(o, S.next.x ?? 0);
  if (S.phase === 'inbound') return !!S.ib && S.ib.team === o && !S.ibFront;
  return S.phase === 'live' && !S.fc && !!S.prs && S.prs.t === t;
}
// 這一波的分工（發球開始時排好，中途不換）：進攻方 發球 T、接球 R、中圈接應 M，另外兩個留在前場；防守方 前三個壓上去，後兩個留守
function pressPlan(t) {
  const o = 1 - t, ib = S.phase === 'inbound' ? S.ib : null; if (S.prs && S.prs.t === t && (!ib || S.prs.ib === ib)) return S.prs;
  const A = teams[o], T = ib && ib.thrower, Rv = ib ? ib.receiver : A[0], rest = A.filter(q => q !== T && q !== Rv).sort((a, b) => a.role - b.role), M = rest[0];
  const D = teams[t].slice().sort((a, b) => a.role - b.role), g = guardOf(Rv), up = [g, ...D.filter(q => q !== g)].slice(0, 3);
  const K = { t, ib, T, R: Rv, M, up, back: D.filter(q => !up.includes(q)) }; if (ib) S.prs = K; return K;
}
// 對方發球前決定這一波要不要壓。電腦隊只在兩種時候壓：第四節末段落後，或是防守見長的球隊（roster.js 的 ai.press）在進球之後偶爾壓一波；壓完就回到原本的守法
function pressCall(next) {
  if (!next || next === 'end' || next.ft || S.pCalled === next || !(next.team >= 0)) return; S.pCalled = next; S.prs = null; const t = 1 - next.team; if (!(t === 1 || AUTO) || S.tacBy && S.tacBy[t] || LINK.vs) return;
  const B = S.defB || (S.defB = ['man', 'man']); if (S.defense[t] === 'press') S.defense[t] = B[t] === 'press' ? 'man' : B[t]; if (!backIn(next.team, next.x ?? 0)) return;
  const late = S.quarter >= 4 && S.clock < S.qlen * 0.3 && S.score[t] < S.score[next.team] - 2;
  if (late || next.live && S.clock > 12 && Math.random() < (clubAI(t).press || 0)) { B[t] = S.defense[t]; S.defense[t] = 'press'; if (t === 1 && !AUTO) cast(['press_t'], { team: 1, pri: 2, ttl: 5, cd: 80, cdk: 'def' }); }
}
function pressSpot(p) {
  const t = p.team, o = 1 - t, K = pressPlan(t), i = K.up.indexOf(p); if (i < 0) return null;   // 留在後面的兩個人照平常守
  const s = S.attack[o], h = ball.holder, live = S.phase === 'live', C = live ? h && h.team === o ? h : ball.state === 'pass' && ball.pass && ball.pass.to.team === o ? ball.pass.to : null : K.R, man = manOf(p); if (!C) return live ? null : undefined;
  const at = q => q.pos.x * s, prim = live ? guardOf(C) === p : i === 0, side = C.pos.z >= 0 ? 1 : -1, run = true;
  // 球已經過了他：不要留在後面追球，回去守籃下
  if (live && !prim && at(p) < at(C) - 0.8) return null;
  if (prim) return { x: C.pos.x + C.vel.x * 0.18 + s * (live ? 1.05 : 1.4), z: C.pos.z + C.vel.z * 0.18, face: h || C, run };
  if (live && h === C) {   // 包夾：球在邊線旁、離他夠近的那一個過去
    let q0 = null, qd = 5.5; for (const q of K.up) { if (guardOf(h) === q || downed(q) || at(q) < at(h) - 0.6) continue; const d = hyp(q.pos.x - h.pos.x, q.pos.z - h.pos.z); if (d < qd) { qd = d; q0 = q; } }
    if (q0 === p && (Math.abs(h.pos.z) > HZ - 3.2 || S.bcT > 5)) return { x: h.pos.x + s * 0.5, z: h.pos.z - side * 0.9, face: h, run };
  }
  if (man !== C && at(man) < 1.5 && at(man) > at(C) - 1 && man !== K.T) return { x: man.pos.x + (C.pos.x - man.pos.x) * 0.3, z: man.pos.z + (C.pos.z - man.pos.z) * 0.3, face: C, run };   // 自己的人也在後場：站在他和球中間，不讓他接
  const first = K.up.filter(q => q !== p && !(live ? guardOf(C) === q : q === K.up[0])).every(q => K.up.indexOf(q) > i);
  return { x: s * clamp(at(C) + (first ? 3.8 : 7.6), -9, first ? -1 : 1.4), z: C.pos.z * (first ? 0.15 : 0.35) - (first ? side * 1.2 : 0), face: C, run };
}
// 進攻方破緊迫：接球的人旁邊一個（發球的人踏進場就是）、中圈一個，另外兩個留在前場把防守拉開。已經在前場的人不用跑回來
function breakPress(p) {
  const t = p.team; if (S.poss !== t || !pressing(1 - t) || globalThis.NOBOOK === t || globalThis.NOBOOK === 2) return null;
  const K = pressPlan(1 - t), h = ball.holder, live = S.phase === 'live', C = live ? h && h.team === t ? h : ball.state === 'pass' && ball.pass ? ball.pass.to : null : K.R, s = S.attack[t]; if (!C || p === C || !live && (p === K.R || p === K.T)) return null;
  const at = C.pos.x * s, z = C.pos.z > 0 ? -1 : 1, deep = teams[t].filter(q => q !== K.T && q !== K.R && q !== K.M);
  if (p === K.M) return { x: s * (live ? clamp(at + 5.6, -4.5, 1.5) : -3), z: z * (live ? 0.8 : 1.8), run: true };
  if (p === K.T) return { x: s * Math.max(-HX + 1.2, at - (C === K.R ? 0.6 : 2.6)), z: clamp(C.pos.z + z * 5.4, -6.4, 6.4), run: true };
  if (p === K.R) return { x: s * clamp(at - (C === K.T ? -3 : 0.4), -HX + 1.2, 1.5), z: clamp(C.pos.z + z * 5, -6.4, 6.4), run: true };
  const i = deep.indexOf(p), w = toWorld(t, i ? 1.8 : 7.2, i ? z * 4.6 : -z * 5.6); return { x: w.x, z: w.z, run: true };
}
// 被兩個人夾：馬上找空的人傳
function beatTrap(p) { const n = opp(p).filter(q => !downed(q) && hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 2.0).length; if (n < 2 || S.fc || p.holdT < 0.25) return null; let b = null, bo = 1.5; for (const q of teams[p.team]) { if (q === p || !laneClear(p, q) || hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z) > 13) continue; const o = nearestOpp(q)[1]; if (o > bo) { bo = o; b = q; } } return b; }
// 每一節最後一波：比賽時間比進攻時間短，領先、平手或只差一球就把時間磨掉，剩八秒才發動
const lastShot = t => S.clock > 8.2 && S.clock < 23 && S.clock <= S.shotClock + 0.6 && S.fc && !(S.quarter >= 4 && S.score[t] < S.score[1 - t] - 3);
// ---- 比賽中的學習：每回合結束記下這一波用哪招、對方哪種防守、拿幾分。有效的多用，被守死的少用；防守也一樣，失分多的守法就換掉 ----
function coachStart() { S.co = { pt: -1, s0: 0, used: [null, null], play: [{}, {}], def: [{}, {}] }; }
function coachTick() {
  if (!S.co) coachStart(); const C = S.co; if (S.poss === C.pt || S.poss < 0) return; const t = C.pt; if (t >= 0) {
    const pts = clamp(S.score[t] - C.s0, 0, 4), id = C.used[t], df = C.df || 'man'; if (id) { const M = C.play[t]; M[id] = clamp((M[id] ?? 1) * Math.exp(0.22 * (pts - 1.15)), 0.4, 2.4); for (const k in M) if (k !== id) M[k] += (1 - M[k]) * 0.04; }
    const R = C.def[1 - t], r = R[df] || (R[df] = { n: 0, p: 0 }); r.n = r.n * 0.96 + 1; r.p = r.p * 0.96 + pts;
  } C.pt = S.poss; C.s0 = S.score[S.poss]; C.used[S.poss] = null; C.df = S.defense[1 - S.poss];
}
// 換防守：平均失分低的守法機會大（各有 6 個回合份量的起始值，樣本少時不會亂跳）
function pickDefense(t) { const R = S.co ? S.co.def[t] : {}, pri = { man: [1.15, 1.9], zone: [1.22, 0.9 * (clubAI(t).zone ?? 1)] }; let sum = 0; const L = []; for (const k in pri) { const r = R[k] || { n: 0, p: 0 }, m = (r.p + pri[k][0] * 6) / (r.n + 6), w = pri[k][1] * Math.exp(-3.2 * (m - 1.15)); L.push([k, w]); sum += w; } let r = Math.random() * sum; for (const [k, w] of L) if ((r -= w) <= 0) return k; return 'man'; }
