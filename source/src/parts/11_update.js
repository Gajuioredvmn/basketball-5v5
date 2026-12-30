
// ================= 移動與動作更新 =================
const RUN = 4.5, SPRINT = 1.36;
function steer(p, vx, vz, yaw = null, hl) { const g = p.A.an.goal; g.vx = vx; g.vz = vz; g.tx = g.tz = null; g.yaw = yaw; g.hl = hl || 0.2; aroundDown(p, g); avoid(p, g); }
// 有人跌坐在前面：繞過去，不會從他身上踩過去
function aroundDown(p, g) { if (S.phase !== 'live') return; const sp = hyp(g.vx, g.vz); if (sp < 0.5) return; for (const q of players) { if (q === p || !downed(q)) continue; const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, d = hyp(dx, dz); if (d > 1.9 || d < 0.02 || (g.vx * dx + g.vz * dz) / (sp * d) < 0.2) continue; let tx = -dz / d, tz = dx / d; if (tx * g.vx + tz * g.vz < 0) { tx = -tx; tz = -tz; } const w = clamp((1.9 - d) / 0.9, 0, 1), ux = lerp(g.vx / sp, tx, w), uz = lerp(g.vz / sp, tz, w), l = hyp(ux, uz) || 1; g.vx = ux / l * sp; g.vz = uz / l * sp; g.tx = g.tz = null; } }
function walkTo(p, x, z, spd, face = null, tight = false, keepFace = false) {
  const g = p.A.an.goal, dx = x - p.pos.x, dz = z - p.pos.z, d = hyp(dx, dz); if (p._arr && d > (tight ? 0.34 : 0.7)) p._arr = false; else if (!p._arr && d < (tight ? 0.16 : 0.26)) p._arr = true; g.hl = 0.24;
  if (p._arr || spd < 0.05) { g.vx = g.vz = 0; g.tx = g.tz = null; g.yaw = face; } else { g.vx = dx / d * spd; g.vz = dz / d * spd; g.tx = x; g.tz = z; g.yaw = keepFace || (d < 0.9 && spd < 2.4) ? face : null; aroundDown(p, g); if (p.team >= 0 && p.onCourt || p.kind === 'ref') avoid(p, g); }
  if(p.team>=0 && p.onCourt){yieldLane(p,g);insideLines(p,g);}
  return d;
}
// 進攻時沒球的人不能踩出界：被隊友的切入路線擠開、讓位時，會一路退到線外，球傳過去一接到就是出界。
// 用剎車距離算（腳步慢半拍，先扣掉四分之一秒會衝過去的距離）：照這個速度停下來會不會過線，會就先收住；已經踩出去的馬上走回來。去追沒人的球不受限
function insideLines(p,g) {
  if(S.phase!=='live' || S.poss!==p.team || ball.holder===p || ball.state==='loose' || ball.missed || p.action || isUser(p))return;
  const lim=(x,v,M,now)=>{ const s=x<0?-1:1,o=Math.abs(x)+Math.max(0,now*s)*.24,w=v*s,room=M-o; if(room<-.04)return s*Math.min(w,-clamp(-room*2.6,.7,2.4)); const top=Math.sqrt(Math.max(0,room)*2*3.4); return w>top?s*top:v; };
  const x=lim(p.pos.x,g.vx,HX-.42,p.vel.x),z=lim(p.pos.z,g.vz,HZ-.42,p.vel.z);
  if(x===g.vx && z===g.vz)return;
  g.vx=x;g.vz=z;g.tx=g.tz=null;
}
// 布料慣性：胸腹追隨身體加減速，左右褲口分別追隨膝蓋。用角色座標計算，腰頭不動。
function swayKit(p, dt) {
  const b = p.A.body, u = b.mat.userData.u;
  if (!b.mat.defines.KIT || !(dt > 0)) return;
  const P = b.P, sn = Math.sin(p.facing), cs = Math.cos(p.facing);
  const knee = i => (P[i*3] - P[0])*sn + (P[i*3+2] - P[2])*cs;
  const l = knee(BN.LLeg), r = knee(BN.RLeg);
  const q = p.fabric || (p.fabric = { x: p.vel.x, z: p.vel.z, y: P[1], l, r });
  const vx = q.x - p.vel.x, vz = q.z - p.vel.z, w = 1 - Math.exp(-dt * 15), k = .004;
  const lag = (v, limit) => clamp(v, -limit, limit);
  const a = u.uSway.value, h = u.uHem.value;
  // A body check can rotate the chest without changing running speed.
  // Cloth trails the recoil, then swings back as the player braces. Feed
  // it through the existing garment solver and keep the usual travel caps.
  const hit = p.A.an.hit;
  const dx = vx*k - (hit ? hit.vx*.00038 : 0);
  const dz = vz*k - (hit ? hit.vz*.00038 : 0);
  a.x = lerp(a.x, lag(dx*cs - dz*sn, .012), w);
  a.z = lerp(a.z, lag(dz*cs + dx*sn, .012), w);
  a.y = lerp(a.y, lag((q.y - P[1])*.004/dt, .012), w);
  // The left and right cuffs move in opposite directions on a hip turn.
  const twist = hit ? .0022*hit.spin : 0;
  h.z = lerp(h.z, lag((q.l - l)*.006/dt + twist, .014), w);
  h.w = lerp(h.w, lag((q.r - r)*.006/dt - twist, .014), w);
  q.l = l; q.r = r; q.y = P[1]; q.x = lerp(q.x, p.vel.x, w); q.z = lerp(q.z, p.vel.z, w);
}
// Replay writes historical values into the same uniforms. Restore the
// athlete's own clock together with the wetness when live poses resume.
function syncSweat(A) {
  const r=A.an.reaction, skin=A.body.mat.userData.u;
  skin.uSweat.value=r ? r.feel.wet : 0;
  skin.uSweatTime.value=r ? r.time+r.phase : 0;
  const dry=r?.feel.responses;
  skin.uBrowDry.value.set(dry?.wipeLeft??0,dry?.wipeRight??0);
  if(r)skin.uClothWet.value.fromArray(r.feel.cloth);
  else skin.uClothWet.value.set(0,0,0,0);
}
function stepActor(p, dt) { const A = p.A; if (p.cel) celebHands(p);
  const r=A.an.reaction;
  if(r){
    const opposite=1-p.team;
    const mark=S.phase==='live' && ball.holder?.team===opposite && p.onCourt
      ? teams[opposite][dmapOf(p.team)?.[p.idx]??p.idx] : null;
    r.step(p,dt,S.phase,ball,mark,S.quarter);
    const c=p.cel;
    if(c){
      const take=c.full?A.an.act:A.an.ov;
      if(take && take===c.O && !take.out){
        const clip=take.c?.n??take.name;
        r.feel.responses.wipe(clip,(c.full?A.an.f:take.f)-c.s,c.mir);
      }
    }
    syncSweat(A);
  }
  // Spot the landing as the player unwinds from a one-handed hang.
  A.dunkPose=p.dunk;
  // 空接先由指掌承接球速，再把手臂的控制權交給抓框動作。
  if (p.dunk?.lobAge != null) {
    p.dunk.lobAge += dt;
    const load = p.dunk.two ? .036 + .010 * smooth(.16, .26, A.fixU) : .036;
    p.dunk.lobLoad = smooth(0, load, p.dunk.lobAge);
  }
  // The reach target is discarded at 0.20 s. Let the fingers finish
  // relaxing on the same clock without skipping straight to one second.
  A.unhookAge=p.unhook?.t??(p.dunk?.releasedGrip?Math.min(1,(A.unhookAge??0)+dt):1);
  if(A.scoreAge!=null){
    A.scoreAge+=dt;
    if(A.scoreAge>=3 || A.bl.on)A.scoreAge=null;
  }
  A.landingSight=p.dunk?.grip && !p.dunk.two ? smooth(.12,.36,p.dunk.t) : 0;
  // 先解抓框接觸，再記錄實際的肘腕方向。鬆手的第一步不可沿用未解算的手臂。
  const grip=p.dunk?.grip && (!p.dunk.releasedGrip || !!p.unhook);
  A.update(dt,grip);
  if(p.action==='pass'){
    const stroke=A.an.ov?.stroke || A.an.act?.stroke;
    if(stroke?.pending)sendStroke(p,stroke);
  }
  // The collision spring advances inside A.update. Latch the solved
  // impulse before this frame's face uniforms and garment pass.
  if(r){
    r.impact=A.an.hit?.impact??0;
    r.impactSide=A.an.hit?.side??0;
  }
  // update 的動作結束回呼可能在這一格已清掉空接灌籃。仍要更新手臂歷史。
  if (grip && p.dunk?.grip) A.finishAtRim(p.dunk, p.unhook?.t);
  if(A.rim || grip) A.steadyArms(dt,p.dunk,p.unhook?.t);
  if (p.dunk?.lobAge != null && A.bl.on && A.fixU < .6) {
    if (p.dunk.lobLoad < 1) A.openLob(p.dunk, p.dunk.spread * (1 - p.dunk.lobLoad));
    p.dunk.padContact = A.catchLob(A.bl, dt, p.dunk, true);
  }
  p.pos.set(A.an.root.x, 0, A.an.root.z); p.facing = A.an.root.yaw; if (A.an.act) p.vel.set(A.an.vx, 0, A.an.vz); else p.vel.set(A.an.sim.vx, 0, A.an.sim.vz); p.jy = A.an.airH + (A.an.pin ? Math.max(0, A.an.pin.y - A.k) : 0);
  swayKit(p, dt);
  // 沿用原本的抽樣節奏選替換音色，實際出聲由鞋底接觸決定
  p.sqT = (p.sqT || 0) - dt; const ax = p.vel.x - (p.pvx || 0), az = p.vel.z - (p.pvz || 0); p.pvx = p.vel.x; p.pvz = p.vel.z; p.acc = lerp(p.acc || 0, hyp(ax, az) / Math.max(dt, 1e-3), 0.25);
  if (p.sqT <= 0 && p.acc > 7.5 && p.jy < 0.02 && S.phase === 'live') { p.sqT = rand(0.35, 0.9); if (Math.random() < 0.55) sfx.shoeColour(p); }
}
// 換場景瞬間移位後，先在幕後站個兩三秒，畫面切過來時已經是自然站姿（不會看到剛擺好的怪姿勢）
// 換節、暫停回來直接站好：在一格裡先跑一兩秒的動作。前面只算骨架、只找兩次片段（第二次要等人停穩，不然會停在還在移重心的片段，接著多挪幾公分），最後三步才加上手臂、手指和視線；
// 十個人全部照平常那樣算要 35～55 毫秒，手機會頓一下（test/tick_spikes.py）
function settle(mode) { for (const p of players) { if (!p.A) continue; const x = p.pos.x, z = p.pos.z, yaw = p.facing, an = p.A.an, r = an.root, n = 9 + (Math.random() * 9 | 0); for (let i = 0; i < n; i++) { steer(p, 0, 0, yaw); p.A.setMode(mode); if (i && i !== n - 3) { an.srch = 1; an.want = false; } else an.srch = 0; if (i < n - 3) an.update(0.066); else p.A.update(0.066); } an.srch = Math.random() * 0.1; const dx = x - r.x, dz = z - r.z; r.x = an.sim.x = x; r.z = an.sim.z = z; an.sim.yaw = r.yaw; for (const f of an.feet) { if (f.x != null) { f.x += dx; f.z += dz; } f.lock = false; } p.pos.set(x, 0, z); p.facing = r.yaw; p.vel.set(0, 0, 0); } }
// 依真人籃板片段推算：從哪一格開始跳、站到哪裡，手剛好在最高處碰到球
const RB = [['rb1'], ['rb2'], ['rb3'], ['rb4'], ['rb5'], ['rb6'], ['rb7'], ['rb8'], ['rb9'], ['gr1'], ['gr2']].map(x => x[0]), PK = ['pk1', 'pk2', 'pk3', 'pk4', 'pk5', 'pk6', 'pk7'], _B = V3(), _o = {}, _rd = {};
// 要跳的動作一定從起跳前至少零點一秒（先蹲再跳）開始；不會一開始人就已經在半空中
function planGrab(p, list, maxT, loose = 1) {
  const k = p.A.k; let best = null; const yaw0 = dirTo(p, ball.pos.x, ball.pos.z), traj = []; for (let i = 0; i <= Math.ceil(maxT / 0.0334); i++) traj.push(ballAt(i * 0.0334, V3()).clone());
  const used = S.grabs || (S.grabs = []); for (const name of list) { const again = used.lastIndexOf(name) < 0 ? 0 : 0.10 + 0.05 * Math.max(0, used.lastIndexOf(name) - used.length + 4), vary = again + rand(0, 0.08); const c = db.by[name], g = c.i.grab, off = c.i.off, an = p.A.an, jumpC = off != null, rate = 1.12, [l1, lb, hm] = jumpC ? (p['pk_' + name] ||= (() => { const a = an.hopLift(name, 'grab', 1, 1.12), b = an.hopLift(name, 'grab', 2, 1.12) - a; return [a, Math.max(0.06, b), an.hopFor(name, 'apex', 0.60 * p.jmp, 1.12)]; })()) : [0, 0, 1];
    for (const mir of [false, true]) { db.ball(c.s + g, mir, _o); const ox = _o.x * k, oy = _o.y * k, oz = _o.z * k; if (_o.wl + _o.wr < 0.1) continue;
      for (let from = Math.max(1, Math.floor(jumpC ? off - 9 : g - 16)); from <= (jumpC ? Math.min(g - 5, off - 3) : g - 5); from += 2) { let t = (g - from) / 30 / rate, hs = 1, B = null; for (let q = 0; q < 3; q++) { B = traj[Math.min(traj.length - 1, Math.round(t / 0.0334))]; if (!jumpC) break; hs = clamp(1 + (B.y - oy - l1) / lb, 0.35, hm); t = (Math.max(0, off - from) + (g - Math.max(off, from)) * Math.sqrt(hs)) / 30 / rate; } if (t > maxT) continue; const y = oy + (jumpC ? l1 + lb * (hs - 1) : 0), dy = B.y - y; if (Math.abs(dy) > 0.24 * loose) continue;
        const yaw = Math.atan2(B.x - p.pos.x, B.z - p.pos.z), near = hyp(B.x - p.pos.x, B.z - p.pos.z) < 0.35, dy0 = wrap(yaw - p.facing), yw = near ? p.facing : p.facing + clamp(dy0, -6.5 * t, 6.5 * t), cs = Math.cos(yw), sn = Math.sin(yw), tx = B.x - (cs * ox + sn * oz), tz = B.z - (-sn * ox + cs * oz), D = db.rootDelta(Math.round(c.s + from), Math.round(c.s + g), mir, _rd), y1 = yw - (D.yaw || 0), c1 = Math.cos(y1), s1 = Math.sin(y1), dd = hyp(tx - p.pos.x - p.vel.x * t * 0.35 - (c1 * D.x + s1 * D.z) * k, tz - p.pos.z - p.vel.z * t * 0.35 - (-s1 * D.x + c1 * D.z) * k); if (dd > (jumpC ? 0.24 + 0.85 * t : 0.2 + 0.6 * t) * Math.min(loose, 1.3)) continue;   // dd：照這個動作自己的步伐做完，還差多遠。差太多就是搆不到，不能硬拉過去
        const sc = dd + Math.abs(dy) * 2 + Math.abs(hs - 1) * 0.3 + t * 0.15 + (near ? 0 : Math.max(0, Math.abs(dy0) - 6.5 * t) * 0.35) + vary; if (!best || sc < best.sc) best = { sc, name, mir, from, t, tx, tz, yaw: yw, hs, rate }; } } }
  return best;
}
function startGrab(p, P, kind) { (S.grabs || (S.grabs = [])).push(P.name); if (S.grabs.length > 5) S.grabs.shift(); const A = act(p, kind, P.name, { mir: P.mir, from: P.from, key: 'grab', tgt: { x: P.tx, z: P.tz, yaw: P.yaw }, gain: 1.7, rate: P.rate, hs: P.hs, keepBall: true, on: k => { if (k === 'land') p.landT = 0.15; } }); A.maxWarp = kind === 'pickup' ? 1.5 : 2; A.leap = 0.7; A.steer = 5; db.ball(A.c.s + A.c.i.grab, P.mir, _o); A.gw = [_o.wl, _o.wr]; A.to = Math.min(A.to, A.ev.grab + (kind === 'rebound' || kind === 'save' ? 17 : 14)); return A; }
// 隊友已經先跳起來要拿了就不跟著跳，留在下面卡位看球；對手早了很多也一樣
function beaten(p, t) { for (const q of players) { if (q === p || q.action !== 'rebound' || !q.act || q.A.an.f > q.act.ev.grab + 1) continue; const e = (q.act.ev.grab - q.A.an.f) / 33.6; if (t > e + (q.team === p.team ? -0.05 : 0.17) && Math.random() < (q.team === p.team ? 0.9 : 0.72)) return true; } return false; }
function tryRebound(p, force) {
  if (!canAct(p) || p.noGrabT > 0) return false; const P = planGrab(p, RB, 0.72, force ? 1.7 : p.team === ball.lastTeam ? 0.85 : 1.12); if (P && (force || P.t < 0.62)) { if (!force && beaten(p, P.t)) { p.rbT = 0.3; return false; } startGrab(p, P, 'rebound'); return true; }
  if (force) { const A = act(p, 'rebound', 'gr1', { from: 8, key: 'apex', gain: 1.4, hs: p.A.an.hopFor('gr1', 'apex', 0.48 * p.jmp, 1.1), rate: 1.1, tgt: { yaw: dirTo(p, ball.pos.x, ball.pos.z) }, on: k => { if (k === 'land') p.landT = 0.18; } }); A.ev.grab = A.ev.apex; p.reachBall = 2; return true; } return false;
}
// 撲球：地板上的球離得有點遠、對手也在搶，整個人往前撲出去用雙手把球蓋住（Meshy 動作）。拿到球的人趴在地上不能抱著球站起來（走步），要馬上傳給隊友，自己再爬起來
const DV = ['dv1'];
function tryDive(p, force) {
  if (!canAct(p) || p.noGrabT > 0.4 || ball.holder || ball.state !== 'loose' || ball.pos.y > 0.6 || S.gameT - (p.diveT || -9) < 3.5 || airborne(p)) return false;
  const P = planGrab(p, DV, 0.6, 1.9); if (!P || P.t < p.noGrabT + 0.03 || (!force && hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 1.3)) return false;   // 剛被拍掉球的人也可以撲（撲到的時候已經過了不能碰球的那一下）
  // 撲出去會滑一段：落點不能在界外太遠（不然拿到也是出界）
  if (Math.abs(P.tx) > HX + 0.2 || Math.abs(P.tz) > HZ + 0.2) return false;
  const A = act(p, 'dive', P.name, { mir: P.mir, from: P.from, key: 'grab', tgt: { x: P.tx, z: P.tz, yaw: P.yaw }, gain: 1.7, rate: P.rate, keepBall: true }); A.maxWarp = 4.5; A.steer = 8; db.ball(A.c.s + A.c.i.grab, P.mir, _o); A.gw = [_o.wl, _o.wr]; p.diveT = S.gameT; p.dvT = 0; p.sprint = false; cast(['dive'], { pri: 3, ttl: 0.5, pr: 0.7, cd: 10 }); return true;
}
function updateDive(p, dt) {
  if (p.action !== 'dive' || !p.act) return; const A = p.act, an = p.A.an;
  if (an.f > A.ev.grab + 2 && an.f < A.ev.up) A.r = 1.3;   // 趴在地上那段播快一點，爬起來不拖
  if (ball.holder !== p) { p.dvT = 0; return; } p.dvT += dt; const user = isUser(p);
  if (user ? (inp.b2Down && p.dvT > 0.15) || p.dvT > 1.0 : p.dvT > 0.5) {
    let to = null; if (user && inp.mag > 0.3) to = passTarget(p, { x: inp.x, z: inp.z }); else { let bs = 1e9; for (const t of teams[p.team]) { if (t === p || downed(t)) continue; const d = hyp(t.pos.x - p.pos.x, t.pos.z - p.pos.z), o = nearestOpp(t)[1], s = d * 0.25 - Math.min(o, 3) * 0.6; if (d > 1.2 && s < bs) { bs = s; to = t; } } }
    if (to) { p.passTo = to; p.passSpd = 8.5; p.passKind = 'passC'; throwPass(p); p.noGrabT = 1.2; p.dvT = 0; }
  }
}
// 救球：球快出界了（出界會變對方的球），從界內跳起來在空中把球撈住；人還沒落地就把球丟回場內給隊友
const SV = RB.concat(['sv1']);
function trySave(p) {
  if (!canAct(p) || p.noGrabT > 0.3 || ball.holder || airborne(p) || S.gameT - (p.saveT || -9) < 2.5 || Math.abs(p.pos.x) > HX - 0.05 || Math.abs(p.pos.z) > HZ - 0.05) return false;
  let tx = -1; for (let i = 1; i <= 24; i++) { const B = ballAt(i * 0.0334, _B); if (Math.abs(B.x) > HX + BALL_R || Math.abs(B.z) > HZ + BALL_R) { tx = i * 0.0334; break; } } if (tx < 0.1 || tx > 0.78) return false;
  const P = planGrab(p, SV, tx + 0.24, 1.5); if (!P || P.t < p.noGrabT + 0.03) return false;
  // 撈到球的那一刻，球要還在空中、也不能已經飛出界外太遠
  const B = ballAt(P.t, _B); if (B.y < 0.5 || Math.abs(B.x) > HX + 1.4 || Math.abs(B.z) > HZ + 1.4) return false;
  startGrab(p, P, 'save'); p.saveT = S.gameT; return true;
}
// 人在空中拿到球、落地會踩出界：落地前丟給場內的隊友
function airSave(p) {
  if (ball.holder !== p || !airborne(p) || (p.action !== 'rebound' && p.action !== 'save') || p.holdT < 0.05 || !p.act) return;
  const an = p.A.an, left = an.airLeft(p.act, an.f), lx = p.pos.x + p.vel.x * left, lz = p.pos.z + p.vel.z * left; if (Math.abs(lx) < HX - 0.1 && Math.abs(lz) < HZ - 0.1) return;
  let to = null, bs = 1e9; for (const t of teams[p.team]) { if (t === p || downed(t) || Math.abs(t.pos.x) > HX - 0.3 || Math.abs(t.pos.z) > HZ - 0.3) continue; const d = hyp(t.pos.x - p.pos.x, t.pos.z - p.pos.z), o = nearestOpp(t)[1], sc = Math.abs(d - 4) * 0.3 - Math.min(o, 3) * 0.7; if (d > 1.5 && sc < bs) { bs = sc; to = t; } }
  if (!to) return; p.passTo = to; p.passSpd = 9.5; p.passKind = 'passC'; p.wantLob = false; throwPass(p); p.noGrabT = 1.0; cast(['save'], { pri: 3, ttl: 0.6, pr: 0.7, cd: 12 });
}
function startPickup(p, still) { if (!canAct(p)) return false; const P = planGrab(p, PK, 0.62, still ? 2.2 : 1.5); if (P) { startGrab(p, P, 'pickup'); return true; } return false; }
function contestJump(p, sh) { const d = hyp(sh.pos.x - p.pos.x, sh.pos.z - p.pos.z), yaw = dirTo(p, sh.pos.x, sh.pos.z), go = clamp(d - (p.upAt > 0 ? 0.92 : 0.72), 0, speedOf(p) > 2.2 ? 0.5 : 0.28); const run = speedOf(p) > 2.6 && go > 0.2, v = p.num % 3, clip = run ? 'gb1' : ['gb4', 'gb5', 'gb3'][v], bs = ball.holder === sh ? ball.pos : sh.pos, side = (bs.x - p.pos.x) * Math.cos(yaw) - (bs.z - p.pos.z) * Math.sin(yaw), left = Math.abs(side) > 0.07 ? side > 0 : p.num % 2 === 0; act(p, 'block', clip, { from: run ? 17 : [6, 4, 5][v], mir: left, key: 'apex', gain: 1.5, hs: p.A.an.hopFor(clip, 'apex', (0.44 + 0.09 * p.blk) * p.jmp, 1.14), rate: 1.14, tgt: { x: p.pos.x + Math.sin(yaw) * go, z: p.pos.z + Math.cos(yaw) * go, yaw }, on: k => { if (k === 'land') p.landT = 0.2; } }); p.act.maxWarp = 1.4; p.act.leap = 0.35; p.act.to = Math.min(p.act.to, p.act.ev.land + 9); p.reachBall = left ? 0 : 1; } // 用離球近的那隻手去擋，另一隻手放低
// 球在 0.3 秒內會到身邊、高度拿得到：雙手先伸過去迎球
const _lr = [null, null]; const _open = { holder: { actT: 1 } };
function looseReach(p, c, s) { for (let t = 0; t <= 0.3; t += 0.05) { const B = ballAt(t, _B); if (B.y < 0.55 || B.y > p.reach + 0.05 || hyp(B.x - p.pos.x - p.vel.x * t, B.z - p.pos.z - p.vel.z * t) > 0.72) continue; const w = smooth(0.32, 0.08, t); _lr[0] = { x: B.x + c * BALL_R, y: B.y, z: B.z - s * BALL_R, w, hl: 0.02, n: [-c, 0.1, s] }; _lr[1] = { x: B.x - c * BALL_R, y: B.y, z: B.z + s * BALL_R, w, hl: 0.02, n: [c, 0.1, -s] }; return true; } return false; }
// 伸手：接球、抄截、干擾、封阻、卡位、擋拆
import {receiveHands} from './receive.js';
function arms(p, dt) {
  p.A.an.receiveLow=0;
  if(p.handsUp>0)p.handsUp=Math.max(0,p.handsUp-dt);
  const A = p.A; if (p.action === 'hang' || p.unhook) return; if (p.xreach) { A.reach[0] = p.xreach[0]; A.reach[1] = p.xreach[1]; if (!S.rb) p.xreach = null; return; } let L = null, R = null; const s = Math.sin(p.facing), c = Math.cos(p.facing), k = A.k, ps = ball.pass;
  const incoming=ball.state==='pass' && ps?.to===p && !ps.lob;
  const showing=S.phase==='live' && !p.action && ball.holder?.passTo===p &&
    ball.holder.action==='pass' && ball.holder.passKind!=='oop';
  if(incoming || showing){
    const pair=receiveHands(A,BN.UpperChest*3,s,c,ball,incoming?ps:null,dt);
    L=pair[0];R=pair[1];
    if(!p.action)A.an.receiveLow=pair.low;
  }
  else if (p.openH > 0.03 && !p.action && S.phase === 'live' && ball.holder && ball.holder !== p && !p.screening && !(p.handsUp > 0)) {   // 玩家傳得到我：手先準備好，讓他一眼看得出來可以傳（10i_mates.js）。有人雙手放胸前，有人伸遠離防守者的那隻手給目標
    const pair = receiveHands(A, BN.UpperChest * 3, s, c, _open, null, dt), one = p.uid % 3 === 1 ? (p.openS < 0 ? 1 : 0) : -1;
    for (const h of [0, 1]) { const T = pair[h]; T.w *= p.openH * (one < 0 ? 0.9 : one === h ? 1 : 0); if (one === h) { const g = h ? -1 : 1; T.x += (c * g * 0.16 + s * 0.06) * k; T.z += (-s * g * 0.16 + c * 0.06) * k; T.y += 0.14 * k; } T.hl = 0.09; }
    L = pair[0]; R = pair[1];
  }
  else if (p.action === 'steal' && ball.holder) { const u = Math.sin(clamp(p.actT / 0.34, 0, 1) * Math.PI), T = { x: ball.pos.x, y: Math.max(0.5, ball.pos.y), z: ball.pos.z, w: u, hl: 0.02 }; if (p.stealHand) R = T; else L = T; }
  else if ((p.action === 'block' || p.reachBall === 2 && (p.action === 'rebound' || p.action === 'dunkcatch')) && p.act) { const f = A.an.f, e = p.act.ev, w0 = (p.tipped ? smooth(e.off + 2, e.apex - 1.5, f) : smooth(e.off - 1, e.off + 4, f)) * (1 - smooth(e.apex + (p.reachBall === 2 ? 5 : 2), e.apex + (p.reachBall === 2 ? 9 : 6), f)), sh = (h) => { const i = (h ? BN.RArm : BN.LArm) * 3, P = A.body.P, bx = ball.pos.x - P[i], by = Math.max(0.35, ball.pos.y - P[i + 1]), bz = ball.pos.z - P[i + 2], l = hyp(bx, by, bz) || 1, r = (A.aA + A.aB) * 0.97, m = Math.min(1, 0.75 / Math.max(0.01, hyp(bx, bz))), ux = bx * m, uz = bz * m, uy = Math.max(by, 0.5), q = hyp(ux, uy, uz), gap = Math.max(0, l - r), w = w0 * (p.tipped || p.lobTip ? 1 : smooth(0.7, 0.15, gap)); return { x: P[i] + ux / q * r, y: P[i + 1] + uy / q * r, z: P[i + 2] + uz / q * r, w, hl: 0.02 }; }; if (p.reachBall === 2) { L = sh(0); R = sh(1); } else if (p.reachBall) R = sh(1); else L = sh(0); }
  else if (p.tipT > -0.3 && p.action === 'rebound' && p.jy > 0.05) { const w = smooth(-0.3, -0.12, p.tipT), bx = basketX(p.team), P = A.body.P, up = h => { const i = (h ? BN.RArm : BN.LArm) * 3, x = bx - P[i], z = -P[i + 2], l = hyp(x, z) || 1, r = (A.aA + A.aB) * 0.94, m = Math.min(1, 0.5 / l); return { x: P[i] + x * m * r * 0.9, y: P[i + 1] + r * 0.9, z: P[i + 2] + z * m * r * 0.9, w: w * (h === (p.lefty ? 0 : 1) ? 1 : 0.75), hl: 0.02, n: [x / l * 0.5, 0.85, z / l * 0.5] }; }; L = up(0); R = up(1); }
  else if (p.act && p.act.gw && (p.action === 'rebound' || p.action === 'pickup' || p.action === 'dive' || p.action === 'save') && !ball.holder && A.an.f < p.act.ev.grab + 1.2) { // 抓球前一刻：手掌真的伸到球會到的地方，左右夾住
    const left = Math.max(0, (p.act.ev.grab - A.an.f) / 30 / Math.max(0.5, p.act.r || 1)); if (left < 0.34) { const B = ballAt(left, _B), w = smooth(0.34, 0.10, left); L = { x: B.x + c * BALL_R, y: B.y - 0.02, z: B.z - s * BALL_R, w: w * p.act.gw[0], hl: 0.012, n: [-c, 0.12, s] }; R = { x: B.x - c * BALL_R, y: B.y - 0.02, z: B.z + s * BALL_R, w: w * p.act.gw[1], hl: 0.012, n: [c, 0.12, -s] }; } }
  else if (p.lane && p.lane.ps === ball.pass && !p.action && p.lane.tc > -0.1) { // 撈傳球：離球近的那隻手伸出去；沒撈到的話差一點點
    const q = p.lane, B = ballAt(Math.max(0, q.tc), _B), P = A.body.P, dx = B.x - p.pos.x, dz = B.z - p.pos.z, h = q.h ?? (q.h = dx * c - dz * s > 0 ? 0 : 1), i = (h ? BN.RArm : BN.LArm) * 3, l = hyp(B.x - P[i], B.y - P[i + 1], B.z - P[i + 2]) || 1, r = q.ok ? l : Math.min(l - 0.3, (A.aA + A.aB) * 0.96), T = { x: P[i] + (B.x - P[i]) / l * r, y: P[i + 1] + (B.y - P[i + 1]) / l * r - (q.ok ? 0 : 0.1), z: P[i + 2] + (B.z - P[i + 2]) / l * r, w: q.early ? smooth(0.42, 0.2, q.tc) : smooth(0.27, 0.07, q.tc), hl: 0.02, n: [-ball.vel.x / 12, 0.1, -ball.vel.z / 12] }; if (h) R = T; else L = T; }
  else if ((S.phase === 'live' && (!p.action || p.action === 'steal') && p.noGrabT <= 0 && !ball.holder && (ball.state === 'loose' || ball.state === 'shot' && ball.missed) || !p.action && fetching(p)) && hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 2.6 && looseReach(p, c, s)) { L = _lr[0]; R = _lr[1]; } // 沒人的球飛到身邊：雙手迎上去
  else if (p.action === 'rebound' && p.act && ball.holder !== p && A.an.f > p.act.ev.grab + 1.5) { // 沒搶到：手自然放下來
    const P = A.body.P, w = 0.94 * smooth(p.act.ev.grab + 1.5, p.act.ev.grab + 6, A.an.f); for (const h of [0, 1]) { const g = h ? -1 : 1, i = (h ? BN.RArm : BN.LArm) * 3, T = { x: P[i] + (c * g * 0.12 + s * 0.24) * k, y: P[i + 1] - 0.36 * k, z: P[i + 2] + (-s * g * 0.12 + c * 0.24) * k, w, hl: 0.07, n: [-c * g * 0.9, -0.3, s * g * 0.9] }; if (h) R = T; else L = T; } }
  else if (p.handsUp > 0) {
    const P=A.body.P,h=p.num%2,i=(h?BN.RArm:BN.LArm)*3;
    const lift=smooth(0,.28,p.handsUp),r=(A.aA+A.aB)*.94;
    const out=(h?-1:1)*(.14+.13*(1-lift)),front=.53-.18*lift;
    const T={x:P[i]+r*(s*front+c*out),y:P[i+1]+r*(.18+.71*lift),z:P[i+2]+r*(c*front-s*out),
      w:smooth(0,.21,p.handsUp),hl:.048,n:[s-.28*c*out,-.26+.21*lift,c+.28*s*out]};
    if(h)R=T;else L=T;
  }
  else if (p.screening) { const P = A.body.P, u = BN.Hips * 3, f = 0.2 * k; L = { x: P[u] + s * f + c * 0.05, y: P[u + 1] + 0.12 * k, z: P[u + 2] + c * f - s * 0.05, w: 1, hl: 0.06, n: [-s, 0, -c] }; R = { x: P[u] + s * (f + 0.04) - c * 0.05, y: P[u + 1] + 0.2 * k, z: P[u + 2] + c * (f + 0.04) + s * 0.05, w: 1, hl: 0.06, n: [-s, 0, -c] }; }
  else if(S.phase==='live' && !p.action && ball.shot && p!==ctrlShooter() &&
          (ball.state==='shot' || ball.state==='loose' && ball.pos.y>1.5)){
    const prep=A.an.reaction?.prepareRebound(p,ball,distB(p,ball.shot.team),s,c,dt);
    if(prep){L=prep[0];R=prep[1]}
  }
  const meet=p.pairing;
  if(meet?.bump && !p.action && !A.bl.on){
    // Clear the lane between the torsos before driving up from the knees.
    // Put the hands behind the shoulder line, well outside the hips.
    const w=smooth(.025,.21,meet.t)*(meet.st===2?1-smooth(.52,.82,meet.t2):1);
    const up=Math.max(0,meet.pulse);
    const P=A.body.P;
    for(let h=0;h<2;h++){
      const i=3*(h?BN.RArm:BN.LArm),side=h?-1:1;
      const width=(.24+.25*up)*k*side,back=(.10+.12*up)*k;
      const target={x:P[i]+c*width-s*back,y:P[i+1]-(.57-.32*up)*k,
        z:P[i+2]-s*width-c*back,w,hl:.04,n:[s*.68-c*side*.44,-.54,c*.68+s*side*.44]};
      if(h)R=target;else L=target;
    }
  }else if(p.lookQ?.point && p.blOn?.O===A.an.ov && A.an.ov && !A.bl.on && !meet &&
    !p.action && !R && !L && S.phase!=='live' && S.phase!=='inbound'){
    const other=p.lookQ.q,P=A.body.P,hand=p.blOn.O.mir?0:1,i=3*(hand?BN.RArm:BN.LArm);
    const dx=other.pos.x-P[i],dz=other.pos.z-P[i+2],d=hyp(dx,dz);
    const front=(s*dx+c*dz)/Math.max(.01,d);
    if(d>.94 && front>.35){
      const length=.67*k/d,turn=smooth(.35,.72,front);
      const target={x:P[i]+dx*length,y:P[i+1]-.11*k,z:P[i+2]+dz*length,
        w:turn*A.an.ov.w*smooth(0,.25,p.lookQ.t),hl:.065,n:[dx/d,-.42,dz/d]};
      if(hand)R=target;else L=target;
    }
  }
  const post=A.an.postPose?.hands;
  if(post && !L && !R && !p.action && !p.pairR && !A.bl.on){
    L=post[0]; R=post[1];
  }
  A.reach[0] = L; A.reach[1] = p.pairR || R;
}
const ctrlShooter = () => ball.shot && ball.state === 'shot' && !ball.missed ? ball.shot.shooter : null;
const fakeWindow = .17;
// 後按的鍵優先：前一個動作還沒離地就改做後按的那個；已經在空中就記著，做得到的那一刻馬上做。
//   持球：投籃、上籃起跳前按手掌＝不投了，改傳；跳起來以後按手掌＝出手那一刻把球傳出去（跳傳）
//   防守：起跳封阻前按手掌＝改抄球；已經跳起來＝落地就抄。抄到一半按籃球＝馬上起跳。其他動作做到一半按的鍵也記 0.7 秒
function switchKey(p, dt) {
  const an = p.A.an, X = an.act, ground = !airborne(p) && !(p.jy > 0.02) && (!X || X.ev.off == null || an.f < X.ev.off - 1.5);
  if (ball.holder === p) {
    p.dbuf = null; if (!inp.b2Down || p.released || !['shoot', 'layup', 'dunk'].includes(p.action)) return;
    const dir = inp.mag > 0.3 ? { x: inp.x, z: inp.z } : { x: Math.sin(p.facing), z: Math.cos(p.facing) };
    if (ground && X) { an.endAct(); p.action = null; p.act = p.sh = p.dunk = p.appr = p.outTo = null; an.pin = null; setMeter(0); inp.b1Up = false; requestPass(p, dir, false, inp.passLob); inp.b2Down = false; }
    else if (p.action !== 'dunk') { const q = passTarget(p, dir); if (q && Math.abs(wrap(dirTo(p, q.pos.x, q.pos.z) - p.facing)) < 2.1) { p.outTo = q; buzz(10); } inp.b2Down = false; }
    return;
  }
  p.outTo = null; if (ball.holder && ball.holder.team === p.team) { p.dbuf = null; return; }
  if (inp.b2Down && p.action === 'block' && ground && X) { an.endAct(); p.action = null; p.act = null; p.reachBall = 0; p.dbuf = null; }
  else if (inp.b1Down && p.action === 'steal') { p.action = null; p.dbuf = null; }
  else if ((inp.b2Down && p.action !== 'steal' || inp.b1Down && !['block', 'rebound', 'contest'].includes(p.action)) && !canAct(p) && !downed(p)) p.dbuf = { k: inp.b1Down ? 1 : 2, t: p.action === 'block' || airborne(p) ? 1.2 : 0.7 };
  if (p.dbuf) { p.dbuf.t -= dt; if (p.dbuf.t <= 0) p.dbuf = null; else if (canAct(p) && (p.dbuf.k === 1 || !(p.stealCD > 0))) { if (p.dbuf.k === 1) inp.b1Down = true; else inp.b2Down = true; p.dbuf = null; } }
}
function shotButtonUp(p){
  const h=p.act,q=p.sh;
  if(!q || q.up!=null || p.released || !h)return;
  // Score the marker actually displayed before this input tick. In a
  // suspended tab a stale marker is no longer a useful release time.
  const seen=LINK.inSeat ? clamp(inp.upT ?? q.t,q.t-.24,q.t+.24) : q.shown!=null && q.t-q.shown<.08 ? q.shown : q.t;
  if(q.t+(q.held||0)<fakeWindow && p.action==='shoot' && seen<q.T-q.win){
    if(S.phase==='contest3' || (h.fadeAway && !h.fadeAway.turn) || p.fade && p.shotKind!=='jump'){
      q.tap=true;q.up=q.T;
    }else pumpFake(p);
  }else{
    q.up=seen;
    const left=q.T-q.up;
    if(left>.12)h.rush=clamp(1+(left-.12)*1.5,1,1.22);
  }
}
function think(p, dt, ch) { // 決定這一格要做什麼：回傳移動意圖
  const user = isUser(p), live = S.phase === 'live', A = p.A, an = A.an;
  p.slowT -= dt; p.stealCD -= dt; p.noGrabT -= dt; p.landT -= dt; p.moveCD -= dt; p.openT -= dt; p.boxedT = (p.boxedT || 0) - dt; p.beatBoxT = (p.beatBoxT || 0) - dt; p.closeT = (p.closeT || 0) - dt; p.vcutT = (p.vcutT || 0) - dt; p.relocT = (p.relocT || 0) - dt; p.pumpT = (p.pumpT || 0) - dt; p.triT = (p.triT || 0) - dt; p.pumpCD = (p.pumpCD || 0) - dt; p.celebT = (p.celebT || 0) - dt; p.dejT = (p.dejT || 0) - dt; if (p.lastMoveT > 0) { p.lastMoveT -= dt; if (p.lastMoveT <= 0) p.lastMove = null; }
  if (ball.holder === p) p.holdT += dt; if (speedOf(p) < 2.2) p.slowAt = S.gameT; if (!reboundPhase() || p.action) p.boxing = null; if (p.action) p.actT += dt; if (p.sh) p.sh.t += dt;
  const F = 720 / S.qlen; if (live) { p.st.sec += dt; p.sta = Math.max(0.05, p.sta - dt * F * (0.0007 + (p.sprint ? 0.0009 : 0))); }
  if (p.action === 'steal' && p.actT > 0.36) p.action = null;
  if (p.queue) {
    const q = p.queue;
    q.t -= dt;
    if (q.shot) {
      q.age += dt;
      // 背打等球彈回手上時，短按只算到放開的那一格。
      if (user && inp.b1Up) q.releasedAt ??= q.age;
    }
    if (ball.holder !== p || p.action) { p.queue = null; A.bl.rush = 0; }
    else if (!A.bl.fly || q.t <= 0) {
      p.queue = null;
      A.bl.fly = false; A.bl.rush = 0;
      resumeGather(p,q);
      if (q.shot && p.sh) p.sh.held = q.age;
      if (q.releasedAt != null && p.sh && p.sh.up == null) {
        if (p.act?.fadeAway?.turn && q.releasedAt < fakeWindow) pumpFake(p);
        else { p.sh.tap = true; p.sh.up = p.sh.T; }
      }
    }
  }
  if (p.appr) { const q = p.appr; q.t += dt; if (ball.holder !== p || p.action || p.post) p.appr = null; else if (!A.bl.fly) resumeGather(p,q); }
  if(user && inp.b1Up)shotButtonUp(p);
  if (an.act && an.act.az) an.act.tgt.yaw = an.act.az(); if (an.ov && p.passYaw && p.action === 'pass') an.ov.yaw = p.passYaw();
  if (p.action === 'hang') updateHang(p, dt); else if (p.unhook) unhooking(p, dt); if (p.mv) updateMove(p, dt); if (p.sbk) updateStepBack(p, dt); if (p.post || (an.act && an.act.post)) updatePost(p, dt); if (p.follow) updateFollow(p, dt); if (p.pre) { p.pre.t += dt; const Q = p.pre; if (ball.holder !== p || p.action) p.pre = null; else if ((speedOf(p) < Q.max && Q.t > 0.05) || Q.t > 0.3) { Q.done = true; p.moveCD = 0; doMove(p, Q.kind, null, Q.dir, Q.repeat); p.pre = null; } } if (p.fallen) updateFallen(p);
  if(an.cutRead){
    const r=an.cutRead;
    const matched=live && ball.holder===r.p && guardOf(r.p)===p;
    const result=cutStep(r,p,matched ? r.p : null,dt,user);
    if(result){
      an.cutRead=null;
      if(p.biteDir===r.fake)p.biteT=0;
      if(result==='fall' && canAct(p) && fallDown(p,dirTo(p,r.p.pos.x,r.p.pos.z))){
        cast(['ankle'],{pri:6,ttl:.6,yell:'wow',ypr:1,then:[()=>talkFact(Object.assign(new Set(['ankle']),{p}))]});
        sfx.oh();stage.cheer(p.team===1?.8:.4);
      }
    }
  }
  if (p.action === 'layup' && !p.released && !p.clutched && an.act && an.act.air) { if (an.act.clutch) clutchLayup(p); else if (!user && !p._cl) { p._cl = 1; const g = nearestOpp(p)[0]; if (g && airborne(g) && hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z) < 1.1 && Math.random() < 0.4) clutchLayup(p); } } else if (!p.action) p._cl = 0;
  // 無球跑位：被貼身阻絕就後門切；站太久就 V 字切出來要球
  if (live && S.fc && S.poss === p.team && ball.holder && ball.holder !== p && ball.holder.team === p.team && !(p.cutting > 0) && !(p.vcutT > 0) && !p.post && !user) { const g = guardOf(p), hb = ball.holder; if (g) { const gd = hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z), deny = gd < 1.2 && ((g.pos.x - p.pos.x) * (hb.pos.x - p.pos.x) + (g.pos.z - p.pos.z) * (hb.pos.z - p.pos.z)) > 0.3; if (deny && distB(p) > 4 && canCut(p) && Math.random() < dt * 0.7) { p.cutting = 1.6; p.cutSide = clamp(p.pos.z * 0.15, -1, 1); } else if (gd < 1.6 && !S.screen[p.team] && !S.off?.[p.team] && speedOf(p) < 1.2 && distB(p) > 5 && Math.random() < dt * 0.35) p.vcutT = 1.3; } }
  if (live && S.poss === p.team && !user) helpUser(p, dt); else if (p.openH > 0) p.openH = Math.max(0, p.openH - 5 * dt);   // 玩家拿球時主動配合（10i_mates.js）
  if (live && S.poss === p.team) freeCut(p, dt);   // 沒人防就往籃下切（10e_rotate.js）
  if (p.fkT > 0) { p.fkT -= dt; if (p.fkT <= 0) { p.cutting = 1.7; p.cutT = rand(4, 9); } }
  if (p.cutting > 0) { p.cutting -= dt; p.cutFor = (p.cutFor || 0) + dt; if (p.cutting < 0.3 && p.cutFor < 3.2 && live && ball.holder && isUser(ball.holder) && ball.holder.team === p.team && cutAlive(p)) p.cutting = 0.3; if (p.cutting <= 0) { p.cutWay = null; p.cutFor = 0; } } else if (S.poss === p.team && ball.holder !== p && live) { const US = userStyle(ball.holder); p.cutT -= dt * (1 + 0.8 * US.pass); if (p.cutT < 0) { p.cutT = rand(4, 9) / (clubAI(p.team).move || 1); if (p.idx !== 0 && canCut(p) && S.play[p.team] !== 'post' && Math.random() < (p.canDunk ? 0.75 : 0.5) * (1 - 0.55 * US.drive) + 0.2 * US.pass) { p.cutting = 1.7; p.cutSide = rand(-1.0, 1.0); } } }
  if (p.oop) {
    p.oop.t += dt;
    if (!(ball.state === 'pass' && ball.pass?.to === p)) { cancelLobGrip(p); p.oop = null; }
    else if (canAct(p)) oopJump(p);
    else if (p.action === 'dunkcatch') oopSync(p);
  }
  if (!user && p.contestT > 0) { p.contestT -= dt; if (p.contestT <= 0) { const sh = p.contestOf; if (sh && (ball.holder === sh || (ball.shot && ball.shot.shooter === sh))) { const d = hyp(sh.pos.x - p.pos.x, sh.pos.z - p.pos.z); if (p.bitFake && d < 2.6 && canAct(p)) { p.bitFake = 0; contestJump(p, sh); } else if (d < (p.rimT > 0 || p.upAt > 0 ? 2.0 : 1.7) && canAct(p) && Math.random() - 0.24 * (sh.action === 'shoot' && sh.shotKind === 'jump' ? lineD(p.team) : paintD(p.team)) < (p.upAt > 0 && sh.action === 'shoot' && fresh(p.team) ? 0.5 + 0.22 * p.blk : p === nearestOpp(sh)[0] || p.rimT > 0 ? 0.42 + 0.26 * p.blk : 0.10 + 0.14 * p.blk)) contestJump(p, sh); else p.handsUp = 0.65; } } }
  if (p.rimT > 0) p.rimT -= dt;
  // 籃板：算準時間起跳
  if (!user && live && canAct(p) && (ball.state === 'loose' || (ball.state === 'shot' && ball.missed)) && ball.pos.y > 1.3 && ball.vel.y < 2.5 && hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 2.6) { p.rbT = (p.rbT || 0) - dt; if (p.rbT <= 0) { const off = p.team === ball.lastTeam; p.rbT = 0.05; const gl = off && clubAI(p.team).glass || 0; if (off && (p.boxedT > 0 || Math.random() < 0.6 - 0.4 * gl)) p.rbT = (p.boxedT > 0 ? 0.4 : 0.25) * (1 - 0.45 * gl); else tryRebound(p); } }
  updateDive(p, dt);
  airSave(p);
  // 球快出界、出界就是對方的球：離得最近的人跳起來救（電腦看情況，玩家按籃球鍵）
  if (!user && live && canAct(p) && !ball.holder && ball.lastTeam === p.team && (ball.state === 'loose' || (ball.state === 'shot' && ball.missed)) && hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 3.2) { p.svCD = (p.svCD || 0) - dt; if (p.svCD <= 0) { p.svCD = 0.12; if (Math.random() < 0.7) trySave(p); } }
  // 地板球有人在搶、自己正衝過去又還差一點：撲出去（電腦看情況，玩家按手掌）
  if (live && canAct(p) && ball.state === 'loose' && ball.pos.y < 0.5 && p.noGrabT <= 0) { const d = hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z); if (d > 1.3 && d < 3.6) { if (!user) { p.dvCD = (p.dvCD || 0) - dt; if (p.dvCD <= 0) { p.dvCD = 0.25; const tw = (p.vel.x * (ball.pos.x - p.pos.x) + p.vel.z * (ball.pos.z - p.pos.z)) / d, rival = opp(p).some(q => canAct(q) && hyp(q.pos.x - ball.pos.x, q.pos.z - ball.pos.z) < d + 1.2), mate = teams[p.team].some(q => q !== p && canAct(q) && hyp(q.pos.x - ball.pos.x, q.pos.z - ball.pos.z) < d - 0.3); if (rival && !mate && tw > 1.4 && Math.random() < 0.6) tryDive(p); } } } }
  if (live && canAct(p) && ball.state === 'loose' && ball.pos.y < 0.9 && hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 1.9 && p.noGrabT <= 0) { p.rbT = (p.rbT || 0) - dt; if (p.rbT <= 0) { p.rbT = 0.05; startPickup(p); } }
  // 招式還沒做完就先按投籃／傳球：記住，做完馬上接
  if (user && live && p.action === 'rebound' && inp.b1Down && p.actT > 0.08) p.tipQ = 0.55; else if (p.tipQ > 0) p.tipQ -= dt; if (p.tipT > -0.4) p.tipT -= dt;
  if (p.action === 'jab' && an.act && user && (p.buf || inp.mag > 0.4) && an.f > an.act.ev.top - 3) an.endAct();
  if (p.action === 'fake' && an.act && user && an.f > an.act.ev.top + (p.buf ? 3 : 5) && (p.buf || inp.mag > 0.4 && !p.usedDrib)) an.endAct(); /* 假動作收回來就能接下一招 */ if (user && ball.holder === p && (p.mv || p.sbk || p.pre || p.action === 'fake' || p.action === 'jab' || p.action === 'pfake')) { if (inp.b1Down && p.action) p.buf = { k: 1, t: p.action === 'move' && !globalThis.OLDSHOT ? 1.3 : 0.6, sb: !!p.sbk, read: p.sbk ? null : shotRead(p) }; if (inp.b2Down && p.action) p.buf = { k: 2, t: 0.5, lob:inp.passLob || inp.sprintHeld || inp.b3, dir: inp.mag > 0.3 ? { x: inp.x, z: inp.z } : null }; } if (p.buf) { const b = p.buf; b.t -= dt; if (b.k === 1 && inp.b1Up) b.up = true; if (ball.holder !== p || b.t <= 0) p.buf = null; else if (canAct(p) && !A.bl.fly) { p.buf = null; if (b.k === 1) { p.sbShot = b.sb; startShot(p,b.read ?? shotRead(p)); p.sbShot = false; if (b.up && p.sh) { p.sh.tap = true; p.sh.up = p.sh.T; } } else requestPass(p, b.dir || { x: Math.sin(p.facing), z: Math.cos(p.facing) },false,b.lob); } }
  if (user && live && !globalThis.OLDKEYS) switchKey(p, dt);
  if (user && live) {
    if (ball.holder === p) {
      if (p.action === 'pass') earlyShot(p);
      if (inp.b1Down && !p.appr && canAct(p)) {
        startShot(p);
        // In live play both touch edges can arrive in a single 30 Hz
        // tick. Practice starts the shot before think(), live play here.
        if(inp.b1Up && !inp.b1){
          if(p.queue?.shot)p.queue.releasedAt=0;
          else shotButtonUp(p);
        }
      }
      if(inp.lob && !p.action){
      const q=inp.lob;
      if(q!==true && teams[p.team].includes(q) && q!==p && canAct(q) && distB(q)<5.8)doPass(p,q,12.5,true);
      else requestPass(p,inp.mag>.3?inp:null,true);
    } else if (inp.b2Down && !p.action) { const dir = inp.mag > 0.3 ? { x: inp.x, z: inp.z } : { x: Math.sin(p.facing), z: Math.cos(p.facing) }; requestPass(p,dir,false,inp.passLob); } userMove(p, dt); }
    else if (earlyShot(p)) { /* 球正傳給隊友：先記住，接到就投 */ } else { if (inp.b1Down && canAct(p)) { const reb = !ball.holder && !(ball.state === 'shot' && !ball.missed); if (reb) { if (!trySave(p)) tryRebound(p, true); } else { const h = ball.holder || (ball.shot && ball.shot.shooter); if (h) { scNote(p, 'df', 'j', 0.95); contestJump(p, h); } } } if (inp.b2Down && !(ball.state === 'loose' && ball.pos.y < 0.5 && tryDive(p, true))) doSteal(p); }   // 手掌：球在地上滾＝撲球，不然就是抄球
  }
  let tgt = null; if (ball.holder === p && !user && live) { const dv = aiHandler(p, dt); tgt = { x: dv.x, z: dv.z, spd: dv.spd ?? 1, sprint: dv.sprint }; }
  if (!user && live && ball.holder && ball.holder.team !== p.team && guardOf(ball.holder) === p && canAct(p) && hyp(ball.holder.pos.x - p.pos.x, ball.holder.pos.z - p.pos.z) < 1.35 && Math.random() < dt * 0.05 * (1 + 1.1 * lineD(p.team)) * p.def * D().steal * (S.quarter >= 4 && S.clock < 30 && S.score[p.team] > S.score[1 - p.team] ? 0.3 : 1)) doSteal(p);
  if (!user && live && ball.holder && ball.holder.team !== p.team) { takeFoul(p); digSteal(p, dt); }
  move(p, dt, tgt, ch, user);
}
// 按住球鞋貼防：面向持球的人，用滑步擋在他和籃框中間（預判他往哪邊走）；搖桿可以再往想去的方向多帶一點。被甩開就轉身直接追
function hugMove(p, h, base, slow) {
  const bx = basketX(h.team), hx = h.pos.x + h.vel.x * 0.16, hz = h.pos.z + h.vel.z * 0.16, dx = bx - hx, dz = -hz, l = hyp(dx, dz) || 1, gap = Math.min(0.92, l * 0.6), m = inp.mag > 0.12 ? Math.min(1, inp.mag) : 0;
  const ex = hx + dx / l * gap - p.pos.x, ez = hz + dz / l * gap - p.pos.z, e = hyp(ex, ez), cap = clamp(3.4 + 0.7 * p.def, 3.7, 4.6) * slow, beat = e > 1.25 || e > 0.5 && speedOf(h) > cap + 0.4;
  if (beat) { p.sprint = true; const v = base * SPRINT * slow; steer(p, ex / e * v, ez / e * v, null, 0.13); return 'free'; }
  let v = Math.min(e * 6.5, cap), vx = e > 0.02 ? ex / e * v : 0, vz = e > 0.02 ? ez / e * v : 0; if (m) { vx = vx * (1 - 0.4 * m) + inp.x * cap * 0.4; vz = vz * (1 - 0.4 * m) + inp.z * cap * 0.4; } v = hyp(vx, vz); if (v > cap) { vx *= cap / v; vz *= cap / v; }
  p.guard = true; steer(p, vx, vz, dirTo(p, h.pos.x, h.pos.z), 0.12); return 'low';
}
// Let eyes lead the turn. A normal basket still needs an immediate transition.
function finishScorer() {
  return S.phase==='dead' && S.pendingEnd && S.next==='end' && S.goal?.slot>=0
    ? teams[S.goal.team][S.goal.slot] : null;
}
function move(p, dt, tgt, ch, user) {
  const A = p.A, an = A.an, live = S.phase === 'live', h = ball.holder; p.guard = false; p.screening = false; p.sprint = false; if (an.act) return;
  const base = RUN * p.spd * (0.84 + 0.16 * p.sta), slow = (p.slowT > 0 ? 0.42 : 1) * (p.landT > 0 ? 0.5 : 1), mine = h === p, by = dirTo(p, ball.pos.x, ball.pos.z); let mode = 'free';
  if (p.moveOn > 0) { // 運球招式進行中：往招式方向移動
    p.moveOn -= dt; const v = p.moveSpd * p.spd; steer(p, p.moveDir.x * v, p.moveDir.z * v, p.moveKind === 'stepback' ? p.moveFace : null, 0.13); if (p.moveOn <= 0 && p.moveBurst) p.burstT = p.moveBurst; A.setMode('drib'); return; }
  p.burstT = (p.burstT || 0) - dt;
  if (p.pre) { steer(p, p.vel.x * 0.25, p.vel.z * 0.25, null, 0.07); A.setMode('drib'); return; }
  if (p.shoveT > 0) { p.shoveT -= dt; if (!p.action && !isUser(p) && ball.holder !== p) { const g = an.goal; const yieldK=smooth(0,.17,p.shoveT); g.vx = p.shoveX*yieldK; g.vz = p.shoveZ*yieldK; g.tx = g.tz = null; g.yaw = h ? dirTo(p, h.pos.x, h.pos.z) : by; g.hl = 0.08; A.setMode(p.guard || S.poss !== p.team ? 'low' : 'ready'); return; } } // 被頂到：退一步
  if(p.biteT>0){
    const read=an.cutRead,dir=p.biteDir;
    const speed=read?.fake===dir ? read.speed : 3.2;
    p.biteT-=dt;
    steer(p,dir.x*speed,dir.z*speed,h ? dirTo(p,h.pos.x,h.pos.z) : null,.09);
    p.guard=true;
    A.setMode('low');
    if(p.biteT<=0)p.slowT=Math.max(p.slowT,.24);
    return;
  }
  if (p.appr) { const v = Math.max(base * 1.12, Math.min(speedOf(p), base * SPRINT)); steer(p, p.appr.x * v, p.appr.z * v, null, 0.14); p.sprint = true; A.setMode('drib'); return; }
  if (S.rb && rbMove(p)) return;
  if (p.pairing && !p.action) {
    const pair=p.pairing,o=pair.p===p?pair.q:pair.p;
    const yaw=dirTo(p,o.pos.x,o.pos.z);
    // Approach the meeting point together. A fixed walking target
    // and its arrival hysteresis can leave the two players out of reach.
    const dx=o.pos.x-p.pos.x,dz=o.pos.z-p.pos.z,d=hyp(dx,dz)||1;
    const fixed=pair.clip==='pPat'||S.phase==='ft';
    const share=fixed?(pair.p===p?0:1):.5;
    const diff=d-pair.space;
    const gain=Math.abs(diff)<.025?0:clamp(diff*share*5,-.65,1.85)/d;
    steer(p,dx*gain,dz*gain,yaw,.082);
    A.setMode(pair.bump||pair.clip==='pPat'?'free':'rest');return;
  }
  const scorer=finishScorer();
  if(scorer && !p.scripted){
    const delay=an.reaction?.notice ?? .1;
    const target=an.reaction?.exchange?.mate || (p!==scorer && p.team===scorer.team ? scorer:null);
    const turn=target && S.goal.age>.21+delay;
    steer(p,0,0,turn ? dirTo(p,target.pos.x,target.pos.z) : p.facing,.11+delay*.43);
    A.setMode(speedOf(p)>.65?'free':'rest');return;
  }
  const hug = user && inp.sprintHeld && live && h && h.team !== p.team && !airborne(h) && hyp(h.pos.x - p.pos.x, h.pos.z - p.pos.z) < 3.2; // 防守時按住球鞋鍵、離持球的人夠近：貼防
  const ftStill = S.phase === 'ft' && S.ft && S.ft.shooter === p && S.ft.stage !== 'setup';
  if (ftStill) { steer(p, 0, 0, dirTo(p, basketX(p.team), 0)); mode = p.drib ? 'drib' : mine ? 'hold' : 'free'; }
  else if (p.action === 'pass' || p.action === 'steal') { const g = an.goal; if (p.action === 'steal') { const a = by; steer(p, Math.sin(a) * 1.6, Math.cos(a) * 1.6, a); } else { const stroke=an.ov?.stroke;
      const decel=stroke?Math.pow(.98,60*dt):.98;
      g.vx*=decel;g.vz*=decel;g.tx=null;
      if(stroke){g.tz=null;g.yaw=stroke.hips()} } mode = 'free'; }
  else if (S.phase === 'contest3' && !p.scripted) { steer(p, 0, 0, dirTo(p, basketX(p.team), 0)); mode = mine ? 'hold' : 'free'; }
  else if (p.scripted) { walkTo(p, p.scripted.x, p.scripted.z, 3.4, dirTo(p, basketX(p.team), 0), true); }
  else if (hug) mode = hugMove(p, h, base, slow);
  else if (user && (inp.mag > 0.12 || mine || S.phase === 'tipoff') && S.phase !== 'ft' && !(S.phase === 'inbound' && S.ib && S.ib.thrower === p)) {
    const m = inp.mag > 0.12 ? inp.mag : 0, sprint = inp.sprintHeld && p.sta > 0.15 && m > 0.3; p.sprint = sprint; let v = m === 0 ? 0 : m < 0.55 ? lerp(1.0, 2.4, m / 0.55) : lerp(2.4, base, (m - 0.55) / 0.45); if (sprint || (mine && p.burstT > 0 && m > 0.3)) v = base * SPRINT; if (mine) v *= 0.94; v *= slow; let yaw = null;
    if (S.phase === 'tipoff') { v = 0; yaw = p.tipYaw ?? by; }
    if (p.post) { v = Math.min(v, 1.35); yaw = dirTo(p, basketX(p.team), 0) + Math.PI; const B = V3(basketX(p.team) - p.pos.x, 0, -p.pos.z).normalize(); if (m > 0.2 && inp.x * B.x + inp.z * B.z < -0.5) p.post.away += dt; else p.post.away = 0; if (p.post.away > 0.35 || distB(p) > 5.8 || !mine) p.post = null; }
    else if (mine) { if (m === 0) yaw = dirTo(p, basketX(p.team), 0); if (!p.drib && !p.usedDrib && m > 0 && (live || S.phase === 'practice' || S.phase === 'contestD') && !p.action) startDribble(p); }
    // 輕推後退運球時面向籃框，持球側肩膀略向後收。推滿、衝刺、背打
    // 以及招式、投籃沿用原本的轉向和出手判定。
    if(mine && p.drib && !p.post && !p.action && !sprint && m>.12 && m<.72 &&
       (live || S.phase==='practice')){
      const aim=dirTo(p,basketX(p.team),0);
      if((inp.x*Math.sin(aim)+inp.z*Math.cos(aim))<-.74*m){
        yaw=aim+(A.hand?-.34:.34);
        v=Math.min(v,2.24);
      }
    }
    // 已經收球（運過球、或做了投籃假動作）還拿著球：不能再走，只能原地轉身（軸心腳），不然就是抱著球跑＝走步
    const piv = mine && !p.drib && p.usedDrib && !p.action && !p.post && (live || S.phase === 'practice' || S.phase === 'contestD'); if (!piv) p.pvYaw = null;
    if (piv) { v = 0; if (m > 0.2) p.pvYaw = Math.atan2(inp.x, inp.z); if (p.pvYaw != null) yaw = p.pvYaw;
      // 頭兩次推搖桿想走時，用字幕提醒一下規則（收球後只能轉身）
      if (m > 0.6 && live && !AUTO && (PB.pvn || 0) < 2 && S.gameT - (PB.pvT ?? -99) > 25) { PB.pvn = (PB.pvn || 0) + 1; PB.pvT = S.gameT; say('已經收球不能再走：推搖桿是原地轉身，手掌傳球、籃球出手'); } }
    else if (live && h && h.team !== p.team) { const d = hyp(h.pos.x - p.pos.x, h.pos.z - p.pos.z); if (d < 3.2 && !sprint) { p.guard = true; v = Math.min(v, 3.5); yaw = dirTo(p, h.pos.x, h.pos.z); } else if (m === 0) yaw = by; } else if (!mine && m === 0 && S.phase !== 'tipoff') yaw = by;
    if (mine && live && !p.drib && !p.action && !p.post && p.holdT > 0.12) v = 0;
    steer(p, inp.x / (inp.mag || 1) * v, inp.z / (inp.mag || 1) * v, yaw, 0.15);
  } else {
    tgt = tgt || aiTarget(p, ch); const dx = tgt.x - p.pos.x, dz = tgt.z - p.pos.z, d = hyp(dx, dz), onBall = live && h && h.team !== p.team && (S.defense[p.team] === 'zone' && S.fc && fresh(p.team) ? S.zoneBall : guardOf(h)) === p, man = manOf(p), dMan = man ? hyp(man.pos.x - p.pos.x, man.pos.z - p.pos.z) : 9;
    if(onBall && h.post && !user && S.defense[p.team]!=='zone' && !tgt.out && !tgt.run){
      const mark=markPost(p,h,basketX(h.team),slow);
      if(mark){
        p.guard=true;
        an.brk=an.stay=an.pvOn=false;
        an.pvH=-1;
        steer(p,mark.vx,mark.vz,mark.yaw,.106);
        A.setMode('low');
        return;
      }
    }
    let onbT = false; const tight = (ball.state === 'pass' && ball.pass && ball.pass.to === p) || ball.state === 'loose' || ball.state === 'shot' || !live || mine; let v = base * tgt.spd * slow * (mine ? 0.92 : 1), sprint = !!tgt.sprint && d > 1.2; if (sprint || p.burstT > 0) v = base * SPRINT * slow * (mine ? 0.92 : 1); if (live && S.poss === 1 - p.team) v *= 1 + 0.04 * lineD(p.team);   // 防守型的球隊腳步快
    p.sprint = sprint; if (live && S.poss === p.team && !mine && d < 3.5 && !sprint && !(p.cutting > 0) && !(p.vcutT > 0)) v = Math.min(v, 1.1 + d * 1.1); if (!live && S.phase !== 'inbound' && !sprint) v = Math.min(v, d > 5 ? 3.2 : 1.7); if (S.phase === 'inbound' && S.poss !== p.team && d < 5) v = Math.min(v, 3.4);
    let face = null, keep = false;
    if (S.phase === 'ft' && S.ft) face = dirTo(p, basketX(S.ft.team), 0);
    else if (p.boxing) { face = dirTo(p, basketX(p.boxing.team), 0); const far = !globalThis.OLDBOX && d > 0.95; keep = d < (far ? 0.95 : 1.6); p.guard = !far; if (!far) v = Math.min(v, 3.4); }   /* 還沒到位先用跑的搶到他前面，到了才轉身用屁股頂住 */
    else if (p.post && mine) { face = dirTo(p, basketX(p.team), 0) + Math.PI; keep = true; v = Math.min(v, 1.35); }
    else if (mine) { face = dirTo(p, basketX(p.team), 0); if (S.phase === 'inbound' && S.ib) face = Math.atan2(S.ib.inward.x, S.ib.inward.z); }
    else if (S.poss !== p.team && S.poss >= 0 && (live || S.phase === 'inbound')) { const f = tgt.face || h; face = f ? dirTo(p, f.pos.x, f.pos.z) : by; const fast = man && speedOf(man) > 3.7, WL = live ? lineD(p.team) : 0;   /* WL：防守型的球隊滑步快、黏得住 */ if (live && (onBall ? dMan < 4.2 : dMan < 3.0 || distB(p, 1 - p.team) < 6.5) && d < 2.6 && !(fast && d > 1.0) && !(tgt.run && d > 0.9)) { p.guard = onBall || dMan < 2.4; keep = true; v = Math.min(Math.max(v, 1.5), onBall ? 3.6 + 0.8 * WL : 3.0 + 1.1 * WL); if (!onBall && !p.guard) v = Math.min(v, 2.4 + 1.1 * WL); } if (tgt.out) { keep = tgt.out < 3.2; p.guard = false; v = tgt.out * slow; } if (tgt.onb != null && d < 2.4) { p.guard = true; keep = tgt.onb < 3.4 || d < 0.35; v = clamp(d * (3.4 + 2 * WL) + tgt.onb * (0.8 + 0.15 * WL), 1.0, (tgt.onb > 3.2 ? 5.6 : 4.1) + 0.3 * WL) * slow; onbT = true; } if (tgt.lunge) { p.guard = true; v = clamp(1.0 + d * (3.4 + WL), 1.0, 4.4) * slow; keep = v < 3.7; } }
    else face = S.phase === 'tipoff' && p.tipYaw != null ? p.tipYaw : by;
    if (!live && !mine) { const lq = p.lookQ ? p.lookQ.q : p.chat ? p.chat.q : null; if (lq && lq.A) face = dirTo(p, lq.pos.x, lq.pos.z) + (p.chat ? (p.num % 2 ? 0.35 : -0.35) : 0); }
    if (isScreening(p)) { p.screening = true; p.guard = true; const sc = S.screen[p.team], o = S.off && S.off[p.team], bk = bookOf(p), g = guardOf(sc && sc.screener === p ? sc.handler : bk && bk.pk ? bk.who[bk.pk.for] : o.run); if (g) { face = dirTo(p, g.pos.x, g.pos.z); keep = true; } }
    if (ball.state === 'pass' && ball.pass && ball.pass.to === p) { face = by; keep = d < 1.1; }
    if (mine && live && !p.drib && !p.usedDrib && !p.action && d > 0.5 && p.holdT > 0.12 && !(p.pumpT > 0) && !(p.triT > 0)) startDribble(p);
    if (mine && live && !p.drib && !p.action && (p.usedDrib || p.holdT > 0.12)) v = 0; walkTo(p, tgt.x, tgt.z, v, face, tight || onbT || !!(p.space && p.space.snug && live && h && S.poss === p.team), keep);
  }
  const gs = hyp(an.goal.vx, an.goal.vz); if (mine) mode = p.drib ? 'drib' : gs > 0.3 ? 'free' : (live || S.phase === 'practice' || S.phase === 'contest3' || S.phase === 'contestD') && speedOf(p) < 1.2 ? 'tri' : 'hold'; /* 比賽中拿著球站定＝三威脅姿勢 */ else if (ball.state === 'pass' && ball.pass && ball.pass.to === p) mode = 'recv'; else if (p.guard) mode = 'low'; else if (mode === 'free' && !p.scripted) mode = S.phase === 'tipoff' ? 'low' : p.follow && gs < 0.4 ? 'rest' /* 剛投完、手還舉著看球：站直，不要馬上蹲成預備姿勢 */ : live || S.phase === 'inbound' || (S.phase === 'ft' && p.ftSpot && distB(p, S.ft ? S.ft.team : p.team) < 6) ? 'ready' : 'rest'; if (live && !mine && an.goal.yaw != null && gs > (A.mode === 'low' ? 0.6 : 1) && (mode === 'low' || mode === 'ready' && S.poss === 1 - p.team)) { mode = 'low'; openHips(p, an.goal); } /* 防守時面向著球移動＝蹲低滑步（預備姿勢那一組沒有橫移的動作，會站在原地） */ A.setMode(mode); an.brk = mine && !p.drib && !p.action && gs < 0.3 && live; an.stay = mine && !!p.drib && !p.action && gs < 0.05 && !(p.moveOn > 0) && !p.pre && live; an.pvOn = mine && mode === 'tri' && !p.action && !p.post && (an.pvOn || speedOf(p) < 0.35); if (an.pvOn) { const O = an.pvObs || (an.pvObs = []); O.length = 0; for (const q of players) { if (q === p || !q.onCourt || !q.A || downed(q)) continue; const d = hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z); if (d < 1.9) O.push(q.pos.x, q.pos.z, 0.34 * (p.scale + q.scale)); } } if (!mine || p.drib || p.action) an.pvH = -1; if (user && live || p.upAt > 0 && S.gameT >= p.upAt && !p.action || tgt && tgt.onb != null && !p.action) an.goal.am = 9; // 沒球時：比賽中屈膝準備，死球時放鬆站
}
// 防守移動時的身體方向。真人防守往後退會打開髖部、身體斜四十五度左右，往前上步會側一點身，不會正對著人直直倒退；動作庫裡的防守腳步也都是橫的和斜的。
// 原本面向一直正對持球人，往正後方退時挑不到接得上的動作，人就站在原地被切過去。移動方向跟面向的夾角落在正前、正後附近時，把身體轉開到剛好差 45 度；
// 往哪邊開看身體現在偏哪邊，選了就先用著，不左右搖擺
function openHips(p, g) {
  const r = wrap(Math.atan2(g.vx, g.vz) - g.yaw), a = Math.abs(r), Q = Math.PI / 4; if (a >= Q && a <= 3 * Q) { p.hipS = 0; return; }
  const o = a < Q ? Q : 3 * Q, A = wrap(r - o), B = wrap(r + o), cur = wrap(p.facing - g.yaw), ca = Math.abs(wrap(cur - A)) + 0.3 * Math.abs(A), cb = Math.abs(wrap(cur - B)) + 0.3 * Math.abs(B);
  if (!p.hipS || (S.gameT > (p.hipT || 0) && Math.abs(ca - cb) > 0.5)) { const s = ca <= cb ? -1 : 1; if (s !== p.hipS) p.hipT = S.gameT + 0.5; p.hipS = s; }
  g.yaw = wrap(g.yaw + (p.hipS < 0 ? A : B));
}
import {markPost,stagePost} from './post-contact.js';
function updatePlayers(dt) {
  S.dt = dt; const ch = (ball.state === 'loose' || ball.state === 'shot') ? chasers() : null; if (S.trans) { S.trans.t -= dt; if (S.trans.t <= 0 || S.poss !== S.trans.team || S.phase !== 'live') S.trans = null; }
  const hh=ball.holder;
  userSwitch(hh, dt);   // 玩家操作的人自己上去防別人防的持球人：兩個人換防
  backState(dt);        // 對方快攻：回防狀態什麼時候結束
  scoutTick();          // 記住玩家往哪一側切
  trapTick();
  rotateOnPass();       // 球剛傳出去：協防之後照現在的位置重新分對位
  S.lowMan = pickLow(hh);   // 弱側低位：誰縮到禁區邊
  let assignment=hh && S.phase==='live' && helpWanted(hh)?helpAssignment(hh):null;
  if(!assignment && hh && S.phase==='live' && S.helpNeed)assignment=rimHelper(hh);   // 他正往籃框切、但還沒近到 helpAssignment 肯派人：本來就在籃下的人先擋到路上
  S.helpRot=[null,null];
  if(assignment)S.helpRot[1-hh.team]=assignment;
  bodyLang(dt); for (const p of players) asUser(p, () => think(p, dt, ch));
  spaceRebounds(players);
  for(const p of players)if(p.A){
    const A=p.A;
    const pose=A.body.P;
    if(A.contactPose?.buffer!==pose.buffer || A.contactPose.byteOffset!==pose.byteOffset)
      A.contactPose=pose.subarray(0,66);
    (A.beforeContact??=new Float32Array(66)).set(A.contactPose);
  }
  const posting=ball.holder;
  if(posting?.post && (S.phase==='live'||S.phase==='practice'))
    stagePost(posting,S.phase==='live'?guardOf(posting):null,dt);
  for (const p of players) {
    if (humans.length) asUser(p, () => { arms(p, dt); lookAt(p); emotes(p, dt); stepActor(p, dt); }); else { arms(p, dt); lookAt(p); emotes(p, dt); stepActor(p, dt); }
    // Keep the blend, never a marked opponent's gaze or hand targets.
    if(p.A.an.postPose)p.A.an.postPose=null;
  }
  if(!S.paused && !S.replay)sfx.courtFeet(players,dt,S.phase,camera,ball.pos,ctrl);
  // 卡位接觸
  for (const p of players) { const o = p.boxing; if (!o || airborne(p)) continue; const bx = basketX(o.team), dx = o.pos.x - p.pos.x, dz = o.pos.z - p.pos.z, d = hyp(dx, dz), behind = (o.pos.x - bx) ** 2 + o.pos.z ** 2 > (p.pos.x - bx) ** 2 + p.pos.z ** 2; if (d < 0.85 && behind && o.beatBoxT <= 0 && !airborne(o)) { o.boxedT = 0.25; o.slowT = Math.max(o.slowT, 0.12); if (d > 0.01) separateBody(o, dx / d * 0.4 * dt, dz / d * 0.4 * dt); if (Math.random() < dt * 0.9 * o.reb / Math.max(0.5, p.reb) * (o.role >= 3 ? 1.2 : 0.8) * (1 + (clubAI(o.team).glass || 0))) o.beatBoxT = 0.7; } }
  bodies(dt); // 身體碰撞、帶球撞人
  checkMoveCall(dt);
  for (const p of players) { p.screenHitT = (p.screenHitT || 0) - dt; if (!p.screening || S.phase !== 'live') continue; for (const q of opp(p)) if ((q.screenHitT || 0) <= 0 && q.slowT <= 0 && hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 0.75) { q.slowT = 0.45; q.screenHitT = 1.5; } }
  for (const p of players) { const lx = HX + 1.7, lz = HZ + 1.35, x = clamp(p.pos.x, -lx, lx), z = clamp(p.pos.z, -lz, lz); if (x !== p.pos.x || z !== p.pos.z) shift(p, clamp(x - p.pos.x, -2.4 * dt, 2.4 * dt), clamp(z - p.pos.z, -2.4 * dt, 2.4 * dt)); if (ball.holder === p && S.phase === 'live' && !airborne(p) && !p.action && (!isUser(p) || p.moveOn > 0)) { const ox = Math.abs(p.pos.x) - (HX - 0.32), oz = Math.abs(p.pos.z) - (HZ - 0.32); if (ox > 0) shift(p, -Math.sign(p.pos.x) * Math.min(ox, 5 * dt), 0); if (oz > 0) shift(p, 0, -Math.sign(p.pos.z) * Math.min(oz, 5 * dt)); } }
  const h = ball.holder; if (h && S.phase === 'live' && !airborne(h) && (Math.abs(h.pos.x) > HX + 0.05 || Math.abs(h.pos.z) > HZ + 0.05) && !(h.act && ['layup', 'dunk', 'hang'].includes(h.action))) { S.stats[h.team].tov++; h.st.tov++; outOfBounds(h.pos.x, h.pos.z, h.team); }
}
function lookAt(p) { const A = p.A; const lq = p.pairing ? (p.pairing.p === p ? p.pairing.q : p.pairing.p) : p.lookQ ? p.lookQ.q : p.chat && ball.holder !== p ? p.chat.q : null; if (lq && lq.A && S.phase !== 'live') { A.look = headOf(lq, p.lookP || (p.lookP = V3())); return; }
  if(A.an.cutRead?.look.y && S.phase==='live' && ball.holder===A.an.cutRead.p){
    A.look=A.an.cutRead.look;
    return;
  }
  if(A.an.postPose && !p.passTo && !p.sh){
    A.look=A.an.postPose.look;
    return;
  }
  const reply=A.an.reaction?.exchange;
  const scorer=finishScorer();
  if(reply?.focus>.001){
    const target=p.lookP || (p.lookP=V3());
    headOf(reply.mate,target);
    const w=reply.focus,base=scorer ? basketX(scorer.team) : ball.pos.x;
    target.x=lerp(base,target.x,w);
    target.y=lerp(scorer?RIM_H:ball.pos.y,target.y,w);
    target.z=lerp(scorer?0:ball.pos.z,target.z,w);
    A.look=target;
    return;
  }
  if(scorer){
    const see=p!==scorer && p.team===scorer.team && S.goal.age>.08+(A.an.reaction?.notice ?? .1);
    const target=p.lookP || (p.lookP=V3());
    A.look=see ? headOf(scorer,target) : target.set(basketX(scorer.team),RIM_H,0);
    return;
  }
  let t = ball.pos; if (ball.holder === p) { if(p.passTo && p.passKind==='lookaway')t=p.passDecoy; else if (p.passTo) t = V3(p.passTo.pos.x, 1.5, p.passTo.pos.z); else if (p.sh || p.shotKind && ['shoot', 'layup', 'dunk', 'ftshoot', 'fake'].includes(p.action) || S.phase === 'ft') t = V3(basketX(p.team), RIM_H + 0.1, 0); else t = V3(basketX(p.team) * 0.92 + p.pos.x * 0.08, 1.9, p.pos.z * 0.3); } else if (ball.state === 'shot' && ball.shot && ball.shot.shooter === p) t = V3(basketX(p.team), RIM_H, 0); A.look = t; }
function emotes(p, dt) { if(p.pairing)return; const e = p.emo; if (!e) return;
  if((e.kind==='sig'||e.kind==='fist'||e.kind==='clap') &&
     (S.phase==='live'||ball.holder===p||e.t>.95)){p.emo=null;return;}
  e.t += dt; if (e.t < 0 || p.A.an.ov || p.action || !p.A) return; p.emo = null; if ((e.kind === 'sig' || e.kind === 'fist' && p.celebT>0) && sigCeleb(p)) return; const n = EMO[e.kind === 'sig' ? 'fist' : e.kind] && pick(EMO[e.kind === 'sig' ? 'fist' : e.kind]); if (n && db.by[n[0]]) p.A.an.overlay(n[0], { from: n[1] || 0, to: n[2], rate: n[3] || 1, inT: 0.18, outT: 0.3, bones: 13 }); }
// 每位球員自己的招牌慶祝：上半身動作＋手指（'fist>point@30'＝第 30 格從握拳換成食指）
// 手指：'fist>point@30>open@44'＝第 30 格換成食指、第 44 格張開；左右手各一串
const handSeq = h => h.split('>').map((x, i) => { const [a, t] = x.split('@'); return [a, i ? +t : 0]; }), SK_ = { L: [6, 7, 8, 9], R: [10, 11, 12, 13] };
function gesture(p, n, o = {}) {
  const c = db.by[n]; if (!c || !p.A) return false; const J = c.j || {}, H = (J.h || ['relax', 'relax']).map(handSeq), mir = o.mir ?? !!p.lefty, sk = J.sk && SK_[mir ? (J.sk === 'L' ? 'R' : 'L') : J.sk], an = p.A.an, O = an.overlay(n, { gs: true, variant:o.variant, from: 0, to: c.l - 1, mir, inT: o.inT || 0.2, outT: o.outT || 0.32, bones: 13, skip: sk, arms: o.arms, rate: o.rate || 1, max: o.max ?? 1, end: () => { p.A.hands = null; p.cel = null; p.A.hd = null; p.A.lkw = 1; o.end && o.end(); } });
  if (J.lp) { O.lp = [c.s + J.lp[0], c.s + J.lp[1]]; O.hold = o.hold || 0; } p.cel = { O, H, mir, J, s: c.s }; return true;
}
function sigCeleb(p,variant=nextCelebration(p,true),rate=1) {
  // Retain the underlying stride. An active catch or carry owns both hands.
  if(p.A.bl.on || p.action || !p.A.body.c.build?.parts)return false;
  return gesture(p,variant.clip,{variant,rate,mir:false,inT:.21,outT:.28});
}
function celebHands(p) {   // 每格更新手指、頭的動作
  const C = p.cel, an = p.A.an, O = C.full ? an.act : an.ov; if (O !== C.O) { p.cel = null; p.A.hands = null; p.A.hd = null; p.A.lkw = 1; return; } const f = (C.full ? an.f : O.f) - C.s, q = i => { let v = 'relax'; for (const [a, t] of C.H[i]) if (f >= t) v = a; return v === 'relax' ? null : v; }, l = q(0), r = q(1), J = C.J || {}; p.A.hands = C.mir ? [r, l] : [l, r];
  if(O.variant){
    const phase=f/(O.c.l-1);
    p.A.hands=[signAt(O.variant,phase,0),signAt(O.variant,phase,1)];
  }
  const w = C.full ? 1 : O.w; p.A.lkw = J.lk == null ? 1 : lerp(1, J.lk, w); const K = J.hd; if (!K) { p.A.hd = null; return; } let i = 0; while (i < K.length - 2 && K[i + 1][0] <= f) i++; const a = K[i], b = K[i + 1], u = clamp((f - a[0]) / Math.max(1, b[0] - a[0]), 0, 1), e = u * u * (3 - 2 * u) * D2R, g = (1 - u * u * (3 - 2 * u)) * D2R, m = C.mir ? -1 : 1; p.A.hd = [(a[1] * g + b[1] * e) * w, (a[2] * g + b[2] * e) * w * m, (a[3] * g + b[3] * e) * w * m];
}
const EMO = { fist: [['eChest', 14, 76, 1.05], ['cFist', 12, 74, 1.1]], clap: [['sitClap', 0, 74, 1.1], ['eFive', 6, 60, 1.05]], point: [['eRun3', 58, 112, 1]], three: [['eThree', 2, 64, 1]], arms: [['cheer1', 12, 46, 1], ['cheer2', 0, 62, 1.1]], shrug: [['eRef', 22, 86, 1.05]], head: [['eMad', 5, 60, 1.05]] };
