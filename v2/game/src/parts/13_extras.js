
// ================= 重播 =================
// 直接錄下每個人的骨架矩陣（每秒 30 格），重播時兩格之間內插，慢動作也很順
const REC = { f: [], max: 170, acc: 0, who: '' }, RBN = 44 * 16;
function recordFrame(dt) {
  REC.acc += dt; if (REC.acc < 0.0333) return; const t = REC.acc; REC.acc = 0; const L = [...players, ...refs].filter(p => p.A && !p.hidden), who = L.map(p => p.model).join(); if (who !== REC.who) { REC.who = who; REC.f.length = 0; }
  const f = REC.f.length >= REC.max ? REC.f.shift() : { m: null }; if (!f.m || f.m.length !== L.length * RBN) f.m = new Float32Array(L.length * RBN); f.L = L; f.dt = t; L.forEach((p, i) => f.m.set(p.A.body.sk.data.subarray(0, RBN), i * RBN)); f.b = [ball.pos.x, ball.pos.y, ball.pos.z]; f.q = ballMesh.quaternion.toArray(); REC.f.push(f);
}
function startReplay() {
  const hl = S.highlight; S.highlight = null; if (REC.f.length < 45) return false; let acc = 0, i = REC.f.length - 1; const back = hl.kind === 'jump' ? 4.2 : 3.4; while (i > 0 && acc < back) acc += REC.f[i--].dt; const F = REC.f.slice(i); let T = 0; for (const f of F) { f.t = T; T += f.dt; }
  S.replay = { F, T, t: 0, side: hl.side, kind: hl.kind, who: hl.who, saved: ball.pos.clone(), cut: 0, cam: Math.random() < 0.5 ? 0 : 1 }; S.phase = 'replay'; { const k = hl.kind === 'dunk' ? 'rdunk' : hl.kind === 'layup' ? 'rlay' : hl.three ? 'r3' : null; if (k) talk(k, { pri: 5, ok: () => S.phase === 'replay', wait: 0.12, gap: 60 }); } for (const p of players) p.A.body._keep = p.A.body.sk.data.slice(0, RBN); for (const r of refs) if (r.A) r.A.body._keep = r.A.body.sk.data.slice(0, RBN); applyFrame(0); return true;
}
function applyFrame(t) { const R = S.replay, F = R.F; let i = 0; while (i < F.length - 2 && F[i + 1].t <= t) i++; const a = F[i], b = F[i + 1], u = clamp((t - a.t) / Math.max(1e-3, b.t - a.t), 0, 1); a.L.forEach((p, k) => { const D_ = p.A.body.sk.data, o = k * RBN, A = a.m, B = b.m; for (let j = 0; j < RBN; j++) D_[j] = A[o + j] + (B[o + j] - A[o + j]) * u; p.A.body.sk.boneTexture.needsUpdate = true; }); ball.pos.set(lerp(a.b[0], b.b[0], u), lerp(a.b[1], b.b[1], u), lerp(a.b[2], b.b[2], u)); ballMesh.quaternion.fromArray(a.q); }
function updateReplay(dt) { const R = S.replay, slow = R.t > R.T - 2.3 && R.t < R.T - 0.4 ? 0.36 : 0.8; R.t += dt * slow; applyFrame(Math.min(R.t, R.T)); if (R.t >= R.T) finishReplay(); }
function finishReplay() { const R = S.replay; S.replay = null; ball.pos.copy(R.saved); for (const p of [...players, ...refs]) if (p.A && p.A.body._keep) { p.A.body.sk.data.set(p.A.body._keep); p.A.body.sk.boneTexture.needsUpdate = true; } S.phase = 'dead'; S.timer = 0.01; S.afterReplay = true; CAM.cut = true; }
function skipCinematic() { if (S.phase === 'replay') finishReplay(); else if (S.phase === 'intro') S.introT = 99; }

// ================= 賽前介紹 =================
function startIntro() {
  S.phase = 'intro'; S.introT = 0; S.introCard = S.introB = false; ball.pos.set(0, -5, 0);
  const card = t => `<div class="lu c${t}"><h3>${TEAM_INFO[t].name}　先發</h3>` + teams[t].map(p => `<div><b>${p.num}</b><span>${p.name}</span><small>${POS_NAMES[p.role]}　${p.hcm} cm</small><em>${p.arch}</em></div>`).join('') + '</div>'; $('introCard').innerHTML = card(0) + '<div class="vs">VS</div>' + card(1);
  for (let t = 0; t < 2; t++) teams[t].forEach((p, i) => { setPos(p, (t ? 1 : -1) * (1.3 + i * 0.95), 1.6 + Math.abs(i - 2) * 0.16, t ? -0.18 : 0.18); p.intro = ['', 'hip', 'arms', '', 'arms'][(i + t * 2) % 5]; });
  pbpReset(); booth(); if (!talk('pre', { pri: 6, ok: () => S.phase === 'intro', gap: 60, wait: 0.3 })) cast(['open'], { pri: 6, ttl: 3, then: [SIDE(['kh.0'], 1, { who: 0, pri: 6, ttl: 2, then: [SIDE(['kh.1'], 1, { who: 1, pri: 6, ttl: 2 })] })] });
}
// 站定亮相：自然站姿、手插腰、雙手抱胸
function posed(p, dt, yaw) { const an = p.A.an; if (p.intro === 'hip') amb(p, 'hip'); else { amb(p, null); steer(p, 0, 0, yaw); p.A.setMode('free'); if (p.intro === 'arms' && !an.ov) an.overlay('sit2', { from: 24, to: 70, loop: true, inT: 0.25, bones: 13, arms: true }); } p.A.look = camera.position; stepActor(p, dt); }
// 什麼時候切到轉播台：開場聊天、暫停中段、節間一開始
function boothTime() { if (!VO.side.length || AUTO) return false; const p = S.phase, t = TK.d; if (p === 'intro') return S.introB; if (p === 'timeout') return S.showT > 2.4 && S.showT <= 2.4 + S.showB; if (p === 'break') return !!(S.brkT > 0 && t); return false; }
function updateIntro(dt) {
  for (const p of players) posed(p, dt, p.team ? -0.18 : 0.18); const chat = TK.d && TK.d.ctx === 'pre' && (TK.i < TK.d.t.length || (TK.d.t[TK.i - 1][0] !== 'A' && CA.t < TK.end)) && S.introT < 90; if (S.introT > 4.6 && S.introT < 5 && chat && VO.side.length) S.introB = true; if (S.introB && !chat) { S.introB = false; S.introT = 5.01; } if (!S.introB) S.introT += dt; // 主播開場白配空拍 → 切到轉播台聊天 → 最後一句回到場上介紹先發
  if (S.introT > 5.2 && !S.introCard) { S.introCard = true; $('intro').classList.add('show'); } if (S.introT > 9.5) { S.introB = false; $('intro').classList.remove('show'); for (const p of players) { amb(p, null); p.A.an.ov = null; } startTipoff(); CAM.cut = true; } }
// 節間：先看轉播台聊幾秒，再出現數據；點一下畫面直接看數據
function showBreak() { S.brkT = 0; $('brk').classList.add('show'); }
function updateBreak(dt) { if (S.brkT > 0 && (S.brkT -= dt) <= 0) showBreak(); }
addEventListener('pointerdown', () => { if (S.phase === 'break' && S.brkT > 0) showBreak(); }, true);
