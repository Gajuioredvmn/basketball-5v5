
// ================= 抄截、背打、運球招式 =================
// 對方的球正在傳：按抄球就伸手去攔。球會從手搆得到的地方經過才攔得到，而且手要真的碰到球（runCut）；搆不到的也會伸手，只是撲空
function passSwipe(p) {
  const ps = ball.pass; if (!isUser(p) || ball.state !== 'pass' || !ps || ps.from.team === p.team || S.phase !== 'live' || globalThis.OLDKEYS) return false; p.stealCD = 0.7;
  const rx = ball.pos.x - p.pos.x, rz = ball.pos.z - p.pos.z, vx = ball.vel.x - p.vel.x, vz = ball.vel.z - p.vel.z, tc = clamp(-(rx * vx + rz * vz) / (vx * vx + vz * vz + 1e-3), 0, 9), dc = hyp(rx + vx * tc, rz + vz * tc), y = ball.pos.y + ball.vel.y * tc - 4.9 * tc * tc;
  if (tc < 0.5 && tc < ps.T - ps.t + 0.03 && dc < 0.95 && y > 0.3 && y < p.reach + 0.08) { const B = ballAt(tc, V3()); ps.cut = { q: p, t: ps.t + tc, x: B.x, y: B.y, z: B.z, p: 1, w: 1, jump: false, ok: Math.random() < clamp(0.95 - 0.5 * dc, 0.3, 0.85) * Math.min(1.1, p.def), clean: Math.random() < 0.55 }; return true; }
  const a = wrap(Math.atan2(rx, rz) - p.facing); p.action = 'steal'; p.actT = 0; p.stealHand = a > 0 ? 0 : 1; if (Math.abs(a) < 1.9) p.A.an.overlay('gst', { from: 15, to: 32, rate: 1.35, bones: 13, inT: 0.05, outT: 0.16, mir: p.stealHand === 0 }); return true;
}
function doSteal(p, dig = 1) {   // dig：運球的人從旁邊硬擠過去，球就在手邊，比正面伸手好撥
  if (p.stealCD > 0 || !canAct(p)) return; scNote(p, 'df', 's', 0.95); if (passSwipe(p)) return; p.stealCD = 0.9; p.action = 'steal'; p.actT = 0; p.stealGo = false; p.stealHand = Math.random() < 0.5 ? 0 : 1; const h = ball.holder; if (!h || h.team === p.team || S.phase !== 'live') return;
  const dx = h.pos.x - p.pos.x, dz = h.pos.z - p.pos.z, d = hyp(dx, dz); { const a = wrap(Math.atan2(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) - p.facing); p.stealHand = a > 0 ? 0 : 1; p.A.an.overlay('gst', { from: 15, to: 32, rate: 1.35, bones: 13, inT: 0.05, outT: 0.16, mir: p.stealHand === 0 }); } if (d > 1.6) { p.slowT = 0.3; return; }
  if (airborne(h) || h.action === 'shoot') { if (Math.random() < .35) beginSwipe(p,h,true); else p.slowT=.5; return; }
  const behind = fwd(h).dot(V3(-dx, 0, -dz).normalize()) < -0.3; let ch = 0.24 * dig * p.def / h.handle * (p.team === 1 ? D().steal : 1); if (!h.drib) ch *= 0.6; ch *= smooth(1.45, 1.0, hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z));   // 球在手臂搆不到的地方就抄不到
  // 一直伸手的人越來越難抄到：對方看得出來，把球護到另一邊；伸手多了也容易打到手
  const rn = (p.reachN || 0) * Math.exp(-(S.gameT - (p.reachAt ?? -99)) / 5); p.reachN = rn + 1; p.reachAt = S.gameT; ch /= 1 + 0.75 * rn;
  if (Math.random() < ch) {
    beginSwipe(p,h);
  } else {
    p.slowT = 0.45; if (Math.random() < Math.min(0.5, (behind ? 0.35 : isUser(p) ? 0.15 : 0.3) + 0.08 * rn)) beginSwipe(p,h,true);
    else if (!isUser(h) && h.drib && !h.action && !h.post && S.fc && d < 1.6 && distB(h) > 2.5 && Math.random() < 0.6) { h.plan = { k: 'drive', t: 0.9, sp: true }; h.burstT = Math.max(h.burstT || 0, 0.3); h.decT = 0; }   // 他撲空、重心在前面：趁這一下過他
  }
}
// Winning the reach roll opens an opportunity. A defender on the far
// shoulder cannot dislodge the ball until the reaching hand gets to it.
function beginSwipe(p,h,penalty=false){
  const sweep=p.swipe??={p,at:V3()};
  sweep.h=h;sweep.hand=p.stealHand;sweep.track=false;sweep.penalty=penalty;
  p.stealGo=!penalty && !globalThis.NODG;   // 看準了：腳往球踏一步、手多伸一下，不然常常差一個手掌
  (ball.swipes??=[]).push(sweep);
}
// A risky reach is not a whistle. The reaching forearm or palm
// must actually meet the ball handler's torso or arm. Exclude the
// hand on the ball and inadvertent contact by the other arm.
function reachContact(sweep){
  const {p,h,hand}=sweep,a=p.A,d=h.A,P=a.body.P,Q=d.body.P;
  const palm=sweep.palm??=new Float32Array(6),w=hand?BN.RHand:BN.LHand;
  for(let j=0;j<3;j++)palm[j]=P[3*w+j];
  a.palm(hand,palm,3);
  const width=.049*a.k;
  const hit=(i,j,r)=>Math.min(segGap(P,w-1,w,Q,i,j),segGap(palm,0,1,Q,i,j))<=width+r*d.k;
  return hit(0,4,TORSO) || hit(BN.LHand-2,BN.LHand-1,.065) || hit(BN.RHand-2,BN.RHand-1,.065) ||
    hit(BN.LHand-1,BN.LHand,.049) || hit(BN.RHand-1,BN.RHand,.049);
}
// Called after both actors have skinned their hands and the live dribble
// has advanced. A pass, shot or change of possession cancels the reach.
function checkSwipes(){
  const list=ball.swipes,h=ball.holder;
  for(let i=list.length-1;i>=0;i--){
    const sweep=list[i],{p,hand,at}=sweep;
    if(S.phase!=='live' || h!==sweep.h || p.action!=='steal' || p.actT>(p.stealGo?.46:.29) ||
       p.hidden || !p.onCourt || !p.A || !h?.A ||
       !sweep.penalty && (airborne(h) || h.action==='shoot' || h.action==='layup' || h.action==='dunk')){
      list.splice(i,1);continue;
    }
    if(p.actT<.04)continue;
    if(sweep.penalty){
      if(!reachContact(sweep))continue;
      list.length=0;
      const shot=h.action==='shoot',finish=h.action==='layup' || h.action==='dunk';
      if(shot || finish)callFoul(p,h,'shoot',(shot || h.action==='layup' && h.floater) && isThreeSpot(h.shotX??h.pos.x,h.shotZ??h.pos.z,h.team)?3:2);
      else callFoul(p,h,'reach');
      return;
    }
    at.copy(ball.pos);
    if(!tipLob(sweep,p.A,at,hand))continue;
    const dx=h.pos.x-p.pos.x,dz=h.pos.z-p.pos.z,d=hyp(dx,dz)||1;
    sfx.oh();if(p.team===0)buzz(35);
    h.slowT=.4;h.noGrabT=.5;
    if(h.action==='pass'){h.action=null;h.passTo=null;h.passYaw=null}
    if(h.mv){
      if(h.A.an.act)h.A.an.endAct();
      h.mv=null;h.action=null;
    }
    pokeLoose(h,p);
    ball.pos.copy(at);
    const side=rand(-1.4,1.4);
    ball.vel.set((-dx*2.2-dz*side)/d,1.2,(-dz*2.2+dx*side)/d);
    p.noGrabT=.12;
    return;
  }
}
function enterPost(p) { if (!canAct(p) || ball.holder !== p) return; if (!p.drib && !startDribble(p)) return; p.post = { t: 0, dur: rand(1.5, 3.1), away: 0 }; }
// 背框單打的身體：面向外、寬站蹲低，球在遠離防守者那隻手；往籃框推＝一步一步往後頂，不推＝原地護球晃肩。一段播完接下一段，隨時可以出手、傳球、轉身
function updatePost(p, dt) {
  const an = p.A.an, on = an.act && an.act.post; if (on && p.post) p.post.t += dt; if (p.action) return; if (!p.post || ball.holder !== p || (S.phase !== 'live' && S.phase !== 'practice')) { if (on && !p.A.bl.fly) an.endAct(); return; }
  if (an.act || p.A.bl.fly || !p.drib || p.queue) return; const B = V3(basketX(p.team) - p.pos.x, 0, -p.pos.z).normalize(), d = distB(p), yaw = Math.atan2(B.x, B.z) + Math.PI; if (Math.abs(wrap(yaw - p.facing)) > 0.75) return;
  const back = d > 1.9 && (isUser(p) ? inp.mag > 0.25 && inp.x * B.x + inp.z * B.z > 0.25 : p.post.t < 9), n = back ? 'poB' : 'poI', c = db.by[n], A = an.play(n, { from: 0, to: back ? 35 : 44, mir: p.A.hand === 0, tgt: { yaw }, gain: 1.15, rate: rand(1.02, 1.12) }); A.key = c.s + 30; A.post = true; p.A.bl.soft = 0.2;
}
function dreamShake(p) { // 夢幻腳步：背打中突然轉身
  if (!canAct(p)) return; if (p.A.bl.fly) { p.queue = { fn: () => dreamShake(p), t: 0.42 }; return; } const g = guardOf(p); p.post = null; p.moveCD = 0; const B = V3(basketX(p.team) - p.pos.x, 0, -p.pos.z).normalize(), sd = p.A.hand ? 1 : -1; doMove(p, 'spin', null, V3(B.x * 0.85 + B.z * sd * 0.5, 0, B.z * 0.85 - B.x * sd * 0.5).normalize());
  if (g && hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z) < 2 && Math.random() < 0.42 * p.handle * p.postA / g.def + 0.12) { g.slowT = 0.95; }
}
// 玩家的運球招式：快點一下「球鞋」時看搖桿在螢幕上的方向
//  不推＝原地胯下　左／右＝換手運球往那邊切　左下／右下＝胯下運球　正下＝背後運球　正上＝猶豫步　左上／右上＝後撤步　連按兩下＝轉身
function userMove(p, dt) {
  if (inp.footHold && !p.action && !p.post && !p.queue && !p.appr && S.fc) {
    if (distB(p) < 4.6) enterPost(p);
    else if (S.phase === 'live') jabStep(p);
    return;
  }
  if (inp.b4Down && !p.action && p.post) return dreamShake(p);
  // 已經收球（不能再運）：快點球鞋＝傳球假動作，往搖桿方向的隊友（沒推就往面向的那邊）
  if (inp.b4Down && ball.holder === p && !p.drib && p.usedDrib && !p.action && S.phase === 'live') { passFake(p, passTarget(p, inp.mag > 0.3 ? { x: inp.x, z: inp.z } : { x: Math.sin(p.facing), z: Math.cos(p.facing) })); return; }
  if (inp.b4Down && p.action === 'jab') { p.A.an.endAct(); p.action = null; }
  p.tapT = (p.tapT || 0) - dt;
  p.spinQ = (p.spinQ || 0) - dt;
  // 原地連拍只在另一手接穩後續拍。連招意圖綁在本次動作，失去球權即失效。
  if (inp.b4Down && inp.mag < .3 && !p.post) {
    p.tapT = p.spinQ = 0;
    // 保留下一次換腳和一次提早按下的連拍，避免一口氣排好幾秒的招式。
    const chain = p.queue?.stationary ? p.queue : p.pre?.stationary ? p.pre :
      p.mv?.A.stationary && p.A.an.act === p.mv.A ? p.mv : null;
    if (chain) chain.repeat = Math.min(2, chain.repeat + 1);
    else if (!p.queue && !p.pre && !p.appr) doMove(p, 'cross');
    return;
  }
  // 兩下可能橫跨第一拍的起步、飛球和收球，第二下記到下一個適合轉身的接觸點。
  if (inp.b4Down && p.tapT > 0 && (p.mv || p.pre || p.queue?.move || p.drib && !p.action)) p.spinQ = .75;
  if (p.spinQ > 0) {
    if (p.A.bl.fly || airborne(p) || (p.action && p.action !== 'move')) return;
    if (p.mv?.kind === 'spin') { p.spinQ = 0; return; }
    if (p.queue?.move) p.queue = null;
    p.pre = null; p.spinQ = p.moveCD = p.tapT = 0; p.action = null;
    doMove(p, 'spin', null, inp.mag > .3 ? { x: inp.x / inp.mag, z: inp.z / inp.mag } : null);
    return;
  }
  if (!inp.b4Down) return;
  p.tapT = 0.42;
  const a = Math.atan2(-inp.z, inp.x) * 180 / Math.PI, dir = { x: inp.x / inp.mag, z: inp.z / inp.mag }; let kind;
  if (a > 60 && a < 120) kind = 'hesi'; else if (a < -60 && a > -120) kind = 'behind'; else if ((a >= 30 && a <= 60) || (a >= 120 && a <= 150)) kind = 'stepback'; else if ((a <= -30 && a >= -60) || (a <= -120 && a >= -150)) kind = 'cross'; else kind = 'xover';
  doMove(p, kind, null, dir);
}
// 招式＝整段真人動作（蓄勢踩步 → 換手 → 蹬地出去）。n 片段、h 原本運球的手（0 左 1 右）、f 切入點範圍、r 球離手、c 另一隻手接到、to 結束、v 適合的入速（公尺／秒）、sp 播放速度；數字是片段幀（30 fps）
const MOVES = {
  xover: [
    { n: 'cx1', h: 1, f: [0, 9], r: 19, c: 27, to: 45, v: [0, 1.9], sp: 1.3, fast: 1.18 }, // 往持球手那側踏大步騙、壓低、球貼地換手、往另一邊炸出去（站著、慢跑）
    { n: 'cx2', h: 1, f: [0, 6], r: 11, c: 19, to: 35, v: [5.2, 9], sp: 1.15, run: true }, // 跑動中外側腳一踩、整個人往另一邊跨
    { n: 'cx3', h: 1, f: [0, 4], r: 8, c: 16, to: 32, v: [5.2, 9], sp: 1.12, run: true }],
  dbl: [{ n: 'cdb', h: 1, f: [0, 11], r: 13, c: 36, to: 56, v: [0, 1.9], sp: 1.45, same: true }], // 連續兩次換手，球回到原本那隻手再切
  hesi: [ // 猶豫步：急停、身體挺起來像要投籃，停一拍再壓低加速過去（跑動中從急停開始，站著直接挺起來）
    { n: 'hs1', h: 1, f: [0, 5], r: 4, c: 14, to: 53, v: [1.6, 9], sp: 1.42, same: true },
    { n: 'hs1', h: 1, f: [13, 17], r: 34, c: 40, to: 53, v: [0, 1.6], sp: 1.42, same: true }],
  cross: [ // 跑動中的胯下：腿前後張開的那一步，球從兩腿中間穿過去
    { n: '102_14', h: 1, f: [6, 11], r: 15, c: 21, to: 28, v: [1.8, 4.6], sp: 1.18, run: true, via: { r: [-0.25, 0.56, -0.10], c: [0.40, 0.64, -0.30] } },
    { n: 'lg1', h: 0, f: [16, 19], r: 24, c: 28.5, to: 37, v: [2.8, 9], sp: 1.1, run: true, via: { r: [0.10, 0.58, -0.22], c: [-0.60, 0.66, -0.16] } },
    { n: 'llegturn_35', h: 1, f: [12, 17], r: 22.5, c: 26.5, to: 33, v: [0.3, 1.9], sp: 1.22 },
    { n: '044_006pickle_lleg_2', h: 1, f: [9, 13], r: 17.5, c: 21, to: 27, v: [0, 1.0], sp: 1.2 },
    { n: '044_006pickle_lleg_2', h: 0, f: [29, 33], r: 38, c: 42, to: 48, v: [0, 1.0], sp: 1.2 }],
  behind: [
    { n: 'pick2back_7', h: 1, f: [54, 59], r: 63.5, c: 70.5, to: 77, v: [0, 1.4], sp: 1.3 },
    { n: 'pick2back_7', h: 0, f: [77, 82], r: 86, c: 92, to: 98, v: [0, 1.4], sp: 1.3 }],
  spin: [
    { n: '102_11', h: 1, f: [0, 4], r: 9.5, c: 18.5, to: 27, v: [0, 9], sp: 1.25 },
    { n: '102_12', h: 1, f: [1, 5], r: 14, c: 20.5, to: 29, v: [0, 9], sp: 1.25 }],
};
function clipSpeed(m, f) { const c = db.by[m.n], D_ = db.rootDelta(c.s + f, Math.min(c.s + f + 3, c.e - 1), false, {}); return hyp(D_.x, D_.z) * 10; }
// 依入速、運球手、目前姿勢挑片段與切入幀（避免連續用同一段）
function pickMove(p, kind, h0, stationary) {
  const an = p.A.an, k = p.A.k, v = speedOf(p) / k, bl = p.A.bl, fly = bl.fly; let best = null;
  for (const m of MOVES[kind]) {
    // 原片第二拍是從同一條腿後方送回。左右手都用由前往後的第一拍，
    // 由持球手決定整套骨架的鏡像，接球手同側的腳輪流向前跨。
    if (stationary && (m.n !== '044_006pickle_lleg_2' || m.h !== 1)) continue;
    if (m.run && (isUser(p) || v < m.v[0])) continue; // 跑動中順勢換手只給電腦快攻用；玩家按了就先急停、壓低，看得出來是 crossover
    const c = db.by[m.n], mir = m.h !== h0, brk = m.v[1] < 2 && v > m.v[1], ve = brk ? m.v[1] : v, out = (brk ? 0.3 : Math.max(0, m.v[0] - v, v - m.v[1]) * 1.3) + (p.lastClip === m.n + m.h ? 0.45 : 0) + Math.random() * 0.3;
    for (let f = m.f[0]; f <= m.f[1]; f++) { const i = c.s + f, cv = clipSpeed(m, f) * m.sp, inAir = db.bs[i] === 3; let sync = !fly; if (inAir && fly) { const e = c.ev[db.be[i]], rem = (c.s + e[2] - i) / 30 / m.sp, to = (e[3] === 'R' ? 1 : 0) ^ (mir ? 1 : 0); sync = to === bl.to && Math.abs(rem - bl.T) < 0.09; } const cost = out + an.poseCost(i, mir) * 0.045 + Math.abs(ve - cv) * 0.22 + (inAir === fly ? (sync ? 0 : 0.5) : fly ? 0.25 : 0.6); if (!best || cost < best.cost) best = { cost, m, f, mir, cv, sync }; }   // sync：球在半空中時，切進去的那一格球也剛好在半空中、差不多同時回到同一隻手
  }
  best.s0 = clamp(v / Math.max(0.6, best.cv), 0.7, 1.4); return best;
}
function doMove(p, kind, side, dir, repeat = 0) {
  if (p.moveCD > 0 || !canAct(p) || ball.holder !== p || p.post) return; if (!p.drib && !startDribble(p)) return;
  const bx = basketX(p.team), B = V3(bx - p.pos.x, 0, -p.pos.z).normalize(), h0 = p.A.hand, lf = V3(Math.cos(p.facing), 0, -Math.sin(p.facing)), fw = V3(Math.sin(p.facing), 0, Math.cos(p.facing)), v = speedOf(p); let toSide = h0 ? 1 : -1; // 換手後往另一隻手那一側（+1＝往左）
  if (kind === 'xover' && dir && (dir.x * lf.x + dir.z * lf.z) * toSide < -0.45) kind = 'dbl'; // 想往運球手那一側切：連續換手兩次再過去
  const stationary = kind === 'cross' && !dir && isUser(p);
  const P = kind === 'stepback' ? null : pickMove(p, kind, h0, stationary);
  if (P && !P.sync && p.A.bl.T > .06) {
    // 等待這一拍回手期間若再按一次，兩次換手按順序完成。
    const q = { move:true, stationary, repeat, t:Math.min(.45, p.A.bl.T+.08) };
    q.fn = () => doMove(p, kind, side, dir, q.repeat);
    p.queue = q;
    return;
  }
  // 先減速才能接的動作，在真正開始後才算一次連招。
  if (P && v > P.m.v[1] + .5 && P.m.v[1] < 2 && !p.pre?.done) {
    p.pre = { t: 0, kind, dir, stationary, repeat, max: P.m.v[1] + .4 }; return;
  }
  p.combo = p.lastMoveT > 0 && p.lastMove !== kind ? Math.min(3, (p.combo || 1) + 1) : 1;
  p.lastMove = kind; pbpMove(p, kind); p.lastMoveT = 1.2; p.moveKind = kind; if (isUser(p)) { tutEv('move'); if (stationary || kind === 'xover' || kind === 'dbl') tutEv('xover'); }
  if (kind === 'stepback') return stepBack(p, B);
  const m = P.m, c = db.by[m.n], an = p.A.an, same = !!m.same; if (same) toSide = -toSide; p.lastClip = m.n + m.h;
  // 出去的方向：有推搖桿就照搖桿；沒推就往換手後那一側斜切
  let Dv; const ahead = v > 1.2 ? fw : B; if (dir && !(v > 1.2 && dir.x * fw.x + dir.z * fw.z > 0.86)) Dv = V3(dir.x, 0, dir.z); else { const w = kind === 'behind' ? 0.35 : kind === 'hesi' || kind === 'dbl' ? 0.45 : kind === 'cross' ? 0.45 : 0.72; Dv = ahead.clone().addScaledVector(lf, toSide * w).normalize(); }
  if (!isUser(p) && v > 1.2) for (const [k, L] of [['x', HX], ['z', HZ]]) { const sg = Math.sign(p.pos[k]) || 1; if (Dv[k] * sg > 0 && Math.abs(p.pos[k]) + Dv[k] * sg * (1.6 + v * 0.45) > L - 0.7) Dv[k] = -sg * 0.3; }   // 電腦邊跑邊換手：出手後還會衝兩三步，方向要留得住，不然每場都有人自己運出界
  { const t = p.pos.clone().addScaledVector(Dv, 2.4); if (Math.abs(t.z) > HZ - 0.35) Dv.z = Math.abs(p.pos.z) > HZ - 1.2 ? 0 : -Dv.z * 0.6; if (Math.abs(t.x) > HX - 0.35) Dv.x = 0; if (S.fc && Math.abs(t.x) < 0.7 && Math.abs(p.pos.x) < 3) Dv.x = S.attack[p.team]; Dv.normalize(); }
  const D1 = db.rootDelta(c.s + Math.round(m.c), Math.min(c.s + m.to, c.e - 1), P.mir, {}), yawOut = Math.atan2(Dv.x, Dv.z), turnAll = Math.abs(wrap(yawOut - p.facing));
  p.pre = null; const A = an.play(m.n, { from: P.f, to: m.to, mir: P.mir, key: c.s + Math.round(m.c), ws: c.s + Math.min(m.r - 3, P.f + 5), gain: 1.35, tgt: { yaw: yawOut - D1.yaw }, rate: stationary ? 1.02 : m.sp, s0: P.s0, fast: m.fast && { to: c.s + m.r - 1, r: m.fast } }); A.tgt.yaw = wrap(A.tgt.yaw);
  A.handleMove=true;
  if (stationary) {
    // 隨錄製的步幅移重心，停在原坐標，保留自由轉向、碰撞推擠和腳底鎖定。
    A.stationary = true;
    A.tgt = null;
    A.driftX = A.driftZ = 0;
    p.burstT = 0;
    steer(p, 0, 0, p.facing);
  }
  // Behind the back uses a rear bounce, out of the path of the heels.
  if(kind==='behind'){
    const side=m.h ? -1 : 1;
    A.via={r:[side*.39,.68,-.34],c:[-side*.42,.65,-.30],fr:c.s+m.r,fc:c.s+m.c};
  }
  if(kind==='cross' && !m.via){
    // Send the bounce through the stance. The receiving hand waits just
    // outside the hip instead of reaching down through the leading thigh.
    const side=m.h?-1:1;
    A.via=stationary
      ? {r:[side*.315,.685,.435],c:[-side*.425,.74,-.25],fr:c.s+m.r,fc:c.s+m.c}
      : {r:[side*.36,.66,.29],c:[-side*.41,.72,-.22],fr:c.s+m.r,fc:c.s+m.c};
  }
  if (m.via) A.via = { ...m.via, fr: c.s + m.r, fc: c.s + m.c }; if (kind === 'spin' && turnAll < 1.4) A.gain = 1.1;
  p.action = 'move'; p.actT = 0; p.act = A; p.A.bl.soft = 0.25; p.mv = { A, release:c.s+m.r, c: c.s + m.c + 1.5, kind, Dv, toSide, same, repeat, hit: false }; p.moveCD = 0.12; p.moveOn = 0; p.queue = null;
  if(!stationary && ['xover','cross','dbl','hesi'].includes(kind))A.cut=p.mv;
  if (!stationary) biteCheck(p, kind, lf.clone().multiplyScalar(-toSide));
}
// 招式進行中：接到球後就能接下一個動作（投籃、傳球、連續換手），結束後短暫爆發加速
function updateMove(p, dt) {
  const M = p.mv; if (!M) return;
  const an = p.A.an, on = an.act === M.A;
  // 招式做到一半玩家按了投籃：球在手上就直接收球出手，球還在換手的路上就加快接住；轉身要轉完才能投
  if (on && p.action === 'move' && p.buf?.k === 1 && isUser(p) && !globalThis.OLDSHOT) {
    if (!p.A.bl.fly && M.kind !== 'spin' && ball.holder === p) { p.mv = p.action = null; p.burstT = 0; p.A.setMode('drib'); return; }
    if (!M.hurry) { M.hurry = true; M.A.spd *= M.kind === 'spin' ? 1.2 : 1.35; }
  }
  if (on && p.action === 'move' && an.f >= M.c && !(M.A.stationary && p.A.bl.fly)) {
    p.action = null; p.A.setMode('drib'); p.burstT = M.A.stationary ? 0 : .55;
  }
  if (M.A.stationary) {
    // 跑動、出手、傳球或失去控制時，剩下的連拍即作廢。鍵盤招式鍵
    // 可以按住，球鞋長按仍留給衝刺、試探步和背打。
    const free = ball.holder === p && isUser(p) && inp.mag < .3 && !p.buf && !p.queue &&
      !inp.b1Down && !inp.b2Down && !p.post && (!p.action || p.action === 'move');
    const held = !inp.b4Down && (keys.KeyI || keys.KeyQ);
    if (!free) M.repeat = 0;
    else if ((M.repeat || held) && !p.A.bl.fly && (on ? an.f >= M.A.to - 1 : !an.act)) {
      p.mv = p.action = null;
      doMove(p, 'cross', null, null, Math.max(0, M.repeat - 1));
      return;
    }
  }
  if (!on || ball.holder !== p) { if (p.action === 'move') p.action = null; p.mv = null; p.burstT = ball.holder === p && !M.A.stationary ? 0.55 : 0; if (ball.holder !== p && on) an.endAct(); }
}
// 後撤步：前腳急停頂住 → 往後跳開 → 落地就是蹲低準備投籃的姿勢
function stepBack(p, B) {
  p.moveOn = clamp(speedOf(p) * 0.045, 0.06, 0.2); p.moveDir = B.clone(); p.moveSpd = 0.3; p.moveFace = Math.atan2(B.x, B.z); p.moveBurst = 0; p.moveCD = 1; p.action = 'move'; p.actT = 0; p.sbk = { B: B.clone(), t: 0 }; biteCheck(p, 'stepback', B);
}
function updateStepBack(p, dt) {
  const K = p.sbk; K.t += dt; if (ball.holder !== p) { p.sbk = null; if (p.action === 'move') p.action = null; return; } const an = p.A.an, back = S.fc && p.pos.x * S.attack[p.team] < 2.0 ? 0.4 : 1.35;
  if (!K.A) { if (K.t < 0.06 || (p.moveOn > 0 && K.t < 0.22) || (p.A.bl.fly && K.t < 0.34)) return; p.moveOn = 0; const B = K.B, yaw = Math.atan2(B.x, B.z), c = db.by.sbk, mir = p.A.hand === 0; p.A.bl.soft = 0.2; K.A = an.play('sbk', { from: 0, to: 25, mir, key: 'set', tgt: { x: p.pos.x - B.x * back, z: p.pos.z - B.z * back, yaw }, gain: 1.3, rate: 1.2 }); K.A.maxWarp = 3; p.act = K.A; K.end = c.s + 19; return; }
  if (an.act !== K.A) { p.sbk = null; if (p.action === 'move') p.action = null; p.moveCD = 0.1; return; } if (an.f >= K.end && p.action === 'move') { p.action = null; p.openT = K.seen ? 0 : 1.0; p.moveCD = 0.1; p.A.setMode('drib'); }
}
// 防守者被晃到：輕則往假動作方向多滑一步、重則重心跑掉跌坐在地
import {readCut,cutStep} from './cut-read.js';
const BITE = { xover: 1, dbl: 1.05, cross: 0.95, behind: 0.9, spin: 1, hesi: 0.85, stepback: 0.65 };
function biteCheck(p, kind, fake) {
  const g = guardOf(p); if (!g || !g.A) return; const d = hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z); if (d > 2.3 || g.action === 'fall' || g.action === 'getup') return;
  const ch = 0.42 * p.handle / g.def * (BITE[kind] || 1) * (isUser(g) ? 0.7 : 1) * (p.lastMoveT > 0 && p.combo > 1 ? 1.2 : 1) * (isUser(g) ? 1 : 1 - 0.6 * scMove(scoutRead(p), kind)), r = Math.random(); scNote(p, 'mv', kind, 0.93);
  const read=readCut(g,p,fake,kind,r<ch,r/Math.max(.001,ch));
  if(read)g.A.an.cutRead=read;
  if(r<ch){
    if(kind==='stepback'){
      if(isUser(g))g.slowT=Math.max(g.slowT,.6);
      else{g.biteT=rand(.26,.4);g.biteDir=fake}
    }
  }
  else if(r>.965 && d<1.15 && canAct(g) && g.stealCD<=0 && !isUser(g)){
    // A read on a crossover gives the defender time to reach. It
    // cannot knock a ball out of a protected dribble on its own.
    g.action='steal';g.actT=0;g.stealCD=.9;
    g.stealHand=wrap(dirTo(g,ball.pos.x,ball.pos.z)-g.facing)>0?0:1;
    g.A.an.overlay('gst',{from:15,to:32,rate:1.35,bones:13,inT:.05,outT:.16,mir:g.stealHand===0});
    beginSwipe(g,p);
  }
}
// 跌坐在地 → 停一下 → 撐地站起來
function fallDown(g, yaw) {
  if (!g.A || downed(g)) return; const A = act(g, 'fall', 'fl1', { from: 2, tgt: yaw == null ? null : { yaw }, key: 'hit', gain: 1.2, rate: 1.1, on: k => { if (k === 'hit') sfx.board(0.3); } }); g.fallen = true; return A;
}
function updateFallen(g) { if (!g.fallen || g.action) return; if (g.A.an.act) return; g.fallen = false; act(g, 'getup', pick(['gu1', 'gu2']), { from: 1, rate: 1.3, end: () => { g.slowT = 0.3; } }); }

// ================= 犯規與罰球 =================
// NBA Rule 12B, Section V. The score strip shows the penalty when the
// next common defensive foul would award two free throws.
// 「最後兩分鐘第二次犯規就罰球」是照 12 分鐘一節訂的（最後六分之一）。每節 2、3 分鐘的時候照比例縮短，
// 不然整節都算最後兩分鐘，剛開打第二次打手就罰球了
const lastTwo=()=>S.clock<=Math.min(120,S.qlen/6);
function inPenalty(t){
  return S.teamFouls[t]>=(S.quarter>=5?3:4) ||
    lastTwo() && S.lateFouls[t]>0;
}
function callFoul(def,off,kind,nShots){
  if(S.phase!=='live')return;
  const t=def.team,offensive=kind==='charge',shot=kind==='shoot';
  const bonus=!offensive && inPenalty(t);
  sfx.whistle();
  S.fk??={};S.fk[kind]=(S.fk[kind]||0)+1;
  def.st.pf++;S.stats[t].pf++;def.dejT=1.6;
  faceEvent('foul',def,{kind,on:off,ft:shot||bonus});
  refSignal(kind);
  coachReact(t,pick(['cAngry','aWide','aBig','gReplay','gMadClap','aSky','dStop','gDrop']),.65);
  if(!offensive){
    S.teamFouls[t]++;
    if(lastTwo())S.lateFouls[t]++;
  }
  pbpFoul(def,kind,bonus && !shot);
  if(t===0)buzz(20);
  if(shot){
    if(ball.state==='shot')S.pendingFT={shooter:off,n:nShots};
    else{S.pendingFT=null;deadBall({ft:true,shooter:off,n:nShots},1.3)}
    return;
  }
  const spot=offensive?def:off;
  if(offensive){
    S.stats[t].tov++;def.st.tov++;
  }else if(bonus){
    deadBall({ft:true,shooter:off,n:2},1.3);
    return;
  }else{
    // A common foul in the backcourt starts a new possession clock.
    // In front the offense keeps the longer of its clock and 14.
    const rebound=kind==='loose' && ball.rimTouched && ball.missed;
    S.shotClock=!inFront(off.team,spot.pos.x)?24:rebound?14:Math.max(S.shotClock,14);
  }
  deadBall({team:1-t,kind:'side',x:clamp(spot.pos.x,-FT_X,FT_X),
    z:(spot.pos.z<0?-1:1)*(HZ+.45),keepClock:!offensive},offensive?1.4:1.3);
}
function violation(text,midcourt=false) { if (globalThis.CAL || globalThis.__viol != null) globalThis.__viol = text; sfx.whistle(); faceEvent('viol', ball.holder); pbpViolation(text); const t = S.poss; refSignal(/走步|兩次運球/.test(text) ? 'travel' : 'viol', { dir: S.attack[1 - t] }); coachReact(t, pick(['cHead', 'gPalm', 'gDrop', 'wFace', 'aTurn', 'gHead']), 0.7); if (t >= 0) S.stats[t].tov++; const bp = ball.holder ? ball.holder.pos : ball.pos; if (ball.holder) ball.holder.st.tov++; deadBall({ team: 1 - t, kind: 'side', x: midcourt?0:clamp(bp.x, -FT_X, FT_X), z: (bp.z < 0 ? -1 : 1) * (HZ + 0.45) }, 1.3); }
function startFT(shooter, n, keep) {
  S.phase = 'ft'; S.pendingFT = null; const team = shooter.team, s = S.attack[team]; S.ft = { shooter, n, k: 0, t: 0, stage: 'setup', team, keep: !!keep }; S.poss = team; if (!S.rb) { if (ball.holder) releaseBall(ball.holder, 'dead'); ball.state = 'dead'; ball.vel.set(0, 0, 0); } ball.shot = null; ftToRef();
  const laneZ = KEY_HALF + 0.42, spot = (u, z) => V3(s * (HX - u), 0, z), off = teams[team].filter(p => p !== shooter).sort((a, b) => b.role - a.role), def = teams[1 - team].slice().sort((a, b) => b.role - a.role);
  if(!keep){
    // Keep the designated rebounders in the right slots but give
    // each pair its nearer side, avoiding two unnecessary crossings.
    const pair=(group,depth)=>{
      const z=group[0].pos.z>group[1].pos.z?laneZ:-laneZ;
      group[0].ftSpot=spot(depth,z);
      group[1].ftSpot=spot(depth,-z);
    };
    pair(def,2.75);
    pair(off,3.75);
    def[2].ftSpot=spot(4.75,def[2].pos.z<0?-laneZ:laneZ);
  }else{ def[0].ftSpot = spot(9.5, 4); def[1].ftSpot = spot(9.5, -4); def[2].ftSpot = spot(10, 1); off[0].ftSpot = spot(9.8, -2.5); off[1].ftSpot = spot(9.8, 2.5); }
  def[3].ftSpot = spot(10.2, -3.2); def[4].ftSpot = spot(11.5, 2.4); off[2].ftSpot = spot(10.0, 4.6); off[3].ftSpot = spot(11.2, -4.4); shooter.ftSpot = V3(s * (FT_X - .45*shooter.scale), 0, 0);
  if (humans.length) { if (!isUser(shooter)) followBall(shooter, false, null); } else if (team === 0) ctrl = shooter; else ctrl = teams[0].slice().sort((a, b) => b.role - a.role)[0]; pbpFtStart(shooter, n);
}
// 罰球的球：先回到底線裁判手上，等大家站好，裁判彈地傳給罰球的人
// Track the official who actually receives the return. His grip, the
// flight origin and the broadcast camera must all use the same body.
function ftRef(){
  const lead=S.ft?.b?.r;
  return lead && rbFree(lead) ? lead : refs.find(r=>r.role===1 && rbFree(r));
}
function ftToRef() { if (!S.rb) rbStart({ ft: true }); if (S.rb) { S.ft.b = { rb: true, r:S.rb.r, from: ball.pos.clone(), t: 0, T: 0.75, has: false }; if (!ball.holder) ball.state = 'dead'; return; } S.ft.b = { from: ball.pos.clone(), t: 0, T: 0.75, has: false }; ball.state = 'dead'; ball.vel.set(0, 0, 0); }
// Show both palms to the official before the last bounce. Meet the
// return just in front of the chest, with room for the elbows to give.
function ftPocket(p){
  const c=chest(p),k=p.scale;
  c.x+=Math.sin(p.facing)*.11*k;
  c.y-=.09*k;
  c.z+=Math.cos(p.facing)*.11*k;
  return c;
}
function ftTargets(p,s,c){
  const b=S.ft.b,at=b.pocket,w=smooth(.04,.49,b.t/b.T);
  const hands=b.hands??=[{n:[]},{n:[]}];
  for(let h=0;h<2;h++){
    const t=hands[h],g=h?-1:1;
    t.x=at.x+g*c*.135;t.y=at.y-.046;t.z=at.z-g*s*.135;
    t.w=t.meet=w;t.hl=.022;
    p.A.palm(h,t.returnFrom??=new Float32Array(3));
    t.n[0]=.37*s-.86*g*c;t.n[1]=.35;t.n[2]=.37*c+.86*g*s;
  }
  return hands;
}
function ftBall(dt) {
  const b = S.ft.b, r = ftRef(); if (!b) return true; if (!r) { S.ft.b = null; return true; } if (b.rb) { if (S.rb && !rbTick(dt)) return false; b.rb = false; b.from.copy(ball.pos); if (S.rb) { b.has = true; b.r = S.rb.r; S.rb = null; } } ball.vel.set(0, 0, 0);
  if(b.to){
    // One timed floor contact. Each leg follows a parabola with
    // gravity, losing some forward speed on the hardwood.
    b.t=Math.min(b.T,b.t+dt);
    const t=b.t-b.floor,c=b.pocket;
    const u=(b.t-.12*Math.max(0,t))/(b.floor+.88*(b.T-b.floor));
    const y=BALL_R+t*((t<0?-b.down:b.up)-G*t*.5);
    ball.pos.set(lerp(b.from.x,c.x,u),y,lerp(b.from.z,c.z,u));
    // This dead ball is driven by the official. Pass its actual
    // velocity to the leather, floor contact and spatial sound too.
    const hit=t>=-1e-8,along=hit?.88:1;
    ball.vel.set(b.vx*along,(hit?b.up:-b.down)-G*t,b.vz*along);
    if(!b.bn && hit){
      b.bn=true;
      sfx.bounce(clamp(b.down/7,.1,.8),ball.pos,camera);
      ballSquash(b.down);
    }
    if(b.t<b.T)return false;
    ball.vel.set(0,0,0);
    sfx.catch(.52);S.ft.b=null;return true;
  }
  if (!b.has) { b.t += dt; const u = Math.min(1, b.t / b.T), c = chest(r); ball.pos.set(lerp(b.from.x, c.x, u), lerp(b.from.y, c.y, u) + Math.sin(u * Math.PI) * 0.9, lerp(b.from.z, c.z, u)); if (u >= 1) { b.r = r; b.has = true; r.A.take(ball.pos.x, ball.pos.y, ball.pos.z, 'hold'); } return false; }
  const q = r.A.bl; ball.pos.set(q.x, q.y, q.z); return 'ref';
}
// The official turns to the shooter, loads the ball with both hands
// and sends it towards the floor. Keep the final grip through skinning.
function ftToes(p,sign){
  const P=p.A.body.P;
  return Math.max(sign*P[BN.LToe*3],sign*P[BN.RToe*3]);
}
function ftGive(){
  const r=ftRef(),ft=S.ft,b=ft.b;
  if(!r || !b?.has || b.serve)return;
  const shooter=ft.shooter,a=r.A;
  const since=b.readyAt;
  b.readyAt=null;
  // The ball retriever and an incoming substitute can still be
  // crossing the lane. Keep the clock stopped and the ball with the
  // official while they take their places (NBA Rule 9, I.4–5).
  if(ft.t<12){
    for(const p of players){
      if(p===shooter || !p.onCourt || !p.ftSpot)continue;
      const m=p.ftSpot;
      if(Math.abs(m.x)>FT_X){
        if(hyp(p.pos.x-m.x,p.pos.z-m.z)>.46 || speedOf(p)>.68 ||
           Math.abs(p.pos.z)<KEY_HALF+.13)return;
      }else if(Math.abs(p.pos.x)>FT_X-.25 || distB(p,ft.team)<THREE_R+.29)return;
    }
  }
  // The shooter can be returning the previous miss. Give the last
  // step time to brake and square the shoulders before the bounce.
  const mark=shooter.ftSpot,sign=S.attack[ft.team];
  if(mark && ft.t<12 && (hyp(mark.x-shooter.pos.x,mark.z-shooter.pos.z)>.355 ||
     speedOf(shooter)>.39 || sign*Math.sin(shooter.facing)<.97 ||
     ftToes(shooter,sign)>FT_X-.108*shooter.scale))return;
  if(ft.t<12 && (r.sig || r.argue || r.A.an.pvS?.st || speedOf(r)>.95 ||
     Math.abs(wrap(dirTo(r,shooter.pos.x,shooter.pos.z)-r.facing))>.34))return;
  // Show a settled two-hand hold before the bounce. Nothing in this
  // interval is charged to the ten seconds available to the shooter.
  b.readyAt=since ?? ft.t;
  if(ft.t-b.readyAt<.10)return;
  shooter.A.an.absorb();shooter.emo=null;
  const clip='ps3',from=6,rel=evFrame(clip,'rel');
  // The player clip recovers into a defensive stance with its arms
  // raised. Blend it out as the official follows the bounce down.
  const motion=a.an.overlay(clip,{from,to:rel+1,max:.39,inT:.13,outT:.18,rate:(rel-from)/11,
    on(key){if(key==='rel')b.serve.pending=true}});
  motion.lobPoint=ftPocket(shooter);
  const serve=b.serve=motion.stroke=new PassStroke(r,shooter,'passB',-1,motion,from,0);
  serve.lineFeed=true;
  a.bl.m='path';a.bl.src='p';a.bl.ox=a.bl.oy=a.bl.oz=0;
  a.path=(dt,out)=>serve.carry(dt,out);
}
function ftServe(r,b,dt){
  const a=r.A,q=a.bl;
  ball.pos.set(q.x,q.y,q.z);
  const stroke=b.serve;
  if(!stroke)return a.carryReturn(dt);
  a.seatPass(q,dt,'pump');
  stroke.t=(stroke.t||0)+dt;
  if(!stroke.pending && stroke.t<.55 && a.an.ov===stroke.clip)return;
  b.from.copy(ball.pos);
  const c=b.pocket=ftPocket(S.ft.shooter);
  // Choose the launch speed so the floor impact lands on a visible
  // frame. Both arcs still follow gravity; no snapping in mid-flight.
  // Work backwards from the receiver's hands. The hardwood cannot
  // add vertical speed. Account for the lost bounce energy on release.
  const rise=.382,drop=q.y-BALL_R;
  b.up=(c.y-BALL_R)/rise+.5*G*rise;
  const impact=b.up/.84;
  const target=clamp(2*drop/(impact+Math.sqrt(Math.max(0,impact*impact-2*G*drop))),.176,.352);
  const frame=stroke.frame||dt,tail=stroke.toFrame||0;
  b.floor=frame>0 && frame<=.042 ?
    tail+Math.round((target-tail)/frame)*frame : target;
  b.T=b.floor+rise;
  b.down=drop/b.floor+.5*G*b.floor;
  const yaw=Math.atan2(c.x-q.x,c.z-q.z),speed=hyp(c.x-q.x,c.z-q.z)/(b.floor+.88*rise);
  a.drop(false,.03);a.path=null;
  stroke.angle=yaw;stroke.sent=true;stroke.age=0;
  b.vx=Math.sin(yaw)*speed;b.vz=Math.cos(yaw)*speed;
  ball.vel.set(b.vx,G*b.floor-b.down,b.vz);
  stroke.release(a,ball.vel);
  b.has=false;b.to=true;b.bn=false;b.t=0;
}
function ftHold(sh) { S.ft.gatherUntil=0; ball.state = 'held'; ball.holder = sh; sh.drib = false; sh.usedDrib = false; sh.A.take(ball.pos.x, ball.pos.y, ball.pos.z, 'hold'); }
// 罰球的人還沒走到罰球線就不給球（在後場被犯規要走半個球場；以前 4.5 秒一到就把球給他，人在中場就「罰球」，球飛過籃板）
function updateFT(dt) {
  const ft = S.ft; ft.t += dt; const sh = ft.shooter;
  if (ft.stage === 'setup') { const ready = players.every(p => !p.ftSpot || hyp(p.pos.x - p.ftSpot.x, p.pos.z - p.ftSpot.z) < (p === sh || Math.abs(p.ftSpot.z) < 3.4 && Math.abs(p.ftSpot.x) > FT_X ? 0.4 : 9)); const st = ftBall(dt), r = ftRef(), shOK = !sh.ftSpot || hyp(sh.pos.x - sh.ftSpot.x, sh.pos.z - sh.ftSpot.z) < 0.4; if (st === 'ref' && ((ready && ft.t > 1.2 && hyp(r.pos.x - S.attack[ft.team] * (HX - 0.75), r.pos.z - 0.7) < 0.7) || (ft.t > 4.5 && shOK) || ft.t > 16)) ftGive(); else if (st === true) { if (hyp(ball.pos.x - sh.pos.x, ball.pos.z - sh.pos.z) > 0.9) ball.pos.copy(chest(sh)); ftHold(sh); ft.stage = 'aim'; ft.t = ft.rt = 0; } }
  else if (ft.stage === 'aim') {
    const R0 = (FTR[sh.uid] || FTR[sigId(sh)]) || [0.9, null, 0.4], R = ft.k > 0 ? [Math.min(R0[0], 1.0), ft.k > 1 ? null : R0[1], R0[2] * 0.6] : R0, own = sh.A.an; // 每個人罰球前的習慣：拍幾下、做什麼小動作、停多久
    if (R[0] > 0 && ft.t > 0.35 && ft.t < 1.2 && !sh.drib && !sh.usedDrib && !sh.action) startDribble(sh, 1);
    if(sh.drib && ft.t>.35+R[0] && !sh.A.bl.fly){
      pickUp(sh);
      // Start the two-hand gather with the hand that took the last
      // bounce. It may still be below the hip when the routine ends.
      sh.A.gatherFreeThrow();
      // A long bounce can outlast the scripted pause. Let the other
      // palm settle before an automatic routine (never delay input).
      ft.gatherUntil=ft.t+.20;
    }
    if (!ft.rt && !sh.drib && !sh.action && !sh.A.bl.fly &&
        ft.t>=ft.gatherUntil && ft.t > 0.65 + R[0]) {
      ft.rt=ft.t;
      const clip=R[1] && db.by[R[1]];
      if(clip){
        own.overlay(R[1],{from:0,to:clip.l-1,inT:.14,outT:.16,mir:!!sh.lefty,bones:13});
        sh.A.bl.m='ritual';
        ft.rt+=(clip.l-4)/30;
      }
    }
    if (ft.t > 10 && !sh.action) { sfx.whistle(); pbpViolation('罰球'); S.stats[sh.team].fta++; sh.st.fta++; if (ft.k < ft.n - 1 || ft.keep) { releaseBall(sh, 'dead'); ft.stage = 'between'; ft.t = 0; } else { const s2 = S.attack[sh.team]; S.ft = null; deadBall({ team: 1 - sh.team, kind: 'side', x: s2 * FT_X, z: HZ + 0.45 }, 1.4); } return; }
    if (isUser(sh)) { if (inp.b1Down && !sh.action) ftShoot(sh); } else if (ft.rt && ft.t > ft.rt + R[2] && !sh.action && !sh.A.bl.fly) ftShoot(sh);
  } else if (ft.stage === 'flight') { const done = ft.made || (ball.state === 'shot' && ball.missed && ball.pos.y < 2.2) || ball.state === 'loose' || ball.pos.y < 0.5; if (done) { ft.stage = 'between'; ft.t = 0; } }
  // Start collecting the dead ball while the shooter is recovering.
  // The lead still waits for all five lane spots before the next feed.
  else if (ft.stage === 'between') { if (ft.t > .24 && !ft.b && !ft.got) {
    // No substitutions between early attempts of a three-shot foul.
    if(!ft.keep && ft.k===ft.n-2)autoSubs(sh);
    ft.got = true; ftToRef();
  } const st = ft.b ? ftBall(dt) : ft.got; if (st === 'ref' && ft.t > 1.7 && !sh.action) ftGive(); else if (st === true && ft.got && !sh.action) { ft.got = false; ft.k++; ft.made = false; if (hyp(ball.pos.x - sh.pos.x, ball.pos.z - sh.pos.z) > 0.9) ball.pos.copy(chest(sh)); ftHold(sh); ft.stage = 'aim'; ft.t = ft.rt = 0; } }
}
// 罰球習慣：[拍球幾秒, 小動作（frA 深呼吸、frB 拋一下、frC 比劃、frD 左右轉）, 停多久]
const FTR = { 3: [1.0, 'frB', 0.2], 11: [1.6, 'frA', 0.25], 7: [0.6, 'frC', 0.3], 23: [0, 'frA', 0.2], 34: [1.0, null, 0.6], 0: [0.6, 'frB', 0.15], 8: [1.6, null, 0.35], 15: [1.0, 'frD', 0.25], 20: [0, 'frC', 0.3], 42: [2.1, 'frA', 0.2], 101: [0.6, 'frD', 0.15], 105: [1.6, 'frC', 0.25], 109: [1.0, 'frB', 0.3], 121: [0, 'frB', 0.4], 133: [1.6, 'frA', 0.35], 102: [2.1, 'frD', 0.15], 110: [1.0, 'frA', 0.2], 114: [0.6, 'frB', 0.3], 125: [1.6, 'frD', 0.3], 150: [0, 'frA', 0.6],
  204: [1.0, 'frD', 0.2], 230: [0.6, 'frC', 0.2], 206: [1.6, 'frA', 0.3], 212: [1.0, 'frB', 0.35], 255: [0, 'frA', 0.5], 213: [0.6, null, 0.15], 217: [2.1, 'frC', 0.25], 224: [1.0, 'frA', 0.2], 231: [1.6, 'frB', 0.4], 244: [1.6, null, 0.45],
  302: [1.6, 'frD', 0.3], 322: [0, 'frB', 0.2], 316: [1.0, 'frA', 0.35], 332: [0.6, 'frA', 0.45], 345: [0, null, 0.8], 301: [2.1, 'frB', 0.1], 319: [1.0, 'frD', 0.45], 327: [1.6, 'frC', 0.2], 335: [2.1, 'frD', 0.3], 352: [0.6, 'frC', 0.4],
  412: [1.0, 'frB', 0.25], 477: [1.6, 'frA', 0.5], 433: [2.1, 'frC', 0.15], 440: [0, 'frD', 0.55], 499: [0.6, null, 0.5], 403: [1.6, 'frB', 0.1], 428: [1.0, 'frD', 0.35], 421: [2.1, 'frC', 0.25], 441: [0, 'frC', 0.45], 466: [1.0, 'frA', 0.3],
  505: [1.6, 'frD', 0.2], 511: [0, 'frB', 0.7], 525: [1.0, null, 0.4], 544: [0.6, 'frB', 0.35], 588: [1.0, 'frC', 0.55], 507: [2.1, 'frA', 0.1], 520: [1.6, 'frB', 0.25], 529: [0.6, 'frA', 0.5], 536: [0, 'frA', 0.4], 554: [2.1, null, 0.5] };
const FTS = [['ss1', -15, 8], ['ss2', -21, 8], ['ss3', -27, 16], ['ss4', -27, 8]];
function ftShoot(sh) {
  if (sh.A.bl.fly) return;
  if (sh.drib) pickUp(sh);
  const own = sig(sh, 'h'), J = own && jsOf(own);
  const [clip, az, from] = own ? [own, J.az, J.from[0]] : FTS[sh.num % 4];
  const mir = !!sh.lefty, yaw = dirTo(sh, basketX(sh.team), 0) - az * (mir ? -1 : 1) * D2R;
  sh.shotKind = 'ft';
  sh.released = false;
  // act() absorbs the current ritual into the incoming pose. Clearing
  // the overlay first would snap the arms back to the plain hold.
  const fromRitual=sh.A.bl.m==='ritual' && sh.A.bl.on;
  const A = act(sh, 'ftshoot', clip, {
    freeThrow: true, gripYaw: az * (mir ? -1 : 1) * D2R, mir, from, key: 'rel', tgt: { yaw }, gain: 1.6, rate: 1.1,
    on: k => { if (k === 'rel' && !sh.released) releaseFT(sh); },
    end: () => { sh.sh = null; }
  });
  // Pressing shoot can interrupt the wrist turn anywhere. Begin the
  // first lift sample at the two visible pads and the actual ball,
  // with the same travel limits as every later frame of the lift.
  if(fromRitual){
    A.ftEntry=.16;
    A.ftCentre=ball.pos.toArray(new Float32Array(3));
    sh.A.palm(mir?0:1,A.ftShootPad=new Float32Array(3));
    sh.A.palm(mir?1:0,A.ftGuide=new Float32Array(3));
  }
  // Both forefeet stay planted in the recorded shots. The generic
  // jump markers would add a second rise and a landing impact. Keep
  // the original knee drive, heel lift, release and meter clock.
  A.ev = { load: A.ev.load, rel: A.ev.rel };
  const rT = secTo(A, 'rel');
  sh.sh = { t: 0, T: rT, R: rT + LATE, up: null, win: 0.075 };
  if (isUser(sh)) setZone(sh.sh);
}
function releaseFT(sh) {
  const ft = S.ft; sh.released = true; followThrough(sh); if (!ft) return; let prob = 0.77 * sh.ft * (0.92 + 0.08 * sh.sta); const q = sh.sh;
  const user=isUser(sh) && !!q,held=user && q.up==null,mark=!user?null:held?timing({...q,up:q.R}):releaseReading(q);
  if(!user)prob+=(D().ai-1)*.5;
  const base=prob,odds=m=>m?.grade==='perfect'?1:clamp(base-(m?.grade==='bad'?.3:0),.05,.97);
  const u=Math.random(),rnd=[Math.random(),Math.random(),Math.random(),Math.random()],make=u<odds(mark),s=S.attack[sh.team];let i=0;
  releaseBall(sh,'shot');ball.rimTouched=false;ball.missed=false;ball.netV=2.4;
  ball.shot={team:sh.team,shooter:sh,three:false,t:0,tried:new Set(),kind:'ft',make};
  shootFlight(ball.pos,s,'ft',make,mark,false,()=>rnd[i++] ?? Math.random());
  if(held)ball.shot.late={p:sh,q,u,s,rnd,rvs:false,kind:'ft',t:q.t,prob:odds};
  S.stats[sh.team].fta++;sh.st.fta++;
  const last = ft.k >= ft.n - 1; if (last && !ft.keep) { S.phase = 'live'; S.ft = null; for (const p of players) p.ftSpot = null; sh.noGrabT = 0.8; } else { ft.stage = 'flight'; ft.t = 0; }
}
