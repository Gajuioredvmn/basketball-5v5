// 動作資料庫：解碼、取樣（含左右鏡像）、動作匹配（motion matching）搜尋
import { inflateSync } from 'fflate';
import { len4, NB, B, PARENT, MIRROR, LEG, qmul, qrot, clamp, wrap } from './skel.js';
export const OFF = new Float32Array([0,0,0, 0,.125,0, 0,.125,0, 0,.129,0, 0,.088,0, 0,.075,0, .038,.037,0, .152,0,-.018, .270,0,0, .274,0,0, -.038,.037,0, -.152,0,-.018, -.270,0,0, -.274,0,0, .099,-.100,0, 0,-.407,0, 0,-.376,0, 0,-.106,.100, -.099,-.100,0, 0,-.407,0, 0,-.376,0, 0,-.106,.100]);
const T = new Float32Array(8), HZ = [10, 20, 30], FD = 31;   // 未來 0.33／0.67／1.0 秒
// 每格特徵：軌跡位置 6、軌跡方向 6、左右腳位置 6、左右腳速度 6、骨盆速度 3、運球手高度與速度 2、球的節奏 2
const GROUPS = [[0, 6], [6, 6], [12, 6], [18, 6], [24, 3], [27, 1], [28, 1], [29, 2]];
export class MoDB {
  constructor(ab) {
    const jl = new DataView(ab).getUint32(0, true), js = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 4, jl))), raw = inflateSync(new Uint8Array(ab, 4 + jl)), N = this.N = js.N, C = this.C = js.C, X = this.X = new Int16Array(N * C);
    for (let c = 0; c < C; c++) { let a = 0; for (let i = 0; i < N; i++) { const z = raw[c * N + i] | raw[(C + c) * N + i] << 8; a = (a + ((z >>> 1) ^ -(z & 1))) << 16 >> 16; X[i * C + c] = a; } }
    this.K = raw.slice(2 * C * N, 2 * C * N + N); const M = js.M || 0, o0 = 2 * C * N + N, BL = this.BL = new Int16Array(M * 3); for (let c = 0; c < 3; c++) { let a = 0; for (let i = 0; i < M; i++) { const z = raw[o0 + c * M + i] | raw[o0 + (3 + c) * M + i] << 8; a = (a + ((z >>> 1) ^ -(z & 1))) << 16 >> 16; BL[i * 3 + c] = a; } } this.WB = raw.slice(o0 + 6 * M, o0 + 7 * M); this.clips = js.clips; this.by = {}; this.cid = new Uint16Array(N); js.clips.forEach((c, k) => { this.by[c.n] = c; c.e = c.s + c.l; c.id = k; this.cid.fill(k, c.s, c.e); });
    this.addReversed(c => c.t === 'G' && c.n !== 'dStance');
    this.prep();
  }
  // 防守腳步倒著播也收進庫。錄到的防守動作幾乎都是左右滑步和往斜前方，「從蹲低站定往後退、往斜後方退」一段都沒有：
  // 對方往裡切、防守者該往後退的時候，挑不到接得上的動作就站在原地。倒退走的關節動作幾乎就是往前走倒過來放，滑步的「停」倒過來就是「起步」，
  // 腳踩在地上的那幾格倒過來一樣是踩著的，不會滑。只有這幾段（約 1300 格，不到全庫的 2%），載入時在記憶體裡做，檔案不變大
  addReversed(pickClip) {
    const { C } = this, L = this.clips.filter(pickClip), add = L.reduce((a, c) => a + c.l, 0), N = this.N, X = new Int16Array((N + add) * C), K = new Uint8Array(N + add), cid = new Uint16Array(N + add); X.set(this.X); K.set(this.K); cid.set(this.cid); let s = N;
    for (const c of L) {
      const r = { n: c.n + '~', t: c.t, s, l: c.l, e: s + c.l, id: this.clips.length, i: {}, bad: c.bad && c.bad.map(([a, b]) => [c.l - 1 - b, c.l - 1 - a]) };
      for (let i = 0; i < c.l; i++) { const f = c.e - 1 - i; X.set(this.X.subarray(f * C, f * C + C), (s + i) * C); K[s + i] = this.K[f]; }
      cid.fill(r.id, s, s + c.l); this.clips.push(r); this.by[r.n] = r; s += c.l;
    }
    this.X = X; this.K = K; this.cid = cid; this.N = N + add;
  }
  // The previous sample only supplies translation and heading for the
  // root delta. The full pose (including contact bits) is still evaluated
  // at the new time and at both ends of every motion transition.
  sampleRoot(f, mir, o) {
    const { C } = this, c = this.clips[this.cid[clamp(f | 0, 0, this.N - 1)]], i = clamp(Math.floor(f), c.s, c.e - 1), j = Math.min(i + 1, c.e - 1), t = clamp(f - i), a = i * C, b = j * C, sg = mir ? -1 : 1;
    this.readRoot(a,b,t,sg,o);
    return o;
  }
  readRoot(a,b,t,sg,o) {
    const X=this.X;
    const ra = X[a+71] / 10000, rb = X[b+71] / 10000; o.rx = (X[a+69] * (1-t) + X[b+69] * t) / 2000 * sg; o.rz = (X[a+70] * (1-t) + X[b+70] * t) / 2000; o.ry = (ra + wrap(rb - ra) * t) * sg;
  }
  // 取樣：f 為小數幀，mir 為鏡像；輸出 22 個本地旋轉、骨盆相對根的位移、根的位置與方向
  sample(f, mir, o) {
    const { X, C } = this, c = this.clips[this.cid[clamp(f | 0, 0, this.N - 1)]], i = clamp(Math.floor(f), c.s, c.e - 1), j = Math.min(i + 1, c.e - 1), t = clamp(f - i), a = i * C, b = j * C, L = o.L, sg = mir ? -1 : 1;
    for (let k = 0; k < NB; k++) { const m = (mir ? MIRROR[k] : k) * 3, p = k * 4; let x = X[a+m] / 8192, y = X[a+m+1] / 8192, z = X[a+m+2] / 8192, w = Math.sqrt(Math.max(0, 1 - x*x - y*y - z*z)); const x2 = X[b+m] / 8192, y2 = X[b+m+1] / 8192, z2 = X[b+m+2] / 8192, w2 = Math.sqrt(Math.max(0, 1 - x2*x2 - y2*y2 - z2*z2)), s = x*x2 + y*y2 + z*z2 + w*w2 < 0 ? -t : t, u = 1 - t;
      x = x*u + x2*s; y = y*u + y2*s; z = z*u + z2*s; w = w*u + w2*s; const l = 1 / len4(x, y, z, w); L[p] = x*l; L[p+1] = y*l*sg; L[p+2] = z*l*sg; L[p+3] = w*l; }
    const h = 66; o.h[0] = (X[a+h] * (1-t) + X[b+h] * t) / 4000 * sg; o.h[1] = (X[a+h+1] * (1-t) + X[b+h+1] * t) / 4000; o.h[2] = (X[a+h+2] * (1-t) + X[b+h+2] * t) / 4000;
    this.readRoot(a,b,t,sg,o);
    const kc = this.K[t < .5 ? i : j]; o.c0 = mir ? kc >> 1 & 1 : kc & 1; o.c1 = mir ? kc & 1 : kc >> 1 & 1; return o;
  }
  // 動作片段裡的球：根座標位置與左右手持球比重
  ball(f, mir, o, blend=false) {
    const c = this.clips[this.cid[f | 0]];
    if (c.b == null) { o.wl = o.wr = 0; return o; }
    const i=clamp(Math.floor(f)-c.s,0,c.l-1), j=Math.min(i+1,c.l-1);
    const wi=this.WB[c.b+i],wj=this.WB[c.b+j],t0=clamp(f-c.s-i);
    const t=wi&&!wj?0:wj&&!wi?1:t0;
    const a=(c.b+i)*3,b=(c.b+j)*3,B_=this.BL;
    o.x = (B_[a] * (1-t) + B_[b] * t) / 4000 * (mir ? -1 : 1);
    o.y = (B_[a+1] * (1-t) + B_[b+1] * t) / 4000;
    o.z = (B_[a+2] * (1-t) + B_[b+2] * t) / 4000;
    // Free throws roll from two palms to one. Interpolate the packed
    // weights independently. Preserve all discrete bounce and release
    // events and never blend across a free ball.
    let l,r;
    if(blend && wi && wj){
      l=((wi&15)*(1-t0)+(wj&15)*t0)/15;
      r=((wi>>4)*(1-t0)+(wj>>4)*t0)/15;
    }else{
      const w=t0<.5 ? wi : wj;
      l=(w&15)/15;r=(w>>4)/15;
    }
    o.wl=mir?r:l;o.wr=mir?l:r;
    return o;
  }
  // 任一格的手心位置（根座標）；h：0 左 1 右
  palmAt(i, mir, h, o) { const { X, C, W } = this, w = i * 21 + ((h ^ (mir ? 1 : 0)) ? 18 : 15), dx = W[w] - X[i*C+69] / 2000, dz = W[w+2] - X[i*C+70] / 2000, a = X[i*C+71] / 10000, c = Math.cos(a), s = Math.sin(a); o[0] = (c * dx - s * dz) * (mir ? -1 : 1); o[1] = W[w+1]; o[2] = s * dx + c * dz; return o; }
  footAt(i, mir, h, o) { const { X, C, W } = this, sw = h ^ (mir ? 1 : 0), wa = i * 21 + (sw ? 6 : 3), wt = i * 21 + (sw ? 12 : 9), dx = (W[wa] + W[wt]) / 2 - X[i*C+69] / 2000, dz = (W[wa+2] + W[wt+2]) / 2 - X[i*C+70] / 2000, a = X[i*C+71] / 10000, c = Math.cos(a), s = Math.sin(a); o[0] = (c * dx - s * dz) * (mir ? -1 : 1); o[1] = 0; o[2] = s * dx + c * dz; return o; }   // 腳掌中心（腳踝與腳尖中間），相對該格的根
  palmLerp(f, mir, h, o) { const c = this.clips[this.cid[clamp(f | 0, 0, this.N - 1)]], i = clamp(Math.floor(f), c.s, c.e - 1), j = Math.min(i + 1, c.e - 1), t = clamp(f - i); this.palmAt(i, mir, h, o); if (t > 0 && j > i) { const x = o[0], y = o[1], z = o[2]; this.palmAt(j, mir, h, o); o[0] = x + (o[0] - x) * t; o[1] = y + (o[1] - y) * t; o[2] = z + (o[2] - z) * t; } return o; }
  // 從 i 到 j 的根位移（以 i 的方向為準）
  rootDelta(i, j, mir, o) { const { X, C } = this, dx = (X[j*C+69] - X[i*C+69]) / 2000, dz = (X[j*C+70] - X[i*C+70]) / 2000, a = X[i*C+71] / 10000, c = Math.cos(a), s = Math.sin(a), g = mir ? -1 : 1; o.x = (c * dx - s * dz) * g; o.z = s * dx + c * dz; o.yaw = wrap(X[j*C+71] / 10000 - a) * g; return o; }
  prep() {
    const { N, X, C } = this, W = this.W = new Float32Array(N * 21), D = new Float32Array(NB * 4), P = new Float32Array(NB * 3), o = { L: new Float32Array(NB * 4), h: new Float32Array(3) };   // W：骨盆、左右踝、左右腳尖、左右掌心（片段座標）
    for (let i = 0; i < N; i++) { this.sample(i, false, o); const cy = Math.cos(o.ry), sy = Math.sin(o.ry), q = [0, Math.sin(o.ry / 2), 0, Math.cos(o.ry / 2)]; qmul(D, 0, q, 0, o.L, 0); P[0] = o.rx + cy * o.h[0] + sy * o.h[2]; P[1] = o.h[1]; P[2] = o.rz - sy * o.h[0] + cy * o.h[2];
      for (let k = 1; k < NB; k++) { const p = PARENT[k]; qmul(D, k*4, D, p*4, o.L, k*4); qrot(T, 0, D, p*4, OFF[k*3], OFF[k*3+1], OFF[k*3+2]); P[k*3] = P[p*3] + T[0]; P[k*3+1] = P[p*3+1] + T[1]; P[k*3+2] = P[p*3+2] + T[2]; }
      const w = i * 21, put = (s, k) => { W[w+s] = P[k*3]; W[w+s+1] = P[k*3+1]; W[w+s+2] = P[k*3+2]; }; put(0, 0); put(3, B.LFoot); put(6, B.RFoot); put(9, B.LToe); put(12, B.RToe);
      qrot(T, 0, D, B.LHand*4, .085, -.02, .01); for (let a = 0; a < 3; a++) W[w+15+a] = P[B.LHand*3+a] + T[a]; qrot(T, 0, D, B.RHand*4, -.085, -.02, .01); for (let a = 0; a < 3; a++) W[w+18+a] = P[B.RHand*3+a] + T[a]; }
    // 每一格：兩腳「再過幾格踩地」「離地幾格了」（0＝正踩著）
    const tc = this.tc = new Uint8Array(N * 2), tl = this.tl = new Uint8Array(N * 2); for (const c of this.clips) for (let h = 0; h < 2; h++) { let n = 60; for (let i = c.e - 1; i >= c.s; i--) { n = this.K[i] >> h & 1 ? 0 : Math.min(60, n + 1); tc[i*2+h] = n; } n = 60; for (let i = c.s; i < c.e; i++) { n = this.K[i] >> h & 1 ? 0 : Math.min(60, n + 1); tl[i*2+h] = n; } }
    // 球的狀態：0 無、1 左手、2 右手、3 飛行；bh＝球在（或正要到）哪隻手；ph＝節奏角度
    const bs = this.bs = new Uint8Array(N), bh = this.bh = new Uint8Array(N), ph = this.ph = new Float32Array(N), be = this.be = new Int16Array(N).fill(-1), xs = this.xs = new Uint8Array(N); // xs：接下來會換手
    for (const c of this.clips) { if (!c.ev) continue; const hid = s => s === 'L' ? 1 : 2, V = c.ev; const fill = (a, b, fn) => { for (let i = Math.max(c.s, Math.ceil(c.s + a)); i < Math.min(c.e, c.s + b); i++) fn(i); };
      V.forEach((v, k) => { const [r, h, q, g] = v, pq = k ? V[k-1][2] : r - 14, sp = k && r - pq > 45; const st = sp ? r - 14 : pq;
        fill(st, r, i => { bs[i] = hid(h); bh[i] = hid(h); ph[i] = (i - c.s - st) / Math.max(1, r - st) * 3.4; be[i] = k; if (h !== g) xs[i] = 1; }); fill(r, q, i => { bs[i] = 3; bh[i] = hid(g); ph[i] = 3.4 + (i - c.s - r) / Math.max(1, q - r) * 2.88; be[i] = k; if (h !== g) xs[i] = 1; });
        if (k === V.length - 1) fill(q, q + 14, i => { bs[i] = hid(g); bh[i] = hid(g); ph[i] = (i - c.s - q) / 14 * 3.4; be[i] = -1; }); }); }
  }
  // 單格特徵（未正規化）
  feat(i, mir, o, k) {
    const { X, C, W } = this, c = this.clips[this.cid[i]], e = c.e - 1, sg = mir ? -1 : 1, rx = j => X[j*C+69] / 2000, rz = j => X[j*C+70] / 2000, ry = j => X[j*C+71] / 10000, x0 = rx(i), z0 = rz(i), a0 = ry(i), cs = Math.cos(a0), sn = Math.sin(a0);
    for (let t = 0; t < 3; t++) { const j = i + HZ[t]; let x, z, a; if (j <= e) { x = rx(j); z = rz(j); a = ry(j); } else { const q = Math.max(c.s, e - 5), n = Math.max(1, e - q), ex = j - e; x = rx(e) + (rx(e) - rx(q)) / n * ex; z = rz(e) + (rz(e) - rz(q)) / n * ex; a = ry(e); }
      const dx = x - x0, dz = z - z0, d = wrap(a - a0); o[k + t*2] = (cs * dx - sn * dz) * sg; o[k + t*2+1] = sn * dx + cs * dz; o[k + 6 + t*2] = Math.sin(d) * sg; o[k + 7 + t*2] = Math.cos(d); }
    const p = i > c.s ? i - 1 : i, q = i < e ? i + 1 : i, vs = 30 / Math.max(1, q - p), pos = (s, at) => { const dx = W[i*21+s] - x0, dz = W[i*21+s+2] - z0; o[at] = (cs * dx - sn * dz) * sg; o[at+1] = W[i*21+s+1]; o[at+2] = sn * dx + cs * dz; }, vel = (s, at) => { const dx = (W[q*21+s] - W[p*21+s]) * vs, dz = (W[q*21+s+2] - W[p*21+s+2]) * vs; o[at] = (cs * dx - sn * dz) * sg; o[at+1] = (W[q*21+s+1] - W[p*21+s+1]) * vs; o[at+2] = sn * dx + cs * dz; };
    const l = mir ? 6 : 3, r = mir ? 3 : 6; pos(l, k+12); pos(r, k+15); vel(l, k+18); vel(r, k+21); vel(0, k+24);
    const bh = this.bh[i]; if (bh) { const s = bh === 1 ? 15 : 18; o[k+27] = W[i*21+s+1]; o[k+28] = (W[q*21+s+1] - W[p*21+s+1]) * vs; o[k+29] = Math.sin(this.ph[i]); o[k+30] = Math.cos(this.ph[i]); } else o[k+27] = o[k+28] = o[k+29] = o[k+30] = 0;
  }
  // 建立可搜尋集合。list：[幀, 鏡像]；w：各組權重
  makeSet(list, w) {
    const n = list.length, F = new Float32Array(n * FD), id = new Int32Array(n); for (let k = 0; k < n; k++) { const [i, m] = list[k]; id[k] = m ? i + this.N : i; this.feat(i, m, F, k * FD); }
    const mean = new Float32Array(FD), sc = new Float32Array(FD); for (let d = 0; d < FD; d++) { let s = 0; for (let k = 0; k < n; k++) s += F[k*FD+d]; mean[d] = s / n; }
    GROUPS.forEach(([a, c], g) => { let v = 0; for (let d = a; d < a + c; d++) for (let k = 0; k < n; k++) { const x = F[k*FD+d] - mean[d]; v += x * x; } const sd = Math.sqrt(v / (n * c)) || 1; for (let d = a; d < a + c; d++) sc[d] = w[g] / sd; });
    for (let k = 0; k < n; k++) for (let d = 0; d < FD; d++) F[k*FD+d] = (F[k*FD+d] - mean[d]) * sc[d];
    const BS = 16, nb = Math.ceil(n / BS), mn = new Float32Array(nb * FD).fill(1e9), mx = new Float32Array(nb * FD).fill(-1e9); for (let k = 0; k < n; k++) { const b = (k / BS | 0) * FD; for (let d = 0; d < FD; d++) { const v = F[k*FD+d]; if (v < mn[b+d]) mn[b+d] = v; if (v > mx[b+d]) mx[b+d] = v; } }
    const pos = new Map(); for (let k = 0; k < n; k++) pos.set(id[k], k); return { n, F, id, mean, sc, mn, mx, nb, pos };
  }
  norm(S, q) { for (let d = 0; d < FD; d++) q[d] = (q[d] - S.mean[d]) * S.sc[d]; return q; }
  cost(S, q, k) { let s = 0; const F = S.F, o = k * FD; for (let d = 0; d < FD; d++) { const x = F[o+d] - q[d]; s += x * x; } return s; }
  search(S, q, best = 1e9, skip = null) {   // q 已正規化；回傳 [索引, 分數]
    const { F, mn, mx, nb, n } = S, bias = this.bias, cid = this.cid, N = this.N; let bi = -1;   // bias：這個人對每一段動作的偏好（persona.js），加在分數上
    for (let b = 0; b < nb; b++) { let s = 0; const o = b * FD; for (let d = 0; d < FD; d++) { const v = q[d], a = mn[o+d], c = mx[o+d]; if (v < a) s += (a - v) * (a - v); else if (v > c) s += (v - c) * (v - c); if (s >= best) break; } if (s >= best) continue;
      // Features are contiguous in six-value groups. A partial sum is a
      // lower bound, so an eliminated frame cannot win or trigger skip().
      // Keep the addition order and first-match tie break of cost().
      for(let k=b*16,end=Math.min(n,k+16);k<end;k++){
        const p=k*FD;
        let x,t=0;
        // Trajectory
        x=F[p+0]-q[0];t+=x*x;  x=F[p+1]-q[1];t+=x*x;
        x=F[p+2]-q[2];t+=x*x;  x=F[p+3]-q[3];t+=x*x;
        x=F[p+4]-q[4];t+=x*x;  x=F[p+5]-q[5];t+=x*x;
        if(t>=best)continue;
        // Facing
        x=F[p+6]-q[6];t+=x*x;  x=F[p+7]-q[7];t+=x*x;
        x=F[p+8]-q[8];t+=x*x;  x=F[p+9]-q[9];t+=x*x;
        x=F[p+10]-q[10];t+=x*x;  x=F[p+11]-q[11];t+=x*x;
        if(t>=best)continue;
        // Foot positions
        x=F[p+12]-q[12];t+=x*x;  x=F[p+13]-q[13];t+=x*x;
        x=F[p+14]-q[14];t+=x*x;  x=F[p+15]-q[15];t+=x*x;
        x=F[p+16]-q[16];t+=x*x;  x=F[p+17]-q[17];t+=x*x;
        if(t>=best)continue;
        // Foot velocities
        x=F[p+18]-q[18];t+=x*x;  x=F[p+19]-q[19];t+=x*x;
        x=F[p+20]-q[20];t+=x*x;  x=F[p+21]-q[21];t+=x*x;
        x=F[p+22]-q[22];t+=x*x;  x=F[p+23]-q[23];t+=x*x;
        // Pelvis velocity and dribble phase
        x=F[p+24]-q[24];t+=x*x;  x=F[p+25]-q[25];t+=x*x;
        x=F[p+26]-q[26];t+=x*x;  x=F[p+27]-q[27];t+=x*x;
        x=F[p+28]-q[28];t+=x*x;  x=F[p+29]-q[29];t+=x*x;
        x=F[p+30]-q[30];t+=x*x;
        if(bias)t+=bias[cid[S.id[k]%N]];
        if(t<best && !(skip && skip(S.id[k]))){best=t;bi=k}
      }
    }
    return [bi, best];
  }
}
export const FEAT = FD;
