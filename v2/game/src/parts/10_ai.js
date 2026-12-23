
// ================= AI =================
// ================= AI =================
const SPOTS = [[7.9, 0], [6.1, 5.0], [6.1, -5.0], [1.0, 7.05], [1.6, -2.95]];
function toWorld(team, u, v) { const s = S.attack[team]; return { x: s * BASKET_X - s * u, z: v }; }
function offenseSpot(p) {
  if (p.cutting > 0) return toWorld(p.team, 1.1, p.cutSide);
  // 快攻：兩翼沿邊線衝到底角／側翼，大個子一個衝籃下、一個在後面跟
  const tr = S.trans;
  if (tr && tr.team === p.team && ball.holder !== p) {
    const lane = [[7.6, 0], [1.6, 6.4], [1.6, -6.4], [6.8, 3.4], [1.3, 0.8]][p.idx];
    return toWorld(p.team, lane[0], lane[1]);
  }
  if (p.vcutT > 0) { const base = SPOTS[p.idx]; return p.vcutT > 0.6 ? toWorld(p.team, Math.max(1.2, base[0] - 2.4), base[1] * 0.75) : toWorld(p.team, base[0] + 0.4, base[1] * 1.05); }
  const scr = S.screen[p.team];
  if (scr && scr.screener === p) {
    if (scr.stage === 'roll') return toWorld(p.team, 1.4, clamp(p.pos.z * 0.3, -1.2, 1.2));
    return { x: scr.spot.x, z: scr.spot.z };
  }
  let [u, v] = SPOTS[p.idx];
  const h = ball.holder;
  const play = S.play[p.team];
  const bs = h ? (h.pos.z >= 0 ? 1 : -1) : 1;
  if (play === 'post') {
    if (p.role === 4) { u = 1.7; v = bs * (KEY_HALF + 0.5); }
    else if (p.role === 3) { u = 5.4; v = -bs * 1.8; }
    else if (p.idx === 2) { u = 1.0; v = -bs * 7.05; }
  } else if (play === 'pnr') {
    if (p.role === 3) { u = 1.0; v = 7.05; } else if (p.idx === 2) { u = 1.0; v = -7.05; }
  } else if (play === 'three' && (p.idx === 1 || p.idx === 2)) {
    // 射手繞掩護：在籃下與側翼／底角之間來回
    p.runT = (p.runT || 0) + S.dt;
    const ph = Math.floor((p.runT + p.idx * 1.6) / 3.2) % 2;
    const sd = p.idx === 1 ? 1 : -1;
    if (ph === 0) { u = 1.6; v = sd * 1.9; } else { u = p.idx === 1 ? 6.6 : 0.9; v = sd * (p.idx === 1 ? 4.6 : 7.0); }
  } else if (play === 'three' && p.role >= 3) { u = 4.2; v = (p.role === 3 ? 1 : -1) * 3.0; }
  let w = toWorld(p.team, u, v);
  if (h && h !== p && h.team === p.team) {
    const d = hyp(h.pos.x - w.x, h.pos.z - w.z);
    if (d < 2.8) { const away = Math.sign(v - h.pos.z) || 1; w = toWorld(p.team, Math.max(1.0, u - 1.5), clamp(v + away * 2.6, -7.1, 7.1)); }
  }
  if (p.relocT > 0) w = toWorld(p.team, clamp(u + p.reloc[0], 0.9, 8.2), clamp(v + p.reloc[1], -7.1, 7.1)); // 傳球後換位置
  // 拉開空間：跟隊友站太近（3m 內）就往外推開
  for (const t of teams[p.team]) {
    if (t === p || t === h) continue;
    const dx = w.x - t.pos.x, dz = w.z - t.pos.z, d = hyp(dx, dz);
    if (d < 3.0 && d > 0.01) { const k = (3.0 - d) * 0.6; w = { x: w.x + dx / d * k, z: clamp(w.z + dz / d * k, -7.2, 7.2) }; }
  }
  // 原本站三分線外的人，推開後也要留在線外（射手不要被擠進線內）
  const base = toWorld(p.team, u, v);
  if (isThreeSpot(base.x, base.z, p.team) && !isThreeSpot(w.x, w.z, p.team)) {
    const bx2 = basketX(p.team), dx = w.x - bx2, dz = w.z, dd = hyp(dx, dz) || 1;
    if (Math.abs(dz) >= THREE_SIDE - 0.3 && Math.abs(dx) < 4.2) w = { x: w.x, z: Math.sign(dz) * 7.05 };
    else w = { x: bx2 + dx / dd * 7.75, z: clamp(dz / dd * 7.75, -7.2, 7.2) };
  }
  // 3 秒：在禁區待太久就出來
  if (p.keyT > 1.6) w = { x: w.x, z: (p.pos.z < 0 ? -1 : 1) * (KEY_HALF + 0.7) };
  return w;
}
function zoneSpot(p) {
  const h = ball.holder, offT = 1 - p.team;
  const Z = [[6.3, 2.0], [6.3, -2.0], [2.6, 4.4], [2.6, -4.4], [1.6, 0]];
  const [u, v] = Z[p.idx];
  const w = toWorld(offT, u, v);
  const bp = h ? h.pos : ball.pos;
  // 整個區域往球的方向移動
  const dx = clamp((bp.x - w.x) * 0.25, -1.4, 1.4), dz = clamp((bp.z - w.z) * 0.3, -1.6, 1.6);
  let x = w.x + dx, z = w.z + dz;
  if (h && h.team === offT) {
    // 球進到誰的區域，誰就上前防持球者
    let best = null, bd = 1e9;
    for (const q of teams[p.team]) { const ww = toWorld(offT, Z[q.idx][0], Z[q.idx][1]); const d = hyp(ww.x - h.pos.x, ww.z - h.pos.z); if (d < bd) { bd = d; best = q; } }
    if (best === p && bd < 4.2) { const bx = basketX(offT); const toB = new THREE.Vector3(bx - h.pos.x, 0, -h.pos.z).normalize(); x = h.pos.x + toB.x * 1.2; z = h.pos.z + toB.z * 1.2; }
  }
  return { x, z, face: h || null };
}
function pressSpot(p) {
  const h = ball.holder, offT = 1 - p.team;
  if (!h || h.team !== offT) return null;
  const man = teams[offT][p.idx];
  const fwdDir = S.attack[offT]; // 對手的進攻方向
  if (man === h) return { x: h.pos.x + fwdDir * 1.0, z: h.pos.z, face: h };
  // 最近的隊友去包夾持球者（靠邊線那側）
  let trap = null, td = 1e9;
  for (const q of teams[p.team]) { if (teams[offT][q.idx] === h) continue; const d = hyp(q.pos.x - h.pos.x, q.pos.z - h.pos.z); if (d < td) { td = d; trap = q; } }
  if (trap === p && td < 7) return { x: h.pos.x + fwdDir * 0.5, z: h.pos.z + (h.pos.z > 0 ? 0.9 : -0.9), face: h };
  // 其他人站在自己防守對象與球之間，阻斷傳球
  const t = 0.3; return { x: man.pos.x + (h.pos.x - man.pos.x) * t, z: man.pos.z + (h.pos.z - man.pos.z) * t, face: h };
}
function defenseSpot(p) {
  const sch = S.defense[p.team];
  if (sch === 'zone' && S.fc && S.poss === 1 - p.team) return zoneSpot(p);
  if (sch === 'press' && !S.fc && S.poss === 1 - p.team && S.phase === 'live') { const ps = pressSpot(p); if (ps) return ps; }
  const man = teams[1 - p.team][p.idx];
  const bx = basketX(1 - p.team), s = S.attack[1 - p.team];
  const toB = new THREE.Vector3(bx - man.pos.x, 0, -man.pos.z); const dB = toB.length(); toB.normalize();
  let x, z;
  const manBack = (man.pos.x * s) < -1;
  const h = ball.holder;
  if (h === man) {
    if (manBack) { const w = toWorld(1 - p.team, 10.5, man.pos.z * 0.6); return { x: w.x, z: w.z, face: man }; }
    const gap = clamp(dB * 0.15 + 0.9, 1.0, 1.6);
    x = man.pos.x + toB.x * gap; z = man.pos.z + toB.z * gap;
  } else {
    const bp = h ? h.pos : ball.pos;
    const sag = 0.3;
    x = man.pos.x + (bx - man.pos.x) * sag; z = man.pos.z * (1 - sag);
    const tb = hyp(bp.x - x, bp.z - z) || 1;
    const help = Math.min(1.4, tb * 0.2);
    x += (bp.x - x) / tb * help; z += (bp.z - z) / tb * help;
    // 協防與包夾：持球者切入禁區，或在低位持球太久
    if (h && h.team !== p.team && guardOf(h) !== p && p === helper(h) && (distB(h) < 4 || (distB(h) < 5 && h.holdT > 1.2) || (downed(guardOf(h)) && distB(h) < 8.6))) {
      x = h.pos.x + (bx - h.pos.x) * 0.3; z = h.pos.z * 0.75;
    }
    // 輪轉：有人去協防時，離得最近的隊友補到協防者原本盯的人和籃框之間
    const hs = S.helpRot && S.helpRot[p.team];
    if (hs && hs.rot === p) { const m = hs.man; x = m.pos.x + (bx - m.pos.x) * 0.4; z = m.pos.z * 0.6; }
  }
  // 防守 3 秒：沒貼人就別一直待在禁區
  if (p.dkeyT > 2.0 && inKey(x, z, S.attack[1 - p.team])) z = (z < 0 ? -1 : 1) * (KEY_HALF + 0.5);
  if ((x - bx) * -s > 15) x = bx - s * 15;
  return { x, z, face: h || null };
}
function helper(h) {
  let best = null, bd = 1e9;
  for (const q of teams[1 - h.team]) { if (q === guardOf(h)) continue; const d = hyp(q.pos.x - h.pos.x, q.pos.z - h.pos.z); if (d < bd) { bd = d; best = q; } }
  return best;
}
function predictLanding() {
  const p = ball.pos.clone(), v = ball.vel.clone();
  for (let i = 0; i < 60; i++) { if (v.y < 0 && p.y < 2.6) break; v.y -= G * 0.03; p.addScaledVector(v, 0.03); }
  return p;
}
function chasers() {
  const lp = predictLanding(); const res = new Set();
  for (const t of teams) { const s = t.slice().sort((a, b) => hyp(a.pos.x - lp.x, a.pos.z - lp.z) - hyp(b.pos.x - lp.x, b.pos.z - lp.z)); res.add(s[0]); res.add(s[1]); }
  return { set: res, lp };
}
function reboundPhase() {
  if (S.phase !== 'live') return false;
  if (ball.state === 'shot') return ball.missed || (ball.shot && ball.shot.kind !== 'ft' && ball.shot.t > 0.15 && ball.shot.kind !== 'dunk');
  return ball.state === 'loose' && ball.missed && ball.pos.y > 1.4;
}
// 搶籃板：防守方轉身用屁股把自己的人卡在外面；進攻方長人衝籃下
function reboundTarget(p, ch) {
  const offT = ball.lastTeam, bx = basketX(offT);
  const lp = ch ? ch.lp : ball.pos;
  const low = ball.missed && ball.pos.y < 2.6 && ball.vel.y < 0;
  if (p.team !== offT) {
    const man = teams[offT][p.idx];
    if (low && ch && ch.set.has(p) && hyp(lp.x - p.pos.x, lp.z - p.pos.z) < 1.8) { p.boxing = null; return null; } // 球下來了，離得近就去搶
    if (man && hyp(man.pos.x - bx, man.pos.z) < 6.8) {
      const dx = bx - man.pos.x, dz = -man.pos.z, d = hyp(dx, dz) || 1;
      p.boxing = man;
      const tx = man.pos.x + dx / d * 0.62, tz = man.pos.z + dz / d * 0.62;
      return { x: tx, z: tz, spd: 1, sprint: hyp(tx - p.pos.x, tz - p.pos.z) > 1.4 };
    }
    return null;
  }
  const sh = ball.shot ? ball.shot.shooter : null;
  if (p !== sh && (p.role >= 3 || hyp(p.pos.x - bx, p.pos.z) < 4.2)) {
    // 繞過卡位的人往落點擠
    const b = opp(p).find(o => o.boxing === p && hyp(o.pos.x - p.pos.x, o.pos.z - p.pos.z) < 1.0);
    let tx = lp.x, tz = lp.z;
    if (b && (p.beatBoxT || 0) <= 0) { const sd = p.pos.z > b.pos.z ? 1 : -1; tz = b.pos.z + sd * 0.9; tx = b.pos.x; }
    return { x: tx, z: tz, spd: 1, sprint: true };
  }
  return null;
}
// 電腦球員避免 3 秒：進攻時在禁區待超過 1.4 秒，不管原本要去哪裡，都先走到禁區外最近的地方
function aiTarget(p, ch) {
  const t = aiTarget0(p, ch);
  if (S.phase === 'live' && S.poss === p.team && ball.holder !== p && (p.keyT || 0) > 1.4 && !(ball.state === 'pass' && ball.pass && ball.pass.to === p)) {
    const s = S.attack[p.team];
    if (inKey(t.x, t.z, s) || inKey(p.pos.x, p.pos.z, s)) {
      const outZ = (p.pos.z < 0 ? -1 : 1) * (KEY_HALF + 0.6), outX = s * (FT_X - 0.6);
      const dz = Math.abs(outZ - p.pos.z), dx = Math.abs(outX - p.pos.x);
      return dz < dx ? { x: p.pos.x, z: outZ, spd: 1, sprint: (p.keyT || 0) > 2.2 } : { x: outX, z: p.pos.z, spd: 1, sprint: (p.keyT || 0) > 2.2 };
    }
  }
  return t;
}
function aiTarget0(p, ch) {
  const ph = S.phase;
  if (['tipoff', 'break', 'over', 'title', 'intro', 'timeout', 'replay'].includes(ph)) return { x: p.pos.x, z: p.pos.z, spd: 0 };
  if (p.ftSpot && (ph === 'ft' || (ph === 'live' && ball.state === 'shot' && ball.shot && ball.shot.kind === 'ft' && ball.vel.y > 0))) return { x: p.ftSpot.x, z: p.ftSpot.z, spd: 0.55, face: ball.holder || null };
  if (ph === 'inbound' && S.ib) {
    const ib = S.ib;
    if (p === ib.thrower) return ib.step === 'fetch' ? { x: ball.pos.x, z: ball.pos.z, spd: 1 } : { x: ib.spot.x, z: ib.spot.z, spd: 0.6 };
    if (p === ib.receiver) {
      const r = ib.spot.clone().addScaledVector(ib.inward, 3.6); r.x = clamp(r.x, -HX + 1, HX - 1);
      if (Math.abs(ib.spot.x) > HX) r.z = ib.spot.z > 0 ? 3.5 : -3.5; else r.x += S.attack[p.team] * (S.ibFront ? 1.2 : -1.5);
      return { x: r.x, z: r.z, spd: 0.8 };
    }
  }
  if (p.oop && ball.state === 'pass' && ball.pass && ball.pass.lob && ball.pass.to === p) return { x: p.oop.spot.x, z: p.oop.spot.z, spd: 1, sprint: true };
  if (ball.state === 'pass' && ball.pass && ball.pass.to === p) { const g2 = ball.pass.tgt; if (g2) return { x: g2.x, z: g2.z, spd: 1, sprint: hyp(g2.x - p.pos.x, g2.z - p.pos.z) > 1.5 }; return { x: p.pos.x + (ball.pos.x - p.pos.x) * 0.15, z: p.pos.z + (ball.pos.z - p.pos.z) * 0.15, spd: 0.5 }; } // 接球的人跑到球會到的位置
  if (reboundPhase()) { const rt = reboundTarget(p, ch); if (rt) return rt; }
  if ((ball.state === 'loose' || (ball.state === 'shot' && ball.shot && ball.shot.t > 0.3)) && ch && ch.set.has(p)) {
    const t = ball.pos.y < 1.2 ? ball.pos : ch.lp;
    return { x: t.x, z: t.z, spd: 1, sprint: true };
  }
  if (S.poss === p.team) {
    const w = offenseSpot(p);
    const back = p.pos.x * S.attack[p.team] < 0, fb = S.trans && S.trans.team === p.team;
    return { x: w.x, z: w.z, spd: back || fb || p.cutting > 0 || p.vcutT > 0 ? 1 : 0.8, sprint: back || fb || p.cutting > 0 };
  }
  if (S.poss < 0) { const d = defenseSpot(p); return { x: d.x, z: d.z, spd: 1 }; }
  // 回防：對方快攻時，最靠近自己籃框的人先守籃下，其他人全速跑回
  if (S.trans && S.trans.team !== p.team && !S.fc) {
    const ob = basketX(1 - p.team), last = teams[p.team].slice().sort((a, b) => hyp(a.pos.x - ob, a.pos.z) - hyp(b.pos.x - ob, b.pos.z))[0];
    if (p === last && !(ball.holder && guardOf(ball.holder) === p)) { const w = toWorld(1 - p.team, 1.6, 0); return { x: w.x, z: w.z, spd: 1, sprint: true, face: ball.holder || null }; }
  }
  // 補防衝出去封：快到時放慢、手舉高
  if (p.closeT > 0) {
    const man = teams[1 - p.team][p.idx], bx = basketX(man.team);
    const dx = bx - man.pos.x, dz = -man.pos.z, dd = hyp(dx, dz) || 1, tx = man.pos.x + dx / dd * 0.9, tz = man.pos.z + dz / dd * 0.9;
    const gap = hyp(tx - p.pos.x, tz - p.pos.z);
    return { x: tx, z: tz, spd: gap < 1.6 ? 0.45 : 1, sprint: gap > 2.2, face: man };
  }
  const d = defenseSpot(p);
  const fbk = S.trans && S.trans.team !== p.team;
  const far = hyp(d.x - p.pos.x, d.z - p.pos.z) > (ball.holder && guardOf(ball.holder) === p ? 1.8 : fbk ? 1.5 : 4);
  return { x: d.x, z: d.z, spd: 1, sprint: far, face: d.face };
}
// 擋拆：大個子上來幫持球者擋人，擋完往籃下切
function updateScreens(dt) {
  for (let t = 0; t < 2; t++) {
    S.screenCD[t] -= dt;
    let sc = S.screen[t];
    const h = ball.holder;
    if (!sc && S.phase === 'live' && h && h.team === t && S.poss === t && S.fc && !h.post && (S.screenCD[t] < 0 || (S.play[t] === 'pnr' && S.screenCD[t] < 5)) && h.holdT > (S.play[t] === 'pnr' ? 0.4 : 1.0) && distB(h) > 6.2 && distB(h) < 9.5) {
      const g = guardOf(h);
      const cands = teams[t].filter(p => p !== h && p.role >= 3 && !p.cutting);
      if (g && cands.length) {
        const screener = cands.sort((a, b) => hyp(a.pos.x - h.pos.x, a.pos.z - h.pos.z) - hyp(b.pos.x - h.pos.x, b.pos.z - h.pos.z))[0];
        const side = h.pos.z > 0 ? -1 : 1; // 往球場中間擋
        sc = S.screen[t] = { screener, handler: h, stage: 'set', t: 0, spot: new THREE.Vector3(g.pos.x, 0, g.pos.z + side * 0.7) };
        S.screenCD[t] = rand(7, 11); cast(['pnr'], { pri: 2, ttl: 0.8, pr: 0.5, cd: 16 });
        if (t === 0 && isUser(h)) showShotLabel('隊友上來擋拆', true);
      }
    }
    if (!sc) continue;
    sc.t += dt;
    if (!sc.screener.onCourt || ball.holder !== sc.handler || S.phase !== 'live') { S.screen[t] = null; continue; }
    const g = guardOf(sc.handler);
    if (sc.stage === 'set') {
      if (g) sc.spot.lerp(new THREE.Vector3(g.pos.x, 0, g.pos.z + (sc.handler.pos.z > 0 ? -0.7 : 0.7)), Math.min(1, dt * 2));
      if (hyp(sc.screener.pos.x - sc.spot.x, sc.screener.pos.z - sc.spot.z) < 0.45 || sc.t > 2.8) { sc.stage = 'hold'; sc.t = 0; sc.spot.copy(sc.screener.pos); }
    } else if (sc.stage === 'hold') {
      if (g && g.slowT <= 0 && hyp(g.pos.x - sc.screener.pos.x, g.pos.z - sc.screener.pos.z) < 0.75) {
        g.slowT = 0.7; // 撞上掩護
        // 換防：擋人者的防守者離持球者夠近就交換防守對象
        const sd = guardOf(sc.screener);
        if (sd && !sc.switched && hyp(sd.pos.x - sc.handler.pos.x, sd.pos.z - sc.handler.pos.z) < 2.8 && Math.random() < 0.7) {
          const i1 = g.idx; g.idx = sd.idx; sd.idx = i1; sc.switched = true; rebuildLists();
          if (sc.handler.team === 0 && isUser(sc.handler)) showShotLabel('對手換防', false);
        }
      }
      if (sc.t > 1.6) { sc.stage = 'roll'; sc.t = 0; }
    } else if (sc.t > 2.2) S.screen[t] = null;
  }
}

function aiHandler(p, dt) {
  p.decT -= dt;
  const bx = basketX(p.team), s = S.attack[p.team];
  const back = p.pos.x * s < 0.5;
  if (!p.drive) p.drive = { x: p.pos.x, z: p.pos.z };
  if (S.phase !== 'live' || p.action || airborne(p) || p.mv || p.moveOn > 0 || p.queue || p.appr) return p.drive;
  if ((p.backT || 0) > 3.6) { p.post = null; startShot(p); return p.drive; } // 快到 5 秒背身運球就出手
  if ((p.keyT || 0) > 2.3) { p.post = null; startShot(p); return p.drive; } // 拿球在禁區快 3 秒：直接出手
  if (p.decT > 0) return p.drive;
  p.decT = rand(0.18, 0.32);
  const d = distB(p);
  const [nd, cd] = nearestOpp(p);
  const three = isThreeSpot(p.pos.x, p.pos.z, p.team);
  if (p.pumpT > 0) return p.drive;
  // 投籃假動作：防守者衝過來補防時，舉球假投（真人動作），防守者有機會被騙跳起來
  if (!back && !p.post && nd && cd < 1.7 && cd > 0.6 && hyp(nd.vel.x, nd.vel.z) > 2.2 && (three || d < 6.5) && (p.pumpCD || 0) <= 0 && !p.drib && S.shotClock > 4 && Math.random() < 0.3) {
    p.pumpT = 0.6; p.pumpCD = 5; p.drive = { x: p.pos.x, z: p.pos.z }; pumpFake(p); if (Math.random() < 0.45 && canAct(nd)) { nd.contestT = 0.18; nd.contestOf = p; }
    return p.drive;
  }
  if (!back && S.shotClock < 2.2) { startShot(p); return p.drive; }
  if (!back && d < 2.5 && p.holdT > 0.3) { startShot(p); return p.drive; }
  if (back) { const w = toWorld(p.team, 7.8, clamp(p.pos.z * 0.6, -3.5, 3.5)), rush = S.bcT > 4 || (S.trans && S.trans.team === p.team) || S.shotClock < 15; p.plan = null; p.drive = { x: w.x, z: w.z, sprint: rush, spd: rush ? 1 : 0.86 }; return p.drive; }
  if (!p.post && p.role >= 3 && d < 4.6 && p.holdT < 0.8 && Math.random() < (p.postA > 1.2 ? 0.9 : p.three > 1.1 ? 0.25 : 0.6)) enterPost(p);
  if (p.post) {
    const doubled = opp(p).filter(o => hyp(o.pos.x - p.pos.x, o.pos.z - p.pos.z) < 2.0).length >= 2;
    if ((doubled && p.post.t > 0.6) || p.post.t > p.post.dur || p.holdT > 6) { // 真的背著人頂了一陣子才做決定
      if (doubled) {
        let best = null, bd = 0; for (const t of teams[p.team]) { if (t === p) continue; const od = nearestOpp(t)[1]; if (od > bd && laneClear(p, t)) { bd = od; best = t; } }
        if (best) { p.post = null; doPass(p, best); return p.drive; }
      }
      const r = Math.random();
      if (r < 0.55) { startShot(p); return p.drive; }
      if (r < 0.85) { dreamShake(p); return p.drive; }
      p.post = null;
    } else { p.drive = { x: basketX(p.team) - S.attack[p.team] * 1.2, z: p.pos.z * 0.6 }; return p.drive; }
  }
  // 快攻：前面的防守人比我們少就直接殺籃框；有隊友跑在前面而且空檔就往前傳
  if (S.trans && S.trans.team === p.team) {
    const ahead = q2 => (basketX(p.team) - q2.pos.x) * s < (bx - p.pos.x) * s;
    const defAhead = opp(p).filter(ahead).length, mates = teams[p.team].filter(t => t !== p && ahead(t));
    const lead = mates.filter(t => nearestOpp(t)[1] > 2.0 && distB(t) < distB(p) - 3 && laneClear(p, t)).sort((a, b) => distB(a) - distB(b))[0];
    if (lead && Math.random() < 0.45) { doPass(p, lead, 14); return p.drive; }
    if (defAhead <= mates.length) { p.drive = { x: bx - s * 1.0, z: p.pos.z * 0.3, sprint: true }; return p.drive; }
  }
  // 切入分球：殺進禁區引來第二個防守者，就分給外線空檔的人
  if (d < 5.5 && p.holdT > 0.2) {
    const near = opp(p).filter(o => hyp(o.pos.x - p.pos.x, o.pos.z - p.pos.z) < 1.9).length;
    if (near >= 2 && Math.random() < 0.5) {
      const kick = teams[p.team].filter(t => t !== p && nearestOpp(t)[1] > 2.2 && laneClear(p, t)).sort((a, b) => (isThreeSpot(b.pos.x, b.pos.z, b.team) - isThreeSpot(a.pos.x, a.pos.z, a.team)) || (nearestOpp(b)[1] - nearestOpp(a)[1]))[0];
      if (kick) { doPass(p, kick); return p.drive; }
    }
  }
  // 用「期望得分」決定出手：空檔三分 > 籃下 > 空檔中距離；時間越少要求越低
  const q = shotProb(p, d, cd, three, 'jump'), ev = q * (three ? 3 : 2), setT = 24 - S.shotClock, late = S.shotClock < 8, thr = (late ? 0.66 : setT < 4 ? 1.16 : setT < 8 ? 1.05 : 1.0) - (three ? 0.09 : 0);
  if (d < 8.9 && p.holdT > 0.18 && cd > (three ? 1.15 : 1.0) && ev > thr + (p.openT > 0 ? -0.15 : 0) && Math.random() < (cd > 1.8 ? 0.62 : 0.4) * (three ? 1.3 : 0.9)) { startShot(p); return p.drive; }
  if (late && d < 7.8 && cd > 0.9 && Math.random() < 0.25) { startShot(p); return p.drive; }
  // 被貼身防守時用運球招式
  if (cd < 1.75 && p.drib && p.moveCD <= 0 && !p.mv && Math.random() < 0.22 * p.handle) { doMove(p, pick(['xover', 'xover', 'xover', 'dbl', 'cross', 'behind', 'hesi', 'spin', 'stepback'])); if (p.lastMove !== 'stepback') p.plan = { k: 'drive', t: 1.3, sp: true }; return p.drive; }
  for (const t of teams[p.team]) { if (t === p || !t.canDunk) continue; const scr2 = S.screen[t.team], rolling = t.cutting > 0 || (scr2 && scr2.screener === t && scr2.stage === 'roll'); if (rolling && distB(t) < 4.4 && d > 3.5 && nearestOpp(t)[1] > 0.9 && Math.random() < 0.1) { doPass(p, t); return p.drive; } }
  // 低位戰術：把球餵給低位
  if (S.play[p.team] === 'post' && setT > 2) { const c = teams[p.team].find(t => t.role >= 3 && t !== p && distB(t) < 4.4); if (c && p.holdT > 0.7 && nearestOpp(c)[1] > 0.7 && laneClear(p, c) && Math.random() < 0.5) { doPass(p, c); return p.drive; } }
  let best = null, bq = -1; for (const t of teams[p.team]) { if (t === p || (S.fc && !inFront(t.team, t.pos.x))) continue; const od = nearestOpp(t)[1], td = distB(t), t3 = isThreeSpot(t.pos.x, t.pos.z, t.team), tq = shotProb(t, td, od, t3, 'jump') * (t3 ? 3 : 2) + (td < 2.5 && od > 1.2 ? 0.45 : 0) + Math.min(od, 3) * 0.05; if (tq > bq && laneClear(p, t)) { bq = tq; best = t; } }
  if (best && p.holdT > 0.45 && ((bq > ev + 0.18 && bq > 0.95 && Math.random() < 0.5) || p.holdT > 3.2 + rand(0, 2.2) || (p.holdT > 1.1 && setT < 13 && nearestOpp(best)[1] > 1.3 && Math.random() < 0.17))) { doPass(p, best); return p.drive; }
  // 進攻節奏：先在弧頂組織，再突破
  const toB = new THREE.Vector3(bx - p.pos.x, 0, -p.pos.z).normalize(), dirNd = new THREE.Vector3(nd.pos.x - p.pos.x, 0, nd.pos.z - p.pos.z), ndd = dirNd.length(); dirNd.normalize(); const scr = S.screen[p.team];
  if (!p.plan || p.plan.t <= 0) { const drv = p.role >= 4 ? 0.25 : clamp(0.16 + setT * 0.05, 0.16, 0.7) + (cd > 2.4 ? 0.3 : 0) + (p.slash ? 0.12 : 0); p.plan = Math.random() < drv ? { k: 'drive', t: rand(0.9, 1.5), sp: Math.random() < 0.65 } : { k: 'probe', t: rand(0.7, 1.4), v: clamp(p.pos.z + rand(1.4, 2.8) * (Math.random() < 0.5 ? -1 : 1), -5.2, 5.2), u: clamp(d + rand(-0.8, 0.8), 7.4, 9.2) }; } p.plan.t -= 0.25;
  let tx = bx - s * 1.0, tz = 0, spd = 1, sprint = p.plan.sp;
  if (scr && scr.handler === p && scr.stage === 'hold') { tx = scr.screener.pos.x - s * 1.2; tz = scr.screener.pos.z + (scr.screener.pos.z - p.pos.z) * 1.5; sprint = true; } // 利用掩護
  else if (p.plan.k === 'probe' && d > 5.5) { const w = toWorld(p.team, Math.sqrt(Math.max(4, p.plan.u ** 2 - p.plan.v ** 2)), p.plan.v); tx = w.x; tz = w.z; spd = 0.5; sprint = false; }
  else if (ndd < 1.6 && dirNd.dot(toB) > 0.72) { const side = Math.sign(toB.x * dirNd.z - toB.z * dirNd.x) || 1; tx = p.pos.x + toB.x * 2 + -toB.z * side * 2.2; tz = p.pos.z + toB.z * 2 + toB.x * side * 2.2; }
  if (S.fc) tx = s > 0 ? Math.max(tx, 0.8) : Math.min(tx, -0.8); p.drive = { x: clamp(tx, -HX + 0.6, HX - 0.6), z: clamp(tz, -HZ + 0.6, HZ - 0.6), sprint, spd }; return p.drive;
}
function laneClear(a, b) {
  const ax = a.pos.x, az = a.pos.z, dx = b.pos.x - ax, dz = b.pos.z - az, L2 = dx * dx + dz * dz;
  for (const q of opp(a)) {
    const t = clamp(((q.pos.x - ax) * dx + (q.pos.z - az) * dz) / L2, 0, 1);
    if (hyp(ax + dx * t - q.pos.x, az + dz * t - q.pos.z) < 0.9 && t > 0.1) return false;
  }
  return true;
}

function pumpFake(p) { const A = act(p, 'fake', p.num % 2 ? 'pf1' : 'pf2', { from: p.num % 2 ? 10 : 8, rate: 2.1, tgt: { yaw: dirTo(p, basketX(p.team), 0) }, key: 'top', gain: 1.6 }); A.to = A.ev.top + 14; }
