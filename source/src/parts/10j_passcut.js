
// ================= 傳球會不會被抄 =================
// 球照真的路線飛。每一次傳球，守方五個人各自算：球飛過來的路上，有沒有一點是我（反應過來、移過去、伸手或跳起來）碰得到的。
// 最有把握的那個去攔，攔不攔得到看差多遠、他多會守、傳的人多會傳；手真的碰到球才算。
// 傳球的人出手前（換一種傳法繞過去）、隊友站位、電腦選擇傳給誰，用的都是同一套算法，所以「看起來傳得到」跟「真的傳得到」是同一回事。
const CUT_DT = 0.04, _cutP = [0, 0, 0];
// 守的人 q：球出手 t 秒後飛到 (x, y, z)，他碰得到的把握 0～1。rt＝幾秒才反應過來
function cutReach(q, x, y, z, t, rt, lead) {
  const m = Math.min(t + lead, 0.4), gx = q.pos.x + q.vel.x * m, gz = q.pos.z + q.vel.z * m, mv = Math.max(0, t - rt), d = Math.max(0, hyp(x - gx, z - gz) - Math.min(2.1 * mv * mv, 1.3)), up = y - q.reach + 0.05;
  if (d > 1.1) return 0;
  if (up <= 0) { const dy = y - 1.5 * (q.scale || 1), h = y < 0.95 ? 0.45 : Math.sqrt(Math.max(0.03, 0.56 - dy * dy)); return smooth(h + 0.12, h - 0.55, d) * smooth(0.1, 0.3, t); }
  const lim = (0.42 + 0.1 * q.blk) * (q.jmp || 1); if (up > lim || t < 0.34 || isUser(q)) return 0;
  return -0.8 * smooth(0.65, 0.2, d) * smooth(lim * 1.05, lim * 0.45, up) * smooth(0.34, 0.5, t);   // 負的＝要跳起來
}
// 沿著球路找最危險的那一點。x0…：出手點；v：初速；T：飛多久
function cutScan(x, y, z, vx, vy, vz, T, from, to, lead = 0, skip = null) {
  let best = null, bv = 0.06; const h = CUT_DT; for (let t = h; t < T - 0.05; t += h) {
    vy -= G * h; x += vx * h; y += vy * h; z += vz * h; if (y < BALL_R) { y = BALL_R; vy = Math.abs(vy) * 0.76; vx *= 0.88; vz *= 0.88; } if (t < 0.12) continue;
    for (const q of opp(from)) { /* 最後 0.2 秒接球的人會迎上去、用身體護著 */ if (q === skip || downed(q) || !solid(q) || airborne(q) || q.action === 'fall' || q.slowT > 0.3) continue; const w = (t > T - 0.2 ? 0.4 : 1) * cutReach(q, x, y, z, t, 0.24 * (q.team === 1 ? D().react : 1) - (q.prd && q.prd.ok ? 0.1 : 0) - lead, lead), a = Math.abs(w); if (a > bv) { bv = a; best = { q, t, x, y, z, w: a, jump: w < 0 }; } }
  }
  if (best) best.p = clamp(best.w * 1.0 * best.q.def * (best.q.team === 1 ? D().steal : 1) / Math.pow(from.pass || 1, 0.8) * (globalThis.CUTK ?? 1), 0, 0.85);
  return best;
}
// 球路上有沒有站著人（敵我都算，不管他有沒有要攔）：球會直接打到身體彈掉。回傳 0～1
function bodyScan(x, y, z, vx, vy, vz, T, from, to, lead) {
  if (globalThis.NOBODY || S.phase !== 'live') return 0; let w = 0; const h = 0.03;
  for (let t = h; t < T - 0.07; t += h) {
    vy -= G * h; x += vx * h; y += vy * h; z += vz * h; if (y < BALL_R) { y = BALL_R; vy = Math.abs(vy) * 0.76; vx *= 0.88; vz *= 0.88; }
    for (const q of players) { if (q === from || q === to || !q.onCourt || q.hidden) continue; const k = q.scale || 1, top = (downed(q) ? 0.6 : 1.97 * k) + (q.jy || 0); if (y > top + 0.12) continue; const m = Math.min(lead + t, 0.45), d = hyp(x - q.pos.x - q.vel.x * m, z - q.pos.z - q.vel.z * m), arm = q.team !== from.team && t < 0.14 && y > 0.95 && y < 2.05 * k && !globalThis.NVETO ? 0.13 : 0, r = (y < 0.95 ? 0.16 : y < 1.6 * k ? 0.23 : 0.15) * k + arm + BALL_R + 0.13 * smooth(0.3, 1.5, hyp(q.vel.x, q.vel.z)); w = Math.max(w, smooth(r + 0.08, r - 0.03, d));   /* 正在動的人預測不準，多留一點 */ }
    if (w > 0.98) break;
  }
  return w;
}
const _cutT = V3();
// 還沒傳：照這種傳法傳給他，會被抄的機會。lead＝起手動作大約要多久
function passOdds(p, to, kind = 'passC', lead = 0.28, skip = null) {
  const dx = to.pos.x - p.pos.x, dz = to.pos.z - p.pos.z, l = hyp(dx, dz) || 1, from = { x: p.pos.x + p.vel.x * lead * 0.6 + dx / l * 0.35, y: (kind === 'hook' || kind === 'skip' || kind === 'passO' || kind === 'high' ? 2.0 : 1.35) * (p.scale || 1), z: p.pos.z + p.vel.z * lead * 0.6 + dz / l * 0.35 };
  // 單手傳是從身體側邊出手的（passHand）：從那一側算起，才看得出來繞不繞得過站在正前方的人
  { const tn = wrap(Math.atan2(dx, dz) - p.facing), one = ONEHAND.has(kind) || (kind === 'passC' || kind === 'passB') && Math.abs(tn) > 1.13; if (one && p.A) { const sg = (Math.abs(tn) > 0.23 ? tn > 0 : p.A.hand === 0) ? 0.36 : -0.36; from.x += Math.cos(p.facing) * sg; from.z -= Math.sin(p.facing) * sg; } }
  const spd = p.passSpd; p.passSpd = 12.5; const T = catchPoint(_cutT, p, to, kind, from); p.passSpd = spd; let vx = (_cutT.x - from.x) / T, vz = (_cutT.z - from.z) / T, vy = (_cutT.y - from.y) / T + 0.5 * G * T;
  if (kind === 'passB' || kind === 'pocket') { const f = bounceFlight(from.y, _cutT.y, BALL_R, G, T); vx = (_cutT.x - from.x) * f.horizontal; vz = (_cutT.z - from.z) * f.horizontal; vy = f.vy; }
  const c = cutScan(from.x, from.y, from.z, vx, vy, vz, T, p, to, lead, skip), hit = to === _ghost ? 0 : 0.85 * bodyScan(from.x, from.y, from.z, vx, vy, vz, T, p, to, lead);
  return hit > (c ? c.p : 0.05) ? { ...(c || { q: null, t: 0, x: from.x, y: from.y, z: from.z, w: hit }), p: hit, body: true } : c;
}
// 換一種傳法繞得過去就換：地板、頭上、勾傳、大弧線
const ONEHAND = new Set(['lead', 'hook', 'wrap', 'pocket', 'lookaway', 'shovel', 'outlet']);
const OTHER = [['lead', 2.4, 8.6], ['passB', 2, 8.2], ['high', 3, 9.5], ['hook', 3.1, 8.5], ['skip', 6, 13], ['passO', 4, 12], ['passC', 1.5, 8.6]];
function saferPass(p, to, kind, lane) {
  // The generic risk estimate starts the flight on the centre line.
  // A single committed defender has already shown which side is
  // open. Preserve the wide bounce under raised arms, or the high
  // arc over low hands. Further traffic still needs a second read.
  // Test the wide bounce on the side it will really take, so only
  // another body beyond that defender sends us looking for a new pass.
  // A planted guard is already measured by the lane reader itself.
  const wide=lane.bounceLane?.q;
  let blocked=false;
  if(lane.guards===1 && !(kind==='passB' && wide && speedOf(wide)<1)){
    const was=p.bounceLane;
    p.bounceLane=kind==='passB' && lane.bounceLane ? {...lane.bounceLane} : null;
    blocked=!!passOdds(p,to,kind)?.body;
    p.bounceLane=was;
  }
  if(lane.guards===1 && !blocked && (kind==='passB' && lane.bounceLane && lane.low<.28 ||
      kind==='high' && lane.low>.55 && lane.high<.24))return kind;
  if (['passH', 'oop', 'behind', 'shovel', 'touch', 'wrap'].includes(kind)) return kind; const o = passOdds(p, to, kind); if (!o || o.p < 0.07 || kind === 'outlet' && !o.body || kind === 'pocket' && o.body) return kind;
  const d = hyp(to.pos.x - p.pos.x, to.pos.z - p.pos.z); let best = kind, bp = o.p - 0.04; for (const [k, a, b] of OTHER) { if (k === kind || d < a || d > b) continue; const e = passOdds(p, to, k), v = e ? e.p : 0; if (v < bp) { bp = v; best = k; } }
  return best;
}
// 傳給他（或站在某一點的人）最安全的傳法，會被抄的機會
function bestOdds(p, to, skip) { const d = hyp(to.pos.x - p.pos.x, to.pos.z - p.pos.z); let b = 1; for (const k of ['passC', 'passB', 'high', 'passO']) { if (k === 'high' && d < 3 || k === 'passO' && d < 4 || k === 'passB' && d > 8.2) continue; const o = passOdds(p, to, k, 0.28, skip), v = o ? o.p : 0; if (v < b) b = v; if (b === 0) break; } return b; }
// 電腦傳球前估風險用（同一刻同一對人只算一次）
function feedRisk(p, q) { const M = p.frM && p.frT === S.gameT ? p.frM : (p.frT = S.gameT, p.frM = new Map()); let v = M.get(q); if (v == null) M.set(q, v = bestOdds(p, q)); return v; }
const _ghost = { pos: { x: 0, z: 0 }, vel: { x: 0, z: 0 }, facing: 0, scale: 1 };
// 隊友如果站在 (x, z)：防他的人會跟著過來，不算；看其他人擋不擋得到
function spotOdds(h, x, z, own, k) { _ghost.pos.x = x; _ghost.pos.z = z; _ghost.facing = Math.atan2(h.pos.x - x, h.pos.z - z); _ghost.scale = k || 1; return bestOdds(h, _ghost, own); }
// 傳球的人一起手，路線旁最有機會的那個人看不看得出來（守得好、對手難度高的看得出來的次數多）
function spotPass(p, to, kind) { const c = passOdds(p, to, kind); if (!c || !c.q || isUser(c.q) || Math.random() > clamp(0.62 * c.q.def / (c.q.team === 1 ? D().react : 1), 0.25, 0.92)) return null; return c; }
// 球離手那一刻：決定誰去攔、攔不攔得到
function planCut(ps) {
  if (S.phase !== 'live' || ps.lob || ps.hand) return; const v = ball.vel, c = cutScan(ball.pos.x, ball.pos.y, ball.pos.z, v.x, v.y, v.z, ps.T, ps.from, ps.to); if (!c) return;
  const ok = Math.random() < c.p; if (!ok && Math.random() > 0.35 + 0.5 * c.w) return; ps.cut = { ...c, ok, clean: Math.random() < (c.jump ? 0.15 : 0.55) };
}
function tipPass(q, ps, clean) {
  const h=ps.from;
  sfx.oh();
  if(clean){
    S.stats[q.team].stl++;q.st.stl++;
    S.stats[h.team].tov++;h.st.tov++;
    pbpSteal(q,true);
    // giveBall reads the live reach to carry the interception grip
    // through the first gather. Retire it after the transition.
    giveBall(q,'steal');
    q.lane=null;
    return;
  }
  q.lane=null;
  // A tip is a live ball. Settle the steal and turnover only when
  // the defense controls it, including a teammate chasing it down.
  ps.deflected=true;
  ball.poke={handler:h,defender:q,pass:true};
  const v = ball.vel, l = hyp(v.x, v.z) || 1, sd = Math.random() < 0.5 ? 1 : -1, k = rand(0.8, 1.8); sfx.poke(ball.pos, camera); ball.state = 'loose'; ball.lastTeam = q.team;
  ball.vel.set(-v.x / l * rand(0.2, 1.4) - v.z / l * sd * k, rand(0.4, 1.4), -v.z / l * rand(0.2, 1.4) + v.x / l * sd * k); ps.to.noGrabT = Math.max(ps.to.noGrabT, 0.3); q.noGrabT = 0.12;
}
// 球一格會飛二十公分，只看每一格的位置會從手中間跳過去：看手掌離「這一格球走過的那一段」多近
function palmSweep(q, dt) {
  let best = 9, bu = 0; const vx = ball.vel.x * dt, vy = ball.vel.y * dt, vz = ball.vel.z * dt, l2 = vx * vx + vy * vy + vz * vz || 1e-6; q.A.palm(0, _th[0]); q.A.palm(1, _th[1]);
  for (const h of _th) { const ax = h[0] - ball.pos.x, ay = h[1] - ball.pos.y, az = h[2] - ball.pos.z, u = clamp((ax * vx + ay * vy + az * vz) / l2, -1, 0), d = Math.hypot(ax - vx * u, ay - vy * u, az - vz * u); if (d < best) { best = d; bu = u; } }
  return [best - BALL_R, bu];
}
// 每一格：去攔的人伸手或起跳，手真的碰到球才算。回傳 true＝球已經不是這次傳球了
function runCut(ps, dt) {
  const C = ps.cut; if (!C) return false; const q = C.q, left = C.t - ps.t; if (left < -0.16 || downed(q)) { ps.cut = null; return false; }
  if (left > 0.02 && !(C.jump && C.j)) { const B = ballAt(left, _cutT); C.x = B.x; C.y = B.y; C.z = B.z; }   // 接球的人會移動，球路跟著微調：攔的人也跟著修正
  if (!C.jump) { if (!C.j && left < 0.42 && !q.action) { C.j = 1; q.lane = { ps, tc: left, ok: C.ok, early: 1 };
    if(C.ok)(ps.readers??=[]).push(q); } /* 手臂抬起來要時間：早一點就開始伸 */ }
  else if (!C.j) {
    const n = q.num % 3, clip = ['gb4', 'gb5', 'gb3'][n], from = [6, 4, 5][n], need = (db.by[clip].i.apex - from) / 30 / 1.14; if (left > need + 0.02) return false; C.j = 1; if (!canAct(q) || airborne(q) || hyp(C.x - q.pos.x, C.z - q.pos.z) > 0.85) { ps.cut = null; return false; }
    const dx = C.x - q.pos.x, dz = C.z - q.pos.z, d = hyp(dx, dz) || 1, yaw = dirTo(q, ball.pos.x, ball.pos.z), go = clamp(d - 0.3, 0, 0.35), lh = dx * Math.cos(yaw) - dz * Math.sin(yaw) > 0;
    act(q, 'block', clip, { from, mir: lh, key: 'apex', gain: 1.5, hs: q.A.an.hopFor(clip, 'apex', clamp(C.y - q.reach + (C.ok ? 0.03 : -0.16), 0.12, (0.5 + 0.12 * q.blk) * q.jmp), 1.14), rate: 1.14, tgt: { x: q.pos.x + dx / d * go, z: q.pos.z + dz / d * go, yaw }, on: k => { if (k === 'land') { q.landT = 0.2; q.lobTip = false; } }, end: () => { q.lobTip = false; } });
    q.act.maxWarp = 1.3; q.act.leap = 0.35; q.act.to = Math.min(q.act.to, q.act.ev.land + 9); q.reachBall = lh ? 0 : 1; q.lobTip = C.ok; return false;
  }
  if(!C.j)return false;
  // Keep the lane read, jump and palm sweep. Close a clean catch
  // on the actual pads. An airborne block, or a brush between two
  // samples, can knock it loose without granting possession.
  const lane=q.lane?.ps===ps?q.lane:null;
  if(!C.ok){
    if(lane)laneGrip(q,lane,dt);
    return false;
  }
  const [gap]=palmSweep(q,dt);
  if(gap>.38){C.track=false;return false}
  if(C.clean && !C.jump && lane?.ok && laneGrip(q,lane,dt)){
    ps.cut=null;
    tipPass(q,ps,true);
    return true;
  }
  if(tipLob(C,q.A,ball.pos)){
    ps.cut=null;
    tipPass(q,ps,false);
    return true;
  }
  return false;
}
