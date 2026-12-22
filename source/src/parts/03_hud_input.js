
// ================= HUD / 播報 =================
// 只有「說出來的話」才有字幕，顯示在畫面最下方；其他文字一律不出現在比賽畫面上
const VOICE = { v: null, busy: false, pri: 0 };
function pickVoice() { try { const vs = speechSynthesis.getVoices(); VOICE.v = vs.find(v => /zh[-_]TW/i.test(v.lang)) || vs.find(v => /zh[-_](HK|Hant)/i.test(v.lang)) || vs.find(v => /^zh/i.test(v.lang)) || null; } catch (e) { } }
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
function speakText(t) { return t.replace(/#(\d+)\s*(PG|SG|SF|PF|C)?/g, '$1號').replace(/（第 (\d+) 犯）/g, '，第 $1 次犯規').replace(/2\+1/g, '二加一').replace(/24 秒/g, '二十四秒').replace(/[　]+/g, '，'); }
let muted = false;
function say(text, pri = 1) {
  (window.__log = window.__log || []).push(`${S.gameT.toFixed(1)} ${text}`);
  if ($('title').classList.contains('show')) return;
  if (VOICE.busy && pri < VOICE.pri) return;
  const t = speakText(text), el = $('sub'); el.textContent = t; el.className = 'show'; clearTimeout(say.t); say.t = setTimeout(() => { if (S.tut && S.tut.text) el.textContent = S.tut.text; else el.className = ''; }, Math.max(1800, t.length * 230));
  if (!SET.voice || muted || !('speechSynthesis' in window)) return;
  try { if (VOICE.busy) speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'zh-TW'; if (VOICE.v) u.voice = VOICE.v; u.rate = 1.12; u.pitch = 1.05; u.volume = 1; u.onend = u.onerror = () => { VOICE.busy = false; VOICE.pri = 0; }; VOICE.busy = true; VOICE.pri = pri; speechSynthesis.speak(u); } catch (e) { }
}
const msg = (text, cls = '') => say(text, cls === 'big' ? 2 : 1);
function milestone(p) { if (p.st.pts >= 20 && p.st.pts % 10 < 3 && !p['said' + Math.floor(p.st.pts / 10)]) { p['said' + Math.floor(p.st.pts / 10)] = 1; setTimeout(() => say(`${p.name}本場已經拿下 ${p.st.pts} 分`, 0), 1800); } }
function fmtClock(t) { t = Math.max(0, t); if (t < 60) return t.toFixed(1); const m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ':' + String(s).padStart(2, '0'); }
const QNAME = q => q <= 4 ? ['第一節', '第二節', '第三節', '第四節'][q - 1] : (q === 5 ? '延長賽' : '延長賽 ' + (q - 4));
const setTxt = (id, v) => { const e = $(id); if (e._v !== v) { e._v = v; e.textContent = v; } };
function updateHUD() {
  setTxt('s0', String(S.score[0])); setTxt('s1', String(S.score[1]));
  setTxt('qtr', S.quarter <= 4 ? ['1ST', '2ND', '3RD', '4TH'][S.quarter - 1] : 'OT' + (S.quarter > 5 ? S.quarter - 4 : ''));
  setTxt('clk', fmtClock(S.clock));
  const scOff = S.clock < S.shotClock || ['tipoff', 'break', 'ft', 'intro', 'over', 'title'].includes(S.phase);
  setTxt('sc', scOff ? '' : String(Math.ceil(Math.max(0, S.shotClock)))); $('sc').className = !scOff && S.shotClock < 5 ? 'warn' : '';
  stage && stage.setClock(scOff ? null : S.shotClock, S.clock);
  for (let t = 0; t < 2; t++) {
    setTxt('f' + t, '犯規 ' + Math.min(S.teamFouls[t], 9)); $('bn' + t).style.visibility = S.teamFouls[1 - t] >= 5 ? 'visible' : 'hidden';
    setTxt('to' + t, '●'.repeat(S.timeouts[t]) + '○'.repeat(7 - S.timeouts[t])); $('poss' + t).style.visibility = S.poss === t && S.phase !== 'title' ? 'visible' : 'hidden';
  }
  const offense = ball.holder && ball.holder.team === 0 && S.phase !== 'ft', ftUser = S.phase === 'ft' && S.ft && S.ft.shooter === ctrl && !AUTO;
  setTxt('b1t', ftUser ? '罰球' : (offense ? '投籃' : '跳')); setTxt('b1s', ftUser || offense ? '按住·最高點放開' : (ball.holder ? '封阻' : '搶籃板'));
  const solo = ['three', 'dunk', 'practice', 'tutorial'].includes(S.mode) && S.phase !== 'title'; if (solo) { setTxt('b1t', '投籃'); setTxt('b1s', '按住·最高點放開'); } setTxt('b2', offense ? '傳球' : '抄截'); setTxt('b4', offense ? (ctrl && ctrl.post ? '腳步' : (ctrl && distB(ctrl) < 4.6 && S.fc ? '背打' : '招式')) : solo ? '招式' : '換人');
  $('replayTag').style.display = S.phase === 'replay' ? 'block' : 'none';
  const clutch = S.mode !== 'three' && S.mode !== 'dunk' && S.quarter >= 4 && S.clock <= S.qlen / 4 && Math.abs(S.score[0] - S.score[1]) <= 5 && ['live', 'dead', 'inbound', 'ft'].includes(S.phase);
  if (clutch !== S.clutch) { S.clutch = clutch; sfx.setCrowd(clutch ? 0.17 : 0.09); if (clutch) say('比賽進入關鍵時刻！', 2); }
  if (S.mode === 'three' || S.mode === 'dunk') updateContestHUD();
}

// ================= 輸入 =================
const inp = { x: 0, z: 0, mag: 0, b1: false, b1Down: false, b1Up: false, b2Down: false, b3: false, b4Down: false, idleT: 0, sprintHeld: false };
const clearInp = () => { inp.b1Down = inp.b1Up = inp.b2Down = inp.b4Down = false; };
const keys = {};
addEventListener('keydown', e => { if (e.repeat) return; keys[e.code] = true; if (e.code === 'KeyJ' || e.code === 'Space') { inp.b1 = true; inp.b1Down = true; } if (e.code === 'KeyK') inp.b2Down = true; if (e.code === 'KeyI' || e.code === 'KeyQ') inp.b4Down = true; if (e.code === 'Escape' || e.code === 'KeyP') togglePause(); });
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyJ' || e.code === 'Space') { inp.b1 = false; inp.b1Up = true; } });
const joy = { id: null, cx: 0, cy: 0, dx: 0, dy: 0 }, pad = $('pad');
// 點場上的隊友：持球時直接傳給他；防守時改控制他。用「輕點」判斷，不會跟搖桿衝突
const taps = new Map();
function tapPlayer(cx, cy) {
  const ibTap = S.phase === 'inbound' && S.ib && S.ib.team === 0 && S.ib.step === 'wait' && !AUTO;
  if ((S.phase !== 'live' && !ibTap) || !ctrl || S.paused) return false;
  const rect = renderer.domElement.getBoundingClientRect(), v = V3(); let best = null, bd = 1e9;
  for (const t of teams[0]) { if (ibTap ? t === S.ib.thrower : t === ctrl) continue; for (const hgt of [0.5, 1.1, 1.7]) { v.set(t.pos.x, hgt * t.scale + t.jy, t.pos.z).project(camera); if (v.z > 1) continue; const sx = rect.left + (v.x + 1) / 2 * rect.width, sy = rect.top + (1 - v.y) / 2 * rect.height, d = hyp(sx - cx, sy - cy); if (d < bd) { bd = d; best = t; } } }
  if (!best || bd > Math.max(48, rect.height * 0.12)) return false;
  if (ibTap) { S.ib.tapTo = best; ctrl = best; buzz(15); return true; }
  if (ball.holder === ctrl) { if (canAct(ctrl)) { doPass(ctrl, best); buzz(15); } } else if (!ball.holder || ball.holder.team !== 0) { ctrl = best; buzz(10); } else return false; return true;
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
// 按鍵可以「滑」：手指不用放開，從一個鍵滑到另一個鍵就等於按下那個鍵；從「加速」滑出去時加速會一直維持到放開
const BTN = { b1: { down: () => { inp.b1 = true; inp.b1Down = true; }, up: () => { if (inp.b1) { inp.b1 = false; inp.b1Up = true; } } }, b2: { down: () => { inp.b2Down = true; } }, b3: { down: () => { inp.b3 = true; } }, b4: { down: () => { inp.b4Down = true; } } };
const fingers = new Map(), pressBtn = id => { $(id).classList.add('pressed'); BTN[id].down(); }, releaseBtn = id => { $(id).classList.remove('pressed'); BTN[id].up && BTN[id].up(); }, syncSprint = () => { inp.b3 = [...fingers.values()].some(f => f.sprint); };
for (const id of Object.keys(BTN)) { const el = $(id); el.addEventListener('pointerdown', e => { e.preventDefault(); if (S.phase === 'replay' || S.phase === 'intro') { skipCinematic(); return; } try { el.releasePointerCapture?.(e.pointerId); } catch (err) { } fingers.set(e.pointerId, { cur: id, sprint: id === 'b3' }); pressBtn(id); syncSprint(); }); }
addEventListener('pointermove', e => { const f = fingers.get(e.pointerId); if (!f) return; const hit = document.elementFromPoint(e.clientX, e.clientY), btn = hit && hit.closest && hit.closest('.btn'), nid = btn && BTN[btn.id] && getComputedStyle(btn).display !== 'none' ? btn.id : null; if (nid === f.cur) return; if (f.cur) { if (f.cur === 'b3') $('b3').classList.remove('pressed'); else releaseBtn(f.cur); } if (nid) { if (nid === 'b3') f.sprint = true; pressBtn(nid); } f.cur = nid; syncSprint(); });
const fingerEnd = e => { const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); if (f.cur) releaseBtn(f.cur); if (f.sprint) $('b3').classList.remove('pressed'); syncSprint(); };
addEventListener('pointerup', fingerEnd); addEventListener('pointercancel', fingerEnd);
document.addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('touchmove', e => { if (!e.target.closest('.scrollable')) e.preventDefault(); }, { passive: false }); document.addEventListener('dblclick', e => e.preventDefault());
function readInput(dt) {
  if (params.has('botinput')) { inp.idleT = inp.mag < 0.15 ? inp.idleT + dt : 0; return; }
  let x = joy.dx, z = joy.dy; if (keys.KeyA || keys.ArrowLeft) x -= 1; if (keys.KeyD || keys.ArrowRight) x += 1; if (keys.KeyW || keys.ArrowUp) z -= 1; if (keys.KeyS || keys.ArrowDown) z += 1;
  const m = hyp(x, z); if (m > 1) { x /= m; z /= m; } inp.x = x; inp.z = z; inp.mag = Math.min(1, m); inp.sprintHeld = inp.b3 || keys.ShiftLeft || keys.KeyL; inp.idleT = inp.mag < 0.15 ? inp.idleT + dt : 0;
}
