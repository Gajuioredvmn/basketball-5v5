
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
function shotLabel(p) {
  if (p.action==='dunk' || (p.appr && p.dkpick)) return '灌籃';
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
function updateHUD() {
  updateScoreMoment();
  setTxt('s0', String(S.score[0])); setTxt('s1', String(S.score[1]));
  setTxt('qtr', S.quarter <= 4 ? ['1ST', '2ND', '3RD', '4TH'][S.quarter - 1] : 'OT' + (S.quarter > 5 ? S.quarter - 4 : ''));
  const live=S.phase==='live', game=S.mode==='game'||S.mode==='series';
  const clock=fmtClock(S.clock), final=game && S.clock<=5 && (live || S.phase==='dead' || S.phase==='inbound');
  const timed=game && !S.pendingEnd && (live || S.phase==='inbound') && S.shotClock<S.clock;
  const shotText=timed?possessionClock(S.shotClock):'';
  const urgent=timed && S.shotClock<=5;
  const lamp=game && S.clock<=0?2:timed && S.shotClock<=0?1:0;
  const cue=possessionCue(S,ball,timed);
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
  for (let t = 0; t < 2; t++) {
    const showRun=rally.team===t && rally.points>=5 && S.gameT<rally.until &&
      S.quarter===rally.quarter && (S.phase==='live'||S.phase==='inbound'||S.phase==='dead'||S.phase==='ft') &&
      !['practice','tutorial','three','dunk'].includes(S.mode);
    setTxt('run'+t,showRun?rally.points+'–0':'');
    setTxt('f' + t, '犯規 ' + Math.min(S.teamFouls[t], 9)); $('bn' + t).style.visibility = S.teamFouls[1 - t] >= 5 ? 'visible' : 'hidden';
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
  $('b1').classList.toggle('ready', skills && ['拉桿','後仰','灌籃'].includes(shot));
  setTxt('b1t', ftUser ? '罰球' : S.phase === 'tipoff' ? '跳球' : offense || solo ? shot : ball.holder ? '火鍋' : '籃板'); setTxt('b2t', offense || S.phase === 'inbound' && S.ib && S.ib.team === mt ? '傳球' : '抄球');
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
  if (ibTap) { if (best === S.ib.thrower) return false; S.ib.tapTo = best; if (!(humans.length && isUser(best))) ctrl = best; buzz(15); return true; }
  if (ball.holder === ctrl) { if (canAct(ctrl)) { doPass(ctrl, best); buzz(15); } } else if ((!ball.holder || ball.holder.team !== mt) && !(humans.length && isUser(best))) { ctrl = best; buzz(10); } else return false; return true;
}
addEventListener('pointerup', e => { const t = taps.get(e.pointerId); taps.delete(e.pointerId); if (t && performance.now() - t.t < 280 && hyp(e.clientX - t.x, e.clientY - t.y) < 14) tapPlayer(e.clientX, e.clientY); });
pad.addEventListener('pointerdown', e => {
  if (S.phase === 'replay' || S.phase === 'intro') { skipCinematic(); return; } if (document.body.classList.contains('edit')) return;
  if (e.target === pad) taps.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
  if (e.target !== pad || joy.id !== null || (SET.lefty ? e.clientX < innerWidth * 0.5 : e.clientX > innerWidth * 0.5)) return;
  joy.id = e.pointerId; joy.cx = e.clientX; joy.cy = e.clientY; joy.dx = joy.dy = 0; const base = $('joy'); base.style.left = (e.clientX - 60) + 'px'; base.style.top = (e.clientY - 60) + 'px'; base.classList.add('on'); $('knob').style.transform = 'translate(0px,0px)';
});
addEventListener('pointermove', e => { if (e.pointerId !== joy.id) return; let dx = e.clientX - joy.cx, dy = e.clientY - joy.cy; const l = hyp(dx, dy), R = 55; if (l > R) { dx *= R / l; dy *= R / l; } joy.dx = dx / R; joy.dy = dy / R; $('knob').style.transform = `translate(${dx}px,${dy}px)`; });
const joyEnd = e => { if (e.pointerId !== joy.id) return; joy.id = null; joy.dx = joy.dy = 0; const jb = $('joy'); jb.classList.remove('on'); jb.style.left = ''; jb.style.top = ''; $('knob').style.transform = ''; };
addEventListener('pointerup', joyEnd); addEventListener('pointercancel', joyEnd);
// 按鍵可以「滑」：手指不用放開，從一個鍵滑到另一個鍵就等於按下那個鍵；從「球鞋」滑出去時加速會一直維持到放開
const BTN = { b1: { down: () => { inp.b1 = true; inp.b1Down = true; }, up: () => { if (inp.b1) { inp.b1 = false; inp.b1Up = true; } } }, b2: { down: pressPass }, b3: { down: () => { inp.b3 = true; inp.dashD = true; }, up: () => { inp.dashU = true; } } };
const fingers = new Map(), pressBtn = id => { $(id).classList.add('pressed'); BTN[id].down(); }, releaseBtn = id => { $(id).classList.remove('pressed'); BTN[id].up && BTN[id].up(); }, syncSprint = () => { inp.b3 = [...fingers.values()].some(f => f.sprint); };
for (const id of Object.keys(BTN)) { const el = $(id); el.addEventListener('pointerdown', e => { e.preventDefault(); if (S.phase === 'replay' || S.phase === 'intro') { skipCinematic(); return; } try { el.releasePointerCapture?.(e.pointerId); } catch (err) { } fingers.set(e.pointerId, { cur: id, sprint: id === 'b3' }); pressBtn(id); syncSprint(); }); }
addEventListener('pointermove', e => { const f = fingers.get(e.pointerId); if (!f) return; const hit = document.elementFromPoint(e.clientX, e.clientY), btn = hit && hit.closest && hit.closest('.btn'), nid = btn && BTN[btn.id] && getComputedStyle(btn).display !== 'none' ? btn.id : null; if (nid === f.cur) return; if (f.cur) { if (f.cur === 'b3') $('b3').classList.remove('pressed'); else releaseBtn(f.cur); } if (nid) { if (nid === 'b3') f.sprint = true; pressBtn(nid); } f.cur = nid; syncSprint(); });
const fingerEnd = e => { const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); if (f.cur) releaseBtn(f.cur); if (f.sprint) $('b3').classList.remove('pressed'); syncSprint(); };
addEventListener('pointerup', fingerEnd); addEventListener('pointercancel', fingerEnd);
document.addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('touchmove', e => { if (!e.target.closest('.scrollable')) e.preventDefault(); }, { passive: false }); document.addEventListener('dblclick', e => e.preventDefault());
function readInput(dt) {
  if (params.has('botinput')) { inp.idleT = inp.mag < 0.15 ? inp.idleT + dt : 0; return; }
  let x = joy.dx, z = joy.dy; if (keys.KeyA || keys.ArrowLeft) x -= 1; if (keys.KeyD || keys.ArrowRight) x += 1; if (keys.KeyW || keys.ArrowUp) z -= 1; if (keys.KeyS || keys.ArrowDown) z += 1;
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
