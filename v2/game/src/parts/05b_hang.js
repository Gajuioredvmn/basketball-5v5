// ================= 抓框 =================
// 手指真的扣住籃框，身體像鐘擺一樣盪出去再盪回來。每個人、每種衝進來的速度，盪的樣子都不一樣
// T 吊幾秒、sw 身體往前盪幾度、fl／kn 大腿抬起／膝蓋彎幾度、ab 兩腿張開、pull 手臂伸直的程度（越小把自己拉得越高）、sp 脊椎往前捲、aa 盪到最高時手臂偏幾度、as 兩腿不對稱、tw／ro 單手時身體轉向、側傾
const HANG = {
  swing2: { two: 1, T: 1.16, sw: 60, fl: 50, kn: 72, ab: 7, pull: 0.82, sp: 5, aa: -6, as: 0.16 },      // 雙手抓框，整個人盪到快要水平
  pull2: { two: 1, T: 1.0, sw: 17, fl: 26, kn: 40, ab: 12, pull: 0.66, sp: 3, aa: -4, as: 0.10 },        // 手肘彎起來把自己往上拉，對著場內大吼
  tuck2: { two: 1, T: 1.08, sw: 30, fl: 98, kn: 104, ab: 11, pull: 0.88, sp: 12, aa: -2, as: 0.06 },      // 膝蓋收到胸前
  dangle2: { two: 1, T: 0.95, sw: 26, fl: 10, kn: 30, ab: 6, pull: 0.99, sp: -6, aa: 3, as: 0.5 },        // 手臂拉直、身體拉成一張弓
  wide1: { two: 0, T: 1.05, sw: 40, fl: 62, kn: 68, ab: 40, pull: 0.97, sp: 6, aa: 2, as: 0.14, tw: 34, ro: 16 },   // 單手吊著、兩腿大大張開
  swing1: { two: 0, T: 0.95, sw: 36, fl: 34, kn: 46, ab: 9, pull: 0.97, sp: 2, aa: 4, as: 0.7, tw: 26, ro: 11 },    // 單手順勢盪過去，一腳前一腳後
  twist1: { two: 0, T: 1.0, sw: 22, fl: 24, kn: 58, ab: 16, pull: 0.93, sp: 0, aa: 0, as: -0.5, tw: 70, ro: 9 },    // 單手吊著轉過身來面向場內
  quick1: { two: 0, T: 0.46, sw: 20, fl: 24, kn: 40, ab: 8, pull: 0.98, sp: 0, aa: 3, as: 0.4, tw: 12, ro: 7 },
  quick2: { two: 1, T: 0.5, sw: 18, fl: 22, kn: 40, ab: 8, pull: 0.95, sp: 0, aa: 0, as: 0.2 } };
const HANGSIG = { 7: ['swing1', 'twist1'], 23: ['swing2', 'dangle2'], 34: ['pull2', 'wide1'], 15: ['tuck2', 'swing1'], 20: ['dangle2', 'swing1'], 42: ['pull2', 'twist1'], 109: ['swing2', 'swing1'], 121: ['dangle2', 'wide1'], 133: ['pull2', 'swing1'], 114: ['tuck2', 'twist1'], 125: ['dangle2', 'swing1'], 150: ['swing2', 'wide1'] };
const kfv = (k, u) => { let i = 0; while (i < k.length - 2 && u > k[i + 1][0]) i++; const [a, x] = k[i], [b, y] = k[i + 1]; return x + (y - x) * smooth(a, b, u); };
// 同樣是關鍵點內插，但經過中間的點不會停一下（單調三次曲線）；m0＝一開始的速度
const kfm = (k, u, m0) => { const n = k.length; let i = 0; while (i < n - 2 && u > k[i + 1][0]) i++; const sl = j => (k[j + 1][1] - k[j][1]) / (k[j + 1][0] - k[j][0]), tg = j => { if (j === 0) return m0 ?? sl(0); if (j === n - 1) return 0; const a = sl(j - 1), b = sl(j); return a * b <= 0 ? 0 : 2 * a * b / (a + b); }, x0 = k[i][0], h = k[i + 1][0] - x0, t = clamp((u - x0) / h, 0, 1), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * k[i][1] + (t3 - 2 * t2 + t) * h * tg(i) + (-2 * t3 + 3 * t2) * k[i + 1][1] + (t3 - t2) * h * tg(i + 1); };
const _hq = new Float32Array(16), hx_ = (o, i, a) => qaxis(o, i, 1, 0, 0, a * D2R);
// 局部旋轉＝左右轉 y、前後傾 x、側傾 z（度）
function hrot(L, b, x, y = 0, z = 0) { qaxis(_hq, 0, 0, 1, 0, y * D2R); hx_(_hq, 4, x); qmul(_hq, 8, _hq, 0, _hq, 4); qaxis(_hq, 4, 0, 0, 1, z * D2R); qmul(L, b * 4, _hq, 8, _hq, 4); }
// 載入時先跑幾次「手抓到籃框」的計算。瀏覽器第一次執行那幾段程式要現場編譯，不先跑的話，整場第一次灌籃扣下去的
// 那一格會多花十幾毫秒，手機在最關鍵的瞬間頓一下。用一個不進場景的替身，不碰任何球員的狀態。
function warmRim() {
  const p = [...roster[0], ...roster[1]].find(p => p.A && CH[p.model]); if (!p) return;
  try {
    const c = CH[p.model], A = new Actor(db, c, charMaterial(c, { pri: 0xffffff, trim: 0xffffff }), sets, 0), P = A.body.P, x = BASKET_X;
    A.an.place(x - 0.6, 0, Math.PI / 2); A.setMode('free'); A.update(1 / 60); const from = Float32Array.from(P);
    for (let n = 0; n < 16; n++) {
      for (let i = 0; i < P.length; i++) P[i] = from[i] + (i % 3 === 1 ? 1.2 : 0);
      const held = n % 2 === 0, d = { rim: { x, z: 0 }, dir: { x: 1, z: 0 }, two: n % 4 > 1, hand: 1, t: held ? 0 : 0.02, T: 0.5, tilt: 0, grip: true, gripBall: { x: x - 0.2, y: RIM_H + 0.1, z: 0 }, g: held ? null : [-1, 0] };
      Object.assign(A.bl, { on: held, x: x - 0.25, y: RIM_H + 0.12, z: 0 }); A.fixU = 0.9; A.rim = d; for (const l of A.last) l[6] = 1; A.finishAtRim(d, null);
    }
    window.__warm = 1;
  } catch (e) { console.warn('warmRim', e); }
}
function startHang(p) {
  const A = p.A, an = A.an, d = p.dunk; if (!d || !an.act) return; const P = A.body.P, rim = d.rim, s = Math.sign(rim.x), vx = p.vel.x, vz = p.vel.z, sp = hyp(vx, vz); let gx = P[0] - rim.x, gz = P[2]; const gl = hyp(gx, gz); if (gl < 0.18) { gx = d.dir.x; gz = d.dir.z; } else { gx /= gl; gz /= gl; } if (gx * s > 0.12) { gx = 0.12 * s; gz = Math.sign(gz || 1) * Math.sqrt(1 - 0.0144); }
  if(d.rev){
    // Keep the trailing shoulder on its own side of the rim. Reversing
    // the facing direction must also reverse the two grip points.
    const a=Math.atan2(d.dir.z,d.dir.x)+(d.gripTurn||0);
    gx=Math.cos(a);gz=Math.sin(a);
    if(gx*s>0){gx=0;gz=Math.sign(gz||1)}
  }
  if (d.grip) {
    d.gripBall = ball.pos.clone();
    // The held-ball solve can only slide along the ball tangent. On
    // release, clear the rail immediately, before the first swing step.
    A.protectForearms(d, false, .012);
    if(d.load){
      // Carry the released pose into the first frames of the catch.
      // The actual contact can be a finger, not the centre of the pad.
      for(let h=0;h<2;h++){
        const arm=d.load.arms[h],k=h?13:9;
        arm.start=P.slice(k*3,k*3+3);
        arm.q=A.body.D.slice(4*k,4*k+4);
      }
    }
  }
  const oh = (d.hand ? BN.LHand : BN.RHand) * 3, near2 = hyp(P[oh] - rim.x, P[oh + 2]) < 0.55 && P[oh + 1] > RIM_H - 0.5, two0 = !!d.two, two = d.two || (!d.grip && near2 && Math.random() < 0.3 && !d.rev), under = players.some(q => q !== p && q.team !== p.team && hyp(q.pos.x - P[0], q.pos.z - P[2]) < 1.0), sg = HANGSIG[p.sid ?? p.uid], L0 = sg && !p.forceHang ? sg.filter(k => !!HANG[k].two === !!two) : []; let k = p.forceHang || (L0.length && Math.random() < 0.72 ? pick(L0) : pick(two ? (sp > 2.2 ? ['swing2', 'tuck2', 'dangle2'] : ['pull2', 'dangle2', 'tuck2']) : (sp > 1.8 ? ['wide1', 'swing1', 'swing1'] : ['twist1', 'swing1', 'wide1']))); if (!p.forceHang && (p.sta < 0.25 || Math.random() < 0.12) && S.mode !== 'dunk') k = two ? 'quick2' : 'quick1';
  if(d.brace || d.rev && !p.forceHang)k=two?'quick2':'quick1';
  const H = HANG[k], face = Math.sin(an.root.yaw) * -gx + Math.cos(an.root.yaw) * -gz, out = face < -0.15, fx = out ? gx : -gx, fz = out ? gz : -gz; // out＝背對籃框灌的，盪的方向是往外
  const pv = d.pv; Object.assign(d, { t: 0, T: d.brace ? .27 : H.T * rand(0.94, 1.08), H, hk: k, two: !!H.two, late: !two0 && H.two ? (d.hand ? 0 : 1) : -1, g: [gx, gz], F: [fx, fz], yaw: Math.atan2(fx, fz), from: [P[0], P[1], P[2]], v0: [vx, pv ? clamp(pv[1], -4.5, 0.3) : an.vy || -0.6, vz], amp: clamp(0.36 + sp * 0.22, 0.36, 1.18) * rand(0.94, 1.06), ph: Math.random() < 0.5 ? 1 : -1, ch: null, under });
  { // 扣下去那一刻肩膀在抓點後面（或前面）多少，就從那個角度開始盪，連往前衝的速度一起接上——以前一律從「人在後面 26 度」開始，肩膀已經衝到框下的人會被往回拉 30 公分再盪出去
    const ia = (d.hand ? BN.RArm : BN.LArm) * 3, iL = BN.LArm * 3, iR = BN.RArm * 3, sx = d.two ? (P[iL] + P[iR]) / 2 : P[ia], sz = d.two ? (P[iL + 2] + P[iR + 2]) / 2 : P[ia + 2], ln = (A.aA + A.aB) * 0.96 + 0.085 * A.k; rimPt(d, 0, _g0); const h0 = (sx - _g0.x - _g0.ux * 0.03) * fx + (sz - _g0.z - _g0.uz * 0.03) * fz; d.aa0 = Math.asin(clamp(h0 / ln, -0.64, 0.34)) / D2R; d.av0 = clamp((vx * fx + vz * fz) / ln / D2R, -60, 240); }
  p.action = 'hang'; p.actT = 0; an.act.hold = { f: 0, r: 0.02 }; an.pin = { x: P[0], y: P[1], z: P[2] }; an.over = { L: new Float32Array(88), w: 0, inT: 0.17, outT: 0.26 }; hangPose(p, 0); if (d.ch) d.ch.v.aa = d.av0; an.pinFn = b => { if (p.dunk === d && p.action === 'hang') return hangRoot(p, b); an.pinFn = null; an.pin = null; if (an.over) an.over.out = true; A.hands = null; A.hook = null; A.reach[0] = A.reach[1] = null; };   // 動作被打斷（換場、重新開始）就收掉
}
// 籃框上某個角度的位置（籃框被往下拉時跟著下沉）
function rimPt(d, a, o) { const s = Math.sign(d.rim.x), c = Math.cos(a), n = Math.sin(a), ux = d.g[0] * c - d.g[1] * n, uz = d.g[0] * n + d.g[1] * c, r = RIM_MID, h = stage && stage.hoops[s > 0 ? 1 : 0], k = d.tilt ?? (h && h.rk || 0), dist = BOARD_X - 0.02 - (d.rim.x + ux * r) * s; o.x = s * (BOARD_X - 0.02 - dist * Math.cos(k)); o.y = RIM_H - dist * Math.sin(k); o.z = uz * r; o.ux = ux; o.uz = uz; return o; }
const _g0 = {}, _g1 = {};
// 某一點離籃框鐵管表面多遠（籃框被拉下來的角度也算進去）：手指照這個距離彎，剛好勾住、不穿進鐵裡
function rimDist(d) { const s = Math.sign(d.rim.x), hx = BOARD_X - 0.02, R = RIM_MID; return (x, y, z) => { const h = stage && stage.hoops[s > 0 ? 1 : 0], k = d.tilt ?? (h && h.rk || 0), c = Math.cos(k), n = Math.sin(k), dx = hx - x * s, dy = y - RIM_H, D = dx * c - dy * n, N = dx * n + dy * c; return Math.hypot(Math.hypot(hx - D - d.rim.x * s, z) - R, N) - 0.0095; }; }
function hangPose(p, dt) {
  const d = p.dunk, H = d.H, an = p.A.an, L = an.over.L, u = d.t / d.T, sw = H.sw * d.amp, q = T => kfv(T, u);
  const tgt = { th: kfm([[0, 2], [0.15, sw * 0.46], [0.47, sw], [0.72, sw * 0.52], [1, -5]], u, sw * 3.3), fl: q([[0, -12], [0.13, -14], [0.42, H.fl], [0.66, H.fl * 0.82], [1, 12]]), kn: q([[0, 56], [0.13, 64], [0.42, H.kn], [0.70, H.kn * 0.9], [1, 24]]), ab: q([[0, 4], [0.12, 5], [0.42, H.ab], [0.74, H.ab * 0.85], [1, 7]]), aa: q([[0, d.aa0 ?? -26], [0.2, lerp(d.aa0 ?? -26, H.aa, 0.58)], [0.47, H.aa], [1, 0]]), ln: q([[0, 0.96], [0.2, 0.985], [0.44, H.pull], [0.74, H.pull * 0.45 + 0.54], [1, 0.99]]), sp: q([[0, -8], [0.16, -7], [0.45, H.sp], [1, -3]]), tw: q([[0, 0], [0.45, H.tw || 0], [1, (H.tw || 0) * 0.7]]), ro: q([[0, 0], [0.4, H.ro || 0], [1, (H.ro || 0) * 0.4]]) };
  let C = d.ch; if (!C) { C = d.ch = { v: {} }; for (const k in tgt) { C[k] = tgt[k]; C.v[k] = 0; } } if (dt > 0) for (const k in tgt) { const hl = k === 'fl' || k === 'kn' ? 0.085 : k === 'ab' ? 0.1 : 0.06, y = 1.3863 / hl, j0 = C[k] - tgt[k], j1 = C.v[k] + j0 * y, e = Math.exp(-y * dt); C[k] = e * (j0 + j1 * dt) + tgt[k]; C.v[k] = e * (C.v[k] - j1 * y * dt); }
  // 雙肩分擔下墜的負荷。骨盆先轉，胸廓反向，手上的兩個接觸點保持不動。
  const load=smooth(.065,.26,d.t)*(1-smooth(.76,1,u));
  const shift=load*d.ph*Math.sin((u-.16)*Math.PI*2);
  const hs = d.hand ? -1 : 1, tw = d.two ? 6*shift : -C.tw * hs, ro = d.two ? 3.5*shift : C.ro * hs, yaw = an.root.yaw / D2R + tw * 0.65, as = H.as * d.ph, sh = Math.sin(d.t * 8.2 + d.ph) * 2.2 * Math.min(1, d.t * 5);
  hrot(L, BN.Hips, -C.th, yaw, ro); hrot(L, BN.Spine, C.sp * 0.9, tw * 0.10, -ro * 0.2); hrot(L, BN.Chest, C.sp, tw * 0.12, -ro * 0.25); hrot(L, BN.UpperChest, C.sp * 0.8, tw * 0.13, -ro * 0.3); hrot(L, BN.Neck, C.th * 0.22 + 4, 0, -ro * 0.2); hrot(L, BN.Head, C.th * 0.26 + 4, 0, -ro * 0.2);
  for (let h = 0; h < 2; h++) { const g = h ? -1 : 1, a = 1 + as * g, iu = h ? BN.RUpLeg : BN.LUpLeg; hrot(L, iu, -(C.fl * (C.fl > 0 ? a : 1 + as * g * 0.5)) + sh * g, C.ab * 0.55 * g, C.ab * g); hrot(L, iu + 1, Math.max(6, C.kn * (1 - as * g * 0.35)), 0, 0); hrot(L, iu + 2, 30 - C.kn * 0.08 + sh * g * 0.6, 0, -C.ab * 0.15 * g); hrot(L, iu + 3, 6, 0, 0); const ia = h ? BN.RArm : BN.LArm; const active=d.two || h===d.hand;
    const lift=active ? 20+6*smooth(.06,.225,d.t)-3.5*load*(1-C.ln)*3-2*shift*g : 4;
    hrot(L, ia - 1, 0, 0, lift*g); hrot(L, ia, 0, -12 * g, (d.two || h === d.hand ? 66 : -52) * g); hrot(L, ia + 1, 0, -(d.two || h === d.hand ? 14 : 34) * g, 0); hrot(L, ia + 2, 0, 0, 0); }
}
// 由抓住的那隻手（或兩手中間）反推骨盆位置：肩膀吊在籃框下面
function hangRoot(p, b) {
  const d = p.dunk, C = d.ch, A = p.A, P = b.P, a = A.aA + A.aB, ln = a * C.ln + 0.085 * A.k - (d.grip ? .032*smooth(.06,.155,d.t) : 0), aa = C.aa * D2R, ia = (d.hand ? BN.RArm : BN.LArm) * 3, iL = BN.LArm * 3, iR = BN.RArm * 3; rimPt(d, 0, _g0); const sx = d.two ? (P[iL] + P[iR]) / 2 : P[ia], sy = d.two ? (P[iL + 1] + P[iR + 1]) / 2 : P[ia + 1], sz = d.two ? (P[iL + 2] + P[iR + 2]) / 2 : P[ia + 2];
  const tx = _g0.x + _g0.ux * 0.03 + d.F[0] * Math.sin(aa) * ln, ty = _g0.y - Math.cos(aa) * ln, tz = _g0.z + _g0.uz * 0.03 + d.F[1] * Math.sin(aa) * ln, f = d.from, v = d.v0, X = b.root[0] + tx - sx, Y = b.root[1] + ty - sy, Z = b.root[2] + tz - sz;
  if (!d.r0) { const gap = f[1] - Y, vy = Math.min(v[1], 0); d.r0 = [f[0] - X, f[2] - Z, clamp(gap > 0 ? (vy + Math.sqrt(vy * vy + 19.6 * gap)) / 9.8 : 0, 0.09, 0.3)]; }   // 起始誤差、掉到手臂拉直要幾秒（照當時的下墜速度與重力算）
  const tc = d.r0[2], q = smooth(0, 0.16, d.t), qv = smooth(Math.max(0, tc - 0.13), tc + 0.03, d.t), t = Math.min(d.t, tc + 0.03); b.root[0] = X + d.r0[0] * (1 - q); b.root[1] = lerp(f[1] + v[1] * t - 4.9 * t * t, Y, qv); b.root[2] = Z + d.r0[1] * (1 - q);
  const n = A.an.pin;
  if (n) {
    // 記住最後幾格的骨盆速度。放手時不能又套用起跳片段的前衝速度。
    const dt=d.t-(n.at||0);
    if(dt>0 && dt<.1){
      const mix=1-Math.exp(-dt/.055);
      n.vx=lerp(n.vx||0,(b.root[0]-n.x)/dt,mix);
      n.vy=lerp(n.vy||0,(b.root[1]-n.y)/dt,mix);
      n.vz=lerp(n.vz||0,(b.root[2]-n.z)/dt,mix);
    }
    n.at=d.t;
    n.x=b.root[0];n.y=b.root[1];n.z=b.root[2];
  }
}
function updateHang(p, dt) {
  const d = p.dunk, A = p.A, an = A.an; if (!d || !an.pin || !an.over) return; d.t += dt;
  if (d.grip) {
    // 力量在手掌壓上鐵圈後才傳到籃板。模擬與渲染共用同一角度。
    const t=d.t;
    d.tilt=smooth(.077,.188,t)*(.10+.055*Math.sin(t*9)*Math.exp(-t*2.2));
    if (A.rim) A.rim.square=1-smooth(.015,.15,t);
  }
  if (d.T > 1.05 && !d.said && d.t > 0.85) { d.said = true; cast(['hangl'], { pri: 3, ttl: 0.6, pr: 0.45, cd: 150 }); } const e = wrap(d.yaw - an.root.yaw); an.root.yaw = wrap(an.root.yaw + e * (1 - damp(0.09, dt))); hangPose(p, dt); an.root.x = an.pin.x; an.root.z = an.pin.z; const y = an.root.yaw, lx = Math.cos(y), lz = -Math.sin(y);
  for (let h = 0; h < 2; h++) { const g = h ? -1 : 1; if (d.two || h === d.hand) { const a0 = d.two ? 0.66 : 0.14, a1 = rimPt(d, a0, _g1), sd = a1.ux * lx * g + a1.uz * lz * g; if (sd < d.g[0] * lx * g + d.g[1] * lz * g) rimPt(d, -a0, _g1); const G1 = _g1, lt = h === d.late; A.reach[h] = { x: G1.x + G1.ux * 0.0100, y: G1.y - 0.002, z: G1.z + G1.uz * 0.0100, w: lt ? smooth(0, 0.2, d.t) : 1, hl: lt ? lerp(0.06, 0.008, smooth(0.14, 0.3, d.t)) : d.t < 0.06 ? 0.016 : 0.008, n: [-G1.ux, -0.04, -G1.uz], o: 1, po: [0.114 * A.k * g, -0.0145 * A.k, 0.010 * A.k], pole: [lx * g * 0.8 + d.F[0] * 0.5, -0.2, lz * g * 0.8 + d.F[1] * 0.5] }; }
    else if(d.grip) A.reach[h]=null;
    else {
      // 沒抓框的手隨身體擺盪，肘部落後軀幹，回擺時手腕再收回。
      const P=A.body.P, i=(h?BN.RArm:BN.LArm)*3, r=(A.aA+A.aB)*.90;
      const swing=Math.sin((d.ch.th-.065*d.ch.v.th)*D2R), lift=smooth(.025,.31,d.t);
      const out=.48+.13*swing, front=.28-.66*swing, down=.85-.25*swing;
      A.reach[h]={x:P[i]+(lx*g*out+d.F[0]*front)*r, y:P[i+1]-down*r,
        z:P[i+2]+(lz*g*out+d.F[1]*front)*r, w:.95*lift, hl:.066,
        n:[-lx*g,.10+.32*swing,-lz*g], pole:[lx*g*.7-d.F[0]*.7,-.2,lz*g*.7-d.F[1]*.7]};
    }
  }
  if (A.rim) { A.rim.w = 1 - smooth(0, 0.05, d.t); if (d.t > (d.grip ? .15 : .06) && d.late < 0) A.rim = null; else if (d.t > 0.3) A.rim = null; }   // 手落到籃框上的那幾格不再被「手不要碰到框」往上推（兩邊互拉，手會在框上跳）
  if (!d.rd) d.rd = rimDist(d); A.hook = [0, 1].map(h => (d.two || h === d.hand) && d.t > (h === d.late ? 0.27 : 0.075) && d.t < d.T - 0.07 ? d.rd : null);
  A.hands = d.two ? ['open', 'open'] : d.hand ? ['relax', 'open'] : ['open', 'relax']; if (d.t > d.T) endHang(p);   // 手先張開越過籃框，再收手指勾住；要放之前先鬆開手指
}
// 鬆手：手指張開、手往外離開籃框，人才往下掉，不會從鐵管裡面拔出來
function letGo(p, d) { const A = p.A; if (d.grip) d.releasedGrip=true; p.unhook = { t: 0, tilt:d.tilt, L: [0, 1].map(h => d.two || h === d.hand ? { ...A.reach[h] } : null) }; }
function unhooking(p, dt) { const q = p.unhook, A = p.A; if (!q) return; q.t += dt; if(p.dunk?.grip) p.dunk.tilt=q.tilt*(1-smooth(.025,.15,q.t)); if (q.t > 0.2 || !A.an.act) { p.unhook = null; A.reach[0] = A.reach[1] = null; A.hands = null; return; } const o = smooth(0, 0.09, q.t) * 0.10, y = 0.02 - 4.9 * Math.max(0, q.t - 0.04) ** 2 * 1.4; for (let h = 0; h < 2; h++) { const L = q.L[h]; if (L) A.reach[h] = { ...L, x: L.x - L.n[0] * o, y: L.y + y, z: L.z - L.n[2] * o, w: 1 - smooth(0.13, 0.2, q.t), hl: 0.008 }; } A.hands = ['open', 'open']; }
function endHang(p) { const A = p.A, an = A.an; if (p.dunk) letGo(p, p.dunk); A.reach[0] = A.reach[1] = null; A.hook = null; an.pinFn = null; if (an.over) an.over.out = true; an.unpin(); if (an.act) { an.act.hold = null; an.act.on = k => { if (k === 'land') p.landT = 0.3; }; } p.action = 'dunk'; }
