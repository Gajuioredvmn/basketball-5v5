
// ================= HUD / 播報 =================
// 只有「說出來的話」才有字幕，顯示在畫面最下方；其他文字一律不出現在比賽畫面上
const VOICE = { v: null, busy: false };
function pickVoice() { try { const vs = speechSynthesis.getVoices(); VOICE.v = vs.find(v => /zh[-_]TW/i.test(v.lang)) || vs.find(v => /zh[-_](HK|Hant)/i.test(v.lang)) || vs.find(v => /^zh/i.test(v.lang)) || null; } catch (e) { } }
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
function speakText(t) { return t.replace(/#(\d+)\s*(PG|SG|SF|PF|C)?/g, '$1號').replace(/（第 (\d+) 犯）/g, '，第 $1 次犯規').replace(/2\+1/g, '二加一').replace(/24 秒/g, '二十四秒').replace(/[　]+/g, '，'); }
let muted = false;
function say(text) { // 介面類的提示：只出字幕
  (window.__log = window.__log || []).push(`${S.gameT.toFixed(1)} ${text}`); if ($('title').classList.contains('show')) return; const t = speakText(text); subtitle(null, t, Math.max(1.8, t.length * 0.23));
}
function robot(t) { // 語音檔完全載不到時的備用：手機內建語音
  if (!SET.voice || muted || !('speechSynthesis' in window)) return;
  try { if (VOICE.busy) speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'zh-TW'; if (VOICE.v) u.voice = VOICE.v; u.rate = 1.12; u.pitch = 1.05; u.volume = 1; u.onend = u.onerror = () => { VOICE.busy = false; }; VOICE.busy = true; speechSynthesis.speak(u); } catch (e) { }
}
const msg = text => say(text);
const QNAME = q => q <= 4 ? ['第一節', '第二節', '第三節', '第四節'][q - 1] : (q === 5 ? '延長賽' : '延長賽 ' + (q - 4));
const setTxt = (id, v) => { const e = $(id); if (e._v !== v) { e._v = v; e.textContent = v; } };
// 按鍵先顯示按下去的動作，收球後以真正選定的片段為準。
const dunkTag={backOne:'反扣',backTwo:'倒扣',tom:'戰斧',sideTom:'側扣',twoTom:'戰斧',reach:'單扣',clutch:'拉桿',power:'暴扣',windmill:'風車',spin:'360'};
function shotLabel(p) {
  const finish=p.dunk?.form || (p.appr && p.dkpick?.form);
  if (p.action==='dunk' || (p.appr && p.dkpick)) return dunkTag[finish] || '灌籃';
  if (p.queue?.power) return '灌籃';
  if (p.action==='layup' || (p.appr && p.lupick) || p.queue?.drive) return '拉桿';
  if (p.action==='shoot') return p.fade ? '後仰' : p.act?.pullUp ? '急停' : '投籃';
  const read=p.queue?.shot ? p.queue.read : shotRead(p);
  if (read==='fade') return '後仰';
  if (read==='float') return '高拋';
  if (read==='pull') return '急停';
  if (read==='two' || read==='tom') return hasDunkReach(p) && rimWall(p) <= postering(p) ? '灌籃' : '上籃';
  if (!p.post && distB(p)<5.7 && p.vel.dot(toRim(p))>Math.max(1.6,speedOf(p)*.62)) return '上籃';
  return '投籃';
}
function footLabel(p) {
  if (p.action==='layup' || (p.appr && p.lupick) || p.queue?.drive) return '拉桿';
  if (p.post) return '腳步';
  if (inp.mag>=.3) return inp.sprintHeld ? '衝刺' : '招式';
  if (!p.drib && p.usedDrib && S.phase==='live') return '假傳';
  if (S.fc && inp.stillStart===p && inp.dashT>.12) {
    if (distB(p)<4.6) return '背打';
    if (!p.drib && S.phase==='live') return '試探';
  }
  return '胯下';
}
function updateScoreMoment(){
  const card=rally.moment,el=$('scoreMoment');
  const waiting=S.pendingEnd && S.phase==='live' && ball.state==='shot' && !ball.missed;
  const status=$('lastShot');
  if(status.hidden===!!waiting)status.hidden=!waiting;
  if(waiting || !card || S.gameT>=card.until || S.quarter!==rally.quarter ||
     !['live','dead','inbound','ft'].includes(S.phase)){
    if(!el.hidden)el.hidden=true;
    return;
  }
  if(el._card!==card){
    el._card=card;
    el.classList.toggle('clutch',card.clutch);
    if(card.clutch && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      // Emphasise only the credited side. Do not count through intermediate
      // scores or delay the clock, possession arrow or point total.
      $('s'+card.team).animate?.([
        {color:'#fff4b5',backgroundColor:'#613c04',offset:0},
        {color:'#fff4b5',backgroundColor:'#563903',offset:.35},
        {color:'#fff',backgroundColor:'rgba(0,0,0,.28)'}
      ],{duration:670,easing:'ease-out'});
    }
    el.style.setProperty('--team','var(--c'+card.team+')');
    setTxt('momentTeam',TEAM_INFO[card.team].name);
    setTxt('momentPlayer',card.clutch && card.scorer || '');
    setTxt('momentPlay',card.label);
    setTxt('momentPoints','+'+card.points);
  }
  if(el.hidden)el.hidden=false;
  const left=card.until-S.gameT;
  el.style.opacity=left<.26?smooth(0,.26,left):1;
}
// The HUD normally polls at 80 ms. Publish the clocks and score
// before drawing the court, including the first frame after a horn.
// Clock textures and DOM writes only change when a digit or cue changes.
const lastBoard={};
function syncBoard(clock) {
  const live=S.phase==='live', game=S.mode==='game'||S.mode==='series';
  const final=game && S.clock<=5 && (live || S.phase==='dead' || S.phase==='inbound');
  const timed=game && !S.pendingEnd && (live || S.phase==='inbound') && S.shotClock<S.clock;
  const shotText=timed?possessionClock(S.shotClock):'';
  const urgent=timed && S.shotClock<=5;
  const lamp=game && S.clock<=0?2:timed && S.shotClock<=0?1:0;
  const cue=possessionCue(S,ball,timed);
  const d=lastBoard;
  if(d.stage===stage && d.clock===clock && d.limit===shotText && d.cue===cue &&
     d.lamp===lamp && d.final===final && d.urgent===urgent && d.period===S.quarter &&
     d.home===S.score[0] && d.away===S.score[1])return d.label;
  d.stage=stage;d.clock=clock;d.limit=shotText;d.cue=cue;
  d.lamp=lamp;d.final=final;d.urgent=urgent;
  d.period=S.quarter;d.home=S.score[0];d.away=S.score[1];
  d.label=S.quarter<=4 ? ['1ST','2ND','3RD','4TH'][S.quarter-1] :
    'OT'+(S.quarter>5 ? S.quarter-4 : '');
  setTxt('s0',String(d.home));setTxt('s1',String(d.away));setTxt('qtr',d.label);
  setTxt('clk',clock); setTxt('sc',shotText); setTxt('stakes',cue);
  $('sc').classList.toggle('warn',urgent);
  const board=$('board');
  board.classList.toggle('pressure',!!cue);
  board.classList.toggle('period',final);
  board.classList.toggle('expired',final && !S.clock);
  board.classList.toggle('short',!final && urgent);
  // Five seconds remaining. Only animate the width of the relevant clock.
  if(final || urgent){
    const n=final?S.clock:S.shotClock;
    const tick=Math.max(0,Math.ceil(n*10));
    if(board._tick!==tick){
      board._tick=tick;board.style.setProperty('--remain',String(tick/50));
    }
  }
  if(stage)stage.setClock(shotText,clock,lamp);
  return d.label;
}
function updateHUD() {
  updateScoreMoment();
  syncBoard(fmtClock(S.clock));
  for (let t = 0; t < 2; t++) {
    const showRun=rally.team===t && rally.points>=5 && S.gameT<rally.until &&
      S.quarter===rally.quarter && (S.phase==='live'||S.phase==='inbound'||S.phase==='dead'||S.phase==='ft') &&
      !['practice','tutorial','three','dunk'].includes(S.mode);
    setTxt('run'+t,showRun?rally.points+'–0':'');
    setTxt('f' + t, '犯規 ' + Math.min(S.teamFouls[t], 9)); $('bn' + t).style.visibility = inPenalty(1-t) ? 'visible' : 'hidden';
    setTxt('to' + t, '●'.repeat(S.timeouts[t]) + '○'.repeat(7 - S.timeouts[t])); $('poss' + t).style.visibility = S.poss === t && S.phase !== 'title' ? 'visible' : 'hidden';
  }
  const mt = myTeam(), offense = ball.holder && ball.holder.team === mt && S.phase !== 'ft', ftUser = S.phase === 'ft' && S.ft && S.ft.shooter === ctrl && !AUTO;
  // 按鍵上只寫現在按下去會做什麼（兩三個字）
  const solo = ['three', 'dunk', 'practice', 'tutorial'].includes(S.mode) && S.phase !== 'title', mine = !!ctrl && ball.holder === ctrl, toB = ctrl ? hyp(ball.pos.x - ctrl.pos.x, ball.pos.z - ctrl.pos.z) : 9;
  const candidate=mine && !AUTO && !S.paused && !solo ? lobTarget(ctrl,inp.mag>.3?inp:null) : null;
  const call=$('callLob');
  call.hidden=!candidate;
  call.receiver=candidate;
  if(candidate){
    setTxt('callLob','空接 '+candidate.num+' 號');
  }
  const skills=mine && !AUTO && (S.phase==='practice' || S.phase==='live');
  const shot=skills ? shotLabel(ctrl) : '投籃';
  $('b1').classList.toggle('ready', skills && (ctrl.dunk || ctrl.appr && ctrl.dkpick || ['拉桿','後仰','灌籃'].includes(shot)));
  const jumpLabel=S.tip?.auto ? '代跳' : ctrl?.idx===4 ? '跳球' : '預備';
  const feed=ball.state==='pass' && ball.pass;
  const catchShot=LINK.guest ? LINK.catchShot : ctrl && (shotOnPass(ctrl) || expectCatch(feed,ctrl));
  setTxt('b1t', ftUser ? '罰球' : S.phase === 'tipoff' ? jumpLabel : catchShot ? '接投' : offense || solo ? shot : blockTarget(mt) ? '火鍋' : '籃板'); setTxt('b2t', offense || S.phase === 'inbound' && S.ib && S.ib.team === mt ? '傳球' : '抄球');
  setTxt('b3t', S.mode === 'dunk' && solo ? '換動作' : skills ? footLabel(ctrl) : mine ? '招式' : offense || solo ? '衝刺' : swapTo() ? '換人' : ball.holder && toB < 4 ? '貼防' : '衝刺');
  $('replayTag').style.display = S.phase === 'replay' ? 'block' : 'none';
  const clutch = S.mode !== 'three' && S.mode !== 'dunk' && S.quarter >= 4 && S.clock <= S.qlen / 4 && Math.abs(S.score[0] - S.score[1]) <= 5 && ['live', 'dead', 'inbound', 'ft'].includes(S.phase);
  if (clutch !== S.clutch) { S.clutch = clutch; sfx.setCrowd(clutch ? 0.17 : 0.09); if (clutch) cast(['clutch'], { pri: 3, ttl: 4, then: [SIDE(['kc'], 0.6)] }); }
  if (S.mode === 'three' || S.mode === 'dunk') updateContestHUD();
}

// 防守時快點一下球鞋鍵要換給誰：離球最近的隊友（自己就是最近的就不換）
function swapTo() { const mt = myTeam(); if (!ctrl || ball.holder && ball.holder.team === mt || S.phase === 'ft') return null; const d = p => hyp(p.pos.x - ball.pos.x, p.pos.z - ball.pos.z); let b = ctrl; for (const p of teams[mt]) if (d(p) + 0.45 < d(b) && !takenBy(p)) b = p; return b === ctrl ? null : b; }
// ================= 輸入 =================
// 三顆鍵，進攻防守同一個位置、同一種意思：
//  籃球（b1）＝跳起來：投籃、上籃、灌籃／蓋火鍋、搶籃板　　手掌（b2）＝用手：傳球／抄球
//  球鞋（b3）＝用腳：按住衝刺、快點一下做招式／按住貼著對手滑步防守、快點一下換到離球最近的人（b4Down＝「快點一下」這個事件）
const inp = { x: 0, z: 0, mag: 0, b1: false, b1Down: false, b1Up: false, b2Down: false, b3: false, b4Down: false, footHold: false, dashNew: false, dashD: false, dashU: false, dashT: 0, dashTail: 0, idleT: 0, sprintHeld: false };
$('lobReset').onclick=()=>{
  if(S.paused || CIN.p || S.phase==='replay')return;
  lobReady=false;
  clearInp();
  startLobBreak();
};
$('callLob').addEventListener('pointerdown',e=>{
  e.preventDefault();e.stopPropagation();
  if(!S.paused && e.currentTarget.receiver)inp.lob=e.currentTarget.receiver;
});
const clearEdges = i => { i.lob=null; i.passLob=i.footHold=false; i.b1Down = i.b1Up = i.b2Down = i.b4Down = i.dashNew = false; };
const clearInp = () => { clearEdges(inp); for (const h of humans) clearEdges(h.inp); };
const keys = {};
addEventListener('blur', () => { keys.KeyI = keys.KeyQ = false; });
function pressPass() {
  inp.b2Down = true;
  // Remember the chord even when both keys are released within one frame.
  inp.passLob = !!(inp.b3 || keys.ShiftLeft || keys.KeyL || inp.sprintHeld);
}
addEventListener('keydown', e => { if (e.repeat) return; keys[e.code] = true; if (e.code === 'KeyJ' || e.code === 'Space') { inp.b1 = true; inp.b1Down = true; } if (e.code === 'KeyK') pressPass(); if(e.code==='KeyO' && !S.paused)inp.lob=true; if (e.code === 'KeyL' || e.code === 'ShiftLeft') inp.dashD = true; if (e.code === 'KeyI' || e.code === 'KeyQ') inp.b4Down = true; if (e.code === 'Escape' || e.code === 'KeyP') togglePause(); });
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyL' || e.code === 'ShiftLeft') inp.dashU = true; if (e.code === 'KeyJ' || e.code === 'Space') { inp.b1 = false; inp.b1Up = true; } });
const joy = { id: null, cx: 0, cy: 0, dx: 0, dy: 0 }, pad = $('pad');
// 點場上的隊友：持球時直接傳給他；防守時改控制他。用「輕點」判斷，不會跟搖桿衝突
const taps = new Map();
function tapPlayer(cx, cy) {
  const mt = myTeam(), ibTap = S.phase === 'inbound' && S.ib && S.ib.team === mt && S.ib.step === 'wait' && !AUTO;
  if ((S.phase !== 'live' && !ibTap) || !ctrl || S.paused) return false;
  const rect = renderer.domElement.getBoundingClientRect(), v = V3(); let best = null, bd = 1e9;
  for (const t of teams[mt]) { if (ibTap ? t === S.ib.thrower : t === ctrl) continue; for (const hgt of [0.5, 1.1, 1.7]) { v.set(t.pos.x, hgt * t.scale + t.jy, t.pos.z).project(camera); if (v.z > 1) continue; const sx = rect.left + (v.x + 1) / 2 * rect.width, sy = rect.top + (1 - v.y) / 2 * rect.height, d = hyp(sx - cx, sy - cy); if (d < bd) { bd = d; best = t; } } }
  if (!best || bd > Math.max(48, rect.height * 0.12)) return false;
  if (LINK.guest) { linkSend({ k: 'tap', p: pid(best) }); buzz(12); return true; }
  return tapDo(best);
}
function tapDo(best) {
  const mt = myTeam(), ibTap = S.phase === 'inbound' && S.ib && S.ib.team === mt && S.ib.step === 'wait' && !AUTO; if (!best || best.team !== mt || !ctrl || S.paused || S.phase !== 'live' && !ibTap) return false;
  if(!best.onCourt || !teams[mt].includes(best))return false;
  if((ibTap || ball.holder===ctrl) && !passOption(best)){
    say('等隊友回場再傳');return false;
  }
  if (ibTap) { if (best === S.ib.thrower) return false; S.ib.tapTo = best; if (!(humans.length && isUser(best))) ctrl = best; buzz(15); return true; }
  if (ball.holder === ctrl) { if (canAct(ctrl)) { doPass(ctrl, best); buzz(15); } } else if ((!ball.holder || ball.holder.team !== mt) && !(humans.length && isUser(best))) { ctrl = best; buzz(10); } else return false; return true;
}
const tapEnd = e => { const t = taps.get(e.pointerId); taps.delete(e.pointerId); if (t && performance.now() - t.t < 280 && hyp(e.clientX - t.x, e.clientY - t.y) < 14) tapPlayer(e.clientX, e.clientY); };
const joyStart = e => {
  if (S.phase === 'replay' || S.phase === 'intro') { skipCinematic(); return; } if (document.body.classList.contains('edit')) return;
  if (e.target === pad) taps.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
  if (e.target !== pad || joy.id !== null || (SET.lefty ? e.clientX < innerWidth * 0.5 : e.clientX > innerWidth * 0.5)) return;
  joy.id = e.pointerId; joy.cx = e.clientX; joy.cy = e.clientY; joy.dx = joy.dy = 0; const base = $('joy'); base.style.left = (e.clientX - 60) + 'px'; base.style.top = (e.clientY - 60) + 'px'; base.classList.add('on'); $('knob').style.transform = 'translate(0px,0px)';
};
const joyMove = e => { if (e.pointerId !== joy.id) return; let dx = e.clientX - joy.cx, dy = e.clientY - joy.cy; const l = hyp(dx, dy), R = 55; if (l > R) { dx *= R / l; dy *= R / l; } joy.dx = dx / R; joy.dy = dy / R; $('knob').style.transform = `translate(${dx}px,${dy}px)`; };
const joyEnd = e => { if (e.pointerId !== joy.id) return; joy.id = null; joy.dx = joy.dy = 0; const jb = $('joy'); jb.classList.remove('on'); jb.style.left = ''; jb.style.top = ''; $('knob').style.transform = ''; };
// 按鍵可以「滑」：手指不用放開，從任何一顆鍵滑到任何一顆鍵就等於按下那顆鍵；從「球鞋」滑出去時加速會一直維持到放開。test/slidekeys.py 會把每一種組合都測一遍
const BTN = { b1: { down: () => { inp.b1 = true; inp.b1Down = true; }, up: () => { if (inp.b1) { inp.b1 = false; inp.b1Up = true; } } }, b2: { down: pressPass }, b3: { down: () => { inp.b3 = true; inp.dashD = true; }, up: () => { inp.dashU = true; } } };
const fingers = new Map(), pressBtn = id => { $(id).classList.add('pressed'); BTN[id].down(); }, releaseBtn = id => { $(id).classList.remove('pressed'); BTN[id].up && BTN[id].up(); }, syncSprint = () => { inp.b3 = [...fingers.values()].some(f => f.sprint); };
// 手指碰到哪顆鍵：用離鍵緣的距離算，滑到差一點點也算（slop 像素）；兩顆鍵中間的縫歸比較近的那顆，不會有滑過去沒反應的空隙
const fnow = () => globalThis.__fclk ?? performance.now();
function btnRects() { const L = []; for (const id of Object.keys(BTN)) { const r = $(id).getBoundingClientRect(); if (r.width > 4 && getComputedStyle($(id)).visibility !== 'hidden') L.push([id, r.x + r.width / 2, r.y + r.height / 2, r.width / 2]); } return L; }
function btnAt(R, x, y, cur, slop) { let best = null, bd = slop; for (const [id, cx, cy, r] of R) { let d = hyp(x - cx, y - cy) - r; if (id === cur) d += d > 0 ? 7 : -4; if (d < bd) { bd = d; best = id; } } return best; }
function fingerDown(e, id, R) { fingers.set(e.pointerId, { cur: id, sprint: id === 'b3', R, x: e.clientX, y: e.clientY, t: fnow(), v: 0, pend: null }); if (id) pressBtn(id); syncSprint(); }
const btnStart = (id, e) => { e.preventDefault(); if (S.phase === 'replay' || S.phase === 'intro') { skipCinematic(); return; } try { $(id).releasePointerCapture?.(e.pointerId); } catch (err) { } fingerDown(e, id, btnRects()); };
// 滑到新的鍵。先離開舊的：從投籃鍵直接滑到手掌＝改成傳球／抄球，不算「放開投籃」
function enterBtn(f, id) {
  f.pend = null; const old = f.cur; f.cur = id;
  if (old === 'b3') $('b3').classList.remove('pressed'); else if (old === 'b1' && id === 'b2') { $('b1').classList.remove('pressed'); inp.b1 = false; } else if (old) releaseBtn(old);
  if (id === 'b3') f.sprint = true; if (id) pressBtn(id); syncSprint();
}
// 籃球鍵夾在球鞋和手掌中間，拇指從球鞋滑到手掌常常會擦過它：滑進來的時候還在快速移動就先等一下，慢下來、停住才算按到；馬上又滑走的不算
function fingerSettle(f, now) {
  if (!f.pend) return; const w = now - f.pend, B = f.R.find(r => r[0] === 'b1'), d = B ? hyp(f.x - B[1], f.y - B[2]) / B[3] : 0;
  if (w > 120 || now - f.t > 45 || f.v < .25 || d < .62 && f.v < .9) enterBtn(f, 'b1');
}
function pollFingers() { const now = fnow(); for (const f of fingers.values()) fingerSettle(f, now); }
const fingerMove = e => {
  const f = fingers.get(e.pointerId); if (!f) return; const now = fnow(), dt = now - f.t, l = hyp(e.clientX - f.x, e.clientY - f.y); if (l < .5) return;
  f.v = dt > 60 ? l / dt : lerp(f.v, l / Math.max(dt, 4), .6); f.x = e.clientX; f.y = e.clientY; f.t = now;
  const on = f.pend ? 'b1' : f.cur, nid = btnAt(f.R, f.x, f.y, on, on || f.slid ? 16 : 6);
  if (nid === f.cur) { f.pend = null; return; }
  f.slid = true; if (nid === 'b1') { f.pend ??= now; fingerSettle(f, now); } else enterBtn(f, nid);
};
const fingerEnd = e => { const f = fingers.get(e.pointerId); if (!f) return; if (f.pend) enterBtn(f, 'b1'); fingers.delete(e.pointerId); if (f.cur) releaseBtn(f.cur); if (f.sprint) $('b3').classList.remove('pressed'); syncSprint(); };
// 沒按準：右半邊（左手模式是左半邊）落在鍵外面一點點也算按到；離得更遠的先跟著，滑進哪顆鍵就按哪顆
const padStart = e => {
  if (e.target !== pad || e.pointerId === joy.id || S.phase === 'replay' || S.phase === 'intro' || document.body.classList.contains('edit')) return;
  if (SET.lefty ? e.clientX > innerWidth * .5 : e.clientX < innerWidth * .5) return; const R = btnRects(); if (!R.length) return; const id = btnAt(R, e.clientX, e.clientY, null, 9); if (id) taps.delete(e.pointerId); fingerDown(e, id, R);
};
// 有些手指「放開」的通知會漏掉（系統手勢搶走、畫面太忙）。漏掉的話搖桿或按鍵會一直卡在按住的狀態，之後怎麼按都沒反應。
// 所以每次有新的手指碰到螢幕，就把已經不在螢幕上的手指全部清掉
function dropFingers(alive) {
  if (joy.id !== null && !alive(joy.id)) joyEnd({ pointerId: joy.id });
  for (const id of [...fingers.keys()]) if (!alive(id)) fingerEnd({ pointerId: id }); for (const id of [...taps.keys()]) if (!alive(id)) taps.delete(id);
}
// iPhone 上直接讀觸控事件：Safari 的指標事件在畫面忙的時候會被系統手勢取消，按了沒反應。其他裝置照舊用指標事件
const TOUCHIN = IOS || params.has('touchin'), byPointer = f => e => { if (!(TOUCHIN && e.pointerType === 'touch')) f(e); };
addEventListener('pointerdown', byPointer(e => { if (e.pointerType === 'touch' && e.isPrimary) dropFingers(id => id === e.pointerId); }), true);
for (const id of Object.keys(BTN)) $(id).addEventListener('pointerdown', byPointer(e => btnStart(id, e)));
pad.addEventListener('pointerdown', byPointer(e => { joyStart(e); padStart(e); }));
addEventListener('pointermove', byPointer(e => { joyMove(e); fingerMove(e); }));
addEventListener('pointerup', byPointer(e => { tapEnd(e); joyEnd(e); fingerEnd(e); }));
addEventListener('pointercancel', byPointer(e => { taps.delete(e.pointerId); joyEnd(e); fingerEnd(e); }));
if (TOUCHIN) {
  const each = (e, f) => { for (const t of e.changedTouches) f({ pointerId: 't' + t.identifier, clientX: t.clientX, clientY: t.clientY, target: t.target, preventDefault() { } }); };
  // iOS 26 的網址列收起來以後，畫面上的按鍵和實際碰得到的位置可能會錯開，手指會落在球場上：一樣照按鍵畫在哪裡來判斷
  const onPad = t => pad.contains(t) || (t === document.body || t === document.documentElement || $('game').contains(t)) && getComputedStyle(pad).display !== 'none' && getComputedStyle(pad).visibility !== 'hidden';
  const alive = e => { const L = new Set([...e.touches].map(t => 't' + t.identifier)); return id => typeof id !== 'string' || L.has(id); };
  addEventListener('touchstart', e => {
    if (document.body.classList.contains('edit')) return; dropFingers(alive(e)); let hit = false;
    each(e, q => { const b = q.target.closest?.('.btn'); if (b && BTN[b.id]) { hit = true; btnStart(b.id, q); } else if (onPad(q.target)) { hit = true; q.target = pad; joyStart(q); padStart(q); } });
    if (hit && e.cancelable) e.preventDefault();
  }, { passive: false, capture: true });
  addEventListener('touchmove', e => each(e, q => { joyMove(q); fingerMove(q); }), { passive: true });
  addEventListener('touchend', e => { each(e, q => { tapEnd(q); joyEnd(q); fingerEnd(q); }); dropFingers(alive(e)); }, { passive: true });
  addEventListener('touchcancel', e => { each(e, q => { taps.delete(q.pointerId); joyEnd(q); fingerEnd(q); }); dropFingers(alive(e)); }, { passive: true });
}
document.addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('touchmove', e => { if (!e.target.closest('.scrollable')) e.preventDefault(); }, { passive: false }); document.addEventListener('dblclick', e => e.preventDefault());
function readInput(dt) {
  pollFingers();
  if (params.has('botinput')) { inp.idleT = inp.mag < 0.15 ? inp.idleT + dt : 0; return; }
  let x = joy.dx, z = joy.dy; if (keys.KeyA || keys.ArrowLeft) x -= 1; if (keys.KeyD || keys.ArrowRight) x += 1; if (keys.KeyW || keys.ArrowUp) z -= 1; if (keys.KeyS || keys.ArrowDown) z += 1;
  // Rotate local input exactly once, before local play or transmission.
  // Bot input and guest packets are already in court coordinates.
  if(followView.active && (x||z)){
    const sn=followView.rightZ,cs=followView.rightX,right=x;
    x=cs*right-sn*z;z=sn*right+cs*z;
  }
  const m = hyp(x, z); if (m > 1) { x /= m; z /= m; } inp.x = x; inp.z = z; inp.mag = Math.min(1, m); const on = inp.b3 || keys.ShiftLeft || keys.KeyL;
  // 球鞋鍵：按不到 0.22 秒就放開＝快點一下（招式／換人）；按住＝衝刺。衝刺中放開再快點時，速度先保留一下，招式才不會卡住
  if (inp.dashD) { inp.dashD = false; inp.dashT = 0; inp.dashNew = true; inp.stillStart = m < .3 && ctrl && ball.holder === ctrl ? ctrl : null; } else if (on) inp.dashT += dt; inp.dashTail = Math.max(0, inp.dashTail - dt);
  // 短按留給胯下，從靜止開始長按才進入背打或試探步。衝刺中鬆開方向不會誤觸。
  if (!on || m >= .3 || inp.b1Down || inp.b2Down || inp.stillStart !== ctrl) inp.stillStart = null;
  if (inp.stillStart && inp.dashT >= .32) {
    inp.footHold = true;
    inp.stillStart = null;
  }
  if (inp.dashU) { inp.dashU = false; if (inp.dashT < 0.22) inp.b4Down = true; else inp.dashTail = 0.16; }
  inp.sprintHeld = on && inp.dashT > (ball.holder && ball.holder === ctrl ? 0.1 : 0) || inp.dashTail > 0; inp.idleT = inp.mag < 0.15 ? inp.idleT + dt : 0;
}
