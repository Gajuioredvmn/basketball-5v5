// 角色動作核心：模擬移動 → 動作匹配 → 慣性銜接 → 腳鎖地（IK）
import { NB, B, PARENT, LEG, clamp, lerp, smooth, wrap, damp, qmul, qmulinv, qrot, qnlerp, qnorm, qlog, qexp, qbetween, qaxis } from './skel.js';
import { FEAT } from './mocap.js';
const T = new Float32Array(16), Q = new Float32Array(FEAT), V3 = new Float32Array(3);
// 臨界阻尼彈簧：位置趨近目標
export function spring(s, x, v, goal, hl, dt) { const y = 2.7726 / hl / 2, j0 = s[x] - goal, j1 = s[v] + j0 * y, e = Math.exp(-y * dt); s[x] = e * (j0 + j1 * dt) + goal; s[v] = e * (s[v] - j1 * y * dt); }
export class Animator {
  constructor(db, body, sets, seed = 0) {
    this.db = db; this.b = body; this.sets = sets; this.k = body.c.k; this.t = seed * .013; this.root = { x: 0, z: 0, yaw: 0 }; this.vx = 0; this.vz = 0; this.vy = 0;
    this.sim = { x: 0, z: 0, vx: 0, vz: 0, ax: 0, az: 0, yaw: 0, yr: 0 }; this.goal = { vx: 0, vz: 0, yaw: null, tx: null, tz: null, hl: .2, acc: 1 };
    this.set = sets.free; this.f = sets.free.id[0] % db.N; this.mir = false; this.rate = 1; this.stride = 1; this.srch = 0; this.want = false;
    const S = () => ({ L: new Float32Array(NB * 4), h: new Float32Array(3), rx: 0, rz: 0, ry: 0, c0: 0, c1: 0 }); this.a = S(); this.n = S(); this.p0 = S(); this.p1 = S();
    this.ro = new Float32Array(NB * 3); this.rv = new Float32Array(NB * 3); this.ho = new Float32Array(3); this.hv = new Float32Array(3); this.rvo = new Float32Array(4);   // 慣性銜接的偏移量
    this.feet = [0, 1].map(() => ({ lock: false, lx: 0, lz: 0, ly: 0, ox: 0, oy: 0, oz: 0, vx: 0, vy: 0, vz: 0, block: false, px: 0, pz: 0 })); this.drop = 0; this.dropV = 0; this.hl = .1; this.air = 0; this.lift = 0; this.act = null; this.switches = 0; this.airH = 0; this.lift = 0; this.ov = null; this.lock = null;
    const c = body.c, o = c.off; this.lenA = Math.hypot(o[B.LLeg*3], o[B.LLeg*3+1], o[B.LLeg*3+2]); this.lenB = Math.hypot(o[B.LFoot*3], o[B.LFoot*3+1], o[B.LFoot*3+2]); this.db.sample(this.f, this.mir, this.a);
  }
  place(x, z, yaw) { Object.assign(this.root, { x, z, yaw }); Object.assign(this.sim, { x, z, yaw, vx: 0, vz: 0, ax: 0, az: 0, yr: 0 }); for (const f of this.feet) { f.lock = false; f.ox = f.oy = f.oz = f.vx = f.vy = f.vz = 0; } this.ro.fill(0); this.rv.fill(0); this.ho.fill(0); this.hv.fill(0); this.rvo.fill(0); this.fresh = true; this.want = true; }
  // ---- 模擬：把目標速度變成平順的移動軌跡 ----
  stepSim(s, dt, pred) { const g = this.goal; let vx = g.vx, vz = g.vz;
    if (g.tx != null) { const dx = g.tx - s.x, dz = g.tz - s.z, d = Math.hypot(dx, dz), sp = Math.min(Math.hypot(vx, vz), Math.sqrt(2 * (g.brk || 5.5) * Math.max(0, d - .04)), d * 3.2); if (d > .02) { vx = dx / d * sp; vz = dz / d * sp; } else vx = vz = 0; }
    const hl = g.hl, y = 2.7726 / hl / 2, e = Math.exp(-y * dt);
    for (const [v, a, p, gv] of [['vx', 'ax', 'x', vx], ['vz', 'az', 'z', vz]]) { const j0 = s[v] - gv, j1 = s[a] + j0 * y; const nv = e * (j0 + j1 * dt) + gv, na = e * (s[a] - j1 * y * dt); s[p] += (s[v] + nv) * .5 * dt; s[v] = nv; s[a] = na; }
    const sp = Math.hypot(s.vx, s.vz); let gy = g.yaw; if (gy == null) gy = sp > .5 ? Math.atan2(s.vx, s.vz) : s.yaw; if (Math.hypot(g.vx, g.vz) > .5 && g.yaw == null && sp > .25) gy = Math.atan2(s.vx * .6 + g.vx * .4, s.vz * .6 + g.vz * .4);
    const yh = g.yhl || .17, yy = 2.7726 / yh / 2, d0 = wrap(s.yaw - gy), d1 = s.yr + d0 * yy, ey = Math.exp(-yy * dt); s.yaw = gy + ey * (d0 + d1 * dt); s.yr = ey * (s.yr - d1 * yy * dt); }
  query(S) {   // 組出搜尋特徵：目前腳的狀態（取自資料庫目前這格）＋未來軌跡
    const db = this.db, r = this.root, s = { ...this.sim }, k = this.k * this.stride; db.feat(clamp(Math.round(this.f), 0, db.N - 1), this.mir, Q, 0); if (this.poseQ) { Q.set(this.poseQ, 12); }
    const cs = Math.cos(r.yaw), sn = Math.sin(r.yaw), ex = s.x - r.x, ez = s.z - r.z; let t = 0;
    for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) this.stepSim(s, .1111, true); const dx = s.x - r.x - ex * .5, dz = s.z - r.z - ez * .5; Q[i*2] = (cs * dx - sn * dz) / k; Q[i*2+1] = (sn * dx + cs * dz) / k; const d = wrap(s.yaw - r.yaw); Q[6+i*2] = Math.sin(d); Q[7+i*2] = Math.cos(d); }
    if (this.startDrib) { Q[27] = .95; Q[28] = -.8; Q[29] = Math.sin(2.5); Q[30] = Math.cos(2.5); this.startDrib = 0; } return db.norm(S, Q);
  }
  trySearch(force) {
    const db = this.db, S = this.set, cid = db.cid[clamp(Math.round(this.f), 0, db.N - 1)], c = db.clips[cid], end = this.f > c.e - 3, id = Math.round(this.f) + (this.mir ? db.N : 0), at = S.pos.get(id); this.query(S); let base = at != null && !end && !force ? db.cost(S, Q, at) * .88 - .1 : 1e9;
    const me = Math.round(this.f), mm = this.mir, N = db.N, [k, cost] = db.search(S, Q, base, end || force ? null : id2 => { const m = id2 >= N, f = m ? id2 - N : id2; return m === mm && Math.abs(f - me) < 9; }); this.cost = cost;
    if (k >= 0) { const d = S.id[k]; this.jump(d % db.N, d >= db.N); } else if (end) this.f = Math.min(this.f, c.e - 2);
  }
  // 運球招式：type＝x 體前換手、l 胯下、b 背後、s 轉身；hand＝目前運球手（0 左 1 右）
  move(type, hand) { const S = this.sets.mv[type][hand]; if (!S || !S.n) return false; const q = this.query(S), [k] = this.db.search(S, q, 1e9); if (k < 0) return false; const N = this.db.N, d = S.id[k], f = d % N, c = this.db.clips[this.db.cid[f]], v = c.ev.find(e => c.s + e[0] > f && e[1] !== e[3]); this.jump(f, d >= N); this.lock = { to: Math.min(c.s + (v ? v[2] : 20) + 5, c.e - 3), c, spin: type === 's' }; this.srch = .1; return v ? (c.s + v[2] - f) / 30 : .5; }
  // 上半身疊加（跑動中傳球、慶祝、抗議…）：下半身維持原本的跑步
  overlay(name, o = {}) { const c = this.db.by[name]; if (!c) return; const i = c.i || {}, ev = {}; for (const k in i) ev[k] = c.s + i[k]; this.ov = { c, ev, f: c.s + (o.from || 0), to: o.to != null ? c.s + o.to : c.e - 2, mir: !!o.mir, w: 0, rate: o.rate || 1, inT: o.inT || .1, outT: o.outT || .18, yaw: null, done: new Set(), max: o.max ?? 1, bones: o.bones || 13, loop: o.loop, ...o, name }; this.ov.f = c.s + (o.from || 0); this.ov.to = o.to != null ? c.s + o.to : c.e - 2; return this.ov; }
  stepOverlay(dt) { const O = this.ov; if (!O) return; O.f += dt * 30 * O.rate; for (const k in O.ev) if (!O.done.has(k) && O.f >= O.ev[k]) { O.done.add(k); O.on && O.on(k, O); } if (O.lp) { if (O.hold > 0) { O.hold -= dt; if (O.f >= O.lp[1]) O.f -= O.lp[1] - O.lp[0]; } else if (O.f >= O.lp[0] && O.f < O.lp[1]) O.f = O.lp[1]; } if (O.f >= O.to) { if (O.loop) O.f = O.c.s + (O.from || 1); else { O.f = O.to; O.out = true; } } O.w = clamp(O.w + (O.out ? -dt / O.outT : dt / O.inT) * O.max, 0, O.max); if (O.out && O.w <= 0) { this.ov = null; O.end && O.end(); } }
  // 換到另一格：把目前姿勢與新姿勢的差（含速度差）記成偏移，之後快速衰減
  jump(f, mir) {
    const { db, a, n, p0, p1 } = this, c0 = db.clips[db.cid[clamp(this.f | 0, 0, db.N - 1)]], c1 = db.clips[db.cid[f]], h = 1; this.switches++;
    db.sample(this.f, this.mir, p0); db.sample(Math.min(this.f + h, c0.e - 1), this.mir, p1); db.sample(f, mir, a); db.sample(Math.min(f + h, c1.e - 1), mir, n); const fps = 30 * this.rate;
    for (let k = 0; k < NB; k++) { const q = k*4, v = k*3; qexp(T, 0, this.ro[v], this.ro[v+1], this.ro[v+2]); qmul(T, 4, T, 0, p0.L, q); if (this.fresh) { this.ro[v] = this.ro[v+1] = this.ro[v+2] = this.rv[v] = this.rv[v+1] = this.rv[v+2] = 0; continue; } qmulinv(T, 0, T, 4, a.L, q); qlog(this.ro, v, T, 0);
      qmulinv(T, 0, p1.L, q, p0.L, q); qlog(V3, 0, T, 0); for (let i = 0; i < 3; i++) this.rv[v+i] += V3[i] * fps; qmulinv(T, 0, n.L, q, a.L, q); qlog(V3, 0, T, 0); for (let i = 0; i < 3; i++) this.rv[v+i] = clamp(this.rv[v+i] - V3[i] * 30, -12, 12); }
    for (let i = 0; i < 3; i++) if (this.fresh) this.ho[i] = this.hv[i] = 0; else { this.hv[i] += (p1.h[i] - p0.h[i]) * fps - (n.h[i] - a.h[i]) * 30; this.ho[i] += p0.h[i] - a.h[i]; }
    this.fresh = false; this.f = f; this.mir = mir; this.rate = 1; this.ref = null;
  }
  update(dt) {
    const { db, a, b } = this, k = this.k, g = this.goal, s = this.sim, r = this.root; this.t += dt; if (!this.act) this.stepSim(s, dt);
    // 搜尋時機：固定間隔、目標突變、片段快播完
    const c = db.clips[db.cid[clamp(this.f | 0, 0, db.N - 1)]]; this.srch -= dt; const gch = this.lg ? Math.hypot(g.vx - this.lg[0], g.vz - this.lg[1]) : 9; const lk = this.lock; if (lk && (this.act || this.f >= lk.to || c !== lk.c)) this.lock = null; if (this.lock) { this.srch = .02; this.lg = [g.vx, g.vz]; if (lk.spin) s.yaw = r.yaw; }
    if (!this.act && !this.lock && (this.want || this.fresh || this.srch <= 0 || this.f > c.e - 3 || gch > 1.4)) { this.trySearch(this.want || this.fresh); this.srch = .1; this.want = false; this.lg = [g.vx, g.vz]; }
    // 播放速度：讓片段速度貼近目標速度（小範圍），不夠的用步幅補
    const c2 = db.clips[db.cid[this.f | 0]], f0 = this.f, fA = Math.min(f0 + 4, c2.e - 1), fB = Math.max(c2.s, fA - 6); const X = db.X, C = db.C, rx = f => X[f*C+69] / 2000, rz = f => X[f*C+70] / 2000, iA = Math.round(fA), iB = Math.round(fB); const cv = Math.hypot(rx(iA) - rx(iB), rz(iA) - rz(iB)) * 30 / Math.max(1, iA - iB) * k, tv = Math.hypot(s.vx, s.vz);
    if (!this.act) { const ratio = cv > .8 && tv > .8 ? clamp(tv / cv, .72, 1.4) : 1, wr = clamp(Math.sqrt(ratio), .88, 1.15); this.rate = lerp(wr, this.rate, damp(.08, dt)); this.stride = lerp(clamp(ratio / wr, .84, 1.22), this.stride, damp(.1, dt)); }
    if (this.act) { this.actStep(dt); if (this.act) this.rate = this.act.r; }
    const f1 = Math.min(this.f + dt * 30 * this.rate, c2.e - 1.001); db.sample(f0, this.mir, this.p0); db.sample(f1, this.mir, a); this.f = f1; const AS = this.act, st = this.st = AS && AS.s0 ? 1 + (AS.s0 - 1) * Math.exp(-AS.t / .18) : AS && AS.scale ? AS.scale : this.stride;
    // 根的位移：片段本身的位移（不滑步的根本）
    const cy = Math.cos(this.p0.ry), sy = Math.sin(this.p0.ry), dx = a.rx - this.p0.rx, dz = a.rz - this.p0.rz, lx = cy * dx - sy * dz, lz = sy * dx + cy * dz, dy = wrap(a.ry - this.p0.ry); const c3 = Math.cos(r.yaw), s3 = Math.sin(r.yaw); let mx = (c3 * lx + s3 * lz) * k * st, mz = (-s3 * lx + c3 * lz) * k * st;
    r.yaw = wrap(r.yaw + dy); this.air = 0;
    if (!this.act) { // 跟模擬位置微調：移動時才調，站著不調
      const mv = Math.hypot(mx, mz) / Math.max(dt, 1e-4), ex = s.x - r.x - mx, ez = s.z - r.z - mz, q = 1 - damp(.16, dt); let ax = ex * q, az = ez * q; const lim = (.10 + mv * .30) * dt, l = Math.hypot(ax, az); if (l > lim) { ax *= lim / l; az *= lim / l; } mx += ax; mz += az;
      const ey = wrap(s.yaw - r.yaw), yl = (.35 + Math.min(mv, 5) * .55 + Math.abs(dy) / Math.max(dt, 1e-4) * .3) * dt; r.yaw = wrap(r.yaw + clamp(ey * (1 - damp(.14, dt)), -yl, yl)); }
    else { const A = this.act; if (A.key != null && f1 < A.key + .01 && A.tgt && f1 >= (A.ws ?? -1)) { // 朝關鍵時刻（出手、起跳、搶到球）的目標位置與方向修正
        const D = db.rootDelta(clamp(Math.round(f1), 0, db.N - 1), Math.min(Math.round(A.key), c2.e - 1), this.mir, this._d || (this._d = {})), rem = Math.max(1, A.key - f1), q = clamp((f1 - f0) / rem * A.gain, 0, 1), c = Math.cos(r.yaw), s2 = Math.sin(r.yaw);
        if (A.tgt.yaw != null) { const ey = wrap(A.tgt.yaw - r.yaw - D.yaw); r.yaw = wrap(r.yaw + ey * q); } if (A.tgt.x != null) { const px = r.x + mx + (c * D.x + s2 * D.z) * k * st, pz = r.z + mz + (-s2 * D.x + c * D.z) * k * st; let ex = (A.tgt.x - px) * q, ez = (A.tgt.z - pz) * q; const l = Math.hypot(ex, ez), lim = (A.maxWarp || 2.5) * dt; if (l > lim) { ex *= lim / l; ez *= lim / l; } mx += ex; mz += ez; } }
      if (A.push) { mx += A.push.x * dt; mz += A.push.z * dt; } if (A.spin && A.air) { const T_ = (A.ev.apex - A.ev.off) / 30 * Math.sqrt(A.hs) / A.spd, st2 = Math.min(Math.abs(A.spin) * dt / T_, Math.abs(A.spin) - (A.spun || 0)); A.spun = (A.spun || 0) + st2; r.yaw = wrap(r.yaw + Math.sign(A.spin) * st2); } }
    r.x += mx; r.z += mz; if (dt > 0) { this.vx = mx / dt; this.vz = mz / dt; }
    if (this.act) { s.x = r.x; s.z = r.z; s.yaw = r.yaw; s.vx = lerp(s.vx, this.vx, .3); s.vz = lerp(s.vz, this.vz, .3); s.ax = s.az = s.yr = 0; }
    if (!this.act) { const ex = s.x - r.x, ez = s.z - r.z, l = Math.hypot(ex, ez), R = .16; if (l > R) { s.x = r.x + ex / l * R; s.z = r.z + ez / l * R; } }
    this.compose(dt, st); this.legs(dt, st);
  }
  // 某一格跟目前姿勢（腳的位置、速度）的差距：挑切入點用
  poseCost(f, mir) { const S = this.sets.free, q = this._pc || (this._pc = new Float32Array(FEAT)), c = this._pd || (this._pd = new Float32Array(FEAT)); this.db.feat(clamp(Math.round(this.f), 0, this.db.N - 1), this.mir, q, 0); this.db.feat(clamp(Math.round(f), 0, this.db.N - 1), mir, c, 0); let s = 0; for (let d = 12; d < 27; d++) { const e = (c[d] - q[d]) * S.sc[d]; s += e * e; } return s; }
  airPeak(name) { const c = this.db.by[name], X = this.db.X, C = this.db.C, h = f => X[f*C+67] / 4000, a = c.s + c.i.off, b = c.s + c.i.land; let m = 0; for (let f = Math.ceil(a); f < b; f++) m = Math.max(m, h(f) - lerp(h(Math.round(a)), h(Math.round(b)), (f - a) / (b - a))); return m * this.k; }
  // 放開籃框：從吊著的位置接回一般動作（位置差平順消掉）
  unpin() { const p = this.pin; if (!p) return; this.pin = null; const r = this.root, k = this.k, c = Math.cos(r.yaw), s = Math.sin(r.yaw), a = this.a, hx = a.h[0] * k, hz = a.h[2] * k, bx = r.x + c * hx + s * hz, bz = r.z - s * hx + c * hz, dx = p.x - bx, dz = p.z - bz; r.x += dx; r.z += dz; const A = this.act, land = A && A.ev.land; if (land != null && this.f < land) { // 放手後自由落體，片段播到落地幀的時間跟著配合
      const yl = this.db.X[Math.round(land) * this.db.C + 67] / 4000 * k + (this.b.c.ankleY - .145 * k), T_ = Math.sqrt(2 * Math.max(.04, p.y - yl) / 9.81); this.fall = { y: p.y, t: 0, T: T_, r: (land - this.f) / 30 / T_ }; return; }
    this.yo = p.y - ((a.h[1] + this.ho[1]) * k + (this.b.c.ankleY - .145 * k) + this.lift - this.drop); }
  // ---- 動作片段 ----
  // o：{ from, to, mir, key, tgt:{x,z,yaw}, gain, hs, rate, on(ev) }
  play(name, o = {}) {
    const db = this.db, c = db.by[name], i = c.i || {}, ev = {}; for (const k in i) ev[k] = c.s + i[k]; const A = { c, name, ev, mir: !!o.mir, key: null, gain: 1.6, hs: 1, r: 1, spd: o.rate || 1, done: new Set(), t: 0, ...o }; A.from = c.s + Math.round(o.from ?? 0); A.to = o.to != null ? c.s + o.to : c.e - 2; if (typeof A.key === 'string') A.key = ev[A.key];
    if (o.match) { const [x, y] = o.match, S = this.sets.free; this.db.feat(clamp(Math.round(this.f), 0, db.N - 1), this.mir, Q, 0); const q = Q.slice(); let b = 1e9; for (let f = c.s + x; f <= c.s + y; f++) { db.feat(f | 0, A.mir, Q, 0); let s = 0; for (let d = 12; d < 27; d++) { const e = (Q[d] - q[d]) * S.sc[d]; s += e * e; } s += (f - c.s - x) * (o.late || .15); if (s < b) { b = s; A.from = f | 0; } } }   // 找最接近目前腳步的切入點
    this.jump(A.from, A.mir); this.act = A; this.poseQ = null; A.r = A.spd; return A;
  }
  actStep(dt) {
    const A = this.act, e = A.ev, db = this.db; if (A.lp) { if (A.hold2 > 0) { A.hold2 -= dt; if (this.f >= A.lp[1]) this.f -= A.lp[1] - A.lp[0]; } else if (this.f >= A.lp[0] && this.f < A.lp[1]) this.f = A.lp[1]; } const f = this.f; A.t += dt; A.r = A.spd; const air = e.off != null && e.land != null && f > e.off && f < e.land; A.air = air; if (air && A.hs !== 1) A.r = A.spd / Math.sqrt(A.hs); if (A.hold && f >= A.hold.f) A.r = A.spd * A.hold.r; if (A.fast && f < A.fast.to) A.r *= A.fast.r; if (A.rush && e.rel != null && f < e.rel) A.r *= A.rush; if (this.fall) A.r = this.fall.r;
    if (air) { const X = db.X, C = db.C, h = g => X[g*C+67] / 4000, u = (f - e.off) / (e.land - e.off), i = Math.floor(f), y = lerp(h(i), h(Math.min(i + 1, db.N - 1)), f - i), b0 = lerp(h(Math.round(e.off)), h(Math.round(e.land)), u); this.lift = Math.max(0, (y - b0) * (A.hs - 1)) * this.k; this.airH = Math.max(0, (y - b0) * A.hs) * this.k; } else { this.lift *= damp(.03, dt); this.airH = 0; }
    for (const k in e) if (!A.done.has(k) && f >= e[k]) { A.done.add(k); A.on && A.on(k, A); } if (f >= A.to - .01 || f >= A.c.e - 1.6) this.endAct();
  }
  endAct() { const A = this.act; this.act = null; this.lift = 0; this.airH = 0; this.want = true; A && A.end && A.end(A); }
  applyOverlay() { const O = this.ov, L = this.b.L, db = this.db, S = this._os || (this._os = { L: new Float32Array(NB * 4), h: new Float32Array(3) }), D = this._od || (this._od = new Float32Array(16)); db.sample(O.f, O.mir, S); const w = O.w * O.w * (3 - 2 * O.w), yp = this.root.yaw, d1 = O.yaw == null ? 0 : O.d0 == null ? wrap(O.yaw - yp) : O.d0 + wrap(O.yaw - yp - O.d0); O.d0 = O.d0 == null ? d1 : O.d0 + clamp(d1 - O.d0, -.12, .12); const dy = clamp(O.d0, -1.2, 1.2);
    // 脊椎三節：把片段的上身朝向轉到指定方向，由下往上逐節轉過去
    qmul(D, 0, [1, 0, 0, 0], 0, [0, 0, 0, 1], 0); D[0] = S.L[0]; D[1] = S.L[1]; D[2] = S.L[2]; D[3] = S.L[3]; let pv = T.slice(0, 4); pv[0] = L[0]; pv[1] = L[1]; pv[2] = L[2]; pv[3] = L[3];
    if (!O.arms) for (let k = 1; k <= 3; k++) { qmul(D, k*4, D, k*4 - 4, S.L, k*4); const a = (yp + dy * k / 3) / 2; T[0] = 0; T[1] = Math.sin(a); T[2] = 0; T[3] = Math.cos(a); qmul(T, 4, T, 0, D, k*4); T[8] = -pv[0]; T[9] = -pv[1]; T[10] = -pv[2]; T[11] = pv[3]; qmul(T, 0, T, 8, T, 4); pv = [T[4], T[5], T[6], T[7]]; T[12] = T[0]; T[13] = T[1]; T[14] = T[2]; T[15] = T[3]; qnlerp(L, k*4, L, k*4, T, 12, w); }
    for (let k = O.arms ? 6 : 4; k <= O.bones; k++) if (!(O.skip && O.skip.includes(k))) qnlerp(L, k*4, L, k*4, S.L, k*4, w); }
  compose(dt, st) {   // 姿勢＝片段姿勢＋衰減中的偏移
    const { a, b, ro, rv, ho, hv, k } = this, r = this.root, y = 2.7726 / this.hl / 2, e = Math.exp(-y * dt), L = b.L;
    for (let i = 0; i < NB * 3; i++) { const j = rv[i] + ro[i] * y; ro[i] = e * (ro[i] + j * dt); rv[i] = e * (rv[i] - j * y * dt); } for (let i = 0; i < 3; i++) { const j = hv[i] + ho[i] * y; ho[i] = e * (ho[i] + j * dt); hv[i] = e * (hv[i] - j * y * dt); }
    for (let i = 0; i < NB; i++) { qexp(T, 0, ro[i*3], ro[i*3+1], ro[i*3+2]); qmul(L, i*4, T, 0, a.L, i*4); }
    T[4] = 0; T[5] = Math.sin(r.yaw / 2); T[6] = 0; T[7] = Math.cos(r.yaw / 2); T[0] = L[0]; T[1] = L[1]; T[2] = L[2]; T[3] = L[3]; qmul(L, 0, T, 4, T, 0); this.stepOverlay(dt); if (this.ov && this.ov.w > .001) this.applyOverlay(); const X = this.extra; if (X) for (let i = 1; i <= 3; i++) { qexp(T, 0, (X.p || 0) / 3, (X.y || 0) / 3, (X.r || 0) / 3); T[4] = L[i*4]; T[5] = L[i*4+1]; T[6] = L[i*4+2]; T[7] = L[i*4+3]; qmul(L, i*4, T, 4, T, 0); } const OV = this.over; if (OV) { OV.w = clamp(OV.w + (OV.out ? -dt / OV.outT : dt / OV.inT)); if (OV.w <= 0 && OV.out) this.over = null; else { const w = OV.w * OV.w * (3 - 2 * OV.w); for (let i = 0; i < NB; i++) if (w > .999) { L[i*4] = OV.L[i*4]; L[i*4+1] = OV.L[i*4+1]; L[i*4+2] = OV.L[i*4+2]; L[i*4+3] = OV.L[i*4+3]; } else qnlerp(L, i*4, L, i*4, OV.L, i*4, w); } }
    const c = Math.cos(r.yaw), s = Math.sin(r.yaw), hx = (a.h[0] + ho[0]) * k, hz = (a.h[2] + ho[2]) * k; b.root[0] = r.x + c * hx + s * hz; b.root[2] = r.z - s * hx + c * hz; b.root[1] = (a.h[1] + ho[1]) * k + (b.c.ankleY - .145 * k) + this.lift - this.drop + (this.yo || 0) + (this.hipC || 0); if (this.hipY || this.hipC) this.hipC = lerp(this.hipY || 0, this.hipC || 0, this.hipSnap ? 0 : damp(.1, dt)); if (this.yo) { this.yo *= damp(.09, dt); if (Math.abs(this.yo) < .002) this.yo = 0; } const F = this.fall; if (F) { F.t += dt; const y = F.y - 4.905 * F.t * F.t; if (F.t >= F.T || !this.act) { this.yo = F.y - 4.905 * F.T * F.T - (b.root[1] - (this.yo || 0)); b.root[1] += this.yo; this.fall = null; } else b.root[1] = y; } if (this.pin) { b.root[0] = this.pin.x; b.root[1] = this.pin.y; b.root[2] = this.pin.z; } b.fk(); if (this.pinFn) { this.pinFn(b); b.fk(); }
  }
  legs(dt, st) {
    const { b, a, feet, k } = this, P = b.P, D = b.D, r = this.root, off = b.c.off, toeY = b.c.toeY, ground = 0; let need = 0; const sp = Math.hypot(this.vx, this.vz), dxs = sp > .3 ? this.vx / sp : 0, dzs = sp > .3 ? this.vz / sp : 0, tg = this._tg || (this._tg = [new Float32Array(3), new Float32Array(3)]);
    for (let h = 0; h < 2; h++) { const F = feet[h], kf = h ? B.RFoot : B.LFoot, kt = kf + 1, con = (h ? a.c1 : a.c0) && this.lift < .03; let tx = P[kt*3], ty = P[kt*3+1], tz = P[kt*3+2];
      if (st !== 1) { const w = ((tx - P[0]) * dxs + (tz - P[2]) * dzs) * (st - 1); tx += dxs * w; tz += dzs * w; }   // 步幅縮放
      // 片段本身（不含銜接偏移）的腳尖位置：踩地時的落點目標
      this.clipToe(h, V3); let gx = V3[0], gz = V3[1]; if (st !== 1) { const w = ((gx - P[0]) * dxs + (gz - P[2]) * dzs) * (st - 1); gx += dxs * w; gz += dzs * w; }
      const gy = ground + toeY; let cx = F.on ? F.px + 0 : tx + F.ox, cz = F.on ? F.pz + 0 : tz + F.oz, lift = 0;   // 目前顯示的位置
      if (con) {
        if (F.lock) { const l = Math.hypot(F.lx - gx, F.lz - gz); if (l > .20 * k && F.held > .05) F.lock = false; else { cx = F.lx; cz = F.lz; F.held += dt; } }
        if (!F.lock) { // 還沒踩穩：快速小碎步移到落點，移動時腳抬離地面，不拖地
          const dx = gx - cx, dz = gz - cz, d = Math.hypot(dx, dz); if (d < .045 * k) { F.lock = true; F.held = 0; F.lx = cx; F.lz = cz; } else { const st2 = Math.min(d, Math.max(2.6, d * 11) * dt); cx += dx / d * st2; cz += dz / d * st2; lift = Math.min(.055, d * .45) * k; } }
        F.ox = cx - tx; F.oz = cz - tz; F.vx = F.vz = 0; F.on = true;
      } else { F.lock = false; F.on = false; const y = 2.7726 / .12 / 2, e = Math.exp(-y * dt); for (const [o, v] of [['ox', 'vx'], ['oz', 'vz']]) { const j = F[v] + F[o] * y; F[o] = e * (F[o] + j * dt); F[v] = e * (F[v] - j * y * dt); } cx = tx + F.ox; cz = tz + F.oz; const vs = Math.hypot(cx - F.px, cz - F.pz) / Math.max(dt, 1e-4); lift = Math.min(.022, vs * .012) * k; }
      F.lift = lerp(lift, F.lift || 0, damp(lift > (F.lift || 0) ? .022 : .035, dt)); const wy = con ? gy + F.lift - ty : Math.max(0, gy + F.lift - ty); F.oy = lerp(wy, F.oy, damp(con ? .03 : .025, dt)); if (ty + F.oy < gy) F.oy = gy - ty; tx = cx; ty += F.oy; tz = cz; F.px = tx; F.pz = tz; F.con = con;
      // 腳跟、腳尖不穿地
      const fk = kf * 4; for (let it = 0; it < 2; it++) { qrot(T, 0, D, kt*4 - 4, -off[kt*3], -off[kt*3+1], -off[kt*3+2]); const ay = ty + T[1]; qrot(T, 0, D, fk, 0, -b.c.ankleY, -.075 * k); const hy = ay + T[1] - ground; if (hy < 0) { const L_ = Math.hypot(b.c.ankleY + off[kt*3+1], .075 * k + off[kt*3+2]), an = Math.asin(clamp(-hy / L_, 0, .7)); T[4] = Math.sin(an / 2); T[5] = T[6] = 0; T[7] = Math.cos(an / 2); T[8] = D[fk]; T[9] = D[fk+1]; T[10] = D[fk+2]; T[11] = D[fk+3]; qmul(D, fk, T, 8, T, 4); } }
      qrot(T, 0, D, fk, off[kt*3], off[kt*3+1], off[kt*3+2]); const t = tg[h]; t[0] = tx - T[0]; t[1] = ty - T[1]; t[2] = tz - T[2];
      const hk = (h ? B.RUpLeg : B.LUpLeg) * 3, dx = t[0] - P[hk], dz = t[2] - P[hk+2], dy = P[hk+1] - t[1], mx = (this.lenA + this.lenB) * .986, hd2 = dx*dx + dz*dz, reach = Math.sqrt(Math.max(.01, mx*mx - hd2)), nd_ = dy - reach; if (con) { if (nd_ > .055 * k && F.lock) { F.lock = false; F.held = 0; } need = Math.max(need, nd_); } }
    // 腿不夠長就把骨盆放低一點（平順）
    let nd = clamp(need, 0, .07 * k); nd = Math.min(nd, Math.max(0, .075 * k - this.drop), .9 * k * dt + nd * .25); this.drop += nd; if (nd <= 0) this.drop *= damp(.10, dt); if (nd > 0) { b.root[1] -= nd; for (let i = 0; i < NB; i++) P[i*3+1] -= nd; }
    for (let h = 0; h < 2; h++) this.legIK(h, tg[h]); this.commitLegs();
  }
  legIK(h, t) {
    const { b } = this, P = b.P, D = b.D, iu = h ? B.RUpLeg : B.LUpLeg, il = iu + 1, ift = iu + 2, A = this.lenA, C = this.lenB, hx = P[iu*3], hy = P[iu*3+1], hz = P[iu*3+2]; let dx = t[0] - hx, dy = t[1] - hy, dz = t[2] - hz; const d0 = Math.hypot(dx, dy, dz), Lm = A + C, da = Lm * .965, d = d0 < da ? Math.max(.2, d0) : da + Lm * .033 * (1 - Math.exp(-(d0 - da) / (Lm * .033))); dx /= d0; dy /= d0; dz /= d0;
    // 膝蓋朝向：看片段原本「髖→踝」那條線，膝蓋偏向哪邊，再跟著目標方向一起轉（腳被移開很多時膝蓋也不會翻面）；腿快打直時改用大腿正前方
    let ax = P[ift*3] - hx, ay = P[ift*3+1] - hy, az = P[ift*3+2] - hz; const al = Math.hypot(ax, ay, az) || 1; ax /= al; ay /= al; az /= al; let ox = P[il*3] - hx, oy = P[il*3+1] - hy, oz = P[il*3+2] - hz, q = ox*ax + oy*ay + oz*az; ox -= ax*q; oy -= ay*q; oz -= az*q; const m0 = Math.hypot(ox, oy, oz) || 1e-6, w = smooth(.03, .13, m0 / A) / m0;
    qrot(T, 0, D, iu*4, 0, 0, 1); let zx = T[0], zy = T[1], zz = T[2]; q = zx*ax + zy*ay + zz*az; zx -= ax*q; zy -= ay*q; zz -= az*q; const zl = (1 - w * m0) / (Math.hypot(zx, zy, zz) || 1); ox = ox * w + zx * zl; oy = oy * w + zy * zl; oz = oz * w + zz * zl; qbetween(T, 4, ax, ay, az, dx, dy, dz); qrot(T, 0, T, 4, ox, oy, oz); ox = T[0]; oy = T[1]; oz = T[2]; q = ox*dx + oy*dy + oz*dz; ox -= dx*q; oy -= dy*q; oz -= dz*q; const ol = Math.hypot(ox, oy, oz) || 1;
    const x = (A*A - C*C + d*d) / (2*d), hh = Math.sqrt(Math.max(0, A*A - x*x)) / ol, kx = dx*x + ox*hh, ky = dy*x + oy*hh, kz = dz*x + oz*hh; qrot(T, 0, D, iu*4, 0, -1, 0); qbetween(T, 4, T[0], T[1], T[2], kx, ky, kz); T[8] = D[iu*4]; T[9] = D[iu*4+1]; T[10] = D[iu*4+2]; T[11] = D[iu*4+3]; qmul(D, iu*4, T, 4, T, 8); qnorm(D, iu*4);
    qrot(T, 0, D, il*4, 0, -1, 0); qbetween(T, 4, T[0], T[1], T[2], dx*d - kx, dy*d - ky, dz*d - kz); T[8] = D[il*4]; T[9] = D[il*4+1]; T[10] = D[il*4+2]; T[11] = D[il*4+3]; qmul(D, il*4, T, 4, T, 8); qnorm(D, il*4);
    P[il*3] = hx + kx; P[il*3+1] = hy + ky; P[il*3+2] = hz + kz; P[ift*3] = hx + dx*d; P[ift*3+1] = hy + dy*d; P[ift*3+2] = hz + dz*d; const kt = ift + 1, o = b.c.off; qrot(T, 0, D, ift*4, o[kt*3], o[kt*3+1], o[kt*3+2]); P[kt*3] = P[ift*3] + T[0]; P[kt*3+1] = P[ift*3+1] + T[1]; P[kt*3+2] = P[ift*3+2] + T[2];
  }
  commitLegs() { }
  clipToe(h, o) { const db = this.db, m = this.mir, i = clamp(Math.round(this.f), 0, db.N - 1), X = db.X, C = db.C, w = i * 21 + ((h ^ (m ? 1 : 0)) ? 12 : 9), rx = X[i*C+69] / 2000, rz = X[i*C+70] / 2000, a = X[i*C+71] / 10000, dx = db.W[w] - rx, dz = db.W[w+2] - rz, c = Math.cos(a), s = Math.sin(a), lx = (c * dx - s * dz) * (m ? -1 : 1) * this.k, lz = (s * dx + c * dz) * this.k, y = this.root.yaw, c2 = Math.cos(y), s2 = Math.sin(y); o[0] = this.root.x + c2 * lx + s2 * lz; o[1] = this.root.z - s2 * lx + c2 * lz; }
}
// 集合：依片段標籤挑可搜尋的幀
export function buildSets(db) {
  const W = [1, 1.5, .75, 1, 1, 0, 0, 0], mk = (fn, w, end = 8) => { const l = []; for (const m of [false, true]) for (const c of db.clips) for (let i = c.s; i < c.e - end; i++) if (fn(c, i, m)) l.push([i, m]); return db.makeSet(l, w); };
  const mv = i => { const c = db.clips[db.cid[i]], a = Math.max(c.s, i - 3), b = Math.min(c.e - 1, i + 3); return Math.hypot(db.X[b*db.C+69] - db.X[a*db.C+69], db.X[b*db.C+70] - db.X[a*db.C+70]) / 2000 * 30 / Math.max(1, b - a); };   // 這一格的移動速度
  const S = { ready: mk((c, i) => c.t === 'R' || (c.t === 'F' && mv(i) > .4), W, 5), recv: mk((c, i) => c.t === 'R' || (c.t === 'F' && mv(i) > 1.2), W, 5), rest: mk((c, i) => c.t === 'W' || (c.t === 'F' && mv(i) > .4), W, 5), free: mk(c => c.t === 'F', W), def: mk(c => c.t === 'G', W, 6), hold: mk(c => c.t === 'H', W), tri: mk(c => c.t === 'T', W, 5) };
  const SA = {}, stopAt = c => { if (SA[c.n] == null) { let i = c.s + 8; while (i < c.e - 6 && mv(i) > .3) i++; SA[c.n] = i; } return SA[c.n]; };   // 急停片段用到快停下來為止，之後交給原地運球
  const D = (hand, m) => (c, i, mir) => { if (c.t !== 'D' || !c.ev) return false; const h = db.bh[i]; if (!h || (mir ? 3 - h : h) !== hand) return false; if (db.xs[i]) return false; if (c.n.startsWith('dStop') ? i > stopAt(c) : c.n !== 'dIdle' && mv(i) < .3 && db.X[i * db.C + 67] / 4000 > .93) return false; /* 站著運球一律用膝蓋彎的站姿 */ const v = c.ev, e = i - c.s; return e <= v[v.length-1][2] + 10; };
  const WD = [1, 1.5, .7, .9, 1, .8, .5, 1.1]; S.dribR = mk(D(2), WD, 5); S.dribL = mk(D(1), WD, 5);
  const WM = [.8, .8, .9, 1, 1.1, .8, .4, .8], M = { x: [[], []], l: [[], []], b: [[], []], s: [[], []] }; for (const c of db.clips) if (c.t === 'D' && c.ev) c.ev.forEach((v, k) => { if (v.length < 5) return; const h = v[1] === 'R' ? 1 : 0, a = Math.max(c.s, c.s + v[0] - 12, k ? c.s + c.ev[k-1][2] : 0); for (let i = Math.ceil(a); i < c.s + v[0] - 1; i++) { M[v[4]][h].push([i, false]); M[v[4]][1 - h].push([i, true]); } });
  S.mv = {}; for (const t in M) S.mv[t] = M[t].map(l => l.length ? db.makeSet(l, WM) : null);
  S.low = mk((c, i) => c.t === 'G' && db.X[i * db.C + 67] / 4000 < .945, W, 6); return S;
}
