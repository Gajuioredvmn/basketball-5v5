
// ================= 設定 =================
function applySettings() {
  document.documentElement.style.setProperty('--bs', SET.size);
  document.body.classList.toggle('lefty', SET.lefty);
  const def = { b1: [6, 24], b2: [118, 26], b3: [30, 134] };
  for (const id of ['b1', 'b2', 'b3']) {
    const el = $(id); const [x, y] = SET.pos[id] || def[id];
    el.style.bottom = y + 'px';
    if (SET.lefty) { el.style.left = `calc(max(18px, env(safe-area-inset-left)) + ${x}px)`; el.style.right = 'auto'; }
    else { el.style.right = `calc(max(18px, env(safe-area-inset-right)) + ${x}px)`; el.style.left = 'auto'; }
  }
  const joyEl = $('joy'); if (SET.lefty) { joyEl.style.right = 'calc(max(20px, env(safe-area-inset-right)) + 10px)'; joyEl.style.left = 'auto'; } else { joyEl.style.right = ''; }
  document.querySelectorAll('#setp .opt').forEach(g => { const k = g.dataset.s, cur = k === 'caster' ? (SET.voice ? (SET.caster === 'A' ? 'A' : 'R') : 'off') : String(k === 'lefty' || k === 'vib' ? +SET[k] : SET[k]); g.querySelectorAll('button').forEach(b => b.classList.toggle('on', cur === b.dataset.v)); });
}
document.querySelectorAll('#setp .opt').forEach(g => g.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const k = g.dataset.s;
  if (k === 'caster') { SET.voice = b.dataset.v !== 'off'; if (SET.voice) SET.caster = b.dataset.v; else castReset(); } else SET[k] = k === 'size' ? +b.dataset.v : (k === 'lefty' || k === 'vib') ? b.dataset.v === '1' : b.dataset.v;
  if(k==='view')CAM.cut=true;
  store.set('settings', SET); applySettings(); if (k === 'caster') booth(['three', 'dunk', 'practice', 'tutorial'].includes(S.mode)); if (k === 'quality') { resK = 1; DYN.off = MANUAL || params.has('pr'); DYN.wait = 2; DYN.prev = DYN.bad = DYN.good = DYN.n = DYN.t = 0; DYN.light = false; DYN.last = DYN.hold = DYN.span = 0; applyQuality(); }
}));
const openSet = () => { $('setp').classList.add('show'); applySettings(); };
$('setBtn').addEventListener('click', openSet); $('setBtn2').addEventListener('click', () => { $('pause').classList.remove('show'); openSet(); });
$('setClose').addEventListener('click', () => { $('setp').classList.remove('show'); if (S.paused) $('pause').classList.add('show'); });
$('resetPos').addEventListener('click', () => { SET.pos = {}; store.set('settings', SET); applySettings(); });
$('editBtn').addEventListener('click', () => { $('setp').classList.remove('show'); document.body.classList.add('edit'); $('hud').classList.add('show'); });
$('editDone').addEventListener('click', () => { document.body.classList.remove('edit'); store.set('settings', SET); if (S.phase === 'title') $('hud').classList.remove('show'); openSet(); });
// 編輯模式：拖曳按鈕
let drag = null;
for (const id of ['b1', 'b2', 'b3']) $(id).addEventListener('pointerdown', e => {
  if (!document.body.classList.contains('edit')) return;
  e.stopImmediatePropagation(); drag = { id, pid: e.pointerId }; $(id).setPointerCapture?.(e.pointerId);
}, true);
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.pid) return;
  const el = $(drag.id), w = el.offsetWidth, h = el.offsetHeight;
  const x = SET.lefty ? e.clientX - w / 2 - 18 : innerWidth - e.clientX - w / 2 - 18, y = innerHeight - e.clientY - h / 2;
  SET.pos[drag.id] = [clamp(Math.round(x), 0, innerWidth - w - 20), clamp(Math.round(y), 0, innerHeight - h - 10)]; applySettings();
});
addEventListener('pointerup', e => { if (drag && e.pointerId === drag.pid) drag = null; });
applySettings();
$('helpBtn').addEventListener('click', () => { for (const n of [1, 2, 3]) { const i = document.querySelector('.k' + n); if (!i.firstChild) i.appendChild($('b' + n).querySelector('svg').cloneNode(true)); } $('helpBox').classList.toggle('show'); });

// ================= 選單、開始比賽 =================
let READY = false, ALLIN = false;   // ALLIN：板凳、教練、啦啦隊、吉祥物都到齊了
// 按開始時人還沒到齊：先等一下再切進球場，不會有人憑空冒出來
function whenIn(fn) {
  if (ALLIN) return fn(); const el = $('wait'), t0 = performance.now(); if (el.classList.contains('show')) return; el.classList.add('show'); const go = () => { if (ALLIN || performance.now() - t0 > 12000) { el.classList.remove('show'); fn(); } else setTimeout(go, 120); }; go();
}
function startMode() { if (S.mode === 'three') startThree(); else if (S.mode === 'dunk') startDunk(); else if (S.mode === 'practice' || S.mode === 'tutorial') startPractice(S.mode === 'tutorial'); else { if (S.mode === 'series' && !S.series) S.series = store.get('series', null) || { wins: [0, 0], game: 1 }; whenIn(newGame); } }
function applyTeamColors() {
  for (let t = 0; t < 2; t++) { const c = PALETTE[S.colors[t]]; Object.assign(TEAM_INFO[t], { name: CLUBS[S.clubs[t]].name, color: c.color, dark: c.dark, num: c.num, trim: c.trim });
    for (const p of roster[t]) if (p.A) { const j = jerseyOf(p), u = p.A.body.mat.userData.u; u.uPri.value.copy(j.pri); u.uTrim.value.copy(j.trim); numberTexture(p.numTex, CLUBS[p.club].city, p.en, p.num, j.num, j.edge); } }
  PROPS.pomMat.color.set(PALETTE[S.colors[0]].color); for (const s of staff) if (s.A && s.team >= 0) { const c = PALETTE[S.colors[s.team]], u = s.A.body.mat.userData.u; u.uPri.value.set(c.color); u.uTrim.value.set(c.trim); }
  for (let t = 0; t < 2; t++) { document.querySelector('#board .t' + t).style.setProperty('--tc', PALETTE[S.colors[t]].ui); $('tn' + t).textContent = TEAM_INFO[t].name; document.documentElement.style.setProperty('--c' + t, PALETTE[S.colors[t]].ui); }
  if (stage) stage.setTeams(PALETTE[S.colors[0]], PALETTE[S.colors[1]]);
}
function newGame() {
  stage.clearRibbon();
  S.hornQuarter=0;
  S.behindUntil.fill(0);
  if(ball.swipes)ball.swipes.length=0;
  rally.reset();
  for(const g of BLQ.pairs)pairEnd(g);
  BLQ.pairs.length=BLQ.hist.length=0;
  for(const squad of roster)for(const p of squad){
    p.A?.an.reaction?.reset();
    // gameT starts at zero. An old reach timestamp can otherwise
    // turn the decay of the repeat-steal penalty into exponential growth.
    p.reachN=p.stealCD=0;p.reachAt=p.digAt=-99;
    // A new game can start while someone is still reaching for a
    // rebound. Those palm targets belong to the old court coordinates.
    if(p.A){
      p.A.reach[0]=p.A.reach[1]=null;
      p.A.rw.fill(0);p.A.boardTime=-99;
      p.A.passClip=p.A.passFinish=null;p.A.passTail=0;
    }
    p.blh=p.blq=p.blOn=p.lookQ=p.emo=p.chat=null;
    if(p.A)syncSweat(p.A);
  }
  endLobBreak();
  exitSolo(); S.attack = [1, -1]; S.score = [0, 0]; S.quarter = 1; S.clock = S.qlen; S.shotClock = 24; S.pendingEnd = false; S.pendingFT = null; S.ft = null; S.ib = null; S.replay = null;
  S.teamFouls = [0, 0]; S.lateFouls = [0, 0]; S.timeouts = [7, 7]; S.periodTO=0; S.toAdvance=false; S.gameT = 0; S.lastReplay = -99; S.run = [0, 0]; S.aiTOused = false; S.subQueue = []; S.subAt=null; S.trap = null; S.trapAt = 0; S.want = S.freeAt = S.valve = null; S.boxD = null; for (const L of roster) for (const p of L) { p.wantAt = p.gg = p.outAt = p.rsp = null; p.opT = 0; } S.highlight = null; S.keepAfterFT = null; S.play[1] = 'motion'; S.defense[1] = 'man'; coachStart(); S.tacBy = [false, false]; S.runClock = false;
  S.shots = []; S.stats = [0, 1].map(() => ({ fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, reb: 0, stl: 0, blk: 0, tov: 0, pf: 0 }));
  for (let t = 0; t < 2; t++) roster[t].forEach((p, i) => { p.onCourt = i < 5; p.idx = i < 5 ? p.role : -1; p.chair = -1; p.walkTo = null; p.sta = 1; p.hotN = 0; p.st = newStats(); p.lastDunk=null; p.ftSpot = null; p.scripted = null; p.oop = null; p.post = null; clearBenchPose(p); if (p.A) { if (p.A.an.act) p.A.an.endAct(); p.A.an.hipY = 0; p.A.an.hipC = 0; p.A.an.ov = null; } });
  rebuildLists(); REC.f.length = 0; $('title').classList.remove('show'); $('brk').classList.remove('show'); $('hud').classList.add('show'); CAM.cut = true; for (const p of players) p.action = null; if (AUTO || LINK.host) startTipoff(); else { placeTeams(); startIntro(); }
}
function titleScene() { leaveShowcase(); endLobBreak(); S.phase = 'title'; placeTeams(); for (let t = 0; t < 2; t++) teams[t].forEach((p, i) => { setPos(p, (t ? TX : -TX) + (t ? [.78,-.92,-.25,-1.86,2.04] : [-.90,.78,-.25,2.04,-1.86])[i], [2.08, 2.12, 2.84, 1.27, 1.18][i], [0.10, -0.08, 0, -0.16, 0.16][i] * (t ? -1 : 1)); p.facing0 = p.facing; p.intro = 'ui'; clearBenchPose(p); }); ball.state = 'dead'; ball.holder = null; ball.pos.set(0, -5, 0); setPos(referee, 0, -5, 0); CAM.cut = true; updateCamera(0); }
function togglePause() {
  if (LINK.guest) { $('pause').classList.add('guest'); $('pause').classList.toggle('show'); return; } $('pause').classList.remove('guest');
  if (['title', 'over', 'break', 'timeout', 'intro', 'replay'].includes(S.phase)) return; S.paused = !S.paused; const solo = ['three', 'dunk', 'practice', 'tutorial'].includes(S.mode);
  $('callTO').style.display = $('lineup').style.display = $('boxBtn').style.display = solo ? 'none' : ''; $('pause').classList.toggle('show', S.paused); if (S.paused) { $('callTO').disabled = !canUserTimeout(); $('callTO').textContent = `叫暫停（剩 ${S.timeouts[0]} 次）`; }
}
S.series = store.get('series', null);
function renderColorOpts() {
  for (const k of ['c0', 'c1']) {
    const g = document.querySelector(`.opt[data-k="${k}"]`); const t = k === 'c0' ? 0 : 1;
    g.querySelectorAll('button').forEach(b => { b.classList.toggle('on', +b.dataset.v === S.colors[t]); b.disabled = +b.dataset.v === S.colors[1 - t]; });
  }
  const m = { game: '開始比賽', series: S.series && (S.series.wins[0] || S.series.wins[1]) ? `繼續系列賽（${S.series.wins[0]}:${S.series.wins[1]}）` : '開始系列賽', three: '開始三分大賽', dunk: '開始灌籃大賽', practice: '開始練習', tutorial: '開始教學' };
  $('start').textContent = m[S.mode];
  document.querySelectorAll('.opt[data-k="q"], .opt[data-k="c1"]').forEach(g => g.style.display = ['three', 'dunk', 'practice', 'tutorial'].includes(S.mode) ? 'none' : '');
}
document.querySelectorAll('.opt[data-k]').forEach(g => {
  if (g.dataset.k === 'c0' || g.dataset.k === 'c1') g.insertAdjacentHTML('beforeend', PALETTE.map((c, i) => `<button class="sw" data-v="${i}" style="background:${c.ui}" title="${c.name}"></button>`).join(''));
  g.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const k = g.dataset.k;
    if (k === 'c0' || k === 'c1') { S.colors[k === 'c0' ? 0 : 1] = +b.dataset.v; store.set('colors', S.colors); renderColorOpts(); if (READY) applyTeamColors(); return; }
    g.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on');
    if (k === 'q') S.qlen = +b.dataset.v * 60; else if (k === 'm') S.mode = b.dataset.v; else if (k === 'd') S.diff = +b.dataset.v;
    renderColorOpts();
  });
});
renderColorOpts();
$('start').addEventListener('click', () => {
  if (!READY) return; applyTeamColors();
  try { if ('speechSynthesis' in window) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } } catch (e) { }
  initAudio();
  if (matchMedia('(pointer:coarse)').matches && !isFull()) goFullscreen(false);
  startMode();
});
$('brkBtn2').addEventListener('click', () => { $('brk').classList.remove('show'); exitSolo(); $('hud').classList.remove('show'); S.phase = 'title'; $('title').classList.add('show'); rebuildAfterSolo(); });
function rebuildAfterSolo() { for (let t = 0; t < 2; t++) roster[t].forEach((p, i) => { p.onCourt = i < 5; p.idx = i < 5 ? p.role : -1; p.chair = -1; p.walkTo = null; }); rebuildLists(); titleScene(); }
$('pbtn').addEventListener('click', togglePause);
// ================= 全螢幕 =================
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const inFrame = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function isFull() { return standalone || !!(document.fullscreenElement || document.webkitFullscreenElement); }
function fsTip() {
  let t;
  if (inFrame) t = '現在遊戲是在 Claude 的預覽視窗裡開的，這個視窗不允許遊戲自己切全螢幕。<br><br>要全螢幕玩：把遊戲網址用手機瀏覽器開，再照下面的方式加到主畫面。';
  else t = '';
  if (isIOS) t += (t ? '<br><br>' : '') + '<b>iPhone</b>：Safari 不支援網頁自己切全螢幕。請按 Safari 下方的 <b>分享</b> → <b>加入主畫面</b>，之後從主畫面的圖示打開，就會是沒有網址列的全螢幕。';
  else t += (t ? '<br><br>' : '') + '<b>Android</b>：在 Chrome 開遊戲網址，按「全螢幕」按鈕即可；也可以在 Chrome 選單選 <b>加到主畫面</b>，從圖示打開就是全螢幕。';
  $('fsText').innerHTML = t; $('fstip').classList.add('show');
}
function goFullscreen(showTip = true) {
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req || isFull()) { if (showTip && !isFull()) fsTip(); return; }
  try {
    const r = req.call(el, { navigationUI: 'hide' });
    if (r && r.then) r.then(() => { screen.orientation?.lock?.('landscape').catch(() => { }); }).catch(() => { if (showTip) fsTip(); });
  } catch (e) { if (showTip) fsTip(); }
}
$('fsbtn').addEventListener('click', () => goFullscreen(true));
$('fsBtn2').addEventListener('click', () => goFullscreen(true));
$('fsClose').addEventListener('click', () => $('fstip').classList.remove('show'));
const fsSync = () => document.body.classList.toggle('fs', isFull());
document.addEventListener('fullscreenchange', fsSync); document.addEventListener('webkitfullscreenchange', fsSync); fsSync();
function renderTac() {
  const b = (k, v, cur, name) => `<button data-k="${k}" data-v="${v}" class="${cur === v ? 'on' : ''}">${name}</button>`;
  $('tacO').innerHTML = Object.entries(PLAY_NAMES).map(([v, n]) => b('o', v, S.play[myTeam()], n)).join('');
  $('tacD').innerHTML = Object.entries(DEF_NAMES).map(([v, n]) => b('d', v, S.defense[myTeam()], n)).join('');
  $('tbtn').textContent = '戰術：' + PLAY_NAMES[S.play[myTeam()]].replace('進攻', '') + '／' + { man: '人盯人', zone: '區域', press: '緊迫' }[S.defense[myTeam()]];
}
$('tbtn').addEventListener('click', () => { $('tac').classList.toggle('show'); renderTac(); });
$('tac').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (LINK.guest && b.dataset.k) { linkSend({ k: 'tac', o: b.dataset.k, v: b.dataset.v }); $('tac').classList.remove('show'); return; }
  if (b.dataset.k === 'o') S.play[0] = b.dataset.v; else if (b.dataset.k === 'd') S.defense[0] = b.dataset.v; else { $('tac').classList.remove('show'); return; }
  renderTac(); if (b.dataset.k === 'o') msg('進攻：' + PLAY_NAMES[S.play[0]]); else cast([S.defense[0] + '_t'], { team: 0, pri: 4, ttl: 2 });
});
renderTac();
$('resume').addEventListener('click', togglePause);
$('callTO').addEventListener('click', () => { if (!canUserTimeout()) return; S.paused = false; $('pause').classList.remove('show'); callTimeout(0); });
$('lineup').addEventListener('click', () => { $('pause').classList.remove('show'); openSubPanel(); });
$('boxBtn').addEventListener('click', () => { boxTab = 0; renderBox(); $('pause').classList.remove('show'); $('brkTitle').textContent = '比賽數據'; $('brkSub').textContent = `${TEAM_INFO[0].name} ${S.score[0]} : ${S.score[1]} ${TEAM_INFO[1].name}`; $('brkBtn').textContent = '回到比賽'; S.boxFromPause = true; $('brk').classList.add('show'); });
$('restart').addEventListener('click', () => { S.paused = false; $('pause').classList.remove('show'); if (['three', 'dunk', 'practice', 'tutorial'].includes(S.mode)) { exitSolo(); rebuildAfterSolo(); $('title').classList.remove('show'); $('hud').classList.add('show'); startMode(); } else if (!$('lobReset').hidden) startLobBreak(); else newGame(); });
$('quit').addEventListener('click', () => { if (linked()) { linkSend({ k: 'bye' }); const g = LINK.guest; $('pause').classList.remove('show', 'guest'); linkEnd(); if (g) return; } castReset(); S.paused = false; $('pause').classList.remove('show'); $('hud').classList.remove('show'); exitSolo(); S.phase = 'title'; $('title').classList.add('show'); rebuildAfterSolo(); });
$('mute').addEventListener('click', () => { muted = !muted; setMuted(muted); $('mute').textContent = muted ? '音效：關' : '音效：開'; });
document.addEventListener('visibilitychange', () => { audioSleep(document.hidden); if (document.hidden && !S.paused && !['title', 'over', 'break', 'timeout'].includes(S.phase)) togglePause(); });
