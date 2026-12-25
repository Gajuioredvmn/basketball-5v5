// ================= 隊友主動幫忙：持球掩護（擋拆、外彈）、無球掩護、空中接力 =================
const SIGNAL = { call: 'sgF', lob: 'sgL', want: 'sgC' }, signal = (p, k) => { if (!p.action && p.A && !p.A.an.ov && !isUser(p) && db.by[SIGNAL[k]]) gesture(p, SIGNAL[k]); };
// 往哪一邊擋：看兩側哪邊人少，就把持球者帶往那邊
function openSide(h) { const s = S.attack[h.team], bx = basketX(h.team); let w = 0; for (const q of players) { if (q === h || q === guardOf(h)) continue; const u = (bx - q.pos.x) * s; if (u < -1 || u > 9) continue; const dz = q.pos.z - h.pos.z; if (Math.abs(dz) < 0.4) continue; w += Math.sign(dz) * (q.team === h.team ? 0.7 : 1) / (1 + Math.abs(dz) * 0.35); } if (h.pos.z > 3.4) w += 1.5; if (h.pos.z < -3.4) w -= 1.5; return w > 0 ? -1 : 1; }
function endScreen(t, cd) { const c = S.screen[t]; if (c && c.screener) c.screener.screening = false; S.screen[t] = null; if (cd != null) S.screenCD[t] = cd; }
function updateScreens(dt) {
  if (S.fc !== S.fcP) { S.fcP = S.fc; const t = S.poss; if (S.fc && t >= 0 && S.phase === 'live') { const O = S.offCD || (S.offCD = [3, 3]), r = Math.random(), pl = S.play[t]; if (pl === 'pnr' || (pl !== 'three' && r < 0.4)) { S.screenCD[t] = Math.min(S.screenCD[t], rand(0, 0.8)); O[t] = 3; } else { O[t] = rand(0, 0.6); S.screenCD[t] = Math.max(S.screenCD[t], 4.5); } } } // 過半場後先跑一套：擋拆，或先幫射手做無球掩護
  for (let t = 0; t < 2; t++) {
    S.screenCD[t] -= dt; const h = ball.holder, mine = h && h.team === t, live = S.phase === 'live', user = mine && isUser(h); let sc = S.screen[t];
    // Let a backdoor cut finish before starting the next pick and roll.
    if (!sc && live && mine && S.poss === t && S.fc && !h.post && !h.action && S.shotClock > 5 &&
        !teams[t].some(p=>p!==h && (p.cutting>0 || p.oop))) {
      const pnr = S.play[t] === 'pnr', d = distB(h), g = guardOf(h), gd = g ? hyp(g.pos.x - h.pos.x, g.pos.z - h.pos.z) : 9, wait = user ? (inp.mag < 0.55 ? 0.55 : 1.5) : pnr ? 0.4 : 1.0;
      if (g && !downed(g) && gd < 2.6 && d > 5.8 && d < 10 && h.holdT > wait && (S.screenCD[t] < 0 || (pnr && S.screenCD[t] < 4))) {
        const far = q => hyp(q.pos.x - h.pos.x, q.pos.z - h.pos.z), C = teams[t].filter(p => p !== h && !p.post && !downed(p) && !p.action && far(p) < 9.5 && (p.role >= 3 || (p.role === 2 && p.H > 1.95))).sort((a, b) => far(a) - (a.role >= 3 ? 1.5 : 0) - far(b) + (b.role >= 3 ? 1.5 : 0));
        if (C.length) { const p = C[0], side = openSide(h); p.cutting = 0; p.relocT = 0; p.vcutT = 0; S.screen[t] = sc = { screener: p, handler: h, stage: 'set', t: 0, side, spot: V3(p.pos.x, 0, p.pos.z), pop: p.three > 1.05 && Math.random() < 0.65, used: false }; S.screenCD[t] = user ? rand(5, 8) : pnr ? rand(5, 8) : rand(8, 13); cast(['pnr'], { pri: 2, ttl: 0.8, pr: 0.5, cd: 16 }); }
      }
    }
    if (!sc) { offBall(t, dt, h, live && S.poss === t && (mine || ball.state === 'pass'), mine); continue; }
    if (S.off && S.off[t]) S.off[t] = null; sc.t += dt; const p = sc.screener, H = sc.handler; if (!p.onCourt || !live || downed(p) || (ball.holder !== H && sc.stage !== 'roll' && sc.stage !== 'pop')) { endScreen(t); continue; }
    if ((sc.stage === 'roll' || sc.stage === 'pop') && (ball.holder && ball.holder.team !== t || S.poss !== t)) { endScreen(t); continue; }
    const g = guardOf(H), s = S.attack[t], bx = basketX(t);
    if (sc.stage === 'set' || sc.stage === 'hold') { // 站位：貼在防守者旁邊、面向他，擋住他要追的那條路
      const ux = bx - H.pos.x, uz = -H.pos.z, l = hyp(ux, uz) || 1, lx = -uz / l, lz = ux / l, sd = sc.side * (lz >= 0 ? 1 : -1), ox = sc.ox = lx * sd, oz = sc.oz = lz * sd, tx = g.pos.x + .16*g.vel.x + ox * .77 - ux / l * 0.12, tz = g.pos.z + .16*g.vel.z + oz * .77 - uz / l * 0.12;
      if (sc.stage === 'set') { sc.spot.x = lerp(tx, sc.spot.x, Math.exp(-dt * 6)); sc.spot.z = lerp(tz, sc.spot.z, Math.exp(-dt * 6)); const dd = hyp(p.pos.x - tx, p.pos.z - tz); if (!sc.sg && dd < 5) { sc.sg = 1; signal(p, 'call'); } if (dd < .64 || (sc.t > 1.65 && dd < .95)) { sc.stage = 'hold'; sc.t = 0; sc.spot.set(p.pos.x, 0, p.pos.z); } else if (sc.t > 3.4) { endScreen(t, 2.5); continue; } }
      else {
        const pass = distB(H) < distB(p) - 0.15 || Math.sign((H.pos.x - p.pos.x) * lx + (H.pos.z - p.pos.z) * lz) === sd && hyp(H.pos.x - p.pos.x, H.pos.z - p.pos.z) < 1.9; if (pass) sc.used = true;
        if (g && g.slowT <= 0 && hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z) < 0.8 && speedOf(g) > 0.8) { // 防守者撞上掩護
          g.slowT = 0.75; g.screenHitT = 1.5; sfx.bump && sfx.bump(0.35); const sd2 = guardOf(p); if (sd2 && !sc.switched && hyp(sd2.pos.x - H.pos.x, sd2.pos.z - H.pos.z) < 2.8 && Math.random() < 0.6) { const i1 = g.idx; g.idx = sd2.idx; sd2.idx = i1; sc.switched = true; rebuildLists(); }
        }
        // 兩名防守者都上來包夾，提早順下。
        const second = guardOf(p);
        const trap = sc.t > .32 && second && second !== g &&
          hyp(second.pos.x-H.pos.x,second.pos.z-H.pos.z)<1.85 &&
          hyp(g.pos.x-H.pos.x,g.pos.z-H.pos.z)<1.7;
        if (trap) sc.pop = false;
        if (trap || (sc.used && sc.t > .4) || sc.t > (user ? 2.6 : 1.7)) { sc.stage = sc.pop ? 'pop' : 'roll'; sc.t = 0; sc.rs = Math.abs(H.pos.z) > .5 ? -Math.sign(H.pos.z) : -sc.side; }
      }
    } else if (sc.stage === 'roll') { if (!sc.lb && distB(p) < 4.6 && ball.holder === H && nearestOpp(p)[1] > 0.9) { sc.lb = 1; signal(p, p.canDunk ? 'lob' : 'want'); } if (sc.t > 2.4) { endScreen(t); continue; } }
    else if (sc.stage === 'pop') { if (!sc.lb && sc.t > 0.7) { sc.lb = 1; signal(p, 'want'); } if (sc.t > 2.2) { endScreen(t); continue; } }
  }
}
// 掩護的人現在該去哪裡
function screenSpot(p, sc) {
  if (sc.stage === 'roll') {
    const space = ball.holder === sc.handler && distB(sc.handler) < 3.7;
    return { ...toWorld(p.team, 1.25, sc.rs * (space ? 2.18 : .87)), run: true };
  }
  if (sc.stage === 'pop') { const sd = sc.handler.pos.z - p.pos.z > 0 ? -1 : 1, w = toWorld(p.team, 5.9, sd * 5.0); return { ...w, run: true }; } return { x: sc.spot.x, z: sc.spot.z, run: hyp(sc.spot.x - p.pos.x, sc.spot.z - p.pos.z) > 1.4 };
}
// 無球掩護：大個子去擋射手的防守者，射手貼著他的肩膀繞出來接球
function offBall(t, dt, h, ok, mine) {
  const O = S.off || (S.off = [null, null]), CD = S.offCD || (S.offCD = [3, 3]); CD[t] -= dt; let o = O[t];
  if (!o) {
    if (!ok || !mine || !S.fc || h.post || (h.action && h.action !== 'move') || CD[t] > 0 || S.shotClock < 7 || S.play[t] === 'post' || distB(h) < 6 || h.holdT < 0.15 || (S.trans && S.trans.team === t && S.trans.t > 2)) return;
    const R = teams[t].filter(p => p !== h && p.role >= 1 && p.role <= 2 && !(p.cutting > 0) && !p.action && !downed(p) && !isUser(p) && hyp(p.pos.x - h.pos.x, p.pos.z - h.pos.z) > 4).sort((a, b) => b.three - a.three)[0], B = R && teams[t].filter(p => p !== h && p !== R && p.role >= 3 && !(p.cutting > 0) && !p.action && !p.post && !downed(p) && !isUser(p)).sort((a, b) => Math.abs(a.pos.z - R.pos.z) - Math.abs(b.pos.z - R.pos.z))[0]; CD[t] = R && B ? 1 : 0.4; if (!R || !B) return;
    const sd = R.pos.z >= 0 ? 1 : -1; O[t] = o = { run: R, big: B, sd, t: 0, stage: 'set', a: toWorld(t, 1.7, sd * 2.9), b: toWorld(t, 3.3, sd * 3.7), c: toWorld(t, 6.3, sd * 5.0) }; return;
  }
  o.t += dt; const { run: R, big: B } = o; if (!ok || h === R || h === B || !R.onCourt || !B.onCourt || downed(R) || downed(B) || R.action || (h && ['shoot', 'layup', 'dunk'].includes(h.action))) { if (B) B.screening = false; O[t] = null; CD[t] = rand(1.5, 3.5); return; }
  const near = (p, q, r) => hyp(p.pos.x - q.x, p.pos.z - q.z) < r;
  if (o.stage === 'set') { if ((near(R, o.a, 0.9) && near(B, o.b, 0.6)) || o.t > 2.4) { o.stage = 'run'; o.t = 0; } }
  else if (o.stage === 'run') { if (near(R, o.c, 0.8) || o.t > 1.9) { o.stage = 'show'; o.t = 0; if (nearestOpp(R)[1] > 1.4) signal(R, 'want'); } }
  else if (o.t > 1.1) { B.screening = false; O[t] = null; CD[t] = rand(2, 4.5); }
}
function offSpot(p) { const o = S.off && S.off[p.team]; if (!o) return null; if (p === o.big) return { x: o.b.x, z: o.b.z, run: hyp(o.b.x - p.pos.x, o.b.z - p.pos.z) > 2 }; if (p === o.run) { if (o.stage === 'set') return { x: o.a.x, z: o.a.z, run: false }; const past = (basketX(p.team) - p.pos.x) * S.attack[p.team] > 3.1; return past ? { x: o.c.x, z: o.c.z, run: true } : { x: o.b.x, z: o.b.z + o.sd * 0.85, run: true }; } return null; }
const isScreening = p => { const c = S.screen[p.team], o = S.off && S.off[p.team]; return (c && c.screener === p && c.stage === 'hold') || (o && o.big === p && o.stage === 'run'); };
// 可以接高球直接灌：會灌、正往籃下跑、離籃框近、頭上沒人擋
function lobOK(p, to) { if (!to.canDunk || to.sta < 0.3 || !canAct(to) || distB(p) < 3.4 || distB(p) > 11) return false; const c = S.screen[to.team], roll = to.cutting > 0 || (c && c.screener === to && c.stage === 'roll') || (S.trans && S.trans.team === to.team && speedOf(to) > 4), d = distB(to), bx = basketX(to.team), v = (to.vel.x * (bx - to.pos.x) - to.vel.z * to.pos.z) / Math.max(0.3, d); if (d > 4.8 || d < 0.9 || v < 1.2) return false;
  // Reward an open hard cut even before the play assigns a roll.
  if (!roll && (v < 2.2 || d > 4.1 || nearestOpp(to)[1] < 1.25)) return false; const g = rimGuard(to); return nearestOpp(to)[1] > 0.75 && !(g && g.role >= 3 && hyp(g.pos.x - bx, g.pos.z) < 1.2 && g !== guardOf(to)); }
