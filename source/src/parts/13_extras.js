
// ================= 啦啦隊、吉祥物、教練 =================
const dancers = [], coaches = []; let mascot = null;
for (let i = 0; i < 6; i++) { const s = i < 3 ? -1 : 1, k = i % 3, row = i % 2, col = Math.floor(i / 2); const d = makeStaff(i % 2 ? 'ch2' : 'ch1', s * (HX + 1.35 + (k === 1 ? 0.25 : 0)), -2.9 - k * 1.25, s > 0 ? -1.15 : 1.15, { team: 0, kind: 'dancer' }); d.spot = V3((col - 1) * 2.6 + (row ? 1.3 : 0) - 0.65, 0, row ? -1.1 : 1.0); dancers.push(d); }
mascot = makeStaff('ms', HX + 1.7, 3.4, -1.9, { team: 0, kind: 'mascot' }); mascot.spot = V3(0, 0, 3.4);
for (const t of [0, 1]) coaches.push(makeStaff(t ? 'co2' : 'co1', (t ? 1 : -1) * 3.3, -(HZ + 1.15), 0, { kind: 'coach', side: t }));
let danceNo = 0; const DANCE = ['dn1', 'dn6', 'dn2', 'dn3'], COACH = ['id2', 'talk2', 'id3', 'hip', 'talk3', 'id1', 'chat', 'angry'];
const extras = {
  cheerT: 0, cheer(big) { this.cheerT = big ? 3.2 : 1.6; if (big && mascot.A && !mascot.amb2) mascot.big = Math.random() < 0.5 ? 'flip' : 'cheer1'; },
  update(dt, show) {
    this.cheerT -= dt; if (show && !this.was) { danceNo = (danceNo + 1) % DANCE.length; this.showT = 0; } this.was = show; this.showT = (this.showT || 0) + dt; this.n = (this.n || 0) + 1;
    const inPlace = dancers.every(d => !d.A || hyp(d.pos.x - d.spot.x, d.pos.z - d.spot.z) < 0.5) || this.showT > 7; if (!show) this.go = false; else if (inPlace && !this.go) { this.go = true; for (const d of dancers) d.amb = null; }
    dancers.forEach((d, i) => { if (!d.A || d.hidden) return; const tg = show ? d.spot : d.home, far = hyp(d.pos.x - tg.x, d.pos.z - tg.z);
      if (show && this.go) amb(d, DANCE[danceNo], { from0: true }); else if (far > (d.amb ? 1.6 : 0.3)) { amb(d, null); walkTo(d, tg.x, tg.z, far > 3 ? 4.0 : 1.7, show ? 0 : d.homeYaw, true); d.A.setMode('free'); } else if (this.cheerT > 0) amb(d, i % 2 ? 'cheer2' : 'jazz'); else { if (!d.amb || d.amb === 'cheer2' || d.amb === 'jazz' || d.amb.startsWith('dn')) { d.A.an.goal.yaw = d.homeYaw; } amb(d, i % 3 === 1 ? 'id3' : 'sway'); }
      d.A.look = d.amb && d.amb.startsWith('dn') ? null : ball.pos; if ((this.n + i) % 2 === 0) { stepActor(d, dt * 2); if (d.amb && !show && far < 0.5) turnTo(d, d.homeYaw, dt * 2); if (d.amb && show) turnTo(d, 0, dt); } });
    const m = mascot; if (m.A && !m.hidden) { const tg = show ? m.spot : m.home, far = hyp(m.pos.x - tg.x, m.pos.z - tg.z); m.wT = (m.wT || 0) - dt;
      if (far > (m.amb ? 1.6 : 0.3)) { amb(m, null); walkTo(m, tg.x, tg.z, far > 3 ? 3.2 : 1.5, show ? 0 : m.homeYaw, true); m.A.setMode('free'); m.big = null; } else if (m.big) { amb(m, m.big, { from0: true }); if (m.A.an.act && m.A.an.f > m.A.an.act.to - 2) m.big = null; } else { if (m.wT < 0) { m.wT = rand(5, 9); m.cur = show ? pick(['fun', 'cheer4', 'flip', 'flex']) : pick(['wave', 'id1', 'cheer5', 'id2', 'fun']); m.new = true; } amb(m, m.cur || 'wave', { from0: true }); }
      m.A.look = ball.pos; stepActor(m, dt); if (m.amb && far < 1.5) turnTo(m, show ? 0 : m.homeYaw, dt); }
    coaches.forEach((c, i) => { if (!c.A || c.hidden) return; c.wT = (c.wT ?? rand(2, 6)) - dt; const s = i ? 1 : -1; if (S.phase === 'timeout') { amb(c, null); const hx = s * 6.4; walkTo(c, hx, -(HZ + 0.6), 1.8, 0, true); if (hyp(c.pos.x - hx, c.pos.z + HZ + 0.6) < 0.4) { amb(c, 'talk1'); } c.wT = 1; } else { if (c.wT < 0) { c.wT = rand(5, 11); if (Math.random() < 0.45) { c.tx = s * rand(2.9, 6.6); c.cur = null; } else c.cur = pick(COACH); }
        const tx = c.tx ?? c.home.x, far = hyp(c.pos.x - tx, c.pos.z - c.home.z); if (!c.cur && far > 0.3) { amb(c, null); walkTo(c, tx, c.home.z, 1.25, 0, true); } else amb(c, c.cur || 'id2'); }
      c.A.look = S.phase === 'timeout' ? null : ball.pos; c.A.setMode('free'); if ((this.n + i) % 2 === 0) { stepActor(c, dt * 2); if (c.amb) turnTo(c, 0, dt * 2); } });
  } };
function turnTo(p, yaw, dt) { const a = p.A.an.root, e = wrap(yaw - a.yaw); if (Math.abs(e) > 0.02) a.yaw = wrap(a.yaw + clamp(e, -1.2 * dt, 1.2 * dt)); }

// ================= 重播 =================
// 直接錄下每個人的骨架矩陣（每秒 30 格），重播時兩格之間內插，慢動作也很順
const REC = { f: [], max: 170, acc: 0, who: '' }, RBN = 44 * 16;
function recordFrame(dt) {
  REC.acc += dt; if (REC.acc < 0.0333) return; const t = REC.acc; REC.acc = 0; const L = [...players, referee].filter(p => p.A && !p.hidden), who = L.map(p => p.model).join(); if (who !== REC.who) { REC.who = who; REC.f.length = 0; }
  const f = REC.f.length >= REC.max ? REC.f.shift() : { m: null }; if (!f.m || f.m.length !== L.length * RBN) f.m = new Float32Array(L.length * RBN); f.L = L; f.dt = t; L.forEach((p, i) => f.m.set(p.A.body.sk.data.subarray(0, RBN), i * RBN)); f.b = [ball.pos.x, ball.pos.y, ball.pos.z]; f.q = ballMesh.quaternion.toArray(); REC.f.push(f);
}
function startReplay() {
  const hl = S.highlight; S.highlight = null; if (REC.f.length < 45) return false; let acc = 0, i = REC.f.length - 1; const back = hl.kind === 'jump' ? 4.2 : 3.4; while (i > 0 && acc < back) acc += REC.f[i--].dt; const F = REC.f.slice(i); let T = 0; for (const f of F) { f.t = T; T += f.dt; }
  S.replay = { F, T, t: 0, side: hl.side, kind: hl.kind, who: hl.who, saved: ball.pos.clone(), cut: 0, cam: Math.random() < 0.5 ? 0 : 1 }; S.phase = 'replay'; for (const p of players) p.A.body._keep = p.A.body.sk.data.slice(0, RBN); referee.A && (referee.A.body._keep = referee.A.body.sk.data.slice(0, RBN)); applyFrame(0); return true;
}
function applyFrame(t) { const R = S.replay, F = R.F; let i = 0; while (i < F.length - 2 && F[i + 1].t <= t) i++; const a = F[i], b = F[i + 1], u = clamp((t - a.t) / Math.max(1e-3, b.t - a.t), 0, 1); a.L.forEach((p, k) => { const D_ = p.A.body.sk.data, o = k * RBN, A = a.m, B = b.m; for (let j = 0; j < RBN; j++) D_[j] = A[o + j] + (B[o + j] - A[o + j]) * u; p.A.body.sk.boneTexture.needsUpdate = true; }); ball.pos.set(lerp(a.b[0], b.b[0], u), lerp(a.b[1], b.b[1], u), lerp(a.b[2], b.b[2], u)); ballMesh.quaternion.fromArray(a.q); }
function updateReplay(dt) { const R = S.replay, slow = R.t > R.T - 2.3 && R.t < R.T - 0.4 ? 0.36 : 0.8; R.t += dt * slow; applyFrame(Math.min(R.t, R.T)); if (R.t >= R.T) finishReplay(); }
function finishReplay() { const R = S.replay; S.replay = null; ball.pos.copy(R.saved); for (const p of [...players, referee]) if (p.A && p.A.body._keep) { p.A.body.sk.data.set(p.A.body._keep); p.A.body.sk.boneTexture.needsUpdate = true; } S.phase = 'dead'; S.timer = 0.01; S.afterReplay = true; CAM.cut = true; }
function skipCinematic() { if (S.phase === 'replay') finishReplay(); else if (S.phase === 'intro') S.introT = 99; }

// ================= 賽前介紹 =================
function startIntro() {
  S.phase = 'intro'; S.introT = 0; S.introCard = false; ball.pos.set(0, -5, 0);
  const card = t => `<div class="lu c${t}"><h3>${TEAM_INFO[t].name}　先發</h3>` + teams[t].map(p => `<div><b>${p.num}</b><span>${p.name}</span><small>${POS_NAMES[p.role]}　${p.hcm} cm</small><em>${p.arch}</em></div>`).join('') + '</div>'; $('introCard').innerHTML = card(0) + '<div class="vs">VS</div>' + card(1);
  for (let t = 0; t < 2; t++) teams[t].forEach((p, i) => { setPos(p, (t ? 1 : -1) * (1.3 + i * 0.95), 1.6 + Math.abs(i - 2) * 0.16, t ? -0.18 : 0.18); p.intro = ['', 'hip', 'arms', '', 'arms'][(i + t * 2) % 5]; });
  say('歡迎來到現場，台北對高雄，雙方先發球員就位', 2);
}
// 站定亮相：自然站姿、手插腰、雙手抱胸
function posed(p, dt, yaw) { const an = p.A.an; if (p.intro === 'hip') amb(p, 'hip'); else { amb(p, null); steer(p, 0, 0, yaw); p.A.setMode('free'); if (p.intro === 'arms' && !an.ov) an.overlay('sit2', { from: 24, to: 70, loop: true, inT: 0.25, bones: 13, arms: true }); } p.A.look = camera.position; stepActor(p, dt); }
function updateIntro(dt) { S.introT += dt; for (const p of players) posed(p, dt, p.team ? -0.18 : 0.18); if (S.introT > 5.2 && !S.introCard) { S.introCard = true; $('intro').classList.add('show'); } if (S.introT > 9.5) { $('intro').classList.remove('show'); for (const p of players) { amb(p, null); p.A.an.ov = null; } startTipoff(); CAM.cut = true; } }
