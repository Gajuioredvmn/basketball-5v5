
// ================= 主迴圈 =================
// 保險：死球、發球、罰球階段停太久（例如動作被打斷）就清掉動作、重新發球，比賽不會卡死
const WD = { k: '', t: 0 };
function watchdog(dt) {
  const k = S.phase + (S.ib ? S.ib.step : '') + (S.ft ? S.ft.stage + S.ft.k : '') + ball.state; if (k !== WD.k) { WD.k = k; WD.t = 0; return; }
  if (!['dead', 'inbound', 'ft', 'tipoff'].includes(S.phase)) return; WD.t += dt; if (WD.t < 13) return;
  (window.__wd = window.__wd || []).push({ k, ib: S.ib && [S.ib.step, S.ib.t, S.ib.thrower.name, S.ib.thrower.action], pl: players.filter(p => p.action).map(p => [p.name, p.action, p.A.an.act && p.A.an.act.name]) }); console.warn('比賽停住，重新發球', JSON.stringify(window.__wd[window.__wd.length - 1])); WD.t = 0; S.highlight = null; S.afterReplay = false; S.ft = null; S.ib = null; S.rb = null; S.pendingFT = null;
  if (ball.holder) releaseBall(ball.holder, 'dead'); for (const p of players) { if (p.A.an.act) p.A.an.endAct(); p.A.an.pin = null; p.A.an.fall = null; p.A.reach[0] = p.A.reach[1] = null; p.action = null; p.dunk = null; p.queue = null; p.appr = null; p.passTo = null; p.ftSpot = null; p.scripted = null; }
  if (S.next === 'end') return endQuarter(); const team = S.next && S.next.team != null ? S.next.team : S.poss >= 0 ? S.poss : 0; if (!isFinite(ball.pos.x + ball.pos.y + ball.pos.z)) { ball.pos.set(0, BALL_R, 0); ball.vel.set(0, 0, 0); } startInbound({ team, kind: 'side', x: clamp(ball.pos.x, -12, 12), z: -(HZ + 0.45) });
}
function update(dt) {
  readInput(dt);
  sfx.pressure(S,ball);
  if(lobReady && !S.paused){
    if(!inp.lob && !inp.b1Down && !inp.b2Down && !inp.b4Down && inp.mag<.2 && !ctrl.action && !ctrl.queue){
      // The bench streams in after tip-off. Seat the substitutes while the
      // on-court players and shot clock wait for the first input.
      updateBench(dt);
      extras.update(dt,false);
      return clearInp();
    }
    lobReady=false;
    $('lobStart').hidden=true;
    document.body.classList.remove('lobReady');
  }
  if (AUTO && S.phase === 'break') { S.timer -= dt; if (S.timer < -2) { S.timer = 0; continueBreak(); } } if (AUTO && S.phase === 'intro') S.introT = 99; const ph0 = S.phase;

  if (ph0 === 'title') { if(showcase)stepShowcase(dt);else for (const p of players) if (p.A) posed(p, dt, p.facing0 ?? 0); extras.update(dt, false); return clearInp(); }
  pbpTick(dt); if (S.paused) return clearInp();
  if (ph0 === 'live' || ph0 === 'practice') requestClutch(ctrl);
  if (S.goal) {
    S.goal.age += dt;
    if (ph0 !== S.goal.phase || (ph0 !== 'dead' && S.goal.age >= .74)) S.goal = null;
  }
  if (ph0 === 'intro') { updateIntro(dt); updateBench(dt); extras.update(dt, false); return clearInp(); }
  if (ph0 === 'contest3') { updateContest3(dt); return clearInp(); } if (ph0 === 'practice') { updatePractice(dt); return clearInp(); } if (ph0 === 'contestD') { updateDunk(dt); return clearInp(); } if (ph0 === 'replay') { updateReplay(dt); return clearInp(); }
  if (ph0 === 'timeout') { updateBench(dt); updateHuddle(dt); updateReferee(dt); extras.update(dt, true); return clearInp(); }
  S.gameT += dt;
  const swap = () => { if (inp.b4Down && ball.holder?.team !== myTeam() && S.phase !== 'ft' && S.phase !== 'tipoff') { const q = swapTo(); if (q && !(humans.length && isUser(q))) { ctrl = q; buzz(10); } } }; swap(); for (const k of humans) asSeat(k, swap);
  watchdog(dt); if (S.rb && (S.phase === 'dead' || S.phase === 'inbound')) rbTick(dt); else if (S.rb && S.phase !== 'ft') S.rb = null; if (S.phase === 'tipoff') updateTipoff(dt); if (S.phase === 'inbound') updateInbound(dt); if (S.phase === 'ft') updateFT(dt);
  if (S.phase === 'dead') { S.timer -= dt; if (S.timer <= 0 && !players.some(p => p.action === 'hang')) {
    if (S.highlight && !S.afterReplay && startReplay()) { /* 重播中 */ } else { S.afterReplay = false; S.highlight = null;
      const mandatory=mandatoryTimeout(S.next);
      const margin=S.score[0]-S.score[1];
      const advance=S.quarter>=4 && S.clock>=.3 && S.clock<=(margin>0?14:7) &&
        margin>=0 && margin<=5 && S.next?.live && S.next.team===1 && S.timeouts[1]>0;
      if(mandatory>=0)callTimeout(mandatory,true);
      else if(advance && !AUTO && !linked())callTimeout(1);
      else if (!AUTO && !LINK.vs && !S.aiTOused && S.run[0] >= 8 && S.timeouts[1] > 0 && S.next && S.next.team === 1 && !S.next.ft) { S.aiTOused = true; S.run[0] = 0; callTimeout(1); } // 電腦被打出一波攻勢時叫暫停
      else {
        const nx=S.next;
        if(nx==='end')endQuarter();
        else if(nx.jump)startTipoff(false,0,true);
        else if(nx.ft){
          autoSubs(nx.shooter,nx.n>1 || nx.keep);
          startFT(nx.shooter,nx.n,nx.keep);
        }else{
          // A made field goal is a running baseline throw-in. It does
          // not give either team permission to change the five.
          if(!nx.live)autoSubs();
          startInbound(nx);
        }
      }
    }
  } }
  if ((S.phase === 'dead' || S.phase === 'inbound') && S.runClock && !S.pendingEnd) { S.clock -= dt; if (S.clock <= 0) { S.clock = 0; S.runClock = false; endQuarter(); } }
  if (S.phase === 'live' && S.poss === 1 && S.fc && S.chant && S.shotClock < 18) { S.chantT = (S.chantT || 0) - dt; if (S.chantT <= 0) { S.chantT = 1.5; sfx.chant(); } }
  if (S.phase === 'live') {
    const rolling=!!ball.pass?.untouched;
    if(!rolling)S.runClock=false;
    // A continuation after the whistle and the last free throw have
    // live ball physics, but neither takes time off the game clock.
    const timed=!rolling && !S.pendingFT && ball.shot?.kind!=='ft';
    if(timed || S.runClock)S.clock-=dt;
    if(S.quarter===4 && S.clock<=180 && (S.timeouts[0]>2 || S.timeouts[1]>2))limitTimeouts();
    // A poke isn't possession. Keep the old clock through a scramble
    // until the rim is touched or the defense actually controls it.
    const counting=timed && S.poss>=0 && !ball.rimTouched && !S.pendingEnd;
    if(counting)S.shotClock=Math.max(0,S.shotClock-dt);
    if(S.run[1]>0)S.aiTOused=false;
    if (S.pendingFT && (ball.state !== 'shot' || ball.missed)) { const pf = S.pendingFT; S.pendingFT = null; deadBall({ ft: true, shooter: pf.shooter, n: pf.n }, 0.9); } // 投籃犯規：球沒進就罰球
    if (S.phase === 'live' && S.clock <= 0 && !S.pendingEnd) { S.clock = 0; if (ball.state === 'shot') {
      S.pendingEnd=true;
      if(ball.shot)ball.shot.buzzer=true;
      periodHorn(S,sfx);
      hudT=0;
    } else endQuarter(); } else if (S.phase === 'live' && S.pendingEnd && ball.state !== 'shot') endQuarter();
    // A shot in flight at zero is still entitled to reach the basket.
    if(S.phase==='live' && counting && S.shotClock<=0 && ball.state!=='shot' && S.clock>0)
      violation('24 秒違例');
    checkViolations(dt);
    if(S.clock<0)S.clock=0;
  }
  if (!humans.length && ball.state === 'loose' && ctrl && ctrl.team === 0 && inp.mag < 0.12 && !ctrl.action) { let best = null, bd = 1e9; for (const p of teams[0]) { const d = hyp(p.pos.x - ball.pos.x, p.pos.z - ball.pos.z); if (d < bd) { bd = d; best = p; } } if (best && best !== ctrl && bd + 1.5 < hyp(ctrl.pos.x - ball.pos.x, ctrl.pos.z - ball.pos.z)) ctrl = best; }
  if (S.phase === 'break') updateBreak(dt); if (S.phase !== 'replay' && S.phase !== 'timeout') { updateBook(dt); updateScreens(dt); updatePlayers(dt); updateBench(dt); updateReferee(dt); extras.update(dt, S.phase === 'break'); if (S.phase !== 'break' && S.phase !== 'over') stepBall(dt); }
  if (S.keepAfterFT && S.phase === 'ft' && S.ft && S.ft.keep && S.ft.stage === 'between' && S.ft.t > 1.0 && S.ft.k >= S.ft.n - 1) { const k = S.keepAfterFT; S.keepAfterFT = null; S.ft = null; for (const p of players) p.ftSpot = null; autoSubs(); startInbound({ team: k.team, kind: 'side', x: k.x, z: k.z ?? -(HZ + 0.45), keepClock: true }); } // 罰完技術犯規後由原進攻方邊線發球
  clearInp();
}
// 動態解析度：手機跑不動時逐步降低解析度維持流暢（省電模式鎖 30 fps 時降了沒用，就還原不再動）
const DYN = { t: 0, n: 0, wait: IOS ? 1 : 3, prev: 0, bad: 0, cpu: 0, ease: { rest: 0 }, off: MANUAL || params.has('pr') };
// 省力程度（display.js 的 nextLevel）：0 全部照算、1 三十張時一張只走一步、布料少算一點、2 再關掉地板倒影、陰影用小一號。iPhone 從 1 開始，順了才往上加
const EASE = { lv: params.has('ease') ? +params.get('ease') : IOS ? 1 : 0, fixed: params.has('ease') };
function setEase(lv) { EASE.lv = lv; stage.ease(lv > 1); }
function dynRes(raw) {
  if (DYN.off || S.phase === 'title' || S.paused || document.hidden || raw > 1.5) { DYN.t = DYN.n = DYN.cpu = 0; return; }
  DYN.t += raw; DYN.n++; if (DYN.t < 1.5) return; const fps = DYN.n / DYN.t, cpu = DYN.cpu / DYN.n; DYN.t = DYN.n = DYN.cpu = 0;
  if (!EASE.fixed) { const lv = nextLevel(DYN.ease, EASE.lv, fps, cpu, resK <= .7); if (lv !== EASE.lv) setEase(lv); }
  const next=nextScale(DYN,SET.quality,resK,fps);
  if(next!==resK){resK=next;applyQuality()}
  // 解析度降到底還是不順：陰影和倒影也用小一號
  if(resK<=.6 && fps<44 && SET.quality==='high' && !DYN.light){DYN.light=true;stage.quality('mid')}
}
let last = performance.now(), hudT = 0;
function advance(dt) { if (LINK.guest) return linkGuestStep(dt); LINK.sim = true; try { advanceSim(dt); } finally { LINK.sim = false; } linkHostFrame(dt); }
function advanceSim(dt,n=Math.max(1,Math.ceil(dt/(EASE.lv ? .0345 : .0225)))){
  const step=dt/n,serve=S.ft?.b?.serve;
  for(let i=0;i<n;i++){
    // At 30 fps two physics steps contribute to a single picture.
    // The ball can leave the official's hands during either step.
    if(serve){serve.frame=dt;serve.toFrame=(n-1-i)*step}
    update(step);
  }
}
// 萬一哪裡出了例外：記下來繼續跑；一直出錯就把球員放回正常狀態重新發球，比賽不會卡死
let errN = 0;
function safe(dt) { try { advance(dt); errN = 0; } catch (e) { if (!errN++) console.error(e); if (errN === 40 && S.mode === 'game') rescue(); } }
function rescue() {
  try {
    castReset(); for (const p of players) { if (p.A) { if (p.A.an.act) p.A.an.endAct(); p.A.drop(); p.A.reach[0] = p.A.reach[1] = null; p.A.an.pin = null; p.A.an.ov = null; } p.vel.set(0, 0, 0); p.jy = 0; p.action = null; p.act = null; p.mv = p.sbk = p.queue = p.post = p.oop = p.dunk = p.ftSpot = null; }
    S.replay = S.ft = S.next = S.pendingFT = S.keepAfterFT = null; S.screen = [null, null]; ball.pass = ball.shot = null; ball.holder = null; startInbound({ team: Math.max(0, S.poss || 0), kind: 'side', x: 0, z: -(HZ + 0.45), keepClock: true });
  } catch (e) { console.error(e); }
}
// 網址加 ?fps：左上角顯示這支手機實際跑幾張、每張花多少、畫面縮到多少（只給測試看，平常不出現）
const FPS = params.has('fps') && { el: null, t: 0, n: 0, cpu: 0, max: 0, low: 999, gpu: '' };
function meter(raw, cpu) {
  const m = FPS; if (raw > 0.5) return; if (!m.el) {
    m.el = document.createElement('div'); m.el.style.cssText = 'position:fixed;left:max(8px,env(safe-area-inset-left));top:8px;z-index:9999;font:12px/1.45 ui-monospace,monospace;color:#fff;background:#000a;padding:5px 8px;border-radius:6px;pointer-events:none;white-space:pre'; document.body.append(m.el);
    const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); m.gpu = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).slice(0, 44);
  }
  m.t += raw; m.n++; m.cpu += cpu; m.max = Math.max(m.max, raw * 1000); if (m.t < 2) return;
  const fps = m.n / m.t, c = renderer.domElement; if (S.phase === 'live') m.low = Math.min(m.low, fps);
  m.el.textContent = `${fps.toFixed(0)} 張/秒　比賽中最低 ${m.low > 900 ? '—' : m.low.toFixed(0)}\n運算 ${(m.cpu / m.n).toFixed(1)} 毫秒　最慢一張 ${m.max.toFixed(0)}\n畫面 ${c.width}×${c.height}（${Math.round(resK * 100)}%）　${DYN.light ? '簡化光影' : '完整光影'}　省力 ${EASE.lv}\n${m.gpu}`;
  m.t = m.n = m.cpu = m.max = 0;
}
function frame(now) {
  requestAnimationFrame(frame); if (skipRefresh(now, last)) return; const work = performance.now(); const raw = (now - last) / 1000; let dt = Math.min(0.1, raw);   // 張數掉到 10 張以上都照真實時間走（細分成小步算），不會變成慢動作
  last = now; linkWatch(); dynRes(raw); const steps = AUTO && params.get('speed') ? +params.get('speed') : 1; realDt = dt; if (!MANUAL) dt = cineStep(dt); if (S.slowmo > 0) { S.slowmo -= dt; dt *= 0.4; } S.shake = Math.max(0, (S.shake || 0) - dt * 1.5);
  if (!MANUAL) { if (dt > 0) for (let i = 0; i < steps; i++) safe(dt); if (!NORENDER) render(dt); } hudT -= realDt; if (hudT <= 0) { hudT = 0.08; updateHUD(); }
  const spent = performance.now() - work; DYN.cpu += spent; if (FPS) meter(raw, spent);
}

// ================= 啟動：先載先發十人與場館，其餘在背景載入 =================
const getHair = async n => { HAIRF[n] ||= JSON.parse(new TextDecoder().decode(new Uint8Array(await get('hair_' + n + '.json')))); };
const getTat = async u => { if (TATF[u]) return; const t = new THREE.Texture(await get('tat_' + TATTOO[u] + '.webp', 1)); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; TATF[u] = t; };
const getMan = async n => { const p = [...roster[0], ...roster[1]].find(q => q.model === n), h = p && HAIRDO[p.uid]; const [c] = await Promise.all([loadChar('', n, get), h && getHair(h.style), p && TATTOO[p.uid] && getTat(p.uid)]); CH[n] = c; };
async function boot() {
  const first = [...roster[0].slice(0, 5), ...roster[1].slice(0, 5)].map(p => p.model).concat('rf', ...crew.map(p => p.model).filter(m => m !== 'rf')), rest = [...roster[0].slice(5), ...roster[1].slice(5)].map(p => p.model).concat('ch3', 'ch4', 'co1', 'co2', 'ms').filter(n => !crew.some(p => p.model === n)); // 三位主播先載：一開場就要坐在位子上
  LOAD.total = 3 + first.length + STAGE_FILES.length + HAIR_FILES().length;
  try {
    const st = {}; const [mo] = await Promise.all([get('mo.bin'), ...first.map(getMan), ...STAGE_FILES.map(async f => { st[f] = await get(f, 1); }), ...HAIR_FILES().map(getHair)]);
    db = new MoDB(mo); sets = buildSets(db); stage = buildStage({ scene, renderer, tex: st, quality: SET.quality }); for (const p of [...roster[0], ...roster[1]]) if (CH[p.model]) { attach(p); if (!p.onCourt) p.chair = -1; } for (const r of staff) if (CH[r.model]) attachStaff(r); for (let i = 0; i < 4; i++) for (const p of crew) updateCaster(p, 1 / 30); const env = stage.env; scene.environment = env;
    warmRim(); applyTeamColors(); resize(); titleScene(); READY = true; setEase(EASE.lv); sndLoad().then(() => booth()); inkLoad(); document.body.classList.add('ready');
    if (params.has('lob') && !AUTO) startLobBreak();
    if (AUTO) { S.qlen = +(params.get('q') || 60); S.diff = 1; newGame(); } requestAnimationFrame(t => { last = t; frame(t); });
    let qi = 0; const bring = async () => { while (qi < rest.length) { const n = rest[qi++]; try { await getMan(n); for (const t of [0, 1]) for (const p of roster[t]) if (p.model === n) { attach(p); if (!p.onCourt) p.chair = -1; } for (const s of staff) if (s.model === n) attachStaff(s); if (S.colors[0] !== 0 || S.colors[1] !== 1) applyTeamColors(); } catch (e) { console.warn(e); } if (!params.has('fast')) await new Promise(r => setTimeout(r, 30)); } }; await Promise.all([bring(), bring()]); ALLIN = true; window.__loaded = true;
  } catch (e) { console.error(e); $('ldtxt').textContent = '載入失敗，請檢查網路後重新整理（' + (e.message || e) + '）'; }
}
window.__g = { finishPress, startDribble, shotProb, roomAtRelease, bestChoice, barAt, driveWorth, laneCrowd, PID, palmGap, lobPlan, passWorth, passOdds, startCut, cutWorth, rimFront, mateChance, drivePressure, laneClear, canFeed, booth, pbpReset, utterSeq, voiceIO: voice, LV, PB, factsOf, regionOf, VTXT, VVAR, SP, SCW, scoutReset, scoutRead, scMem, lateGame, foulNow, rimWall, sfx, linkPose, LINK, linkHost, linkGuest, linkEnd, linkGuestStep, linkHostFrame, addSeat, dropSeat, bcTransport, advance,  resetPossession, BOOK, cutStep, humans, asSeat, ctrl2: () => ctrl, responseCards, performResponse, rally, portraitSight, Net, ftShoot, biteCheck, fallDown, updateFallen, setCtrl: p => { ctrl = p; }, oopSpot, deadBall, outOfBounds, HX, HZ, pushOut, depth, crew, desk, TORSO_, LEGS_, CIN, cineStep, cineQueue, cineShot, get INKER() { return INKER; }, cineFrame(dt = 1 / 60) { realDt = dt; let d = cineStep(dt); if (S.slowmo > 0) { S.slowmo -= d; d *= 0.4; } S.shake = Math.max(0, (S.shake || 0) - d * 1.5); if (d > 0 && !LINK.guest) update(d); render(d); return [CIN.st, d]; }, stageStep, BLQ, BLG, blPair, blDo, bodyLang, langEvent, stepActor, gesture, playFull, CU, closeup, EX, updateFaces, faceEvent, VO, CA, lobPass, oopPlan, sigCeleb, celebHands, initAudio, THREE, ballMesh, spinBall, bounceKey, replayPoint, scene, camera, renderer, S, ball, roster, staff, refs, side: { amb, seq, coaches, dancers }, inp, CAM, get stage() { return stage; }, get extras() { return extras; }, get db() { return db; }, get sets() { return sets; }, get players() { return players; }, get teams() { return teams; }, get ctrl() { return ctrl; }, set ctrl(p) { ctrl = p; }, newGame, startThree, startDunk, startPractice, startShot, doMove, doPass, giveBall, callTimeout, startFT, runDunk, setPos, startReplay, titleScene, updateCamera, guardOf, basketX, aiTarget, exitSolo, swapTo, /* 測試用：window.SUB＝每 1/60 秒拆成幾格來算（2＝120 Hz、3＝180 Hz 的手機；'j'＝每格長短不一），用來檢查動作在高更新率螢幕上有沒有壞 */ tick(n, dt = 1 / 60) { const m = window.SUB; for (let i = 0; i < n; i++) { if (m === 'j') { const a = dt * (0.3 + 0.4 * Math.random()); update(a); update(dt - a); } else if (m > 1) advanceSim(dt,m); else update(dt); } }, step(n, dt = 1 / 60) { this.tick(n, dt); realDt = n * dt; render(dt); }, render(dt = 1 / 60) { render(dt); }, CLOTH, CLUBS, useClubs, CLUBSW, camStep(dt = 1 / 60) { realDt = dt; updateCamera(dt); camera.updateMatrixWorld(); }, drawBall(dt = 1 / 60) { ballShape(dt); ballMesh.position.copy(ball.pos); ballMatrix(); return ballMesh.matrix.elements; }, hud: updateHUD };
boot();
