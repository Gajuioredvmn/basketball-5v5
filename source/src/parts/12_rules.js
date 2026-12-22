
// ================= 違例 =================
const resetKeyT = () => { for (const p of players) { p.keyT = 0; p.dkeyT = 0; } };
function checkViolations(dt) {
  if (S.phase !== 'live' || S.poss < 0) { resetKeyT(); return; }
  const t = S.poss, s = S.attack[t];
  const h = ball.holder;
  const control = ball.state === 'held' || ball.state === 'pass';
  if (S.keyPoss !== t) { S.keyPoss = t; resetKeyT(); }
  if (h && h !== S.keyHolder) { S.keyHolder = h; if (h.team === t && inKey(h.pos.x, h.pos.z, s)) h.recvInKey = true; }
  if (!control) { resetKeyT(); return; }
  if (h && h.team === t) {
    if (inFront(t, h.pos.x)) S.fc = true;
    else if (S.fc && !airborne(h) && h.pos.x * s < -0.3) { violation('回場違例'); return; }
  }
  if (!S.fc) { S.bcT += dt; if (S.bcT > 8) { violation('8 秒違例'); return; } }
  if (!S.fc) { resetKeyT(); return; }
  for (const p of teams[t]) {
    if (inKey(p.pos.x, p.pos.z, s) && !(p === h && p.action)) {
      p.keyT += dt;
      if (p.keyT > 3) {
        // 裁判的寬容（照 NBA 實際吹法）：
        // 1. 沒拿球、正在往禁區外走（沒有得利）→ 先不吹（最多再給 1.5 秒走出去）
        // 2. 在禁區接到球、正在運球攻擊籃框或背打 → 不吹（出手前都算進攻動作）
        const bx = s * (HX - 2.9), awayV = p.pos.x * s > FT_X ? ((p.pos.x - bx) * p.vel.x + p.pos.z * p.vel.z) / Math.max(0.3, hyp(p.pos.x - bx, p.pos.z)) : 0;
        const leaving = p !== h && awayV > 0.8 && p.keyT < 4.5;
        const attacking = p === h && (p.post || p.mv || p.moveOn > 0 || p.queue || (hyp(p.vel.x, p.vel.z) > 0.8 && distB(p) < p.prevDistB) || p.keyT < 3.0 + (p.recvInKey ? 1.5 : 0));
        if (!leaving && !attacking) { S.v3 = (S.v3 || 0) + 1; violation(`3 秒違例 ${tag(p)}`); return; }
      }
      if (p === h) p.prevDistB = distB(p);
    } else { p.keyT = 0; p.recvInKey = false; }
  }
  // 5 秒背身運球：罰球線延伸線以下，背對或側對籃框運球超過 5 秒
  if (h && h.team === t && h.drib && !h.action && !airborne(h)) {
    const bx = basketX(t), toB = Math.atan2(bx - h.pos.x, -h.pos.z), off = Math.abs(Math.atan2(Math.sin(h.facing - toB), Math.cos(h.facing - toB)));
    if (h.pos.x * s > FT_X && (h.post || off > 1.2)) { h.backT = (h.backT || 0) + dt; if (h.backT > 5) { h.backT = 0; violation(`5 秒背身運球違例 ${tag(h)}`); return; } } else h.backT = 0;
  }
  for (const p of teams[1 - t]) {
    let guarding = false; for (const q of teams[t]) if (hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 1.7) { guarding = true; break; }
    if (inKey(p.pos.x, p.pos.z, s) && !guarding) {
      p.dkeyT += dt;
      if (p.dkeyT > 3) {
        S.d3 = (S.d3 || 0) + 1; sfx.whistle(); msg(`防守 3 秒 ${tag(p)}　技術犯規罰 1 球`);
        S.stats[p.team].pf++; p.dkeyT = 0;
        const shooter = teams[t].slice().sort((a, b) => b.ft - a.ft)[0];
        deadBall({ ft: true, shooter, n: 1, keep: true }, 1.3);
        S.keepAfterFT = { team: t, x: clamp((h || ball).pos.x, -12, 12) };
        return;
      }
    } else p.dkeyT = 0;
  }
}

// ================= 裁判、板凳、場邊人物 =================
// 非球員：同一套真人動作核心。走路用動作匹配，站著、坐著、拍手、手勢用真人片段循環
const staff = [], referee = makeStaff('rf', 0, -HZ - 0.6, 0);
function makeStaff(model, x, z, yaw, o = {}) { const p = { staff: true, model, team: o.team ?? -1, num: staff.length, A: null, pos: V3(x, 0, z), vel: V3(), facing: yaw, jy: 0, action: null, spd: 1, sta: 1, home: V3(x, 0, z), homeYaw: yaw, scale: 1, amb: null, ...o }; staff.push(p); return p; }
function attachStaff(p) { const c = CH[p.model]; if (!c || p.A) return; const t = p.team < 0 ? null : PALETTE[S.colors[p.team]], m = charMaterial(c, { pri: t ? t.color : p.pri || 0xffffff, trim: t ? t.trim : p.trim || 0xffffff }); p.A = new Actor(db, c, m, sets, 200 + p.num * 7); p.A.body.group.visible = false; scene.add(p.A.body.group); p.A.an.place(p.pos.x, p.pos.z, p.facing); }
// 播放循環片段（坐、站、鼓掌…）；name=null＝回到一般走動
function amb(p, name, o = {}) {
  const an = p.A.an; if (!name || !db.by[name]) { if (p.amb) { p.amb = null; if (an.act) an.endAct(); an.hipY = 0; } return; }
  if (p.amb !== name || !an.act) { const first = p.amb !== name, c = db.by[name], r = first && !o.from0 ? Math.floor(rand(0, Math.max(1, c.l * 0.7))) : o.start || 0; p.amb = name; an.play(name, { from: r, rate: (o.rate || 1) * rand(0.95, 1.05), key: null }); an.act.amb = true; }
  an.hipY = o.hipY || 0;
}
const SIG = { shoot: 'sgHand', reach: 'sgHand', loose: 'sgHand', block: 'sgBlock', charge: 'sgCharge', viol: 'sgTravel', out: 'sgNo', goal: 'sgThree' };
function updateReferee(dt) {
  const r = referee; if (!r.A) return; let tx, tz; const s = S.poss >= 0 ? S.attack[S.poss] : 1, bx = ball.pos.x;
  if (S.phase === 'tipoff' && !(S.tip && S.tip.tossed && S.timer > 1.2)) { tx = 0; tz = -0.95; } else if (S.phase === 'ft' && S.ft) { tx = S.attack[S.ft.team] * (HX - 1.2); tz = -HZ + 0.4; } else { tx = clamp(bx - s * 3.2, -12, 12); tz = -HZ + 0.15; if (S.fc && Math.abs(bx) > 6) { tx = s * (HX - 5.5); } }
  const sg = S.refSig; if (sg) { sg.t -= dt; if (sg.t <= 0) S.refSig = null; } const n = sg && SIG[sg.k]; if (n && db.by[n] && sg.t > 0.2) { if (!sg.done) { sg.done = true; amb(r, n, { from0: true }); } } else if (r.amb && !(r.A.an.act && sg)) amb(r, null);
  if (!r.amb) { const d = hyp(tx - r.pos.x, tz - r.pos.z), v = d > 6 ? 5.6 : d > 2 ? 3.4 : 1.5; walkTo(r, tx, tz, d < 1.0 && !(r.going && d > 0.3) ? 0 : v, dirTo(r, ball.pos.x, ball.pos.z)); r.going = d > 0.35 && (r.going || d > 1.0); r.A.setMode('free'); }
  r.A.look = ball.pos; stepActor(r, dt);
}
// 板凳球員：坐在椅子上看球；換人時走過去坐下；好球時站起來歡呼
const SEAT_H = 0.46;
function updateBench(dt) {
  S.benchT = (S.benchT || 0) + 1; for (let t = 0; t < 2; t++) roster[t].forEach((p, i) => {
    if (p.onCourt || p.hidden || !p.A) return; p.cheerT = (p.cheerT || 0) - dt; if (p.chair < 0) { const c = benchSeat(p); if (!p.walkTo) setPos(p, c.x, c.z, 0); }
    if (S.phase === 'timeout') { const c = (t === 0 ? -1 : 1) * 6.4, a = i / 5 * Math.PI * 2 + 0.6; amb(p, null); walkTo(p, c + Math.cos(a) * 1.75, -(HZ + 0.7) + Math.sin(a) * 1.05, 2.2, Math.atan2(c - p.pos.x, -(HZ + 0.7) - p.pos.z)); p.A.look = null; p.seated = 0; p.walkTo = CHAIRS(t)[p.chair]; stepActor(p, dt); return; }
    if (p.walkTo) { const d = hyp(p.walkTo.x - p.pos.x, p.walkTo.z - p.pos.z); if (d > 0.3) { amb(p, null); walkTo(p, p.walkTo.x, p.walkTo.z, 1.9, 0, true); p.A.look = null; stepActor(p, dt); return; } p.walkTo = null; }
    if (p.cheerT > 0 && p.cheerT < 2.3) { amb(p, CHEER[p.num % CHEER.length]); p.A.look = ball.pos; stepActor(p, dt); return; }
    const c = CHAIRS(t)[p.chair], nm = SITS[(p.num + i) % SITS.length], q = db.by[nm]; if (!q) return; if (!String(p.amb).startsWith('sit')) { setPos(p, c.x, c.z + 0.05, 0); p.A.an.fresh = true; } amb(p, nm, { rate: 0.8, hipY: SEAT_H + 0.1 - q.sit * p.A.k }); p.A.look = ball.pos;
    if ((S.benchT + i + t * 5) % 2 === 0) stepActor(p, dt * 2);
  });
}
const SITS = ['sit1', 'sit2', 'sit1', 'sitClap'], CHEER = ['upCheer', 'upClap', 'sitFist'];
