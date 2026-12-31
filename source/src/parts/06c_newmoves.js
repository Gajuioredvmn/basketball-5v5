// ================= 更多腳步：假動作後跨步上籃、試探步、背框轉身切入、歐洲步、補籃、手遞手 =================
const toRim = p => V3(basketX(p.team) - p.pos.x, 0, -p.pos.z).normalize();
const stickTo = (p, B) => inp.mag > 0.4 ? (inp.x * B.x + inp.z * B.z) / inp.mag : 0;          // 搖桿往籃框推的程度（1＝正對籃框、−1＝往後拉）
const stickSide = (p, B) => inp.mag > 0.45 ? (inp.x * B.z - inp.z * B.x) / inp.mag : 0;       // 搖桿往左（＋）往右（−）的程度，以面向籃框為準
// 剛做完投籃假動作，往籃框推＋籃球：防守的人還在空中，從他旁邊跨一大步上籃
function stepThrough(p) {
  if (S.gameT - (p.fakeT || -9) > 1.5 || p.drib || ball.holder !== p) return false; const d = distB(p), B = toRim(p); if (d > 3.7) return false; if (isUser(p) ? stickTo(p, B) < 0.4 : !p.wantStep) return false; p.wantStep = false;
  if (d < 1.95) { cast(['stepth'], { pri: 3, ttl: 0.4, pr: 0.6, cd: 70 }); closeShot(p, true); return true; }
  // After a pump fake the player gets one step off his pivot. Use
  // the last plant of the original motion. The remaining distance to
  // the hoop belongs to the ball, not a stretched run-up.
  const reach=Math.min(d,(1.54+.18*smooth(2.2,3.1,d))*p.scale);
  const rim=V3(p.pos.x+B.x*reach,RIM_H,p.pos.z+B.z*reach);
  const g = nearestOpp(p)[0], ss = isUser(p) ? stickSide(p, B) : g ? -Math.sign((g.pos.x - p.pos.x) * B.z - (g.pos.z - p.pos.z) * B.x) * 0.5 : 0; let best = null;
  // From farther out favour the longer side step when its captured
  // foot spacing also fits. Mirror the hip and the release together.
  const longer=.55*smooth(2.65,3.12,d);
  for(const [n,from] of [['lu1',[32,37]],['lu2',[31,36]]]){
    const U={...LU[n],from};
    for(const mir of [false,true]){
      const P=pathPlan(p,n,mir,rim,U);
      const c=P.cost+(n==='lu2'?longer:0)+Math.max(0,P.sc-1.5)*9+
        ((mir?-1:1)*ss>0?.35:0)+rand(0,.15);
      if(!best || c<best.c)best={c,n,mir,U,P};
    }
  }
  if (!best || best.P.sc > 1.75) return false; const { n, mir, U, P } = best; p.reverse = false; p.released = false; p.shotKind = 'layup'; p.floater = false; p.sh = null; cast(['stepth'], { pri: 3, ttl: 0.4, pr: 0.6, cd: 70 });
  const A = act(p, 'layup', n, { mir, from: P.f, key: 'rel', tgt: { x: P.T.x, z: P.T.z, yaw: P.yaw }, gain: 1.3, scale: clamp(P.sc, .80, 1.10), rate: U.rate, hs: layHop(p, n, p.jmp, U.rate), on: k => { if (k === 'rel' && !p.released && !p.clutched && ball.holder === p) releaseShot(p); if (k === 'land') p.landT = 0.2; } });
  A.maxWarp=1.4;A.steer=1.6;A.leap=.65;
  p.clutched = false; A.to = Math.min(A.to, A.ev.land + 11); p.euro = null; tutEv('stepth'); finishMeter(p, A); notifyShot(p); return true;
}
// 試探步：還沒運球時，前腳往防守的人踩一步又收回來，看他退不退
function jabStep(p) {
  if (!canAct(p) || p.drib || p.usedDrib || ball.holder !== p || p.A.bl.fly || S.gameT - (p.jabT || -9) < 0.75) return false; const B = toRim(p), g = guardOf(p), yaw = Math.atan2(B.x, B.z); if (Math.abs(wrap(yaw - p.facing)) > 1.4) return false;
  p.jabT = S.gameT; act(p, 'jab', 'fJab', { from: 1, mir: !!p.lefty, rate: 1.25, gain: 1.3, tgt: { yaw }, key: 'top', hl: 0.09 }); cast(['jab'], { pri: 2, ttl: 0.3, pr: 0.3, cd: 90 }); tutEv('jab');
  if (g && g.A && canAct(g) && hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z) < 2.0) { const ch = clamp(0.5 * p.handle / g.def, 0.2, 0.75) * (p.jabs > 1 ? 0.6 : 1); if (Math.random() < ch) { if (isUser(g)) g.slowT = Math.max(g.slowT, 0.25); else { g.biteT = 0.22; g.biteDir = B.clone().multiplyScalar(0.62); } p.openT = Math.max(p.openT, 0.5); } } p.jabs = (p.jabs || 0) + 1; return true;
}
// 傳球假動作：照真的傳球起手，球送出去到一半又收回來（球沒離手）。盯著那條傳球路線的防守者可能跟著撲過去一步，露出空檔
function passFake(p, to) {
  if (!to || !canAct(p) || ball.holder !== p || p.A.bl.fly || p.post || S.gameT - (p.pfT || -9) < 0.55) return false;
  const pi = (p.num + 2) % 3, clip = 'pp' + (pi + 1), az = shortDeliveries[pi][2], yaw = p.facing + clamp(wrap(dirTo(p, to.pos.x, to.pos.z) - az * D2R - p.facing), -0.55, 0.55);
  if (p.drib) pickUp(p); p.pfT = S.gameT; p.pfN = S.gameT - (p.pfL || -9) < 6 ? (p.pfN || 0) + 1 : 1; p.pfL = S.gameT;
  act(p, 'pfake', clip, { from: 0, key: 'top', tgt: { yaw }, gain: 2.2, rate: 1.05 }); cast(['pfake'], { pri: 2, ttl: 0.3, pr: 0.3, cd: 90 });
  const lx = to.pos.x - p.pos.x, lz = to.pos.z - p.pos.z, ll = hyp(lx, lz) || 1, ux = lx / ll, uz = lz / ll; let bit = false;
  for (const q of opp(p)) {
    if (!q.A || !canAct(q) || q.biteT > 0 || downed(q)) continue; const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, d = hyp(dx, dz), along = dx * ux + dz * uz, px = along * ux - dx, pz = along * uz - dz, off = hyp(px, pz);
    const onBall = d < 2.1 && guardOf(p) === q, lane = !onBall && along > 0.8 && along < ll + 0.8 && off < 2.1 && (guardOf(to) === q || off < 1.3); if (!onBall && !lane || off < 0.25) continue;
    const ch = clamp(0.4 * (0.7 + 0.3 * p.pass) / clamp(q.def, 0.8, 1.4), 0.12, 0.6) * Math.pow(0.5, p.pfN - 1) * [1.2, 1, 0.8][S.diff] * (lane ? 0.8 : 1); if (Math.random() >= ch) continue; bit = true;
    if (isUser(q)) q.slowT = Math.max(q.slowT, 0.3); else { q.biteT = rand(0.24, 0.34); q.biteDir = V3(px / off, 0, pz / off).multiplyScalar(onBall ? 0.5 : 0.62); }
  }
  if (bit) { p.openT = Math.max(p.openT, 0.6); }
  return true;
}
// 背框單打時往籃框推＋籃球：靠一下、轉身切過去直接放進（或灌進）
function dropStep(p) { dreamShake(p); if (p.action !== 'move' && !p.queue) return false; p.buf = { k: 1, t: 1.15, up: true }; p.wantDrop = S.gameT; return true; }
// 上籃時搖桿往旁邊推＝歐洲步：先往反方向踩一大步，再跨回推的那一邊
function euroPick(p, rim, ux, uz) {
  if (!p.drib || distB(p) < 2.4 || inp.mag < 0.5) return null; const l = inp.x * uz - inp.z * ux, f = inp.x * ux + inp.z * uz; if (Math.abs(l) < 0.55 * inp.mag || f < -0.35) return null;
  const own = sig(p, 'lB'), n = own && db.by[own].j.bs === 'gl2' ? own : 'gl2', mir = l < 0, U = luOf(n), P = layPlan(p, n, mir, rim, U, nearestOpp(p)[1]); return { c: 0, n, mir, U, P, euro: true };
}
// 補籃：進攻方跳起來碰到沒進的球，不拿下來，直接用手掌點回籃框（玩家：跳起來之後再按一下籃球）
function tipIn(p) {
  const bx = basketX(p.team), d = hyp(ball.pos.x - bx, ball.pos.z); if (p.team !== reboundTeam() || d > 1.25 || ball.pos.y < 2.55 || p.jy < 0.12 || S.phase !== 'live') return false;
  if (isUser(p) ? !(p.tipQ > 0) : Math.random() > 0.2 + 0.16 * p.reb * (S.shotClock < 3 ? 2 : 1)) return false;
  const cd = nearestOpp(p)[1], pr = clamp(0.44 + (p.reb - 1) * 0.16 + (p.jmp - 1) * 0.3 - (cd < 0.8 ? 0.12 : 0) - (d > 0.8 ? 0.1 : 0) + (isUser(p) ? 0.08 : 0), 0.2, 0.72), make = Math.random() < pr, tgt = V3(bx, RIM_H, 0), o = V3(ball.pos.x - bx, 0, ball.pos.z); if (o.length() < 0.05) o.set(-Math.sign(bx), 0, 0); o.normalize();
  if (make) { tgt.x += rand(-0.03, 0.03); tgt.z += rand(-0.03, 0.03); } else tgt.addScaledVector(o, Math.random() < 0.5 ? rand(0.25, 0.32) : -rand(0.33, 0.38));
  S.stats[p.team].oreb = (S.stats[p.team].oreb || 0) + 1; S.stats[p.team].reb++; p.st.reb++; S.stats[p.team].fga++; p.st.fga++; const s = S.attack[p.team]; ball.hRec = { team: p.team, num: p.num, dep: HX - p.pos.x * s, v: p.pos.z * s, three: false, made: false }; (S.shots = S.shots || []).push(ball.hRec);
  const from = ball.pos.clone(); ball.state = 'shot'; ball.holder = null; ball.pass = null; ball.lastTeam = p.team; ball.missed = false; ball.rimTouched = false; ball.netV = 2.4; ball.shot = { team: p.team, shooter: p, three: false, t: 0, tried: new Set(), kind: 'tip', make, cd, buzzer: S.clock < 1.2, glow: false }; ball.shotRec = null; ball.vel.copy(launch(from, tgt, clamp(0.24 + d * 0.16, 0.24, 0.45))); ball.prevY = ball.pos.y;
  if (S.shotClock < 14) S.shotClock = 14; p.noGrabT = 0.45; p.tipQ = 0; p.tipT = 0.16; sfx.catch(0.8); PB.shot = null; tutEv('tipin'); return true;
}
// 兩個隊友靠在一起：直接把球交到他手上，不用丟
function handOff(p,to){
  const x=to.pos.x-p.pos.x,z=to.pos.z-p.pos.z,d=hyp(x,z);
  if(p.post || d>=1.55 || Math.abs(wrap(dirTo(p,to.pos.x,to.pos.z)-p.facing))>=1.9)return false;
  // A cutter already sprinting away won't be at the inside hip
  // when the ball arrives. Step into a short lead pass instead.
  if((S.trans?.team===p.team || !S.fc) && p.vel.x*S.attack[p.team]>2.6 &&
     to.vel.x*S.attack[p.team]>1.35)return false;
  return x*to.vel.x+z*to.vel.z<1.6*d;
}
// 電腦在外圍接到球、有人貼著：四成機會不急著下球，先三威脅站好
function triCatch(p) {
  p.jabs = 0; p.triT = 0;
  if (isUser(p) || !S.fc || p.pos.x * S.attack[p.team] < 0.5) return;
  const d = distB(p), cd = nearestOpp(p)[1];
  // 接到空檔傳球先站穩。沿用上次持球的移動目標，會在第一次讀防守前就自動下球。
  if (d > 4.5 && d < 8.6 && cd > 2.6 && speedOf(p) < 2 && !rimOpen(p)) {
    p.drive = {x:p.pos.x,z:p.pos.z};
    p.setCatch = p.catchT;
    p.decT = clamp(p.decT,.19,.27);
    return;
  }
  if (d > 4.8 && d < 9.2 && cd < 2.8 && S.shotClock > 7 && !(S.trans && S.trans.team === p.team) && Math.random() < 0.42) p.triT = rand(0.7, 1.4);
}
