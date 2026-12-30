// ================= 死球時的球 =================
// 誰拿著就丟給裁判；沒人拿就近的人撿起來再丟；裁判拿到後走到發球點，遞給發球的人。球一路都有人經手，不會自己飛、也不會憑空換地方
const rbFree = r => r.A && !r.hidden;
const rbIn = () => Math.abs(ball.pos.x) < HX + 2.3 && Math.abs(ball.pos.z) < HZ + 1.5;   // 球還在搆得到的地方（沒飛進觀眾席、記錄台）
function rbStart(next) {
  S.rb = null; if (!next || next === 'end' || next.live || S.mode === 'three' || S.mode === 'dunk' || S.mode === 'practice' || S.mode === 'tutorial') return; let best = null;
  if (next.ft) {
    // The first dead ball can arrive before the tip crew rotates.
    // This explicit lead assignment supersedes that pending rotation.
    S.refTip=false;
    const tm = next.shooter ? next.shooter.team : S.ft ? S.ft.team : S.poss, fs = S.attack[tm] || 1; let bd = 1e9; for (const r of refs) { if (!rbFree(r) || r.role === 2) continue; const d = hyp(r.pos.x - fs * (HX - 0.75), r.pos.z - 0.7); if (d < bd) { bd = d; best = r; } } if (best && best.role !== 1) { for (const o of refs) if (o.role === 1) o.role = 0; best.role = 1; } S.refS = fs; } else { let bd = 1e9; for (const r of refs) { if (!rbFree(r)) continue; const d = hyp(r.pos.x - next.x, r.pos.z - next.z) + (r.sig ? 4 : 0) + (r.argue ? 6 : 0); if (d < bd) { bd = d; best = r; } } }
  if (best) S.rb = { r: best, st: ball.holder ? 'hold' : 'loose', t: 0, T: 0, n: 0, ft: !!next.ft, from: V3(), f: null };
}
const rbHolding = p => S.rb && S.rb.st === 'hold' && ball.holder === p && !p.action, rbFetching = p => S.rb && S.rb.st === 'loose' && S.rb.f === p && !p.action;
// 站著等（面向裁判）或走過去撿球；回傳 true＝這一格由這裡管
function rbMove(p) {
  if(rbHolding(p)){
    steer(p,0,0,dirTo(p,S.rb.r.pos.x,S.rb.r.pos.z));
    p.A.setMode('hold');
    const an=p.A.an;
    if(S.rb.ft){
      an.pvOn=true;
      pivotObstacles(p,an);
    }
    return true;
  }
  if (rbFetching(p)) { const B = ballAt(0.25, _rbv), d = hyp(B.x - p.pos.x, B.z - p.pos.z); if (d > 0.5) walkTo(p, B.x, B.z, d > 2.5 ? 4.2 : 3.0, dirTo(p, B.x, B.z), true); else steer(p, 0, 0, dirTo(p, B.x, B.z)); p.A.setMode('free'); return true; } return false;
}
const _rbv = V3();
function rbTake(p) { ball.state = 'held'; ball.holder = p; ball.lastTeam = p.team; ball.shot = null; ball.vel.set(0, 0, 0); p.drib = false; p.usedDrib = true; p.A.take(ball.pos.x, ball.pos.y, ball.pos.z, p.act && p.act.c.b != null ? 'act' : 'hold'); sfx.catch(0.4); S.rb.st = 'hold'; S.rb.t = 0.15; S.rb.f = null; }
// 把球丟給裁判：站著的傳球動作，出手那一格球才離手
// Return a missed free throw to the official with a planted chest
// pass. Read the release from the completed grip, after collision and
// arm solves, just like a pass during a possession.
function returnFreeThrow(h,R){
  const r=R.r,a=h.A,[clip,from,az,rate]=delivery.passC,trim=az*D2R;
  R.st='pass';R.t=0;R.h=h;
  if(h.drib)pickUp(h);
  function send(){
    if(S.rb!==R || R.st!=='pass' || ball.holder!==h)return;
    const to=chest(r);
    rbFly(to,8.2);
    const x=(to.x-R.from.x)/R.T,y=(to.y-R.from.y+4*R.arc)/R.T,z=(to.z-R.from.z)/R.T;
    a.path=null;
    stroke.angle=Math.atan2(x,z);stroke.sent=true;stroke.age=0;
    stroke.release(a,{x,y,z});
  }
  const tgt={yaw:dirTo(h,r.pos.x,r.pos.z)-trim};
  const motion=act(h,'pass',clip,{from,key:'rel',tgt,gain:1.8,rate:rate*.92,
    on:k=>{if(k==='rel')motion.deliver=send}});
  motion.to=motion.ev.rel+9;
  // Start the push with the grip at the end of the pivot. Otherwise
  // the pass clip can swing a palm through the ball in a single tick.
  motion.returnGrip=new Float32Array(6);
  for(let h=0;h<2;h++)a.palm(h,motion.returnGrip,h*3);
  motion.lobPoint=chest(r);
  const stroke=motion.stroke=new PassStroke(h,r,'passC',-1,motion,from,trim);
  motion.az=()=>{motion.lobPoint=chest(r);return stroke.aim()};
  a.bl.m='path';a.bl.src='p';a.bl.ox=a.bl.oy=a.bl.oz=0;
  a.path=(dt,q)=>stroke.carry(dt,q);
}
function rbToss(h) {
  // The whistle starts the return before the scoreboard switches
  // from dead ball to the free throw. Keep one stroke across the cut.
  if(S.rb.ft)return returnFreeThrow(h,S.rb);
  const R = S.rb, r = R.r, [clip, from, az, prt] = shortDeliveries[h.num % 3], yaw = () => dirTo(h, r.pos.x, r.pos.z) - az * D2R; R.st = 'pass'; R.t = 0; R.h = h; if (h.drib) pickUp(h);
  const A = act(h, 'pass', clip, { from, key: 'rel', tgt: { yaw: yaw() }, gain: 1.8, rate: prt * 0.92, on: k => { if (k === 'rel' && S.rb === R && ball.holder === h) rbFly(chest(r), 8.2); } }); A.az = yaw; A.to = A.ev.rel + 9;
}
function rbFly(to, spd) { const R = S.rb, h = ball.holder; if (h) { const b = h.A.bl; ball.pos.set(b.x, b.y, b.z); h.A.drop(); h.drib = h.usedDrib = false; h.noGrabT = 0.6; } ball.holder = null; ball.state = 'dead'; ball.vel.set(0, 0, 0); R.from.copy(ball.pos); R.st = 'air'; R.t = 0; R.T = clamp(R.from.distanceTo(to) / spd, 0.32, 1.0); R.arc = 0.10 + R.T * R.T * 0.9; }
// 接球的人：球快到的時候兩手伸出去迎
function rbHands(p, u, from=S.rb.from) { const A = p.A, c = chest(p), w = smooth(0.35, 0.8, u), dx = from.x - c.x, dz = from.z - c.z, l = hyp(dx, dz) || 1, sx = dz / l, sz = -dx / l, s = Math.sin(p.facing), k = Math.cos(p.facing), g = sx * k - sz * s > 0 ? 1 : -1; const one = q => ({ x: c.x + sx * q * BALL_R, y: c.y, z: c.z + sz * q * BALL_R, w, hl: 0.03, n: [-sx * q, 0.1, -sz * q] }); return [one(g), one(-g)]; }
// 每一格的進度。回傳 true＝球已經在裁判手上
function rbTick(dt) {
  const R = S.rb; if (!R) return false; const r = R.r, ib = S.phase === 'inbound' ? S.ib : null; R.t += dt; R.all = (R.all || 0) + dt; if (!rbFree(r)) { S.rb = null; return false; }
  if (R.st === 'hold') { const h = ball.holder; if (!h || downed(h)) { if (h) releaseBall(h, 'dead'); R.st = 'loose'; R.t = 0; return false; } const busy = r.sig || r.argue; if (R.t > 0.45 && !h.action && !h.A.an.act && !airborne(h) && (Math.abs(wrap(dirTo(h, r.pos.x, r.pos.z) - h.facing)) < 0.8 && !busy || R.t > 2.0)) rbToss(h); }
  else if (R.st === 'loose') {
    // Finish the actual pickup. A rolling free throw can still be
    // under the fingertips when the unclaimed-ball timeout expires.
    const taking=R.ft && R.f?.action==='pickup';
    if(!rbIn() || R.t>(taking?4.6:3.2))return rbLost(dt);
    if (R.f && R.f.action && R.f.action !== 'pickup' && (R.busy = (R.busy || 0) + dt) > 0.5) { R.f = null; R.busy = 0; }   // 去撿球的人正在做別的事（比手勢、慶祝…）：換別人去
    if (!R.f || downed(R.f)) { const B = ballAt(0.4, _rbv); let bd = 1e9; R.f = null; for (const p of players) { if (downed(p) || p.action === 'fall' || p.pairing) continue; const d = hyp(p.pos.x - B.x, p.pos.z - B.z) + (isUser(p) ? 0.8 : 0) + (p.action ? 3 : 0); if (d < bd) { bd = d; R.f = p; } } if (!R.f || bd > 8) return rbLost(dt); }
    const f = R.f, d = hyp(f.pos.x - ball.pos.x, f.pos.z - ball.pos.z); if (f.action === 'pickup' && f.act) { if (f.A.an.f >= f.act.ev.grab - 0.3) rbTake(f); } else if (!f.action && d < 0.85 && ball.pos.y > 0.55 && ball.pos.y < 1.8 && handsOn(f, R.nb = (R.nb || 0) + dt)) rbTake(f); else if (!f.action && d < 1.5 && ball.pos.y < 1.3 && R.t > 0.2) startPickup(f, true);
  } else if (R.st === 'pass') { if (ball.holder !== R.h || R.t > 1.6 || R.h.action !== 'pass') rbFly(chest(r), 8.2); }
  else if (R.st === 'air' || R.st === 'give') {
    const give = R.st === 'give', q = give ? ib && ib.thrower : r; if (!q) { S.rb = null; return false; } const u = Math.min(1, R.t / R.T), c = chest(q); ball.vel.set(0, 0, 0); ball.pos.set(lerp(R.from.x, c.x, u), lerp(R.from.y, c.y, u) + 4 * R.arc * u * (1 - u), lerp(R.from.z, c.z, u)); const H = rbHands(q, u); if (give) q.xreach = H; else { r.A.reach[0] = H[0]; r.A.reach[1] = H[1]; }
    if(R.ft && u<1){
      ball.vel.set((c.x-R.from.x)/R.T,(c.y-R.from.y+4*R.arc*(1-2*u))/R.T,
                   (c.z-R.from.z)/R.T);
    }
    if (u >= 1) { sfx.catch(0.45); if (give) { q.xreach = null; S.rb = null; ibTake(q); return false; } r.A.take(ball.pos.x, ball.pos.y, ball.pos.z, 'hold'); r.A.reach[0] = r.A.reach[1] = null; R.st = 'ref'; R.t = 0; }
  } else if (R.st === 'ref') {
    const b = r.A.bl; ball.vel.set(0, 0, 0); if (!b.on) r.A.take(ball.pos.x, ball.pos.y, ball.pos.z, 'hold'); ball.pos.set(b.x, b.y, b.z); if (ib && ib.step === 'ref') { const th = ib.thrower, a = hyp(th.pos.x - ib.spot.x, th.pos.z - ib.spot.z), d = hyp(th.pos.x - r.pos.x, th.pos.z - r.pos.z); if (R.t > 0.25 && !th.action && (a < 0.7 && d < 2.6 || a < 0.9 && d < 8 && ib.t > 1.5 || a < 1.8 && ib.t > 3.0 || ib.t > 4.2)) { const O = r.A.an.overlay('ps1', { from: 2, rate: 1.0, arms: true, inT: 0.12, outT: 0.25, to: evFrame('ps1', 'rel') + 6, on: k => { if (k === 'rel' && S.rb === R && R.st === 'ref') rbGive(th); } }); if (O) r.A.bl.m = 'ov'; R.t = -9; R.gv = 0.6; } if (R.gv != null && (R.gv -= dt) < 0) rbGive(th); } return true;
  } return false;
}
function rbGive(th) { const R = S.rb, r = R.r, b = r.A.bl; ball.pos.set(b.x, b.y, b.z); r.A.drop(); R.from.copy(ball.pos); R.st = 'give'; R.t = 0; R.T = clamp(ball.pos.distanceTo(chest(th)) / 6.5, 0.26, 0.8); R.arc = 0.05 + R.T * R.T * 0.6; }
// 球飛進觀眾席：鏡頭先帶到球員或教練的表情，切回來時裁判已經拿到球
function rbLost(dt) {
  const R = S.rb, r = R.r, done = () => { ball.vel.set(0, 0, 0); ball.state = 'dead'; ball.holder = null; const c = chest(r); ball.pos.copy(c); r.A.take(c.x, c.y, c.z, 'hold'); R.st = 'ref'; R.t = 0; return true; };
  if (CU.p) { R.cu = true; if (CU.t > 0.12) return done(); return false; } R.w = (R.w || 0) + dt; if (S.phase === 'dead') S.timer = Math.max(S.timer, 0.4); if (!R.ask) { R.ask = true; CU.q.length = 0; closeup(pick([coaches[S.poss < 0 ? 0 : 1 - S.poss], ...teams[S.poss < 0 ? 0 : 1 - S.poss]].filter(p => p && p.A)), 1.5, 0.25); } if (R.w > 1.6) return done(); return false;
}
// 發界外球時，遞球的裁判站在發球的人旁邊（同一條線外）
function rbSpot(r) { const R = S.rb; if (!R || R.r !== r || R.ft || S.phase !== 'inbound' && S.phase !== 'dead') return null; const n = S.phase === 'inbound' && S.ib ? S.ib.spot : S.next && S.next.x != null ? S.next : null; if (!n) return null; if (Math.abs(n.z) > HZ) { const s = Math.abs(n.x) > 1.5 ? -Math.sign(n.x) : r.pos.x < n.x ? -1 : 1; return [n.x + s * 1.35, n.z + Math.sign(n.z) * 0.05]; } const s = Math.abs(n.z) > 3 ? -Math.sign(n.z) : r.pos.z < n.z ? -1 : 1; return [n.x, n.z + s * 1.35]; }
// 節次開始、暫停回來：裁判本來就拿著球，走到發球點遞給球員
function rbReady(n, cut) { rbStart(n); const R = S.rb; if (!R) return false; const r = R.r; if (ball.holder) releaseBall(ball.holder, 'dead'); if (cut) { const q = Math.abs(n.z) > HZ ? [n.x - (Math.sign(n.x) || 1) * 1.35, n.z] : [n.x, n.z - (Math.sign(n.z) || 1) * 1.35]; r.A.an.place(q[0], q[1], Math.atan2(-q[0], -q[1])); r.pos.x = q[0]; r.pos.z = q[1]; r.facing = Math.atan2(-q[0], -q[1]); r.A.update(0.016); CAM.cut = true; S.refCut = true; const want = Math.abs(n.z) > HZ ? n.z < 0 ? 0 : 2 : 1, o = refs.find(q => q.role === want); if (o && o !== r) { o.role = r.role; r.role = want; } }   /* 遞球的裁判負責他站的那條線，遞完就在原地執法，不會橫越球場。裁判剛換位置：先算一次姿勢，球才會在他手上（鏡頭跟著球切過去，不會先停在中場再掃過來） */ const c = chest(r); ball.state = 'dead'; ball.holder = null; ball.vel.set(0, 0, 0); ball.pos.copy(c); if (r.sig) r.sig = null; if (r.amb) amb(r, null); r.A.take(c.x, c.y, c.z, 'hold'); R.st = 'ref'; R.t = 0; return true; }
// 罰完球改成發界外球：換成離發球點近的裁判接手（球已經在裁判手上就由他自己走過去）
function rbShift(n) { const R = S.rb; R.ft = false; if (R.st !== 'hold' && R.st !== 'loose') return; let bd = 1e9; for (const r of refs) { if (!rbFree(r)) continue; const d = hyp(r.pos.x - n.x, r.pos.z - n.z); if (d < bd) { bd = d; R.r = r; } } }
