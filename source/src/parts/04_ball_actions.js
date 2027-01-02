
import {gatherStep,rangeShot} from './shot-form.js';

// ================= 動作播放 =================
const downed = p => !!p && (p.action === 'fall' || p.action === 'getup' || p.fallen || p.action === 'dive'); // 跌坐在地或正在爬起來
const canAct = p => !!p && !p.action && !!p.A && !airborne(p);
// 播一段全身真人動作；o.on(事件) 對應片段裡的關鍵時刻（起跳、出手、落地、抓到球…）
function act(p, name, clip, o = {}) {
  if (name === 'layup' || name === 'dunk') p.fade = false;
  p.A.fix = null; p.tipped = false; p.action = name; p.actT = 0; p.evs = {}; p.sh = null; p.dunk = null; p.reachBall = null; p.A.an.absorb(); if (p.A.bl.on && !o.keepBall) p.A.bl.m = 'act';
  p.act = p.A.an.play(clip, { ...o, layup:name==='layup', on: (k, a) => { p.evs[k] = p.actT; o.on && o.on(k, a); }, end: a => { p.action = null; p.act = null; p.reachBall = null; o.end && o.end(a); } });
  // Every layup needs the attacking basket, including a step-through
  // after a pump fake. The arm and hand solver uses it before release.
  if(name==='layup')p.act.attack=S.attack[p.team];
  return p.act;
}
const evFrame = (clip, k) => db.by[clip].i[k];
const secTo = (A, k) => { const q = A.fast ? clamp(A.fast.to - A.from, 0, Math.max(0, A.ev[k] - A.from)) : 0; return Math.max(0, (A.ev[k] - A.from - q) / 30 / A.spd + (q ? q / 30 / A.spd / A.fast.r : 0)); };
// 從第 f 幀到出手還要幾秒：起跳前照收球的快慢、離地以後照跳多高（跳得高，在空中的時間就長）
const relLeft = (A, f = A.from) => { const e = A.ev.rel, o = Math.min(e, A.ev.off ?? e), F = A.fast, q = F ? clamp(Math.min(F.to, e) - f, 0, Math.max(0, o - f)) : 0; return Math.max(0, (Math.max(0, o - f) - q + (q ? q / F.r : 0)) / 30 / A.spd + (e - Math.max(f, o)) / 30 / A.spd * Math.sqrt(A.hs || 1)); };
// 球落點預測：t 秒後球的位置（含彈地）
function ballAt(t, o = V3()) { const p = o.copy(ball.pos); let vx = ball.vel.x, vy = ball.vel.y, vz = ball.vel.z; const n = Math.max(1, Math.ceil(t / 0.033)), h = t / n; for (let i = 0; i < n; i++) { vy -= G * h; p.x += vx * h; p.y += vy * h; p.z += vz * h; if (p.y < BALL_R) { p.y = BALL_R; vy = Math.abs(vy) * 0.76; vx *= 0.88; vz *= 0.88; } } return p; }

// ================= 球權 =================
function setPoss(team) { if (team !== S.poss) { S.passN = 0; S.shotClock = 24; S.poss = team; S.prs = null; S.fc = false; S.bcT = 0; S.chant = team === 1 && Math.random() < (S.quarter >= 4 && Math.abs(S.score[0] - S.score[1]) <= 10 ? 0.85 : 0.3); S.chantT = 0.4; for (const p of players) { p.keyT = 0; p.dkeyT = 0; p.post = null; } S.screen = [null, null]; if (team >= 0) aiCoach(team); } }
function aiCoach(offTeam) {
  if (offTeam === 1 || AUTO) { const r = Math.random(), F = clubAI(offTeam).fam || [0.4, 0.7, 0.88]; S.play[offTeam] = r < F[0] ? 'motion' : r < F[1] ? 'pnr' : r < F[2] ? 'post' : 'three'; if (S.play[offTeam] !== 'post' && paintD(1 - offTeam) < -0.5 && Math.random() < 0.25) S.play[offTeam] = 'post'; }   // 每一隊愛跑的東西不一樣（roster.js 的 ai.fam：傳切、擋拆、低位、外線的分界）
  const dt = 1 - offTeam;
  if (dt === 1 || AUTO) { const old = S.defense[dt], own = S.tacBy && S.tacBy[dt]; if (!own && (old === 'press' || Math.random() < 0.3)) S.defense[dt] = pickDefense(dt); if (old !== S.defense[dt] && dt === 1 && !AUTO) cast([S.defense[1] + '_t'], { team: 1, pri: 2, ttl: 5, cd: 80, cdk: 'def' }); }   // 全場緊迫另外在發球前決定（10g_coach.js 的 pressCall）
}
const DEF_NAMES = { man: '人盯人', zone: '2-3 區域聯防', press: '全場緊迫盯人' }, PLAY_NAMES = { motion: '自由進攻', pnr: '擋拆', post: '低位單打', three: '三分戰術' };
// A defender can knock the ball away without winning it. Last touch
// determines the inbound, control determines the turnover and steal.
function pokeLoose(handler,defender){
  releaseBall(handler,'loose');
  ball.poke={handler,defender};
  ball.lastTeam=defender.team;
  sfx.poke(ball.pos,camera);
}
function shotOnPass(p){
  return !globalThis.OLDSHOT && S.phase==='live' && ball.holder===p &&
    p.action==='pass' && p.passTo && p.passKind!=='oop' && !isUser(p.passTo);
}
// A pass may brush the receiver's own shirt before the palms close.
// A defender's deflection changes the last touch and ends the request.
function expectCatch(pass,p){
  return pass && pass.to?.team===p.team && !pass.lob && ball.lastTeam===p.team &&
    (pass.to===p || pass.from===p && !isUser(pass.to));
}
// A block changes the last touch for an out-of-bounds decision.
// It does not change which team attempted the shot. Keep the two
// separate for box-outs, putbacks, the box score and the announcer.
function reboundTeam() {
  return (ball.state==='shot' || ball.missed) ? (ball.shot?.team ?? ball.lastTeam) : ball.lastTeam;
}
function giveBall(p, how) {
  if (S.pendingFT) return; // 犯規後的球等罰球
  if(S.phase==='inbound' && S.ib?.step==='passed' && invalidTouch(p,S.ib)){
    outOfBounds(ball.pos.x,ball.pos.z,S.ib.team);
    return;
  }
  // Later quarters follow the first controlled possession, not the tip.
  if(S.poss<0 && S.tip?.res){
    if(S.quarter===1 && !S.tip.mid)S.arrow=1-p.team;
    hudT=0;
  }
  const poke=ball.poke;
  ball.poke=null;
  // A bad pass off a body is a turnover only if the other team
  // recovers. A passive collision alone does not earn a steal.
  if(!poke && how==='loose' && ball.state==='loose' && ball.pass?.carom &&
     S.phase==='live' && S.poss===ball.pass.from.team && S.poss!==p.team){
    S.stats[S.poss].tov++;
    ball.pass.from.st.tov++;
    // NBA 的記法：傳球被防守者碰下來、自己隊友撿到，抄截算碰到球的那個人；
    // 球是打到進攻方自己人才掉的，就算撿到的人
    const by=ball.pass.carom?.team===p.team?ball.pass.carom:p;
    S.stats[p.team].stl++;by.st.stl++;
  }
  if(poke && how==='loose' && ball.state==='loose' && S.phase==='live' &&
     S.poss===poke.handler.team && p.team===poke.defender.team){
    const {defender,handler}=poke;
    S.stats[p.team].stl++;
    defender.st.stl++;
    S.stats[handler.team].tov++;
    handler.st.tov++;
    pbpSteal(defender,!!poke.pass,handler);
  }
  const changed = p.team !== S.poss, wasShot = ball.state === 'shot' || ball.missed, passer = ball.pass ? ball.pass.from : null;
  if (wasShot && how === 'rebound' && S.phase === 'live') {
    const offensive=p.team===reboundTeam();
    if(p.team===1 && !offensive)sfx.groan();
    sfx.rebound(p.pos,camera,offensive);
    if(offensive)S.stats[p.team].oreb=(S.stats[p.team].oreb||0)+1;
    pbpRebound(p,offensive);
  }
  if(ball.pass?.lob && ball.pass.to!==p){
    const cutter=ball.pass.to;
    cancelLobGrip(cutter);
    cutter.oop=null;
  }
  // Only a clean reception of this exact pass can carry a tap
  // across the change of controller. Never inherit an intercepted tap.
  const feed=how==='pass' && ball.state==='pass' && ball.pass;
  const knockedBack=feed && ball.lastTeam===1-p.team;
  // The option to advance belongs only to this recovery. A catch of
  // a pass, including the throw-in itself, cannot inherit it.
  p.mayAdvance=(S.phase==='live' || S.phase==='inbound' && changed) && (changed || how==='rebound') &&
    (how==='rebound' || how==='steal' || how==='loose') && !inFront(p.team,p.pos.x);
  p.quickShot=feed && feed.to===p && expectCatch(feed,p) ? feed.quickShot : null;
  // A shirt can brush the pass just before the intended receiver
  // secures it. Only a continuing press counts through that glance.
  // A tap, a longer scramble or any change of possession cancels it.
  const glanced=how==='loose' && !changed && S.phase==='live' && !wasShot && !poke && ball.pass;
  if(glanced?.carom && S.gameT-glanced.caromTime<=.075 && glanced.to===p &&
     glanced.from.team===p.team && glanced.quickShot && glanced.quickShot.up==null){
    p.quickShot={...glanced.quickShot,holdAfterTip:true};
  }
  const intercepted=how==='steal' && ball.state==='pass' && p.lane?.ps===ball.pass ||
    how==='loose' && !!(poke?.pass || ball.pass?.carom ||
       ball.state==='loose' && !p.action && S.poss>=0 && !wasShot && S.phase==='live') && !!p.A.pendingGive;
  // Sample incoming velocity before transferring possession.
  p.catchStride = how==='pass' && ball.pass?.to===p && speedOf(p)>1.25 ? {x:p.vel.x,z:p.vel.z} : null;
  if(S.phase==='live')sfx.receive(ball,p,camera,how,p===ctrl);
  else if(how!=='loose')sfx.catch(how==='pass' ? (p===ctrl?.9:.55) : 1.2);
  if(ball.swipes)ball.swipes.length=0;
  ball.state = 'held'; ball.holder = p; ball.shot = null; ball.pass = null; ball.lastTeam = p.team; ball.vel.set(0, 0, 0);
  // The five-second post count belongs to a continuous dribble.
  // A return pass or a recovered deflection begins a new possession
  // for this player even when the team keeps the shot clock.
  p.backT=0;
  p.holdT = 0; p.pickAt = -9; p.decT = how === 'pass' ? rand(0.1, 0.22) : rand(0.15, 0.35); p.drib = false; p.usedDrib = false; p.catchT = S.gameT; p.combo = 0; p.lastMove = null; p.lastMoveT = 0; p.space = null; p.moveOn = 0; p.closeT = 0;
  // 空接已從觸球點沿手掌滾入。取得球權時保留這段動量。
  if (!p.dunk?.guiding) p.A.take(ball.pos.x, ball.pos.y, ball.pos.z, p.act && p.act.c.b != null ? 'act' : 'hold',intercepted);
  p.A.reach[0] = p.A.reach[1] = null;
  if (how === 'rebound' || (wasShot && how !== 'pass')) { S.stats[p.team].reb++; p.st.reb++; if (p.team === S.poss && ball.rimTouched) S.shotClock = 14; else setPoss(p.team); S.fc = inFront(p.team, p.pos.x); } else setPoss(p.team);
  if (how === 'pass' && S.phase === 'live') triCatch(p);
  if (how === 'loose' || how === 'steal') S.fc = inFront(p.team, p.pos.x);
  if (globalThis.CAL && changed) calTurn(p, how);
  if (S.phase === 'live' && changed && (how === 'steal' || how === 'loose' || (how === 'rebound' && wasShot))) { S.trans = { team: p.team, t: 4.5 * (2 - (clubAI(p.team).tempo || 1)) * (clubAI(p.team).run || 1) }; S.back = { team: p.team, t0: S.gameT }; transMatch(p); }   // 攻守轉換：對位照現在站的位置重新分（10e_rotate.js），要在下面決定玩家接手誰之前
  if (how === 'pass' && !S.trans && S.shotClock > 21 && clubAI(p.team).tempo < 0.9 && !inFront(p.team, p.pos.x) && !isUser(p)) S.trans = { team: p.team, t: 3.4 };   // 快節奏的球隊：對方剛得分也馬上往前推
  if (how === 'pass' && S.phase === 'live') { const g = guardOf(p); if (g && hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z) > 1.8) g.closeT = 1.1; }
  ball.missed = false; ball.rimTouched = false; if (how === 'pass' && S.phase === 'live') pbpCatch(p, nearestOpp(p)[1]);
  if(how==='pass' && passer && passer.team===p.team){
    S.assist={passer,to:p,t:S.gameT};
    if(S.phase==='live' && S.fc && !inFront(p.team,p.pos.x)){
      // The team never had control in the frontcourt: this same pass
      // came from the backcourt and was caught on the run just short
      // of the line. The leading edge crossing is not a backcourt.
      if(!knockedBack && !feed?.crossed){violation('回場違例',true);return}
      S.fc=false;if(knockedBack)S.bcT=0;
    }
  }
  if(S.phase==='inbound'){
    // NBA Rule 8 III-e. The exception applies to the throw-in itself,
    // never to the next live pass. Steals establish a new possession.
    const same=S.ib?.team===p.team;
    const back=!inFront(p.team,p.pos.x);
    S.phase='live';S.ib=null;
    if(same && back && !knockedBack && frontThrowRequired()){
      violation('回場違例',true);return;
    }
    S.fc=!back;
    if(!same || S.ibFront || !back)S.bcT=0;
  }
  if (S.phase === 'tipoff') S.phase = 'live';
  followBall(p, changed, how === 'pass' ? passer : null);
}
// 對位：預設照位置（第幾個防第幾個）。防守時可能換過防（S.dmap：我方第 i 個人現在防對方第幾個；S.dmapB：對方防守時的同一張表。見 10c_plays.js 的 userSwitch、10e_rotate.js），
// 所以一律用這兩個函式查，不要直接寫 teams[..][p.idx]
const dmapOf = t => t ? S.dmapB : S.dmap;
function guardOf(handler) { const m = dmapOf(1 - handler.team); if (m) { for (const q of teams[1 - handler.team]) if (q && m[q.idx] === handler.idx) return q; } return teams[1 - handler.team][handler.idx]; }
function manOf(p) { const m = dmapOf(p.team); return teams[1 - p.team][m ? m[p.idx] : p.idx]; }
// 傳球：手只在離手的位置留一下下（不然會彈），馬上照動作本身把手臂送出去——留太久會變成球走了、手停在半路
function releaseBall(p, state) {
  if(ball.swipes)ball.swipes.length=0;
  p.backT=0; ball.poke=null; const b = p.A.bl; ball.pos.set(b.x, b.y, b.z); p.A.drop(state === 'shot', state === 'pass' ? 0.03 : 0); if (state === 'shot') p.A.snapT = 0.3; ball.state = state; ball.holder = null; ball.lastTeam = p.team; p.drib = false; p.usedDrib = false; }
function startDribble(p, hand) {
  if (p.drib || p.usedDrib || ball.holder !== p || p.action) return false;
  const A = p.A;
  const choose = hand == null;
  if (choose) {
    const g = nearestOpp(p)[0];
    hand = A.hand;
    if (g && S.phase === 'live') {
      const a = wrap(dirTo(p, g.pos.x, g.pos.z) - p.facing);
      if (Math.abs(a) > 0.35 && Math.abs(a) < 2.4) hand = a > 0 ? 1 : 0;
    }
  }
  if (A.heldCatch || A.receiveT > 0) hand = A.catchToDribble(hand, choose);
  p.drib = true;
  A.bl.m = 'drib';
  A.hand = A.bl.h = hand;
  A.mode = '';
  A.setMode('drib');
  A.an.startDrib = 1;
  A.an.dribGo = 1;
  A.an.want = true;
  return true;
}
function pickUp(p) { if (p.drib) { p.pickAt = S.gameT; p.backT=0; p.drib = false; p.usedDrib = true; } if (p.A.bl.on) p.A.bl.m = 'hold'; }
function launch(from, target, apexExtra) { const H = Math.max(from.y, target.y) + apexExtra, vy = Math.sqrt(2 * G * (H - from.y)), t = vy / G + Math.sqrt(2 * (H - target.y) / G); return V3((target.x - from.x) / t, vy, (target.z - from.z) / t); }

// ================= 投籃 =================
// 命中率：先看有沒有人守。大空檔的機率高很多（但不會每球都進），有人貼著手就明顯變低
// 防守的人離多遠（公尺） → 0 貼身、0.5 有點空、1 大空檔
const openness = cd => smooth(0.85, 2.9, cd);
// 籃下出手被干擾多少（0 沒人管、1 有人跳起來把手罩在球要走的路上）。
// 看的是防守者離「出手的人到籃框」這條路線多近、手有沒有舉、有沒有跳；被甩在身後的人幾乎不算
function finishPress(p) {
  const fx = basketX(p.team) - p.pos.x, fz = -p.pos.z, fl = hyp(fx, fz) || 1; let w = 0, w2 = 0;
  for (const q of opp(p)) {
    if (!q.A || q.hidden || downed(q)) continue;
    const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, d = hyp(dx, dz); if (d > fl + 1.6) continue;
    const u = clamp((dx * fx + dz * fz) / (fl * fl), 0, 1), r = hyp(dx - fx * u, dz - fz * u) + (dx * fx + dz * fz < -0.2 * fl * d ? 0.35 : 0);
    const up = airborne(q) || q.action === 'block' || q.action === 'contest', act = up ? 1 : q.handsUp > 0.12 ? 0.66 : 0.42;
    const k = (1 - smooth(0.4, up ? 1.4 : 1.15, r)) * act * clamp(0.55 * q.def + 0.45 * q.blk, 0.8, 1.25) * (q.slowT > 0.15 ? 0.6 : 1);
    if (k > w) { w2 = w; w = k; } else w2 = Math.max(w2, k);
  }
  return Math.min(1, w + w2 * 0.3) * (p.openT > 0 ? 0.6 : 1);
}
// 起跳之後閃過了擋在前面的人（反手、從籃框底下鑽過去），出手的那一刻身邊是空的，可是人已經被逼到另一邊、身體也扭了：
// 一路上被干擾得最厲害的那一下還要算進去，隔越久影響越小。原本只看離手那一瞬間，鑽過補防的人就跟沒人守一樣必進
function finW(p) { const w = finishPress(p); return p.action === 'layup' && p.finA === p.act && !globalThis.NOFK ? Math.max(w, 0.8 * (p.finK || 0)) : w; }
function finTrack(p, dt) {
  if (p.finA !== p.act) { p.finA = p.act; p.finK = 0; }
  p.finK = Math.max((p.finK || 0) * Math.exp(-0.9 * dt), finishPress(p));
}
function shotProb(p, d, cd, three, kind) {
  if (kind === 'layup' && !p.floater) {   // 上籃、挑籃：沒人干擾就該進；越靠近、手越高、跳得越準的防守越難進
    const w = finW(p), nd = nearestOpp(p)[0], A = clubAI(p.team), k = 0.25 + 0.75 * w;
    return lerp(0.985, isUser(p) || !globalThis.NOLJ ? 0.50 : 0.43, w)   // 電腦沒有手指可以對時機，被干擾時低一點
      - (nd && nd.blk > 1.6 ? 0.06 * w : 0) - 0.11 * paintD(1 - p.team) * k + (p.slash ? 0.05 * w : 0) - (A.cold && A.star !== p.uid ? A.cold * k : 0) - (1 - p.sta) * (0.05 + 0.08 * w);
  }
  if (p.openT > 0) cd += 1.0; if (kind === 'hook') cd *= 1; const flt = kind === 'layup' && p.floater, o = openness(cd), nd = nearestOpp(p)[0], dq = nd ? clamp(nd.def, 0.8, 1.35) : 1, rimP = nd && nd.blk > 1.6 && cd < 1.8 && hyp(nd.pos.x - basketX(p.team), nd.pos.z) < 2.2; let a, b;   // a 被貼住、b 大空檔
  if (kind === 'dunk') { const w = rimWall(p); a = 0.92 - 0.46 * w * (1.35 - postering(p)); b = 0.99 - 0.2 * w; }
  else if (flt) {
    // Keep the close runner's touch. Long runners lose accuracy from
    // the takeoff spot even if the shooter has sailed into the lane.
    const k = 0.6 + 0.4 * p.floatSk, long = smooth(4.75, 8.75, d);
    a = clamp(0.50 - (d - 2.2) * 0.07, 0.30, 0.50) * k - 0.16 * long;
    b = clamp(0.84 - (d - 2.2) * 0.07, 0.62, 0.84) * k - 0.26 * long;
    if (three) { a *= .86; b *= .89; }
  }
  else if (kind === 'hook') { a = (d < 2.5 ? 0.48 : d < 4 ? 0.40 : 0.28) * p.shoot; b = (d < 2.5 ? 0.80 : d < 4 ? 0.68 : 0.50) * p.shoot; }
  else { const T = [[0, 0.46, 0.91], [2.5, 0.40, 0.84], [4.5, 0.34, 0.75], [7.0, 0.30, 0.67], [7.3, 0.24, 0.60], [8.4, 0.20, 0.54], [9.4, 0.12, 0.33], [10.6, 0.06, 0.15], [13, 0.02, 0.04]]; let k = 0; while (k < T.length - 2 && d > T[k + 1][0]) k++; const u = clamp((d - T[k][0]) / (T[k + 1][0] - T[k][0]), 0, 1), sk = three ? p.three : p.shoot; a = lerp(T[k][1], T[k + 1][1], u) * sk; b = lerp(T[k][2], T[k + 1][2], u) * (0.5 + 0.5 * sk); if (speedOf(p) > 2.4) { a -= 0.03; b -= 0.06; } }
  let q = lerp(a - (dq - 1) * (kind === 'dunk' ? 0.08 : 0.22) * (1 - o), b, o); if (rimP) q -= kind === 'dunk' ? 0.05 : 0; q -= kind === 'jump' && d > 3.4 ? 0.085 * lineD(1 - p.team) * (1 - 0.85 * o) : 0.11 * paintD(1 - p.team) * (1 - 0.7 * o);   // 防守硬的球隊：同樣的距離也更難投（手一定在臉上、腳步站得住）；籃下弱的反過來
  { const A = clubAI(p.team); if (A.cold && A.star !== p.uid && kind !== 'dunk') q -= A.cold; }   // 進攻不是強項的球隊（台中）、王牌以外的人（台南）
  return q - crowdTax(p, kind) - pullTax(p, kind, three, o) - (1 - p.sta) * (0.12 - 0.06 * o);
}
// 自己運球拔起來投，比接到球就投難：腳步還沒停穩、球剛從地上收起來。控球越好的人差越少；真的大空檔只差一點
function pullTax(p, kind, three, o) { if (kind !== 'jump' || !(ball.holder === p && p.drib || S.gameT - (p.pickAt ?? -9) < 1.1)) return 0; return (three ? 0.085 : 0.035) * clamp(1.75 - 0.7 * p.handle, 0.55, 1.2) * (1 - 0.45 * o); }
// 除了最近的那個防守者，身邊每多一個人擋在前面或旁邊就更難進（被甩在身後的不算）。原本只看最近的一個，兩個人包夾跟一個人守一樣好進
function crowdTax(p, kind) {
  const near = nearestOpp(p)[0], bx = basketX(p.team), fx = bx - p.pos.x, fz = -p.pos.z, fl = hyp(fx, fz) || 1, cost = { layup: 0.11, hook: 0.07, jump: 0.07, dunk: 0.04 }[kind] || 0.05; let t = 0;
  for (const q of opp(p)) { if (q === near || downed(q)) continue; const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, d = hyp(dx, dz); if (d > 1.7 || (dx * fx + dz * fz) / (fl * (d || 1)) < -0.35) continue; t += cost * smooth(1.7, 0.9, d); }
  return Math.min(t, cost * 2);
}
// Read the shooting lane once when the meter appears. A defender on the
// far shoulder cannot shrink it merely by standing close to the hip.
const NORMAL_RANGE=8.6;
function shotWindow(p,d,three,moving){
  const x=basketX(p.team)-p.pos.x,z=-p.pos.z;
  let pressure=0;
  for(const q of opp(p)){
    if(!q.A || q.hidden || downed(q))continue;
    const a=q.pos.x-p.pos.x,b=q.pos.z-p.pos.z,dist=hyp(a,b);
    if(dist>2.4)continue;
    const forward=(a*x+b*z)/(d*dist || 1);
    const front=smooth(-.1,.82,forward);
    const raised=airborne(q) || q.action==='block' || q.action==='contest';
    const active=raised?1:q.handsUp>.12?.84:.50;
    const close=1-smooth(.61,raised?2.38:1.98,dist);
    const tight=front*active*close*clamp(q.def,.9,1.3);
    pressure=Math.max(pressure,tight);
  }
  let w=.062*(three?p.three:p.shoot);
  w*=d<5?1.15:d<7.24?1:d<=NORMAL_RANGE?.88:.60;
  w*=1-.55*clamp(pressure,0,1);
  if(moving)w*=.85;
  w*=(.85+.15*p.sta)*[1.4,1.15,1][S.diff];
  // Keep a usable release even at 30 Hz. For a reluctant shooter
  // the old flat minimum erased the advantage of getting open.
  // Reserve a little more time for a clean look in normal range.
  const floor=d<=NORMAL_RANGE ? .032-.008*smooth(0,.6,pressure) : .024;
  return clamp(w,floor,.10);
}
// 上籃、拋投、勾射也有甜蜜點：手舉到最高、球要離開手指的那一刻放開就進。防守越積極，綠色區越窄
function finishWindow(p, kind) {
  const w = finishPress(p); let r = kind === 'hook' ? 0.060 * p.shoot : p.floater ? 0.062 * p.floatSk : 0.080 * (p.slash ? 1.1 : 1);
  r *= (1 - 0.55 * w) * (0.85 + 0.15 * p.sta) * [1.4, 1.15, 1][S.diff];
  return clamp(r, 0.036 - 0.008 * w, 0.11);
}
// 手指已經放開（點一下就走）＝不看時機，照防守的狀況算；還按著的才出現力道條
function finishMeter(p, A) {
  p.sh = null; if (!isUser(p) || p.forceMake != null) return;
  const rT = relLeft(A); if (!(rT > 0.05)) return;
  p.sh = { t: 0, T: rT, R: rT + LATE, up: null, win: finishWindow(p, p.shotKind), lay: true };
  if (inp.b1) setZone(p.sh); else { p.sh.tap = true; p.sh.up = rT; }
}
// 站穩、修正腳步會讓動作比原本估的慢一點：離出手還有一段時間時，照動作現在走到哪裡重新估，綠色區才會剛好在球離開手的那一刻
function aimFinish(p) {
  const q = p.sh, A = p.act, an = p.A.an; if (q.up != null || p.released || !A || A.scoop || an.act !== A) return;
  const left = relLeft(A, an.f);
  if (left > 0.1 && Math.abs(q.t + left - q.T) > 0.012) { q.T = q.t + left; q.R = q.T + LATE; if (isUser(p) && !q.tap) markZone(q); }
}
// 跳投片段：from＝切入點範圍（片段幀）、az＝球飛出去的方向相對身體朝向（度）、rate＝速度
const JS = { js1: { from: [7, 13], az: -21, rate: 1.06 }, js2: { from: [4, 10], az: -19, rate: 1.0 }, js3: { from: [9, 15], az: -19, rate: 1.06 }, js4: { from: [15, 26], az: -6, rate: 1.24 }, js5: { from: [46, 53], az: -9, rate: 1.12 }, js6: { from: [5, 16], az: 6, rate: 1.1 }, js7: { from: [14, 26], az: -28, rate: 1.16 }, ss5: { from: [11, 16], az: -21, rate: 1.05 }, ss6: { from: [12, 17], az: -25, rate: 1.05 },
  gs1: { from: [23, 28], az: -38, rate: 1.1 }, gs2: { from: [8, 20], az: -28, rate: 1.14 }, gs3: { from: [15, 21], az: -14, rate: 1.06 }, gs4: { from: [13, 17], az: -36, rate: 1.22 }, gs5: { from: [16, 21], az: -46, rate: 1.05 } };
const STYLE = [['js1', 'js1'], ['js2', 'gs3'], ['js3', 'js3'], ['js1', 'ss5'], ['js3', 'gs1'], ['js2', 'js1']];
const GATHER = { js4: 1.62, js5: 1.36, js6: 1.5, js7: 1.5, js1: 1.12, js3: 1.12, gs2: 1.5, gs4: 1.25, ss5: 1.15, ss6: 1.15 };
// 每位球員有自己的一套投籃片段：j 定點、p 往前急停、l／r 往左右移動、b 後撤步、f 後仰、t 轉身、h 罰球（片段名＝代號＋背號，高雄隊＋100）
const sigId = p => p.sid ?? p.uid, sig = (p, tag) => { const n = tag + p.uid; if (db.by[n]) return n; const k = tag + sigId(p); return db.by[k] ? k : null; };   // 自己有做的動作先用自己的，沒有才借體型、位置相近的人的
const jsOf = n => { const j = db.by[n] && db.by[n].j; return j ? { from: j.fr, az: j.az, rate: j.rt, gr: j.gr, fh: j.fh } : { ...JS[n], gr: GATHER[n] }; };
function jumpShot(p, fade, turn, pullUp = false) {
  const bx = basketX(p.team), d = distB(p), three = isThreeSpot(p.pos.x, p.pos.z, p.team), az = dirTo(p, bx, 0), v = speedOf(p), m = v > 0.4 ? wrap(Math.atan2(p.vel.x, p.vel.z) - az) : 0, mir = !!p.lefty, sg = mir ? -1 : 1; let clip, tag;
  if (turn) { clip = 'gs4'; tag = 't'; } else if (fade) { clip = 'gs5'; tag = 'f'; } else if (v > 2.0) { clip = Math.abs(m) < 0.85 ? (p.drib ? (p.style % 3 === 2 ? 'gs2' : v > 3 || p.style % 2 ? 'js4' : 'js7') : 'js7') : Math.abs(m) > 2.3 ? 'js5' : m < 0 ? 'js6' : 'js5'; tag = Math.abs(m) < 0.85 ? 'p' : Math.abs(m) > 2.3 ? 'l' : m * sg < 0 ? 'r' : 'l'; } else { clip = STYLE[p.style][three ? 1 : 0]; tag = 'j'; }
  if (pullUp) tag = 'p';
  const step = tag==='j' && S.phase==='live' && !p.sbShot && !p.forceJS && gatherStep(p,az);
  if (step) tag=step.tag;
  if (p.sbShot) { p.sbShot = false; clip = 'gs1'; tag = 'b'; } clip = sig(p, tag) || clip; if (p.forceJS) clip = p.forceJS; if (p.drib) pickUp(p); const J = jsOf(clip), az2 = () => dirTo(p, bx, 0) - J.az * sg * D2R;
  // off 事件在這一格更新球員位置前送出，此時 p.pos 還是最後的地面位置。
  // 有些投籃片段沒有離地事件，讓 releaseShot 直接採用當下位置。
  p.shotX = p.shotZ = null;
  p.shotKind = 'jump'; p.released = false; const close = nearestOpp(p)[1];
  const ci = db.by[clip].i, mt = tag === 'j' && ci.load != null && v < 0.6 ? [J.from[0] + 1, Math.max(J.from[0] + 1, Math.min(J.from[1], Math.round(ci.load) - 1))] : J.from;   // 站著投：從膝蓋還在往下蹲的那幾格接進去（先沉一下再起來，球也跟著沉），不要直接從最低點往上彈
  const A = act(p, 'shoot', clip, { mir, match: mt, late: 0.02, key: 'rel', tgt: { yaw: az2() }, gain: 1.9, rate: J.rate, on: k => {
    if (k === 'off') {
      p.shotX = p.pos.x; p.shotZ = p.pos.z;
      if (A.fadeAway) {
        // 起跳那一刻一次決定速度，落地前不再隨搖桿變向。靠邊線時給雙腳留空間。
        const x = -Math.sin(az), z = -Math.cos(az);
        const edge = Math.min((HX-.4-Math.sign(x)*p.pos.x)/Math.max(.001,Math.abs(x)),
          (HZ-.4-Math.sign(z)*p.pos.z)/Math.max(.001,Math.abs(z)));
        // Both the face-up and turnaround clips already retreat. Set one
        // airborne velocity and let the planted foot absorb it on landing.
        const time = (A.ev.land-A.ev.off)/(30*A.spd);
        const space = smooth(.24,1.08,edge);
        const travel = (.51+.074*smooth(0,4,v))*space;
        A.bal = {x:x*travel/time,z:z*travel/time};
        p.A.an.dvx = p.A.an.dvz = 0;
      }
    }
    // A gather can still become a fake. Call the shot from the planted
    // position at take-off, or on release for clips without that marker.
    if ((k==='off' || (k==='rel' && A.ev.off==null)) &&
        !p.released && ball.holder===p && S.phase==='live')
      pbpShotUp(p);
    if (k === 'rel' && !p.released && ball.holder === p) releaseShot(p);
    if (k === 'land') p.landT = 0.2;
  }, end: () => { p.sh = null; } });
  A.jumpShot = true;
  // Use the same two-hand gather and pad clearance as a close finish
  // while turning out of the post. The clip and scoring stay jump shots.
  if(turn){A.layup=true;A.attack=S.attack[p.team]}
  A.pullUp = tag === 'p';
  if (A.pullUp || tag === 'l' || tag === 'r') A.gatherVelocity = step || {x:p.vel.x,z:p.vel.z};
  // The final signature may have switched to a step-back. Only call
  // and score a fade when this clip actually carries the lean and plant.
  if ((tag==='f' || tag==='t') && !p.forceJS && A.ev.off < A.ev.rel && A.ev.rel < A.ev.land) {
    A.fadeAway = {x:Math.sin(az), z:Math.cos(az), turn:tag==='t', lean:.393+.042*smooth(.55,2.3,2.7-close)};
  }
  p.fade = !!A.fadeAway;
  // 腳在三分線附近：收球這幾步踩到線外再起跳，不會往前滑半步踩線。只管到起跳，跳起來照樣自然往前飄
  if (!globalThis.NOLO && (tag === 'j' || tag === 'p' || tag === 'l' || tag === 'r') && !p.forceJS && !A.fadeAway && S.phase === 'live' && p.three >= .7 && A.ev.off != null && A.ev.off < A.ev.rel) {
    const g = lineGap(p.pos.x, p.pos.z, p.team), c = BASKET_X - Math.sqrt(THREE_R ** 2 - THREE_SIDE ** 2), side = p.pos.x * S.attack[p.team] > c;
    if (g > -.45 && g < .3) {
      const ux = side ? 0 : (p.pos.x - bx) / d, uz = side ? Math.sign(p.pos.z) : p.pos.z / d, k = Math.max(0, .13 - g);
      A.tk = { x: p.pos.x + ux * k, z: clamp(p.pos.z + uz * k, .3 - HZ, HZ - .3) }; A.tgt.x = A.tk.x - ux * .1; A.tgt.z = A.tk.z - uz * .1; A.maxWarp = 1.5;
    }
  }
  A.az = az2; if (A.ev.land) A.to = Math.min(A.to, A.ev.land + 9); if (A.ev.load && J.gr) A.fast = { to: A.ev.load, r: J.gr * (close < 1.3 ? 1.12 : 1) }; // 收球、停步加快，起跳到出手維持真人速度；有人撲過來收得更快
  // 玩家按投籃到離地太久的動作（多半是跑動中停下來的那幾種）：只加快收球、停步那一段，離地之後照真人速度
  if (isUser(p) && !p.forceJS && !globalThis.OLDSHOT && A.ev.off != null && A.ev.off < A.ev.rel) { const F = A.fast || { to: A.ev.load || A.ev.off - 2, r: 1 }, seg = Math.max(0, F.to - A.from) / 30 / A.spd / F.r; A.fast = F; const over = secTo(A, 'off') - 0.32; if (over > 0.01 && seg > 0.05) F.r *= seg / Math.max(seg * 0.6, seg - over); else if (F.r === 1) A.fast = null; }
  { const W = p.A.an.persona && p.A.an.persona.shot;   // 每個人收球、蹬地的快慢不一樣，落地往前飄或往後退也不一樣（persona.js）
    if (W && !p.forceJS && !globalThis.NOSHP) {
      const r = isUser(p) ? Math.max(0.97, W.pace) : W.pace; if (A.fast) A.fast.r *= r; else if (A.ev.off != null && A.ev.off < A.ev.rel) A.fast = { to: A.ev.off, r };
      if (!A.fadeAway && tag !== 'h' && (tag !== 'b' || W.drift < 0)) { const x = Math.sin(az), z = Math.cos(az), f = W.drift * (tag === 'j' ? 1 : 0.5); A.drift = { x: x * f + z * W.side, z: z * f - x * W.side }; }
    } }
  if (!p.forceJS) A.rangeForm = rangeShot(A, d, tag);
  const rT = secTo(A, 'rel'); p.sh = { t: 0, T: rT, R: rT + LATE, up: null, range:d, deep:d>NORMAL_RANGE, win:shotWindow(p,d,three,v>2) }; if (isUser(p)) setZone(p.sh); if (globalThis.CAL) p.est = calShot(p, d, three); notifyShot(p);
}
const LATE = 0.12; // 甜蜜點的正中央＝手舉到最高、球離開手的那一刻。動作照自己的速度做完、不等手指；力道條在那之後還留 0.12 秒，晚一點點放開也算得到
// 弧形力道條：小籃球沿著弧線往上跑，在綠色區放開
function setZone(q){
  $('meter').classList.toggle('deep',!!q.deep);
  $('meter').classList.remove('flash');setMeter(0);
  markZone(q);
}
function markZone(q){
  const [a,b]=meterRange(q);
  $('mz').setAttribute('stroke-dasharray',`0 ${a*100} ${(b-a)*100} 200`);
}
function setMeter(u) { u = clamp(u, 0, 1); $('mf').setAttribute('stroke-dasharray', `${(u * 100).toFixed(2)} 200`); const a = (-38 + 76 * u) * D2R; $('mb').setAttribute('transform', `translate(${(-40 + 84 * Math.cos(a)).toFixed(2)} ${(64 - 84 * Math.sin(a)).toFixed(2)}) rotate(${(u * 300).toFixed(0)})`); }
// 上籃片段：along／right＝出手時身體相對籃框的位置（沿路線方向／路線右側）、yaw＝出手時身體朝向相對路線
const LU = { lu1: { from: [15, 32], along: -0.10, right: 0.58, yaw: 91, rate: 1.14, smax: 1.4 }, lu2: { from: [12, 34], along: -0.74, right: 0.10, yaw: 44, rate: 1.32, smax: 1.45 }, lu3: { from: [13, 40], along: 0.42, right: 0.30, yaw: -51, rate: 1.2, smax: 1.35 } };
// 整段動作（收球、兩步、起跳、出手、落地）的上籃與灌籃：站位與朝向直接從動作本身算；ra／rr＝出手點離籃框（沿路線、往路線左邊）
const GL = { gl1: { from: [6, 22], rate: 1.2, ra: 0.76, rr: 0.3 }, gl2: { from: [4, 16], rate: 1.24, ra: 0.78, rr: 0.26 }, gl3: { from: [8, 19], rate: 1.14, ra: 0.8, rr: 0.16 }, gl5: { from: [5, 17], rate: 1.14, ra: 0.76, rr: 0.3 }, gl6: { from: [6, 19], rate: 1.2, ra: 0.78, rr: 0.26 }, gl7: { from: [6, 22], rate: 1.12, ra: 0.76, rr: -0.3, left: true }, gl8: { from: [20, 22], rate: 1.2, ra: 0.52, rr: 0 },
  gd1: { from: [6, 17], rate: 1.12, ra: 0.02, rr: 0 }, gd2: { from: [6, 15], rate: 1.12, ra: 0.02, rr: 0, left: true }, gd3: { from: [6, 16], rate: 1.12, ra: 0.02, rr: 0 }, gd4: { from: [5, 16], rate: 1.12, ra: 0.02, rr: 0 }, gd5: { from: [6, 16], rate: 1.12, ra: 0.02, rr: 0, two: true }, gd6: { from: [6, 20], rate: 1.14, ra: 0.02, rr: 0, two: true }, gd7: { from: [4, 5], rate: 1.15, ra: 0.02, rr: 0, two: true } }, _glp = {};
const glOf = n => { const j = db.by[n] && db.by[n].j; return j ? { from: j.fr, rate: j.rt, ra: j.ra, rr: j.rr, two: !!j.two, lh: !!j.lh } : GL[n]; };
function glParam(name) {
  if (_glp[name]) return _glp[name]; const g = glOf(name), c = db.by[name], f0 = c.s + (g.from[0] + g.from[1] >> 1), rel = Math.round(c.s + c.i.rel), D_ = db.rootDelta(f0, rel, false, {}), a = db.palmAt(rel, false, g.left || g.lh ? 0 : 1, new Float32Array(3)), b = g.two ? db.palmAt(rel, false, 0, new Float32Array(3)) : a, px = (a[0] + b[0]) / 2, pz = (a[2] + b[2]) / 2, cs = Math.cos(D_.yaw), sn = Math.sin(D_.yaw), qx = cs * px + sn * pz, qz = -sn * px + cs * pz, l = hyp(D_.x, D_.z), still = l < 0.35, ux = still ? sn : D_.x / l, uz = still ? cs : D_.z / l;
  return _glp[name] = { ...g, still, along: -(qx * ux + qz * uz + g.ra), right: -(-qx * uz + qz * ux - g.rr), yaw: wrap(D_.yaw - Math.atan2(ux, uz)) / D2R };
}
const luOf = n => LU[n] || glParam(n);
// 騰空往前飛多遠：助跑越快飛越遠。片段自己的位移只管助跑那兩步，起跳點＝出手點往回推這段距離（從罰球線起步就真的是跨兩大步、飛過去）
function flyPlan(p, name, hs, spd, dunk, b = 0) {
  const c = db.by[name], i = c.i; if (i.off == null || i.rel == null) return null; const off = Math.round(c.s + i.off), D_ = db.rootDelta(Math.max(c.s, off - 3), Math.min(off + 1, c.e - 1), false, {}), vn = hyp(D_.x, D_.z) / 4 * 30 * spd * p.A.k, v0 = speedOf(p);
  return { T: Math.max(0.12, i.land != null ? p.A.an.airSec(i, i.rel, hs, spd, dunk) : (i.rel - i.off) / 30 / spd * Math.sqrt(hs)), v: clamp(v0 * (0.74 + 0.14 * b) + 0.35, Math.max(1.2, vn * 0.8), Math.max(1.3, Math.min(vn + 1.6 + 1.2 * b, dunk ? 5.3 : 4.4))), v0, spd };
}
function pathPlan(p, name, mir, rim, U, fly) { // 算出從現在位置到起跳點、出手點的路線、最合適的切入幀與步幅
  const sg = mir ? -1 : 1, jj = db.by[name].j; if (jj && jj.rvs) rim = V3(rim.x - Math.sign(rim.x) * 0.10, RIM_H, -Math.sign(p.pos.z || 1) * 0.92); // 反手：從籃下鑽過去，在籃框另一側將近一公尺、籃板前面放手，球往回往上打板進
  let ux = rim.x - p.pos.x, uz = rim.z - p.pos.z, l = hyp(ux, uz) || 1, T; ux /= l; uz /= l;
  for (let i = 0; i < 4; i++) { const rx = -uz * sg, rz = ux * sg; T = { x: rim.x + ux * U.along * p.scale + rx * U.right * p.scale, z: rim.z + uz * U.along * p.scale + rz * U.right * p.scale }; ux = T.x - p.pos.x; uz = T.z - p.pos.z; l = hyp(ux, uz) || 1; ux /= l; uz /= l; }
  const c = db.by[name], rel = Math.round(c.s + (c.i.rel ?? c.i.apex)), off = fly ? Math.round(c.s + c.i.off) : rel, FM = fly ? fly.v * fly.T : 0, vd = fly ? Math.max(1.6, fly.v0 * 0.86) : 0, an = p.A.an, D_ = {}; let best = null;
  for (let f = c.s + U.from[0]; f <= c.s + U.from[1]; f++) { db.rootDelta(f, off, mir, D_); const n = Math.max(0.2, hyp(D_.x, D_.z) * p.A.k), base = an.poseCost(f, mir) * 0.05 + (f - c.s - U.from[0]) * 0.002;
    if (!fly) { const sc = l / n, e = Math.log(sc), cost = e * e * 9 + base; if (!best || cost < best.cost) best = { cost, f: f - c.s, sc, n, fast: 1, F: 0 }; continue; }
    // 助跑和騰空要分到多少距離：步幅不要拉太大、助跑速度接近現在的速度、起跳後的速度也接得上（不會煞停再飛出去）
    for (let q = 1; q >= 0.3; q -= 0.1) { const F = clamp(FM * q, 0.05, Math.max(0.05, l - 0.25)), lg = Math.max(0.05, l - F), sc = lg / n, e = Math.log(sc), vg = lg / Math.max(0.1, (off - f) / 30 / fly.spd), fast = clamp(vd / vg, 0.94, 1.3), a = Math.log(vg * fast / vd), b = Math.log(Math.max(0.3, F / fly.T) / Math.max(1.2, Math.min(vd * 0.82, fly.v))), cost = base + e * e * 7 + a * a * 2.2 + b * b * 1.5 + (FM - F) * 1.3; if (!best || cost < best.cost) best = { cost, f: f - c.s, sc, n, fast, F }; } }
  const F = best.F; return { ...best, T, tk: fly ? { x: T.x - ux * F, z: T.z - uz * F } : null, yaw: Math.atan2(ux, uz) + U.yaw * D2R * sg, dist: l, ux, uz };
}
// 上籃的完整規劃：先決定跳多高（滯空多久），再決定飛多遠
function layPlan(p,n,mir,rim,U,cd) {
  const rate=U.rate*(.96+.04*p.sta);
  const d=distB(p), v=speedOf(p);
  let target=U;
  if((/^l[AB]/.test(n) || /^lC/.test(n) && !p.forceLU) && !U.float &&
     !db.by[n].j?.rvs && db.by[n].j?.bs!=='gl2'){
    // Leave a flight between the fingertips and the rim. On a running
    // scoop use the last step for height rather than stretching it to
    // the same paint mark regardless of where the gather began.
    const runway=smooth(1.56,3.35,d), pace=smooth(1.6,4.3,v);
    const space=runway*(.40+.39*pace+.23*smooth(3.1,4.8,d))*
      (/^lC/.test(n)?.67:1);
    target={...U,along:U.along-space/p.scale};
  }
  const hs=U.float ? clamp(U.rise/p.A.an.airPeak(n,rate),.83,2.32) :
    layHop(p,n,p.jmp*(cd<1.2?1.07:cd>3?.97:1)*(.93+.07*p.sta),U.rate);
  const P=pathPlan(p,n,mir,rim,target,U.float?null:flyPlan(p,n,hs,rate,false));
  P.hs=hs;P.rate=rate;
  return P;
}
// 在球回手前就記住收球意圖。急停、往後拉、半推拋投各有獨立的進入條件。
function shotRead(p) {
  if (!p || p.post || p.forceLU || p.forceDK || p.forceStyle || p.forceJS || p.sbShot) return null;
  const d = distB(p), B = toRim(p), v = speedOf(p), toward = p.vel.x*B.x + p.vel.z*B.z;
  // 手勢優先於前一招和殘留的跑速，包含急停反向的第一格。
  if (isUser(p) && d > 1.35 && stickTo(p, B) < -.55) return 'fade';
  if (p.lastMove === 'spin' && p.lastMoveT > 0 && d > 1.65 && d < 4.6 && toward > -.5) return 'spin';
  if (isUser(p)) {
    // 按鍵時記住助跑和角度，等運球回手時再判斷體力、落腳距離和護框者。
    if ((inp.sprintHeld || inp.b3 || inp.dashNew) && p.canDunk && d<1.35 && v<2.15) return 'stand';
    if ((inp.sprintHeld || inp.b3 || inp.dashNew) && p.canDunk && p.sta > .28 &&
        d > 1.35 && d < 5.7 && toward > 1.6 && toward > v*.62) {
      const straight = Math.abs(p.vel.x*B.z-p.vel.z*B.x) < 1.5;
      return d >= 3.45 && straight && v > 4.25 && Math.abs(stickSide(p,B)) <= .5 ? 'tom' : 'two';
    }
    if (p.drib && d > 3.7 && d < 7.8 && inp.mag < .22 && toward > 2.1) return 'pull';
    // A deliberate half-stick drive (or F with a direction) asks for
    // one running step. At long range require forward momentum so a
    // small stick correction cannot take away the normal jump shot.
    if(!inp.sprintHeld && p.drib && d>1.84 && d<9.3 && stickTo(p,B)>.82 &&
       (keys.KeyF || inp.mag>=.45 && inp.mag<.72) &&
       (d<6.5 || toward>Math.max(1.45,.64*v)))return 'float';
  } else if (d>1.9 && d<6.8) {
    const [guard,gap]=nearestOpp(p);
    const read=midrangeRead(p,guard,gap,d,basketX(p.team));
    if(read)return read;
    if (p.drib && toward > 1.45 && d > 3.3 && d < 6.4) {
      const g = rimGuard(p);
      if (g && g.blk > 1 && distB(g, p.team) < 2.35) return d > 5.25 && gap > 1.6 ? 'pull' : 'float';
    }
  }
  return null;
}
function startShot(p, read = shotRead(p), cut = null, post = null) {
  if (!canAct(p) || ball.holder !== p) return;
  if (globalThis.SQL && (!p.sq || S.gameT - p.sq.t > 1.6)) { const d0 = distB(p), L = opp(p).map(q => [hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z), eta(q, p.pos.x, p.pos.z, 0.7), ((p.pos.x - q.pos.x) * q.vel.x + (p.pos.z - q.pos.z) * q.vel.z) / (hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z) || 1), q.H]).sort((a, b) => a[1] - b[1]), B0 = toRim(p); p.sq = { t: S.gameT, d: d0, three: isThreeSpot(p.pos.x, p.pos.z, p.team), c: nearestOpp(p)[1], e: L[0][1], e2: L[1][1], cl: L[0][2], v: speedOf(p), to: p.vel.x * B0.x + p.vel.z * B0.z, room: roomAtRelease(p), sc: S.shotClock, h: p.holdT, role: p.role, sk: p.three, sh: p.shoot, drib: p.drib ? 1 : 0, post: p.post ? 1 : 0, read: read || '', crowd: laneCrowd(p), H: p.H, oH: L[0][3], trap: p.A.bl.fly ? 1 : 0 }; }
  // A post dribble can still be on the floor when the shot button
  // goes down. Capture the requested shoulder now. Releasing the stick
  // during the bounce must not turn the hook into a turnaround jumper.
  if(p.post && isUser(p) && !post){
    const dir=toRim(p);
    post={step:stickTo(p,dir)>.6, side:inp.x*dir.z-inp.z*dir.x};
  }
  // Read the lane once, at the button press. A final dribble can take
  // another metre and turn a long approach into a short two-foot plant.
  if (!cut && (read==='tom' || read==='two' || !read && !p.post && !isUser(p) &&
        distB(p)<5 && hasDunkReach(p))) cut=dunkCut(p);
  if (p.A.bl.fly) {
    const drive = !p.post && (!read || read==='spin' || read==='float') &&
      (read==='float' || distB(p)<5.7) && p.vel.dot(toRim(p))>Math.max(1.6,speedOf(p)*.62);
    // Keep the speed at the button press, before waiting for the bounce.
    const approachVelocity=read==='pull'?{x:p.vel.x,z:p.vel.z}:null;
    // 按下就加快最後一拍。跳投保留快速起手，切入則在最後一步同步
    // 減速、迎球，別在回彈球還低於腰部時強行切進舉球動作。
    const quick = isUser(p) && !globalThis.OLDSHOT;
    if (quick) p.A.bl.rush = 2.1;
    p.queue = { fn: () => startShot(p, read, cut, post), read, drive, power:!!cut, approachVelocity, t: p.post ? (quick ? .2 : .42) : cut ? .52 : quick && !drive ? .12 : .24, age:0, shot:true };
    return;
  } // 球還在地上彈：等球回到手上再收球出手
  const d = distB(p), [nd0, cd] = nearestOpp(p), bx = basketX(p.team), B = V3(bx - p.pos.x, 0, -p.pos.z).normalize(), v = speedOf(p), toward = p.vel.x * B.x + p.vel.z * B.z;
  // Under the cylinder there is no runway for the low-post spin
  // or the retreat in a turnaround. Finish around the outside shoulder
  // on the planted base, including a last dribble that crossed the rim.
  if(p.post && (d<.96 || d<1.85 && post?.step)){
    p.post=p.postPick=null;
    return closeShot(p);
  }
  if (read === 'fade') return d<.87 ? closeShot(p) : jumpShot(p, true);
  if (stepThrough(p)) return;
  if (p.post && post?.step && dropStep(p)) return;
  if (p.post) {
    const lat=post ? post.side :
      p.postPick==='hook' || !p.postPick && Math.random()<.6 ? (Math.random()<.5 ? 1 : -1) : 0;
    p.post=p.postPick=null;
    if(Math.abs(lat)>.4 && d<4.4)return hookShot(p,Math.sign(lat));
    return jumpShot(p,true,true);
  }
  if (read === 'pull') return jumpShot(p, false, false, true);
  if ((read === 'two' || read === 'tom') && d > 1.35 && toward > 1.6) return layup(p, read, cut);
  if (read === 'spin' && d > 1.55) return layup(p, read);
  if (read === 'float' && d > 1.5) return layup(p, read);
  const wantBack = isUser(p) ? (inp.mag > 0.5 && inp.x * B.x + inp.z * B.z < -0.5) : (!smart(p) && cd < 1.2 && v < 1.5 && Math.random() < 0.3);
  if (d < 1.9 && toward < 2 || d < 1.35) return closeShot(p,null,read==='stand'||read==='tom'||read==='two');
  if (isUser(p) && inp.sprintHeld && d >= 5.7 && d < 8.8 && toward > 3.2 && toward > v * .75 && p.drib && S.trans && S.trans.team === p.team && rimOpen(p)) return layup(p,null,cut);   // 快攻、前面沒有人、按著加速：一路攻到底上籃，不要在三分線附近急停跳投
  if (d < 5.7 && toward > 1.6 && toward > v * 0.62) return layup(p, null, cut); if (d < 6.8 && p.floatSk > 1 && !(isUser(p) && inp.sprintHeld) && toward > 2.2 && toward > v * 0.8 && p.drib && rimGuard(p) && cd > 0.8) return layup(p); // 籃下有人守：老遠就高拋
  jumpShot(p, wantBack && v < 2.4);
}
// 離籃框還太遠、收球兩步搆不到：先照原本速度再運一兩步，距離剛好才收球起跳（不會劈腿跨大步）
// 上籃要跳多高：讓出手那一刻球到得了籃框旁邊（不會從籃框下面往上丟）
function layHop(p, name, base, spd = 1.15) { const c = db.by[name], ht = c.j ? c.j.ht : 2.9, an = p.A.an; if (!ht || !c.i || c.i.rel == null) return base; const o = db.ball(Math.round(c.s + c.i.rel) - 1, false, {}); if (!(o.y > 0.5)) return base; const want = ht + (p.jmp - 1) * 0.35 - (1 - p.sta) * 0.06 - o.y * p.A.k, a = an.hopLift(name, 'rel', 1, spd), b = Math.max(0.05, an.hopLift(name, 'rel', 2, spd) - a); return clamp(1 + (want - a) / b, base * 0.8, Math.max(base * 0.8, 0.72 * p.jmp / Math.max(0.05, an.airPeak(name, spd)))); }
function approach(p, P, fn) { if (P.sc <= 1.42 || P.dist<2.9 || !p.drib || (p.appr && p.appr.t > 0.75)) { p.appr = null; return false; } if (!p.appr) p.appr = { t: 0 }; p.appr.fn = fn; p.appr.x = P.ux; p.appr.z = P.uz; return true; }
// 籃下有沒有人守：離籃框最近、站在我和籃框之間（或正要跳起來封）的防守者
// 正前方有沒有「人牆」（0～1）：站在我和籃框之間、身體擋在路線上、來得及跳的防守者。灌籃看這個數字。
// 原本灌籃的命中率只看「最近的人多近」，而且被貼住也有九成二：補防的人都站到框前面了，還是照樣灌進去
function rimWall(p) {
  const bx = basketX(p.team), d = distB(p) || 1, ux = (bx - p.pos.x) / d, uz = -p.pos.z / d; let w = 0;
  for (const q of opp(p)) {
    if (downed(q) || !solid(q)) continue; const dx = q.pos.x + q.vel.x * 0.12 - p.pos.x, dz = q.pos.z + q.vel.z * 0.12 - p.pos.z, a = dx * ux + dz * uz, l = Math.abs(dx * uz - dz * ux), r = hyp(q.pos.x - bx, q.pos.z); if (a < 0.12 || a > d + 0.45) continue;
    const k = smooth(1.0, 0.35, l) * smooth(3.3, 2.2, r) * (q.slowT > 0.15 || q.landT > 0 ? 0.45 : 1) * clamp(0.72 + 0.28 * q.blk + (q.H - p.H) * 1.1, 0.6, 1.15); w = Math.max(w, k) + Math.min(w, k) * 0.35;
  }
  return Math.min(1, w);
}
// 這個人敢不敢、能不能在人前面灌：衝框的人和彈性好的長人可以，其他人看到有人就改上籃
const postering = p => clamp(0.42 + (p.slash ? 0.24 : 0) + (p.jmp - 1) * 1.2 + (p.role >= 3 ? 0.1 : 0), 0.3, 0.86);
function rimGuard(p) { const bx = basketX(p.team), d = distB(p); let best = null, bd = 9; for (const q of opp(p)) { if (downed(q)) continue; const r = hyp(q.pos.x - bx, q.pos.z), a = hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z); if (r < 2.4 && r < d + 0.3 && a < d + 1 && r < bd) { bd = r; best = q; } } return best; }
// 挑上籃方式：先看狀況（前面有沒有人、籃下有沒有大個子、角度、速度、快攻），再從這位球員自己的幾招裡挑最接得上目前腳步的
// The gather is relative to the feet, not a target ring around the
// hoop. A short runner enters on the last stride; further out the
// player still lifts early, with a little more forward impulse.
function floatU(p,n,d){
  const U=luOf(n),c=db.by[n];
  const pace=smooth(1.2,5.4,speedOf(p)),range=smooth(2.5,8.4,d);
  const space=smooth(1.85,4.2,d);
  const step=Math.min(Math.max(.195,d-1.38),
    .65+space*(.33+.32*pace)+.36*range);
  const off=Math.floor(c.i.off);
  const last=off-6;
  const first=Math.min(last,Math.max(U.from[0],off-Math.round(7+5*space)));
  const rise=(.325+.068*pace+.062*space-.055*range)*p.jmp*(.91+.09*p.sta);
  return {...U,from:[first,last],along:(step-d)/p.scale,right:0,
    float:true,rise,rate:U.rate*(.96+.046*pace+.036*range)};
}
const NOBAG = { euro: 1, clutch: 1, rev: 1, float: 1 };
function crossUnder(p){
  // A diagonal drive *at* the basket has a sideways component too.
  // Only go under when driving the baseline or aiming across the rim.
  if(inp.mag<=.5 || inp.z*p.pos.z>=0 || Math.abs(inp.z)<.35 || Math.abs(p.pos.z)<.72)return false;
  const B=toRim(p);
  return Math.abs(B.z)>.76 || stickSide(p,B)*Math.sign(p.pos.z)*S.attack[p.team]>.22;
}
function pickLayup(p, rim, lat, user, cd) {
  const v = speedOf(p), bx = rim.x, left = Math.abs(lat) < 0.7 ? p.A.hand === 0 : lat < 0, d = distB(p), g = nearestOpp(p)[0], ux = (bx - p.pos.x) / d, uz = -p.pos.z / d, ahead = opp(p).some(q => { const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, f = dx * ux + dz * uz; return f > 0.5 && f < 2.6 && Math.abs(dx * uz - dz * ux) < 0.8; }), side = Math.abs(p.pos.z) > Math.abs(bx - p.pos.x) * 1.3, L = [], add = (n, w) => { if (n) L.push([n, w]); };
  if (user && !p.forceLU) { const e = euroPick(p, rim, ux, uz); if (e) return e; }
  const own = sig(p, 'lA'), rg = rimGuard(p), rd = rg ? hyp(rg.pos.x - bx, rg.pos.z) : 9, across = user && crossUnder(p); let flt = null;
  if (own) {
    const big = rg && (rg.role >= 3 || rg.blk > 1.1), B = sig(p, 'lB'), bs = db.by[B].j.bs, br = !rg && cd > 2, cutIn = ahead && v > 2.6; add(own, 0); // 招牌上籃
    const bag = user ? NOBAG : p.bag; if (bs === 'gl2') add(B, (cutIn ? -1.0 : 0.3) - (bag.euro - 1) * .3); else if (bs === 'gl5') add(B, v < 3.4 || cd < 0.8 ? -0.5 : 0.3); else add(B, 0.1); // 有人擋在前面用歐洲步、被貼住用雙腳硬上
    add(sig(p, 'lC'), rg && rd < 1.9 ? -0.75 + (p.slash ? -0.25 : 0) - (p.handle - 1) * 0.4 - (bag.clutch - 1) * .3 : (br ? 0.5 : 0.8) - (bag.clutch - 1) * .3); // 有人守在籃下：先拉桿閃開
    if (side || across) add(sig(p, 'lR'), (across ? -1.2 : rg && rd < 2 ? -0.7 : -0.1) - (bag.rev - 1) * .3); // 從側邊、底線切進來：從籃下繞到另一側反手放
    flt = sig(p, 'lF'); if (flt && d > 3.0 && !(user && inp.sprintHeld) && (rg && rd < d - 0.9 || p.floatSk > 1 && cd > 0.9)) add(flt, (big ? -1.3 : -0.55) - (p.floatSk - 1) * 2.2 - smooth(3.4, 4.6, d) * 0.5 - (bag.float - 1) * .25); // 籃下有大個子：不進去，老遠就把球高高拋過他的手
    if (side) add('lu2', 1.2);
  } else { add('gl1', 0); add('gl6', 0.25); if (v > 3.6 && cd > 0.8) add('gl7', -0.35); if (ahead && v > 2.6) add('gl2', -0.9); if (v < 3.4 || p.role >= 3 || (g && cd < 0.8)) add('gl5', p.role >= 3 ? -0.5 : -0.1); if (side && !user) add('gl3', 0.1); if (Math.abs(lat) < 1.3 && Math.abs(bx - p.pos.x) > 1.5) add('lu2', 0.2); }
  if (p.forceLU) { L.length = 0; add(sig(p, p.forceLU) || p.forceLU, 0); }
  let best = null; for (const [n, w] of L) { if (!db.by[n]) continue; const j = db.by[n].j, U = /^lF/.test(n) ? floatU(p, n, d) : luOf(n), mir = j && j.rvs ? lat > 0 : left !== !!U.left, P = layPlan(p, n, mir, rim, U, cd), c = P.cost + w + rand(0, 0.7) + (U.float || d < 2.4 ? 0 : Math.max(0, clamp(v * 0.36, 0.5, 1.7) - P.F) * 2.2); if (P.sc > 1.42 && p.drib ? c > 90 : false) continue; if (!best || c < best.c) best = { c, n, mir, U, P }; } return best;
}
// 依實際摸高和剩餘體力決定能否到框。按鍵提示和收球使用同一個判定。
function hasDunkReach(p) {
  const available = p.runLift - .145*(1-smooth(2.4,4.7,speedOf(p))) - .14*(1-smooth(.28,.82,p.sta));
  return p.canDunk && RIM_H+.155-p.reach <= available && p.sta > .28 && speedOf(p) > 2.6;
}
// A lone rim protector can contest the dunk. Only switch to a layup
// if a body occupies the plant or a second defender shuts the lane.
// Availability and success are separate: lift, contact and ball
// deflections still apply even on a deliberate power finish.
function powerLane(p,standing=false) {
  const d=distB(p)||1, ux=(basketX(p.team)-p.pos.x)/d, uz=-p.pos.z/d;
  let bodies=0;
  for(const q of opp(p)) {
    if(downed(q)||!solid(q))continue;
    const dx=q.pos.x+q.vel.x*.10-p.pos.x, dz=q.pos.z+q.vel.z*.10-p.pos.z;
    const along=dx*ux+dz*uz, lateral=Math.abs(dx*uz-dz*ux);
    if(along<-.10 || along>d+.45 || lateral>.65)continue;
    if(++bodies>1 || !standing && d-along>1.06 && lateral<.48)return false;
  }
  return true;
}
function layup(p, read = null, cut = null) {
  const s = S.attack[p.team], bx = basketX(p.team), rim = V3(bx, RIM_H, 0), d = distB(p), cd = nearestOpp(p)[1], lat = p.pos.z * s, user = isUser(p); // lat>0：從進攻方的右側切入
  const rg = rimGuard(p), wideOpen = !rg && cd > 2;
  const power = read === 'two' || read === 'tom';
  const direct=(bx-p.pos.x)*s>d*.62 && !(user && crossUnder(p));
  // The last plant brakes a heavy finisher. hasDunkReach already
  // deducts the lift lost to that deceleration and to fatigue. An
  // open lane shouldn't require the same sprint from a guard and a
  // centre with another 20 cm of standing reach.
  const pace=speedOf(p),stride=direct && pace>2.65 && p.vel.dot(toRim(p))>pace*.84;
  const atRim=!read && !p.forceLU && !p.appr && wideOpen && d>1.42 && d<2.24 &&
    stride && (!user || inp.mag>.86 && Math.abs(stickSide(p,toRim(p)))<.32);
  if(atRim && hasDunkReach(p))return runDunk(p,null,cut);
  const can = hasDunkReach(p) && ((user && power) || p.role>=2 || wideOpen && speedOf(p)>4.15);
  const over = user && (power || inp.sprintHeld) ? powerLane(p) : rimWall(p)<=postering(p)*(user?1:.8);
  const dunk = p.forceStyle || p.forceDK || (can && over && (user ? inp.sprintHeld : d < 5 && cd > (p.slash ? 0.55 : 0.75) && Math.random() < (wideOpen ? 0.72 : (p.slash ? 0.42 : 0.24) * (rg && rg.role >= 3 ? 0.75 : 1))));
  if ((dunk || power && can && over) && (!read || power) && !(p.appr && p.lupick)) return runDunk(p, read, cut);
  let K = p.appr ? p.lupick : null; p.reverse = !!(K && K.rev);
  // With no room to stretch the second step or plant for power,
  // lift off one foot. Keep baseline reverses and requested moves.
  const runner=!K && !p.forceLU && direct && d>1.41 && d<2.45 && (!read || power) &&
    (stride || power || rg && pace>2.25) && (power || !user || stickTo(p,toRim(p))>.8);
  if (read === 'float' || runner) {
    const n = sig(p, 'lF') || 'lF7', U = floatU(p, n, d);
    const mir = Math.abs(lat)>.49 ? lat<0 : !!p.lefty;
    K = { n, U, mir, P: layPlan(p, n, mir, rim, U, cd) };
  } else if (user && !p.forceLU && Math.abs(p.pos.x)>HX-4.4 && crossUnder(p)) { p.reverse = true; const n = sig(p, 'lR') || 'gl3', U = luOf(n), j = db.by[n].j, mir = j && j.rvs ? lat > 0 : lat < 0; K = { n, mir, U, rev: true, P: layPlan(p, n, mir, rim, U, cd) }; }
  else if (!K) { K = pickLayup(p, rim, lat, user, cd); if (!K) { p.appr = p.lupick = null; return jumpShot(p, false); } K.rev = !!(K.U && db.by[K.n].j && db.by[K.n].j.rvs); p.reverse = K.rev; } else { if (K.U.float) K.U = floatU(p, K.n, d); K.P = layPlan(p, K.n, K.mir, rim, K.U, cd); } // 還在靠近：沿用一開始選的方式
  const { n: name, mir, U, P } = K; p.lupick = K; if (approach(p, P, () => layup(p, read))) return; p.lupick = null; if (P.sc > 1.9) return jumpShot(p, false); if (p.reverse) { tutEv('reverse');  } if (p.drib) pickUp(p); p.released = false; p.shotKind = 'layup'; p.floater = !!U.float;  p.sh = null;
  if(U.float)p.shotX=p.shotZ=null;
  const A=act(p,'layup',name,{
    mir,from:P.f,key:'rel',tgt:{x:P.T.x,z:P.T.z,yaw:P.yaw},tk:P.tk,
    gain:1.5,scale:clamp(P.sc,U.float?.36:.74,1.3),rate:P.rate,hs:P.hs,
    on:k=>{
      // As on a jumper, off fires before the root moves in this tick.
      if(k==='off' && U.float){p.shotX=p.pos.x;p.shotZ=p.pos.z}
      if(k==='rel' && !p.released && !A.scoop && ball.holder===p)releaseShot(p);
      if(k==='land')p.landT=.2;
    }
  });
  if(U.float){
    const grip=db.ball(A.ev.rel-1,mir,p.A.tmp);
    const hand=grip.wl===grip.wr ? +(!A.c.j?.lh !== !!mir) : +(grip.wr>grip.wl);
    const side=(hand?1:-1)*.115*p.scale,step=Math.min(.54,P.dist*.39);
    const px=p.pos.x+P.ux*step+P.uz*side,pz=p.pos.z+P.uz*step-P.ux*side;
    A.runner={ux:P.ux,uz:P.uz,hand,px,pz,pace:smooth(1.2,5.4,speedOf(p)),reach:smooth(2.5,8.4,d)};
    A.strikeFrame=A.ev.rel;
  }
  A.leap = 1.1; if (P.tk) { A.fast = { to: A.ev.off, r: P.fast }; A.steer = 3.5; }
  A.maxWarp = 2.4;   // 照自己的步伐上籃，只容許修正一點點；以前上限 4，差太遠時人會被拉過去
  A.clutch = name===sig(p,'lC');
  p.clutched = false;
  A.to = Math.min(A.to, A.ev.land + 11); p.euro = null; finishMeter(p, A); notifyShot(p);
}
// 籃下：不跑動，雙腳起跳直接放進（或雙手灌籃）
function closeShot(p, st, requested=false) { p.floater = false;
  const bx=basketX(p.team),s=S.attack[p.team],cd=nearestOpp(p)[1];
  const rangeNow=distB(p),user=isUser(p);
  // A standing dunk needs a clear shoulder outside the cylinder and
  // a base already within reach. Holding sprint is a request for power,
  // never permission to drag a planted player to a different launch mark.
  const power=user && (requested || inp.sprintHeld);
  const base=rangeNow>.46 && rangeNow<.94*p.scale && (bx-p.pos.x)*s>-.10 &&
    speedOf(p)<2.15;
  const dk=!st && p.forceStyle || p.canDunk && base &&
    RIM_H+.17-p.reach<.76*p.jmp && p.sta>.3 && (user ? powerLane(p,true) : rimWall(p)<=postering(p)*.8) &&
    (user?power : cd>.7 && Math.random()<(cd>1.2?.26:.08));
  if(dk)return standDunk(p);
  if(p.drib)pickUp(p);
  p.shotKind='layup';p.released=false;p.sh=null;p.reverse=false;
  const fake=!st && cd<1.3 && !isUser(p) && Math.random()<.4;
  const pn=(!fake && !st && sig(p,'lP')) || 'gl8',U=glParam(pn),c=db.by[pn];
  const from=fake?6:pn==='gl8'?21:U.from[0]+1;
  // If the dribble has just returned, account for the last braking
  // step before choosing which side of the net the arm can rise on.
  const speed=speedOf(p);
  const brake=clamp(speed*speed/(2*Math.max(.18,rangeNow*.42)),10,24);
  const drift=.5*speed/brake;
  const front=(bx-p.pos.x-p.vel.x*drift)*s,lat=(p.pos.z+p.vel.z*drift)*s,range=hyp(front,lat);
  const bearing=s*Math.PI/2,turn=wrap(p.facing-bearing);
  // From the restricted area take the OUTSIDE shoulder past the net.
  // At zero distance there is no direction to the rim. Keep the
  // player's open shoulder (or their usual hand if facing square).
  const back=smooth(.03,-.29,front);
  const hand=Math.abs(lat)>.13 ? Math.sign(lat)*(back>.4?-1:1) :
    range<.8 && Math.abs(turn)>.42 ? -Math.sign(turn) : p.lefty ? -1 : 1;
  const mir=!!(U.lh || U.left)!==(hand<0);
  const open=1-smooth(.16,.94,range);
  const aim=Math.atan2(lat,Math.max(.14,front))*smooth(.02,.3,range)-hand*open*1.21;
  // An approach from behind the plane of the basket needs a pivot
  // towards the court while gathering, before the arm starts to rise.
  const pivot=clamp(1.92-front*1.35-Math.max(0,Math.abs(lat)-.42),1.75,2.78);
  const yaw=bearing+lerp(aim,-hand*pivot,back)+U.yaw*D2R*(mir?-1:1);
  // A standing finish has a vertical takeoff. Preserve its own weight
  // shift, but never pull the hips to an absolute launch point in air.
  const travel=db.rootDelta(c.s+from,Math.round(c.s+c.i.land),mir,{});
  const scale=Math.min(.8,.19/(hyp(travel.x,travel.z)*p.A.k+.035));
  const A=act(p,'layup',pn,{from,mir,key:'rel',tgt:{yaw},scale,gain:1.6,rate:1.2,
    hs:layHop(p,pn,.95*p.jmp,1.2),on:k=>{
      if(k==='rel' && !p.released && !p.clutched && ball.holder===p)releaseShot(p);
      if(k==='land')p.landT=.2;
    }});
  A.closeSide=Math.abs(lat)>.10 ? Math.sign(lat) : front<-.46 ? -hand : hand;
  A.plantBrake=brake;A.maxWarp=2;
  p.clutched=false;A.to=Math.min(A.to,A.ev.land+10);finishMeter(p,A);notifyShot(p);
}
function hookShot(p, side) { // side：沿著籃框方向的左(+)右(-)側出手
  const bx = basketX(p.team), yaw = dirTo(p, bx, 0), mir = side < 0; if (p.drib) pickUp(p); p.shotKind = 'hook'; p.released = false; p.sh = null; p.fade = false; act(p, 'shoot', 'lu4', { mir, from: 30, key: 'rel', tgt: { yaw: yaw + (mir ? -1 : 1) * 52 * D2R }, gain: 1.7, rate: 1.35, scale: 0.55, on: k => { if (k === 'rel' && !p.released && ball.holder === p) releaseShot(p); if (k === 'land') p.landT = 0.2; } });
  p.act.layup=true;p.act.attack=S.attack[p.team];finishMeter(p,p.act);
  notifyShot(p);
}
// 球的路徑由程式指定（籃下放球、灌籃）：手和手臂用 IK 跟著球
function handPath(p, hand, fn) { p.A.bl.m = 'path'; p.A.bl.src = 'p'; const c = V3(); p.A.path = (dt, q) => { const A = p.A, an = A.an, y = an.root.yaw, sn = Math.sin(y), cs = Math.cos(y), k = A.k, P = A.body.P, r = fn(0, q), sh = (hand ? BN.RArm : BN.LArm) * 3, sd = hand ? -1 : 1, U = BN.UpperChest * 3, lx = P[U] + sn * 0.33 * k, ly = P[U + 1] - 0.18 * k, lz = P[U + 2] + cs * 0.33 * k, L = (A.aA + A.aB) * 0.96 + 0.06 * k; c.set(P[sh] + sn * 0.16 * k + cs * sd * 0.02, P[sh + 1] + L, P[sh + 2] + cs * 0.16 * k - sn * sd * 0.02); q[0] = lerp(lx, c.x, r.up); q[1] = lerp(ly, c.y, r.up) + Math.sin(r.up * Math.PI) * 0.05; q[2] = lerp(lz, c.z, r.up); if (r.done && !p.released && ball.holder === p) { p.pathRel = true; } return { l: hand ? r.two : 1, r: hand ? 1 : r.two, up: r.up }; }; }

// 第二次按球或點鞋可提早到收球期。把意圖交給該次收球或助跑，避免下個球權誤觸。
function requestClutch(p) {
  if (!p || ball.holder !== p || !isUser(p) || !(inp.b1Down || inp.dashNew || inp.b4Down)) return;
  const take = p.action === 'layup' && !p.released ? p.act :
    p.appr && p.lupick ? p.appr : p.queue?.drive ? p.queue : null;
  if (!take) return;
  take.clutch = true;
  inp.b1Down = inp.b4Down = inp.dashNew = false;
}
function resumeGather(p, q) {
  q.fn();
  if (q.approachVelocity && p.act?.pullUp) p.act.gatherVelocity=q.approachVelocity;
  if (!q.clutch) return;
  if (p.action === 'layup' && p.act) p.act.clutch = true;
  else if (p.appr && p.lupick) p.appr.clutch = true;
}
// 拉桿沿胸廓移動。先在持球側收低，另一手接穩才往外上方挑出。
// 使用剩餘滯空時間，晚按時縮短收球幅度，避免落地才出手。
function clutchLayup(p) {
  const A=p.A, {an,bl,body,k}=A, a=an.act, P=body.P, u=3*BN.UpperChest;
  const left=an.airLeft(a,an.f);
  if (!(left>.21)) return;
  const sn=Math.sin(an.root.yaw), cs=Math.cos(an.root.yaw);
  const x0=bl.x-P[u], y0=bl.y-P[u+1], z0=bl.z-P[u+2];
  // Some run-ups leave the last bounce below the hip at take-off.
  // Finish gathering it before asking the far hand to come across.
  if (a.clutch && y0<-.40*k && left>.5 && a.ev.rel-an.f>2) return;
  const side=x0*cs-z0*sn, front=x0*sn+z0*cs;
  const start=[0,1].map(h=>{
    const v=A.palm(h,[0,0,0]);
    const x=v[0]-bl.x,y=v[1]-bl.y,z=v[2]-bl.z,d=Math.max(.001,Math.hypot(x,y,z));
    return {x:(x*cs-z*sn)/d,y:y/d,z:(x*sn+z*cs)/d,d};
  });
  // The first palm is selected once, from the real take-off grip. A
  // late change of mind leaves time for a same-hand scoop only.
  const source=Math.abs(start[0].d-start[1].d)>.03 ? +(start[1].d<start[0].d) :
    Math.abs(side)>.08 ? +(side<0) : A.hand;
  // A fingertip can brush the rising bounce while the guide palm is
  // closer. Wait for the carrying hand before starting the exchange.
  if(a.clutch && left>.50 && a.ev.rel-an.f>2 && start[source].d>.18*k)return;
  // A floater has a shorter flight even when the input came early.
  // Allow time to show the ball and pull it back before the final reach.
  // The plant and landing are already timed to the running clip.
  // Complete the second lift near its release, before the hips carry
  // the shooting shoulder under the hoop. Leave time for a late tap.
  const flight=an.airLeft(a,a.ev.off);
  const beat=left-Math.max(.3*flight,an.airLeft(a,a.ev.rel)-.022);
  // A high show of the ball needs a longer dip than a low gather.
  const dip=.402+.086*smooth(.16,.64,y0/k);
  const T=Math.min(.54,left*(.88-.08*smooth(.36,.55,left)),Math.max(dip,beat));
  const depth=smooth(.19,.315,T);
  const hand=T<.32?source:1-source;
  const sign=hand?-1:1,sh=3*(hand?BN.RArm:BN.LArm);
  const lift=depth*clamp(.33*k-y0,0,clamp(.22*k-y0,.14*k,.305*k));
  const bottom=lerp(y0,Math.min(y0,-.085*k),depth);
  const load=.20*smooth(0,.06,lift)+.045*smooth(.14,.305,lift/k);
  // A high show has farther to travel before crossing the chest.
  // Give the dip some of the second lift, on the same airtime.
  const low=.49+.016*smooth(.15,.34,y0/k);
  let glassSide=0;
  a.scoopHand=source;
  a.finishHand=hand;
  const grips=a.scoopGrip=[{},{}];
  a.palms ||= new Float32Array(8);
  a.palmsReady=true;
  for(let h=0;h<2;h++){
    const i=h?39:27;
    a.palms.set(body.D.subarray(i/3*4,i/3*4+4),h*4);
    // Carry the wrist and the elbow plane through the mid-air change.
    grips[h].offset=[P[i]-P[i-6],P[i+1]-P[i-5],P[i+2]-P[i-4],
                     P[i-3]-P[i-6],P[i-2]-P[i-5],P[i-1]-P[i-4]];
  }
  const bx=basketX(p.team),lead=3*(source?BN.RArm:BN.LArm);
  let elapsed=0;
  p.clutched=a.scoop=true;
  a.carrySide=null;
  tutEv('clutch');
  if(p.sh && !p.sh.tap && p.sh.up==null){p.sh.T=p.sh.t+T;p.sh.R=p.sh.T+LATE}
  // The new scoop starts at the displayed centre, which already
  // includes the clearance from the ribs. Don't add that offset twice.
  A.bo.fill(0);
  bl.m='path'; bl.src='p'; bl.ox=bl.oy=bl.oz=0;
  A.path=(dt,q)=>{
    elapsed+=dt;
    const t=a.scoopT=clamp(elapsed/T,0,1);
    const peak=smooth(0,Math.max(.01,load),t);
    const down=smooth(load,low,t),across=smooth(.12,.78,t);
    // Leave the fingertips on a rising tangent, without freezing at
    // either end of the pump. Keep the path in the rotating chest frame.
    const v=clamp((t-low)/(1-low),0,1),up=v*v*(2.33-1.33*v);
    // The double clutch replaces the release event with this hand path.
    // Expose the last rise only, even if the hips are still ascending
    // during the fake and the low hand exchange.
    a.scoopLift=v;
    a.scoopLeft=Math.max(0,T-elapsed);
    const s=Math.sin(an.root.yaw),c=Math.cos(an.root.yaw);
    const lateral=lerp(side,sign*.148*k,across);
    const reach=lerp(front,.42*k,smooth(0,.42,t))+.026*k*Math.sin(t*Math.PI);
    const pocket=lerp(y0+lift*peak,bottom,down);
    const dx=s*reach+c*lateral,dz=c*reach-s*lateral;
    const drive=.313*k,rise=.604*k;
    q[0]=lerp(P[u]+dx,P[sh]+s*drive+c*sign*.078*k,up);
    q[1]=lerp(P[u+1]+pocket,P[sh+1]+rise,up);
    q[2]=lerp(P[u+2]+dz,P[sh+2]+c*drive-s*sign*.078*k,up);
    // As the chest rises through a high gather, show the ball out
    // in front. Folding the carrying wrist hard into the shoulder
    // forces the elbow to turn over in a single frame.
    if(t<.52){
      const x=q[0]-P[lead],y=q[1]-P[lead+1],z=q[2]-P[lead+2];
      const gap=Math.max(0,.404*k-Math.sqrt(x*x+y*y+z*z));
      const out=Math.min(.12*k,gap)*smooth(0,.155,t)*smooth(.52,.29,t);
      q[0]+=s*out;q[2]+=c*out;
    }
    const r=hyp(q[0]-bx,q[2]);
    // A low scoop needs room for the rising ball as well as the rim.
    // Roll out on the shooting side during the second lift, while the
    // wrist still follows the ball. The airborne body keeps its line.
    const room=RIM_R+BALL_R+.065+.18*clamp(RIM_H-q[1],0,.93);
    if(r<room && t>.45){
      const u=smooth(.39,.07,r);
      const mx=q[0]-bx+(P[sh]-bx)*u,mz=q[2]+P[sh+2]*u;
      const d=hyp(mx,mz)||1;
      const w=smooth(.45,.98,t);
      q[0]+=w*(room*mx/d-(q[0]-bx));
      q[2]+=w*(room*mz/d-q[2]);
    }
    // On a diagonal lift the shoulder can catch the pocket from
    // behind. Keep the elbow open during the rise below the rim;
    // yield back to the rail clearance well before the release.
    if(t>.52 && t<.98 && q[1]<RIM_H-.25){
      const d=hyp(q[0]-P[sh],q[1]-P[sh+1],q[2]-P[sh+2]);
      const out=clamp(.412*k-d,0,.129*k)*smooth(.52,.71,t)*smooth(.98,.82,t)*
        smooth(RIM_H-.25,RIM_H-.42,q[1]);
      q[0]+=s*out;q[2]+=c*out;
    }
    // Roll the second lift away from the lower edge of the board.
    if(t>.58){
      const hint=P[sh+2] || -s*sign;
      glassSide=curveScoop(q,bx,smooth(.58,.96,t),glassSide,hint);
    }
    if (t>=1 && ball.holder===p && !p.released) p.pathRel=true;
    for(let h=0;h<2;h++){
      const g=grips[h],a0=start[h],finish=h===hand;
      const entry=smooth(0,.30,t),roll=finish?smooth(.33,.87,t):0;
      const turn=finish && source===hand ? smooth(0,.62,t):roll;
      // A cross-body gather can start with the pad opposite its
      // finishing normal. Roll below the ball instead of interpolating
      // through its centre and flipping the wrist in a single tick.
      const x=(h?-1:1)*(.85-.65*turn),y=-.43-.49*turn,z=-.32-.10*turn;
      const dot=(a0.x*x+a0.y*y+a0.z*z)/Math.hypot(x,y,z);
      const arc=entry*(1-entry)*3.4*smooth(-.48,-.94,dot);
      const side=lerp(a0.x,x,entry);
      const under=lerp(a0.y,y,entry)-arc;
      const back=lerp(a0.z,z,entry);
      const len=Math.max(.001,Math.hypot(side,under,back));
      g.x=(c*side+s*back)/len;g.y=under/len;g.z=(c*back-s*side)/len;
      g.w=h===source?1:smooth(0,.32,t);
      if(!finish)g.w*=1-smooth(.49,.73,t);
    }
    return {grips};
  };
}
