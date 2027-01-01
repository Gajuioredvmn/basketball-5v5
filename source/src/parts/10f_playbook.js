// ================= 戰術本：一套一套寫好的進攻戰術 =================
// 訓練用：直接從前場開始一個回合（test/possessions.py）。t＝哪一隊進攻、df＝對方的防守、play＝指定跑哪一套（不給就照平常選）
function resetPossession(t, df, play) {
  if (ball.holder) releaseBall(ball.holder, 'dead');
  S.trap = S.ft = S.ib = S.next = S.rb = S.pendingFT = S.replay = S.goal = S.highlight = S.keepAfterFT = S.trans = S.back = null; S.screen = [null, null]; S.off = [null, null]; S.dmap = S.dmapB = null; S.book = [null, null]; S.cover = [null, null];
  CIN.p && (CIN.skip = true); ball.shot = ball.pass = null; ball.missed = ball.rimTouched = false; S.pendingEnd = false; S.runClock = false; S.teamFouls = [0, 0]; S.lateFouls = [0, 0]; S.quarter = 1; S.clock = 600; S.phase = 'live'; S.slowmo = 0;
  placeTeams(); const s = S.attack[t];
  for (const p of players) {
    p.sta = 1; p.st.pf = 0; p.post = p.plan = p.queue = p.mv = p.sbk = p.pre = p.appr = p.oop = p.dunk = p.boxing = p.ftSpot = p.scripted = p.passTo = null; p.fallen = false; p.cutting = p.vcutT = p.relocT = p.slowT = p.landT = p.closeT = p.contestT = p.rimT = p.keyT = p.dkeyT = p.noGrabT = p.moveCD = p.moveOn = p.biteT = p.triT = p.pumpT = 0; p.usedDrib = false; p.screening = false; p.cutT = rand(3, 7);
    const o = p.idx === 0 ? [9.3, 0] : SPOTS[p.idx], a = toWorld(t, o[0], o[1]); if (p.team === t) setPos(p, a.x + rand(-0.5, 0.5), a.z + rand(-0.5, 0.5), -s * Math.PI / 2);
    else { const bx = basketX(t); const k = p.idx === 0 ? 0.13 : 0.17; setPos(p, lerp(a.x, bx, k) + rand(-0.2, 0.2), a.z * (1 - k) + rand(-0.2, 0.2), s * Math.PI / 2); }
  }
  S.defense[1 - t] = df; const pg = teams[t][0]; S.poss = t; ball.pos.set(pg.pos.x, 1, pg.pos.z); ball.vel.set(0, 0, 0); ball.state = 'loose'; ball.lastTeam = t; giveBall(pg, 'pass');
  S.poss = t; S.fc = true; S.fcP = false; S.shotClock = 20; S.bcT = 0; S.trans = S.back = null; S.phase = 'live'; S.screenCD = [rand(0, 1.5), rand(0, 1.5)]; S.offCD = [rand(0, 1), rand(0, 1)]; S.bookAsk = play || null; pg.holdT = 0.6; pg.setCatch = null; pg.triT = 0; pg.openT = 0;
}
const BK = [2, 2];   // 兩隊各隔多久再跑下一套
const tuned = id => { const G = globalThis.THR, T = globalThis.TUNE_TRY && globalThis.TUNE_TRY[id] || TUNE[id] || {}; return { thr: (T.thr ?? G ?? 1.12) + (globalThis.DT_ || 0), k: T.k ?? 1, w: T.w || {} }; };
const bookOf = p => { const K = S.book && S.book[p.team]; return K && K.slot.get(p) ? K : null; };
const bookOn = t => !!(S.book && S.book[t]);
// 誰當什麼角色：射手找三分最準的、掩護的找最壯的長人
function castRoles(t, h) {
  const L = teams[t].filter(p => p !== h && !downed(p)); if (L.length < 4) return null; const bigs = L.slice().sort((a, b) => b.role - a.role), B = bigs[0], F = bigs[1], rest = L.filter(p => p !== B && p !== F).sort((a, b) => b.three - a.three); return { 1: h, S: rest[0], W: rest[1], B, F };
}
function pickPlay(t, h) {
  if (S.bookAsk) return BOOK[S.bookAsk] ? S.bookAsk : null; const df = S.defense[1 - t] === 'zone' ? 'zone' : 'man', fam = S.play[t], ace = starOf(t); let sum = 0; const L = [];
  for (const id in BOOK) { const P = BOOK[id]; if (!P.vs.includes(df) || P.club != null && (P.club !== S.clubs[t] || globalThis.NOSIG)) continue; if (P.quick ? S.shotClock < 13.5 : clubAI(t).tempo < 0.7 && S.shotClock > 12) continue; let w = (P.club != null ? 5 : 1) * (tuned(id).w[df] ?? 1) * (S.co && S.co.play[t][id] || 1); if (S.lastBook && S.lastBook[t] === id) w *= 0.35; if (fam === 'post' && ['cross', 'iso'].includes(id) || fam === 'pnr' && ['horns', 'side', 'spain'].includes(id) || fam === 'three' && ['floppy', 'stagger', 'swing', 'over'].includes(id)) w *= 2.2; if (id === 'iso' && Math.max(h.handle, h.slash ? 1.15 : 0) < 1.08) w *= 0.3; if (P.ace) { const C_ = castRoles(t, h); if (!ace || !C_ || C_[P.ace] !== ace && !(P.ace === '1' && ace === h)) w = 0; else w *= 1.6; } else if (ace) w *= ace === h ? id === 'iso' ? 5 : ['horns', 'side', 'spain'].includes(id) ? 2.5 : 0.35 : ['floppy', 'stagger', 'over'].includes(id) ? 3 : 0.6; if (clubAI(t).big && ['cross', 'flex', 'high'].includes(id)) w *= 2.6; if (w > 0) { L.push([id, w]); sum += w; } }
  let r = Math.random() * sum; for (const [id, w] of L) if ((r -= w) <= 0) return id; return null;
}
// 有王牌的球隊：進了前場先把球交到他手上，一次進攻最多交兩次
function feedStar(t, h) {
  const q = starOf(t), F = S.star && S.star[t]; if (!q || q === h || !F || F.n > 1 || isUser(h) || S.bookAsk || h.A.bl.fly || h.holdT < 0.25 || q.action || airborne(q) || lateGame(t).eff < 6) return false;
  if (F.go == null) F.go = Math.random() < (F.n ? 0.5 : 0.92); if (!F.go) return false;   // 每次先決定這一波要不要找他
  const g = hyp(q.pos.x - h.pos.x, q.pos.z - h.pos.z); if (g < 1.8 || g > 10 || distB(q) > 10.5 || nearestOpp(q)[1] < 0.75 || !laneClear(h, q)) return false; F.n++; F.go = null; doPass(h, q); return true;
}
// 愛打低位的球隊（ai.big，而且這一波要打低位）：長人在籃下附近要到位置就先餵進去，一次進攻一次
function feedPost(t, h) {
  const F = S.star && S.star[t], inside = goInside(t) && S.play[t] === 'post'; if (!F) return false;
  // 別的球隊偶爾也會往低位塞一球；看到長人被矮一截的人守（換防換錯了）就更想塞
  if (!inside) { if (globalThis.NOPA) return false; if (F.pt == null) F.pt = Math.random(); if (F.pt > (goInside(t) ? 0.5 : 0.34)) return false; }
  if (F.n > 0 || isUser(h) || S.bookAsk || h.A.bl.fly || h.holdT < 0.25 || lateGame(t).eff < 7) return false;
  let best = null, bv = -9; for (const q of teams[t]) { if (q === h || q.role < 3 || airborne(q) || q.action || distB(q) > 5.2 || !canFeed(h, q) || nearestOpp(q)[1] < 0.45) continue; const g = guardOf(q), mis = g ? (q.scale - g.scale) * 6 + 0.4 * (q.postA - g.def) : 0, v = q.postA + 0.25 * Math.min(2, nearestOpp(q)[1]) - 0.08 * distB(q) + mis; if (!inside && !(F.pt < 0.1 + 0.2 * clamp(mis, 0, 1.2) + 0.12 * (q.postA - 1))) continue; if (v > bv) { bv = v; best = q; } }
  if (!best) return false; S.star[t].n = 9; best.postUp = S.gameT; doPass(h, best); return true;
}
function endBook(t, cd = 1.6) { const K = S.book && S.book[t]; if (!K) return; for (const p of K.slot.keys()) p.screening = false; S.book[t] = null; BK[t] = cd; (S.lastBook || (S.lastBook = []))[t] = K.id; }
const useBook = t => globalThis.NOBOOK !== t && globalThis.NOBOOK !== 2;
const place = (K, a) => toWorld(K.t, a[0], a[1] * K.m), nearTo = (p, w, r) => hyp(p.pos.x - w.x, p.pos.z - w.z) < r;
function enterStep(K, i) {
  K.i = i; K.st = K.P.steps[i]; K.sT = 0; K.set = false; const st = K.st; if (st.go) for (const s in st.go) K.at[s] = st.go[s]; K.pk = null;
  // A stagger is one cut through two teammates. Prepare the second
  // screener during the first pick so he never runs across the cutter.
  const next=K.stack;
  K.stack=null;
  if(st.pick){
    K.pk=next?.at===st.pick.at ? next : {...st.pick,stage:'set',t:0};
    K.at[st.pick.by]=[...st.pick.at,'run'];
    const second=K.P.steps[i+1]?.pick;
    if(second && second.for===st.pick.for && second.by!==st.pick.by)
      K.stack={...second,stage:'set',t:0};
  }
  if (st.roll) K.at[st.roll] = [1.5, (K.at[st.roll][1] > 0 ? 1 : -1) * 1.2, 'run'];
  if (st.pnr) { const h = ball.holder, p = K.who[st.pnr]; if (h && p && !S.screen[K.t]) { const g = guardOf(h); if (g) { const lz = K.m * (st.side || 1); S.screen[K.t] = { screener: p, handler: h, stage: 'set', t: 0, side: lz, spot: V3(p.pos.x, 0, p.pos.z), pop: !!st.pop || p.three > 1.05 && Math.random() < 0.5, used: false, user: isUser(h), book: 1 }; } } }
}
function updateBook(dt) {
  coachTick();
  if (!S.star) S.star = [{ n: 0 }, { n: 0 }]; if (!S.book) { S.book = [null, null]; S.cover = [null, null]; }
  for (let t = 0; t < 2; t++) {
    if (S.poss !== t || !S.fc) { S.star[t].n = 0; S.star[t].go = S.star[t].pt = null; } BK[t] -= dt; const h = ball.holder, K = S.book[t], live = S.phase === 'live' && S.poss === t && S.fc;
    if (!K) {
      if (!live || !h || h.team !== t || globalThis.NOBOOK === t || globalThis.NOBOOK === 2 || BK[t] > 0 && !S.bookAsk || h.role > 2 || h.post || h.action || h.holdT < 0.25 || distB(h) < 6 || (Math.max(lateGame(t).eff, clubAI(t).tempo < 0.7 && !lateGame(t).hurry && S.shotClock > 13.5 ? 12 : 0) < (S.bookAsk ? 9 : 11) && !(S.clock < 8.4 && S.shotClock > 6)) || lastShot(t) && !isUser(h) || S.trans && S.trans.team === t && S.trans.t > 1.5 || S.screen[t] || S.mode === 'practice' || S.mode === 'tutorial') continue;
      if (isUser(h) && !globalThis.UBOOK) continue;   // 玩家拿球時不跑寫好的戰術：他不知道現在在跑哪一套，看到的只是四個人自顧自地跑來跑去。改成看他在做什麼來配合（10i_mates.js）
      if (isUser(h) && h.holdT < 0.9) continue; const who = castRoles(t, h), id = who && pickPlay(t, h); if (!id) { BK[t] = 1; continue; }
      const P = BOOK[id], T = tuned(id), v1 = P.start[1][1], m = v1 ? (Math.abs(h.pos.z) > 1 ? Math.sign(h.pos.z) * Math.sign(v1) : Math.random() < 0.5 ? 1 : -1) : Math.random() < 0.5 ? 1 : -1, slot = new Map();
      if(id==='floppy'){
        // Both bigs start at matching low blocks. Take the nearest side
        // rather than making them trade places through the paint.
        if(m*(who.F.pos.z-who.B.pos.z)>1.35)[who.B,who.F]=[who.F,who.B];
      }
      for(const s in who)slot.set(who[s],s);
      if (S.off) S.off[t] = null; for (const p of teams[t]) { p.cutting = p.vcutT = p.relocT = 0; p.space = null; }
      S.book[t] = { id, P, t, m, who, slot, at: { ...P.start }, thr: T.thr, k: T.k, T: 0, user: isUser(h) }; enterStep(S.book[t], 0); S.bookAsk = null; if (S.co) S.co.used[t] = id; continue;
    }
    K.T += dt; K.sT += dt; const st = K.st;
    if (!live || ball.state === 'loose' || ball.state === 'shot' || ball.missed || h && h.team !== t || S.shotClock < 4.5 || K.T > 15 || [...K.slot.keys()].some(p => !p.onCourt || downed(p))) { endBook(t, live ? 1.5 : 0.8); continue; }
    if (!h) continue;   // 球在飛
    if (!globalThis.NORELIEF && isUser(h) && h.usedDrib && !h.drib && h.holdT > 0.5) { endBook(t, 1.2); continue; }   // 玩家已經收球、不能再運：戰術停掉，大家過來接應
    if (isUser(h) && !globalThis.UBOOK) { endBook(t, 2); continue; }
    const s = K.slot.get(h);
    if (s !== st.ball) { const nx = K.P.steps.findIndex((q, i) => i > K.i && q.ball === s); if (nx === K.i + 1 || st.pass === s && nx > 0) { enterStep(K, nx); continue; } endBook(t, 2.2); continue; }   // 球跑到戰術以外的人手上：照平常打
    if (h.post && !st.post || ['shoot', 'layup', 'dunk'].includes(h.action)) { endBook(t, 1.5); continue; }
    // 無球掩護：掩護的人站定了，跑的人才出發
    if(K.pk){
      const k=K.pk,p=K.who[k.by],r=K.who[k.for],to=place(K,k.to);
      k.t+=dt;
      const next=K.stack;
      if(next?.stage==='set'){
        const q=K.who[next.by];
        const pad=prepareAway(next,q,r,place(K,next.at),place(K,next.to),dt,to);
        if(pad===false){endBook(t,1.6);continue;}
        if(pad){
          pad.stage='hold';
          next.stage='run';
        }
      }
      if(k.stage==='set'){
        const pad=prepareAway(k,p,r,place(K,k.at),to,dt);
        if(pad && nearTo(r,pad.spot,3.75) &&
           (!next || next.stage==='run' || nearTo(K.who[next.by],next.pad.spot,.84))){
          pad.stage='hold';k.stage='run';k.t=0;
        }else if(pad===false || k.t>3.25){endBook(t,1.6);continue;}
      }else if(nearTo(r,to,next?.stage==='run' ? 1.72:.9) ||
               k.t>2.2 || p.keyT>2.08 || h.passTo===r || h.passTo===p){
        K.at[k.for]=k.to;K.pk=null;
      }
    }
    // 這一步做完了沒
    const T = (st.t || 1.5) * K.k * (K.user ? 1.5 : 1), sc = S.screen[t]; let done = K.sT > T;
    if(st.pick && K.pk)done=false;
    if(st.pnr && sc?.book && (sc.stage==='set' || sc.stage==='hold'))done=false;
    if (!done && K.sT > (st.min || 0.35)) {
      if (st.pnr) done = !sc || sc.stage === 'roll' || sc.stage === 'pop'; else if (st.pass || st.iso || st.post || st.drive) done = false; else if (st.pick) done = !K.pk; else if (!st.read || K.i === 0) done = Object.keys(K.at).every(q => q === st.ball || nearTo(K.who[q], place(K, K.at[q]), 1.1));
    }
    if (done) { if (K.i + 1 >= K.P.steps.length || st.pass && K.P.steps[K.i + 1].ball === st.pass) endBook(t, 1.2); else enterStep(K, K.i + 1); }
  }
}
// 沒球的人現在該站哪（offenseSpot 先問這裡）
function bookSpot(p) {
  const K = bookOf(p); if (!K || p === ball.holder) return null; const s = K.slot.get(p), sc = S.screen[p.team]; if (sc && sc.screener === p) return null;
  if(K.pk?.for===s)return awaySpot(p,K.pk,place(K,K.pk.to),place(K,K.at[s]));
  const a = K.at[s]; if (!a) return null; const w = place(K, a); return { ...w, run: a[2] === 'run' || hyp(w.x - p.pos.x, w.z - p.pos.z) > 3.2 };
}
// ================= 每個選擇值幾分（期望得分） =================
// 切進去值幾分：我到籃下要多久，跟每個防守者趕到籃框前一步要多久比。比我早到的人越多越不划算；正前方有人站著也扣
function driveWorth(p, d) {
  if (d < 1.2) return 0; const bx = basketX(p.team), ux = (bx - p.pos.x) / d, uz = -p.pos.z / d, rx = bx - ux * 1.0, rz = -uz * 1.0, T = eta(p, rx, rz, 0.3) + 0.1; let a = 0, b = 0, front = 0;
  for (const q of opp(p)) {
    if (downed(q)) continue; const ex = q.pos.x - p.pos.x, ez = q.pos.z - p.pos.z, along = ex * ux + ez * uz, lat = Math.abs(ex * uz - ez * ux);
    if (along > 0.15 && along < 2.0 && lat < 1.0) front = Math.max(front, smooth(1.0, 0.3, lat) * (q.slowT > 0 ? 0.35 : 1));
    if (along < 0.1) continue; const w = smooth(0, 1.2, T - eta(q, rx, rz, 0.8)); if (w > a) { b = a; a = w; } else if (w > b) b = w;
  }
  // 實測 600 次切入：這些條件幾乎預測不了結果，平均 1.2 分左右，所以只給小幅加減
  p.drvF = { a, b, front, T, d }; return clamp(1.2 - 0.05 * a - 0.08 * b - 0.05 * front + (p.slash ? 0.12 : 0) + (p.handle - 1) * 0.1, 0.8, 1.45);
}
// 傳給 q 值幾分：他接到後出手的期望分，扣掉被抄走的風險
function passWorth(p, q) {
  if(!passOption(q))return 0;
  const ax = p.pos.x, az = p.pos.z, tx = q.pos.x + q.vel.x * 0.35, tz = q.pos.z + q.vel.z * 0.35, dx = tx - ax, dz = tz - az, L = hyp(dx, dz) || 1; if (L > 13) return 0; let m = 9;
  for (const o of opp(p)) { const u = ((o.pos.x - ax) * dx + (o.pos.z - az) * dz) / L; if (u < 0.5 || u > L + 0.3) continue; m = Math.min(m, Math.abs((o.pos.x - ax) * dz - (o.pos.z - az) * dx) / L + Math.max(0, 0.5 - u / L) * 0.5); }
  return mateChance(p, q) - smooth(1.5, 0.6, m) * 0.4 - smooth(8, 13, L) * 0.12 - (globalThis.OLDCUT ? 0 : 1.2 * feedRisk(p, q));   // feedRisk：照真的球路算，會被抄的機會（10j_passcut.js）
}
// 校正用：起手那一刻看到的狀況（test/calibrate.py 拿來對照離手時實際的防守距離）
function calShot(p, d, three) { let first = 9, sp = 0; for (const q of opp(p)) { if (downed(q)) continue; const e = eta(q, p.pos.x, p.pos.z, 0.7); if (e < first) { first = e; sp = ((p.pos.x - q.pos.x) * q.vel.x + (p.pos.z - q.pos.z) * q.vel.z) / (hyp(p.pos.x - q.pos.x, p.pos.z - q.pos.z) || 1); } } const [n, c] = nearestOpp(p); return { k: 's', d, three, drib: p.drib || S.gameT - (p.pickAt ?? -9) < 0.6 ? 1 : 0, first, cd: c, sp, v: speedOf(p), rel: p.sh ? p.sh.R : 0, slow: n && n.slowT > 0 ? 1 : 0, prim: guardOf(p) === n ? 1 : 0, df: S.defense[1 - p.team] }; }
// 傳球：傳的那一刻看到的狀況 → 接到就投的話，離手時實際多空；中途被抄也記
function calPass(p, t) { const td = distB(t), fly = hyp(t.pos.x - p.pos.x, t.pos.z - p.pos.z) / 11; let first = 9; for (const q of opp(p)) if (!downed(q)) first = Math.min(first, eta(q, t.pos.x, t.pos.z, 0.7)); S.calP = { k: 'm', first, fly, od: nearestOpp(t)[1], td, t3: isThreeSpot(t.pos.x, t.pos.z, t.team), risk: mateChance(p, t) - passWorth(p, t), v: mateChance(p, t), to: t, t0: S.gameT, df: S.defense[1 - p.team] }; }
// 切入：決定往籃框攻的那一刻 → 接下來 3.2 秒內第一次出手（自己或分球出去）的期望分
function calDrive(p, d) { if (!globalThis.CAL || S.calD && S.calD.p === p && S.gameT - S.calD.t0 < 1.8) return; driveWorth(p, d); S.calD = { k: 'd', ...p.drvF, crowd: laneCrowd(p), cd: nearestOpp(p)[1], h: p.handle, sl: p.slash ? 1 : 0, p, t0: S.gameT, clock: S.shotClock, df: S.defense[1 - p.team] }; }
function calRelease(p, cd, prob, three, kind) {
  const M = S.calP, D = S.calD, v = prob * (three ? 3 : 2); if (M) { if (M.to === p && S.gameT - M.t0 < 1.9 && kind === 'jump') { const { to, t0, ...r } = M; globalThis.CAL.push({ ...r, cdR: cd, pr: prob, got: v }); } S.calP = null; }
  if (D) { if (D.p.team === p.team) { const { p: q, t0, ...r } = D; globalThis.CAL.push({ ...r, dt: S.gameT - t0, self: q === p ? 1 : 0, kind, out: S.gameT - t0 < 3.2 ? v : -1 }); } S.calD = null; }
}
function calTurn(p, how) { const D = S.calD, M = S.calP; if (D && D.p.team !== p.team) { const { p: q, t0, ...r } = D; if (how !== 'rebound') globalThis.CAL.push({ ...r, dt: S.gameT - t0, self: 0, kind: 'to', out: 0 }); S.calD = null; } if (M && M.to.team !== p.team) { const { to, t0, ...r } = M; if (how === 'steal' || how === 'loose') globalThis.CAL.push({ ...r, k: 'x' }); S.calP = null; } else if (M && M.to === p) globalThis.CAL.push({ k: 'o', risk: M.risk }); }
// 現代籃球的帳：三分線裡面一步的兩分球最不划算，往外退一步就多一分，或再往裡面帶一步命中率就高很多。
// 所以還有時間的時候不急著投長兩分（時間快到、招牌就是急停中投或後仰的人、低位除外）；接到球就有空檔的三分不用猶豫
function lookTaste(p, d, three) {
  if (globalThis.NOL2 || d < 4.5 || p.post) return 0; const c = lateGame(p.team).eff;
  if (three) return p.three > 0.85 && !p.drib && S.gameT - (p.pickAt ?? -9) > 1.1 ? 0.08 * smooth(0.85, 1.1, p.three) + 0.02 : p.three > 1.02 ? 0.03 : 0;
  return -0.2 * smooth(4.5, 5.6, d) * (1 - 0.65 * clamp(Math.max(p.bag.pull, p.bag.fade) - 1.45, 0, 1)) * smooth(4, 9, c);
}
// 看一輪，回傳最值得的選擇
function bestChoice(p, d, cd, three, who) {
  const G_ = lateGame(p.team), pt = three ? 3 * G_.w3 : 2 * G_.w2, out = { k: null, v: 0, q: null }, star = starOf(p.team), big = goInside(p.team), share = clubAI(p.team).pass || 0;
  if (d < 8.8 && p.holdT > 0.16) { const near = d < 2.3, rd = near ? null : midrangeRead(p, ...nearestOpp(p), d, basketX(p.team)), v = shotProb(p, d, near ? contest(p)[1] : roomAtRelease(p), three, near ? 'layup' : 'jump') * (near ? 2 * G_.w2 : pt) + (rd === 'fade' ? (cd < 1.4 ? 0.12 : -0.06) + (p.bag.fade - 1) * 0.07 : rd === 'pull' ? (p.bag.pull - 1) * 0.07 : 0) + (p === star ? 0.24 : 0) + (rd ? 0.35 : 1) * lookTaste(p, d, three); if (v > out.v) { out.v = v; out.k = 'shoot'; } }
  for (const q of who) { if (!q || q === p || airborne(q) || q.action || (q.pos.x + q.vel.x * 0.45) * S.attack[q.team] < 0.5) continue; const direct = laneClear(p, q); if (!direct && !canFeed(p, q)) continue; const v = (direct ? passWorth(p, q) + share : mateChance(p, q) - 0.16) * (isThreeSpot(q.pos.x, q.pos.z, q.team) ? G_.w3 : G_.w2) + (q === star ? 0.17 : 0) + (big && q.role >= 3 && distB(q) < 4.6 ? 0.12 : 0) + 0.5 * lookTaste(q, distB(q), isThreeSpot(q.pos.x, q.pos.z, q.team)); if (v > out.v + 0.02) { out.v = v; out.k = 'pass'; out.q = q; } }
  return out;
}
// 沒在跑戰術時也用同一套算法：每個選擇值幾分，跟「再等一下」比。時間越少，標準越低
const BAR = [[0, 0.5], [2.5, 0.72], [5, 0.95], [9, 1.08], [14, 1.18], [24, 1.24]];
function barAt(c) { let k = 0; while (k < BAR.length - 2 && c > BAR[k + 1][0]) k++; return lerp(BAR[k][1], BAR[k + 1][1], clamp((c - BAR[k][0]) / (BAR[k + 1][0] - BAR[k][0]), 0, 1)); }
// 傳導型的球隊：陣地戰還沒傳到三次以前，普通的機會先不投（籃下和快攻不算）
const moreMove = (p, d) => clubAI(p.team).pass && d > 3 && S.shotClock > 9 && !(S.trans && S.trans.team === p.team) ? 0.045 * Math.max(0, 3 - (S.passN || 0)) : 0;
// 傳導型的球隊（ai.pass）：球不黏手。接到球沒有馬上能投、能切的機會，就傳給下一個有空間的人；不馬上傳回去給剛剛傳給我的人。一次進攻最多這樣傳六次
function swingTo(p, d, cd, three) {
  const W = S.swing || (S.swing = { n: 0 }); if (W.t !== p.team || S.shotClock > W.c + 0.5) W.n = 0; W.t = p.team; W.c = S.shotClock;
  if (p.holdT < 0.2 || p.holdT > 3 || W.n > 5 || p.A.bl.fly || S.shotClock < 7 || S.bookAsk || d < 4 || S.trans && S.trans.team === p.team && S.trans.t > 1.5) return null;
  if ((S.passN || 0) > 2 && cd > 1.7 && d < 8.3 && shotProb(p, d, cd, three, 'jump') * (three ? 3 : 2) > 1.1 || rimOpen(p)) return null;
  let best = null, bv = 0.3; for (const q of teams[p.team]) {
    if (q === p || q === p.gotFrom && p.holdT < 1.2 || airborne(q) || q.action || !inFront(q.team, q.pos.x) || !canFeed(p, q)) continue; const g = hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z); if (g < 2.6 || g > 9.5) continue;
    const v = passWorth(p, q) + 0.08 * Math.min(2.5, nearestOpp(q)[1]) + (isThreeSpot(q.pos.x, q.pos.z, q.team) ? 0.1 : 0); if (v > bv) { bv = v; best = q; }
  }
  if (best) W.n++; return best;
}
function freeRead(p, d, cd, three) {
  if (p.triT > 0 && p.holdT < 0.3 || d > 9.2 && p.holdT < 0.3) return null; const G_ = lateGame(p.team), c = Math.min(G_.eff, S.trans && S.trans.team === p.team ? 12 : 24), bar = barAt(c) + (d < 3 ? 0 : G_.burn) + moreMove(p, d) + (globalThis.BAR_ || 0) - (p.openT > 0 ? 0.1 : 0), B = bestChoice(p, d, cd, three, teams[p.team]);
  if (B.v < bar || p.A.bl.fly) return null; if (B.k === 'shoot') { startShot(p); return p.drive; } if (B.k === 'pass' && S.gameT - (p.pasT || -9) > 0.5) { p.pasT = S.gameT; doPass(p, B.q); return p.drive; } return null;
}
// 電腦持球時照戰術做決定。回傳 null＝這一刻照平常的判斷
function bookHandler(p, d, cd, three) {
  const K = bookOf(p); if (!K || isUser(p)) return null; const st = K.st; if (st.ball !== K.slot.get(p)) return null; const bx = basketX(p.team), sc = S.screen[p.team], setT = K.sT;
  const wait_ = K.i === 0 || st.pnr && sc && sc.stage === 'set', used = st.pnr && sc && (sc.used || sc.slip);   // wait_：還在就位、或等隊友來擋
  const mates = (st.read && setT > 0.2 ? st.read.map(x => K.who[x]) : []); if (used && sc.screener && (sc.stage === 'roll' || sc.stage === 'pop')) mates.push(sc.screener);
  if (setT > 0.2 && !wait_) for (const q of teams[p.team]) if (q !== p && !mates.includes(q)) mates.push(q);   // 戰術指定以外的人突然空了也看得到
  const bar = K.thr + moreMove(p, d) + (wait_ ? 0.22 : 0) - (st.last ? 0.08 : 0) - smooth(12, 5, lateGame(p.team).eff) * 0.22 + lateGame(p.team).burn, B = bestChoice(p, d, cd, three, mates);
  p.decT = used || st.drive ? 0.1 : p.decT;
  if (B.k === 'pass' && B.v > bar && !p.A.bl.fly) { doPass(p, B.q); return p.drive; }
  if (B.k === 'shoot' && B.v > bar) { startShot(p); return p.drive; }
  if (st.pass) { const q = K.who[st.pass], g = hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z), w = place(K, K.at[st.pass]); if (st.hand ? g < 1.5 : (nearTo(q, w, 1.4) || setT > 0.8) && laneClear(p, q) && !q.action) { doPass(p, q, st.hand ? 6 : 12.5); return p.drive; } if (st.hand) { p.drive = { x: p.pos.x, z: p.pos.z, spd: 0.2 }; return p.drive; } }
  if (st.post) { if (!p.post) enterPost(p); return null; }
  const dv = driveWorth(p, d) + (starOf(p.team) === p ? 0.12 : 0), F = p.drvF || {}, free_ = used || st.drive || st.iso || st.last || K.i === K.P.steps.length - 1, hot = d > 2.2 && dv > Math.max(bar - 0.1, B.v) && (free_ || F.front < 0.2 && F.a < 0.55 && cd > 0.9);   // 戰術還在跑的時候，只有前面真的空了才自己切
 
  if (st.pnr && wait_) { p.drive = { x: p.pos.x + Math.sin(S.gameT * 2.1 + p.num) * 0.22, z: p.pos.z + Math.sin(S.gameT * 1.6 + p.num) * 0.45, spd: 0.32 }; return p.drive; }
  if (st.pnr && sc && sc.stage === 'hold' && !sc.used) return null;   // 貼著掩護切過去（原本的判斷）
  if (globalThis.CAL && (hot || st.drive || st.iso)) calDrive(p, d);
  if (hot || st.drive || st.iso && (!p.plan || p.plan.t <= 0)) { p.plan = { k: 'drive', t: 1.0, sp: true }; p.burstT = Math.max(p.burstT || 0, 0.2); return st.iso ? null : attack(p, bx); }
  if (st.iso) return null;
  if (st.pnr && used) { const w = toWorld(p.team, clamp(d - 1.2, 4.6, 7.4), (p.pos.z > 0 ? 1 : -1) * clamp(Math.abs(p.pos.z), 0.6, 3.4)); p.drive = { x: w.x, z: w.z, spd: 0.6 }; return p.drive; }   // 沒有好機會：往肘區帶一步，把守的人拖住，不往外退
  const w = place(K, K.at[K.slot.get(p)]), e = hyp(w.x - p.pos.x, w.z - p.pos.z); p.drive = { x: w.x + Math.sin(S.gameT * 1.9 + p.num) * 0.25, z: w.z + Math.sin(S.gameT * 2.3 + p.num) * 0.35, spd: e > 1.2 ? 0.75 : 0.35 }; if (K.i === 0 && Math.abs(bx - p.pos.x) < 0.1) return null; return p.drive;
}
// 往籃框攻：正前方有人就從空的那一側繞
function attack(p, bx) {
  const s = S.attack[p.team], toB = new THREE.Vector3(bx - p.pos.x, 0, -p.pos.z).normalize(), nd = nearestOpp(p)[0]; let tx = bx - s * 1.0, tz = 0;
  if (nd) { const ex = nd.pos.x - p.pos.x, ez = nd.pos.z - p.pos.z, l = hyp(ex, ez) || 1; if (l < 1.6 && (ex * toB.x + ez * toB.z) / l > 0.72) { const g = driveGap(p, toB); tx = p.pos.x + g.x * 2.8; tz = p.pos.z + g.z * 2.8; } }
  p.drive = { x: clamp(tx, -HX + 0.6, HX - 0.6), z: clamp(tz, -HZ + 0.6, HZ - 0.6), sprint: true, spd: 1 }; return p.drive;
}

// 測試用：NOBOOK＝哪一隊不用戰術本、OLDDEF＝哪一隊用舊的防守（0、1；2＝兩隊），新舊對打比勝負
const fresh = t => globalThis.OLDDEF !== t && globalThis.OLDDEF !== 2;
// ================= 防守腳本：怎麼對付持球掩護 =================
// 沉退 drop：守掩護者的長人退在持球人和籃框之間，守持球人的人從掩護上面追；對手不會投三分時用。
// 延誤 hedge：長人跳出來站在持球人要去的那一側，逼他往外繞，等隊友追回來再回去找自己的人；對手會投時用。
// 換防 switch：兩個人直接互換對象；體型差不多、或進攻時間快到時用。
const swapDuty = (t, a, b) => { const k = t ? 'dmapB' : 'dmap', m = S[k] || (S[k] = [0, 1, 2, 3, 4]), x = m[a.idx]; m[a.idx] = m[b.idx]; m[b.idx] = x; a.swAt = b.swAt = S.gameT; a.closeT = b.closeT = 0; };
function pickCover(sc) {
  if (globalThis.COVER) return globalThis.COVER; const h = sc.handler, g = guardOf(h), b = guardOf(sc.screener); if (!g || !b || g === b) return 'drop';
  const gap = Math.abs(g.role - b.role), late = S.shotClock < 8, W_ = { drop: h.three < 0.95 ? 2.2 : 0.6, hedge: h.three >= 0.95 ? 1.8 : 0.6, switch: gap <= 1 ? 1.6 : gap === 2 ? 0.7 : 0.25 }; if (late) W_.switch += 1.2; if (sc.screener.three > 1.05) W_.switch += 0.6; { const cv = clubAI(g.team).cover; if (cv) for (const k in W_) W_[k] *= k === cv ? 3 : 0.45; }   /* 有些隊對付擋拆有固定的習慣（roster.js 的 ai.cover）：新竹直接換防、花蓮長人沉退 */ if (isUser(g) || isUser(b)) W_.switch = 0;
  let r = Math.random() * (W_.drop + W_.hedge + W_.switch); for (const k in W_) if ((r -= W_[k]) <= 0) return k; return 'hedge';
}
function screenCover(p) {
  const h=ball.holder, t=p.team;
  if(!fresh(t) || !h || h.team===t || S.phase!=='live' || S.defense[t]==='zone')return null;
  const sc=S.screen[h.team];
  if(!sc || sc.handler!==h)return null;
  if(sc.stage==='set'){
    // During the big's last step, keep the on-ball defender square
    // to a stationary dribbler. A lateral idle shuffle into the arriving
    // player would force both of them to restart their footwork.
    if(!sc.marked || speedOf(h)>.72 || h.mv || p.action || h.sh || h.passTo)return null;
    const u=sc.screener;
    if(p!==guardOf(h)){
      // The second defender sinks a step on the basket side while
      // calling the screen. Trailing directly into the big's hip would
      // force the two pairs of knees through one another as he stops.
      if(p!==guardOf(u) || hyp(u.pos.x-sc.spot.x,u.pos.z-sc.spot.z)>1.53)return null;
      const trail=clamp((p.pos.x-sc.spot.x)*sc.ux+(p.pos.z-sc.spot.z)*sc.uz,1.26,1.67);
      return {x:sc.spot.x+trail*sc.ux+.34*sc.ox,
        z:sc.spot.z+trail*sc.uz+.34*sc.oz,face:h};
    }
    const edge=(sc.spot.x-h.pos.x)*sc.ox+(sc.spot.z-h.pos.z)*sc.oz;
    const drift=clamp(edge-1.03,-.22,0);
    const gap=hyp(p.pos.x-h.pos.x,p.pos.z-h.pos.z);
    const depth=clamp(gap,.89,1.22);
    return {x:h.pos.x+depth*sc.ux+drift*sc.ox,
      z:h.pos.z+depth*sc.uz+drift*sc.oz,face:h};
  }
  const covers=S.cover || (S.cover=[null,null]);
  let C=covers[t];
  if(C?.sc!==sc){
    if(sc.stage!=='hold')return null;
    const g=guardOf(h), b=guardOf(sc.screener);
    if(!b || !g || b===g)return null;
    const k=pickCover(sc);
    C=covers[t]={sc,g,b,k,t0:S.gameT,used:0,big:sc.screener,
      under:k==='drop' && h.three<1.02 && S.shotClock>6};
  }
  if(p!==C.g && p!==C.b || C.done)return null;
  if(!C.used && (sc.used || sc.slip))C.used=S.gameT;
  if(C.used && S.gameT-C.used>1.72)return null;
  const {ox,oz,ux,uz,spot:a}=sc;
  const side=(h.pos.x-a.x)*ox+(h.pos.z-a.z)*oz;
  const go=sc.used || side>sc.start+.13 && h.vel.x*ox+h.vel.z*oz>.65;
  const target=(deep,edge)=>({x:a.x+deep*ux+edge*ox,z:a.z+deep*uz+edge*oz,face:h,run:true});
  if(C.k==='switch'){
    // 先站在掩護後側接人。只有真的繞出去才交接對位。
    if(sc.used){
      if(guardOf(h)===C.g && guardOf(C.big)===C.b)swapDuty(t,C.g,C.b);
      C.done=1;
      return null;
    }
    if(p===C.b)return target(go ? .62 : 1.16, go ? .95 : .38);
    return null;
  }
  const dx=C.g.pos.x-h.pos.x,dz=C.g.pos.z-h.pos.z,gd=hyp(dx,dz);
  const bx=basketX(h.team), d=distB(h)||1, rx=(bx-h.pos.x)/d, rz=-h.pos.z/d;
  if(p===C.g){
    if(!go && !sc.slip)return null;
    // 繞下留出投籃空隙，繞上先過掩護的肩，再追到持球人身後。
    if(!sc.slip && (!sc.used || sc.stage==='hold' || sc.t<.19)){
      const f=(p.pos.x-a.x)*ux+(p.pos.z-a.z)*uz;
      const across=(p.pos.x-a.x)*ox+(p.pos.z-a.z)*oz;
      const line=C.under?1:-1;
      if(across<.42 && f*line>-.72)return target(line*.88, f*line>.42 ? .92:-.27);
    }
    const lead=clamp(.18*(gd-.72),.035,.22);
    return {x:h.pos.x+h.vel.x*lead+rx*.68,z:h.pos.z+h.vel.z*lead+rz*.68,face:h,run:gd>1.35};
  }
  if(C.k==='drop'){
    // 長人一面看球一面退守，保持在持球人與順下長人之間。
    const r=clamp(d*.61,1.68,5.4);
    const m=C.big, low=distB(m)<d-.3;
    const x=bx-rx*r,z=-rz*r;
    const shade=low ? .39 : .2;
    return {x:low?lerp(x,m.pos.x,shade):x,z:lerp(z,m.pos.z,shade),face:h,run:hyp(x-p.pos.x,z-p.pos.z)>2};
  }
  if(!C.used)return go ? target(-.42,.99) : target(.61,.77);
  // 延誤到小個子回位，立即找回自己的掩護人。
  if(gd<1.27 && dx*rx+dz*rz>.1 || S.gameT-C.used>1.05){C.done=true;return null;}
  return {x:h.pos.x+rx*.87+ox*.67,z:h.pos.z+rz*.87+oz*.67,face:h,run:true};
}
