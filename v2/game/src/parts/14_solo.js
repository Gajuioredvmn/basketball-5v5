
// ================= 個人賽、練習、教學 =================
const RACK_UV = [[1.0, 7.05], [5.3, 5.3], [7.6, 0], [5.3, -5.3], [1.0, -7.05]], racks = [];
const showShotLabel = (t, good) => { if (['three', 'dunk', 'practice', 'tutorial'].includes(S.mode)) say(t, 1); };
function buildRacks() {
  if (racks.length) return; const metal = new THREE.MeshStandardMaterial({ color: 0xaab2bb, metalness: 0.85, roughness: 0.3 }), money = ballMaterial([0xc62828, 0xf4f4f4, 0x1d3f91]);
  for (let i = 0; i < 5; i++) { const g = new THREE.Group(); for (const z of [-0.09, 0.09]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.42, 8).rotateZ(Math.PI / 2), metal); b.position.set(0, 0.78, z); g.add(b); } for (const x of [-0.68, 0.68]) for (const z of [-0.2, 0.2]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.8, 8), metal); l.position.set(x, 0.4, z * 0.8); g.add(l); }
    const balls = []; for (let k = 0; k < 5; k++) { const b = new THREE.Mesh(ballMesh.geometry, k === 4 ? money : ballMesh.material); b.position.set(-0.54 + k * 0.27, 0.87, 0); b.rotation.set(k, k * 2, 0); b.castShadow = true; g.add(b); balls.push(b); } g.userData.balls = balls; g.visible = false; g.traverse(o => o.castShadow = true); scene.add(g); racks.push(g); }
}
function soloSetup(p) {
  p.A.an.reaction?.reset();
  syncSweat(p.A);
  S.goal = null;
  for (const q of [...roster[0], ...roster[1]]) {
    q.hidden=q!==p; q.onCourt=q===p; q.walkTo=q.action=q.post=q.oop=q.queue=null;
    if(!q.A)continue;
    const an=q.A.an;
    if(an.act)an.endAct();
    q.A.drop();clearBenchPose(q);an.hipY=0;
    // Restarting skips the normal endHang fade. Clear its full-body
    // pose together with the anchor, even for a now-benched player.
    an.over=an.pinFn=an.pin=null;
  }
  for (const s of staff) s.hidden=true;
  p.dunk = p.unhook = p.A.an.pinFn = p.A.hook = p.A.rim = p.A.fix = null;
  p.A.reach.fill(null); p.A.hands = null; p.A.fixU = 0;
  p.mv = p.sbk = p.pre = p.buf = p.appr = p.lupick = p.dkpick = p.follow = p.lastMove = null;
  p.moveCD = p.burstT = p.tapT = p.spinQ = p.lastMoveT = p.combo = 0;
  p.idx = 1; p.sta = 1; p.moveOn = 0; teams[0] = [p]; teams[1] = []; players = [p]; ctrl = p; S.attack = [1, -1]; S.poss = 0; S.fc = true; S.ft = null; S.ib = null; S.highlight = null; p.ftSpot = null; p.scripted = null;
  $('title').classList.remove('show'); $('brk').classList.remove('show'); $('hud').classList.add('show'); document.body.classList.add('solo'); document.body.classList.toggle('solo3', S.mode === 'three'); $('chud').style.display = 'block'; CAM.cut = true;
}
function giveSoloBall(p) { ball.state = 'held'; ball.holder = p; ball.shot = null; ball.pass = null; ball.vel.set(0, 0, 0); ball.missed = false; ball.rimTouched = false; p.holdT = 0; p.drib = false; p.usedDrib = false; const c = chest(p); if (ball.pos.y < 0 || c.distanceTo(ball.pos) > 1.2) ball.pos.copy(c); p.A.take(ball.pos.x, ball.pos.y, ball.pos.z, 'hold'); }
const tutRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.75, 40), new THREE.MeshBasicMaterial({ color: 0x5dd36b, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })); tutRing.rotation.x = -Math.PI / 2; tutRing.position.y = 0.02; tutRing.visible = false; scene.add(tutRing);
const TUT = [
  { v: 0, text: '來，我教你怎麼玩。左下角那個搖桿可以移動，先走到地上那個綠色圈圈。', ring: [6.0, 3.5], done: (p, t) => t.atRing },
  { v: 1, text: '很好！右邊只有三顆按鍵。按住「球鞋」再推搖桿，就可以跑比較快。跑到下一個圈圈看看。', ring: [9.5, -4.0], done: (p, t) => t.atRing && t.sprinted },
  { v: 2, text: '放開搖桿，點一下「球鞋」，就是胯下換手。連點的話，兩隻腳會輪流往前，球一直從胯下換手。試試看。', done: (p, t) => t.ev.xover },
  { v: 3, text: '快點「球鞋」的時候推搖桿，招式就不一樣。左右，是換手往那邊切。左下、右下，是從胯下過。正下，是從背後過。正上，是停一下騙他。左上、右上，是往後退一步。推著方向連點兩下，是轉身。隨便做一招看看。', done: (p, t) => t.ev.move },
  { v: 4, text: '來練投籃。按住「籃球」，球舉到最高、快要出手的時候放開，也就是綠色那一塊，就是完美出手。投一次看看。', ring: [4.6, 0], done: (p, t) => t.ev.perfect },
  { v: 5, text: '綠色那一塊會變寬變窄。離籃框越遠、守你的人越近，就越窄。上籃也一樣有綠色。跑到三分線外面，投進一球。', ring: [8.0, 0], done: (p, t) => t.ev.three },
  { v: 'fake', text: '「籃球」點一下就放開，是假裝要投，守你的人可能會被騙起來。試一次看看。', ring: [6.6, 0], done: (p, t) => t.ev.fake },
  { v: 6, text: '往籃框跑，靠近的時候按「籃球」，就是上籃。進一球看看。', ring: [7.0, -3.0], done: (p, t) => t.ev.layup },
  { v: 7, text: '按住「球鞋」往籃框衝，快到的時候手指直接滑到「籃球」，就是灌籃。灌一個來看看。', ring: [8.0, 2.5], done: (p, t) => t.ev.dunk },
  { v: 8, text: '往籃框切，按「籃球」上籃。球還沒出手之前，再點一次「籃球」或「球鞋」，可以把球收回來再放。試一次拉桿。', done: (p, t) => t.ev.clutch },
  { v: 9, text: '沿著底線切進去，靠近籃框的時候，搖桿往籃框另外一邊推，再按「籃球」，就是反手上籃。試一次看看。', ring: [1.2, 4.0], done: (p, t) => t.ev.reverse },
  { v: 10, text: '好，教完了！防守也是這三顆。「籃球」是跳起來蓋火鍋、搶籃板，「手掌」是抄球，按住「球鞋」是貼著他守。想再練的話，主畫面有「練習」可以選。', done: (p, t) => t.t > 5 },
];
function tutEv(k) { if (S.tut) S.tut.ev[k] = true; }
function tutStep(i) { const t = S.tut; t.i = i; t.t = 0; t.ev = {}; t.atRing = false; t.sprinted = false; const st = TUT[i]; t.text = st.text; cast(['tut.' + (st.v ?? i)], { pri: 6.5, ttl: 3, v: 'A', txt: st.text }); if (st.ring) { const w = toWorld(0, st.ring[0], st.ring[1]); tutRing.position.set(w.x, 0.02, w.z); tutRing.visible = true; } else tutRing.visible = false; }
function startPractice(tutorial) {
  pbpReset(); booth(true); if (tutorial) voLoad('A_t');
  S.mode = tutorial ? 'tutorial' : 'practice'; const p = roster[0][2]; soloSetup(p); $('chud').style.display = 'none'; const w = toWorld(0, 8.0, 0); setPos(p, w.x, w.z, Math.atan2(BASKET_X - w.x, -w.z)); ball.pos.set(0, -5, 0); giveSoloBall(p); S.phase = 'practice'; S.pr = { idle: 0, ret: null, makes: 0 }; S.tut = null;
  if (tutorial) { S.tut = { i: 0, t: 0, ev: {} }; tutStep(0); } else cast(['prac'], { pri: 6, ttl: 3 });
}
function practiceScored() { const sh = ball.shot; if (!sh || S.pr.counted === sh) return; S.pr.counted = sh; relaxAfterScore(); showGoal(S.attack[sh.team], sh.three ? 3 : 2); sfx.swish(netKind(sh),ball,camera); if (ball.hRec) ball.hRec.made = true; if (sh.kind === 'dunk') buzz(60); if (sh.three) tutEv('three'); if (sh.kind === 'layup') tutEv('layup'); if (sh.kind === 'dunk') tutEv('dunk'); }
function updatePractice(dt) {
  // 練習、教學時收過球（例如做完假動作）站一下就能重新運球，不會卡在原地跑不了
  { const q = ctrl; if (ball.holder === q && q.usedDrib && !q.action && !q.appr && !q.queue) { if ((S.pr.still = (S.pr.still || 0) + dt) > 0.45) { q.usedDrib = false; S.pr.still = 0; } } else S.pr.still = 0; }
  const p = ctrl, pr = S.pr; if (ball.holder === p) { if (inp.b1Down && !p.action && !p.appr) startShot(p);
    userMove(p, dt); } else if (ball.holder !== p && inp.b1Down && canAct(p)) tryRebound(p, true); updatePlayers(dt);
  if (pr.ret) { const R = pr.ret; R.t += dt; const u = Math.min(1, R.t / R.T), to = chest(p); ball.pos.lerpVectors(R.from, to, u); ball.pos.y += Math.sin(u * Math.PI) * 1.2; if (u >= 1) { pr.ret = null; giveSoloBall(p); } }
  else { stepBall(dt); if (ball.holder !== p && ball.state !== 'pass' && !p.action) { const grab = ball.state !== 'shot' && hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 0.6 && ball.pos.y < 2.3; if (grab) giveSoloBall(p); else { const settled = ball.pos.y < 0.5 || Math.abs(ball.pos.x) > HX || Math.abs(ball.pos.z) > HZ; pr.idle = settled ? pr.idle + dt : 0; if (pr.idle > 0.9) { pr.idle = 0; ball.state = 'dead'; ball.vel.set(0, 0, 0); pr.ret = { from: ball.pos.clone(), t: 0, T: 0.75 }; } } } }
  const t = S.tut; if (!t) return; t.t += dt; if (tutRing.visible) { tutRing.material.opacity = 0.55 + Math.sin(t.t * 5) * 0.25; if (hyp(p.pos.x - tutRing.position.x, p.pos.z - tutRing.position.z) < 0.8) t.atRing = true; } if (p.sprint) t.sprinted = true; if (t.i === 1 && !t.sprinted) t.atRing = false;
  if (t.wait > 0) { t.wait -= dt; if (t.wait <= 0) { if (t.i + 1 < TUT.length) tutStep(t.i + 1); else tutDone(); } return; } if (TUT[t.i].done(p, t)) { sfx.cheer(0.4); if (t.i + 1 < TUT.length) cast(['good'], { pri: 7, ttl: 1 }); t.wait = 1.6; tutRing.visible = false; }
}
function tutDone() { S.tut = null; $('sub').className = ''; S.mode = 'practice'; $('brkTitle').textContent = '教學完成'; $('brkSub').textContent = '接下來可以自由練習，或回主畫面開始比賽'; $('brkStats').innerHTML = ''; $('brkBtn').textContent = '自由練習'; $('brkBtn2').style.display = ''; S.practiceDone = true; $('brk').classList.add('show'); }
function startThree() {
  S.mode = 'three'; pbpReset(); booth(true); buildRacks(); const p = roster[0][1]; soloSetup(p); S.c3 = { rack: 0, k: 0, t: 60, score: 0, wait: 0, moving: false, intro: 2.2 };
  RACK_UV.forEach(([u, v], i) => { const w = toWorld(0, u + 0.35, v), a = Math.atan2(w.x - BASKET_X, w.z), r = racks[i], sd = 1; r.visible = true; r.position.set(w.x + Math.cos(a) * 1.05 * sd, 0, w.z - Math.sin(a) * 1.05 * sd); r.rotation.y = a + Math.PI / 2; r.userData.balls.forEach(b => b.visible = true); });
  const w = toWorld(0, ...RACK_UV[0]); setPos(p, w.x, w.z, Math.atan2(BASKET_X - w.x, -w.z)); ball.pos.set(0, -5, 0); giveSoloBall(p); racks[0].userData.balls[0].visible = false; S.phase = 'contest3'; cast(['c3go'], { pri: 6, ttl: 3 });
}
function contest3Next() { const c = S.c3, p = ctrl; c.k++; if (c.k >= 5) { c.k = 0; c.rack++; if (c.rack >= 5) return endContest(); c.moving = true; p.scripted = toWorld(0, ...RACK_UV[c.rack]); ball.state = 'dead'; ball.holder = null; ball.pos.set(0, -5, 0); return; } rackBall(p); }
function rackBall(p) { const c = S.c3, b = racks[c.rack].userData.balls[c.k], v = V3(); b.getWorldPosition(v); b.visible = false; const f = chest(p); ball.pos.copy(v.lerp(f, 0.55)); giveSoloBall(p); }
function updateContest3(dt) {
  const c = S.c3, p = ctrl; if (c.intro > 0) { c.intro -= dt;  updatePlayers(dt); stepBall(dt); return; } c.t -= dt; if (c.t <= 0) { c.t = 0; return endContest(); }
  if (c.moving) { const tg = p.scripted; if (hyp(tg.x - p.pos.x, tg.z - p.pos.z) < 0.35 && speedOf(p) < 0.9) { c.moving = false; p.scripted = null; rackBall(p); } }
  else if (ball.holder === p && !p.action) { const face = Math.abs(wrap(p.facing - dirTo(p, BASKET_X, 0))) < 0.5; if ((inp.b1Down || (AUTO && p.holdT > 0.4)) && face) startShot(p); }
  else if (ball.state === 'shot' || ball.state === 'loose') { c.wait += dt; if ((c.scoredThis || c.wait > (ball.shot?.flight && !ball.missed ? 3 : 1.5) || (ball.missed && ball.pos.y < 2.4)) && !p.action) { c.wait = 0; c.scoredThis = false; contest3Next(); } }
  updatePlayers(dt); stepBall(dt);
}
function contest3Scored() { const c = S.c3; if (c.scoredThis) return; const pts = c.k === 4 ? 2 : 1; c.score += pts; c.scoredThis = true; relaxAfterScore(); showGoal(1, pts); sfx.swish(netKind(ball.shot),ball,camera); sfx.cheer(pts === 2 ? 0.8 : 0.4); buzz(20); if (pts === 2) cast(['c3ball'], { pri: 6, ttl: 0.6 }); else cast(['in3', 'good'], { pri: 5, ttl: 0.2, pr: 0.35, cd: 4 }); }
function startDunk() { S.mode = 'dunk'; pbpReset(); booth(true); const p = roster[0][2]; soloSetup(p); S.cd = { n: 0, total: 0, style: 'two', state: 'ready', t: 0, results: [] }; resetDunker(p); S.phase = 'contestD'; cast(['cdgo'], { pri: 6, ttl: 3 }); }
function resetDunker(p) { const w = toWorld(0, 9.2, rand(-2.5, 2.5)); if (p.A.an.act) p.A.an.endAct(); p.A.an.over = p.A.an.pinFn = p.A.an.pin = null; p.A.reach[0] = p.A.reach[1] = null; p.action = null; p.dunk = null; p.released = false; setPos(p, w.x, w.z, Math.atan2(BASKET_X - w.x, -w.z)); ball.pos.set(0, -5, 0); giveSoloBall(p); S.cd.state = 'ready'; S.cd.t = 0; CAM.cut = true; }
function contestTakeoff(p,c) {
  if (distB(p)<1.9) {
    standDunk(p);
    // Grade the finish actually attempted, even on a late press.
    c.style=p.dunk?.two?'two':'one';
  } else runDunk(p);
}
function updateDunk(dt) {
  const c = S.cd, p = ctrl; c.t += dt;
  if (c.state === 'ready') {
    if (inp.b4Down) {
      c.style = dunkOrder[(dunkOrder.indexOf(c.style) + 1) % dunkOrder.length];
      const [txt,,form]=DUNKS[c.style],voice=dunkVoice.indexOf(dunkStyle[form]);
      cast(['sty.'+voice], { pri: 5, ttl: 0.4, txt });
    }
    if (inp.b1Down && ball.holder === p && !p.action) {
      const d = distB(p), sp = speedOf(p);
      if (d > 5.2) cast(['cdfar'], { pri: 5, ttl: 0.5, cd: 2 });
      else {
        c.quality = (d >= 2.6 && d <= 4.6 ? 0.4 : d < 1.8 ? -0.8 : -0.1) + clamp((sp - 4.0) * 0.2, -0.6, 0.4);
        p.forceStyle = c.style;
        p.forceMake = d >= 1.4 && Math.random() < (c.style === '360' ? 0.82 : c.style === 'windmill' ? 0.88 : 0.95);
        // The contest uses the same last bounce as a full-court drive.
        if(p.A.bl.fly)p.queue={fn:()=>contestTakeoff(p,c),t:.52,power:true};
        else contestTakeoff(p,c);
        c.state = 'air'; c.t = 0;
      }
    }
  }
  else if (c.state === 'air') { if (c.t > 1.8 && !p.action && (ball.state !== 'shot' || ball.pos.y < 1.5)) judgeDunk(c.made); } else if (c.state === 'judge' && c.t > 3.2) { $('judges').classList.remove('show'); if (c.n >= 3) return endContest(); resetDunker(p); }
  updatePlayers(dt); stepBall(dt);
}
function contestDScored() { if (S.cd.state === 'air' && !S.cd.made) { S.cd.made = true; relaxAfterScore(); sfx.swish('dunk',ball,camera); buzz(60); } }
function judgeDunk(made) {
  const c = S.cd; c.n++; c.state = 'judge'; c.t = 0; const base = DUNKS[c.style][1], scores = made ? Array.from({ length: 5 }, () => Math.round(clamp(base + c.quality + rand(-0.8, 0.8), 6, 10))) : [0, 0, 0, 0, 0], sum = scores.reduce((a, b) => a + b, 0); c.total += sum; c.made = false; c.results.push(sum);
  $('judges').innerHTML = `<div class="jt">${made ? DUNKS[c.style][0] : '沒灌進'}</div><div class="jc">${scores.map(v => `<b class="${v === 10 ? 'ten' : ''}">${v}</b>`).join('')}</div><div class="js">${sum} 分</div>`; $('judges').classList.add('show'); if (made) { sfx.cheer(sum >= 45 ? 1 : 0.6); stage.cheer(sum >= 45 ? 1 : 0.5); } else sfx.groan();
}
function endContest() {
  const three = S.mode === 'three'; if (three) cast(['c3end'], { pri: 7, ttl: 2 }); const score = three ? S.c3.score : S.cd.total, key = three ? 'best3' : 'bestD', best = Math.max(store.get(key, 0), score); store.set(key, best); const lv = [0.85, 1, 1.12][S.diff], rivals = three ? [0, 1, 2].map(() => Math.round(rand(13, 22) * lv)) : [0, 1, 2].map(() => Math.round(rand(110, 135) * lv)), all = [{ n: `你（${ctrl.name}）`, s: score, me: true }, ...rivals.map((s, i) => ({ n: `對手 ${i + 1}`, s }))].sort((a, b) => b.s - a.s), rank = all.findIndex(x => x.me) + 1;
  S.phase = 'over'; S.contestOver = true; racks.forEach(r => r.visible = false); $('brkTitle').textContent = rank === 1 ? `🏆 ${three ? '三分大賽' : '灌籃大賽'}冠軍！` : `${three ? '三分大賽' : '灌籃大賽'}　第 ${rank} 名`; $('brkSub').textContent = `你的分數 ${score}　個人最佳 ${best}`;
  $('brkStats').innerHTML = '<table class="tm">' + all.map((x, i) => `<tr><th>${i + 1}</th><td style="text-align:left${x.me ? ';color:#ffd34d;font-weight:800' : ''}">${x.n}</td><td>${x.s}</td></tr>`).join('') + '</table>'; $('brkBtn').textContent = '再來一次'; $('brkBtn2').style.display = 'inline-block'; $('brk').classList.add('show'); sfx.buzzer(); if (rank === 1) sfx.cheer(1);
}
function updateContestHUD() {
  const el = $('chud'); let h = '';
  if (S.mode === 'three' && S.c3) { const c = S.c3, dots = RACK_UV.map((_, i) => '<span class="rk">' + [0, 1, 2, 3, 4].map(k => `<i class="${i < c.rack || (i === c.rack && k < c.k) ? 'used' : ''}${k === 4 ? ' money' : ''}"></i>`).join('') + '</span>').join(''); h = `<b>三分大賽</b>　剩 <b class="${c.t < 10 ? 'warn' : ''}">${c.t.toFixed(1)}</b> 秒　分數 <b>${c.score}</b><div>${dots}</div>`; }
  else if (S.mode === 'dunk' && S.cd) { const c = S.cd; h = `<b>灌籃大賽</b>　第 ${Math.min(3, c.n + 1)} / 3 次　總分 <b>${c.total}</b><div>招式：<b>${DUNKS[c.style][0]}</b>（快點「球鞋」換動作，衝向籃框按「籃球」起跳）</div>`; } if (el._h !== h) { el._h = h; el.innerHTML = h; }
}
function exitSolo() {
  document.body.classList.remove('solo', 'solo3'); $('chud').style.display = 'none'; $('judges').classList.remove('show'); $('brkBtn2').style.display = 'none'; racks.forEach(r => r.visible = false);
  for (const q of [...roster[0], ...roster[1]]) { q.hidden = false; q.scripted = null; q.forceStyle = null; q.forceMake = null; } for (const s of staff) s.hidden = false; S.contestOver = false; S.c3 = null; S.cd = null; S.pr = null; S.tut = null; tutRing.visible = false; $('sub').className = '';
}

// A live fast break with a stationary starting whistle. After the first
// input the ordinary 5v5 decision, release, defence and scoring code runs.
let lobReady = false;
function endLobBreak() {
  lobReady=false;
  $('lobStart').hidden=$('lobReset').hidden=true;
  document.body.classList.remove('lobReady','lobPractice');
}
function startLobBreak() {
  S.mode = 'game';
  newGame();
  unpose();
  S.phase = 'live';
  S.poss = 0;
  S.fc = true;
  S.shotClock = 22;
  S.screen = [null, null];
  S.trans = null;
  const [handler,,,,roller] = teams[0];
  const spots = [[4.4,-2.6],[1.8,5.6],[.3,-5.9],[-2,1.9],[9.9,1.3],
                 [2.2,-1.5],[.2,4.6],[-1.6,-4.7],[-3.7,.1],[3.6,2.6]];
  players.forEach((p,i) => {
    p.act=p.dunk=p.buf=p.sbk=p.pre=p.passTo=null;
    p.A.rim=p.A.fix=null;
    p.A.an.fall=null;
    // Pick the first stride from the same rest frame every time, not
    // from wherever the last dunk left the feet.
    p.A.an.f=sets.free.id[0]%db.N;p.A.an.mir=false;
    const [x,z]=spots[i];
    setPos(p,x,z,p===roller?-1.9:1.57);
  });
  ball.pos.set(4.65,1.32,-2.6);
  ball.shot=ball.pass=null;
  ball.missed=false;
  ctrl=handler;
  // The last dunk may still be playing in slow motion.
  S.slowmo=S.shake=0;S.timer=0;
  for(const p of players)p.action=null,p.noGrabT=0,p.burstT=0;
  giveBall(handler,'pass');
  for(let i=0;i<12;i++)update(1/60);
  lobReady=true;
  document.body.classList.add('lobReady','lobPractice');
  $('lobStart').hidden=false;
  $('lobReset').hidden=false;
  updateHUD();
}
