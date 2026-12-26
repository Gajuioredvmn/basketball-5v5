// 籃網：真的一條一條繩子編成的菱形網（12 個掛勾、8 圈繩結），用質點和繩長限制模擬：球進去會被撐開、往下拉長，離開後整個往上翻再彈下來
import * as THREE from 'three';
import { BALL_R, RIM_R, RIM_H, BASKET_X, BOARD_X } from './const.js';
const N = 12, K = 8, CNT = N * K, PR = [.2265, .206, .181, .157, .139, .129, .125, .129], PY = [-.013, -.088, -.145, -.200, -.254, -.308, -.362, -.418], RB = BALL_R + .0055;
const idx = (k, i) => k * N + ((i % N) + N) % N, CORD = []; for (let k = 0; k < K - 1; k++) for (let i = 0; i < N; i++) { CORD.push([idx(k, i), idx(k + 1, i)], [idx(k, i), idx(k + 1, k % 2 ? i + 1 : i - 1)]); }
const M = new THREE.Matrix4(), U = new THREE.Vector3(), V = new THREE.Vector3(), W = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), RT = new THREE.Vector3(1, 0, 0);
export class Net {
  constructor(s, parent) {
    this.s = s; this.cx = s * BASKET_X; this.p = new Float32Array(CNT * 3); this.q = new Float32Array(CNT * 3); this.v = new Float32Array(CNT * 3); this.r0 = new Float32Array(CNT * 3); this.on = 0; this.inn = false; this.rad = 0; this.b0 = [0, 0, 0]; this.kick_ = 0;
    for (let k = 0; k < K; k++) for (let i = 0; i < N; i++) { const a = (i + (k % 2) * .5) / N * Math.PI * 2, o = idx(k, i) * 3; this.r0[o] = Math.cos(a) * PR[k]; this.r0[o + 1] = PY[k]; this.r0[o + 2] = Math.sin(a) * PR[k]; } this.p.set(this.r0);
    this.L = CORD.map(([a, b]) => Math.hypot(this.r0[a*3] - this.r0[b*3], this.r0[a*3+1] - this.r0[b*3+1], this.r0[a*3+2] - this.r0[b*3+2]) * 1.02);
    const mat = new THREE.MeshStandardMaterial({ color: 0xf3f1ec, roughness: .86, emissive: 0x2f2f31 }); this.cord = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6, 1, true), mat, CORD.length); this.knot = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), mat, CNT);
    for (const m of [this.cord, this.knot]) { m.frustumCulled = false; m.layers.enable(1); m.layers.enable(5); m.position.set(this.cx, RIM_H, 0); parent.add(m); } this.draw(.004);
  }
  // u：往上翻的力道（一般進球 1.5、灌籃 3.3）
  kick(u) { this.kick_ = Math.max(this.kick_, u); this.on = 2.2; }
  // body：靠近籃網的手、前臂、頭（世界座標球 [x, y, z, 半徑]）——手揮過去網子會被撥開，不會直接穿過去
  step(dt, ball, tilt, body) {
    if (!(dt > 1e-4)) return; const H = this.H || (this.H = []); H.length = 0; if (body) for (const b of body) { const x = b[0] - this.cx, y = b[1] - RIM_H, z = b[2]; if (Math.abs(x) < .42 && Math.abs(z) < .42 && y < .05 && y > -.62) H.push([x, y, z, b[3] + .006]); } if (H.length) this.on = Math.max(this.on, 1.2);
    const p = this.p, q = this.q, v = this.v, r0 = this.r0, bx = ball.pos.x - this.cx, by = ball.pos.y - RIM_H, bz = ball.pos.z, near = Math.abs(bx) < .6 && Math.abs(bz) < .6 && by < .4 && by > -.9, hx = this.s * (BOARD_X - .02) - this.cx, c = Math.cos(tilt), sn = Math.sin(tilt); if (Math.abs(tilt - (this.tl || 0)) > .002) this.on = Math.max(this.on, .8); this.tl = tilt; if (near) this.on = Math.max(this.on, 1.4);
    if (this.on <= 0) { this.b0[0] = bx; this.b0[1] = by; this.b0[2] = bz; this.inn = false; return; } this.on -= dt; const n = Math.max(1, Math.min(6, Math.ceil(dt * 150))), h = dt / n, B = this.b0, far = Math.hypot(bx - B[0], by - B[1], bz - B[2]) > 1; if (far) { B[0] = bx; B[1] = by; B[2] = bz; }
    for (let i = 0; i < N; i++) { const o = i * 3, dx = r0[o] - hx, dy = r0[o+1]; p[o] = hx + dx * c - dy * sn; p[o+1] = dx * sn + dy * c; p[o+2] = r0[o+2]; }
    for (let st = 1; st <= n; st++) {
      const X = B[0] + (bx - B[0]) * st / n, Y = B[1] + (by - B[1]) * st / n, Z = B[2] + (bz - B[2]) * st / n, dX = (bx - B[0]) / n, dY = (by - B[1]) / n, dZ = (bz - B[2]) / n, inside = near && Math.hypot(X, Z) < .22 && Y < .05 && Y > -.52; if (inside) this.inn = true; else if (this.inn && (Y < -.44 || !near)) { this.inn = false; const sp = Math.min(9, Math.hypot(dX, dY, dZ) / h); this.kick_ = Math.max(this.kick_, .75 + sp * .16); }
      if (this.kick_ > 0 && !inside && !this.inn) { const u = this.kick_; this.kick_ = 0; for (let k = 1; k < K; k++) { const w = Math.pow(k / (K - 1), 1.5); for (let i = 0; i < N; i++) { const o = idx(k, i) * 3, rn = .82 + Math.random() * .36, l = Math.hypot(p[o], p[o+2]) || 1; v[o+1] += u * w * rn; v[o] -= p[o] / l * u * w * .16 * rn; v[o+2] -= p[o+2] / l * u * w * .16 * rn; } } }
      for (let a = N; a < CNT; a++) { const o = a * 3, k = a / N | 0, ks = 46 + (K - k) * 9, cd = 2.3; q[o] = p[o]; q[o+1] = p[o+1]; q[o+2] = p[o+2]; v[o] += ((r0[o] - p[o]) * ks - v[o] * cd) * h; v[o+1] += ((r0[o+1] - p[o+1]) * ks * .55 - 2.6 - v[o+1] * cd) * h; v[o+2] += ((r0[o+2] - p[o+2]) * ks - v[o+2] * cd) * h; p[o] += v[o] * h; p[o+1] += v[o+1] * h; p[o+2] += v[o+2] * h; }
      for (let it = 0; it < 5; it++) {
        // All coordinates here are local to a hoop. Compare squared
        // distances first, then solve only taut cords and penetrating knots.
        for(let e=0;e<CORD.length;e++){
          const i=CORD[e][0]*3,j=CORD[e][1]*3;
          const dx=p[j]-p[i],dy=p[j+1]-p[i+1],dz=p[j+2]-p[i+2];
          const d2=dx*dx+dy*dy+dz*dz,L=this.L[e];
          if(d2<=L*L)continue;
          const d=Math.sqrt(d2),f=(d-L)/d*(i<N*3?.92:.46);
          if(i>=N*3){p[i]+=dx*f;p[i+1]+=dy*f;p[i+2]+=dz*f}
          p[j]-=dx*f;p[j+1]-=dy*f;p[j+2]-=dz*f;
        }
        if(near)for(let o=N*3;o<CNT*3;o+=3){
          const dx=p[o]-X,dy=p[o+1]-Y,dz=p[o+2]-Z,d2=dx*dx+dy*dy+dz*dz;
          if(d2>=RB*RB || d2<=1e-10)continue;
          const d=Math.sqrt(d2),f=(RB-d)/d;
          p[o]+=dx*f;p[o+1]+=dy*f;p[o+2]+=dz*f;
          if(it===0){
            p[o]+=(dX-(p[o]-q[o]))*.20;
            p[o+1]+=(dY-(p[o+1]-q[o+1]))*.34;
            p[o+2]+=(dZ-(p[o+2]-q[o+2]))*.20;
          }
        }
      }
      for(let i=0;i<H.length;i++){
        const b=H[i],r=b[3];
        for(let o=N*3;o<CNT*3;o+=3){
          const dx=p[o]-b[0],dy=p[o+1]-b[1],dz=p[o+2]-b[2],d2=dx*dx+dy*dy+dz*dz;
          if(d2>=r*r || d2<=1e-10)continue;
          const d=Math.sqrt(d2),f=(r-d)/d;
          p[o]+=dx*f;p[o+1]+=dy*f*.6;p[o+2]+=dz*f;
        }
      }
      for (let o = N * 3; o < CNT * 3; o++) { v[o] = Math.max(-7, Math.min(7, (p[o] - q[o]) / h)); }
    } B[0] = bx; B[1] = by; B[2] = bz; this.dirty = true;
    if (this.on <= 0) { let e = 0; for (let o = N * 3; o < CNT * 3; o++) e = Math.max(e, Math.abs(v[o])); if (e > .06) this.on = .3; else v.fill(0); }
  }
  // 遠看時繩子加粗到至少一個像素多，不會閃爍；近看就是真的繩子粗細
  draw(rad) {
    if (!this.dirty && Math.abs(rad - this.rad) < this.rad * .05) return; this.dirty = false; this.rad = rad; const p = this.p, m = M.elements;
    for (let e = 0; e < CORD.length; e++) { const i = CORD[e][0] * 3, j = CORD[e][1] * 3; V.set(p[j] - p[i], p[j+1] - p[i+1], p[j+2] - p[i+2]); const l = V.length() || 1e-5; U.crossVectors(V, Math.abs(V.y) < l * .95 ? UP : RT).normalize(); W.crossVectors(U, V).normalize(); m[0] = U.x * rad; m[1] = U.y * rad; m[2] = U.z * rad; m[3] = 0; m[4] = V.x; m[5] = V.y; m[6] = V.z; m[7] = 0; m[8] = W.x * rad; m[9] = W.y * rad; m[10] = W.z * rad; m[11] = 0; m[12] = (p[i] + p[j]) / 2; m[13] = (p[i+1] + p[j+1]) / 2; m[14] = (p[i+2] + p[j+2]) / 2; m[15] = 1; this.cord.setMatrixAt(e, M); }
    const kr = rad * 1.75; for (let a = 0; a < CNT; a++) { const o = a * 3; M.makeScale(kr, kr, kr); m[12] = p[o]; m[13] = p[o+1]; m[14] = p[o+2]; this.knot.setMatrixAt(a, M); } this.cord.instanceMatrix.needsUpdate = this.knot.instanceMatrix.needsUpdate = true;
  }
}
