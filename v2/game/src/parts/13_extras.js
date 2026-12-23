
// ================= 重播 =================
// 直接錄下每個人的骨架矩陣（每秒 30 格），重播時兩格之間內插，慢動作也很順
const REC = { f: [], max: 170, acc: 0, who: '' }, RBN = 44 * 16;
function recordFrame(dt) {
  if (!(dt > 0)) return; REC.acc += dt; if (REC.acc < 0.0333) return; const t = REC.acc; REC.acc = 0; const L = [...players, ...refs].filter(p => p.A && !p.hidden), who = L.map(p => p.model).join(); if (who !== REC.who) { REC.who = who; REC.f.length = 0; }
  const f = REC.f.length >= REC.max ? REC.f.shift() : { m: null }; if (!f.m || f.m.length !== L.length * RBN) f.m = new Float32Array(L.length * RBN); f.L = L; f.dt = t; if (!f.e || f.e.length !== L.length * 24) f.e = new Float32Array(L.length * 24); L.forEach((p, i) => { const E = p.face && p.face.E; if (E) for (let k = 0; k < 6; k++) { const o = i * 24 + k * 4, q = E[k]; f.e[o] = q.x; f.e[o + 1] = q.y; f.e[o + 2] = q.z; f.e[o + 3] = q.w; } }); L.forEach((p, i) => f.m.set(p.A.body.sk.data.subarray(0, RBN), i * RBN)); f.b = [ball.pos.x, ball.pos.y, ball.pos.z]; f.q = ballMesh.quaternion.toArray(); REC.f.push(f);
}
function startReplay() {
  const hl = S.highlight; S.highlight = null; if (REC.f.length < 45) return false; let acc = 0, i = REC.f.length - 1; const back = hl.kind === 'jump' ? 4.2 : 3.4; while (i > 0 && acc < back) acc += REC.f[i--].dt; const F = REC.f.slice(i); let T = 0; for (const f of F) { f.t = T; T += f.dt; }
  S.replay = { F, T, t: 0, side: hl.side, kind: hl.kind, who: hl.who, saved: ball.pos.clone(), cut: 0, cam: Math.random() < 0.5 ? 0 : 1 }; S.phase = 'replay'; { const k = hl.kind === 'dunk' ? 'rdunk' : hl.kind === 'layup' ? 'rlay' : hl.three ? 'r3' : null; if (k) talk(k, { pri: 5, ok: () => S.phase === 'replay', wait: 0.12, gap: 60 }); } for (const p of players) p.A.body._keep = p.A.body.sk.data.slice(0, RBN); for (const r of refs) if (r.A) r.A.body._keep = r.A.body.sk.data.slice(0, RBN); applyFrame(0); return true;
}
function applyFrame(t) { const R = S.replay, F = R.F; let i = 0; while (i < F.length - 2 && F[i + 1].t <= t) i++; const a = F[i], b = F[i + 1], u = clamp((t - a.t) / Math.max(1e-3, b.t - a.t), 0, 1); a.L.forEach((p, k) => { const D_ = p.A.body.sk.data, o = k * RBN, A = a.m, B = b.m; for (let j = 0; j < RBN; j++) D_[j] = A[o + j] + (B[o + j] - A[o + j]) * u; p.A.body.sk.boneTexture.needsUpdate = true; const E = p.face && p.face.E; if (E && a.e) for (let q = 0; q < 6; q++) { const o2 = k * 24 + q * 4; E[q].set(lerp(a.e[o2], b.e[o2], u), lerp(a.e[o2 + 1], b.e[o2 + 1], u), lerp(a.e[o2 + 2], b.e[o2 + 2], u), q === 5 ? 1 : lerp(a.e[o2 + 3], b.e[o2 + 3], u)); } }); ball.pos.set(lerp(a.b[0], b.b[0], u), lerp(a.b[1], b.b[1], u), lerp(a.b[2], b.b[2], u)); ballMesh.quaternion.fromArray(a.q); }
function updateReplay(dt) { const R = S.replay, slow = R.t > R.T - 2.3 && R.t < R.T - 0.4 ? 0.36 : 0.8; R.t += dt * slow; applyFrame(Math.min(R.t, R.T)); if (R.t >= R.T) finishReplay(); }
function finishReplay() { const R = S.replay; S.replay = null; ball.pos.copy(R.saved); for (const p of [...players, ...refs]) if (p.A && p.A.body._keep) { p.A.body.sk.data.set(p.A.body._keep); p.A.body.sk.boneTexture.needsUpdate = true; } S.phase = 'dead'; S.timer = 0.01; S.afterReplay = true; CAM.cut = true; }
function skipCinematic() { if (S.phase === 'replay') finishReplay(); else if (S.phase === 'intro') S.introT = 99; }

// ================= 賽前介紹 =================
const IN = { t0: 5.15, per: 0.98 }, introWho = k => k < 5 ? teams[0][4 - k] : teams[1][k - 5];
function startIntro() {
  S.phase = 'intro'; S.introT = 0; S.introCard = S.introB = false; ball.pos.set(0, -5, 0);
  $('introCard').innerHTML = '';
  for (let t = 0; t < 2; t++) teams[t].forEach((p, i) => { setPos(p, (t ? 1 : -1) * (1.3 + i * 0.95), 1.6, 0); p.intro = 'ui'; p.amb = null; });
  pbpReset(); booth(); if (!talk('pre', { pri: 6, ok: () => S.phase === 'intro', gap: 60, wait: 0.3 })) cast(['open'], { pri: 6, ttl: 3, then: [SIDE(['kh.0'], 1, { who: 0, pri: 6, ttl: 2, then: [SIDE(['kh.1'], 1, { who: 1, pri: 6, ttl: 2 })] })] });
}
// 站定亮相：20 個人各有自己的站姿（ui＋背號），有的手上拿球；表情是自己的招牌表情
const uiName = p => { const n = `ui${p.num + p.team * 100}`; return db.by[n] ? n : null; };
function posed(p, dt, yaw) {
  const A = p.A, an = A.an, n = uiName(p); if (!n) { amb(p, null); steer(p, 0, 0, yaw); A.setMode('free'); A.look = camera.position; stepActor(p, dt); return; }
  const c = db.by[n], o = { hl: 0.15, tgt: { x: p.pos.x, z: p.pos.z, yaw } }; let first = false; if (p.amb !== n) { first = true; if (A.bl.on) A.drop(); seq(p, n, { ...o, start: Math.floor(rand(0, c.l * 0.8)) }); an.fresh = true; if (c.b != null) A.take(p.pos.x, 1.2, p.pos.z, 'act'); } else if (!ambOn(p)) seq(p, n, o);
  A.look = c.j && c.j.lk === 2 ? _uiB.set(A.bl.x, A.bl.y, A.bl.z) : camera.position; stepActor(p, dt); if (first) A.bl.ox = A.bl.oy = A.bl.oz = 0; turnTo(p, yaw, dt);
}
const _uiB = V3(), UIB = []; function unpose() { for (const p of players) if (p.A) { if (p.A.bl.on) p.A.drop(); amb(p, null); p.A.an.ov = null; p.intro = null; } }
// 亮相時手上的球（跟比賽用球同一顆模型）
function uiBalls() { let n = 0; if (S.phase === 'title' || S.phase === 'intro' && !S.introB) for (const p of players) if (p.A && p.A.bl.on && p.A.body.group.visible) { const m = UIB[n] || (UIB[n] = (() => { const q = new THREE.Mesh(ballMesh.geometry, ballMesh.material); q.castShadow = true; q.layers.enable(1); scene.add(q); return q; })()), b = p.A.bl; m.visible = true; m.position.set(b.x, b.y, b.z); if (p.num === 11 && p.team === 0) m.rotation.set(0, performance.now() * 0.014, 0.35); else m.rotation.set(0.5, p.num, 0.3); n++; } for (let i = n; i < UIB.length; i++) UIB[i].visible = false; }
// 什麼時候切到轉播台：開場聊天、暫停中段、節間一開始
function boothTime() { if (!VO.side.length || AUTO || crew.some(p => !p.dressed)) return false; const p = S.phase, t = TK.d; if (p === 'intro') return S.introB; if (p === 'timeout') return S.showT > 2.4 && S.showT <= 2.4 + S.showB; if (p === 'break') return !!(S.brkT > 0 && t); return false; }
function updateIntro(dt) {
  for (const p of players) posed(p, dt, 0); const chat = TK.d && TK.d.ctx === 'pre' && (TK.i < TK.d.t.length || (TK.d.t[TK.i - 1][0] !== 'A' && CA.t < TK.end)) && S.introT < 90; if (S.introT > 4.6 && S.introT < 5 && chat && VO.side.length) S.introB = true; if (S.introB && !chat) { S.introB = false; S.introT = 5.01; } if (!S.introB) S.introT += dt; // 主播開場白配空拍 → 切到轉播台聊天 → 最後一句回到場上介紹先發
  // 先發介紹：鏡頭從左到右一個一個帶過去，帶到誰就換誰的名字，那個人也會換上自己的招牌表情
  const k = S.introB || S.introT < IN.t0 ? -1 : Math.floor((S.introT - IN.t0) / IN.per + 0.12); if (k !== S.introCard && k >= 0 && k < 10) { S.introCard = k; const p = introWho(k); $('introCard').innerHTML = `<div class="lu one c${p.team}" key="${k}"><b>${p.num}</b><p><span>${p.name}</span><small>${TEAM_INFO[p.team].name}　${POS_NAMES[p.role]}　${p.hcm} cm　${p.arch}</small></p></div>`; $('intro').classList.add('show'); if (p.fc) emo(p, p.fc[1], IN.per + 0.9, 4); } if (S.introT > IN.t0 + IN.per * 10 + 0.35) { S.introB = false; $('intro').classList.remove('show'); unpose(); startTipoff(); CAM.cut = true; } }
// 節間：先看轉播台聊幾秒，再出現數據；點一下畫面直接看數據
function showBreak() { S.brkT = 0; $('brk').classList.add('show'); }
function updateBreak(dt) { if (S.brkT > 0 && (S.brkT -= dt) <= 0) showBreak(); }
addEventListener('pointerdown', () => { if (S.phase === 'break' && S.brkT > 0) showBreak(); }, true);
