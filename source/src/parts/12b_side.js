
// ================= 場邊人員：裁判、板凳、教練、啦啦隊、吉祥物 =================
// 全部是真人比例的骨架動作：走路用動作匹配，站、坐、拍手、手勢播整段動作，一段接一段不重複
const staff = [];
function makeStaff(model, x, z, yaw, o = {}) { const p = { staff: true, model, team: o.team ?? -1, num: staff.length, A: null, pos: V3(x, 0, z), vel: V3(), facing: yaw, jy: 0, action: null, spd: 1, sta: 1, home: V3(x, 0, z), homeYaw: yaw, scale: 1, amb: null, ...o }; staff.push(p); return p; }
const refs = [makeStaff('rf', 0, -HZ - 0.6, 0, { kind: 'ref', role: 0 }), makeStaff('rf', HX + 0.6, 3.2, -Math.PI / 2, { kind: 'ref', role: 1, tone: 0xeee2d8 }), makeStaff('rf', 5, HZ + 0.5, Math.PI, { kind: 'ref', role: 2, tone: 0xdccdc2 })], referee = refs[0];
function attachStaff(p) { const c = CH[p.model]; if (!c || p.A) return; const t = p.team < 0 ? null : PALETTE[S.colors[p.team]], m = charMaterial(c, { coach:p.coach, pri: t ? t.color : p.pri || 0xffffff, trim: t ? t.trim : p.trim || 0xffffff, cut: p.wear ? c.jp[1] + 0.05 : 0, nk: p.wear && p.v === 'A' ? 0xc99a78 : 0, legs: p.wear ? [c.jp[1] + 0.05, 0x1b1d24] : null }); p.face = new Face(m, p.num * 3); if (p.tone) m.color.set(p.tone); p.A = new Actor(db, c, m, sets, 200 + p.num * 7); p.A.body.group.visible = false; scene.add(p.A.body.group); p.A.an.place(p.pos.x, p.pos.z, p.facing); if (p.kind === 'coach') p.A.coach=p.coach; if (p.kind === 'dancer') p.A.hands = ['fist', 'fist']; if (p.hairDo && HAIRF[p.hairDo.style]) p.hair = new Hair(HAIRF[p.hairDo.style], c, p.A.body, p.hairDo); if (p.kind === 'caster') wearHeadset(p); }
// 播放循環片段（坐、站、鼓掌…）；name=null＝回到一般走動
const HANDS = { rFoul: [0, 'fist'], rThree: ['open', 'open'], rTwo: [0, 'point'], rOut: ['open', 'open'], cYell: [0, 'point'], cFist: [0, 'fist'], cShout: ['open', 'open'], cClap: ['open', 'open'], cAngry: ['open', 'open'], bUp3: ['open', 'three'], bUpA: ['fist', 'fist'], bWave: [0, 'fist'], bClap: ['open', 'open'], bDrink: [0, 'ball'], cBoard: ['ball', 'point'] };
const FOLDS = { cArms: 1, bBack: 1 };
function amb(p, name, o = {}) {
  const an = p.A.an; if (!name) p.A.seat = null; if (!name || !db.by[name]) { p.A.fold = null; if (p.amb) { p.amb = null; if (an.act) an.endAct(); an.hipY = 0; an.hl = 0.1; if (p.kind !== 'dancer') p.A.hands = null; } return; }
  if (p.amb !== name || !an.act) { const first = p.amb !== name, c = db.by[name], r = first && !o.from0 ? Math.floor(rand(0, Math.max(1, c.l * 0.7))) : o.start || 0; p.amb = name; an.hl = o.hl || 0.12; an.play(name, { from: r, to: o.to, rate: (o.rate || 1) * (o.sync ? 1 : rand(0.95, 1.05)), key: o.tgt ? c.l - 6 : null, tgt: o.tgt, gain: 1.2, mir: o.mir, hold: o.hold }); an.act.amb = true; if (name === 'bChin2' || name === 'bHide') an.act.flat = true; if (o.tgt) an.act.key = c.s + c.l - 6; p.cel = c.j && (c.j.hd || c.j.lk != null) ? { O: an.act, H: (c.j.h || ['relax', 'relax']).map(handSeq), mir: !!o.mir, J: c.j, s: c.s, full: 1 } : null; if (!o.bench && !p.coach && c.j && c.j.fx && p.face) emo(p, pick(c.j.fx), Math.min(3, c.l / 30), 1, 0.1); if (p.kind !== 'dancer') { const h = HANDS[name] || (c.j && c.j.h); p.A.hands = h && !(!p.coach && p.model === 'co1' && h.some(x => x === 'fist' || x === 'point')) ? (o.mir ? [h[1], h[0]] : h) : null; } }
  p.A.fold = !p.coach && FOLDS[name] ? (p.foldS ||= { s: Math.random() < .5 }) : null; an.hipY = o.hipY || 0;
}
const ambOn = p => !!(p.amb && p.A.an.act && p.A.an.act.amb), seq = (p, name, o) => { p.amb = null; amb(p, name, { from0: true, hl: 0.2, ...o }); };
function pickW(L, not) { let t = 0; const M = L.filter(x => x[0] !== not && db.by[x[0]] || x[0] === 'walk'); for (const x of M) t += x[1]; let r = Math.random() * t; for (const x of M) if ((r -= x[1]) <= 0) return x[0]; return M[0][0]; }
function turnTo(p, yaw, dt) { const a = p.A.an.root, e = wrap(yaw - a.yaw); if (Math.abs(e) > 0.02) a.yaw = wrap(a.yaw + clamp(e, -1.2 * dt, 1.2 * dt)); }

// ---- 裁判三人組：後方裁判跟在球後面、底線裁判先跑到底線、邊線裁判在罰球線延伸處；攻守交換時前兩位互換 ----
const SIG2 = { block: 'sgBlock', charge: 'sgCharge', reach: 'sgHand', shoot: 'sgHand', loose: 'sgHand' };
function refSignal(k, o = {}) { if (S.phase === 'contest3') return; let best = refs[0], bd = 1e9; for (const r of refs) { if (!r.A) continue; const d = hyp(r.pos.x - ball.pos.x, r.pos.z - ball.pos.z) + (r.role === 2 ? 3 : 0); if (d < bd) { bd = d; best = r; } } best.sig = { k, n: 0, dir: o.dir }; }
// 裁判伸手指的方向：dir＝接下來進攻的方向（世界座標 x 正負）；clip 本身用右手指
const sigMir = (r, dir) => dir != null && Math.sign(-Math.cos(r.facing) || 1) !== dir;
function refClips(r) { const g = r.sig, k = g.k; if (SIG2[k]) return ['rFoul', SIG2[k]]; if (k === 'travel') return ['rTravel']; if (k === 'goal3') return ['rThree']; if (k === 'goal') return ['rTwo']; return ['rOut']; }
// 裁判走線外：從邊線到底線、從底線到邊線都繞過轉角，不斜穿球場（人已經在場內時直接走出去）
function refWay(r, tx, tz) {
  const x = r.pos.x, z = r.pos.z, side = Math.abs(z) > HZ - 0.6, base = Math.abs(x) > HX - 0.6;
  if (Math.abs(tx) > HX && side && Math.abs(x - tx) > 1.6) return [Math.sign(tx) * (HX + 0.5), Math.sign(z) * (HZ + 0.42)];
  if (Math.abs(tz) > HZ && base && Math.abs(z) < HZ - 1.2) return [Math.sign(x) * (HX + 0.6), Math.sign(tz) * (HZ + 0.6)];
  return null;
}
function updateReferee(dt) {
  const s = S.poss >= 0 ? S.attack[S.poss] : S.refS || 1, bx = ball.pos.x, bz = ball.pos.z; if (s !== S.refS && S.phase !== 'ft' && !(S.rb && S.rb.ft)) { if (S.refS) for (const r of refs) if (r.role > 0) r.role = 3 - r.role; S.refS = s; }   // 換邊：底線裁判變成同一側邊線的追蹤裁判、那一側邊線的裁判跑去另一頭底線，對面邊線的裁判留在自己那條線（NBA 三人制的走法）
  // 跳球結束：三位裁判各自去最近的位置（底線、兩條邊線），拋球的人不會從人群裡一路跑到底線
  if (S.phase === 'tipoff') S.refTip = true; else if (S.refTip && S.poss >= 0) {
    S.refTip = false; const at = [[s * (HX - 9.4), -HZ - 0.3], [s * (HX + 0.6), 2], [s * (HX - 5.6), HZ + 0.4]], cost = q => q.reduce((c, role, i) => c + hyp(refs[i].pos.x - at[role][0], refs[i].pos.z - at[role][1]) ** 2, 0);
    let b = null; for (const q of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) if (!b || cost(q) < cost(b)) b = q; b.forEach((role, i) => { refs[i].role = role; });
  }
  const tip = S.phase === 'tipoff', ft = S.phase === 'ft' ? S.ft : null, fs = ft ? S.attack[S.ft.team] : s, shot3 = ball.state === 'shot' && ball.shot && ball.shot.three && !ball.missed ? ball.shot : null;
  refs.forEach((r, i) => { if (!r.A || r.hidden) return; let tx, tz, w = null; const an = r.A.an;
    if (S.phase === 'timeout' || S.phase === 'break') { tx = [-2.75, 2.35, 3.15][i]; tz = -HZ - 0.5 - (i === 2 ? 0.2 : 0); } /* 站在記錄台兩側，不擋到轉播台 */
    else if (tip) { if (r === referee) { if (r.amb) w = 'toss'; else { tx = 0; tz = -HZ - 0.3; } } else { tx = i === 1 ? -6.5 : 6.5; tz = i === 1 ? -HZ - 0.3 : HZ + 0.4; } }
    else if (r.role === 1) { const adm = ft && S.ft.stage !== 'aim' && S.ft.stage !== 'flight'; tx = adm ? fs * (HX - 0.75) : fs * (HX + 0.62); tz = adm ? 0.7 : ft ? 3.2 : clamp(bz * 0.5 + 2.6, -1.4, 5.2); if (S.phase === 'inbound' && S.ib && Math.abs(S.ib.spot.x - tx) < 1.5 && Math.abs(S.ib.spot.z - tz) < 1.8) tz = S.ib.spot.z + 2.2; }
    else if (r.role === 0) { tx = ft ? fs * (HX - 8.6) : S.fc ? fs * (HX - 9.4) + clamp((bx - fs * 7) * 0.3, -1.4, 1.4) : clamp(bx - s * 3.2, -12.6, 12.6); tz = -HZ - 0.32; if (S.ib && S.phase === 'inbound' && hyp(S.ib.spot.x - tx, S.ib.spot.z - tz) < 1.6) tx += (tx < S.ib.spot.x ? -1 : 1) * 1.8; }
    else { tx = ft ? fs * (HX - 6) : S.fc ? fs * (HX - 5.6) : clamp(bx + s * 1.4, -8.5, 8.5); tz = HZ + 0.42; if (S.ib && S.phase === 'inbound' && hyp(S.ib.spot.x - tx, S.ib.spot.z - tz) < 1.6) tx += 1.9; }
    const rs = rbSpot(r); if (rs) { tx = rs[0]; tz = rs[1]; } else if (S.refCut && !w) { r.sig = r.argue = r.arm = null; amb(r, null); setPos(r, tx, tz, dirTo({ pos: { x: tx, z: tz } }, bx, bz)); }   /* 畫面切回球場：另外兩位裁判也直接在自己的位置上，不會從記錄台邊穿過球場跑過去 */
    // 手勢
    const g = r.sig; if (g && !w) { const C = refClips(r); if (!ambOn(r) || (g.n === 0 && !g.on)) { if (g.n < C.length) { g.on = true; const n = C[g.n++], mir = (n === 'rOut' || n === 'rTravel') && sigMir(r, g.dir); seq(r, n, { hl: 0.13, mir, start: n === 'rThree' ? 66 : n[0] === 's' ? 6 : 0 }); } else { r.sig = null; amb(r, null); } } w = 'sig'; }
    else if (!w && shot3 && r.role !== 1 && !r.amb && (r.role === 0) === (shot3.shooter.pos.z < 1.5)) { seq(r, 'rThree', { hl: 0.14, start: 8, hold: { f: db.by.rThree.s + 32, r: 0.02 } }); r.arm = shot3; }
    if (r.arm) { if (ball.shot !== r.arm || ball.missed || ball.state !== 'shot') { r.arm = null; if (r.amb === 'rThree' && an.act && !r.sig) { an.act.hold = null; an.act.to = db.by.rThree.s + 58; } } w = w || 'arm'; }
    if (r.argue && !w && !g) { const q = r.argue; q.t -= dt; q.w -= dt; if (q.t <= 0 || S.phase === 'live' || S.phase === 'inbound') { r.argue = null; if (r.amb) amb(r, null); } else if (q.w <= 0) { w = 'talk'; if (!q.on) { q.on = true; seq(r, pick(['gCalm', 'gNo', 'aOpen', 'eShrug2', 'aHands', 'hBack', 'aSelf', 'gEyes', 'tSmall'].filter(n => db.by[n])), { hl: 0.2, tgt: null }); } else if (!ambOn(r)) { r.argue = null; amb(r, null); } } }
    if (r.amb === 'rThree' && ambOn(r)) w = w || 'arm'; if (r.amb && !ambOn(r) && !r.sig) amb(r, null);
    const offering=ft && ft.b?.has && r===ftRef();
    // After collecting a miss the lead can stop facing the baseline.
    // Step around a planted foot to square up before the bounce. The
    // tiny yaw correction used by an idle pose can take ten seconds.
    if(offering && !w && !ft.b.serve){
      const b=ft.b;
      const behind=Math.abs(wrap(dirTo(r,ft.shooter.pos.x,ft.shooter.pos.z)-r.facing));
      // Let the last walking stride finish before planting a pivot.
      b.settled=speedOf(r)<.25 && !r.going && behind>.51 ? (b.settled||0)+dt : 0;
      an.pvOn=!!an.pvS?.st || b.settled>.14;
    }else if(an.pvOn)an.pvOn=false;
    if(!an.pvOn && an.pvH>=0)an.pvH=-1;
    // The lead can still be sprinting to the baseline on an early
    // foul. Open toward the return pass and brake before the catch,
    // then turn down court once both hands have absorbed the ball.
    const back=S.rb?.ft && S.rb.r===r ? S.rb : null;
    const collect=back && (back.st==='pass' || back.st==='air' || back.st==='ref');
    if (r.A.bl.on && !offering && !(S.rb && S.rb.r === r)) r.A.drop(); if (!(S.rb && S.rb.r === r && S.rb.st === 'air')) r.A.reach[0] = r.A.reach[1] = null;
    if(back?.st==='loose' && (back.ask || back.cu)){
      // For a return from beyond the court the cut hides the fetch,
      // but the official must already have both hands ready on return.
      const H=rbHands(r,1,ft?.shooter.pos || S.next?.shooter?.pos || ball.pos);
      r.A.reach[0]=H[0];r.A.reach[1]=H[1];
    }
    if (!w) { let dodge = false; for (const p of players) { if (rs || dodge || !p.onCourt) continue; const dx = tx - p.pos.x, dz = tz - p.pos.z, ex = dx - p.vel.x * 0.45, ez = dz - p.vel.z * 0.45; if (hyp(dx, dz) < 0.9 || hyp(ex, ez) < 1.15 || hyp(r.pos.x - p.pos.x - p.vel.x * 0.3, r.pos.z - p.pos.z - p.vel.z * 0.3) < 0.95) { tz += tz > 0 || r.role === 1 ? 0.8 : -0.5; dodge = true; } }   /* 有球員衝過來（救球、撲球、踩出界）：提早往外讓開，不會被穿過去 */
      // Go around the outside of the two rebounders instead of
      // queuing behind one on the way in from the sideline.
      const corner=offering && Math.abs(r.pos.z)>KEY_HALF+.05 && fs*r.pos.x<HX-1.32;
      if(corner)tz=Math.sign(r.pos.z)*(KEY_HALF+1.66);
      const via = !rs && !dodge && S.phase !== 'timeout' && S.phase !== 'break' ? refWay(r, tx, tz) : null; if (via) { tx = via[0]; tz = via[1]; }
      const d = hyp(tx - r.pos.x, tz - r.pos.z) + (via ? 6 : 0), v = dodge && d > 0.15 ? 3.4 : d > 6 ? 5.8 : d > 2.4 ? 4 : 1.6; if (r.amb) amb(r, null);
      const speed=!corner && !(dodge && d>.15) && d<1 && !(r.going && d>.3) ? 0 : v;
      const face=collect && back.st!=='pass' ? dirTo(r,back.from.x,back.from.z) :
        S.phase==='timeout' || S.phase==='break' ? [.35,.5,-.9][i] :
        offering ? dirTo(r,ft.shooter.pos.x,ft.shooter.pos.z) : dirTo(r,bx,bz);
      walkTo(r,tx,tz,collect?Math.min(speed,1.1):speed,face,false,collect);
      r.going=d>.35 && (r.going || d>1);
      r.A.setMode(collect && back.st==='ref' || offering && !speed ? 'hold' : 'free');
    }
    r.A.look = offering ? headOf(ft.shooter,ft.b.sight??=V3()) : w === 'talk' && r.argue ? headOf(r.argue.q, _hd).clone() : w === 'sig' || S.phase === 'timeout' ? null : ball.pos; stepActor(r, dt);
    if (w === 'talk' && r.argue) turnTo(r, dirTo(r, r.argue.q.pos.x, r.argue.q.pos.z), dt * 2); else if (w === 'sig' || w === 'arm') turnTo(r, Math.abs(r.pos.x) > HX ? dirTo(r, 0, 0) : r.pos.z < 0 ? 0 : Math.PI, dt * 1.5); });
  S.refCut = false; refBodies(dt);
  // The lead sometimes collects the return near midcourt. Resolve
  // contact *after* players and officials have stepped around each
  // other, including the handoff tick before the walk to the line.
  if(ft?.b?.has){
    const r=ftRef();
    if(r?.A.bl.on)ftServe(r,ft.b,dt);
  }else if(S.rb?.ft){
    const R=S.rb,a=R.r.A;
    if(R.st==='ref' && a.bl.on)ftServe(R.r,R,dt);
    else if(R.st==='air' && R.T-R.t<.12)a.seatPass(ball.pos,dt,'brush');
  }
  if(tip && !S.tip.tossed && referee.A)holdToss();
}

// ---- 板凳球員：前傾看球、靠著椅背、拍手、聊天、擦汗、喝水；好球跳起來慶祝再坐下 ----
const SEAT_H = 0.46, SITS = [['bLean', 5], ['bBack', 3], ['bTalk', 2], ['bClap', 1.2], ['bTowel', 0.7], ['bDrink', 0.7], ['bElbow', 3], ['bChinL', 1.2], ['bWideS', 2], ['bPropB', 1.5], ['bChin2', 1], ['bClaspK', 1.6], ['bFold', 1.2], ['bChinR', 1.4], ['bAnkle', 1.2], ['bChat', 1.6], ['bHide', 0.12]];
const seatOpt = (p, n, c) => ({ hipY: SEAT_H + 0.155 - (db.by[n].sit || 0.56) * p.A.k, tgt: { x: c.x, z: c.z + (n === 'bBack' || n === 'bDrink' ? 0.09 : 0.04), yaw: 0 }, hl: 0.24 });
// 場邊的人幾格算一次：畫面裡 k 格一次、畫面外 6 格一次；回傳這一格要走幾格的時間（0＝這格不算）
const beat = (p, n, k) => { const m = p.A.body.seen === false ? 6 : k; return n % m === 0 ? m : 0; };
import {BenchWatch,benchCue} from './bench-reaction.js';
const benchWatch=new BenchWatch();
function updateBench(dt) {
  if (globalThis.LITE) return;   // 測試用：大量對打時不算板凳的動作
  const event=benchWatch.read(S,ball,rally);
  const beatId=event ? (S.score[0]+S.score[1]+S.quarter)%5 : 0;
  S.benchT = (S.benchT || 0) + 1; for (let t = 0; t < 2; t++) roster[t].forEach((p, i) => {
    if(p.onCourt || p.hidden || !p.A || p.walkTo || p.chair<0 || S.phase==='timeout'){
      if(p.react)p.react=null;
      if(p.benchLook)p.benchLook=null;
      if(p.onCourt || p.hidden || !p.A)return;
    }
    if (p.chair < 0) { const c = benchSeat(p); if (!p.walkTo) { setPos(p, c.x, c.z + 0.05, 0); p.A.an.fresh = true; } }
    if (S.phase === 'timeout') { const c = (t === 0 ? -1 : 1) * 6.4, a = i / 5 * Math.PI * 2 + 0.6; amb(p, null); walkTo(p, c + Math.cos(a) * 1.75, -(HZ + 0.7) + Math.sin(a) * 1.05, 2.2, Math.atan2(c - p.pos.x, -(HZ + 0.7) - p.pos.z)); p.A.look = null; p.react = null; p.walkTo = CHAIRS(t)[p.chair]; p.A.setMode('rest'); stepActor(p, dt); return; }
    const c = CHAIRS(t)[p.chair]; if (p.walkTo) { const d = hyp(p.walkTo.x - p.pos.x, p.walkTo.z + 0.42 - p.pos.z); if (d > 0.3) { amb(p, null); walkTo(p, p.walkTo.x, p.walkTo.z + 0.42, 1.9, 0, true); p.A.look = null; stepActor(p, dt); return; } p.walkTo = null; seq(p, 'bUp3', { ...seatOpt(p, 'bUp3', c), start: 112 }); }
    if(event && (event.kind!=='recovery' || event.secured===t)){
      const profile=reactionsOf(p)?.profile;
      if(profile){
        p.react=benchCue(event,profile,t,p.chair,beatId);
        p.benchLook=null;
      }
    }
    const cue=p.react;
    if(cue && (cue.t-=dt)<=0){
      p.react=null;
      const r=reactionsOf(p);
      if(cue.bench){
        const card=cue.context && r?.choose(cue.context);
        if(card && p.face?.respond(card,1.45,3))r.played(card,S.gameT);
        else if(cue.face)p.face?.play(cue.face,1.23,3,.095);
        if(cue.look)p.benchLook={to:cue.look,until:S.gameT+1.06};
        // A standing player must finish the authored descent before a
        // seated pose can take over. Never snap a rising hip to the seat.
        if(!ambOn(p) || (p.amb!=='bUp3' && p.amb!=='bUpA')){
          seq(p,cue.n,{...seatOpt(p,cue.n,c),hl:.17,bench:true,sync:true,
            start:cue.start,to:cue.to,rate:cue.rate,mir:cue.mir});
          if(!p.cel){p.A.hd=null;p.A.lkw=1}
        }
      }else{
        const card=cue.cheer && r?.choose('rally');
        if(card && p.face?.respond(card,1.4,3))r.played(card,S.gameT);
        seq(p,cue.n,{...seatOpt(p,cue.n,c),hl:.16});
      }
    }
    if (!ambOn(p)) { const n = pickW(SITS, p.amb), first = !p.amb; seq(p, n, { ...seatOpt(p, n, c), start: first ? Math.floor(rand(0, db.by[n].l * 0.7)) : 0 }); if (first) p.A.an.fresh = true; }
    const gaze=p.benchLook;
    if(gaze && (S.gameT>=gaze.until || !gaze.to.onCourt || gaze.to.hidden || !gaze.to.A))p.benchLook=null;
    p.A.look=p.benchLook ? headOf(gaze.to,p.benchPoint??=V3()) :
      p.amb==='bTalk'||p.amb==='bTowel'||p.amb==='bHide'?null:ball.pos;
    const up = p.amb === 'bUpA' || p.amb === 'bUp3'; p.A.seat = up ? null : (p.sitP ||= { z: 0, y: 0.95 }); p.sitP && (p.sitP.z = c.z - 0.185); const n = up && p.A.body.seen !== false ? 1 : beat(p, S.benchT + i + t * 5, 3); if (n) stepActor(p, dt * n);
  });
}
function benchReact(team, big) {
  const level=rally.level(team,S.gameT);
  for(const q of roster[team]){
    if(q.onCourt||q.hidden||q.chair<0||q.react)continue;
    const r=reactionsOf(q),a=r?.profile;
    const normal=Math.random()<(big?.85:.30);
    const rise=level>.25 && a && level+.48*a.fire>.64;
    if(!normal&&!rise)continue;
    const take=normal?(big?pick(['bUpA','bUp3']):'bClap'):'bClap';
    const delay=normal?rand(.05,big?.5:.8):.28;
    q.react={n:rise?(a.fire>.65?'bUpA':level>.8?'bUp3':'bClap'):take,
      t:rise?.08+.32*(1-a.fire)+.062*(q.chair%4):delay,cheer:rise};
  }
}

// ---- 教練：抱胸、插腰、蹲著看、拍手、指揮、抗議、握拳、抱頭；暫停時拿戰術板畫戰術 ----
import {COACHES,readBench,nextSignal,benchFace} from './bench-coach.js';
const coaches = [0,1].map(side=>{
  const coach=COACHES[S.clubs[side]];
  return makeStaff(coach.model,(side?1:-1)*3.3,-(HZ+1.15),0,{kind:'coach',side,coach});
});
function changeCoaches(){
  for(const c of coaches){
    const next=COACHES[S.clubs[c.side]];
    if(next===c.coach)continue;
    if(c.A){
      const b=c.A.body;
      scene.remove(b.group);
      b.mat.dispose();
      b.sk.boneTexture.dispose();
      // Geometry and atlas also belong to photographers and the table.
      c.A=c.face=c.cel=c.foldS=null;
    }
    c.model=next.model;c.coach=next;
    c.amb=c.read=c.react=c.tx=c.voice=c.emq=null;
    c.wait=c.elapsed=c.cycle=0;
    c.pos.copy(c.home);c.facing=c.homeYaw;
    attachStaff(c);
  }
}
function coachReact(t,n,p=1){
  const c=coaches[t];
  if(c?.A && Math.random()<p)c.react={n,t:rand(.1,.38)};
}
function cueCoach(c,name,read){
  const quick=read==='retreat' || read==='hurry' || read==='switch';
  const settle=c.amb==='cCrouch' || name==='cCrouch' || c.amb==='cBoard';
  c.tx=null;
  seq(c,name,{hl:settle?.35:.18,rate:c.coach.tempo*(quick?1.08:1),sync:true});
  c.read=read;c.cycle=(c.cycle||0)+1;
  c.wait=read==='reaction'?1.5:quick?1.12:1.46;
  c.elapsed=0;
}
function updateCoach(c,i,dt){
  const s=i?1:-1,huddle=S.phase==='timeout' || S.phase==='break';
  const a=c.A,root=a.an.root;
  let yaw=0;
  c.elapsed=(c.elapsed||0)+dt;
  c.wait=Math.max(0,(c.wait||0)-dt);
  if(huddle){
    const x=s*6.4,z=-(HZ+.6);
    if(hyp(c.pos.x-x,c.pos.z-z)>(c.amb==='cBoard'?1.2:.4)){
      amb(c,null);walkTo(c,x,z,1.9,0,true);
    }else if(c.amb!=='cBoard' || !ambOn(c)){
      seq(c,'cBoard',{tgt:{x,z,yaw:0},hl:.23});
    }
    c.tx=c.react=null;c.read='board';c.wait=0;
    a.look=null;
  }else{
    const read=readBench(c,S,ball);
    const change=c.read!==read && read!=='glass';
    const active=S.phase==='live' || S.phase==='inbound';
    if(c.react && (c.react.t-=dt)<=0){
      cueCoach(c,c.react.n,'reaction');c.react=null;
    }else if(c.tx==null && (!ambOn(c) || !c.wait && change || c.elapsed>3.8)){
      // Pace towards the end of the floor that needs attention,
      // inside the technical area. Stop to call a screen or a switch.
      const mark=s*clamp(Math.abs(ball.pos.x)*.49+2.25,3.05,6.25);
      const step=active && (read==='guard' || read==='set') &&
        c.amb!=='cBoard' && c.cycle%3===2 && Math.abs(mark-c.pos.x)>1.15;
      if(step){amb(c,null);c.tx=mark;c.read=read;c.cycle++;c.elapsed=0}
      else cueCoach(c,nextSignal(c,read),read);
    }
    if(c.tx!=null){
      const d=hyp(c.pos.x-c.tx,c.home.z-c.pos.z);
      if(d<.26 || c.elapsed>2.5 || change && c.elapsed>.54)c.tx=null;
      else walkTo(c,c.tx,c.home.z,1.33,0,true);
    }
    a.look=ball.pos;
    yaw=clamp(Math.atan2(ball.pos.x-c.pos.x,Math.max(.6,ball.pos.z-c.pos.z))*.7,-.96,.96);
  }
  if(c.amb){
    turnTo(c,yaw,dt);
    root.z+=clamp((huddle?-(HZ+.6):c.home.z)-root.z,-.27*dt,.27*dt);
  }
  a.setMode('free');
  stepActor(c,dt);
}
function sidelineStep(c,i,dt){
  if(!c.A || c.hidden){c.due=0;return}
  // Advance by elapsed time once. The old nested decimation passed
  // twice the elapsed time even for an on-camera coach.
  const near=c.A.body.seen!==false && c.pos.distanceToSquared(camera.position)<100;
  const interval=c.A.body.seen===false ? 1/12 : near ? 1/60 : 1/30;
  const step=(c.due||0)+dt;
  if(step+1e-6<interval){c.due=step;return}
  c.due=0;
  updateCoach(c,i,step);
}

// ---- 啦啦隊（拿彩球）、吉祥物 ----
const dancers = []; let mascot = null;
// 啦啦隊六個人各自的髮型（模型是光頭，頭髮另外長，跳舞時會甩）：髮型、髮根色、髮尾色、髮圈／緞帶色
const DHAIR = [['queen', 0x17110e, 0x2c1e17, 0xf2f2f2], ['shortpony', 0x231610, 0x3a261b, 0x1f4fd0], ['ace', 0x15100d, 0x2a1c15, 0x1f4fd0], ['samurai', 0x1c130f, 0x33231a, 0xf2f2f2], ['violet', 0x2a1a12, 0x4a3122, 0xf2f2f2], ['shadow', 0x15100d, 0x2a1c15, 0x1f4fd0]];   // 都是綁起來的髮型：舉手、跳起來時不會和手臂、肩膀打架
if (params.get('dh')) params.get('dh').split(',').forEach((n, i) => { if (n && DHAIR[i]) DHAIR[i][0] = n; });   // 測試用：?dh=髮型,髮型…
for (let i = 0; i < 6; i++) { const s = i < 3 ? -1 : 1, k = i % 3, row = i % 2, col = Math.floor(i / 2); const d = makeStaff(i % 2 ? 'ch4' : 'ch3', s * (HX + 1.35 + (k === 1 ? 0.25 : 0)), -2.9 - k * 1.25, s > 0 ? -1.15 : 1.15, { team: 0, kind: 'dancer', hairDo: { style: DHAIR[i][0], base: DHAIR[i][1], tip: DHAIR[i][2], ribbon: DHAIR[i][3] } }); d.spot = V3((col - 1) * 2.6 + (row ? 1.3 : 0) - 0.65, 0, row ? -1.1 : 1.0); dancers.push(d); }
mascot = makeStaff('ms', HX + 1.7, 3.4, -1.9, { team: 0, kind: 'mascot' }); mascot.spot = V3(5.0, 0, 0.6);   // 站旁邊，不擋啦啦隊
// ---- 底線攝影記者：跪著或坐著拍，鏡頭跟著球轉，沒球的時候放下來看照片；好球時閃光燈此起彼落 ----
const PH_CLIP = { pKneel: [58, 128], pSit: [2, 62] };
const photogs = [[-1, 2.15, 'pSit', 'co2', 0xffffff], [-1, 4.55, 'pKneel', 'co1', 0xd9cfc8], [1, 1.95, 'pKneel', 'co2', 0xe8ddd4], [1, 5.75, 'pSit', 'co1', 0xffffff]].map(([s, z, clip, m, tone], i) => { const p = makeStaff(m, s * (HX + 1.98), z, -s * Math.PI / 2, { kind: 'photo', tone }); p.clip = clip; p.cw = 1; p.ct = 3 + i * 2; p.aim = p.homeYaw; p.fl = []; p.cam = { p: V3(0, -5, 0), d: V3(0, 0, 1) }; return p; });
function photoFlash(big) { for (const p of photogs) for (let i = 0, n = big ? 1 + (Math.random() * 3 | 0) : Math.random() < 0.35 ? 1 : 0; i < n; i++) p.fl.push(rand(0.05, 1.5)); }
function updatePhoto(p, dt) {
  const R = PH_CLIP[p.clip], an = p.A.an, live = S.phase === 'live' || S.phase === 'ft' || S.phase === 'tipoff'; if (!ambOn(p)) seq(p, p.clip, { start: R[0], to: R[1], rate: 0.6, hl: 0.35 });
  p.ct -= dt; if (p.ct < 0) { p.low = !p.low && !(live && ball.pos.x * p.pos.x > 0); p.ct = p.low ? rand(1.6, 3.4) : rand(5, 13); } else if (p.low && live && ball.pos.x * p.pos.x > 0) p.low = false; p.cw = lerp(p.low ? 0 : 1, p.cw, damp(0.13, dt));
  const b = p.A.body.P, y0 = p.homeYaw, a = clamp(wrap(dirTo(p, ball.pos.x, ball.pos.z) - y0), -1, 1); p.aim += wrap(y0 + a - p.aim) * (1 - damp(0.16, dt)); turnTo(p, y0 + a * 0.75, dt);
  const hd = BN.Head * 3, ch = BN.UpperChest * 3, sy = Math.sin(p.aim), cy = Math.cos(p.aim), d = hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z), el = clamp((ball.pos.y - b[hd + 1]) / Math.max(2, d), -0.2, 0.5) * p.cw - 0.5 * (1 - p.cw), ce = Math.cos(el), C = p.cam; C.d.set(sy * ce, Math.sin(el), cy * ce);
  const w = p.cw, ex = b[hd] + sy * 0.215, ey = b[hd + 1] + 0.055, ez = b[hd + 2] + cy * 0.215, lx = b[ch] + sy * 0.34, ly = b[ch + 1] - 0.14, lz = b[ch + 2] + cy * 0.34; C.p.set(lerp(lx, ex, w), lerp(ly, ey, w), lerp(lz, ez, w));
  p.A.reach[1] = { x: C.p.x - cy * 0.085, y: C.p.y - 0.01, z: C.p.z + sy * 0.085, w: 1, hl: 0.02, n: [cy, 0, -sy] }; p.A.reach[0] = { x: C.p.x + C.d.x * 0.1 + cy * 0.012, y: C.p.y + C.d.y * 0.1 - 0.075, z: C.p.z + C.d.z * 0.1 - sy * 0.012, w: 1, hl: 0.02, n: [0, 1, 0] };
  p.A.look = p.low ? C.p : ball.pos; stepActor(p, dt); p.flash = 0; for (let i = p.fl.length - 1; i >= 0; i--) { p.fl[i] -= dt; if (p.fl[i] <= 0) { p.fl.splice(i, 1); p.flash = 1; } }
}
// ---- 記錄台：計時、記錄人員打字、交談，視線跟著比賽 ----
const desk = [['rf', -2.95, 0xffffff], ['co2', 2.95, 0xf2e8e0]].map(([m, x, tone]) => { const p = makeStaff(m, x, -(HZ + 2.42), 0, { kind: 'desk', tone }); p.dt = rand(0, 5); return p; });
function updateDesk(p, dt) {
  if (!ambOn(p)) { const n = pickW([['dType', 3], ['dTalk', S.phase === 'live' ? 0.5 : 2]], null), first = !p.amb; seq(p, n, { hipY: 0.79 - (n === 'dType' ? 0.6 : 0.645) * p.A.k, tgt: { x: p.home.x, z: p.home.z, yaw: 0 }, hl: 0.3, start: first ? Math.floor(rand(0, 180)) : 0 }); if (first) p.A.an.fresh = true; }
  p.dt -= dt; if (p.dt < 0) { p.eye = !p.eye; p.dt = p.eye ? rand(3, 7) : rand(0.8, 2.2); } p.A.look = p.eye ? ball.pos : null; stepActor(p, dt); if (!p.fg) { p.fg = true; fgAdd(p); }
}
// ---- 轉播台：主播明峰（中）、來賓阿翔（左）、球評雅琪（右）；西裝外套、耳機麥克風。講話的人比手勢、點頭，其他人轉頭看他或看球，好球一起叫 ----
const crew = [
  ['ca2', 'C', -0.98, null],
  ['ca1', 'A', 0, null],
  ['ca3', 'D', 0.98, null, { style: params.get('hair') || 'queen', base: 0x1a1310, tip: 0x33231a, ribbon: 0x17171b, fit: params.get('hfit') ? JSON.parse(params.get('hfit')) : {} }],   // 雅琪：模型是光頭，頭髮另外長（會飄）
].map(([m, v, x, wear, hair]) => { const p = makeStaff(m, x, -(HZ + 2.42), 0, { kind: 'caster', v, wear, hairDo: hair, pri: 0x202228, trim: 0x202228 }); p.eye = V3(); p.gz = 0; p.ph = rand(0, 9); return p; });
function mergeGeo(L) { const pos = [], nor = [], ix = []; let b = 0; for (const g of L) { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); ix.push(...[...g.index.array].map(i => i + b)); b += g.attributes.position.count; } const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); r.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); r.setIndex(ix); return r; }
// 轉播台、記錄台的椅子：照每個人坐下來的高度放
function deskChairs() {
  const L = [...crew, ...desk]; if (deskChairs.done || L.some(p => !p.A || !p.amb) || crew.some(p => !p.deskFit)) return; deskChairs.done = true;
  const seat = mergeGeo([new THREE.BoxGeometry(0.46, 0.07, 0.48).translate(0, 0, -0.05), new THREE.BoxGeometry(0.44, 0.36, 0.04).translate(0, 0.32, -0.315), new THREE.BoxGeometry(0.06, 0.20, 0.03).translate(0, 0.06, -0.30)]), post = mergeGeo([new THREE.CylinderGeometry(0.028, 0.028, 1, 12).translate(0, 0.5, 0)]), base = mergeGeo([new THREE.CylinderGeometry(0.20, 0.23, 0.035, 20).translate(0, 0.018, 0)]), mt = new THREE.MeshStandardMaterial({ color: 0x1c1e25, roughness: 0.75 }), o = new THREE.Object3D();
  for (const [g, k] of [[seat, 0], [post, 1], [base, 2]]) { const m = new THREE.InstancedMesh(g, mt, L.length); L.forEach((p, i) => { const P = p.A.body.P, top = P[1] - 0.125 * p.A.k; o.position.set(P[0], k ? 0 : top - 0.035, P[2] - 0.02); o.scale.set(1, k === 1 ? top - 0.05 : 1, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.layers.enable(1); m.layers.enable(3); scene.add(m); stage.fg.push(m); }
}
// 第一次坐定後照著坐姿裁衣服（只做一次）
function dress(p) {
  if (!p.wear) { p.dressed = true; fgAdd(p); return; }   // Meshy 直接生成的西裝：不用另外裁
  const b = p.A.body, s = tailor(CH[p.model], p.wear, b, p.home), m = new THREE.SkinnedMesh(s.geo, s.mat); m.bind(b.sk, new THREE.Matrix4()); m.bindMode = 'detached'; m.frustumCulled = false; m.boundingSphere = new THREE.Sphere(V3(), 1e5); m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; m.layers.enable(1); b.group.add(m);
  b.m0.geometry = trimBody(b.m0.geometry, s.hide, s.over); b.m1.geometry = trimBody(b.m1.geometry, s.hide, s.over); if (b.m3) b.m3.geometry = trimBody(b.m3.geometry, s.hide, s.over); p.dressed = m; p.fit = s; fgAdd(p);
}
// 轉播台近景的前景：主播、記錄台人員、耳機
function fgAdd(p) { for (const m of p.A.body.group.children) m.layers.enable(3); if (!stage.fg.includes(p.A.body.group)) stage.fg.push(p.A.body.group); if (p.set && !stage.fg.includes(p.set)) stage.fg.push(p.set); }
const headOf = (p, o) => { const P = p.A.body.P, k = BN.Head * 3; return o.set(P[k], P[k + 1] + 0.08, P[k + 2]); }, _hd = V3();
const TKG = { A: ['tkA', 'tkC', 'tkB', 'tkD', 'tkF'], C: ['tkB', 'tkE', 'tkA', 'tkD', 'tkC'], D: ['tkG', 'tkA', 'tkC', 'tkF', 'tkB'] }, seatY = (p, n) => 0.835 - (0.127 + (db.by[n].sit || 0.6)) * p.A.k;   // 坐高：手腕剛好在桌面上
// 每個人手長、身材不同：坐定後量一次兩隻手（手掌＋手指）最低的地方，把坐高調到「手剛好放在稿紙上」——不插進桌子、也不懸空
const DESK_TOP = 0.808, HANDB = [[BN.LHand, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33], [BN.RHand, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43]];
function handLow(p) { const b = p.A.body, c = b.c, g = c.geo0, P = g.attributes.position.array, J = g.attributes.skinIndex.array, W = g.attributes.skinWeight.array, M = b.sk.data;
  if (!c.handV) { c.handV = []; for (let i = 0; i < P.length / 3; i++) { let w = 0, t = 0; for (let q = 0; q < 4; q++) { t += W[i * 4 + q]; if (HANDB[0].includes(J[i * 4 + q]) || HANDB[1].includes(J[i * 4 + q])) w += W[i * 4 + q]; } if (w > 0.6 * t) c.handV.push(i); } }
  let lo = 9; for (const i of c.handV) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; let wy = 0, ws = 0; for (let q = 0; q < 4; q++) { const w = W[i * 4 + q]; if (!w) continue; const o = J[i * 4 + q] * 16; wy += w * (M[o + 1] * x + M[o + 5] * y + M[o + 9] * z + M[o + 13]); ws += w; } if (ws > 0 && wy / ws < lo) lo = wy / ws; } return lo; }
function deskFit(p) { const lo = handLow(p); p.deskFit = true; if (!(lo > 0.6 && lo < 1)) return; const dy = clamp(DESK_TOP + 0.002 - lo, -0.035, 0.035); p.deskDy = (p.deskDy || 0) + dy; p.A.an.hipY += dy; }
function updateCaster(p, dt) {
  const s = speaking(p.v), kind = s ? s.key[0] === 'T' && s.key[1] === 'y' ? 'yell' : s.key[0] === 'T' && s.key[1] === 'b' ? 'back' : 'talk' : '', on = kind === 'talk' && s.dur > 0.6, show = S.boothOn || ['timeout', 'break', 'over', 'intro'].includes(S.phase), an = p.A.an;
  if (!ambOn(p)) { const first = !p.amb; seq(p, 'dSit', { hipY: seatY(p, 'dSit') + (p.deskDy || 0), tgt: { x: p.home.x, z: p.home.z - 0.1, yaw: 0 }, hl: 0.3, start: first ? Math.floor(rand(0, 150)) : 0 }); if (first) an.fresh = true; }
  if (s && s !== p.said) { p.said = s; p.gt = kind === 'talk' ? rand(0.05, 0.4) : 0; if (kind === 'yell' && !(an.ov && an.ov.name === 'tkY')) gesture(p, p.v === 'D' || Math.random() < 0.3 ? 'tkH' : 'tkY'); else if (LAUGH.test(VTXT[s.key] || (TD.B[p.v] || [])[+s.key.slice(3)] || '') && !an.ov) gesture(p, 'tkL'); }
  if (on && !an.ov && (p.gt -= dt) < 0 && s.end - CA.t > 0.7) { const g = pick(TKG[p.v].filter(x => x !== p.lg)); p.lg = g; gesture(p, g); if (an.ov) an.ov.rate = rand(0.92, 1.15); p.gt = rand(0.15, 1.1); }
  p.gz -= dt; const other = crew.filter(q => q !== p && q.A && speaking(q.v) && speaking(q.v).dur > 0.7)[0], act = on ? 'me' : other ? other.v : ''; if (p.gz < 0 || act !== p.act) { p.act = act; p.gz = rand(1.1, 2.8); const r = Math.random(); p.at = show ? on ? (r < 0.5 ? 'cam' : pick(crew.filter(q => q !== p))) : other && r < 0.82 ? other : 'cam' : on ? (r < 0.72 ? 'ball' : pick(crew.filter(q => q !== p))) : other && r < 0.4 ? other : 'ball'; }
  const L = p.eye, t = p.at; if (t === 'cam') _hd.set(p.pos.x * 0.35, 1.36, -(HZ - 3)); else if (t && t.A) headOf(t, _hd); else _hd.copy(ball.pos).setY(clamp(ball.pos.y, 0.6, 4)); p.ph += dt; if (on || kind === 'back') _hd.y += (Math.sin(p.ph * (on ? 5.6 : 9)) * 0.5 + Math.sin(p.ph * 2.3) * 0.7) * 0.05 * Math.max(1, Math.abs(_hd.z - p.pos.z) * 0.8); if (L.lengthSq() < 1e-6) L.copy(_hd); L.lerp(_hd, 1 - Math.exp(-dt * 7)); p.A.look = L; stepActor(p, dt); if (!p.dressed && !an.ov) dress(p);
  if (p.dressed && !p.deskFit && !an.ov && p.A.body.group.visible) { p.sitT = (p.sitT || 0) + dt; if (p.sitT > 0.9) deskFit(p); } else if (!p.deskFit) p.sitT = 0;
}
let danceNo = 0; const DANCE = ['kRout1', 'dn1', 'kRout2', 'dn6', 'dn2', 'dn3'];
const extras = {
  // 節間表演結束、畫面切回比賽：啦啦隊和吉祥物直接回到底線外。用走的離場的話，新的一節都開打了人還在場上，發球的人會跟吉祥物疊在一起
  clear() { for (const d of [...dancers, mascot]) { if (!d || !d.A || d.hidden) continue; amb(d, null); if (d.A.an.act) d.A.an.endAct(); d.ch = null; d.big = null; setPos(d, d.home.x, d.home.z, d.homeYaw); } this.go = this.was = false; this.cut = true; },
  cheerT: 0, cheer(big) { this.cheerT = big ? 4 : 2; this.big = big; if (big && mascot.A) mascot.big = Math.random() < 0.5 ? 'flip' : 'cheer1'; },
  update(dt, show) {
    if (globalThis.LITE) return;
    this.cheerT -= dt; if (show && !this.was) { danceNo = (danceNo + 1) % DANCE.length; this.showT = this.camT = 0; } this.was = show; this.showT = (this.showT || 0) + dt; if (show && !(S.phase === 'timeout' && S.showT > 0)) this.camT += dt; this.n = (this.n || 0) + 1;
    const inPlace = dancers.every(d => !d.A || hyp(d.pos.x - d.spot.x, d.pos.z - d.spot.z) < 0.5) || this.showT > 7, def = S.phase === 'live' && S.poss === 1 && S.fc && (S.clutch || S.quarter >= 4); if (!show) this.go = false; else if (inPlace && !this.go) { this.go = true; for (const d of dancers) d.amb = null; }
    // 一支跳完接下一支，不會一直重複同一段
    if (show && this.go) { const d = dancers.find(q => q.A && !q.hidden && ambOn(q)); if (d && d.A.an.f > d.A.an.act.to - 4) danceNo = (danceNo + 1) % DANCE.length; }
    const mus = !!(show && this.go && !S.paused); if (mus !== !!this.mus) { this.mus = mus; sfx.dance(mus); }
    dancers.forEach((d, i) => { if (!d.A || d.hidden) return; const tg = show ? d.spot : d.home, far = hyp(d.pos.x - tg.x, d.pos.z - tg.z), ch = this.cheerT > 0 ? (this.big ? 'kJump' : 'kShake') : def ? 'kDef' : null;
      // A sideline routine can end a metre away from its home mark.
      // Return while the ball is being collected, before the thrower
      // has to back around someone standing in the inbound space.
      const mark=!show && S.phase==='inbound' && S.ib?.stance;
      const crowded=mark && hyp(d.pos.x-mark.x,d.pos.z-mark.z)<1.18 &&
        hyp(tg.x-mark.x,tg.z-mark.z)>1.1;
      if (show && this.go) amb(d, DANCE[danceNo], { from0: true, sync: true }); else if (far > (d.amb && !crowded ? 1.6 : 0.3)) { amb(d, null); walkTo(d, tg.x, tg.z, far > 3 ? 4.0 : 1.7, show ? 0 : d.homeYaw, true); d.A.setMode('free'); }
      else if (ch && d.ch !== ch) { d.ch = ch; seq(d, ch, { start: ch === 'kJump' ? 4 : ch === 'kShake' ? 8 : 0, sync: true }); } else if (!ambOn(d) || (!ch && d.ch)) { d.ch = ch; seq(d, ch || (Math.random() < 0.75 ? 'kIdle' : 'kShake'), { start: ch ? 4 : Math.floor(rand(0, 40)) }); }
      d.A.look = d.amb && (d.amb.startsWith('dn') || d.amb.startsWith('kR')) ? null : ball.pos; const n = this.cut ? 2 : show ? 1 : beat(d, this.n + i, 2); if (n) { stepActor(d, dt * n); if (d.amb && !show && far < 0.5) turnTo(d, d.homeYaw, dt * n); if (d.amb && show) turnTo(d, 0, dt); } });
    this.cut = false;   // 平常啦啦隊一人隔一格算一次；剛換位置的那一格每個人都要算，不然有一半的人在原地多留一格
    const m = mascot; if (m.A && !m.hidden) { const tg = show ? m.spot : m.home, far = hyp(m.pos.x - tg.x, m.pos.z - tg.z); m.wT = (m.wT || 0) - dt;
      if (far > (m.amb ? 1.6 : 0.3)) { amb(m, null); walkTo(m, tg.x, tg.z, far > 3 ? 3.2 : 1.5, show ? 0 : m.homeYaw, true); m.A.setMode('free'); m.big = null; } else if (m.big) { amb(m, m.big, { from0: true }); if (m.A.an.act && m.A.an.f > m.A.an.act.to - 2) m.big = null; } else { if (m.wT < 0) { m.wT = rand(5, 9); m.cur = show ? pick(['fun', 'cheer4', 'flip', 'flex']) : pick(['wave', 'id1', 'cheer5', 'id2', 'fun']); m.new = true; } amb(m, m.cur || 'wave', { from0: true }); }
      m.A.look = ball.pos; stepActor(m, dt); if (m.amb && far < 1.5) turnTo(m, show ? 0 : m.homeYaw, dt); }
    for(let i=0;i<coaches.length;i++)sidelineStep(coaches[i],i,dt); if (!show) sideBodies(dt);
    photogs.forEach((p, i) => { const n = p.A && !p.hidden ? beat(p, this.n + i, 3) : 0; if (n) updatePhoto(p, dt * n); }); desk.forEach((p, i) => { const n = p.A && !p.hidden ? beat(p, this.n + i, 4) : 0; if (n) updateDesk(p, dt * n); }); if (!deskChairs.done && this.n > 1) deskChairs(); crew.forEach((p, i) => { if (!p.A || p.hidden) return; const n = S.boothOn ? 1 : beat(p, this.n + i, 3); if (n) updateCaster(p, dt * n); });
  } };

// ---- 手上的道具：彩球（金屬光澤的細條紮成一團）、教練的戰術板 ----
const PROPS = (() => {
  const pos = [], col = [], idx = [], N = 110, R = 0.195, u = V3(), v = V3(), w = V3(); let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + 0.5) / N, a = i * 2.39996, r = Math.sqrt(1 - y * y); u.set(Math.cos(a) * r, y, Math.sin(a) * r); v.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(u).normalize(); w.crossVectors(u, v); const L = R * (0.72 + rnd() * 0.4), wd = 0.011, b = rnd() * 0.05 - 0.025, c = i % 3 === 0 ? 1 : 0, o = pos.length / 3; for (const [t, k] of [[0.08, 0.5], [0.6, 1], [1, 0.55]]) for (const s of [-1, 1]) { pos.push(u.x * L * t + v.x * wd * k * s + w.x * b * t * t, u.y * L * t + v.y * wd * k * s + w.y * b * t * t - 0.03 * t * t, u.z * L * t + v.z * wd * k * s + w.z * b * t * t); col.push(c, c, c); } idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4, o + 3, o + 5, o + 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aw', new THREE.Float32BufferAttribute(col.filter((_, i) => i % 3 === 0), 1)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: 0xd8202a, roughness: 0.34, metalness: 0.35, side: THREE.DoubleSide }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aw; varying float vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = aw;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vW;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.92), vW);'); };
  const pom = new THREE.InstancedMesh(g, m, 12); pom.frustumCulled = false; pom.castShadow = true; pom.layers.enable(1); scene.add(pom);
  const cv = document.createElement('canvas'); cv.width = 96; cv.height = 128; const q = cv.getContext('2d'); q.fillStyle = '#f4f1e6'; q.fillRect(0, 0, 96, 128); q.strokeStyle = '#b5482c'; q.lineWidth = 2; q.strokeRect(6, 12, 84, 110); q.strokeRect(34, 12, 28, 40); q.beginPath(); q.arc(48, 52, 14, 0, Math.PI); q.stroke(); q.beginPath(); q.arc(48, 18, 36, 0.1, Math.PI - 0.1); q.stroke(); q.strokeStyle = '#1b3fa8'; q.lineWidth = 2.5; q.beginPath(); q.moveTo(20, 92); q.quadraticCurveTo(40, 66, 70, 78); q.lineTo(62, 40); q.stroke(); q.fillStyle = '#1b3fa8'; for (const [x, y] of [[20, 96], [74, 82], [58, 34], [30, 40], [82, 30]]) { q.beginPath(); q.arc(x, y, 3.6, 0, 7); q.fill(); } q.fillStyle = '#555'; q.fillRect(34, 0, 28, 9);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const back = new THREE.MeshStandardMaterial({ color: 0x4a3526, roughness: 0.8 }), front = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }), bg = new THREE.BoxGeometry(0.235, 0.315, 0.008), board = coaches.map(() => { const b = new THREE.Mesh(bg, [back, back, back, back, front, back]); b.visible = false; b.castShadow = true; b.layers.enable(1); scene.add(b); return b; });
  // 相機（機身＋鏡頭＋遮光罩）與閃光
  const parts = [new THREE.BoxGeometry(0.15, 0.105, 0.07), new THREE.BoxGeometry(0.06, 0.03, 0.05).translate(0, 0.066, 0), new THREE.CylinderGeometry(0.041, 0.041, 0.15, 14).rotateX(Math.PI / 2).translate(0, -0.004, 0.105), new THREE.CylinderGeometry(0.054, 0.044, 0.055, 14, 1, true).rotateX(-Math.PI / 2).translate(0, -0.004, 0.2)], cp = [], cn = [], ci = []; let o0 = 0; for (const q2 of parts) { cp.push(...q2.attributes.position.array); cn.push(...q2.attributes.normal.array); ci.push(...[...q2.index.array].map(i => i + o0)); o0 += q2.attributes.position.count; }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cg.setAttribute('normal', new THREE.Float32BufferAttribute(cn, 3)); cg.setIndex(ci); const cam = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ color: 0x1a1b1f, roughness: 0.42, metalness: 0.25, side: THREE.DoubleSide }), 4); cam.frustumCulled = false; cam.castShadow = true; cam.layers.enable(1); scene.add(cam);
  const fc = document.createElement('canvas'); fc.width = fc.height = 64; const fq = fc.getContext('2d'), gr = fq.createRadialGradient(32, 32, 1, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.12, 'rgba(235,243,255,.9)'); gr.addColorStop(0.35, 'rgba(170,200,255,.25)'); gr.addColorStop(1, 'rgba(120,160,255,0)'); fq.fillStyle = gr; fq.fillRect(0, 0, 64, 64); const ft = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace;
  const flash = photogs.map(() => { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: ft, color: new THREE.Color(3, 3.1, 3.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); f.scale.setScalar(1.5); f.visible = false; f.layers.enable(1); scene.add(f); return f; });
  const headMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.12 });   // 耳機：每位主播量頭各做一副（attachStaff）
  return { pom, pomMat: m, board, cam, flash, headMat };
})();
// 主播的耳機：量這個人的頭（含頭髮）做一副，掛在頭上
function wearHeadset(p) { const c = p.A.body.c, m = new THREE.Mesh(makeHeadset(headDims(c, p.hair)), PROPS.headMat); m.frustumCulled = false; m.castShadow = true; m.matrixAutoUpdate = false; m.visible = false; m.layers.enable(1); m.layers.enable(3); scene.add(m); p.set = m; p.setJ = V3(c.jp[BN.Head * 3], c.jp[BN.Head * 3 + 1], c.jp[BN.Head * 3 + 2]); }
const _pm = new THREE.Matrix4(), _pq = new THREE.Quaternion(), _pq2 = new THREE.Quaternion(), _ps = V3(1, 1, 1), _pv = V3(), _px = V3(), _py = V3(), _pz = V3(), _ph = new Float32Array(3);
const HAIR_FILES = () => [...new Set(staff.filter(p => p.hairDo).map(p => p.hairDo.style))];
// 頭髮每一格都要算（頭一動，髮尾慢半拍跟上）；看不到的人不算
// 重播時：球員照錄下來的骨頭擺，頭髮跟著頭走（hair.rigid）；沒有錄進去的人（啦啦隊、主播、板凳）身體還在動，頭髮照常更新，不然髮尾留在原地拖成一條線
function updateHair(dt, replay = null) { const taped = replay && replay.F[0] && replay.F[0].L; for (const p of [...staff, ...roster[0], ...roster[1]]) if (p.hair && p.A) { if (taped && taped.includes(p)) continue; const on = p.A.body.group.visible; if (on && dt > 0) p.hair.update(dt); else if (!on && p.hair.on) p.hair.still(); p.hair.on = on; } }
function updateProps() {
  dancers.forEach((d, i) => { for (let h = 0; h < 2; h++) { const on = d.A && d.A.body.group.visible; if (on) { const b = d.A.body, k = (h ? BN.RHand : BN.LHand) * 4; d.A.palm(h, _ph); _pv.set(_ph[0], _ph[1], _ph[2]); _pq.set(b.D[k], b.D[k + 1], b.D[k + 2], b.D[k + 3]); _ps.setScalar(1); } else _ps.setScalar(0); PROPS.pom.setMatrixAt(i * 2 + h, _pm.compose(_pv, _pq, _ps)); } }); PROPS.pom.instanceMatrix.needsUpdate = true; _ps.setScalar(1);
  photogs.forEach((p, i) => { const on = !!(p.A && p.A.body.group.visible), C = p.cam; if (on) { _pz.copy(C.d); _px.set(C.d.z, 0, -C.d.x).normalize(); _py.crossVectors(_pz, _px); _pq.setFromRotationMatrix(_pm.makeBasis(_px, _py, _pz)); _ps.setScalar(1); } else _ps.setScalar(0); PROPS.cam.setMatrixAt(i, _pm.compose(C.p, _pq, _ps)); const f = PROPS.flash[i]; if (p.flash && on) { f.visible = true; p.shown = 3; p.flash = 0; f.position.copy(C.p); f.position.y += 0.1; } else if (f.visible && --p.shown <= 0) f.visible = false; }); PROPS.cam.instanceMatrix.needsUpdate = true; _ps.setScalar(1);
  for (const p of crew) { if (!p.set) continue; const on = !!(p.A.body.group.visible && p.dressed); p.set.visible = on; if (!on) continue; const b = p.A.body, k = BN.Head * 4, Ai = b.c.Ai; _pq.set(b.D[k], b.D[k + 1], b.D[k + 2], b.D[k + 3]).multiply(_pq2.set(Ai[k], Ai[k + 1], Ai[k + 2], Ai[k + 3])); _pv.set(b.P[BN.Head * 3], b.P[BN.Head * 3 + 1], b.P[BN.Head * 3 + 2]); _ps.setScalar(1); p.set.matrix.compose(_pv, _pq, _ps); p.set.matrixWorldNeedsUpdate = true; }
  coaches.forEach((c, i) => { const m = PROPS.board[i]; m.visible = !!(c.A && c.A.body.group.visible && c.amb === 'cBoard'); if (!m.visible) return; const P = c.A.body.P, hd = BN.Head * 3, y = c.facing; c.A.palm(0, _ph); _pv.set(_ph[0] - Math.cos(y) * 0.07 + Math.sin(y) * 0.04, _ph[1] + 0.05, _ph[2] + Math.sin(y) * 0.07 + Math.cos(y) * 0.04); _pz.set(P[hd] - _pv.x, P[hd + 1] + 0.05 - _pv.y, P[hd + 2] - _pv.z).normalize(); _px.set(-Math.cos(y), 0, Math.sin(y)); _py.crossVectors(_pz, _px).normalize(); _px.crossVectors(_py, _pz); m.quaternion.setFromRotationMatrix(_pm.makeBasis(_px, _py, _pz)); m.position.copy(_pv); });
}
