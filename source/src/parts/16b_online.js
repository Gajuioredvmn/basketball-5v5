// ================= 連線（兩支手機一起打） =================
// 房主的手機跑整場比賽；另一支（客人）不算比賽，只把房主送來的姿勢、球、比分畫出來，並把自己的搖桿和按鍵送回去。
// 走重播那條路：畫面只需要每個人的骨架。姿勢每秒送 20 次（掉一包沒關係，下一包補上），比分、聲音、按鍵走「一定送到」的通道。
const LINK = { host: false, guest: false, tr: null, seat: null, ev: [], acc: 0, sAcc: 0, inAcc: 0, seq: 0, last: '', buf: [], jobs: [], off: null, delay: 0.1, rt: null, gone: 0, ids: '', in_: '' };
const LACT = ['', 'shoot', 'ftshoot', 'layup', 'dunk', 'hang', 'pass', 'dunkcatch', 'move', 'steal', 'block', 'contest', 'rebound', 'pickup', 'dive', 'save', 'fall', 'getup', 'fake', 'pfake', 'jab', 'gest', 'tipset', 'other'], LPH = ['live', 'dead', 'inbound', 'ft', 'tipoff', 'break', 'over', 'timeout', 'intro', 'title', 'replay'], LBS = ['held', 'pass', 'shot', 'loose', 'dead'];
const linked = () => LINK.host || LINK.guest;
const pid = p => !p ? 255 : p.kind === 'ref' ? 64 + refs.indexOf(p) : p.team * 32 + roster[p.team].indexOf(p), byPid = i => i === 255 ? null : i >= 64 ? refs[i - 64] : roster[i >> 5] && roster[i >> 5][i & 31];
const LHEAD = linkPose.HEAD;
// ---- 房主 ----
function linkHost(tr) {
  Object.assign(LINK, { host: true, guest: false, tr, ev: [], last: '', seq: 0, acc: 0, sAcc: 0 }); humans.length = 0; LINK.seat = { p: teams[0].find(q => q !== ctrl) || teams[0][1], inp: { x: 0, z: 0, mag: 0 } }; humans.push(LINK.seat); tr.onmsg = hostMsg; hookSounds(); linkSend({ k: 'hi', v: linkVersion, colors: S.colors, qlen: S.qlen });
}
const linkVersion = 1;
const linkLost = () => { const q = performance.now() - (LINK.heard || performance.now()); return q; };
function linkSend(o) { if (LINK.tr) LINK.tr.send(JSON.stringify(o), true); }
function linkEvent(name, args) { if (LINK.host && LINK.ev.length < 60) LINK.ev.push([name, args]); }
// 聲音：房主這邊算比賽時叫到的音效，記下名字和參數，客人那邊照樣播
const LSKIP = new Set(['pressure', 'courtFeet', 'init', 'setCrowd', 'update', 'tick']); let soundsHooked = false;
const lenc = a => a == null || typeof a === 'number' || typeof a === 'string' || typeof a === 'boolean' ? typeof a === 'number' ? Math.round(a * 1000) / 1000 : a : a === ball ? { B: 1 } : a === camera ? { C: 1 } : a.num != null && a.team != null ? { p: pid(a) } : typeof a.x === 'number' && typeof a.z === 'number' ? { v: [a.x, a.y || 0, a.z].map(n => Math.round(n * 100) / 100) } : null;
const ldec = a => a == null || typeof a !== 'object' ? a : a.B ? ball : a.C ? camera : a.p != null ? byPid(a.p) : a.v ? new THREE.Vector3(...a.v) : null;
function hookSounds() {
  if (soundsHooked) return; soundsHooked = true;
  for (const k of Object.keys(sfx)) { const f = sfx[k]; if (typeof f !== 'function' || LSKIP.has(k)) continue; sfx[k] = function (...a) { if (LINK.host && LINK.sim) linkEvent('s.' + k, a.map(lenc)); return f.apply(this, a); }; }
  for (const k of ['cheer', 'clearRibbon', 'scoreRibbon']) { const f = stage[k]; if (typeof f === 'function') stage[k] = function (...a) { if (LINK.host && LINK.sim) linkEvent('g.' + k, a.map(lenc)); return f.apply(this, a); }; }
  const c = extras.cheer; extras.cheer = function (b) { if (LINK.host && LINK.sim) linkEvent('x.cheer', [!!b]); return c.call(this, b); };
}
function hostMsg(m) {
  const I = LINK.seat.inp; if (typeof m !== 'string') { const v = new DataView(m); if (v.getUint8(0) !== 2) return; const q = v.getUint16(1, true); if (LINK.inSeq != null && ((q - LINK.inSeq) & 65535) > 32768) return; LINK.inSeq = q; const f = v.getUint8(5); I.x = v.getInt8(3) / 127; I.z = v.getInt8(4) / 127; I.mag = Math.min(1, hyp(I.x, I.z)); I.sprintHeld = !!(f & 1); I.b1 = !!(f & 2); I.b3 = !!(f & 4); I.idleT = v.getUint8(6) / 20; LINK.heard = performance.now(); return; }
  const o = JSON.parse(m); LINK.heard = performance.now();
  if (o.k === 'in') { for (const n of o.e) if (['b1Down', 'b1Up', 'b2Down', 'b4Down', 'passLob', 'footHold', 'dashNew'].includes(n)) I[n] = true; if (o.up != null) I.upT = o.up; if (o.lob === true) I.lob = true; else if (o.lob != null) I.lob = byPid(o.lob); }
  else if (o.k === 'pi') linkSend({ k: 'po', t: o.t });
  else if (o.k === 'bye') linkEnd('朋友離開了，改由電腦操作他的球員');
  else if (o.k === 'tap') asSeat(LINK.seat, () => tapDo(byPid(o.p)));
  else if (o.k === 'cont' && S.phase === 'break') { $('brk').classList.remove('show'); continueBreak(); }
}
const _lbuf = new ArrayBuffer(LHEAD + 16 * linkPose.PERSON), _lv = new DataView(_lbuf), _lx = { kit: [0, 0, 0, 0, 0] };
function hostSnapshot() {
  const L = []; for (const p of players) if (p.A && !p.hidden) L.push(p); for (const p of refs) if (p.A && !p.hidden) L.push(p); const v = _lv, q16 = (o, x, k) => v.setInt16(o, clamp(Math.round(x * k), -32767, 32767), true);
  v.setUint8(0, 1); v.setUint8(1, L.length); v.setUint16(2, LINK.seq = LINK.seq + 1 & 65535, true); v.setUint32(4, performance.now() >>> 0, true); q16(8, ball.pos.x, 1900); q16(10, ball.pos.y, 3000); q16(12, ball.pos.z, 1900);
  const Q = ballMesh.quaternion; [Q.x, Q.y, Q.z, Q.w].forEach((x, i) => v.setInt8(14 + i, Math.round(x * 127))); for (let i = 0; i < 9; i++) v.setInt8(18 + i, clamp(Math.round(BSH.d[i] * 63), -127, 127));
  v.setUint8(27, Math.max(0, LBS.indexOf(ball.state))); v.setUint8(28, pid(ball.holder)); v.setUint8(29, pid(LINK.seat.p)); v.setUint8(30, pid(ctrl)); v.setUint8(31, (S.paused ? 1 : 0) | (ball.pass && ball.pass.lob ? 2 : 0) | (ball.missed ? 4 : 0)); v.setUint16(32, clamp(S.clock * 50, 0, 65535), true); v.setUint16(34, clamp(S.shotClock * 500, 0, 65535), true);
  const g = LINK.seat.p, sh = g && g.sh; v.setUint8(36, sh ? 1 | (sh.tap ? 2 : 0) | (g.released ? 4 : 0) | (sh.up != null ? 8 : 0) : 0); v.setUint8(37, Math.max(0, LPH.indexOf(S.phase))); v.setUint16(38, sh ? clamp(sh.t * 1000, 0, 65535) : 0, true); v.setUint16(40, sh ? clamp(sh.R * 1000, 0, 65535) : 0, true); v.setUint16(42, sh ? clamp(sh.win * 10000, 0, 65535) : 0, true);
  let o = LHEAD; for (const p of L) { const b = p.A.body, u = b.mat.userData.u; _lx.id = pid(p); _lx.body = b; _lx.E = p.face && p.face.E; const K = _lx.kit; if (u && u.uSway) { u.uSway.value.toArray(K); K[3] = u.uHem.value.z; K[4] = u.uHem.value.w; } else K.fill(0); _lx.yaw = wrap(p.facing); _lx.vx = p.vel.x; _lx.vz = p.vel.z; _lx.jy = Math.max(0, p.jy || 0); const a = LACT.indexOf(p.action || ''); _lx.act = a < 0 ? LACT.length - 1 : a; _lx.sta = p.sta ?? 1; _lx.flags = (p.drib ? 1 : 0) | (p.usedDrib ? 2 : 0) | (p.post ? 4 : 0) | (p.mv ? 8 : 0) | (p.holdT > 0.3 ? 16 : 0); _lx.ox = p.pos.x - b.P[0]; _lx.oz = p.pos.z - b.P[2]; o = linkPose.packPerson(v, o, _lx); }
  return _lbuf.slice(0, o);
}
function hostState() {
  const ib = S.ib, ft = S.ft, n = S.next; return { ph: S.phase, q: S.quarter, ql: S.qlen, sc: S.score, po: S.poss, at: S.attack, fc: S.fc, tf: S.teamFouls, to: S.timeouts, run: S.run, rc: S.runClock, pe: S.pendingEnd, md: S.mode, col: S.colors, tm: teams.map(t => t.map(pid)), df: S.defense, pl: S.play,
    ib: ib ? { team: ib.team, step: ib.step, at: !!ib.at, th: pid(ib.thrower), re: pid(ib.receiver), kind: ib.kind } : null, ft: ft ? { team: ft.team, k: ft.k, n: ft.n, stage: ft.stage, sh: pid(ft.shooter) } : null, nx: n && n !== 'end' ? { team: n.team, ft: !!n.ft, live: !!n.live } : n, tip: S.tip ? { t: 1 } : null, sT: S.showT > 0 ? 1 : 0, brk: $('brk').classList.contains('show') ? 1 : 0, goal: S.goal ? { side: S.goal.side, pts: S.goal.pts, finish: S.goal.finish, phase: S.goal.phase } : null };
}
function linkHostFrame(dt) {
  if (!LINK.host || !LINK.tr) return; if (LINK.tr.pump) LINK.tr.pump(); if (!LINK.host) return; LINK.acc += dt; LINK.sAcc += dt; if (LINK.acc >= 0.0485) { LINK.acc = LINK.acc > 0.2 ? 0 : LINK.acc - 0.0485; LINK.tr.send(hostSnapshot(), false); }
  if (LINK.sAcc >= 0.05) { LINK.sAcc = 0; const s = JSON.stringify(hostState()), o = { k: 's', t: Math.round(performance.now()) }; let go = false; if (s !== LINK.last) { const was = LINK.last && JSON.parse(LINK.last); LINK.last = s; o.s = JSON.parse(s); go = true; if ((o.s.ph === 'break' || o.s.ph === 'over') && (!was || was.ph !== o.s.ph)) o.box = hostBox(); } if (LINK.ev.length) { o.e = LINK.ev; LINK.ev = []; go = true; } if (go) linkSend(o); }
}
const hostBox = () => ({ st: roster.map(t => t.map(p => p.st)), stats: S.stats, title: $('brkTitle').textContent, sub: $('brkSub').textContent, shots: S.shots });
// ---- 客人 ----
function linkGuest(tr) {
  Object.assign(LINK, { guest: true, host: false, tr, buf: [], jobs: [], off: null, rt: null, ids: '', gone: 0 }); tr.onmsg = guestMsg; endLobBreak(); exitSolo(); newGameView();
}
// 客人的畫面準備：收掉選單、顯示比分列，球員先放到場上等第一包
function newGameView() { S.mode = 'game'; S.phase = 'tipoff'; S.paused = false; S.replay = S.ib = S.ft = S.goal = null; for (const p of players) p.action = null; $('title').classList.remove('show'); $('brk').classList.remove('show'); $('hud').classList.add('show'); CAM.cut = true; }
function guestMsg(m) {
  const now = performance.now(); LINK.heard = now; if (typeof m === 'string') { const o = JSON.parse(m); if (o.k === 'hi') { S.qlen = o.qlen; if (o.colors) { S.colors = o.colors; applyTeamColors(); } } else if (o.k === 's') LINK.jobs.push(o); else if (o.k === 'po') { const r = (now - o.t) / 1000; LINK.rtt = LINK.rtt == null ? r : lerp(LINK.rtt, r, 0.25); } else if (o.k === 'bye') linkEnd('對方離開了'); return; }
  const v = new DataView(m); if (v.getUint8(0) !== 1) return; const t = v.getUint32(4, true), B = LINK.buf, free = LINK.free || (LINK.free = []); if (B.length && t <= B[B.length - 1].t) return; const d = t - now; LINK.off = LINK.off == null ? d : Math.max(d, LINK.off - 0.05);   // 時差：用最快到的那幾包估，慢慢放鬆
  const f = free.pop() || { p: Array.from({ length: 16 }, linkPose.blankPerson), sq: new Float32Array(9), q: new THREE.Quaternion() }; f.t = t; f.n = v.getUint8(1); f.bx = v.getInt16(8, true) / 1900; f.by = v.getInt16(10, true) / 3000; f.bz = v.getInt16(12, true) / 1900; f.q.set(v.getInt8(14), v.getInt8(15), v.getInt8(16), v.getInt8(17)).normalize(); for (let i = 0; i < 9; i++) f.sq[i] = v.getInt8(18 + i) / 63;
  f.bs = v.getUint8(27); f.h = v.getUint8(28); f.me = v.getUint8(29); f.he = v.getUint8(30); f.fl = v.getUint8(31); f.clk = v.getUint16(32, true) / 50; f.shc = v.getUint16(34, true) / 500; f.sh = v.getUint8(36); f.ph = v.getUint8(37); f.st = v.getUint16(38, true) / 1000; f.sR = v.getUint16(40, true) / 1000; f.sw = v.getUint16(42, true) / 10000;
  let o = LHEAD; for (let i = 0; i < f.n; i++) o = linkPose.readPerson(v, o, f.p[i]); B.push(f); while (B.length > 40) free.push(B.shift());
}
function guestInput(dt) {
  readInput(dt); const e = []; for (const n of ['b1Down', 'b1Up', 'b2Down', 'b4Down', 'passLob', 'footHold', 'dashNew']) if (inp[n]) e.push(n); if (e.length || inp.lob) linkSend({ k: 'in', e, up: inp.b1Up && ctrl && ctrl.sh ? Math.round(ctrl.sh.t * 1000) / 1000 : undefined, lob: inp.lob ? inp.lob === true ? true : pid(inp.lob) : undefined });
  LINK.pAcc = (LINK.pAcc || 0) - dt; if (LINK.pAcc <= 0) { LINK.pAcc = 1; linkSend({ k: 'pi', t: performance.now() }); }
  LINK.inAcc += dt; const s = [inp.x, inp.z].map(x => Math.round(x * 24)).join() + inp.sprintHeld + inp.b1 + inp.b3; if (LINK.inAcc > 0.1 || LINK.inAcc > 0.03 && s !== LINK.in_) { LINK.inAcc = 0; LINK.in_ = s; const b = new ArrayBuffer(7), v = new DataView(b); v.setUint8(0, 2); v.setUint16(1, LINK.inSeq = (LINK.inSeq || 0) + 1 & 65535, true); v.setInt8(3, Math.round(inp.x * 127)); v.setInt8(4, Math.round(inp.z * 127)); v.setUint8(5, (inp.sprintHeld ? 1 : 0) | (inp.b1 ? 2 : 0) | (inp.b3 ? 4 : 0)); v.setUint8(6, Math.min(255, inp.idleT * 20)); LINK.tr.send(b, false); } clearEdges(inp);
}
function guestState(o) {
  if (o.box) { roster.forEach((t, i) => t.forEach((p, k) => { p.st = o.box.st[i][k]; })); S.stats = o.box.stats; S.shots = o.box.shots || []; }
  const s = o.s; if (s) {
    const was = S.phase; S.phase = s.ph; S.quarter = s.q; S.qlen = s.ql; S.score = s.sc; S.poss = s.po; S.attack = s.at; S.fc = s.fc; S.teamFouls = s.tf; S.timeouts = s.to; S.run = s.run; S.runClock = s.rc; S.pendingEnd = s.pe; S.mode = s.md; S.defense = s.df; S.play = s.pl; S.showT = s.sT; if (s.col[0] !== S.colors[0] || s.col[1] !== S.colors[1]) { S.colors = s.col; applyTeamColors(); }
    const ids = s.tm.join(); if (ids !== LINK.ids) { LINK.ids = ids; for (let t = 0; t < 2; t++) { const on = s.tm[t].map(byPid); for (const p of roster[t]) { const k = on.indexOf(p); if (k >= 0) { if (!p.onCourt) { clearBenchPose(p); p.walkTo = null; p.chair = -1; } p.onCourt = true; p.idx = k; } else { if (p.onCourt) { p.action = null; p.walkTo = null; } p.onCourt = false; p.idx = -1; if (p.chair < 0) benchSeat(p); } } } rebuildLists(); }
    S.ib = s.ib ? { ...s.ib, thrower: byPid(s.ib.th), receiver: byPid(s.ib.re) } : null; S.ft = s.ft ? { ...s.ft, shooter: byPid(s.ft.sh) } : null; S.next = s.nx; S.tip = s.tip; if (s.goal && (!S.goal || S.goal.pts !== s.goal.pts || S.goal.side !== s.goal.side)) S.goal = { ...s.goal, age: 0, slot: -1 }; else if (!s.goal) S.goal = null;
    if (was !== S.phase) CAM.cut = CAM.cut || ['break', 'timeout', 'tipoff'].includes(S.phase) || was === 'break' || was === 'timeout'; if (o.box) { $('brkTitle').textContent = o.box.title; $('brkSub').textContent = o.box.sub; boxTab = 0; renderBox(); $('brkBtn').textContent = s.ph === 'over' ? '等房主' : '繼續'; } $('brk').classList.toggle('show', !!s.brk);
  }
  for (const [n, a] of o.e || []) { const v = a.map(ldec); if (n.startsWith('s.')) { const f = sfx[n.slice(2)]; if (f) try { f.apply(sfx, v); } catch (e) { } } else if (n.startsWith('g.')) stage[n.slice(2)]?.(...v); else if (n === 'x.cheer') extras.cheer(v[0]); else if (n === 'say') utter(v[0], v[1], { txt: v[2] }); else if (n === 'meter') meterFlash(v[0]); }
}
const _lq = new THREE.Quaternion();
function linkGuestStep(dt) {
  if (LINK.tr.pump) LINK.tr.pump(); if (!LINK.guest) return;
  guestInput(dt); const B = LINK.buf; if (B.length < 2) return; const live = performance.now() + LINK.off, want = live - LINK.delay * 1000;
  LINK.rt = LINK.rt == null ? want : LINK.rt + dt * 1000 + clamp((want - LINK.rt - dt * 1000) * 0.06, -dt * 150, dt * 300); if (Math.abs(want - LINK.rt) > 600) LINK.rt = want; const rt = LINK.rt;
  while (LINK.jobs.length && LINK.jobs[0].t <= rt + 20) guestState(LINK.jobs.shift());
  while (B.length > 2 && B[1].t <= rt) LINK.free.push(B.shift()); const a = B[0], b = B[1], u = clamp((rt - a.t) / Math.max(1, b.t - a.t), 0, 1.25); LINK.starve = rt > b.t ? (LINK.starve || 0) + dt : 0; LINK.delay = clamp(LINK.delay + (LINK.starve > 0.03 ? dt * 0.25 : -dt * 0.004), 0.075, 0.25);
  const n = u < 0.5 ? a : b, same = a.n === b.n; ball.pos.set(lerp(a.bx, b.bx, u), Math.max(BALL_R * 0.9, lerp(a.by, b.by, u)), lerp(a.bz, b.bz, u)); ballMesh.quaternion.copy(a.q).slerp(_lq.copy(b.q), Math.min(1, u)); for (let i = 0; i < 9; i++) BSH.d[i] = lerp(a.sq[i], b.sq[i], Math.min(1, u)); const bdt = Math.max(0.02, (b.t - a.t) / 1000); ball.vel.set((b.bx - a.bx) / bdt, (b.by - a.by) / bdt, (b.bz - a.bz) / bdt);
  ball.state = LBS[n.bs]; ball.holder = byPid(n.h); ball.missed = !!(n.fl & 4); ball.pass = n.fl & 2 ? { lob: true } : null; S.clock = n.clk; S.shotClock = n.shc; const paused = !!(n.fl & 1); if (paused !== S.paused) { S.paused = paused; say(paused ? '房主按了暫停' : '比賽繼續'); } ctrl = byPid(n.me) || ctrl;
  for (let k = 0; k < b.n; k++) { const Y = b.p[k]; let X = same ? a.p[k] : null; if (!X || X.id !== Y.id) X = a.p.find((z, i) => i < a.n && z.id === Y.id) || Y; const p = byPid(Y.id); if (!p || !p.A) continue; const far = hyp(X.root[0] - Y.root[0], X.root[2] - Y.root[2]) > 1.2, w = far ? 1 : u, bd = p.A.body, an = p.A.an, Z = far ? Y : X; linkPose.posePerson(bd, Z, Y, w); bd.skin(); const U = bd.mat.userData.u;
    if (U && U.uSway) { U.uSway.value.set(lerp(Z.kit[0], Y.kit[0], w), lerp(Z.kit[1], Y.kit[1], w), lerp(Z.kit[2], Y.kit[2], w)); U.uHem.value.z = lerp(Z.kit[3], Y.kit[3], w); U.uHem.value.w = lerp(Z.kit[4], Y.kit[4], w); } const E = p.face && p.face.E; if (E) for (let q = 0; q < 6; q++) E[q].set(lerp(Z.E[q * 4], Y.E[q * 4], w), lerp(Z.E[q * 4 + 1], Y.E[q * 4 + 1], w), lerp(Z.E[q * 4 + 2], Y.E[q * 4 + 2], w), lerp(Z.E[q * 4 + 3], Y.E[q * 4 + 3], w));
    p.facing = wrap(Z.yaw + wrap(Y.yaw - Z.yaw) * w); p.pos.set(bd.P[0] + lerp(Z.ox, Y.ox, w), 0, bd.P[2] + lerp(Z.oz, Y.oz, w)); p.vel.set(Y.vx, 0, Y.vz); p.jy = lerp(Z.jy, Y.jy, w); an.root.x = p.pos.x; an.root.z = p.pos.z; an.root.yaw = p.facing; an.airH = p.jy; p.action = LACT[Y.act] || null; p.sta = Y.sta; p.drib = !!(Y.flags & 1); p.usedDrib = !!(Y.flags & 2); p.post = Y.flags & 4 ? p.post || {} : null; p.hidden = false; }
  if (ctrl && n.sh & 1) { const q = ctrl.sh || (ctrl.sh = {}); q.t = Math.min(n.sR, n.st + (rt - n.t) / 1000 + LINK.delay + (LINK.rtt || 0.06)); q.R = n.sR; q.up = n.sh & 8 && q.shown != null ? q.shown : null; q.T = n.sR / METER; q.win = n.sw; q.tap = !!(n.sh & 2); ctrl.released = !!(n.sh & 4); if (!q.zone) { q.zone = 1; setZone(q); } } else if (ctrl) ctrl.sh = null;
  S.gameT += dt; if (S.goal) { S.goal.age += dt; if (S.goal.age > 1.2) S.goal = null; } sfx.pressure(S, ball); if (!S.paused) sfx.courtFeet(players, dt, S.phase, camera, ball.pos, ctrl); updateBench(dt); extras.update(dt, S.phase === 'break' || S.phase === 'timeout'); castTick(dt);
}
function linkEnd(msg) { const was = linked(); if (LINK.tr) try { LINK.tr.close(); } catch (e) { } LINK.tr = null; const g = LINK.guest; LINK.host = LINK.guest = false; humans.length = 0; LINK.seat = null; if (!was) return; if (msg) say(msg); if (g) { S.paused = false; $('hud').classList.remove('show'); $('brk').classList.remove('show'); $('title').classList.add('show'); S.phase = 'title'; rebuildAfterSolo(); } }
// 測試用的傳輸：同一台電腦兩個分頁（?net=bc-host、?net=bc-guest）
function bcTransport(room, side, lag = +(params.get('lag') || 0), loss = +(params.get('loss') || 0)) {
  const c = new globalThis.BroadcastChannel('tw5v5-' + room), q = [], T = { onmsg: null, bytes: 0, send(d, sure) { this.bytes += d.byteLength || d.length; if (!sure && Math.random() < loss) return; c.postMessage({ side, d, sure }); }, close() { c.close(); },
    pump() { const now = performance.now(); let k = 0; while (k < q.length) { if (q[k].due <= now) { const m = q.splice(k, 1)[0]; if (T.onmsg) T.onmsg(m.d); } else k++; } } }; let last = 0;
  c.onmessage = e => { const m = e.data; if (m.side === side) return; if (!lag) { if (T.onmsg) T.onmsg(m.d); return; } let due = performance.now() + lag * (0.8 + Math.random() * 0.5); if (m.sure) due = last = Math.max(due, last); q.push({ d: m.d, due }); }; return T;
}

// ---- 房間：用 PeerJS 的公開伺服器配對（只負責介紹兩支手機認識，比賽資料直接在兩支手機之間傳） ----
const ROOM = { peer: null, conn: null, code: '', side: '' }, ROOMID = 'tw5v5-', netOK = () => /(^|\.)github\.io$|^localhost$|^127\.|^192\.168\./.test(location.hostname) && 'RTCPeerConnection' in window;
const netSay = t => { $('netMsg').textContent = t; };
function netView(k) { for (const [id, on] of Object.entries({ netPick: k === 'pick', netCode: k === 'wait' || k === 'ready', netShare: k === 'wait', netGo: k === 'ready' })) $(id).hidden = !on; $('netClose').textContent = k === 'pick' ? '回主畫面' : '離開房間'; }
function openNet(code) {
  $('net').classList.add('show'); netView('pick'); if (!netOK()) { $('netPick').hidden = true; netSay('這個畫面不能連線。\n請兩個人都用瀏覽器開 gajuioredvmn.github.io/basketball-5v5'); return; }
  netSay(code ? `朋友找你一起打，房號 ${code}` : '兩個人同一隊，一起打電腦。\n一個人開房間，另一個人輸入房號加入。'); $('netIn').value = code || ''; $('netPick').classList.toggle('join', !!code);
}
function closeRoom() { const P = ROOM.peer; ROOM.peer = ROOM.conn = null; ROOM.side = ''; if (P) try { P.destroy(); } catch (e) { } }
const loadPeer = () => window.Peer ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'), v = typeof __VER__ !== 'undefined' && __VER__['peer.js']; s.src = 'assets/peer.js' + (v ? '?v=' + v : ''); s.onload = ok; s.onerror = no; document.head.append(s); });
const peerOpt = () => { const p = params.get('peer'); return p ? { host: p.split(':')[0], port: +p.split(':')[1], path: '/', secure: false, debug: 1, config: { iceServers: [] } } : { debug: 1 }; };
const netErr = e => ({ 'peer-unavailable': '找不到這個房間。確認房號，或請朋友重新開房間。', 'browser-incompatible': '這個瀏覽器不支援連線，請換 Chrome 或 Safari。', network: '連不到配對伺服器，請檢查網路後再試。', 'server-error': '配對伺服器暫時連不上，等一下再試。', 'socket-error': '連不到配對伺服器，請檢查網路後再試。' })[e.type] || '連線失敗（' + (e.type || e.message || e) + '）。\n兩支手機都改用同一個 Wi‑Fi，或其中一支開熱點，再試一次。';
// 一條通道一定送到（按鍵、比分、聲音），另一條掉了就算了（姿勢、搖桿）：網路卡一下時舊姿勢不會排隊擋住新的
function rtcTransport(conn) {
  const pc = conn.peerConnection, fast = pc.createDataChannel('pose', { negotiated: true, id: 90, ordered: false, maxRetransmits: 0 }); fast.binaryType = 'arraybuffer';
  const T = { onmsg: null, bytes: 0, send(d, sure) { this.bytes += d.byteLength || d.length; if (!sure && fast.readyState === 'open') { if (fast.bufferedAmount < 40000) fast.send(d); } else if (conn.open) conn.send(d); }, close() { try { conn.close(); } catch (e) { } closeRoom(); } };
  fast.onmessage = e => T.onmsg && T.onmsg(e.data); conn.on('data', d => { if (!T.onmsg) return; T.onmsg(typeof d === 'string' ? d : d instanceof ArrayBuffer ? d : d.buffer ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d); });
  const gone = () => { if (ROOM.conn !== conn) return; ROOM.conn = null; if (linked()) linkEnd(LINK.host ? '朋友離線了，改由電腦操作他的球員' : '跟房主斷線了'); else { closeRoom(); netView('pick'); netSay('對方離開了，可以重新開房間。'); } }; conn.on('close', gone); conn.on('error', gone); pc.addEventListener('iceconnectionstatechange', () => { if (['failed', 'closed'].includes(pc.iceConnectionState)) gone(); }); return T;
}
async function hostRoom(n = 0) {
  netView('none'); netSay('開房間中……'); initAudio(); try { await loadPeer(); } catch (e) { netView('pick'); return netSay(netErr({ type: 'network' })); }
  const code = String(1000 + Math.floor(Math.random() * 9000)), P = ROOM.peer = new window.Peer(ROOMID + code, peerOpt()); ROOM.side = 'host';
  P.on('open', () => { ROOM.code = code; $('netCode').textContent = code; netView('wait'); netSay('把房號告訴朋友，或直接傳連結給他。\n等他加入……'); });
  P.on('error', e => { if (ROOM.peer !== P) return; if (e.type === 'unavailable-id' && n < 5) { P.destroy(); return hostRoom(n + 1); } if (linked() || ROOM.conn) return; closeRoom(); netView('pick'); netSay(netErr(e)); });
  P.on('connection', c => { if (ROOM.conn || linked()) { c.on('open', () => { c.send('{"k":"full"}'); setTimeout(() => c.close(), 400); }); return; } c.on('open', () => { ROOM.conn = c; ROOM.tr = rtcTransport(c); ROOM.tr.onmsg = () => { }; netView('ready'); netSay('朋友加入了！\n難度、每節時間和球衣照你主畫面選的。'); buzz(30); }); });
}
async function joinRoom(code) {
  if (!/^\d{4}$/.test(code)) return netSay('房號是四個數字。'); netView('none'); netSay('加入中……'); initAudio(); if (matchMedia('(pointer:coarse)').matches && !isFull()) goFullscreen(false); try { await loadPeer(); } catch (e) { netView('pick'); return netSay(netErr({ type: 'network' })); }
  const P = ROOM.peer = new window.Peer(undefined, peerOpt()); ROOM.side = 'guest'; const fail = e => { if (ROOM.peer !== P || ROOM.conn) return; closeRoom(); netView('pick'); netSay(netErr(e)); }; P.on('error', fail);
  P.on('open', () => { const c = P.connect(ROOMID + code, { reliable: true, serialization: 'raw' }); setTimeout(() => fail({ type: 'timeout' }), 20000); c.on('open', () => { ROOM.conn = c; const T = ROOM.tr = rtcTransport(c); T.onmsg = m => { const o = typeof m === 'string' && JSON.parse(m); if (o.k === 'hi') { if (o.v !== linkVersion) return netSay('兩支手機的遊戲版本不一樣，都重新整理網頁再試。'); $('net').classList.remove('show'); linkGuest(T); guestMsg(m); } else if (o.k === 'full') { ROOM.conn = null; closeRoom(); netView('pick'); netSay('這個房間已經有兩個人了。'); } }; netSay('連上了！\n等朋友按「開始比賽」。'); buzz(30); }); });
}
$('netBtn').addEventListener('click', () => openNet()); $('netHost').addEventListener('click', () => hostRoom()); $('netJoin').addEventListener('click', () => joinRoom($('netIn').value.trim())); $('netIn').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') joinRoom($('netIn').value.trim()); });
$('netClose').addEventListener('click', () => { closeRoom(); $('net').classList.remove('show'); });
$('netShare').addEventListener('click', async () => { const url = location.origin + location.pathname + '?room=' + ROOM.code + (params.get('peer') ? '&peer=' + params.get('peer') : ''); try { if (navigator.share) await navigator.share({ title: '全場 5v5 籃球', text: '一起打籃球，房號 ' + ROOM.code, url }); else { await navigator.clipboard.writeText(url); netSay('連結複製好了，貼給朋友。\n等他加入……'); } } catch (e) { } });
$('netGo').addEventListener('click', () => { if (!READY || !ROOM.tr) return; if (matchMedia('(pointer:coarse)').matches && !isFull()) goFullscreen(false); $('net').classList.remove('show'); S.mode = 'game'; renderColorOpts(); whenIn(() => { applyTeamColors(); linkHost(ROOM.tr); newGame(); }); });
if (/^\d{4}$/.test(params.get('room') || '')) setTimeout(() => openNet(params.get('room')), 0);
// 太久沒收到對方的資料：先提示，再久就當作斷線
function linkWatch() { if (!linked()) return; const q = performance.now() - (LINK.heard || (LINK.heard = performance.now())); if (q > 9000) { linkEnd(LINK.host ? '朋友離線了，改由電腦操作他的球員' : '跟房主斷線了'); } else if (q > 1500 && !LINK.warned) { LINK.warned = true; say(LINK.host ? '朋友的網路有點卡……' : '網路有點卡，等房主的畫面……'); } else if (q < 400) LINK.warned = false; }
