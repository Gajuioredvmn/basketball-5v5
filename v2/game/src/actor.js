// 球員演出層：持球／運球的球路、手臂 IK、手指、視線，疊在動作核心之上
import { NB, B, XP, clamp, lerp, smooth, wrap, damp, qmul, qmulinv, qinvmul, qrot, qnorm, qbetween, qlog, qexp } from './skel.js';
import { Body } from './chars.js'; import { Animator } from './animator.js';
export const BR = .12; const G = 9.81, T = new Float32Array(16), PO = [[.088, -.022, .012], [-.088, -.022, .012]];
export class Actor {
  constructor(db, char, mat, sets, seed = 0) {
    this.db = db; this.body = new Body(char, mat); this.an = new Animator(db, this.body, sets, seed); this.k = this.an.k; this.sets = sets; this.hand = 1; this.mode = 'free';
    this.bl = { on: false, m: 'none', x: 0, y: 1, z: 0, ox: 0, oy: 0, oz: 0, fly: false, up: false, spin: 0, h: 1 }; this.look = null; this.ly = 0; this.lp = 0; this.reach = [null, null]; this.rw = [0, 0]; this.rp = [new Float32Array(3), new Float32Array(3)]; this.ev = null; this.fp = ['relax', 'relax']; this.holdW = 0;
    const o = char.off; this.aA = Math.hypot(o[B.LForeArm*3], o[B.LForeArm*3+1], o[B.LForeArm*3+2]); this.aB = Math.hypot(o[B.LHand*3], o[B.LHand*3+1], o[B.LHand*3+2]); this.po = PO.map(p => p.map(v => v * this.k)); this.tmp = {};
  }
  get x() { return this.an.root.x; } get z() { return this.an.root.z; } get yaw() { return this.an.root.yaw; }
  setMode(m) { const s = m === 'drib' ? (this.hand ? 'dribR' : 'dribL') : m; if (this.an.set !== this.sets[s]) { this.an.set = this.sets[s]; if (!this.an.act) this.an.want = true; } this.mode = m; }
  // ---- 球權 ----
  take(x, y, z, m) { const b = this.bl; b.on = true; b.m = m; b.ox = b.oy = b.oz = 0; b.x = x; b.y = y; b.z = z; b.fly = false; b.fresh = .001; }
  drop() { this.bl.on = false; this.bl.m = 'none'; this.bl.fly = false; }
  palm(h, o, i = 0) { const b = this.body, k = h ? B.RHand : B.LHand, p = this.po[h]; qrot(T, 0, b.D, k*4, p[0], p[1], p[2]); o[i] = b.P[k*3] + T[0]; o[i+1] = b.P[k*3+1] + T[1]; o[i+2] = b.P[k*3+2] + T[2]; return o; }
  inHand(h, o) { const p = this._p || (this._p = new Float32Array(3)); this.palm(h, p); qrot(T, 0, this.body.D, (h ? B.RHand : B.LHand) * 4, 0, -1, 0); let x = T[0] * .55, y = T[1] * .55 - .45, z = T[2] * .55; const l = Math.hypot(x, y, z) || 1; o[0] = p[0] + x / l * BR; o[1] = p[1] + y / l * BR; o[2] = p[2] + z / l * BR; return o; }
  update(dt) {
    const an = this.an, b = this.body, bl = this.bl; an.update(dt); this.headLook(dt); this.fp[0] = this.fp[1] = null; this.gr = [0, 0];
    if (bl.on) this.carry(dt); this.reachArms(dt); for (let h = 0; h < 2; h++) b.setFingers(h, this.fp[h] || (this.rw[h] > .4 ? 'open' : 'relax'), 1 - damp(.045, dt)); b.skin();
  }
  carry(dt) {
    const { an, bl, db, k } = this, i = clamp(Math.round(an.f), 0, db.N - 1), c = db.clips[db.cid[i]], q = this._q || (this._q = new Float32Array(3)), px = bl.x, py = bl.y, pz = bl.z; let s = db.bs[i];
    if (bl.m === 'path' && this.path) { const w = this.path(dt, q); if (bl.src !== 'p') { bl.ox = bl.x - q[0]; bl.oy = bl.y - q[1]; bl.oz = bl.z - q[2]; bl.src = 'p'; } bl.fly = false; this.settle(q, dt, .035); const y = an.root.yaw, cs = Math.cos(y), sn = Math.sin(y);
      for (let h = 0; h < 2; h++) { const wt = h ? w.r : w.l; if (wt < .05) continue; const g = h ? -1 : 1, one = (h ? w.l : w.r) < .5; let dx, dy, dz; if (w.dir) { dx = w.dir[0]; dy = w.dir[1]; dz = w.dir[2]; if (!one) { dx += cs * g * .8; dz -= sn * g * .8; } } else { const u = w.up; dx = lerp(cs * g, one ? -sn * .5 : cs * g * .75 - sn * .4, u); dy = lerp(h ? .1 : -.1, one ? -.85 : -.45, u); dz = lerp(-sn * g, one ? -cs * .5 : -sn * g * .75 - cs * .4, u); } const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; this.palmTo(h, bl.x + dx * BR, bl.y + dy * BR, bl.z + dz * BR, -dx, -dy, -dz, wt); this.fp[h] = 'ball'; }
    } else if (bl.m === 'drib' && s) { if (s < 3 && an.mir) s = 3 - s;
      if (s < 3) { const h = s - 1; this.inHand(h, q); if (bl.fly || bl.h !== h) { bl.ox = bl.x - q[0]; bl.oy = bl.y - q[1]; bl.oz = bl.z - q[2]; bl.fly = false; bl.h = h; this.hand = h; this.ev && this.ev('catch', h); } this.settle(q, dt, .035); this.grip(h, 1, dt); this.fp[h] = 'ball'; }
      else this.fly(dt, i, c, q);
    } else if (an.act && c.b != null && bl.m !== 'hold2') { // 動作片段裡錄到的球
      const o = db.ball(an.f, an.mir, this.tmp), y = an.root.yaw, cs = Math.cos(y), sn = Math.sin(y); if (o.wl + o.wr <= .02) this.holdBall(dt, q); else { let X = 0, Y = 0, Z = 0, W = 0; const pr = this._r || (this._r = new Float32Array(3)), pp = this._pp || (this._pp = new Float32Array(3));
          for (let h = 0; h < 2; h++) { const w = h ? o.wr : o.wl; if (w < .02) continue; db.palmAt(i, an.mir, h, pr); this.palm(h, pp); const dx = (o.x - pr[0]) * k, dy = (o.y - pr[1]) * k, dz = (o.z - pr[2]) * k; X += w * (pp[0] + cs * dx + sn * dz); Y += w * (pp[1] + dy); Z += w * (pp[2] - sn * dx + cs * dz); W += w; } q[0] = X / W; q[1] = Y / W; q[2] = Z / W; this.mark(q); this.settle(q, dt, .04); this.grip(0, o.wl, dt); this.grip(1, o.wr, dt); if (o.wl > .3) this.fp[0] = 'ball'; if (o.wr > .3) this.fp[1] = 'ball'; }
    } else this.holdBall(dt, q);
    if (dt > 0) { bl.vx = (bl.x - px) / dt; bl.vy = (bl.y - py) / dt; bl.vz = (bl.z - pz) / dt; }
  }
  mark(q) { const bl = this.bl; if (bl.src !== 'g') { bl.ox = bl.x - q[0]; bl.oy = bl.y - q[1]; bl.oz = bl.z - q[2]; bl.src = 'g'; } bl.fly = false; }
  settle(q, dt, hl) { const bl = this.bl, e = damp(hl, dt); bl.ox *= e; bl.oy *= e; bl.oz *= e; bl.x = q[0] + bl.ox; bl.y = Math.max(BR, q[1] + bl.oy); bl.z = q[2] + bl.oz; }
  // 雙手持球（沒運球）：停步時用真人持球姿勢，移動時收在胸腹前
  holdBall(dt, q) { const { an, bl, k, body } = this, set = an.set === this.sets.hold && !an.act, a = this._a || (this._a = new Float32Array(3)), c = this._c || (this._c = new Float32Array(3)); this.palm(0, a); this.palm(1, c); const y = an.root.yaw, sn = Math.sin(y), cs = Math.cos(y), P = body.P, u = B.UpperChest * 3; this.holdW = lerp(set ? 0 : 1, this.holdW, damp(.08, dt)); const hx = P[u] + sn * .34 * k - cs * .02, hy = P[u+1] - .22 * k + (this.holdY || 0) * k, hz = P[u+2] + cs * .34 * k + sn * .02, w = this.holdW;
    q[0] = lerp((a[0] + c[0]) / 2, hx, w); q[1] = lerp((a[1] + c[1]) / 2, hy, w); q[2] = lerp((a[2] + c[2]) / 2, hz, w); if (bl.src !== 'h') { bl.ox = bl.x - q[0]; bl.oy = bl.y - q[1]; bl.oz = bl.z - q[2]; bl.src = 'h'; } bl.fly = false; this.settle(q, dt, .055); const sx = cs, sz = -sn;   // 角色左邊
    for (let h = 0; h < 2; h++) { const g = h ? -1 : 1, p = h ? c : a; let dx = lerp(p[0] - bl.x, sx * g, w), dy = lerp(p[1] - bl.y, h ? .15 : -.1, w), dz = lerp(p[2] - bl.z, sz * g, w); const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; this.palmTo(h, bl.x + dx * BR, bl.y + dy * BR, bl.z + dz * BR, -dx, -dy, -dz, 1); this.fp[h] = 'ball'; } }
  // 手掌貼到球面
  grip(h, w) { if (w < .05) return; const bl = this.bl, p = this._g || (this._g = new Float32Array(3)); this.palm(h, p); let dx = p[0] - bl.x, dy = p[1] - bl.y, dz = p[2] - bl.z; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; this.palmTo(h, bl.x + dx * BR, bl.y + dy * BR, bl.z + dz * BR, -dx, -dy, -dz, w); }
  // 球離手 → 彈地 → 回到（同一隻或另一隻）手：依物理算彈跳，時間對準真人接球的那一刻
  fly(dt, i, c, q) {
    const { an, bl, db, k } = this, v = c.ev[db.be[i]], cf = c.s + v[2], g = (v[3] === 'R' ? 1 : 0) ^ (an.mir ? 1 : 0), r = an.root; if (!bl.fly) { bl.fly = true; bl.up = false; bl.from = bl.h; this.ev && this.ev('push', bl.h); } bl.to = g; bl.src = 'f';
    const j = Math.min(Math.round(cf), c.e - 1), D = db.rootDelta(i, j, an.mir, this._d || (this._d = {})), p = db.palmAt(j, an.mir, g, this._pa || (this._pa = new Float32Array(3))), c1 = Math.cos(D.yaw), s1 = Math.sin(D.yaw), lx = D.x * an.stride + c1 * p[0] + s1 * p[2], lz = D.z * an.stride - s1 * p[0] + c1 * p[2], cs = Math.cos(r.yaw), sn = Math.sin(r.yaw), x1 = r.x + (cs * lx + sn * lz) * k, z1 = r.z + (-sn * lx + cs * lz) * k, y1 = Math.max(BR + .1, p[1] * k - BR * .95), Tm = Math.max(dt * .5, (cf - an.f) / 30 / Math.max(.5, an.rate));
    if (Tm <= dt) { bl.x = x1; bl.y = y1; bl.z = z1; return; } bl.x += (x1 - bl.x) * dt / Tm; bl.z += (z1 - bl.z) * dt / Tm;
    if (!bl.up) { let a = .012, e = Tm * .85, tb; const R = BR, y = bl.y; for (let n = 0; n < 18; n++) { tb = (a + e) / 2; const vi = (y - R) / tb + .5 * G * tb, u = Tm - tb, yT = R + .84 * vi * u - .5 * G * u * u; if (yT > y1) a = tb; else e = tb; } if (tb <= dt) { bl.up = true; bl.y = R; this.ev && this.ev('bounce', bl.x, bl.z); } else { const vd = (y - R) / tb - .5 * G * tb; bl.y = Math.max(R, y - vd * dt - .5 * G * dt * dt); } }
    else { const vu = (y1 - bl.y + .5 * G * Tm * Tm) / Tm; bl.y = Math.max(BR, bl.y + vu * dt - .5 * G * dt * dt); }
    // 接球手伸去迎球、推球手跟著往下
    const near = smooth(.2, .04, Tm); if (near > .05 && bl.up) { this.fp[g] = 'open'; } this.fp[bl.from] = this.fp[bl.from] || 'open';
  }
  // ---- 手臂 ----
  palmTo(h, x, y, z, nx, ny, nz, w = 1, orient = 1) { const b = this.body, D = b.D, k = h ? B.RHand : B.LHand, kf = k - 1, p = this.po[h]; if (orient > 0 && nx != null) { qrot(T, 0, D, k*4, 0, -1, 0); qbetween(T, 4, T[0], T[1], T[2], nx, ny, nz); let a = 2 * Math.acos(clamp(T[7], -1, 1)); const m = clamp(w * orient) * Math.min(1, 1.1 / Math.max(a, 1e-3)), s = Math.sin(a / 2) || 1, q = Math.sin(a * m / 2) / s; T[8] = T[4] * q; T[9] = T[5] * q; T[10] = T[6] * q; T[11] = Math.cos(a * m / 2); T[12] = D[k*4]; T[13] = D[k*4+1]; T[14] = D[k*4+2]; T[15] = D[k*4+3]; qmul(D, k*4, T, 8, T, 12); qnorm(D, k*4); }
    qrot(T, 0, D, k*4, p[0], p[1], p[2]); this.armIK(h, x - T[0], y - T[1], z - T[2], w); }
  armIK(h, tx, ty, tz, w = 1) {
    const b = this.body, D = b.D, P = b.P, ia = h ? B.RArm : B.LArm, ie = ia + 1, iw = ia + 2, A = this.aA, C = this.aB, sx = P[ia*3], sy = P[ia*3+1], sz = P[ia*3+2]; if (w < 1) { tx = lerp(P[iw*3], tx, w); ty = lerp(P[iw*3+1], ty, w); tz = lerp(P[iw*3+2], tz, w); }
    let dx = tx - sx, dy = ty - sy, dz = tz - sz; const d0 = Math.hypot(dx, dy, dz) || 1e-4, d = clamp(d0, .12, (A + C) * .995); dx /= d0; dy /= d0; dz /= d0; let ox = P[ie*3] - sx, oy = P[ie*3+1] - sy, oz = P[ie*3+2] - sz, q = ox*dx + oy*dy + oz*dz; ox -= dx*q; oy -= dy*q; oz -= dz*q; let ol = Math.hypot(ox, oy, oz);
    // 手肘方向：以目前手肘為主，太直時用「往下往外」
    const yw = this.an.root.yaw, g = h ? -1 : 1; let ex = Math.cos(yw) * g * .5 - Math.sin(yw) * .35, ey = -.8, ez = -Math.sin(yw) * g * .5 - Math.cos(yw) * .35; q = ex*dx + ey*dy + ez*dz; ex -= dx*q; ey -= dy*q; ez -= dz*q; const el = Math.hypot(ex, ey, ez) || 1, mw = smooth(.10, .03, ol); ox = lerp(ox / (ol || 1), ex / el, mw); oy = lerp(oy / (ol || 1), ey / el, mw); oz = lerp(oz / (ol || 1), ez / el, mw); ol = Math.hypot(ox, oy, oz) || 1;
    const x = (A*A - C*C + d*d) / (2*d), hh = Math.sqrt(Math.max(0, A*A - x*x)) / ol, kx = dx*x + ox*hh, ky = dy*x + oy*hh, kz = dz*x + oz*hh;
    qbetween(T, 0, P[ie*3] - sx, P[ie*3+1] - sy, P[ie*3+2] - sz, kx, ky, kz); T[4] = D[ia*4]; T[5] = D[ia*4+1]; T[6] = D[ia*4+2]; T[7] = D[ia*4+3]; qmul(D, ia*4, T, 0, T, 4); qnorm(D, ia*4);
    const o = b.c.off; T[4] = D[ie*4]; T[5] = D[ie*4+1]; T[6] = D[ie*4+2]; T[7] = D[ie*4+3]; qmul(T, 8, T, 0, T, 4); qrot(T, 12, T, 8, o[iw*3], o[iw*3+1], o[iw*3+2]); qbetween(T, 0, T[12], T[13], T[14], dx*d - kx, dy*d - ky, dz*d - kz); qmul(D, ie*4, T, 0, T, 8); qnorm(D, ie*4);
    P[ie*3] = sx + kx; P[ie*3+1] = sy + ky; P[ie*3+2] = sz + kz; P[iw*3] = sx + dx*d; P[iw*3+1] = sy + dy*d; P[iw*3+2] = sz + dz*d;
  }
  // 伸手（接球、抄截、干擾、封阻）：reach[h] = { x, y, z, w, n:[朝向] }
  reachArms(dt) { for (let h = 0; h < 2; h++) { const R = this.reach[h], p = this.rp[h]; if (R) { const n = this.rw[h] < .02 ? 1 : 1 - damp(R.hl || .03, dt); p[0] += (R.x - p[0]) * n; p[1] += (R.y - p[1]) * n; p[2] += (R.z - p[2]) * n; if (R.n) this.rn = this.rn || [[0, 0, 1], [0, 0, 1]], this.rn[h] = R.n; } const tw = R ? R.w : 0; this.rw[h] = lerp(tw, this.rw[h], damp(R ? .05 : .09, dt)); if (this.rw[h] > .02) { const n = this.rn && this.rn[h]; this.palmTo(h, p[0], p[1], p[2], n ? n[0] : null, n && n[1], n && n[2], this.rw[h], .8); } } }
  headLook(dt) {
    const b = this.body, D = b.D, P = b.P, L = this.look, u = B.UpperChest, hd = B.Head, nk = B.Neck; let ty = 0, tp = 0; if (L) { qinvmul; const dx = L.x - P[hd*3], dy = L.y - P[hd*3+1] - .1, dz = L.z - P[hd*3+2], f = this._f || (this._f = new Float32Array(3)); qrot(f, 0, D, hd*4, 0, 0, 1); const cy = Math.atan2(f[0], f[2]), cp = Math.asin(clamp(f[1], -1, 1)); qrot(f, 0, D, u*4, 0, 0, 1); const by = Math.atan2(f[0], f[2]); let wy = Math.atan2(dx, dz); const rel = clamp(wrap(wy - by), -1.15, 1.15); ty = wrap(by + rel - cy) * (L.w ?? .9); tp = clamp(Math.atan2(dy, Math.hypot(dx, dz)) - cp, -.5, .55) * (L.w ?? .9); }
    const e = damp(.09, dt); this.ly = lerp(clamp(ty, -1.3, 1.3), this.ly, e); this.lp = lerp(tp, this.lp, e); if (Math.abs(this.ly) + Math.abs(this.lp) < .01) return;
    for (const [j, w] of [[nk, .42], [hd, .58]]) { const a = this.ly * (j === hd ? 1 : w), pch = -this.lp * (j === hd ? 1 : w); qrot(T, 0, D, hd*4, 1, 0, 0); const ax = T[0], az = T[2], l = Math.hypot(ax, az) || 1; T[0] = 0; T[1] = Math.sin(a / 2); T[2] = 0; T[3] = Math.cos(a / 2); const s = Math.sin(pch / 2); T[4] = ax / l * s; T[5] = 0; T[6] = az / l * s; T[7] = Math.cos(pch / 2); qmul(T, 8, T, 0, T, 4); T[12] = D[j*4]; T[13] = D[j*4+1]; T[14] = D[j*4+2]; T[15] = D[j*4+3]; qmul(D, j*4, T, 8, T, 12); qnorm(D, j*4); if (j === nk) { const o = b.c.off; qrot(T, 0, D, nk*4, o[hd*3], o[hd*3+1], o[hd*3+2]); P[hd*3] = P[nk*3] + T[0]; P[hd*3+1] = P[nk*3+1] + T[1]; P[hd*3+2] = P[nk*3+2] + T[2]; } }
  }
}
