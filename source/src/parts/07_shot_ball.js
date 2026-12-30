
// ================= 出手與球物理 =================
function notifyShot(shooter) { const near = nearestOpp(shooter)[0]; if (S.phase === 'live' && (shooter.action === 'layup' || shooter.action === 'dunk' || shooter.shotKind === 'hook')) pbpShotUp(shooter);   // 跳投要等真的離地才報（可能是假動作），在 jumpShot 裡
  // 上籃或灌籃：起步時人還在三四公尺外，原本只通知他身邊 2.6 公尺內的防守者（而且只有離他最近的那個比較會跳，通常是被甩在身後的人），
  // 站在籃下的人就看著他放進去。找一個擋得到的人：比出手的人靠近籃框、離「他和籃框之間、框前 0.9 公尺」那一點最近（3.4 公尺內）、不是玩家操作的。
  // 這段時間他跑到那一點（defenseSpot 的 rimT），出手的人到的時候起跳封
  if (shooter.action === 'layup' || shooter.action === 'dunk') { const bx = basketX(shooter.team), A = shooter.act, rel = A ? secTo(A, A.ev.rel ? 'rel' : 'apex') : 0.5, sx = shooter.pos.x - bx, sz = shooter.pos.z, sl = hyp(sx, sz) || 1, mx = bx + sx / sl * Math.min(0.9, sl * 0.5), mz = sz / sl * Math.min(0.9, sl * 0.5); let rp = null, rd = 3.4;
    for (const q of opp(shooter)) { if (isUser(q) || !canAct(q) || downed(q) || (hyp(q.pos.x - bx, q.pos.z) > sl + 0.2 && sl > 1.6)) continue; const r = hyp(q.pos.x - mx, q.pos.z - mz); if (r < rd) { rd = r; rp = q; } }   // 出手的人已經在框下（接到就放）：不限「比他靠近籃框」，附近的人都算
    if (rp) { rp.rimT = rel + 0.25; rp.contestT = Math.max(0.03, rel - 0.40 + rand(0.0, 0.14) * D().react); rp.contestOf = shooter; } }
  for (const q of opp(shooter)) { if (q.rimT > 0 && q.contestOf === shooter) continue; if (isUser(q)) continue; const d = hyp(q.pos.x - shooter.pos.x, q.pos.z - shooter.pos.z); if (d < 2.6) { const A = shooter.act, rel = A ? secTo(A, A.ev.rel ? 'rel' : 'apex') : 0.5; q.contestT = Math.max(0.03, rel - 0.42 + rand(0.0, 0.16) * D().react); q.contestOf = shooter; if (q === near && shooter.action === 'shoot') q.upAt = S.gameT + rand(0.09, 0.2) * (1 - 0.45 * lineD(q.team)) * D().react / clamp(q.def, 0.85, 1.3) * (1 - 0.5 * scHot(scoutRead(shooter), shooter.pos.x, shooter.pos.z, shooter.team)); } else if (q === near && d < 4.6 + 0.9 * lineD(q.team) && canAct(q)) { q.closeT = 0.9; q.contestT = 0.12; q.contestOf = shooter; if (shooter.action === 'shoot') q.upAt = S.gameT + 0.05; } /* 離比較遠：衝過去、手舉高 */ } }
function meterFlash(kind) { if (LINK.host && LINK.inSeat) { linkSend({ k: 'meter', v: kind }, LINK.inSeat); return; } S.meterHold = 0.55; if (kind === 'perfect') { sfx.perfect(); buzz(35); if (S.phase !== 'live' && S.phase !== 'ft') cast(['perfect'], { pri: 4, ttl: 0.2, pr: 0.45, cd: 6 }); } else buzz(12); const m = $('meter'); m.dataset.r = kind; m.classList.add('flash'); clearTimeout(meterFlash.t); meterFlash.t = setTimeout(() => m.classList.remove('flash'), 550); }
// 凍結亮條與計算放手誤差時使用同一個時間點。
function releaseReading(q){
  const mark=timing(q);
  setMeter(mark.fill);
  meterFlash(mark.grade);
  return mark;
}
// The hand is the only launch point. A blocked or deflected attempt can
// still change the outcome after release. Only a downward crossing scores.
function shootFlight(from,s,kind,make,mark,reverse=false){
  const shot=ball.shot;
  shot.flight=newFlight();
  shot.mark=mark;
  const planned=planShot(from,s,kind,make,mark,Math.random,reverse);
  if(planned)ball.vel.copy(planned);
  else {
    const target=V3(s*BASKET_X,RIM_H,0);
    if(!make)target.z+=from.z>0 ? .26 : -.26;
    ball.vel.copy(launch(from,target,kind==='jump' ? 1.5 : .52));
  }
  ball.prevY=from.y;
}
// 出手後手臂停在高處、手腕下壓，看著球到籃框才放下
// 出手後手舉著看球：手臂照片段裡「舉著、慢慢放鬆一點」的那一段播（不是完全定格），球碰到籃框或時間到就放下
function followThrough(p) { const A = p.A.an.act; if (!A || A.ev.rel == null) return; const f = A.ev.rel - A.c.s + 4, j = A.c.j, max = Math.min(j?.fh||1.25, .56+.095*Math.sin(p.A.an.handSeed||0)), to = Math.max(f + 2.4, Math.min(j && j.ft != null ? j.ft : f + 2.4, A.c.e - A.c.s - 2)); p.follow = { clip: A.name, mir: A.mir, at: A.ev.rel + 4, f, to, rate: clamp((to - f) / (30 * max), 0.05, 0.6), t: 0, O: null, max }; }
function updateFollow(p, dt) {
  const F = p.follow, an = p.A.an;
  if (!F.O) {
    if (an.act && an.f < F.at) return;
    if (an.ov || (p.action && !['shoot', 'ftshoot'].includes(p.action))) { p.follow = null; return; }
    // Only the shooting arm holds its finish at the line. The guide
    // arm falls away on the original clip's clock from shoulder to hand.
    const skip = an.act?.freeThrow ? (F.mir
      ? [BN.RShoulder, BN.RArm, BN.RForeArm, BN.RHand]
      : [BN.LShoulder, BN.LArm, BN.LForeArm, BN.LHand]) : undefined;
    F.O = an.overlay(F.clip, { from: F.f, to: F.to, rate: F.rate, mir: F.mir, arms: true, skip, inT: 0.1, outT: 0.23 });
    return;
  }
  F.t += dt; if (an.ov !== F.O) { p.follow = null; return; } if ((ball.state !== 'shot' && F.t > Math.min(0.3, F.max)) || (ball.missed && F.t > 0.45) || F.t > F.max || speedOf(p) > 1.4 || hyp(an.goal.vx, an.goal.vz) > 1.8 || (p.action && !['shoot', 'ftshoot'].includes(p.action))) { F.O.out = true; p.follow = null; }   // 一開始跑（搶籃板、回防）手就放下，不會舉著手邊走
}
// 放手完美：真的空檔幾乎必進；被貼住、手在臉上時只是比原本準一些，不會變成必進。
// base 是照距離、能力、防守算出來的命中率，cd 是防守距離（沒跳、沒舉手的人會算遠一點，見 contest）
function perfectProb(base, cd, d) {
  const top = d <= 8.6 ? 1 : .97 * clamp(1 - (d - 8.6) * .16, .05, .9);
  return base + Math.max(0, top - base) * lerp(.2, 1, smooth(.7, 2.5, cd));
}
function releaseShot(p) {
  if (p.outTo) { const q = p.outTo; p.outTo = null; if (canAct(q) && !downed(q)) { p.released = true; p.sh = null; setMeter(0); p.passTo = q; p.passSpd = 13; p.passKind = 'high'; if (isUser(p)) { scNote(p, 'act', 'p', .95); scNote(p, 'to', q.num, .94); } throwPass(p); return; } }   // 跳起來以後改傳球（switchKey）
  p.released = true; if (p.shotKind === 'jump') followThrough(p); const kind = p.shotKind, bx = basketX(p.team), s = S.attack[p.team], b = p.A.bl, from = V3(b.x, b.y, b.z), d = hyp(p.pos.x - bx, p.pos.z), three = kind === 'jump' && isThreeSpot(p.shotX ?? p.pos.x, p.shotZ ?? p.pos.z, p.team), [nd, cd] = contest(p), user = isUser(p), q = p.sh;
  let prob = shotProb(p, d, kind === 'hook' ? cd * 1.6 : cd, three, kind); p.shotGrade = null; p.timingErr = 0;
  let mark=null;const base=prob;
  if(kind==='jump'){
    if(user && q && q.tap){p.shotGrade=null}
    else if(user && q){
      mark=releaseReading(q);
      p.timingErr=mark.err;p.shotGrade=mark.grade;
      if(mark.grade==='perfect'){
        tutEv('perfect');
        prob=perfectProb(prob,cd,d);
      }else if(mark.grade==='good')prob+=.05;
      else prob*=.45;
    }
    else prob += (D().ai - 1) * 0.6 * (1 - openness(cd)) + rand(-0.03, 0.03);   // 難度主要影響有人防守的球；空檔不管哪個難度都該常進
    if (p.fade) prob += cd < 1.4 ? 0.06 : -0.04;
  } else if (p.team === 1) prob += (D().ai - 1) * 0.4 * (1 - openness(cd));
  let fouled = false; const inside = kind === 'layup' || kind === 'dunk';   // 籃下衝撞、打手的機會比外線大得多
  if (nd && !p.fade && cd < (inside ? 1.1 : 0.85) && (airborne(nd) || nd.action === 'contest' || nd.action === 'steal' || nd.action === 'block')) { const fc = (inside ? 0.33 : 0.2) * (cd < 0.6 ? 1.3 : 1); if (Math.random() < fc) { fouled = true; prob -= 0.12; } }
  prob = clamp(prob, 0.02, p.shotGrade === 'perfect' ? 1 : kind === 'dunk' ? 0.99 : 0.96); let make = Math.random() < prob; if (kind === 'dunk' && p.dunk && p.dunk.mk != null) make = p.dunk.mk; if (p.forceMake != null) { make = p.forceMake; p.forceMake = null; }
  if (user) { if (kind === 'jump') { scShot(p, p.shotX ?? p.pos.x, p.shotZ ?? p.pos.z, three); } if (p.fakes && S.gameT - (p.fakeT || -9) < 2) scNote(p, 'fk', 'r', 0.95); else scNote(p, 'fk', 'r', 0.93); }
  if (globalThis.CAL) calRelease(p, cd, prob, three, kind);
  if (globalThis.CAL && p.est && kind === 'jump') { globalThis.CAL.push({ ...p.est, cdR: cd, pr: prob }); p.est = null; }
  (window.__shots = window.__shots || []).push({ k: kind, d: +d.toFixed(1), cd: +cd.toFixed(1), p: +prob.toFixed(2), b: +base.toFixed(3), make, team: p.team, res: null, role: p.role, three, sc: +S.shotClock.toFixed(0), bk: S.co && S.co.used[p.team] || '', y: +from.y.toFixed(2), h: +hyp(from.x - bx, from.z).toFixed(2), c: p.act ? p.act.c.n : '' }); ball.shotRec = window.__shots[window.__shots.length - 1];
  if(mark)ball.shotRec.timing=mark.offset;
  S.stats[p.team].fga++; p.st.fga++; if (three) { S.stats[p.team].tpa++; p.st.tpa++; } ball.hRec = { team: p.team, num: p.num, dep: HX - p.pos.x * s, v: p.pos.z * s, three, made: false }; (S.shots = S.shots || []).push(ball.hRec);
  releaseBall(p, 'shot'); ball.rimTouched = false; ball.missed = false; ball.shot = { team: p.team, shooter: p, three, t: 0, tried: new Set(), kind, make, cd, lateRelease: S.clock < 1.2, buzzer: false, glow: user && p.shotGrade === 'perfect' }; for (const o of players) o.keyT = 0; p.noGrabT = 0.5; ball.netV = kind === 'dunk' ? 5 : 2.4;
  if (kind === 'dunk') {
    const toShooter=V3(from.x-bx,0,from.z);
    if(toShooter.length()<.05)toShooter.set(-s,0,0);
    toShooter.normalize();
    ball.pos.set(bx + clamp(from.x - bx, -0.1, 0.1), Math.max(from.y, RIM_H + (make ? 0.02 : 0.06)), clamp(from.z, -0.1, 0.1)); ball.vel.set((bx - ball.pos.x) * (make ? 8 : 3), make ? -7 : 2.4, -ball.pos.z * (make ? 8 : 3)); if (!make) ball.vel.addScaledVector(toShooter, 2.6); ball.prevY = ball.pos.y;
    heatNote(kind === 'jump' && d > 4.8 ? p : null, make, three); let blk = null; if (!make) { ball.missed = true; let bd = 0.5; for (const q of opp(p)) { if (!airborne(q)) continue; const dH = topHand(q).distanceTo(from); if (dH < bd) { bd = dH; blk = q; } } }
    if (blk) { const away = V3(from.x - bx, 0, from.z); if (away.length() < 0.05) away.copy(toShooter); away.normalize(); ball.pos.copy(from); ball.vel.set(away.x * rand(3, 5) + rand(-1.5, 1.5), rand(0.4, 2.2), away.z * rand(3, 5) + rand(-1.5, 1.5)); ball.prevY = ball.pos.y; ball.state = 'loose'; ball.lastTeam = blk.team; S.stats[blk.team].blk++; blk.st.blk++; if (ball.shotRec) ball.shotRec.res = 'blk'; pbpBlock(blk); sfx.block(blk.pos,camera); if (blk.team === 0) buzz(40); p.oopGo = false; S.shake = 0.3; }
    else { pbpDunk(p, make, p.oopGo); p.oopGo = false; if (make) { sfx.slam(1,ball.pos,camera); sfx.cheer(1); } else { sfx.rim(1,ball.pos,camera); } stage.cheer(make ? 1 : 0.3); rimFlex[bx > 0 ? 1 : 0] = 0.5; S.slowmo = AUTO || !make || CIN.p===p ? 0 : 0.35; S.shake = 0.35; if (make) startHang(p); }
  } else if(ball.state==='shot'){
    shootFlight(from,s,kind==='layup' && p.floater?'floater':kind,make,mark,!!p.act?.c.j?.rvs);
  }
  if (fouled) callFoul(nd, p, 'shoot', three ? 3 : 2);
}
const rimFlex=[0,0],looseContact=newFlight();
function collideRims(){
  const p=ball.pos,v=ball.vel;
  if(Math.abs(p.x)<BASKET_X-1.3)return;
  const s=p.x<0?-1:1,cx=s*BASKET_X;
  const live=ball.state==='shot',shot=live && ball.shot;
  // Practice keeps the scored ball in play. Still resolve collisions
  // under the rim, but don't add them to a completed shot's history.
  const f=shot?.flight && !shot.finish ? shot.flight : looseContact;
  hoopImpact(p,v,s,f,shot?.kind==='dunk' && !ball.missed && v.y< -3);
  if(f.rimSpeed){
    if(ball.rimT<=0){
      sfx.rim(clamp(f.rimSpeed/4,.2,1),p,camera);ball.rimT=.12;
      rimFlex[s>0?1:0]=Math.max(rimFlex[s>0?1:0],.16);
    }else if(ball.rimT<.08 && f.rimSpeed>.35){
      sfx.rim(clamp(f.rimSpeed/4,.2,1),p,camera,true);
    }
    ball.rimTouched=true;
    if(live && !shot?.flight)ball.missed=true;
  }
  if(f.boardSpeed && ball.boardT<=0){
    sfx.board(clamp(f.boardSpeed/5,.2,1),p,camera);ball.boardT=.12;
  }
  const dx=p.x-cx,near=dx*dx+p.z*p.z<RIM_R*RIM_R;
  // A rim touch is not a miss. Wait until the ball falls outside the
  // cylinder or rebounds away, keeping the camera on a rolling shot.
  if(shot?.flight && !shot.finish && !near && v.y<0 && (p.y<RIM_H-.03 ||
    (f.rims && dx*dx+p.z*p.z>.25 && dx*v.x+p.z*v.z>0)))ball.missed=true;
  if(near && p.y<RIM_H-.05 && p.y>RIM_H-.5){
    const nv=-(ball.netV||2.4),ratio=shot?.flight ? .5 : 1;
    if(v.y<nv)v.y+=(nv-v.y)*(ratio===1 ? .3 : 1-Math.sqrt(.7));
    const drag=ratio===1 ? .9 : Math.sqrt(.9);
    v.x=v.x*drag-dx*.15*ratio;v.z=v.z*drag-p.z*.15*ratio;
  }
}
// 沒人拿的球（進球後掉下來、被拍掉、滾在地上）碰到人會彈開，不會從身體裡穿過去。手臂不算（手是去拿球的）；正在撿球、搶籃板的人不算。身體是軟的：彈得不遠；死球（進球後、哨聲後）更不會亂滾
const _bb = [0, 0, 0], BSEG = [...LEGS_, ...TORSO_];
function collideBodies() {
  const b = ball.pos; if (b.y > 2.95) return; const L = S.phase === 'practice' || S.phase === 'contest3' || S.phase === 'contestD' ? players : players.concat(refs);
  for (const p of L) { const A = p.A; if (!A || p.hidden) continue; const dx = b.x - p.pos.x, dz = b.z - p.pos.z; if (dx * dx + dz * dz > 1.7) continue; if (p.action === 'pickup' || p.action === 'rebound' || p.action === 'dive' || p.action === 'save' || p.action === 'steal' || p.action === 'block' || (p === ball.lastH && ball.freeT < 0.12)) continue;
    _bb[0] = b.x; _bb[1] = b.y; _bb[2] = b.z; if (pushOut(A.S, A.body, _bb, BALL_R, BSEG, false, 2) < 0.003) continue; let nx = _bb[0] - b.x, ny = _bb[1] - b.y, nz = _bb[2] - b.z; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; b.set(_bb[0], _bb[1], _bb[2]);
    const ux = p.vel.x, uz = p.vel.z, vx = ball.vel.x - ux, vy = ball.vel.y, vz = ball.vel.z - uz, vn = vx * nx + vy * ny + vz * nz; if (vn >= 0) continue; const dead = ball.state === 'dead', j = -(dead ? 1.14 : 1.3) * vn, tf = dead ? 0.7 : 0.86; ball.vel.set(ux + (vx + j * nx) * tf, vy + j * ny, uz + (vz + j * nz) * tf); if (dead) { const m = hyp(ball.vel.x, ball.vel.z); if (m > 1.3) { ball.vel.x *= 1.3 / m; ball.vel.z *= 1.3 / m; } }   // 進球後掉下來的球被路過的人碰到只會慢慢彈開；原本會帶著那個人跑步的速度飛出去，發球的人要追七八公尺才撿得到
    if (vn < -2.2 && ball.rimT < -0.2) { sfx.bounce(clamp(-vn / 14, 0.05, 0.3),b,camera); ball.rimT = 0; } }
}
import {meetPass} from './receive.js';
function stepBall(dt) {
  ball.rimT -= dt; ball.boardT -= dt;
  if (ball.state === 'held') { ball.lastH = ball.holder; ball.freeT = 0; const b = ball.holder.A.bl; ball.pos.set(b.x, b.y, b.z); ball.vel.set(b.vx || 0, b.vy || 0, b.vz || 0); if (ball.holder.pathRel) { ball.holder.pathRel = false; if (!ball.holder.released) releaseShot(ball.holder); } return; }
  if (ball.state === 'toss' && ball.pos.y < 1.75 && ball.vel.y <= 0) { ball.vel.set(0, 0, 0); return; }
  // Practice retains the shot for its shot chart even after a make. Once the
  // pilot clears the rim, the returning ball must still hit his swinging body.
  const madePilotDunk = S.phase === 'practice' && ball.state === 'shot' &&
    ball.shot?.kind === 'dunk' && S.pr.counted === ball.shot && ball.shot.shooter?.A?.body.c.build?.parts;
  ball.freeT = (ball.freeT || 0) + dt;
  const flight=ball.state==='shot' && ball.shot?.flight;
  let n=4,h=dt/n;
  const guide = ball.state === 'pass' && ball.pass?.lob && ball.pass.to;
  if (guide && guide.dunk?.guiding) {
    // 指尖已開始承重，不再疊加一格自由飛行。保留真實速度供攔截與鬆球。
    const b = guide.A.bl;
    if (guide.oop && guide.act && b.on && guide.dunk.padContact) {
      ball.prevY = ball.pos.y;
      ball.vel.set(b.x - ball.pos.x, b.y - ball.pos.y, b.z - ball.pos.z).divideScalar(Math.max(dt, 1e-5));
      ball.pos.set(b.x, b.y, b.z);
      n = 0;
    } else {
      cancelLobGrip(guide);
      ball.state = 'loose';
    }
  }
  if(flight){
    flight.remainder+=dt;
    n=Math.floor(flight.remainder/SHOT_STEP+1e-9);
    h=SHOT_STEP;flight.remainder-=n*h;
  }
  const free = (madePilotDunk || ball.state === 'dead' || ball.state === 'loose') && (!S.rb || S.rb.st === 'loose') && !(S.pr && S.pr.ret);
  for (let i = 0; i < n; i++) {
    ball.prevY = ball.pos.y; ball.vel.y -= G * h; ball.pos.addScaledVector(ball.vel, h); collideRims(); if (free && !window.NOBB) collideBodies();
    const side=ball.pos.x<0?-1:1;
    if(through(ball.pos,ball.vel.y,ball.prevY,side)){
      if(flight && ball.shot && !ball.shot.finish){
        ball.shot.finish=shotFinish(flight);
        if(ball.shotRec && ball.shot && ball.shot.kind!=='ft')ball.shotRec.finish=ball.shot.finish;
      }
      // through() has verified a downward crossing inside this rim.
      // Live scoring clears the shot, practice and contests retain it.
      if(CIN.p && (S.phase==='live' || S.phase==='practice' && S.pr.counted!==ball.shot ||
         S.phase==='contestD' && S.cd.state==='air'))cineScored(ball.shot,side);
      scored(side);
    }
    if (ball.pos.y < BALL_R) { ball.pos.y = BALL_R; if (ball.vel.y < -0.6) { sfx.bounce(clamp(-ball.vel.y / 6, 0.1, 0.8),ball.pos,camera); ballSquash(-ball.vel.y, 0); } ball.vel.y = -ball.vel.y * 0.76; ball.vel.x *= 0.88; ball.vel.z *= 0.88; if (Math.abs(ball.vel.y) < 0.4) ball.vel.y = 0; if (ball.state === 'shot') { ball.missed = true; ball.state = 'loose'; } if (ball.state === 'pass') { if (ball.pass && ball.pass.bounce && !ball.pass.bounced) ball.pass.bounced = true; else ball.state = 'loose'; } if (S.phase === 'live' && (Math.abs(ball.pos.x) > HX || Math.abs(ball.pos.z) > HZ)) outOfBounds(ball.pos.x, ball.pos.z, ball.lastTeam); }
    if (ball.pos.y <= BALL_R + 0.001) { const f = Math.max(0, 1 - (ball.state === 'dead' ? 2.4 : 0.7) * h); ball.vel.x *= f; ball.vel.z *= f; }
    if (Math.abs(ball.pos.z) > HZ + 1.9 && ball.pos.y < 1.0) { ball.pos.z = Math.sign(ball.pos.z) * (HZ + 1.9); ball.vel.z *= -0.4; } if (Math.abs(ball.pos.x) > 18.5) { ball.pos.x = Math.sign(ball.pos.x) * 18.5; ball.vel.x *= -0.4; } if (Math.abs(ball.pos.z) > 10.8) { ball.pos.z = Math.sign(ball.pos.z) * 10.8; ball.vel.z *= -0.4; }
  }
  // 球停在籃框後緣、靠著籃板不動（框和板之間比球窄，球會架在上面；真的比賽偶爾也有）：那個高度沒人搆得到，底下的人會一直跳、一直抓不到。
  // 停超過零點三秒就讓它往旁邊滾下來（往場內、往球偏的那一側，帶一點往上，剛好越過框緣掉在框外）
  if ((ball.state === 'loose' || ball.state === 'shot') && ball.pos.y > RIM_H + 0.04 && ball.pos.y < RIM_H + 0.45 && ball.vel.lengthSq() < 0.16 && Math.abs(Math.abs(ball.pos.x) - BASKET_X) < RIM_R + 0.16 && Math.abs(ball.pos.z) < RIM_R + 0.16) {
    ball.sitT = (ball.sitT || 0) + dt;
    if (ball.sitT > 0.3) { const sx = Math.sign(ball.pos.x), sz = Math.abs(ball.pos.z) > 0.02 ? Math.sign(ball.pos.z) : (Math.random() < 0.5 ? -1 : 1); ball.vel.set(-sx * rand(0.6, 0.9), rand(0.6, 0.9), sz * rand(1.0, 1.3)); ball.sitT = 0; ball.sitN = (ball.sitN || 0) + 1; }
  } else ball.sitT = 0;
  if (ball.state==='shot' && ball.freeT<.21 && ball.shot && ball.shot.kind!=='dunk') {
    ball.shot.shooter?.A?.clearShot(ball.shot,ball.pos,dt);
  }
  if (ball.state === 'shot' && ball.shot && ball.shot.kind !== 'ft') {
    const sh = ball.shot; sh.t += dt;
    if (sh.kind !== 'dunk') for (const q of opp(sh.shooter)) { if (!airborne(q) || sh.tried.has(q)) continue; const hd = topHand(q), dH = hd.distanceTo(ball.pos);   // 灌籃的結果在出手前就定了：進的不能再被拍掉，沒進的在出手那一刻就判定是被蓋還是砸框
      if (sh.t > 0.3 && ball.vel.y < 0 && !ball.missed && !ball.rimTouched && ball.pos.y > RIM_H + 0.08 && dH < 0.3 && hyp(ball.pos.x - basketX(sh.team), ball.pos.z) < 1.6) { sh.tried.add(q); goaltend(sh, q); return; }
      if (sh.t < 0.4 && dH < 0.36) { sh.tried.add(q); if (Math.random() < 0.5 * q.blk * (sh.kind === 'dunk' ? 0.35 : sh.kind === 'layup' ? 0.7 : 1)) { const bx = basketX(sh.team), away = V3(ball.pos.x - bx, 0, ball.pos.z).normalize(); ball.vel.set(away.x * rand(3, 5) + rand(-2, 2), rand(0, 2.2), away.z * rand(3, 5) + rand(-2, 2)); ball.state = 'loose'; ball.missed = true; ball.lastTeam = q.team; S.stats[q.team].blk++; q.st.blk++; if (ball.shotRec) ball.shotRec.res = 'blk'; pbpBlock(q); sfx.block(q.pos,camera); if (q.team === 0) buzz(40); break; } } }
  }
  if (ball.state === 'pass') {
    const ps = ball.pass; ps.t += dt;
    if (globalThis.OLDCUT) { for (const q of opp(ps.from)) { // 傳球路線旁的防守者：球快經過身邊時伸手去撈；撈到的那一刻才算抄截，沒撈到就是揮空
      const w = q.lane;
      if (w && w.ps === ps) {
        w.tc -= dt;
        // A lane read starts a reach. A missed reach must not steal a lob or a low bounce.
        if (w.tc < -.1) q.lane = null;
        else if (w.ok && palmGap(q) < .05) {
          S.stats[q.team].stl++; q.st.stl++;
          S.stats[ps.from.team].tov++; ps.from.st.tov++;
          pbpSteal(q, true); sfx.oh(); giveBall(q, 'steal'); return;
        }
        continue;
      }
      if (ps.tried.has(q)) continue; const rx = ball.pos.x - q.pos.x, rz = ball.pos.z - q.pos.z, vx = ball.vel.x - q.vel.x, vz = ball.vel.z - q.vel.z, tc = clamp(-(rx * vx + rz * vz) / (vx * vx + vz * vz + 1e-3), 0, 9); if (tc > 0.24 || hyp(rx, rz) > 4) continue;
      const dc = hyp(rx + vx * tc, rz + vz * tc), y = ball.pos.y + ball.vel.y * tc - 4.9 * tc * tc; if (dc > 0.8 || y > q.reach + 0.1 + q.jy) continue; ps.tried.add(q); if (tc === 0 && dc > 0.6) continue; q.lane = { ps, tc, ok: dc < 0.6 && Math.random() < 0.12 * q.def / (ps.from.pass || 1) * (q.team === 1 ? D().steal : 1) }; } }
    else { for (const q of opp(ps.from)) if (q.lane && q.lane.ps === ps && (q.lane.tc -= dt) < -.1) q.lane = null; if (runCut(ps, dt)) return; }   // 去攔這次傳球的人（10j_passcut.js）
    const t = ps.to;
    if (ps.lob && t.dunk?.guiding) {
      if (palmGap(t) <= .05) oopCatch(t);
      else if (t.dunk.lobAge >= .08 || t.A.fixU >= .5) {
        cancelLobGrip(t); ball.state = 'loose';
      }
      return;
    }
    if (ps.lob) {
      if (lobDefend(ps, ps.T - ps.t)) return;
      const left = ps.T - ps.t, H = airborne(t) ? oopSpot(t, _op) : null; if (H) { const pv = ps.hp; if (pv && left > 0.02 && left < 0.4) { const tl = Math.max(left, 0.05), ax = (H.x + (H.x - pv.x) / dt * left - ball.pos.x) / tl - ball.vel.x, ay = (Math.max(H.y + (H.y - pv.y) / dt * left * 0.6, ps.tgt.y - 0.22) - ball.pos.y + 4.9 * tl * tl) / tl - ball.vel.y, az = (H.z + (H.z - pv.z) / dt * left - ball.pos.z) / tl - ball.vel.z, l = Math.hypot(ax, ay, az), m = Math.min(1, 16 * dt / (l || 1)); ball.vel.x += ax * m; ball.vel.y += ay * m; ball.vel.z += az * m; } ps.hp = (ps.hp || V3()).copy(H); } else ps.hp = null;
      const d = H ? H.distanceTo(ball.pos) : airborne(t) ? topHand(t).distanceTo(ball.pos) : 9, l = ps.near ?? 9; ps.near = d;
      const grip = t.oop?.o;
      if (grip?.n && t.A.body.c.build?.hands) {
        // 空接片段的落點只用來預備接球。30 Hz 等到距離回升才接，球可能已穿過雙手。
        // 先張臂迎球，進入掌間再收攏。片段過了接球窗口就不能用手腕高度補判。
        if (H && d < 1.3) {
          t.oop.spread = (1 - smooth(.34, 1.3, d)) * (.55 + .45 * smooth(.10, .23, d));
          t.A.openLob(grip, t.oop.spread);
          if (d < .34 && ball.pos.y > ps.tgt.y - .38 && t.A.catchLob(ball.pos, dt, grip, d < .07 || d > l)) {
            startLobGrip(t);
            if (palmGap(t) <= .05) oopCatch(t);
            return;
          }
          // 手指沒扣到、球卻正從手邊掠過（離接球點最近的那一刻剛過）：照原本的方式接住，不要讓球穿過手掉下去
          if (d > l && l < .30 && ball.pos.y > ps.tgt.y - .38) { oopCatch(t); return; }
        }
      } else if (d < (H ? .34 : .46) && (d < (H ? .07 : .17) || d > l) && (!H || ball.pos.y > ps.tgt.y - .38)) {
        oopCatch(t); return;
      }
    } else { // 接球：球真的飛到手上那一刻才算接到（不會隔空吸過去）；接球的人臨時變向時，球在飛行途中微調落點，修正量小到看不出來
      const c = chest(t), near = c.distanceTo(ball.pos), left = ps.T - ps.t; if (left > 0.05 && (!ps.bounce || ps.bounced)) { let ax = (c.x + t.vel.x * left * 0.92 - ball.pos.x) / left - ball.vel.x, az = (c.z + t.vel.z * left * 0.92 - ball.pos.z) / left - ball.vel.z; const l = hyp(ax, az), m = Math.min(1, 9 * dt / (l || 1)); ball.vel.x += ax * m; ball.vel.z += az * m; }
      if(!ps.bounce || ps.bounced){
        // Leave the dead-ball inbound timeout independent of the live catch.
        const inbound=S.phase==='inbound' && near<.95 && (left<dt*.6 || near<.3);
        if(inbound || near<1.35 && meetPass(ps,t.A,ball.pos,dt)){
          giveBall(t,'pass');return;
        }
        // 手沒對準、球卻從懷裡穿過去：球離胸口最近的那一刻算用身體抱住（不然球會直接穿過人飛出界）
        if(near>Math.max((ps.nearC??9)+.04,.36) && ps.nearC<.5 && canAct(t) && ps.t>ps.T-dt && palmGap(t)>.10){giveBall(t,'pass');return}
        ps.nearC=Math.min(near,ps.nearC??9);
        if(ps.t>ps.T)for(const o of teams[ps.from.team]){
          if(o!==t && o!==ps.from && chest(o).distanceTo(ball.pos)<.6 && palmGap(o)<.05){
            giveBall(o,'pass');return;
          }
        }
      }
    }
    if (ps.t > ps.T + 0.45) ball.state = 'loose';
  }
  if (ball.state === 'loose' || ball.state === 'shot') tryGrab();
}
const chest = p => p.A ? V3(p.A.body.P[BN.UpperChest * 3] + Math.sin(p.facing) * 0.28, p.A.body.P[BN.UpperChest * 3 + 1] - 0.12, p.A.body.P[BN.UpperChest * 3 + 2] + Math.cos(p.facing) * 0.28) : V3(p.pos.x, 1.3 * p.scale, p.pos.z);
const _th = [new Float32Array(3), new Float32Array(3)];
const palmGap = p => { p.A.palm(0, _th[0]); p.A.palm(1, _th[1]); return Math.min(hyp(_th[0][0] - ball.pos.x, _th[0][1] - ball.pos.y, _th[0][2] - ball.pos.z), hyp(_th[1][0] - ball.pos.x, _th[1][1] - ball.pos.y, _th[1][2] - ball.pos.z)) - BALL_R; };   // 最近的手掌離球面多遠
const _op = V3();
function topHand(p) { p.A.palm(0, _th[0]); p.A.palm(1, _th[1]); const h = _th[0][1] > _th[1][1] ? _th[0] : _th[1]; return V3(h[0], h[1] + 0.06, h[2]); }
// 抓球：搶籃板動作在「抓到」那一格前後一格半由手掌真的碰到球決定（最晚到那一格之後）；其餘情況手搆得到就抓
// 死球時去撿球的人（發底線球的、撿給裁判的）：球還在彈就先伸手，手碰到才算拿到。等太久（wait 秒）才照原本的距離判定，免得卡住
const handsOn = (p, wait) => palmGap(p) < 0.10 || wait > 1.2;
const fetching = p => !ball.holder && (S.phase === 'inbound' && S.ib && S.ib.step === 'fetch' && S.ib.thrower === p || !!(S.rb && S.rb.st === 'loose' && S.rb.f === p));
function tryGrab() {
  if (S.phase === 'ft' || S.pendingFT) return; if (ball.state === 'shot' && !(ball.missed && ball.vel.y < 0) && ball.pos.y > 2.0) return; if (S.phase !== 'live' && S.phase !== 'tipoff') return;
  if (ball.state === 'shot') { const bx = Math.sign(ball.pos.x) * BASKET_X; if (hyp(ball.pos.x - bx, ball.pos.z) < 0.5 && ball.pos.y > RIM_H - 0.15) return; }
  let best = null, bd = 1e9;
  for (const p of players) {
    if (p.noGrabT > 0 || !p.A || ['shoot', 'layup', 'dunk', 'hang', 'pass', 'fall'].includes(p.action)) continue; const d = hyp(p.pos.x - ball.pos.x, p.pos.z - ball.pos.z); if (d > 1.25) continue;
    const grab = p.action === 'rebound' || p.action === 'pickup' || p.action === 'dive' || p.action === 'save', A = p.act, hot = grab && A && Math.abs(A.ev.grab - p.A.an.f) < 1.6, h = topHand(p), dh = Math.min(h.distanceTo(ball.pos), palmGap(p) + BALL_R + 0.03, grab && A && A.c.i.off != null ? 9 : chest(p).distanceTo(ball.pos)); let ok;
    if (grab) ok = hot && dh < 0.42 && (palmGap(p) < 0.09 || p.A.an.f > A.ev.grab + 0.9); else if (airborne(p)) ok = dh < 0.3; else { if (d < 0.38) { if (S.gameT - (p.nearBT ?? -9) > 0.3) p.nearB0 = S.gameT; p.nearBT = S.gameT; } ok = ball.pos.y > 0.55 && ball.pos.y < p.reach + 0.05 && d < 0.8 && (palmGap(p) < 0.1 || d < 0.38 && S.gameT - p.nearB0 > 0.12) && hyp(ball.vel.x, ball.vel.z) < 9; } if (!ok) continue;   // 球就在身邊：手先伸過去，碰到才算拿到
    const sc = dh - p.reb * 0.15 + rand(0, 0.1) - (p.boxing ? 0.08 : 0) + (p.boxedT > 0 ? 0.1 : 0) - (grab ? 0.25 : 0) + ((ball.state === 'shot' || ball.missed) && p.team === ball.lastTeam ? 0.14 - 0.12 * (clubAI(p.team).glass || 0) + 0.09 * Math.max(0, paintD(1 - p.team)) : 0); if (sc < bd) { bd = sc; best = p; }
  }
  if (!best) return;
  if ((ball.state === 'shot' || ball.missed) && best.boxedT > 0 && airborne(best)) { const bx = players.find(q => q.team !== best.team && q.boxing && hyp(q.pos.x - best.pos.x, q.pos.z - best.pos.z) < 0.7 && hyp(q.pos.x - ball.pos.x, q.pos.z - ball.pos.z) < hyp(best.pos.x - ball.pos.x, best.pos.z - ball.pos.z)); if (bx && Math.random() < 0.35) { ball.state = 'loose'; callFoul(best, bx, 'loose'); return; } }
  if (best.action === 'rebound' && (ball.state === 'shot' || ball.missed) && tipIn(best)) return;
  giveBall(best, (ball.state === 'shot' || ball.missed) ? 'rebound' : 'loose');
}
