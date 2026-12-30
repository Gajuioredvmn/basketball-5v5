
// ================= 換防：協防之後的輪轉、快攻回防 =================
// 「誰防誰」記在對位表裡（S.dmap＝我方防守、S.dmapB＝對方防守：第 i 個人現在防對方第幾個；沒有表就是照位置對位），一律用 guardOf／manOf 查。
// 這個檔決定什麼時候改這張表：
//   一、對方把球傳出去的那一刻（rotateOnPass）。有人離開自己的人去補防之後，球分到被放掉的那個人手上時，離他最近的隊友去撲，補防的人改去顧那個隊友丟下的人。
//      原本每個人只認自己的對位：補防的人要從籃下一路跑回外線，到的時候對方已經出手了。
//   二、攻守轉換的那一刻（transMatch）。照每個人當下站的位置重新分配：擋得到球的人去擋球，不是「原本對位的那個人」從後面追。
// 玩家操作的人不會因此被換掉（控制權不變）；他還在顧自己的人時，那個人也不會被分給別人。

const PERM5 = (() => { const out = [], a = [0, 1, 2, 3, 4], f = k => { if (k === 5) { out.push(a.slice()); return; } for (let i = k; i < 5; i++) { [a[k], a[i]] = [a[i], a[k]]; f(k + 1); [a[k], a[i]] = [a[i], a[k]]; } }; f(0); return out; })();

// 跑到離 (x, z) 剩 r 公尺要幾秒：起步加速每秒約 6 公尺，正往那邊跑就快，往反方向跑要先煞住
function eta(q, x, z, r = 0) {
  const dx = x - q.pos.x, dz = z - q.pos.z, l = hyp(dx, dz); let d = l - r; if (d <= 0) return 0;
  const a = 6, vm = RUN * SPRINT * q.spd * 0.96; let v = clamp((q.vel.x * dx + q.vel.z * dz) / l, -5, vm), t = 0.12;
  if (v < 0) { t += -v / a; d += v * v / (2 * a); v = 0; }
  const d1 = (vm * vm - v * v) / (2 * a); t += d < d1 ? (Math.sqrt(v * v + 2 * a * d) - v) / a : (vm - v) / a + (d - d1) / vm;
  return t + (downed(q) ? 1.3 : 0) + (q.landT > 0 ? 0.25 : 0) + (airborne(q) ? 0.4 : 0) + (q.slowT > 0 ? Math.min(0.6, q.slowT) : 0);
}

// 重新分配：need[j]＝對方第 j 個人現在該有人到的那一點 {x, z, r, w（多急）, t（第 i 個人要多久，不給就用跑到那一點的時間）}。
// 五個人的所有分法都算一遍，挑「急的地方先有人到」的；跟現在差不多就不動，免得換來換去
function assign(t, need, gain, free) {
  const cur = dmapOf(t) || [0, 1, 2, 3, 4], C = teams[t].map((q, i) => need.map((n, j) => {
    if (!free && isUser(q) && j !== cur[i] && eta(q, need[cur[i]].x, need[cur[i]].z, need[cur[i]].r) < 1.1) return 99;   // 玩家還在顧自己的人：不動他的
    const s = n.t ? n.t(q) : eta(q, n.x, n.z, n.r); return n.w * Math.pow(s, 1.6) + (j === cur[i] ? 0 : 0.1);
  }));
  const sum = m => m.reduce((a, j, i) => a + C[i][j], 0), now = sum(cur); let best = null, bc = now - gain;
  for (const m of PERM5) { const c = sum(m); if (c < bc) { bc = c; best = m; } }
  if (!best) return false;
  teams[t].forEach((q, i) => { if (best[i] !== cur[i]) { q.swAt = S.gameT; q.closeT = 0; q.d3o = null; } });
  if (t) S.dmapB = best.slice(); else S.dmap = best.slice();
  return true;
}

// 玩家自己上去守持球的人：其他四個電腦隊友馬上重新分剩下的四個人，離誰近就去顧誰，不會兩個人擠在球旁邊、另一個對手沒人守
function userTook(c, h) {
  const t = c.team, bx = basketX(h.team), old = manOf(c);
  const need = teams[h.team].map(m => { if (m === h) return { x: h.pos.x, z: h.pos.z, r: 1, w: 6, t: q => q === c ? 0 : 4 }; const d = distB(m); return { x: lerp(m.pos.x, bx, 0.12), z: m.pos.z * 0.88, r: 0.8, w: d < 4 ? 1.5 : d < 9.2 ? 1.1 + (m.three >= 0.95 ? 0.2 : 0) : 0.5 }; });
  if (!assign(t, need, -9, true)) { const n = t ? 'dmapB' : 'dmap', m = S[n] || (S[n] = [0, 1, 2, 3, 4]), g = guardOf(h), a = m[c.idx]; m[c.idx] = m[g.idx]; m[g.idx] = a; g.swAt = S.gameT; }
}
// 傳球出手的那一刻：接球的人最急，其他人照「離籃框多近、離球多遠」排
function rotateOnPass() {
  const ps = ball.state === 'pass' ? ball.pass : null; if (!ps || ps === S.rotP) return; S.rotP = ps;
  const to = ps.to; if (S.phase !== 'live' || !S.fc || !to || ps.lob || to.team !== S.poss) return;
  const t = 1 - to.team; if (S.defense[t] === 'zone') return;   // 區域聯防照區域站位
  const bx = basketX(to.team), cx = ps.tgt ? ps.tgt.x : to.pos.x, cz = ps.tgt ? ps.tgt.z : to.pos.z, g = guardOf(to), cd = hyp(bx - cx, cz) || 1;
  if (g && eta(g, cx + (bx - cx) / cd * 0.9, cz - cz / cd * 0.9, 0.4) < (ps.T || 0.35) + 0.25) return;   // 原本防他的人球到之後 0.25 秒內就到得了：不換。一般外線傳導每傳一次就換一次的話，看起來像大家在亂跑
  const need = teams[to.team].map(m => {
    const px = m === to ? cx : m.pos.x + m.vel.x * 0.3, pz = m === to ? cz : m.pos.z + m.vel.z * 0.3, dx = bx - px, dz = -pz, d = hyp(dx, dz) || 1;
    if (m === to) return { x: px + dx / d * 0.9, z: pz + dz / d * 0.9, r: 0.25, w: 2.4 };
    const far = hyp(px - cx, pz - cz), sag = d < 3.5 ? 0.25 : clamp(0.045 * far, 0.12, 0.42);   // 離球越遠可以縮得越進來
    return { x: px + dx * sag, z: pz + dz * sag, r: 0.7, w: d < 3.5 ? 1.5 : clamp(1.05 - 0.06 * far, 0.4, 0.8) };
  });
  assign(t, need, 0.3);
}

// 攻守轉換：p 剛把球搶過去往前場跑。擋球的人＝在他到籃下之前最早擋得到他前面的那個；其他人照各自要跑去的路線分
const laneEnd = (t, m) => { const R = transRoles(t, ball.holder); if (!R || !R.has(m)) return null; const k = R.get(m), hs = S.trans.side || 1; return k < 2 ? toWorldZ(t, 1.5, (k ? 1 : -1) * 6.7) : k === 2 ? toWorldZ(t, 1.2, -hs) : toWorldZ(t, 8.2, -hs * 2.8); };
function transMatch(p) {
  const t = 1 - p.team, bx = basketX(p.team), s = S.attack[p.team], hd = distB(p), ux = (bx - p.pos.x) / (hd || 1), uz = -p.pos.z / (hd || 1), V = 5.2;
  const stop = q => { const T = hd / V + 0.35; for (let k = 0.25; k < T; k += 0.15) { const l = Math.max(0, k - 0.35) * V + 1.1; if (l > hd - 0.8) break; if (eta(q, p.pos.x + ux * l, p.pos.z + uz * l, 0.35) <= k) return k; } return T + 0.8 + 0.35 * eta(q, bx - s * 1.5, 0); };
  const LN = [[7.6, 0], [1.6, 6.4], [1.6, -6.4], [6.8, 3.4], [1.3, 0.8]];   // 跟 offenseSpot 快攻的跑位同一組
  assign(t, teams[p.team].map(m => {
    if (m === p) return { x: p.pos.x + ux * 1.1, z: p.pos.z + uz * 1.1, r: 0.3, w: 2, t: stop };
    const g = laneEnd(p.team, m) || toWorld(p.team, LN[m.idx][0], LN[m.idx][1]), ex = g.x - m.pos.x, ez = g.z - m.pos.z, e = hyp(ex, ez) || 1, k = Math.min(1, 9 / e), x = m.pos.x + ex * k, z = m.pos.z + ez * k;   // 一秒半後大概在哪
    return { x: lerp(x, bx, 0.3), z: z * 0.7, r: 0.8, w: distB(m) < hd - 1 ? 1.1 : 0.55 };
  }), 0.3, true);   // 這一刻玩家本來就要接手防持球人的那個，不用保留他原本操作的人
}

// 回防狀態 S.back：從攻守轉換開始，到「球被擋下來、人也都退到球前面」為止。
// 不能用進攻那邊的快攻計時 S.trans（只有 4.5 秒）：長人自己運球過半場就要四秒多，時間一到守籃下的人跟著自己的人跑出去，籃下又空了
function backState(dt) {
  const B = S.back; if (!B) return;
  if (S.phase !== 'live' || S.poss !== B.team || S.gameT - B.t0 > 10) { S.back = null; return; }
  const h = ball.holder; if (!h || h.team !== B.team) return;
  const bx = basketX(B.team), hd = distB(h), into = ((bx - h.pos.x) * h.vel.x - h.pos.z * h.vel.z) / (hd || 1), g = guardOf(h);
  const n = teams[1 - B.team].filter(q => solid(q) && !downed(q) && distB(q, B.team) < hd - 0.3).length;
  const set = S.fc && into < 3 && n >= 4 && g && distB(g, B.team) < hd && hyp(g.pos.x - h.pos.x, g.pos.z - h.pos.z) < 2.8;   // 光是有人在他前面倒退跑不算擋住，要他真的慢下來
  B.q = set ? (B.q || 0) + dt : 0; if (B.q > 0.25) S.back = null;   // 之後由弱側低位（pickLow）接手
}

// 對方快攻時各自該去哪（回傳 null＝照平常防守站位）：
//   擋球的人被甩在後面：不跟在屁股後面追，直接往他和籃框之間的前面跑。
//   離自己籃框最近的隊友守籃下，一直到回防結束。
//   其他人還沒退到球前面就先往籃下跑，到了再去找自己的人。
function transSpot(p) {
  const T = S.back, t = p.team, o = 1 - t; if (!T || T.team !== o) return null;   // 區域聯防也一樣先退回來，退到球前面才去站區域
  const h = ball.holder && ball.holder.team === o ? ball.holder : null, B = (h || ball).pos, bx = basketX(o), s = S.attack[o], rd = q => hyp(q.pos.x - bx, q.pos.z), hd = hyp(B.x - bx, B.z), g = h ? guardOf(h) : null, L = hd || 1, ux = (B.x - bx) / L, uz = B.z / L;
  if (p === g) {
    if (rd(p) < hd - 0.5) return null;
    const k = clamp(0.3 + 0.08 * (rd(p) - hd), 0.3, 0.6); return { x: lerp(B.x, bx, k), z: B.z * (1 - k), spd: 1, sprint: true, run: true, face: h };
  }
  let last = null, ld = 99; for (const q of teams[t]) { if (q === g || isUser(q) || !solid(q) || downed(q) || q.closeT > 0) continue; const d = rd(q) - (T.rim === q ? 1.5 : 0); if (d < ld) { ld = d; last = q; } }
  T.rim = last;
  if (p === last) {
    const r = clamp(0.9 + 0.09 * hd, 1.2, 2.2), x = bx + ux * r, z = uz * r, e = hyp(x - p.pos.x, z - p.pos.z); return { x, z, spd: 1, sprint: e > 1.2, run: e > 0.6, face: h };   // 球還遠就站在框前兩公尺，越近退得越靠框
  }
  if (S.defense[t] !== 'press' && rd(p) > hd - 0.6) { const m = manOf(p);
    // 籃下和球前面已經有兩個人了：不再往禁區擠，直接跑去自己人和籃框中間。原本退守的人全擠進禁區，跟在後面的射手接到球時身邊四公尺沒有人
    if (!globalThis.OLDBREAK && S.defense[t] === 'man' && teams[t].filter(q => q !== p && solid(q) && !downed(q) && rd(q) < hd - 0.6).length >= 2) { const k = clamp(0.3 - 0.012 * rd(m), 0.14, 0.26), mx = m.pos.x + m.vel.x * 0.35, mz = m.pos.z + m.vel.z * 0.35; return { x: lerp(mx, bx, k), z: mz * (1 - k), spd: 1, sprint: true, run: true, face: h }; }
    return { x: bx - s * 2.6, z: clamp(m.pos.z * 0.3, -2.2, 2.2), spd: 1, sprint: true, run: true, face: h }; }
  return null;
}

// 自己隊出手的時候：離籃框最遠的兩個外圍球員不等結果就先往回退，一個退到中線後面、一個退到弧頂外面，免得籃板一被抓走後場沒有人。
// 出手的人、玩家操作的人、去搶籃板的長人、以及球就掉在身邊的人不算
function getBack(p) {
  if (S.phase !== 'live' || S.poss !== p.team || !S.fc || ball.holder || p.role >= 3 || isUser(p)) return null;
  const sh = ball.shot; if (!sh || sh.kind === 'ft' || sh.shooter === p || !(ball.missed || (ball.state === 'shot' && sh.t > 0.12))) return null;
  const r = q => distB(q), L = teams[p.team].filter(q => q !== sh.shooter && q.role < 3 && !isUser(q) && solid(q) && !downed(q) && r(q) > 4.2).sort((a, b) => r(b) - r(a)), i = L.indexOf(p);
  if (i < 0 || i > (clubAI(p.team).glass ? 0 : 1)) return null;   // 搶籃板的球隊只留一個人回防：搶得多，也比較容易被快攻
  const w = toWorld(p.team, i ? 9.8 : 14.2, clamp(p.pos.z * 0.45, -3.2, 3.2)), e = hyp(w.x - p.pos.x, w.z - p.pos.z);
  return { x: w.x, z: w.z, spd: i ? 0.8 : 1, sprint: !i && e > 2 };
}

// 有人去補防時，離「被放掉的那個人」最近的隊友先往他那邊靠（站在他和自己的人中間），球真的傳過去才換防
function rotFor(h, helper, old) {
  const man = manOf(helper), prim = guardOf(h); let rot = null, best = 99;
  for (const q of teams[helper.team]) { if (q === prim || q === helper || !solid(q) || downed(q) || isUser(q)) continue; const own = manOf(q), c = hyp(q.pos.x - man.pos.x, q.pos.z - man.pos.z) + 0.48 * hyp(own.pos.x - man.pos.x, own.pos.z - man.pos.z) - (old && old.rot === q ? 0.75 : 0); if (c < best) { best = c; rot = q; } }
  return rot;
}

// 進攻時防自己的人離開去協防、或站得太遠：不站在原地等，趁籃下沒人往裡切要球。
// 射手站在三分線外就多半留著等球（切進去反而把防守的人帶進禁區）；路上或籃下有人等著就不切；其他條件跟一般空切一樣（canCut：同時只有一個人切、持球人沒有在攻籃框、沒有正在跑的掩護）
function freeCut(p, dt) {
  const h = ball.holder; if (!h || h === p || h.team !== p.team || !S.fc || S.play[p.team] === 'post' || p.vcutT > 0 || p.cutting > 0 || p.post || isUser(p)) return;
  const d = distB(p); if (d < 3.6 || nearestOpp(p)[1] < 2.4) { p.freeT = 0; return; }
  p.freeT = (p.freeT || 0) + dt; if (p.freeT < 0.35 || !canCut(p)) return;
  const ux = (basketX(p.team) - p.pos.x) / d, uz = -p.pos.z / d;
  for (const o of opp(p)) { if (downed(o)) continue; const ex = o.pos.x - p.pos.x, ez = o.pos.z - p.pos.z, t = ex * ux + ez * uz; if (t > 0.3 && t < d + 0.5 && Math.abs(ex * uz - ez * ux) < 1.2) return; }
  if (Math.random() < dt * (isThreeSpot(p.pos.x, p.pos.z, p.team) && p.three >= 0.95 ? 0.4 : 1.8)) { p.cutting = 1.6; p.cutSide = clamp(p.pos.z * 0.15, -1, 1); p.freeT = 0; }
}
