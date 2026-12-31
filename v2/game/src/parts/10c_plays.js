// ================= 隊友主動幫忙：持球掩護（擋拆、外彈）、無球掩護、空中接力 =================
const SIGNAL = { call: 'sgF', lob: 'sgL', want: 'sgC' }, signal = (p, k) => { if (!p.action && p.A && !p.A.an.ov && !isUser(p) &&
  ball.holder?.passTo!==p && ball.pass?.to!==p && db.by[SIGNAL[k]]) gesture(p, SIGNAL[k]); };
// 往哪一邊擋：看兩側哪邊人少，就把持球者帶往那邊
function openSide(h) { const s = S.attack[h.team], bx = basketX(h.team); let w = 0; for (const q of players) { if (q === h || q === guardOf(h)) continue; const u = (bx - q.pos.x) * s; if (u < -1 || u > 9) continue; const dz = q.pos.z - h.pos.z; if (Math.abs(dz) < 0.4) continue; w += Math.sign(dz) * (q.team === h.team ? 0.7 : 1) / (1 + Math.abs(dz) * 0.35); } if (h.pos.z > 3.4) w += 1.5; if (h.pos.z < -3.4) w -= 1.5; w += s * userStyle(h).side * 1.3; return w > 0 ? -1 : 1; }
// 掩護結束。下一次掩護至少隔一段時間才來（從結束起算）：玩家持球時，用過的隔 6～8 秒、沒用到的隔 11～14 秒，不然他一站定隊友就一個接一個跑來擋，人全擠在球旁邊
function endScreen(t, cd) { const c = S.screen[t]; if (c && c.screener) c.screener.screening = false; S.screen[t] = null; if (cd != null) S.screenCD[t] = cd; else if (c) S.screenCD[t] = Math.max(S.screenCD[t], c.user ? (c.used ? rand(6, 8) : rand(11, 14)) * (1 - 0.35 * userStyle(c.handler).three) : 3); }
function updateScreens(dt) {
  if (S.fc !== S.fcP) { S.fcP = S.fc; const t = S.poss; if (S.fc && t >= 0 && S.phase === 'live') { const O = S.offCD || (S.offCD = [3, 3]), r = Math.random(), pl = S.play[t]; if (pl === 'pnr' || (pl !== 'three' && r < 0.4)) { S.screenCD[t] = Math.min(S.screenCD[t], rand(0, 0.8)); O[t] = 3; } else { O[t] = rand(0, 0.6); S.screenCD[t] = Math.max(S.screenCD[t], 4.5); } } } // 過半場後先跑一套：擋拆，或先幫射手做無球掩護
  for (let t = 0; t < 2; t++) {
    S.screenCD[t] -= dt; const h = ball.holder, mine = h && h.team === t, live = S.phase === 'live', user = mine && isUser(h); let sc = S.screen[t];
    // Let a backdoor cut finish before starting the next pick and roll.
    if (!sc && !bookOn(t) && live && mine && S.poss === t && S.fc && !h.post && !h.action && S.shotClock > 8 &&
        !teams[t].some(p=>p!==h && (p.cutting>0 || p.oop))) {
      const pnr = S.play[t] === 'pnr', d = distB(h), g = guardOf(h), gd = g ? hyp(g.pos.x - h.pos.x, g.pos.z - h.pos.z) : 9, wait = user ? (inp.mag < 0.55 ? 1.1 : 2.0) * (1 - 0.35 * userStyle(h).three) : pnr ? 0.4 : 1.0;
      if (g && !downed(g) && gd < 2.6 && d > 5.8 && d < 10 && h.holdT > wait && h.role < 3 && (S.screenCD[t] < 0 || (pnr && S.screenCD[t] < 4))) {
        const far = q => hyp(q.pos.x - h.pos.x, q.pos.z - h.pos.z), C = teams[t].filter(p => p !== h && !p.post && !downed(p) && !p.action && far(p) < 9.5 && (p.role >= 3 || (p.role === 2 && p.H > 1.95))).sort((a, b) => far(a) - (a.role >= 3 ? 1.5 : 0) - far(b) + (b.role >= 3 ? 1.5 : 0));
        if (C.length) { const p = C[0], side = openSide(h); p.cutting = 0; p.relocT = 0; p.vcutT = 0; S.screen[t] = sc = { screener: p, handler: h, stage: 'set', t: 0, side, spot: V3(p.pos.x, 0, p.pos.z), pop: p.three > 1.05 && Math.random() < 0.65 + 0.3 * userStyle(h).drive - 0.35 * userStyle(h).three, used: false, user }; S.screenCD[t] = user ? rand(5, 8) : pnr ? rand(5, 8) : rand(8, 13); cast(['pnr'], { pri: 2, ttl: 0.8, pr: 0.25, cd: 60 }); }
      }
    }
    if (!sc) { if (bookOn(t)) { if (S.off) S.off[t] = null; continue; } offBall(t, dt, h, live && S.poss === t && (mine || ball.state === 'pass'), mine); continue; }
    if (S.off && S.off[t]) S.off[t] = null; sc.t += dt; const p = sc.screener, H = sc.handler; if (!p.onCourt || !live || downed(p) || (ball.holder !== H && sc.stage !== 'roll' && sc.stage !== 'pop')) { endScreen(t); continue; }
    if ((sc.stage === 'roll' || sc.stage === 'pop') && (ball.holder && ball.holder.team !== t || S.poss !== t)) { endScreen(t); continue; }
    const g = guardOf(H), s = S.attack[t], bx = basketX(t);
    if (sc.stage === 'set' || sc.stage === 'hold') { // 站位：貼在防守者旁邊、面向他，擋住他要追的那條路
      const ux = bx - H.pos.x, uz = -H.pos.z, l = hyp(ux, uz) || 1, lx = -uz / l, lz = ux / l, sd = sc.side * (lz >= 0 ? 1 : -1), ox = sc.ox = lx * sd, oz = sc.oz = lz * sd, tx = g.pos.x + .16*g.vel.x + ox * .77 - ux / l * 0.12, tz = g.pos.z + .16*g.vel.z + oz * .77 - uz / l * 0.12;
      if (sc.stage === 'set') { sc.spot.x = lerp(tx, sc.spot.x, Math.exp(-dt * 6)); sc.spot.z = lerp(tz, sc.spot.z, Math.exp(-dt * 6)); const dd = hyp(p.pos.x - tx, p.pos.z - tz); if (!sc.sg && dd < 5) { sc.sg = 1; signal(p, 'call'); } if (dd < .64 || (sc.t > 1.65 && dd < .95)) { sc.stage = 'hold'; sc.t = 0; sc.spot.set(p.pos.x, 0, p.pos.z); } else if (sc.t > 3.4) { endScreen(t, sc.user ? rand(9, 12) : 2.5); continue; }   /* 玩家持球時沒擋成：隔久一點才再來，不要一個接一個來擋 */ }
      else {
        const pass = distB(H) < distB(p) - 0.15 || Math.sign((H.pos.x - p.pos.x) * lx + (H.pos.z - p.pos.z) * lz) === sd && hyp(H.pos.x - p.pos.x, H.pos.z - p.pos.z) < 1.9; if (pass) sc.used = true;
        if (g && g.slowT <= 0 && hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z) < 0.8 && speedOf(g) > 0.8) { // 防守者撞上掩護
          g.slowT = fresh(g.team) ? 0.42 : 0.75; g.screenHitT = 1.5; sfx.bump && sfx.bump(0.35);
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
  const O = S.off || (S.off = [null, null]), CD = S.offCD || (S.offCD = [3, 3]); CD[t] -= dt * (1 + 0.5 * userStyle(h).three); let o = O[t];
  // Once the ball handler commits, release the off-ball pair to the
  // wings. Let a pass already aimed at the runner finish.
  if (mine && h && drivePressure(h)>.35) {
    if(o){ O[t]=null; CD[t]=Math.max(CD[t],1.2); }
    return;
  }
  if (!o) {
    if (!ok || !mine || !S.fc || h.post || (h.action && h.action !== 'move') || CD[t] > 0 || S.shotClock < 9 || S.play[t] === 'post' || distB(h) < 6 || h.holdT < 0.15 || (S.trans && S.trans.team === t && S.trans.t > 2)) return;
    const R = teams[t].filter(p => p !== h && p.role >= 1 && p.role <= 2 && !(p.cutting > 0) && !p.action && !downed(p) && !isUser(p) && hyp(p.pos.x - h.pos.x, p.pos.z - h.pos.z) > 4).sort((a, b) => b.three - a.three)[0], B = R && teams[t].filter(p => p !== h && p !== R && p.role >= 3 && !(p.cutting > 0) && !p.action && !p.post && !downed(p) && !isUser(p)).sort((a, b) => Math.abs(a.pos.z - R.pos.z) - Math.abs(b.pos.z - R.pos.z))[0]; CD[t] = R && B ? 1 : 0.4; if (!R || !B) return; if (!leaveOutlet(h, R, B)) { CD[t] = 0.3; return; }   // 兩個人都去跑掩護之前，先確定玩家還有別人可以傳
    // 一律在沒球的那一側跑（球在中間才看射手站哪邊）：射手繞出來的落點如果就是持球人站的地方，兩個人連同各自的防守者會擠成一團
    const sd = h.pos.z > 1.5 ? -1 : h.pos.z < -1.5 ? 1 : R.pos.z >= 0 ? 1 : -1, a = toWorld(t, 1.7, sd * 2.9), b = toWorld(t, 3.3, sd * 3.7), c = toWorld(t, 6.3, sd * 5.0);
    if (hyp(c.x - h.pos.x, c.z - h.pos.z) < 5 || hyp(b.x - h.pos.x, b.z - h.pos.z) < 4) { CD[t] = 0.6; return; }
    O[t] = o = { run: R, big: B, sd, t: 0, stage: 'set', a, b, c }; return;
  }
  o.t += dt; const { run: R, big: B } = o, crowd = h && h.team === t && (hyp(o.c.x - h.pos.x, o.c.z - h.pos.z) < 3.8 || hyp(o.b.x - h.pos.x, o.b.z - h.pos.z) < 3.2);   // 持球人自己走到這一側來了：不跑了，讓出空間
  if (!ok || crowd || h === R || h === B || !R.onCourt || !B.onCourt || downed(R) || downed(B) || R.action || (h && ['shoot', 'layup', 'dunk'].includes(h.action))) { if (B) B.screening = false; O[t] = null; CD[t] = crowd ? rand(3, 5) : rand(1.5, 3.5); return; }
  const near = (p, q, r) => hyp(p.pos.x - q.x, p.pos.z - q.z) < r;
  if (o.stage === 'set') { if ((near(R, o.a, 0.9) && near(B, o.b, 0.6)) || o.t > 2.4) { o.stage = 'run'; o.t = 0; } }
  else if (o.stage === 'run') { if (near(R, o.c, 0.8) || o.t > 1.9) { o.stage = 'show'; o.t = 0; if (nearestOpp(R)[1] > 1.4) signal(R, 'want'); } }
  else if (o.t > 1.1) { B.screening = false; O[t] = null; CD[t] = rand(2, 4.5); }
}
function offSpot(p) { const o = S.off && S.off[p.team]; if (!o) return null; if (p === o.big) return { x: o.b.x, z: o.b.z, run: hyp(o.b.x - p.pos.x, o.b.z - p.pos.z) > 2 }; if (p === o.run) { if (o.stage === 'set') return { x: o.a.x, z: o.a.z, run: isUser(ball.holder) && hyp(o.a.x - p.pos.x, o.a.z - p.pos.z) > 2.2 }; const past = (basketX(p.team) - p.pos.x) * S.attack[p.team] > 3.1; return past ? { x: o.c.x, z: o.c.z, run: true } : { x: o.b.x, z: o.b.z + o.sd * 0.85, run: true }; } return null; }
const isScreening = p => { if (bookScreening(p)) return true; const c = S.screen[p.team], o = S.off && S.off[p.team]; return (c && c.screener === p && c.stage === 'hold') || (o && o.big === p && o.stage === 'run'); };
// 可以接高球直接灌：會灌、正往籃下跑、離籃框近、頭上沒人擋
function lobOK(p, to) { if (!to.canDunk || !lobCan(to) || to.sta < 0.3 || !canAct(to) || distB(p) < 3.4 || distB(p) > 11) return false; const c = S.screen[to.team], roll = to.cutting > 0 || (c && c.screener === to && c.stage === 'roll') || (S.trans && S.trans.team === to.team && speedOf(to) > 4), d = distB(to), bx = basketX(to.team), v = (to.vel.x * (bx - to.pos.x) - to.vel.z * to.pos.z) / Math.max(0.3, d); if (d > 4.8 || d < 0.9 || v < 1.2) return false;
  // Reward an open hard cut even before the play assigns a roll.
  if (!roll && (v < 2.2 || d > 4.1 || nearestOpp(to)[1] < 1.25)) return false; const g = rimGuard(to); return nearestOpp(to)[1] > 0.75 && !(g && g.role >= 3 && hyp(g.pos.x - bx, g.pos.z) < 1.2 && g !== guardOf(to)); }

// 從 p 走到 w 的直線如果會從 (hx, hz) 旁邊 R 公尺內擦過：回傳繞過去的中途點（沿著最近的那一側），不會擦到就回傳 w
function skirt(p, w, hx, hz, R, bx) {
  const px = p.pos.x, pz = p.pos.z, tx = w.x - px, tz = w.z - pz, tl = hyp(tx, tz), cur = hyp(px - hx, pz - hz); if (tl < 0.8 || cur < 0.4) return w;
  if (cur < R) R = Math.min(R, Math.max(0.9, cur - 0.15));   // 已經在範圍裡：直接往外走就好，只要不是從他身上穿過去（不然會沿著圈繞著他轉）
  const u = ((hx - px) * tx + (hz - pz) * tz) / (tl * tl); if (u < 0.03 || u > 0.97) return w; let nx = px + tx * u - hx, nz = pz + tz * u - hz, m = hyp(nx, nz); if (m >= R) return w;
  if (m < 0.15) { nx = -tz / tl; nz = tx / tl; if (nx * (bx - hx) - nz * hz > 0) { nx = -nx; nz = -nz; } m = 1; }   // 正對著他走：從離籃框遠的那一側繞
  return { ...w, x: clamp(hx + nx / m * (R + 0.35), -HX + 0.55, HX - 0.55), z: clamp(hz + nz / m * (R + 0.35), -HZ + 0.45, HZ - 0.45) };
}
// 持球人身邊要留空間：除了正在幫他擋人的那一個，隊友的落點不能在他身邊（外線約 3.8 公尺內；他切到籃下時範圍縮小），已經站在裡面的快點讓開。
// 他正在移動時用他半秒後的位置算，隊友才來得及先讓開。
// 往哪邊讓：盡量照原本要去的方向，但不出界、不站到他切入的路上、不跟別的隊友疊在一起；選定方向後不反覆換。
// 要去的地方在他的另一邊時不從他身邊擦過去，先繞到旁邊再過去
function ballRoom(p, w) {
  const h = ball.holder, t = p.team; if (S.phase !== 'live' || !h || h === p || h.team !== t || p.oop || p.cutting > 0 || airborne(h)) { p.brT = -9; return w; }
  const sc = S.screen[t]; if (sc && sc.screener === p && (sc.stage === 'set' || sc.stage === 'hold')) { p.brT = -9; return w; }
  const open=driveOutlet(p,h);
  if(open){p.brT=-9;return open;}
  const R = clamp(distB(h) * 0.64, 2.2, 4.5), hx = h.pos.x + clamp(h.vel.x * 0.45, -1.8, 1.8), hz = h.pos.z + clamp(h.vel.z * 0.45, -1.8, 1.8), px = p.pos.x, pz = p.pos.z, cx = px - hx, cz = pz - hz, cur = hyp(cx, cz), dx = w.x - hx, dz = w.z - hz, d = hyp(dx, dz), bx = basketX(t);
  // 已經貼在他身邊：先直接退開（他正朝這邊運過來就往旁邊讓），不要在他身邊繞來繞去找路
  { const ox = px - h.pos.x, oz = pz - h.pos.z, o = hyp(ox, oz), hv = hyp(h.vel.x, h.vel.z); if (o < 1.7 && o > 0.05) { let ux = ox / o, uz = oz / o; if (hv > 1 && (ox * h.vel.x + oz * h.vel.z) / (o * hv) > 0.3) { const sd = ox * h.vel.z - oz * h.vel.x >= 0 ? 1 : -1; ux = sd * h.vel.z / hv * 0.9 + h.vel.x / hv * 0.3; uz = -sd * h.vel.x / hv * 0.9 + h.vel.z / hv * 0.3; }
      let x = h.pos.x + ux * 2.5, z = h.pos.z + uz * 2.5; if (Math.abs(z) > HZ - 0.45 || Math.abs(x) > HX - 0.55) { const sd = (w.x - px) * -uz + (w.z - pz) * ux >= 0 ? 1 : -1; x = clamp(px - uz * sd * 2, -HX + 0.55, HX - 0.55); z = clamp(pz + ux * sd * 2, -HZ + 0.45, HZ - 0.45); }   // 背後就是邊線：沿著邊線往要去的那一側走
      p.brT = -9; return { ...w, x, z, run: true }; } }
  if (d < R) {
    const lx = bx - hx, lz = -hz, ll = hyp(lx, lz) || 1, a0 = d > 0.5 ? Math.atan2(dx, dz) : cur > 0.2 ? Math.atan2(cx, cz) : Math.atan2(-lx, -lz), old = S.gameT - (p.brT ?? -9) < 0.6 ? p.brA : null; let best = Infinity, X = w.x, Z = w.z, A = a0;
    for (let k = 0; k < 12; k++) {
      const a = k * 0.5236, x = hx + Math.sin(a) * R, z = hz + Math.cos(a) * R; if (Math.abs(z) > HZ - 0.45 || Math.abs(x) > HX - 0.55 || x * S.attack[t] < 0.8) continue;
      let cost = 1.05 * Math.abs(wrap(a - a0)) + 0.25 * hyp(x - px, z - pz) - (a === old ? 0.9 : 0); const u = ((x - hx) * lx + (z - hz) * lz) / ll, off = Math.abs((x - hx) * lz - (z - hz) * lx) / ll; if (u > 0.3 && off < 1.7) cost += 1.6 * (1.7 - off);   // 他往籃框的路
      if (inKey(x, z, S.attack[t])) cost += 0.8;
      for (const q of teams[t]) { if (q === p || q === h) continue; const s = q.space, e = Math.min(hyp(x - q.pos.x, z - q.pos.z), s && s.h === h ? hyp(x - s.x, z - s.z) : 9); cost += 1.1 * Math.max(0, 2.8 - e); }
      if (cost < best) { best = cost; X = x; Z = z; A = a; }
    }
    if (best === Infinity) return w; p.brA = A; p.brT = S.gameT; w = { ...w, x: X, z: Z, run: w.run || cur < R * 0.62 };
  } else if (cur >= R - 0.2) p.brT = -9;
  return skirt(p, w, hx, hz, Math.min(R, 2.4), bx);
}

// ================= 誰在防持球人、什麼時候才協防 =================
// 玩家操作的隊友（不是照對位防持球人的那個）自己跑上去貼住持球人超過 0.3 秒：兩個人換防——玩家防持球人，原本防他的電腦隊友改去顧玩家丟下的那個人。
// 不換的話就是兩個人擠在持球人身邊、另一個對手沒人防。換了之後維持到這一波防守結束（球權轉換或死球），之後球傳到誰手上都照新的對位；只是路過（不到 0.3 秒）不算
function userSwitch(h, dt) {
  if (S.dmap && (S.phase !== 'live' || S.poss !== 1)) S.dmap = null;
  if (S.dmapB && (S.phase !== 'live' || S.poss !== 0)) S.dmapB = null;   // 球權轉換或死球：回到照位置對位
  const one = (c, k) => {   // c：某個真人操作的人；k：記秒數的地方
    if (AUTO || !h || !c || c.team === h.team || S.phase !== 'live' || !solid(c)) { k.swT = 0; return; } const g = guardOf(h); if (!g || g === c || humans.length && isUser(g)) { k.swT = 0; return; }
    const dx = h.pos.x - c.pos.x, dz = h.pos.z - c.pos.z, l = hyp(dx, dz) || 1, to = (c.vel.x * dx + c.vel.z * dz) / l; if (l > 1.9 && !(l < 3.6 && to > 2)) { k.swT = 0; return; }   // 已經貼上去，或正朝他衝過去
    k.swT = (k.swT || 0) + dt; if (k.swT < 0.22) return; k.swT = 0; userTook(c, h);
  };
  one(ctrl, S); for (const s of humans) one(s.p, s);
}
// 協防只在這幾種情況才上：持球人真的往籃框切、已經殺到籃下、防他的人倒了、或被過了而且對方還在往裡面走。
// 站在中距離運球、背框拿球都不夾——不然對方一個人運球，三四個防守者圍過去
function helpWanted(h) {
  const d = distB(h), prim = guardOf(h), bx = basketX(h.team), drive = ((bx - h.pos.x) * h.vel.x - h.pos.z * h.vel.z) / Math.max(0.3, d);   // drive：往籃框的速度（公尺／秒）
  const beaten = !prim || downed(prim) || (distB(prim, h.team) > d + 0.6 && drive > 0.8);
  const sr = scoutRead(h), more = sr ? sr.drive * SCW.help : 0; if (guardLine(1 - h.team) && !isUser(h)) { S.helpNeed = false; return false; }
  S.helpNeed = (drive > 1.7 - 0.4 * more && d < 7.5 + 1.2 * more) || d < 2.6 || (beaten && d < 9);   // 籃下的人先到位（rimHelper）可以早一點：他只是站到籃框前面，不會跑出去。防守者從起步到跑起來要半秒以上，等對方進到七公尺才動就來不及
  if ((drive > 1.7 - 0.4 * more && d < 6.5 + more) || d < 2.6 || (beaten && d < 7.5)) { S.helpAt = S.gameT; S.helpH = h; return true; }
  // 換回原對位前留一小段反應時間。持球人急停，主防已回到
  // 他與籃框之間，協防就不必再往同一點追半秒。
  const age = S.gameT - (S.helpAt ?? -9);
  if (S.helpH !== h || age >= .45 || d >= 5) return false;
  if (age >= .14 && d >= 3 && drive < 1.25 && prim && !h.action) {
    const dx = prim.pos.x - h.pos.x, dz = prim.pos.z - h.pos.z;
    const ahead = (dx*(bx-h.pos.x) - dz*h.pos.z) / d;
    if (ahead > .15 && dx*dx + dz*dz < 1.9**2) {
      S.helpH = null;
      return false;
    }
  }
  return true;
}
// 弱側低位：進攻的五個人都拉在外線時，防守方每個人都跟著出去，禁區是空的——對方一切進來，籃下根本沒有人可以補。
// 所以離球最遠的那個防守者（他防的人在弱側、隔著兩次傳球以上）先縮到禁區邊站著：站在禁區線外半步（不算防守三秒）、靠自己防的人那一側。
// 他防的人一接到球、或球正傳向他，就撲回去（closeT）；籃下本來就有人（有人防的對象在裡面、或玩家自己站在那裡）就不用
function pickLow(h0) {
  const h = h0 || (ball.state === 'pass' && ball.pass && !ball.pass.lob ? ball.pass.to : null), cur = S.lowMan;
  if (S.phase !== 'live' || !S.fc || !h || h.team < 0 || S.poss !== h.team || (S.back && S.back.team === h.team) || distB(h) > 12.5) return null;   // 回防中另外有人守籃下（10e_rotate.js 的 transSpot）
  const t = 1 - h.team; if (S.defense[t] === 'zone') return null;
  const bx = basketX(h.team), prim = guardOf(h), sc = S.screen[h.team];
  const ok = q => q !== prim && !isUser(q) && solid(q) && !downed(q) && !(q.closeT > 0) && manOf(q) !== h && distB(manOf(q)) >= 4.8 && !(sc && sc.screener === manOf(q));
  let best = null, bs = 5.5 - clamp(1.8 * paintD(t), -2, 0.6), inside = false;   // 籃下強的球隊弱側縮得早，籃下弱的球隊捨不得放掉外線的人
  for (const q of teams[t]) {
    if (q !== prim && solid(q) && !downed(q) && hyp(q.pos.x - bx, q.pos.z) < 3.5 && (isUser(q) || distB(manOf(q)) < 4.8)) inside = true;   // 籃下已經有人
    if (!ok(q)) continue; const m = manOf(q), far = hyp(m.pos.x - h.pos.x, m.pos.z - h.pos.z); if (far < 5.5) continue;
    const v = far + (q.role >= 3 ? 1.2 : 0) - (m.three >= 0.95 && isThreeSpot(m.pos.x, m.pos.z, m.team) ? 1 : 0) + (cur && cur.p === q ? 1.5 : 0) + (hyp(q.pos.x - bx, q.pos.z) < 3.5 ? 1.2 : 0); if (v > bs) { bs = v; best = q; }
  }
  if (inside || !best) { if (cur && S.gameT - cur.at < 0.9 && ok(cur.p)) return cur; return null; }   // 有人穿過禁區一下、或球剛轉到另一邊：晚一點才撤，不要一進一退
  const m = manOf(best), s = S.attack[h.team], same = cur && cur.p === best;
  const side = Math.abs(m.pos.z) > 0.8 ? Math.sign(m.pos.z) : same ? cur.side : Math.abs(h.pos.z) > 0.5 ? -Math.sign(h.pos.z) : best.pos.z < 0 ? -1 : 1;
  let u = clamp(0.5 + 0.17 * (bx - h.pos.x) * s, 0.9, 1.7); const z = side * (KEY_HALF + 0.42);
  for (let k = 0; k < 3; k++) { const x = bx - s * u; if (!players.some(q => q !== best && q.onCourt && solid(q) && hyp(q.pos.x - x, q.pos.z - z) < 0.8)) break; u += 0.9; }   // 那一點已經站了別人（低位要球的人、隊友）：沿禁區線往外讓一步，不頂著人原地踏步
  return { p: best, side, at: S.gameT, x: bx - s * u, z };
}
// 補防的人站的那一點：擋在持球人和籃框之間、靠籃框這一頭（離框 0.9～1.7 公尺，他越近就退得越靠框）。
// 不是貼到他身邊夾，也不跑到外面去迎：站在他身邊的話加上防他的人就是兩個人圍著；站得太外面，他還在外線時籃下的人會被拉出來
function helpSpot(h) { const lane = toRim(h), sr = scoutRead(h), off = clamp(distB(h) - 1.9, 0.9, 1.7 + (sr ? 0.5 * sr.drive * SCW.help : 0)), bx = basketX(h.team); return { x: bx - lane.x * off, z: -lane.z * off, lane }; }   // 試過站到「他等一下會經過的線上」（用速度預判）：他繞弧線時會被帶偏，900 回合測下來每回合多失 0.15 分，所以還是照他現在的位置站
// 這個人現在是不是在補防持球人（協防被指派、或對方起步上籃時負責封的那個）
function helpingNow(p) { const hs = S.helpRot && S.helpRot[p.team]; return p.rimT > 0 || !!(hs && hs.helper === p && hs.handler === ball.holder); }
// 補防的人可以留在禁區裡等：只到他的防守三秒數到 2 秒為止。協防一開一關很多次時，沒在協防的那幾段會一直累計、人卻始終沒離開禁區，
// 數到 2 秒還不走就會被吹——所以過了 2 秒不管是不是在補防都先走出去
// 快攻回防時守籃下的那個人也可以留，但球沒有正在往裡攻的話只留 1.2 秒：從籃下走到禁區外要一秒半，等到 2 秒才走一定超時
function helpStay(p) {
  if (p.dkeyT > 2) return false; if (helpingNow(p)) return true;
  const B = S.back; if (!B || B.rim !== p || B.team === p.team) return false; if (!(p.dkeyT > 1.2)) return true;
  const h = ball.holder; if (!h || h.team !== B.team) return false; const d = distB(h) || 1; return d < 9.5 && ((basketX(h.team) - h.pos.x) * h.vel.x - h.pos.z * h.vel.z) / d > 2;
}
// 籃下的補防：持球人正往籃框切，本來就站在籃框附近（3.6 公尺內）的防守者裡離補防站位最近的那個去擋。不是照對位防他的人、也不是玩家操作的人
function rimHelper(h) {
  const t = 1 - h.team, prim = guardOf(h), bx = basketX(h.team); if (S.defense[t] === 'zone' || !S.fc) return null;
  const hp = helpSpot(h); let best = null, bd = 9; for (const q of teams[t]) { if (q === prim || isUser(q) || !solid(q) || downed(q) || hyp(q.pos.x - bx, q.pos.z) > 3.6) continue; const d = hyp(q.pos.x + 0.19 * q.vel.x - hp.x, q.pos.z + 0.19 * q.vel.z - hp.z); if (d < bd) { bd = d; best = q; } }
  return best ? { helper: best, man: manOf(best), rot: rotFor(h, best, S.helpRot && S.helpRot[t]), handler: h } : null;
}
