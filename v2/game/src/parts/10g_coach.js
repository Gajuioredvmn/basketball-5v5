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
// 對方全場緊迫、球還沒過半場：不要四個人都跑到前場去。一個人留在球的旁邊接應、一個站中圈、兩個人拉到前場底角
function breakPress(p) {
  const h = ball.holder, t = p.team; if (S.fc || S.phase !== 'live' || S.poss !== t || S.defense[1 - t] !== 'press' || !h || h === p || h.team !== t || S.trans && S.trans.team === t || globalThis.NOBOOK === t || globalThis.NOBOOK === 2) return null;
  const s = S.attack[t], L = teams[t].filter(q => q !== h).sort((a, b) => a.role - b.role), i = L.indexOf(p), z = h.pos.z > 0 ? -1 : 1;
  if (i === 0) return { x: clamp(h.pos.x - s * 0.6, -HX + 1, HX - 1), z: clamp(h.pos.z + z * 5.4, -6.4, 6.4), run: true }; if (i === 1) return { x: s * Math.min(s * h.pos.x + 5.6, 1.5), z: z * 0.8, run: true };
  const w = toWorld(t, i === 2 ? 7.2 : 1.8, i === 2 ? -z * 5.6 : z * 4.6); return { x: w.x, z: w.z, run: true };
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
function pickDefense(t) { const R = S.co ? S.co.def[t] : {}, pri = { man: [1.15, 1.9], zone: [1.22, 0.9 * (clubAI(t).zone ?? 1)], press: [1.25, 0.35 + (clubAI(t).press || 0) * 2] }; let sum = 0; const L = []; for (const k in pri) { const r = R[k] || { n: 0, p: 0 }, m = (r.p + pri[k][0] * 6) / (r.n + 6), w = pri[k][1] * Math.exp(-3.2 * (m - 1.15)); L.push([k, w]); sum += w; } let r = Math.random() * sum; for (const [k, w] of L) if ((r -= w) <= 0) return k; return 'man'; }
