
// ================= 出手與球物理 =================
// 從起跳動作開始到手舉到最高要多久。守籃下的人要算好這段時間，在球到最高點時剛好到；原本固定提早 0.26～0.40 秒，每次都是人家出手了他才離地
const blockLead = q => { const v = q.num % 3, c = db.by[['gb4', 'gb5', 'gb3'][v]].i; return (c.apex - [6, 4, 5][v]) / 30 / 1.14; };
function notifyShot(shooter) { const near = nearestOpp(shooter)[0]; if (S.phase === 'live' && (shooter.action === 'layup' || shooter.action === 'dunk' || shooter.shotKind === 'hook')) pbpShotUp(shooter);   // 跳投要等真的離地才報（可能是假動作），在 jumpShot 裡
  // 上籃或灌籃：起步時人還在三四公尺外，原本只通知他身邊 2.6 公尺內的防守者（而且只有離他最近的那個比較會跳，通常是被甩在身後的人），
  // 站在籃下的人就看著他放進去。找一個擋得到的人：比出手的人靠近籃框、離「他和籃框之間、框前 0.9 公尺」那一點最近（3.4 公尺內）、不是玩家操作的。
  // 這段時間他跑到那一點（defenseSpot 的 rimT），出手的人到的時候起跳封
  if (shooter.action === 'layup' || shooter.action === 'dunk') { const bx = basketX(shooter.team), A = shooter.act, rel = A ? A.ev.rel ? relLeft(A) : secTo(A, 'apex') : 0.5, sx = shooter.pos.x - bx, sz = shooter.pos.z, sl = hyp(sx, sz) || 1, mx = bx + sx / sl * Math.min(0.9, sl * 0.5), mz = sz / sl * Math.min(0.9, sl * 0.5); let rp = null, rd = 3.4;
    for (const q of opp(shooter)) { if (isUser(q) || !canAct(q) || downed(q) || (hyp(q.pos.x - bx, q.pos.z) > sl + 0.2 && sl > 1.6)) continue; const r = hyp(q.pos.x - mx, q.pos.z - mz); if (r < rd) { rd = r; rp = q; } }   // 出手的人已經在框下（接到就放）：不限「比他靠近籃框」，附近的人都算
    if (rp) { rp.rimT = rel + 0.25; rp.contestT = Math.max(0.03, rel - blockLead(rp) + (shooter.action === 'dunk' ? -0.05 : 0.02) + rand(-0.05, 0.10) * D().react); rp.contestOf = shooter; } }
  for (const q of opp(shooter)) { if (q.rimT > 0 && q.contestOf === shooter) continue; if (isUser(q)) continue; const d = hyp(q.pos.x - shooter.pos.x, q.pos.z - shooter.pos.z); if (d < 2.6) { const A = shooter.act, rel = !A ? 0.5 : A.ev.rel && !A.jumpShot ? relLeft(A) : secTo(A, A.ev.rel ? 'rel' : 'apex'); q.contestT = Math.max(0.03, shooter.action === 'shoot' && shooter.shotKind === 'jump' ? rel - 0.42 + rand(0.0, 0.16) * D().react : rel - blockLead(q) + rand(-0.03, 0.12) * D().react); q.contestOf = shooter; if (q === near && shooter.action === 'shoot') q.upAt = S.gameT + rand(0.09, 0.2) * (1 - 0.45 * lineD(q.team)) * D().react / clamp(q.def, 0.85, 1.3) * (1 - 0.5 * scHot(scoutRead(shooter), shooter.pos.x, shooter.pos.z, shooter.team)); } else if (q === near && d < 4.6 + 0.9 * lineD(q.team) && canAct(q)) { q.closeT = 0.9; q.contestT = 0.12; q.contestOf = shooter; if (shooter.action === 'shoot') q.upAt = S.gameT + 0.05; } /* 離比較遠：衝過去、手舉高 */ } }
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
function shootFlight(from,s,kind,make,mark,reverse=false,random=Math.random){
  const shot=ball.shot;
  shot.flight=newFlight();
  shot.mark=mark;shot.origin=from;
  const planned=planShot(from,s,kind,make,mark,random,reverse);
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
// An accurate release inside normal range aims for a make. Contest,
// fatigue and motion already shaped the window. A real block can still
// interrupt the flight. The amber long-range zone retains a range limit.
function perfectProb(base,d){
  return d<=NORMAL_RANGE ? 1 : Math.max(base,.97*clamp(1-(d-NORMAL_RANGE)*.16,.05,1));
}
// 時機對命中率的影響。甜蜜點＝進（除非手真的碰到球）；沒對準時，有人防守掉得多、沒人防守掉得少
function gradedProb(kind, base, mark, q, d, w) {
  const g = mark.grade;
  if (g === 'perfect') return kind === 'jump' ? perfectProb(base, q.range ?? d) : 1;
  if (kind === 'jump') return g === 'good' ? base + .05 : base * .45;
  return g === 'good' ? base + .3 * (1 - base) : base * (1 - .05 - .3 * w);
}
// 球離手的那一刻手指還按著：先當成晚放把球投出去，接下來 0.12 秒內放開就照真正放開的時間重算，
// 用同一組亂數、從球現在的位置接著飛，看不出換過
function settleLate(shot) {
  const L = shot && shot.late; if (!L) return; shot.late = null;
  const q = L.q, p = L.p; if (q.up == null) q.up = q.R;
  const mark = releaseReading(q); p.timingErr = mark.err; p.shotGrade = mark.grade; if (mark.grade === 'perfect') { tutEv('perfect'); shot.glow = true; }
  if (ball.shot !== shot || ball.state !== 'shot' || ball.missed || ball.rimTouched) return;
  const make = L.u < L.prob(mark); if (ball.shotRec) { ball.shotRec.timing = mark.offset; ball.shotRec.p = +L.prob(mark).toFixed(2); ball.shotRec.make = make; }
  shot.mark = mark; if (make === shot.make) return;   // 結果一樣就讓球照原來的弧線飛
  shot.make = make; let i = 0; const from = V3(ball.pos.x, ball.pos.y, ball.pos.z), org = shot.origin, plan = planShot(from, L.s, L.kind, make, mark, () => L.rnd[i++] ?? Math.random(), L.rvs);
  if (plan) { ball.vel.copy(plan); shot.flight = newFlight(); shot.mark = mark; shot.origin = org; ball.prevY = from.y; }
}
// 灌籃途中，跳起來的防守者的手真的碰到球：看兩個人的力量，擋得住就是火鍋，擋不住照樣灌進去。沒碰到球就不可能灌不進
function dunkStop(p) {
  const dk = p.dunk, b = ball.pos; if (!dk || p.forceMake != null || !airborne(p) || S.phase !== 'live') return;
  for (const q of opp(p)) {
    if (!q.A || q.hidden || !airborne(q) || dk.tried?.has(q) || hyp(q.pos.x - b.x, q.pos.z - b.z) > 1.3) continue;
    const n = q.A.contactProbe ??= new Float32Array(3); if (Math.min(q.A.handContact(0, n, null, b), q.A.handContact(1, n, null, b)) > BALL_R + 0.02) continue;
    (dk.tried ??= new Set()).add(q);
    if (Math.random() < clamp(0.6 + 0.35 * (q.blk - 1) + 0.6 * (q.H - p.H) - 0.6 * (postering(p) - 0.55) + 0.1 * paintD(q.team), 0.15, 0.9)) { dk.mk = false; dk.blk = q; releaseShot(p); return; }
  }
}
function releaseShot(p) {
  if (p.outTo) { const q = p.outTo; p.outTo = null; if (canAct(q) && !downed(q)) { p.released = true; p.sh = null; setMeter(0); p.passTo = q; p.passSpd = 13; p.passKind = 'high'; if (isUser(p)) { scNote(p, 'act', 'p', .95); scNote(p, 'to', q.num, .94); } throwPass(p); return; } }   // 跳起來以後改傳球（switchKey）
  p.released = true; if (p.shotKind === 'jump') followThrough(p); const kind = p.shotKind, bx = basketX(p.team), s = S.attack[p.team], b = p.A.bl, from = V3(b.x, b.y, b.z), d = hyp(p.pos.x - bx, p.pos.z), three = kind === 'jump' && isThreeSpot(p.shotX ?? p.pos.x, p.shotZ ?? p.pos.z, p.team), [nd, cd] = contest(p), user = isUser(p), q = p.sh;
  let prob = shotProb(p, d, kind === 'hook' ? cd * 1.6 : cd, three, kind); p.shotGrade = null; p.timingErr = 0;
  let mark=null;const base=prob,w=kind==='jump' || kind==='dunk' ? 0 : finishPress(p);
  const timed=user && q && !q.tap && kind!=='dunk',held=timed && q.up==null;
  if(timed){
    mark=held ? timing({...q,up:q.R}) : releaseReading(q);
    if(!held){p.timingErr=mark.err;p.shotGrade=mark.grade;if(mark.grade==='perfect')tutEv('perfect')}
    prob=gradedProb(kind,base,mark,q,d,w);
  }else if(kind==='jump'){
    if(!(user && q))prob += (D().ai - 1) * 0.6 * (1 - openness(cd)) + rand(-0.03, 0.03);   // 難度主要影響有人防守的球；空檔不管哪個難度都該常進
  } else if (p.team === 1) prob += (D().ai - 1) * 0.4 * (kind==='layup' && !p.floater ? w : 1 - openness(cd));
  const fadeK = kind === 'jump' && p.fade ? cd < 1.4 ? 0.06 : -0.04 : 0; prob += fadeK;
  let fouled = false; const inside = kind === 'layup' || kind === 'dunk';   // 籃下衝撞、打手的機會比外線大得多
  if (nd && !p.fade && cd < (inside ? 1.1 : 0.85) && (airborne(nd) || nd.action === 'contest' || nd.action === 'steal' || nd.action === 'block')) { const fc = (inside ? 0.28 : 0.11) * (cd < 0.6 ? 1.3 : 1); if (Math.random() < fc) { fouled = true; prob -= 0.12; } }
  if(mark?.grade==='perfect')prob=gradedProb(kind,base,mark,q,d,w);
  const fixed = p.forceMake != null, top = kind === 'layup' ? 0.99 : 0.96, u = Math.random(), rnd = [Math.random(), Math.random(), Math.random(), Math.random()];
  prob = clamp(prob, 0.02, p.shotGrade === 'perfect' ? 1 : top);
  if (kind === 'dunk') prob = p.dunk && p.dunk.mk === false ? 0 : 1;   // 灌得到就進；只有防守者的手真的碰到球（dunkStop）才擋得下來
  let make = u < prob; if (kind === 'dunk') make = prob > 0; if (p.forceMake != null) { make = p.forceMake; p.forceMake = null; }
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
    heatNote(kind === 'jump' && d > 4.8 ? p : null, make, three);
    let blk=p.dunk?.blk || null;
    const short=!make && !blk && !!p.dunk?.load;
    if(short){
      // The wrist still drives down and into the hoop. Clip the front
      // iron, ricochet across the ring, clear the hand that is loading
      // the rim. Only the collision may turn the ball upwards.
      const side=(p.dunk.hand?1:-1)*(p.dunk.rev?-1:1);
      const cross=side*(p.dunk.two?.6:1.7);
      ball.pos.copy(from);
      ball.vel.set(-3.75*toShooter.x-cross*toShooter.z,-5.3,-3.75*toShooter.z+cross*toShooter.x);
      ball.prevY=from.y;
    }
    if(!make){
      ball.missed=true;
      if(!blk)for(const q of opp(p)){
        if(!airborne(q) || !q.A || hyp(q.pos.x-from.x,q.pos.z-from.z)>1.5)continue;
        const n=q.A.contactProbe??=new Float32Array(3);
        if(q.A.handContact(0,n,null,from)<=BALL_R+.0005 ||
           q.A.handContact(1,n,null,from)<=BALL_R+.0005){blk=q;break}
      }
    }
    if (blk) { const away = V3(from.x - bx, 0, from.z); if (away.length() < 0.05) away.copy(toShooter); away.normalize(); ball.pos.copy(from); ball.vel.set(away.x * rand(3, 5) + rand(-1.5, 1.5), rand(0.4, 2.2), away.z * rand(3, 5) + rand(-1.5, 1.5)); ball.prevY = ball.pos.y; ball.state = 'loose'; ball.lastTeam = blk.team; S.stats[blk.team].blk++; blk.st.blk++; if (ball.shotRec) ball.shotRec.res = 'blk'; pbpBlock(blk); sfx.block(blk.pos,camera); if (blk.team === 0) buzz(40); p.oopGo = false; S.shake = 0.3; }
    else { pbpDunk(p, make, p.oopGo); p.oopGo = false; if (make) { sfx.slam(1,ball.pos,camera); sfx.cheer(1); } else if(!short) { sfx.rim(1,ball.pos,camera); } stage.cheer(make ? 1 : 0.3); rimFlex[bx > 0 ? 1 : 0] = 0.5; S.slowmo = AUTO || !make || CIN.p===p ? 0 : 0.35; S.shake = 0.35; if (make) startHang(p); }
    // On contact a missed dunk still has forward momentum. Briefly
    // brace against the near rim and absorb it before letting go.
    if(short){p.dunk.brace=true;startHang(p)}
  } else if(ball.state==='shot'){
    const fk=kind==='layup' && p.floater?'floater':kind,rvs=!!p.act?.c.j?.rvs;let i=0;
    shootFlight(from,s,fk,make,mark,rvs,()=>rnd[i++] ?? Math.random());
    if(held)ball.shot.late={p,q,u,s,rnd,rvs,kind:fk,t:q.t,prob:fixed ? () => make ? 2 : -1 : m=>clamp(gradedProb(kind,base,m,q,d,w)+(m.grade==='perfect'?0:fadeK-(fouled?.12:0)),.02,m.grade==='perfect'?1:top)};
  }
  if (fouled) callFoul(nd, p, 'shoot', three ? 3 : 2);
}
const rimFlex=[0,0],looseContact=newFlight();
// A missed dunk can strike the far rim or glass and come back
// towards the fingers still curled around the near rail. Resolve the
// leather against those same pads after the initial push has ended.
function braceContact(player,d,b,v){
  const A=player.A,P=A.body.P;
  for(let h=0;h<2;h++){
    if(!d.two && h!==d.hand)continue;
    const i=h?39:27,x=b.x-P[i],y=b.y-P[i+1],z=b.z-P[i+2];
    if(x*x+y*y+z*z>.36*.36)continue;
    for(let n=0;n<2;n++){
      const r=A.handContact(h,_bb,null,b);
      if(r>=BALL_R || r<.001)break;
      const nx=_bb[0]/r,ny=_bb[1]/r,nz=_bb[2]/r;
      const depth=BALL_R+.0005-r;
      b.x+=nx*depth;b.y+=ny*depth;b.z+=nz*depth;
      const impulse=1.16*Math.min(0,v.x*nx+v.y*ny+v.z*nz);
      v.x-=nx*impulse;v.y-=ny*impulse;v.z-=nz*impulse;
    }
  }
}
function collideRims(){
  const p=ball.pos,v=ball.vel;
  if(Math.abs(p.x)<BASKET_X-1.3)return;
  const s=p.x<0?-1:1,cx=s*BASKET_X;
  const live=ball.state==='shot',shot=live && ball.shot;
  // Practice keeps the scored ball in play. Still resolve collisions
  // under the rim, but don't add them to a completed shot's history.
  const f=shot?.flight && !shot.finish ? shot.flight : looseContact;
  hoopImpact(p,v,s,f,shot?.kind==='dunk' && !ball.missed && v.y< -3);
  if(shot?.kind==='dunk' && ball.missed && Math.abs(p.y-RIM_H)<.28){
    const d=shot.shooter.dunk;
    if(d?.brace && d.g && !d.releasedGrip && d.t>.07)braceContact(shot.shooter,d,p,v);
  }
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
// A dunker bearing weight cannot get the upper arms out of the
// path of a falling ball. Include them until the hands have let go.
const HANG_SEG=[...BSEG,14,15,16,17];
function collideBodies() {
  const b = ball.pos; if (b.y > 2.95) return; const L = S.phase === 'practice' || S.phase === 'contest3' || S.phase === 'contestD' ? players : players.concat(refs);
  for (const p of L) { const A = p.A; if (!A || p.hidden) continue; const dx = b.x - p.pos.x, dz = b.z - p.pos.z; if (dx * dx + dz * dz > 1.7) continue; if (p.action === 'pickup' || p.action === 'rebound' || p.action === 'dive' || p.action === 'save' || p.action === 'steal' || p.action === 'block' || (p === ball.lastH && ball.freeT < 0.12 && !p.dunk?.g)) continue;
    _bb[0]=b.x; _bb[1]=b.y; _bb[2]=b.z;
    const hanging=p.dunk?.g && !p.dunk.releasedGrip;
    if(pushOut(A.S,A.body,_bb,hanging?BALL_R+.007:BALL_R,hanging?HANG_SEG:BSEG,false,hanging?3:2)<.003)continue;
    let nx = _bb[0] - b.x, ny = _bb[1] - b.y, nz = _bb[2] - b.z; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; b.set(_bb[0], _bb[1], _bb[2]);
    const ux = p.vel.x, uz = p.vel.z, vx = ball.vel.x - ux, vy = ball.vel.y, vz = ball.vel.z - uz, vn = vx * nx + vy * ny + vz * nz; if (vn >= 0) continue; const dead = ball.state === 'dead', j = -(dead ? 1.14 : 1.3) * vn, tf = dead ? 0.7 : 0.86; ball.vel.set(ux + (vx + j * nx) * tf, vy + j * ny, uz + (vz + j * nz) * tf); if (dead) { const m = hyp(ball.vel.x, ball.vel.z); if (m > 1.3) { ball.vel.x *= 1.3 / m; ball.vel.z *= 1.3 / m; } }   // 進球後掉下來的球被路過的人碰到只會慢慢彈開；原本會帶著那個人跑步的速度飛出去，發球的人要追七八公尺才撿得到
    // A ricochet changes the last touch, without transferring control.
    if(p.onCourt && ball.state==='loose' && ball.pass && S.phase==='live'){
      if(ball.pass.untouched && !touchInbound(p))return;
      ball.lastTeam=p.team;
    }
    if (vn < -2.2 && ball.rimT < -0.2) { sfx.bounce(clamp(-vn / 14, 0.05, 0.3),b,camera); ball.rimT = 0; } }
}
import {resolvePass,deflectPass} from './receive.js';
// A high wrist in the neighbourhood counts as a contest. To change the
// trajectory, one of the two actual hands has to cross the ball surface.
// Reuse the relative sweep used by lobs, including a fast first frame.
function touchShot(q,sh,last,dt){
  const p=ball.pos,P=q.A.body.P;
  const limit=(.51+15*dt)**2;
  if((p.x-P[27])**2+(p.y-P[28])**2+(p.z-P[29])**2>limit &&
     (p.x-P[39])**2+(p.y-P[40])**2+(p.z-P[41])**2>limit)return false;
  sh.tried.add(q);
  const watch=q.shotWatch??={};
  watch.track=watch.key===sh.tried && watch.time===last;
  watch.key=sh.tried;watch.time=sh.t;
  if(!last && sh.origin){
    const start=watch.start??=V3();
    if(tipLob(watch,q.A,start.copy(sh.origin))){
      p.copy(start);return true;
    }
  }
  return tipLob(watch,q.A,p);
}
function stepBall(dt) {
  ball.rimT -= dt; ball.boardT -= dt;
  if (ball.state === 'held') { ball.lastH = ball.holder; ball.freeT = 0; const b = ball.holder.A.bl; ball.pos.set(b.x, b.y, b.z); ball.vel.set(b.vx || 0, b.vy || 0, b.vz || 0); if (ball.holder.pathRel) { ball.holder.pathRel = false; if (!ball.holder.released) releaseShot(ball.holder); }
    if(ball.holder?.action==='dunk' && !ball.holder.released)dunkStop(ball.holder);
    if(ball.state!=='held')return;
    if(ball.swipes?.length && ball.holder)checkSwipes();
    return;
  }
  // The official's return already includes the floor contact in ftBall.
  if(ball.state==='dead' && S.phase==='ft' && (S.ft?.b?.to || S.ft?.b?.has))return;
  // During the wind-up the official can raise the ball above 1.75 m.
  // Gravity starts on release, not when it crosses that height.
  if(ball.state==='toss' && S.phase==='tipoff' && !S.tip.tossed)return;
  if (ball.state === 'toss' && ball.pos.y < 1.75 && ball.vel.y <= 0) { ball.vel.set(0, 0, 0); return; }
  // Practice and the contest retain the shot for judging. Once the
  // ball is through the hoop it can rebound off the swinging dunker.
  const madePilotDunk = ball.state==='shot' && ball.shot?.kind==='dunk' &&
    (S.phase==='practice' && S.pr.counted===ball.shot ||
     S.phase==='contestD' && S.cd.made) && ball.shot.shooter?.A?.body.c.build?.parts;
  ball.freeT = (ball.freeT || 0) + dt;
  const flight=ball.state==='shot' && ball.shot?.flight;
  let n=4,h=dt/n;
  let shirt;
  const incoming=ball.state==='pass' && !ball.pass?.lob && ball.pass?.to &&
    ball.pass.T-ball.pass.t<.17 ? ball.pass : null;
  const readers=ball.state==='pass' && ball.pass?.readers;
  const traffic=ball.state==='pass' && !ball.pass?.lob && !ball.pass?.hand &&
    (S.phase==='live' || S.phase==='inbound') ? ball.pass : null;
  const guide = ball.state === 'pass' && ball.pass?.lob && ball.pass.to;
  let lostGuide=false;
  if (guide && guide.dunk?.guiding) {
    // 指尖已開始承重，不再疊加一格自由飛行。保留真實速度供攔截與鬆球。
    const b = guide.A.bl;
    if (guide.oop && guide.act && b.on && guide.dunk.padContact) {
      ball.prevY = ball.pos.y;
      ball.vel.set(b.x - ball.pos.x, b.y - ball.pos.y, b.z - ball.pos.z).divideScalar(Math.max(dt, 1e-5));
      ball.pos.set(b.x, b.y, b.z);
      n = 0;
    } else {
      // The guide fingers can slip before the other palm has closed.
      // While the receiver is still rising, let the ball travel freely
      // and test the next real contact on this same lob. A loose-ball
      // pickup here used to strand the jumper in the catch clip.
      const rising=guide.oop && guide.act && b.on && guide.A.an.f<guide.act.ev.top;
      cancelLobGrip(guide);
      lostGuide=true;
      if(!rising)ball.state='loose';
    }
  }
  if(flight){
    flight.remainder+=dt;
    n=Math.floor(flight.remainder/SHOT_STEP+1e-9);
    h=SHOT_STEP;flight.remainder-=n*h;
  }
  let free = (madePilotDunk || ball.state === 'dead' || ball.state === 'loose') && (!S.rb || S.rb.st === 'loose') && !(S.pr && S.pr.ret);
  for (let i = 0; i < n; i++) {
    ball.prevY = ball.pos.y; ball.vel.y -= G * h; ball.pos.addScaledVector(ball.vel, h); collideRims(); if (free && !window.NOBB) collideBodies();
    if(ball.state==='toss' && S.phase==='tipoff' && tapToss())return;
    if(incoming && ball.state==='pass' && (!incoming.bounce || incoming.bounced))
      shirt=deflectPass(incoming,ball)||shirt;
    // A lane reader can trap the pass against their chest. Resolve
    // that collision before changing possession, or the holding pose
    // will eject the ball on the next step. A deflection alone is live.
    if(readers && ball.state==='pass')for(const q of readers){
      const w=q.lane;
      if(w?.ps!==ball.pass || !w.ok || w.tc<-.10 || w.tc>.10)continue;
      if((!w.ps.bounce || w.ps.bounced) && deflectPass(w,ball,q)){
        // The original closest approach only applies to the
        // unobstructed path. Allow one reach for the rebound.
        if(!w.hit){w.hit=true;w.tc=Math.max(.04,w.tc)}
        w.ps.deflected=true;
        w.ps.sampleAt=null;
        ball.lastTeam=q.team;
        if(S.phase==='inbound' && !touchInbound(q))return;
      }
    }
    // A defender can miss the read and still be in the way. Keep
    // the full catch window for a reaching player above. Check the
    // bodies of the others even if nobody attempted an interception.
    if(traffic && ball.state==='pass' && ball.pos.y<2.8){
      for(const q of players){
        if(q===traffic.from || q===traffic.to || !q.onCourt || q.hidden)continue;
        const dx=ball.pos.x-q.pos.x,dz=ball.pos.z-q.pos.z;
        if(dx*dx+dz*dz>1.2)continue;
        const w=q.lane;
        if(w?.ps===traffic && w.ok && w.tc>=-.10 && w.tc<=.10)continue;
        if(!deflectPass(traffic,ball,q))continue;
        if(S.phase==='inbound' && !touchInbound(q))return;
        traffic.deflected=true;
        traffic.carom=q;
        traffic.caromTime=S.gameT;
        // A glance off a shirt ends the read. The old intercept
        // time no longer advances once the pass is a loose ball.
        if(traffic.cut?.q.lane?.ps===traffic)traffic.cut.q.lane=null;
        traffic.cut=null;
        ball.lastTeam=q.team;
        ball.state='loose';
        free=true;
        sfx.poke(ball.pos,camera);
        break;
      }
    }
    const side=ball.pos.x<0?-1:1;
    if(through(ball.pos,ball.vel.y,ball.prevY,side)){
      if(flight && ball.shot && !ball.shot.finish){
        ball.shot.finish=shotFinish(flight);
        if(ball.shotRec && ball.shot && ball.shot.kind!=='ft')ball.shotRec.finish=ball.shot.finish;
      }
      // through() has verified a downward crossing inside this rim.
      // Live scoring clears the shot, practice and contests retain it.
      if(CIN.p && (S.phase==='live' || S.phase==='practice' && S.pr.counted!==ball.shot ||
         S.phase==='contestD' && S.cd.state==='air' && !S.cd.made))cineScored(ball.shot,side);
      // The last substeps of a slow frame can already reach the
      // dunker's head. React only after the downward crossing.
      if(ball.shot?.kind==='dunk' && ball.shot.shooter.dunk?.g)free=true;
      scored(side);
    }
    if (ball.pos.y < BALL_R) {
      ball.pos.y = BALL_R; if (ball.vel.y < -0.6) { sfx.bounce(clamp(-ball.vel.y / 6, 0.1, 0.8),ball.pos,camera); ballSquash(-ball.vel.y, 0); } ball.vel.y = -ball.vel.y * 0.76; ball.vel.x *= 0.88; ball.vel.z *= 0.88; if (Math.abs(ball.vel.y) < 0.4) ball.vel.y = 0; if (ball.state === 'shot') { ball.missed = true; ball.state = 'loose'; } if (ball.state === 'pass') { if (ball.pass && ball.pass.bounce && !ball.pass.bounced) ball.pass.bounced = true; else ball.state = 'loose'; }
      if ((S.phase==='live' || S.phase==='inbound' && S.ib?.step==='passed') &&
          (Math.abs(ball.pos.x)>=HX || Math.abs(ball.pos.z)>=HZ)){
        outOfBounds(ball.pos.x,ball.pos.z,ball.lastTeam);
        return;
      }
    }
    if (ball.pos.y <= BALL_R + 0.001) { const f = Math.max(0, 1 - (ball.state === 'dead' ? 2.4 : 0.7) * h); ball.vel.x *= f; ball.vel.z *= f; }
    if (Math.abs(ball.pos.z) > HZ + 1.9 && ball.pos.y < 1.0) { ball.pos.z = Math.sign(ball.pos.z) * (HZ + 1.9); ball.vel.z *= -0.4; } if (Math.abs(ball.pos.x) > 18.5) { ball.pos.x = Math.sign(ball.pos.x) * 18.5; ball.vel.x *= -0.4; } if (Math.abs(ball.pos.z) > 10.8) { ball.pos.z = Math.sign(ball.pos.z) * 10.8; ball.vel.z *= -0.4; }
  }
  // 球停在籃框後緣、靠著籃板不動（框和板之間比球窄，球會架在上面；真的比賽偶爾也有）：那個高度沒人搆得到，底下的人會一直跳、一直抓不到。
  // 停超過零點三秒就讓它往旁邊滾下來（往場內、往球偏的那一側，帶一點往上，剛好越過框緣掉在框外）
  if ((ball.state === 'loose' || ball.state === 'shot') && ball.pos.y > RIM_H + 0.04 && ball.pos.y < RIM_H + 0.45 && ball.vel.lengthSq() < 0.16 && Math.abs(Math.abs(ball.pos.x) - BASKET_X) < RIM_R + 0.16 && Math.abs(ball.pos.z) < RIM_R + 0.16) {
    ball.sitT = (ball.sitT || 0) + dt;
    if (ball.sitT > 0.3) { const sx = Math.sign(ball.pos.x), sz = Math.abs(ball.pos.z) > 0.02 ? Math.sign(ball.pos.z) : (Math.random() < 0.5 ? -1 : 1); ball.vel.set(-sx * rand(0.6, 0.9), rand(0.6, 0.9), sz * rand(1.0, 1.3)); ball.sitT = 0; ball.sitN = (ball.sitN || 0) + 1; }
  } else ball.sitT = 0;
  if(ball.state==='loose' && S.poss<0 && S.tip?.fold && ball.freeT<.31){
    const fold=S.tip.fold;
    for(let t=0;t<2;t++){
      const p=teams[t][4];
      if(p.tipped && airborne(p))fold[t]=p.A.followTip(ball.pos,fold[t],dt);
    }
  }
  if (ball.state==='shot' && ball.freeT<.21 && ball.shot && ball.shot.kind!=='dunk') {
    ball.shot.shooter?.A?.clearShot(ball.shot,ball.pos,dt);
  }
  if(ball.state==='shot' && ball.shot?.late){const L=ball.shot.late;L.t=L.p.sh===L.q ? L.q.t : L.t+dt;if(L.t>=L.q.R)settleLate(ball.shot)}
  if (ball.state === 'shot' && ball.shot && ball.shot.kind !== 'ft') {
    const sh=ball.shot,last=sh.t;
    sh.t+=dt;
    if(sh.kind!=='dunk' && !ball.missed && !ball.rimTouched){
      const bx=basketX(sh.team),glass=!!sh.flight?.boards;
      const protectedShot=(glass || ball.vel.y<0) && ball.pos.y>RIM_H &&
        hyp(ball.pos.x-bx,ball.pos.z)<1.6;
      if(protectedShot || (!glass && ball.vel.y>=0 && last<.45)){
        for(const q of opp(sh.shooter)){
          if(!q.A || q.hidden || !(airborne(q) || q.handsUp>.12 || q.action==='contest' || q.action==='block'))continue;
          if(!touchShot(q,sh,last,dt))continue;
          if(protectedShot){goaltend(sh,q);return}
          const away=V3(ball.pos.x-bx,0,ball.pos.z).normalize();
          ball.vel.set(away.x*rand(3,5)+rand(-2,2),rand(0,2.2),away.z*rand(3,5)+rand(-2,2));
          ball.state='loose';ball.missed=true;ball.lastTeam=q.team;
          S.stats[q.team].blk++;q.st.blk++;
          if(ball.shotRec)ball.shotRec.res='blk';
          pbpBlock(q);sfx.block(q.pos,camera);
          if(q.team===0)buzz(40);
          break;
        }
      }
    }
  }
  if (ball.state === 'pass') {
    const ps = ball.pass; ps.t += dt;
    if((ps.t<.17 && (ps.kind==='behind' || ps.kind==='shovel')) ||
       (ps.t<.045 && ps.kind==='passB' && ps.from.A.passFinish?.pushGrip))
      ps.from.A.clearDelivery(ball.pos,dt);
    // The live read nominates one defender. Retain the existing
    // throw-in contest before play resumes and the comparison mode.
    if(globalThis.OLDCUT || S.phase==='inbound'){
      for (const q of opp(ps.from)) { // 傳球路線旁的防守者：球快經過身邊時伸手去撈；撈到的那一刻才算抄截，沒撈到就是揮空
        const w = q.lane;
        if (w && w.ps === ps) {
          w.tc -= dt;
          // A lane read starts a reach. A missed reach must not steal a lob or a low bounce.
          if(w.tc<-.1){
            // A chest deflection can slow the pass enough to stay beside
            // the retreating hand. End the steal window on time, but let
            // the elbow yield until the pads have cleared the live ball.
            if(!ps.deflected || palmGap(q)>.163){q.lane=null;continue}
            w.ok=false;
          }
          if(laneGrip(q,w,dt)) {
            S.stats[q.team].stl++; q.st.stl++;
            S.stats[ps.from.team].tov++; ps.from.st.tov++;
            pbpSteal(q, true); sfx.oh(); giveBall(q, 'steal'); return;
          }
          if(ball.state!=='pass')return;
          continue;
        }
        if (ps.tried.has(q)) continue; const rx = ball.pos.x - q.pos.x, rz = ball.pos.z - q.pos.z, vx = ball.vel.x - q.vel.x, vz = ball.vel.z - q.vel.z, tc = clamp(-(rx * vx + rz * vz) / (vx * vx + vz * vz + 1e-3), 0, 9); if (tc > 0.24 || hyp(rx, rz) > 4) continue;
        const dc=hyp(rx+vx*tc,rz+vz*tc),y=ball.pos.y+ball.vel.y*tc-4.9*tc*tc;
        if(dc>.8 || y>q.reach+.1+q.jy)continue;
        ps.tried.add(q);
        if(tc===0 && dc>.6)continue;
        const ok=dc<.6 && Math.random()<.12*q.def/(ps.from.pass||1)*(q.team===1?D().steal:1);
        q.lane={ps,tc,ok};
        if(ok && !ps.lob)(ps.readers??=[]).push(q);
      }
    }else{
      for(const q of opp(ps.from)){
        const w=q.lane;
        if(w?.ps!==ps)continue;
        w.tc-=dt;
        if(w.tc<-.10){
          if(!ps.deflected || palmGap(q)>.163){q.lane=null;continue}
          w.ok=false;
          laneGrip(q,w,dt);
        }
      }
      if(runCut(ps,dt))return;
    }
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
          // The guide pose already opened the shoulders this tick.
          // Applying the spread twice on a fingertip slip can pull
          // the reaching wrist past the ball by another 10 cm.
          if(!lostGuide)t.A.openLob(grip, t.oop.spread);
          // At 30 Hz the ball can reach the rim on the very next
          // sample. Start closing on the last approach step, still
          // requiring real contact between skin and ball.
          const closing=d<.07 || d>l || left<=dt;
          if(d<.34 && ball.pos.y>ps.tgt.y-.38 && t.A.catchLob(ball.pos,dt,grip,closing)){
            // A fingertip brush on the way up is not yet a loaded
            // catch. Keep the incoming arc until the palm closes.
            const gap=palmGap(t);
            if(gap>.113 && left>dt && d<l)return;
            startLobGrip(t);
            if(gap<=.05)oopCatch(t);
            return;
          }
          // Only a supported palm can convert the live pass to a
          // dunk. Closest approach to a clip marker is not a catch.
        }
      } else if (d < (H ? .34 : .46) && (d < (H ? .07 : .17) || d > l) && (!H || ball.pos.y > ps.tgt.y - .38)) {
        oopCatch(t); return;
      }
    } else { // 接球：球真的飛到手上那一刻才算接到（不會隔空吸過去）；接球的人臨時變向時，球在飛行途中微調落點，修正量小到看不出來
      const c = chest(t), near = c.distanceTo(ball.pos), left = ps.T - ps.t; if (!ps.lob && ps.kind !== 'outlet' && ps.kind !== 'shovel' && ps.kind !== 'high' && !globalThis.NORP && runPocket(_rp, t, t.pos.x, t.pos.z, ps.o || (ps.o = { x: ball.pos.x, z: ball.pos.z }))) { c.x = lerp(c.x, _rp.x, _rp.w); c.z = lerp(c.z, _rp.z, _rp.w); } if (!shirt && !ps.deflected && left > 0.05 && (!ps.bounce || ps.bounced)) { let ax = (c.x + t.vel.x * left * 0.92 - ball.pos.x) / left - ball.vel.x, az = (c.z + t.vel.z * left * 0.92 - ball.pos.z) / left - ball.vel.z; const l = hyp(ax, az), m = Math.min(1, 9 * dt / (l || 1)); ball.vel.x += ax * m; ball.vel.z += az * m; }
      if(!ps.bounce || ps.bounced){
        // An inbound becomes live on the same palm contact as a pass
        // in traffic. A near miss at the chest cannot award possession.
        if((shirt || near<1.35) && resolvePass(ps,ball,dt,shirt)){
          giveBall(t,'pass');return;
        }
        // Both palms are around the ball and nobody else has touched it.
        // Fingers close over those last few centimetres, and a ball that
        // brushes his own shirt is trapped against the chest.
        if(S.phase==='live' && left<.05 && left>-.16 && !ps.carom && !downed(t) &&
           palmGap(t)<(speedOf(t)>2.6 && (ps.kind==='passB' || ps.kind==='lead') ? .085 : .05) && !globalThis.NOTRAP){
          giveBall(t,'pass');return;
        }
        if(S.phase==='inbound' && near<1.35 &&
           (shirt || t.A.handContact(0,_th[0],null,ball.pos)<=BALL_R ||
            t.A.handContact(1,_th[1],null,ball.pos)<=BALL_R)){
          if(!touchInbound(t))return;
        }
        if(ps.t>ps.T)for(const o of teams[ps.from.team]){
          if(o!==t && o!==ps.from && chest(o).distanceTo(ball.pos)<.6 && palmGap(o)<.05){
            giveBall(o,'pass');return;
          }
        }
      }
    }
    if (ps.t > ps.T + 0.45 || flownBy(ps)) ball.state = 'loose';
  }
  if(ball.state==='loose' && S.phase==='inbound' && S.ib?.step==='passed' && ball.pass){
    // A rolling pass is available for pickup immediately. Do not start
    // a stopped clock just because the ball has bounced on the court.
    ball.pass.untouched=S.ib;
    S.ib=null;
    S.phase='live';
  }
  if (ball.state === 'loose' || ball.state === 'shot') tryGrab(dt);
}
const _rp = { x: 0, z: 0, w: 0 };
const chest = p => p.A ? V3(p.A.body.P[BN.UpperChest * 3] + Math.sin(p.facing) * 0.28, p.A.body.P[BN.UpperChest * 3 + 1] - 0.12, p.A.body.P[BN.UpperChest * 3 + 2] + Math.cos(p.facing) * 0.28) : V3(p.pos.x, 1.3 * p.scale, p.pos.z);
const _th = [new Float32Array(3), new Float32Array(3)];
const palmGap = p => { p.A.palm(0, _th[0]); p.A.palm(1, _th[1]); return Math.min(hyp(_th[0][0] - ball.pos.x, _th[0][1] - ball.pos.y, _th[0][2] - ball.pos.z), hyp(_th[1][0] - ball.pos.x, _th[1][1] - ball.pos.y, _th[1][2] - ball.pos.z)) - BALL_R; };   // 最近的手掌離球面多遠
const _op = V3();
function topHand(p) { p.A.palm(0, _th[0]); p.A.palm(1, _th[1]); const h = _th[0][1] > _th[1][1] ? _th[0] : _th[1]; return V3(h[0], h[1] + 0.06, h[2]); }
// 抓球：搶籃板動作在「抓到」那一格前後一格半由手掌真的碰到球決定（最晚到那一格之後）；其餘情況手搆得到就抓
// 死球時去撿球的人（發底線球的、撿給裁判的）：球還在彈就先伸手，手碰到才算拿到。等太久（wait 秒）才照原本的距離判定，免得卡住
const handsOn = (p, wait) => palmGap(p) < 0.10 || wait > 1.2;
const fetching = p => !ball.holder && (S.phase === 'inbound' && S.ib && S.ib.step === 'fetch' && S.ib.thrower === p || !!(S.rb && S.rb.st === 'loose' && S.rb.f === p));
// Reading the lane gets an arm into the path, not possession. Check
// the actual finger pads. A late reach can brush the leather without
// teleporting the ball to the defender's chest on the next step.
function laneGrip(q,w,dt){
  const a=q.A,dist=palmGap(q);
  // At a low rate the pass can advance over 35 cm between samples.
  // Include the same reachable distance as the offering palm solver.
  // A larger broad phase does not by itself award a steal.
  if(dist>.163)return false;
  if(!a.body.c.build?.parts || !(dt>0))return w.ok && dist<.05;
  const p=a.contactProbe??=new Float32Array(3);
  const l=a.handContact(0,p,null,ball.pos),r=a.handContact(1,p,null,ball.pos);
  const h=+(r<l);
  if(w.ok && dist<.05+Math.min(.113,.018+2.7*dt) && a.seatPass(ball.pos,dt,'offer',h)){
    a.seatPass(ball.pos,dt,'brush',h^1);
    if(a.clearLayupHand(h^1,p,ball.pos,null,dt))a.body.skin();
    return true;
  }
  if(S.phase==='inbound' && Math.min(l,r)<=BALL_R && !touchInbound(q))return false;
  if(Math.min(l,r)<BALL_R-.006){
    a.seatPass(ball.pos,dt,'brush');
    // No secure grip yet. A brushing finger can still yield outside
    // the catch radius, even when the next frame may be a steal.
    if(a.handContact(h,p,null,ball.pos)<BALL_R-.009 &&
        a.clearLayupHand(h,p,ball.pos))a.body.skin();
  }
  return false;
}
function floorPickup(){
  return S.phase==='live' && ball.state==='loose' && ball.pos.y<.5 &&
    !ball.missed && !(S.poss<0 && S.tip?.res) && !ball.pass?.deflected && !ball.pass?.untouched;
}
// A brush on the way down is not a pickup. Keep the displayed
// elbow response through the next reach, even before the grab cue.
function floorBrush(a,A,h=-1){
  const q=a.contactProbe??=new Float32Array(3);
  let moved=false;
  for(let i=0;i<2;i++){
    if(i===h)continue;
    if(a.handContact(i,q,null,ball.pos)<BALL_R-.009 &&
        a.clearLayupHand(i,q,ball.pos))moved=true;
    if(A.floorHands)a.palm(i,A.floorHands,3*i);
  }
  if(moved)a.body.skin();
}
function tryGrab(dt) {
  if (S.phase === 'ft' || S.pendingFT) return; if (ball.state === 'shot' && !(ball.missed && ball.vel.y < 0) && ball.pos.y > 2.0) return; if (S.phase !== 'live' && S.phase !== 'tipoff') return;
  if (ball.state === 'shot') { const bx = Math.sign(ball.pos.x) * BASKET_X; if (hyp(ball.pos.x - bx, ball.pos.z) < 0.5 && ball.pos.y > RIM_H - 0.15) return; }
  const board=ball.state==='shot' || ball.missed;
  const tap=S.poss<0 && S.tip?.res && ball.state==='loose';
  const spill=ball.state==='loose' && (ball.pass?.deflected || ball.pass?.untouched) && !board && !tap;
  const rolling=floorPickup();
  // A tipped pass remains next to the reaching hand even when the
  // deflector cannot grab it again yet. Let the fingers give while
  // the ball is live, without awarding the loose ball a second time.
  const brushed=spill && (ball.pass.carom || ball.poke?.pass && ball.poke.defender);
  if(brushed && brushed.A && !brushed.hidden)laneGrip(brushed,ball.pass,dt);
  // A faster display must not require the ball to get inside the
  // palm before it can be caught. seatPass verifies the actual contact.
  const reach=S.phase!=='live' ? 0 : tap ? .185 : board ? Math.min(.113,8.5*dt)+.05 : 0;
  let best = null, bd = 1e9;
  for (const p of players) {
    if (p.noGrabT > 0 || !p.A || offCourt(p) || ['shoot', 'layup', 'dunk', 'hang', 'pass', 'fall'].includes(p.action)) continue; const d = hyp(p.pos.x - ball.pos.x, p.pos.z - ball.pos.z); if (d > 1.25) continue;
    if(p.action==='dunkcatch' && airborne(p))continue;
    const grab=p.action==='rebound' || p.action==='pickup' || p.action==='dive' || p.action==='save';
    const A=p.act,hot=grab && A && Math.abs(A.ev.grab-p.A.an.f)<1.6;
    // palmGap also samples both palm positions. Reuse that pose for
    // the high hand, instead of transforming both palms three times.
    const gap=palmGap(p),h=_th[0][1]>_th[1][1]?_th[0]:_th[1];
    const dh=Math.min(hyp(h[0]-ball.pos.x,h[1]+.06-ball.pos.y,h[2]-ball.pos.z),
      gap+BALL_R+.03,grab && A && A.c.i.off!=null ? 9 : chest(p).distanceTo(ball.pos));
    if(grab){
      const limit=p.action==='pickup' && !airborne(p) ? Math.max(.09,reach) : .09;
      // A dropped pass may bounce back into the hand just before the
      // authored pickup. Accept early contact only inside the pocket,
      // and let a grazing finger yield until a hand can close.
      const scoop=(spill || rolling) && p.action==='pickup' && A && !airborne(p);
      // A 30 Hz tick can step across the last contact frame while
      // the hand is still descending. Keep tracking for the bottom
      // of the bend. These candidates must meet the pads below.
      const late=rolling && scoop &&
        p.A.an.f>=A.ev.grab && p.A.an.f<=A.ev.grab+3.6 && gap<.05+Math.min(.113,8.5*dt);
      const near=scoop && gap<.061 && A.ev.grab-p.A.an.f<3.3 && p.A.an.f<=A.ev.grab;
      if(!late && ((!hot && !near) || dh>=.42 || !(gap<limit || p.A.an.f>A.ev.grab+.9))){
        if(scoop && gap<.15 && p.A.body.c.build?.parts){
          p.A.seatPass(ball.pos,dt,'brush');
          if(rolling)floorBrush(p.A,A);
        }
        continue;
      }
    }else if(airborne(p)){
      if(dh>=.30)continue;
    }else{
      if(d<.38){
        if(S.gameT-(p.nearBT??-9)>.3)p.nearB0=S.gameT;
        p.nearBT=S.gameT;
      }
      const close=!p.action && reach ? gap<reach : gap<.10 || d<.38 && S.gameT-p.nearB0>.12;
      if(!close || ball.pos.y<=.55 || ball.pos.y>=p.reach+.05 || d>=.8 || hyp(ball.vel.x,ball.vel.z)>=9)continue;
    }
    const sc = dh - p.reb * 0.15 + rand(0, 0.1) - (p.boxing ? 0.08 : 0) + (p.boxedT > 0 ? 0.1 : 0) - (grab ? 0.25 : 0) + ((ball.state === 'shot' || ball.missed) && p.team === ball.lastTeam ? 0.14 - 0.12 * (clubAI(p.team).glass || 0) + 0.09 * Math.max(0, paintD(1 - p.team)) : 0); if (sc < bd) { bd = sc; best = p; }
  }
  if (!best) return;
  if (carryOut(best)) { if (best.team === ball.lastTeam) batBack(best); return; }   // 手碰到了，可是人煞不住會踩出去：自己隊的撥回場內，對手的就讓它出界
  if ((ball.state === 'shot' || ball.missed) && best.boxedT > 0 && airborne(best)) { const bx = players.find(q => q.team !== best.team && q.boxing && hyp(q.pos.x - best.pos.x, q.pos.z - best.pos.z) < 0.7 && hyp(q.pos.x - ball.pos.x, q.pos.z - ball.pos.z) < hyp(best.pos.x - ball.pos.x, best.pos.z - ball.pos.z)); if (bx && Math.random() < 0.35) { ball.state = 'loose'; callFoul(best, bx, 'loose'); return; } }
  if (best.action === 'rebound' && (ball.state === 'shot' || ball.missed) && tipIn(best)) return;
  const floor=rolling && best.action==='pickup';
  if(S.phase==='live' && (tap || board || spill || floor) && (!best.action || best.action==='pickup') &&
     !airborne(best) && best.A.body.c.build?.parts && dt>0){
    // The broad phase also accepts a ball near the chest. On an
    // unassisted standing rebound, complete an actual hand contact
    // before switching from free flight to the holding pose.
    const a=best.A,p=a.contactProbe??=new Float32Array(3);
    // A descending carom may brush the fingers for several ticks
    // before it reaches the pocket. Carry the last visible elbow
    // response into the next reach instead of starting again from
    // the unopposed motion on every short step.
    const falling=!best.action && (board && ball.vel.y<0 || brushed);
    const previous=falling && (best===brushed && ball.pass.brushPalm ||
      Math.abs(S.gameT-a.boardTime-dt)<1e-5 && a.boardHands);
    let h=+(a.handContact(1,p,null,ball.pos)<a.handContact(0,p,null,ball.pos));
    let held=a.seatPass(ball.pos,dt,'offer',h);
    if(!held){
      h^=1;
      held=a.seatPass(ball.pos,dt,'offer',h);
    }
    if(held && previous && spill){
      // A tipped ball can come back to the same open hand. Do not
      // turn a long instant reach into a catch. Give it the next step.
      a.palm(h,p);
      const j=3*h;
      if(Math.hypot(p[0]-previous[j],p[1]-previous[j+1],p[2]-previous[j+2])>12*dt){
        held=false;a.pendingGive=false;
        if(a.easePalm(h,previous,9.5*dt,j,true))a.body.skin();
      }
    }
    if(!held && previous){
      let moved=false;
      for(let j=0;j<2;j++)if(a.handContact(j,p,null,ball.pos)<BALL_R-.01 &&
         a.easePalm(j,previous,6.5*dt,j*3,true))moved=true;
      if(moved)a.body.skin();
    }
    a.seatPass(ball.pos,dt,'brush',held?h^1:-1);
    // A descending rebound can brush the open guide hand before
    // either palm can support it. Unload the wrist even on a miss.
    if(board || spill || floor){
      const other=a.clearLayupHand(h^1,p,ball.pos,null,dt);
      const free=!held && a.clearLayupHand(h,p,ball.pos,null,dt);
      if(other || free)a.body.skin();
      if(floor){
        floorBrush(a,best.act,held?h:-1);
        // At full reach a brush can finish seating the pads after
        // the first grip solve. Count only an actual skin contact
        // inside the usual 17 cm pocket, not the end of the clip.
        for(let j=0;j<2 && !held;j++){
          if(Math.abs(a.handContact(j,p,null,ball.pos)-BALL_R)>.009)continue;
          a.palm(j,p);
          if(hyp(p[0]-ball.pos.x,p[1]-ball.pos.y,p[2]-ball.pos.z)<.17){
            h=j;held=true;a.pendingGive=true;
          }
        }
      }
      if(!held){
        if(falling){
          const palms=a.boardHands??=new Float32Array(6);
          for(let j=0;j<2;j++){
            if(a.handContact(j,p,null,ball.pos)<BALL_R-.010)
              a.seatPass(ball.pos,dt*.75,'brush',j);
            a.palm(j,palms,j*3);
          }
          a.boardTime=S.gameT;
        }
        return;
      }
      // The free fingers may be between the chest and a descending
      // rebound. Let them give before transferring the ball to a hold.
      if(a.handContact(h^1,p,null,ball.pos)<BALL_R-.012){
        a.yieldToBall(h^1,ball.pos,dt*.5);
        if(a.handContact(h^1,p,null,ball.pos)<BALL_R-.017){
          a.pendingGive=false;
          return;
        }
      }
    }
    if(tap){
      // A tap drops between both hands. Fingertips can already be
      // in its path several samples before either palm can secure it.
      // Let the unladen hands yield, without awarding possession.
      const tip=S.tip,id=best.team*5+best.idx;
      const hands=tip.palms??=[new Float32Array(3),new Float32Array(3)];
      const same=tip.reaching===id && Math.abs(ball.freeT-tip.reachT-dt)<.00001;
      for(let j=0;j<2;j++){
        if(held && j===h)continue;
        a.yieldToBall(j,ball.pos,dt,same?hands[j]:null);
        if(!held)a.palm(j,hands[j]);
      }
      if(!held){
        tip.reaching=id;tip.reachT=ball.freeT;
        return;
      }
    }
    if(best.action==='pickup' && best.act)best.act.collect=new Float32Array(9);
  }
  if(ball.pass?.untouched && !touchInbound(best))return;
  giveBall(best,board?'rebound':'loose');
}
