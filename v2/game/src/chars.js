// 球員模型：讀檔、材質（隊色、號碼）、骨架計算
import * as THREE from 'three';
import { MeshoptDecoder as MD } from './meshopt.js';
import { faceUniforms, FACE_VERT, FACE_FRAG, FACE_UV, FACE_PAINT } from './face.js';
import { NB, NX, NS, XP, B, LEG, clamp, smooth, qmul, qmulinv, qinvmul, qrot, qnorm, qnlerp, qaxis, qlog, qexp } from './skel.js';
const dv = (n, st, src) => { const t = new Uint8Array(n * st); MD.decodeVertexBuffer(t, n, st, src); return t.buffer; };
const T = new Float32Array(16), T8 = new Float32Array(16);
// ---------- 肩膀 ----------
// 原本肩頭的皮只跟「鎖骨」「上臂」兩根骨頭走：手一舉高或一轉，中間的皮是兩個位置直接取平均，肩頭就塌掉、上臂靠肩那段像擰毛巾。
// 這裡加三根只管蒙皮的輔助骨：半轉（擺到一半）、上臂不扭、上臂半扭，再把權重照「離肩多遠」重新分。
const SH = { T0: 0, T1: 1, OUT: .28, CL: .05, PS: .44, PA: .45, RING: 1, FN: 0, HG: 1, FS: .7, on: true }, lerp = (a, b, t) => a + (b - a) * t; if (globalThis.__shp) Object.assign(SH, globalThis.__shp);
// 肩胛節律：真人手臂抬高時，肩膀（鎖骨、肩胛）會跟著上提，往前伸、抱胸時肩膀會往前帶，往後拉時往後收。少了這個，手一抬起來肩膀還留在原地，看起來像手臂接在比較低的地方（脫臼的感覺）
// E：手舉到頭頂時鎖骨上提的最大角度；A0：手臂離開下垂多少度之後才開始提；F：往前伸、X：橫過身體前面、Bk：往後拉 的最大角度（弧度）
const RH = { E: .56, A0: .44, F: .28, X: .21, Bk: .17, hl: .06, on: false }, RT = new Float32Array(40); if (globalThis.__rh) Object.assign(RH, globalThis.__rh);
const armChain = s => { const a = new Uint8Array(NS), o = s ? 4 : 0; for (const k of [B.LArm + o, B.LForeArm + o, B.LHand + o, 22 + s]) a[k] = 1; for (let k = 24 + s * 10; k < 34 + s * 10; k++) a[k] = 1; return a; }, CHN = [armChain(0), armChain(1)];
// 手肘、膝蓋：[上段骨頭, 下段第一根, 輔助骨, 下段其餘骨頭…]；彎起來時中間的皮跟「彎到一半」的輔助骨走，關節不會變細變尖
const HINGE = [[B.LArm, B.LForeArm, NX + 8, B.LHand, 22], [B.RArm, B.RForeArm, NX + 9, B.RHand, 23], [B.LUpLeg, B.LLeg, NX + 10, B.LFoot, B.LToe], [B.RUpLeg, B.RLeg, NX + 11, B.RFoot, B.RToe]];
function swingTwist(q, i, o) { let x = q[i], w = q[i+3]; const l = Math.hypot(x, w); if (l < 1e-6) { x = 0; w = 1; } else { x /= l; w /= l; } T[12] = -x; T[13] = 0; T[14] = 0; T[15] = w; qmul(o, 0, q, i, T, 12); return 2 * Math.atan2(x, w); }   // 繞手臂軸（X）的扭轉角；o＝去掉扭轉後的擺動
// 權重怎麼來：模型原本的權重在腋下一帶是糊的（手臂貼著身體，身體側面沾到手臂、手臂內側沾到胸口）。這裡重算「屬於手臂的程度」f：
// 腋下以下的整條手臂＝1，身體（原本就不跟手臂走的地方、腋下再往下的身體側面）＝0，中間（肩頭、腋下前後的皺摺）沿著網格表面平滑過渡。
function reskin(J, W, P, jp, n, idx, k, cloth, dbg, pit8) {
  const key = new Map(), g = new Int32Array(n); let ng = 0; for (let i = 0; i < n; i++) { const q = Math.round(P[i*3] * 14000) + 40000 + (Math.round(P[i*3+1] * 14000) + 40000) * 80000 + (Math.round(P[i*3+2] * 14000) + 40000) * 6.4e9; let v = key.get(q); if (v === undefined) { v = ng++; key.set(q, v); } g[i] = v; }
  const rep = new Int32Array(ng).fill(-1); for (let i = 0; i < n; i++) if (rep[g[i]] < 0) rep[g[i]] = i;
  const st = new Int32Array(ng + 1), nt = idx.length / 3; for (let t = 0; t < nt; t++) { const a = g[idx[t*3]], b = g[idx[t*3+1]], c = g[idx[t*3+2]]; if (a === b || b === c || a === c) continue; st[a] += 2; st[b] += 2; st[c] += 2; } let tot = 0; for (let v = 0; v <= ng; v++) { const d = st[v]; st[v] = tot; tot += d; }
  const adj = new Int32Array(tot), ew = new Float32Array(tot), fill = st.slice(0, ng), link = (a, b) => { const ra = rep[a] * 3, rb = rep[b] * 3, w = 1 / (Math.hypot(P[ra] - P[rb], P[ra+1] - P[rb+1], P[ra+2] - P[rb+2]) + .002); adj[fill[a]] = b; ew[fill[a]++] = w; adj[fill[b]] = a; ew[fill[b]++] = w; };
  for (let t = 0; t < nt; t++) { const a = g[idx[t*3]], b = g[idx[t*3+1]], c = g[idx[t*3+2]]; if (a === b || b === c || a === c) continue; link(a, b); link(b, c); link(c, a); }
  let skinV = -1; const F = [new Float32Array(ng), new Float32Array(ng)], Tt = [new Float32Array(ng), new Float32Array(ng)], UU = [new Float32Array(ng), new Float32Array(ng)], PZ = [new Uint8Array(ng), new Uint8Array(ng)], touched = new Uint8Array(ng), q = new Int32Array(ng), mark = new Uint8Array(ng);
  for (let s = 0; s < 2; s++) { const ia = s ? B.RArm : B.LArm, ie = s ? B.RForeArm : B.LForeArm, C = CHN[s], jx = jp[ia*3], jy = jp[ia*3+1], jz = jp[ia*3+2], dx = jp[ie*3] - jx, dy = jp[ie*3+1] - jy, dz = jp[ie*3+2] - jz, L2 = dx*dx + dy*dy + dz*dz, A = new Float32Array(ng), far = new Float32Array(ng), tor = new Float32Array(ng), uu = UU[s], f = F[s], tt = Tt[s], L = Math.sqrt(L2), sx = s ? -1 : 1, ed = sx * dx / L, ex0 = sx - ed * dx / L, ey0 = -ed * dy / L, ez0 = -ed * dz / L, el = Math.hypot(ex0, ey0, ez0), ex = ex0 / el, ey = ey0 / el, ez = ez0 / el;   // e：垂直手臂、朝身體外側
    for (let v = 0; v < ng; v++) { const i = rep[v], i4 = i * 4; for (let j = 0; j < 4; j++) { const b = J[i4+j], w = W[i4+j] / 255; if (C[b]) { A[v] += w; if (b !== ia) far[v] += w; } else if (b !== ia - 1) tor[v] += w; } tt[v] = ((P[i*3] - jx) * dx + (P[i*3+1] - jy) * dy + (P[i*3+2] - jz) * dz) / L2; uu[v] = (P[i*3] - jx) * ex + (P[i*3+1] - jy) * ey + (P[i*3+2] - jz) * ez; }
    let R = 0, rn = 0; for (let v = 0; v < ng; v++) if (A[v] > .9 && tt[v] > .7 && tt[v] < .95) { const i = rep[v], x = P[i*3] - jx - dx * tt[v], y = P[i*3+1] - jy - dy * tt[v], z = P[i*3+2] - jz - dz * tt[v]; R += Math.hypot(x, y, z); rn++; } R = rn > 8 ? R / rn : .05 * k; for (let v = 0; v < ng; v++) uu[v] /= R;   // uu：-1＝手臂內側（靠身體）、+1＝外側
    // 手臂：從前臂往上淹，只走比 t1 低的地方；一旦淹到身體，表示 t1 已經高過腋下
    const flood = (t1, t2 = t1) => { let h = 0, e = 0, bad = false; mark.fill(0); for (let v = 0; v < ng; v++) if (far[v] > .6) { mark[v] = 1; q[e++] = v; } while (h < e) { const v = q[h++]; if (tor[v] > .5) bad = true; for (let o = st[v]; o < st[v+1]; o++) { const u = adj[o]; if (!mark[u] && tt[u] > lerp(t1, t2, smooth(-.7, .7, uu[u]))) { mark[u] = 1; q[e++] = u; } } } return bad; };
    let pit = -1; for (let t1 = .94; t1 >= .299; t1 -= .02) { if (flood(t1)) break; pit = t1; }
    const t1 = pit < 0 ? .62 : pit + .04, soft = pit < 0; if (!soft && flood(t1, Math.min(t1, SH.OUT))) flood(t1); const py = jy + dy * (pit < 0 ? .6 : pit) - .035 * k;
    // 分三類：1＝手臂、0＝身體、2＝中間（要解的）。手臂和身體直接相鄰的地方（腋下那條縫），手臂那一側退成「中間」，不然舉手時會拉出一片膜
    const cls = new Uint8Array(ng), free = []; for (let v = 0; v < ng; v++) { const i = rep[v]; cls[v] = (soft ? A[v] > .95 && tt[v] > t1 : mark[v] === 1) ? 1 : A[v] < .02 || (P[i*3+1] < py && tt[v] > .1) || (cloth && cloth[i*4+3] > 60 && P[i*3+1] < jy - SH.CL * k) ? 0 : 2; }
    for (let r = 0; r < SH.RING; r++) { mark.fill(0); for (let v = 0; v < ng; v++) if (cls[v] === 1) for (let o = st[v]; o < st[v+1]; o++) if (cls[adj[o]] === (r ? 3 : 0)) { mark[v] = 1; break; } for (let v = 0; v < ng; v++) if (mark[v]) cls[v] = 3; }
    // 腋下那條縫的另一側（身體這邊）也收進腋窩：手臂和身體在原始姿勢是黏在一起的，手一張開，橫跨兩邊的三角形就被拉成一片膜；兩側都往肩關節收，這些三角形才會縮回腋窩裡
    for (let r = 0; r < (SH.RB || 0); r++) { mark.fill(0); for (let v = 0; v < ng; v++) if (cls[v] === 0 && P[rep[v]*3+1] < jy - .02 * k) for (let o = st[v]; o < st[v+1]; o++) if (cls[adj[o]] === 3) { mark[v] = 1; break; } for (let v = 0; v < ng; v++) if (mark[v]) cls[v] = 3; }
    for (let v = 0; v < ng; v++) { if (cls[v] === 1) { f[v] = 1; touched[v] |= 1 << s; } else if (cls[v] === 0) { f[v] = 0; if (A[v] > 0) touched[v] |= 1 << s; } else if (cls[v] === 3) { f[v] = .5; PZ[s][v] = 1; touched[v] |= 1 << s; } else { f[v] = clamp(A[v], .2, .8); free.push(v); touched[v] |= 1 << s; } }
    for (let it = 0; it < 160; it++) for (let a = 0; a < free.length; a++) { const v = it & 1 ? free[free.length - 1 - a] : free[a]; let sw = 0, sf = 0; for (let o = st[v]; o < st[v+1]; o++) { sw += ew[o]; sf += ew[o] * f[adj[o]]; } if (sw > 0) f[v] += 1.6 * (sf / sw - f[v]); }
    if (!s) { let bd = 9; for (let v = 0; v < ng; v++) if (cls[v] === 1 && A[v] > .9) { const i = rep[v]; if (cloth && cloth[i*4+3] > 60) continue; const d = Math.abs(tt[v] - .8) + Math.abs(uu[v] - .9) * .5; if (d < bd) { bd = d; skinV = i; } } }
    for (const v of free) f[v] = clamp(f[v]); if (globalThis.__shlog) globalThis.__shlog.push([s, +pit.toFixed(2), +R.toFixed(3), free.length, ng]); }
  const w = new Float32Array(NS), o4 = new Float32Array(NS), ord = [];
  for (let i = 0; i < n; i++) { const v = g[i], tc = touched[v], i4 = i * 4; let ch = false, s = 0, H = NX; w.fill(0); for (let j = 0; j < 4; j++) w[J[i4+j]] += W[i4+j] / 255;
    if (tc) { s = tc & 1 ? 0 : 1; H = NX + s * 3; const ia = s ? B.RArm : B.LArm, C = CHN[s], f = F[s][v]; o4.set(w); w.fill(0); let a = 0, p = 0; for (let b = 0; b < NX; b++) if (C[b]) a += o4[b]; else p += o4[b]; ch = true;
      const wp = Math.max(0, 1 - 2 * f), wh = f < .5 ? 2 * f : 2 - 2 * f, wa = Math.max(0, 2 * f - 1); if (p > .03) { for (let b = 0; b < NX; b++) if (!C[b] && o4[b] > 0) w[b] = o4[b] / p * wp; } else w[ia - 1] = wp; if (a > .03) { for (let b = 0; b < NX; b++) if (C[b] && o4[b] > 0) w[b] = o4[b] / a * wa; } else w[ia] = wa; { const pz = (PZ[s][v] ? 1 : smooth(.15, -.55, UU[s][v])) * smooth(.2, .38, Tt[s][v]); w[H] = wh * (1 - pz); w[NX + 6 + s] = wh * pz; }
      const tau = smooth(SH.T0, SH.T1, Tt[s][v]), x = w[ia]; if (tau < .5) { w[H+1] = x * (1 - 2 * tau); w[H+2] = x * 2 * tau; w[ia] = 0; } else { w[H+2] = x * (2 - 2 * tau); w[ia] = x * (2 * tau - 1); } }
    if (SH.HG) for (let h = 0; h < 4; h++) { const hg = HINGE[h], up = hg[0], arm = h < 2; let au = w[up], al = w[hg[1]] + w[hg[3]] + w[hg[4]]; if (arm) { const q = NX + h * 3; au += w[q+1] + w[q+2]; for (let b = 24 + h * 10; b < 34 + h * 10; b++) al += w[b]; } if (au < .004 || al < .004) continue;
      const fe = al / (au + al), gu = Math.max(0, 1 - 2 * fe) / (1 - fe), gl = Math.max(0, 2 * fe - 1) / fe; w[up] *= gu; if (arm) { const q = NX + h * 3; w[q+1] *= gu; w[q+2] *= gu; for (let b = 24 + h * 10; b < 34 + h * 10; b++) w[b] *= gl; } w[hg[1]] *= gl; w[hg[3]] *= gl; w[hg[4]] *= gl; w[hg[2]] = (au + al) * (fe < .5 ? 2 * fe : 2 - 2 * fe); ch = true; }
    if (!ch) continue;
    ord.length = 0; for (let b = 0; b < NS; b++) if (w[b] > 0) ord.push(b); ord.sort((x, y) => w[y] - w[x]); ord.length = Math.min(4, ord.length); let sum = 0; for (const b of ord) sum += w[b]; let left = 255; for (let j = 0; j < 4; j++) { const b = ord[j]; if (b == null) { J[i4+j] = 0; W[i4+j] = 0; continue; } const x = j === ord.length - 1 ? left : Math.min(left, Math.round(w[b] / sum * 255)); J[i4+j] = b; W[i4+j] = x; left -= x; }
    if (pit8) { pit8[i4+1] = Math.round(255 * clamp(w[NX + 6 + s] / Math.max(1e-4, sum))); if (tc) pit8[i4+3] = Math.round(255 * F[s][v]); }
    if (dbg) { dbg[i*3] = w[NX + 6 + s] + w[NX + 8] + w[NX + 9] + w[NX + 10] + w[NX + 11]; dbg[i*3+1] = w[H]; let a2 = 0; for (let b = 0; b < NX; b++) if (CHN[s][b]) a2 += w[b]; dbg[i*3+2] = a2 + w[H+1] + w[H+2]; } }
  return skinV;
}
// 領口：球衣（含滾邊）不跟著脖子、頭的骨頭動，改掛在上胸；低頭、仰頭、轉頭時領口才不會被脖子扯歪、摺出一塊布。
// 領口內側的皮膚在 R 公尺內由「跟著上胸」漸漸交回給脖子，所以皮膚是被拉長而不是和領口錯開。頭髮（頭的權重過半）不動。
function collarSkin(J, W, P, jp, n, k, nf) {
  const nx = jp[B.Neck*3], ny = jp[B.Neck*3+1], top = ny + .125 * k, bot = ny - .2 * k, R = .05 * k, G = new Map(), key = (x, y, z) => x + y * 4096 + z * 16777216, cell = v => Math.floor(v / R) + 2048, cand = [];
  for (let i = 0; i < n; i++) {
    const y = P[i*3+1]; if (y > top || y < bot || Math.abs(P[i*3] - nx) > .24 * k) continue;
    let w = 0, hd = 0; for (let j = 0; j < 4; j++) { const b = J[i*4+j]; if (b === B.Neck) w += W[i*4+j]; else if (b === B.Head) { w += W[i*4+j]; hd += W[i*4+j]; } }
    const c = nf[i*4+3] > 60; if (c) { const q = key(cell(P[i*3]), cell(y), cell(P[i*3+2])); (G.get(q) || G.set(q, []).get(q)).push(i); }
    if (w > 0 && (c || hd < 128)) cand.push(i);
  }
  let moved = 0;
  for (const i of cand) {
    let f = 0;
    if (!(nf[i*4+3] > 60)) {
      const X = cell(P[i*3]), Y = cell(P[i*3+1]), Z = cell(P[i*3+2]); let d = R;
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) { const L = G.get(key(X + a, Y + b, Z + c)); if (!L) continue; for (const j of L) { const e = Math.hypot(P[i*3] - P[j*3], P[i*3+1] - P[j*3+1], P[i*3+2] - P[j*3+2]); if (e < d) d = e; } }
      if (d >= R) continue; const t = d / R; f = t * t * (3 - 2 * t);
    }
    let mv = 0; for (let j = 0; j < 4; j++) { const b = J[i*4+j]; if (b !== B.Neck && b !== B.Head) continue; const w = W[i*4+j], nw = Math.round(w * f); mv += w - nw; W[i*4+j] = nw; }
    if (!mv) continue;
    let s = -1; for (let j = 0; j < 4; j++) if (J[i*4+j] === B.UpperChest) s = j;
    if (s < 0) for (let j = 0; j < 4; j++) if (W[i*4+j] === 0) { s = j; break; }
    if (s < 0) { s = 0; for (let j = 1; j < 4; j++) if (W[i*4+j] < W[i*4+s]) s = j; mv += W[i*4+s]; W[i*4+s] = 0; }
    J[i*4+s] = B.UpperChest; W[i*4+s] = Math.min(255, W[i*4+s] + mv); moved++;
  }
  return moved;
}
export async function loadChar(base, n, get) {
  const pk = await get(`${base}${n}.bin`), h = new Uint32Array(pk, 4, 4); let o = 20; const sl = [...h].map(l => { o += l; return pk.slice(o - l, o); }), bin = sl[0], [tb, tn, tm] = await Promise.all(sl.slice(1).map(b => get.bitmap(new Blob([b], { type: 'image/webp' }))));
  const hl = new DataView(bin).getUint32(0, true), m = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, hl))), sec = k => new Uint8Array(bin, 4 + hl + m.secs[k][0], m.secs[k][1]);
  const at = { position: new THREE.BufferAttribute(new Int16Array(dv(m.n, 8, sec('pos'))), 4), normal: new THREE.BufferAttribute(new Int8Array(dv(m.n, 4, sec('nor'))), 4, true), uv: new THREE.BufferAttribute(new Uint16Array(dv(m.n, 4, sec('uv'))), 2, true), skinIndex: new THREE.BufferAttribute(new Uint8Array(dv(m.n, 4, sec('jnt'))), 4), skinWeight: new THREE.BufferAttribute(new Uint8Array(dv(m.n, 4, sec('wgt'))), 4, true) };
  const pf = new Float32Array(m.n * 3), ps = at.position.array; for (let i = 0; i < m.n; i++) { pf[i*3] = ps[i*4] / 14000; pf[i*3+1] = ps[i*4+1] / 14000; pf[i*3+2] = ps[i*4+2] / 14000; } at.position = new THREE.BufferAttribute(pf, 3);
  const nf = new Int8Array(at.normal.array), q8 = new Uint8Array(m.n * 4), au8 = new Uint8Array(m.n); at.normal = new THREE.BufferAttribute(nf, 4, true); if (m.cl) for (let i = 0; i < m.n; i++) { q8[i*4] = nf[i*4+3] > 110 ? 255 : nf[i*4+3] > 20 ? 192 : 128; const w4 = Math.max(0, ps[i*4+3]); q8[i*4+2] = w4 & 255; au8[i] = w4 >> 14 & 1 ? 255 : 0; } at.aCl = new THREE.BufferAttribute(q8, 4, true); at.aAu = new THREE.BufferAttribute(au8, 1, true);   // 頂點是不是球衣布料（1＝布料、0.75＝邊界穿過這附近，照貼圖畫、0.5＝不是、0＝沒標）；aCl 另外三個數＝腋下權重（reskin 填）、離袖口曲線的距離（模型檔裡位置第 4 個數的第 0~7 位元，0＝不在袖口範圍）、屬於手臂的程度（reskin 填：0＝身體、0.5＝腋窩、1＝手臂）；aAu＝這個頂點附近要不要照頂點的距離畫（位置第 4 個數的第 14 位元）
  const J0 = at.skinIndex.array.slice(), W0 = at.skinWeight.array.slice(), jp0 = new Float32Array(m.jp.flat()); let skinV = -1; const t0_ = performance.now(); if (SH.on) { const t = new Uint8Array(m.t0 * 4); MD.decodeIndexBuffer(t, m.t0, 4, sec('i0')); skinV = reskin(at.skinIndex.array, at.skinWeight.array, pf, jp0, m.n, new Uint32Array(t.buffer), m.H / 1.9, m.cl ? nf : null, SH.dbg ? (at.aDbg = new THREE.BufferAttribute(new Float32Array(m.n * 3), 3)).array : null, q8); if (globalThis.__shlog) globalThis.__shlog.push(n + ' ' + (performance.now() - t0_).toFixed(1) + 'ms'); } if (m.cl && SH.col !== false) collarSkin(at.skinIndex.array, at.skinWeight.array, pf, jp0, m.n, m.H / 1.9, nf);   // J0、W0：原本的權重（算碰撞外形、裁西裝用）
  const geo = (k, c) => { const t = new Uint8Array(c * 4); MD.decodeIndexBuffer(t, c, 4, sec(k)); const g = new THREE.BufferGeometry(); for (const a in at) g.setAttribute(a, at[a]); const u = new Uint32Array(t.buffer); g.setIndex(new THREE.BufferAttribute(m.n < 65536 ? new Uint16Array(u) : u, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3); return g; };
  const tex = (img, srgb) => { const t = new THREE.Texture(img); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; t.onUpdate = () => { t.onUpdate = null; if (img.close) img.close(); }; return t; };   // 上傳到顯示卡後就把原圖釋放，省記憶體
  const off = new Float32Array(m.off.flat()), Ai = new Float32Array(NX * 4); m.bind.forEach((q, i) => { Ai[i*4] = -q[0]; Ai[i*4+1] = -q[1]; Ai[i*4+2] = -q[2]; Ai[i*4+3] = q[3]; });
  const leg = Math.hypot(off[B.LLeg*3], off[B.LLeg*3+1], off[B.LLeg*3+2]) + Math.hypot(off[B.LFoot*3], off[B.LFoot*3+1], off[B.LFoot*3+2]);
  // 鞋底高度：腳踝、腳尖關節離地
  const uvA = at.uv.array, c = { name: n, H: m.H, ask: m.ask || null, acl: m.acl || null, arf: m.arf || null, off, Ai, J0, W0, skinUV: skinV < 0 ? null : [uvA[skinV*2] / 65535, uvA[skinV*2+1] / 65535], jp: jp0, geo0: geo('i0', m.t0), geo1: geo('i1', m.t1), base: tex(tb, true), nrm: tex(tn), msk: tex(tm), leg, k: leg / LEG, hem: m.hemY, tris: [m.t0 / 3, m.t1 / 3] };
  c.ankleY = c.jp[B.LFoot*3+1]; c.toeY = c.jp[B.LToe*3+1];
  c.cl0 = new Float32Array(4); for (let s = 0; s < 2; s++) { const cl = s ? B.RShoulder : B.LShoulder, x = jp0[(cl+1)*3] - jp0[cl*3], y = jp0[(cl+1)*3+1] - jp0[cl*3+1], z = jp0[(cl+1)*3+2] - jp0[cl*3+2], l = Math.hypot(x, y, z) || 1; c.cl0[s*2] = Math.asin(y / l); c.cl0[s*2+1] = Math.asin(z / l); }   // 原始姿勢時鎖骨的上提角、前引角
  c.sh = new Float32Array(10); for (let s = 0; s < 2; s++) { qmulinv(T, 0, Ai, (s ? B.RShoulder : B.LShoulder) * 4, Ai, (s ? B.RArm : B.LArm) * 4); c.sh[s*5+4] = swingTwist(T, 0, T8); c.sh.set(T8.subarray(0, 4), s * 5); }   // 原始姿勢時上臂相對鎖骨的擺動與扭轉
  return c;
}
// ---------- 材質 ----------
const VP = `#include <common>
attribute vec4 aCl; attribute float aAu; varying float vCl; varying float vPit; varying float vSd; varying float vSdOn; varying float vAw; varying float vAu; varying float vFw; varying vec3 vBP; varying vec3 vBN; uniform vec3 uSway; uniform vec4 uHem;` + (SH.dbg ? '\nattribute vec3 aDbg; varying vec3 vDbg;' : '');
const FP = `#include <common>
varying float vCl; varying float vPit; varying float vSd; varying float vSdOn; varying float vAw; varying float vAu; varying float vFw; varying vec3 vBP; varying vec3 vBN; ${SH.dbg ? 'varying vec3 vDbg;' : ''} uniform vec2 uSkin, uArf; uniform vec4 uAsk; uniform vec3 uAsk2, uAcl; uniform vec3 uScC, uScR, uScCol; uniform float uScH[24]; uniform vec3 uPri, uTrim, uNumC; uniform sampler2D uMask, uNum; uniform vec4 uNumR, uJer; uniform float uSweat, uInk;
vec4 jerseyNum(vec3 p, vec3 n){ // 前後號碼：依原始姿勢的位置投影
  float fr = step(0., n.z), H = uJer.x; vec2 c = vec2(0., uJer.y), s = vec2(uJer.z);
  vec2 q = vec2(p.x * mix(-1., 1., fr), p.y - c.y) / s + .5; if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1. || abs(n.z) < .18 * length(n)) return vec4(0.);
  vec2 uv = uNumR.xy + vec2((q.x + (1. - fr)) * .5, 1. - q.y) * uNumR.zw; return texture2D(uNum, uv); }`;
export function charMaterial(c, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map: c.base, normalMap: c.nrm, roughness: 1, metalness: 0 }); m.normalScale.set(.9, .9);
  const u = m.userData.u = { uMask: { value: c.msk }, uPri: { value: new THREE.Color(o.pri ?? 0xffffff) }, uTrim: { value: new THREE.Color(o.trim ?? 0x222222) }, uNumC: { value: new THREE.Color(0xffffff) }, uNum: { value: o.num || null }, uNumR: { value: new THREE.Vector4(...(o.rect || [0, 0, 1, 1])) }, uJer: { value: new THREE.Vector4(c.H, c.jp[B.Neck*3+1] - .27 * c.H / 1.9, .42 * c.H / 1.9, 0) }, uSway: { value: new THREE.Vector3() }, uHem: { value: new THREE.Vector4(c.hem, c.jp[B.Hips*3+1], 0, 0) }, uSweat: { value: 0 }, uInk: { value: 0 }, uSkin: { value: new THREE.Vector2(...(c.skinUV || [.5, .5])) }, uAsk: { value: c.ask ? new THREE.Vector4(...new THREE.Color().setRGB(c.ask[0] / 255, c.ask[1] / 255, c.ask[2] / 255, THREE.SRGBColorSpace).toArray(), 1) : new THREE.Vector4(0, 0, 0, 0) }, uAsk2: { value: c.ask ? new THREE.Color().setRGB(c.ask[3] / 255, c.ask[4] / 255, c.ask[5] / 255, THREE.SRGBColorSpace) : new THREE.Color(0) }, uAcl: { value: c.acl ? new THREE.Color().setRGB(c.acl[0] / 255, c.acl[1] / 255, c.acl[2] / 255, THREE.SRGBColorSpace) : new THREE.Color(.78, .78, .78) }, uArf: { value: c.arf ? new THREE.Vector2(c.arf[0] / 255, c.arf[1] / 255) : new THREE.Vector2(.83, .58) }, uScC: { value: new THREE.Vector3() }, uScR: { value: new THREE.Vector3(1, 1, 1) }, uScCol: { value: new THREE.Color(0x15100d) }, uScH: { value: new Float32Array(24).fill(2) } }, fu = faceUniforms(c.name); if (fu) Object.assign(u, fu); if (o.cut) u.uCut = { value: o.cut }; if (o.nk) u.uNk = { value: new THREE.Color(o.nk) }; if (o.legs) { u.uLegY = { value: o.legs[0] }; u.uLegC = { value: new THREE.Color(o.legs[1]) }; }   // legs：[高度, 顏色]＝這個高度以下一律當深色長褲與皮鞋
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    // 臉的打光用「圓順的頭」的法線：貼圖本身已經有五官的明暗，低面數網格上的小凹凸和法線貼圖再打一次光，臉會髒、嘴邊多出一圈紋路。眉毛上面一點到下巴、臉的正面才套用，往耳朵、髮際淡出
    const FSM = fu ? `{ float s_ = uF[0].y; vec3 fc = vec3(uF[4].x, mix(uF[4].y, uF[1].y, .55), uF[0].w - .112 * s_), fd = position - fc; float fw = smoothstep(uF[5].z - .012 * s_, uF[5].z + .022 * s_, position.y) * smoothstep(.022 * s_, .062 * s_, fd.z) * (1. - smoothstep(uF[6].y + .045 * s_, uF[6].y + .085 * s_, position.y)); vFw = fw; objectNormal = normalize(mix(objectNormal, normalize(fd * vec3(1., .82, 1.15)), fw * ${SH.FS.toFixed(2)})); }` : 'vFw = 0.;';
    s.vertexShader = s.vertexShader.replace('#include <common>', VP + (fu ? FACE_VERT : '')).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + FSM).replace('#include <begin_vertex>', `#include <begin_vertex>\nvBP = position; vBN = normal; vCl = aCl.x; vPit = aCl.y; vSd = aCl.z; vSdOn = step(.002, aCl.z); vAw = aCl.w; vAu = aAu;${SH.dbg ? 'vDbg = aDbg;' : ''}` + (fu ? 'transformed = faceMove(transformed);' : ''));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', FP + (fu ? FACE_FRAG : '') + (o.cut ? '\nuniform float uCut;' : '') + (o.nk ? '\nuniform vec3 uNk;' : '') + (o.legs ? '\nuniform float uLegY; uniform vec3 uLegC;' : '')).replace('#include <map_fragment>', `${fu ? FACE_UV : '#include <map_fragment>'}
      // 遮罩的紅（布料）、藍（滾邊）在領口、袖口附近存的是「離邊緣多遠」的斜坡：0.5 就是邊緣。用 0.5 當門檻、照畫面上一個像素的變化量做抗鋸齒，邊緣在貼圖很粗的地方（腋下）也是平滑的線
      vec4 mk = texture2D(uMask, vMapUv); float fwR = max(fwidth(mk.r) * .75, .012), fwB = max(fwidth(mk.b) * .75, .012), clo = smoothstep(.5 - fwR, .5 + fwR, mk.r), pr = 1. - smoothstep(.5 - fwB, .5 + fwB, mk.b), cloT = clo, rr = mk.r, rgh = mk.g; vec3 base0 = diffuseColor.rgb; if (vCl > .988) { diffuseColor.rgb = mix(vec3(max(.62, dot(diffuseColor.rgb, vec3(.33)))), diffuseColor.rgb, clo); clo = 1.; } else if (vCl > .4 && vCl < .512) clo = 0.; // 整片都是布料的地方不受貼圖接縫影響
      // 袖口一帶「照貼圖畫會錯」的地方改看頂點記的「離袖口曲線多遠」（跟遮罩的斜坡同一個函數，chars/vsd.py 算的），在頂點之間內插：
      // 這一帶的貼圖島很碎、有些三角形在貼圖上只佔兩三個像素，手一舉起來被拉大，照貼圖畫滾邊會變鋸齒、斷掉、在皮膚上拖出白條；照頂點畫就是一條連續的線。
      // 貼圖夠細、畫得對的三角形照舊看貼圖（貼圖畫的邊比頂點之間拉直線圓順）；哪些三角形算壞的是 vsd.py 事先比好的，壞三角形的頂點 vAu＝1（作主）。
      // vSd：頂點存的距離，每一階 1 公釐、128＝在曲線上；袖口範圍裡每個頂點都有真正的值，內插出來到處都對（vSdOn：範圍外沒有值的頂點不參加內插：vSd / vSdOn）。
      //      sdR 換算成跟遮罩斜坡同一種刻度（0.5＝邊緣、每 0.1＝1 公分），但不夾在 0～1。
      // vAu：內插後過半才用。「有沒有值」和「要不要用」分開，是因為只讓作主的頂點有值的話，三角形裡不作主的那一角會被另外兩角的值硬推成同一類，滾邊就多出一塊尖角。
      // vAw：掛在手臂上的程度。手臂那一側（過半）一律照貼圖：垂下來的手臂在幾何上是在袖口圈外面，不能照曲線當成球衣；圈內的手臂上也可能有護臂、臂環，不能照曲線當成皮膚。
      // 腋下補的面（貼圖上只有一小塊純色）每個頂點都有值、都作主、vAw＝0：整片照頂點。
      // 照頂點畫的地方，底色貼圖只有在「貼圖自己也很確定是這一類」的位置才用（wS、wC：離貼圖自己的邊緣 4～8 公釐以上），其餘用純色：
      //   布料＝這個人袖口外圈球衣的底色 uAcl、皮膚＝袖口內側的膚色（身體那側 uAsk、手臂那側 uAsk2；模型檔沒記就用淺灰、參考膚色）。壞三角形上底色貼圖也是糊的（布料白跟膚色混在一起），
      //   被拉大以後會是一條一條淡色。粗糙度也換成那一類的（uArf＝球衣、皮膚）：腋下補面在貼圖上是皮膚，畫成球衣的那段沿用皮膚的粗糙度會比旁邊反光、淡一塊
      // （畫面上一個像素的變化量 fwidth 要在 if 外面算：放在分支裡，有些手機的顯示晶片算出來是不定值）
      float sdR = .5 + (vSd / max(vSdOn, 1e-4) * 255. - 128.) / 100., sdF = max(fwidth(sdR) * .75, .012), auF = max(fwidth(vAu) * .75, .01), awF = max(fwidth(vAw) * .75, .01);
      if (vSdOn > .002) { float sdT = 1. + uJer.x * .10224 - sdR;
        float use = smoothstep(.5 - auF, .5 + auF, vAu) * (1. - smoothstep(.5 - awF, .5 + awF, vAw)), sdC = smoothstep(.5 - sdF, .5 + sdF, sdR);
        float wS = max(cloT, smoothstep(.38, .46, mk.r)), wC = smoothstep(.54, .62, mk.r) * cloT; diffuseColor.rgb = mix(diffuseColor.rgb, mix(mix(base0, mix(texture2D(map, uSkin, 3.).rgb, mix(uAsk.rgb, uAsk2, smoothstep(.3, .7, vAw)), uAsk.a), wS), mix(uAcl, diffuseColor.rgb, wC), sdC), use); rgh = mix(rgh, mix(mix(rgh, uArf.y, wS), mix(uArf.x, rgh, wC), sdC), use);
        clo = mix(clo, sdC, use); pr = mix(pr, 1. - smoothstep(.5 - sdF, .5 + sdF, sdT), use); rr = mix(rr, sdR, use); }
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(max(.6, dot(diffuseColor.rgb, vec3(.333)))), smoothstep(.68, .60, rr) * clo); vec3 cc = mix(uTrim, uPri, pr); 
      #ifdef HASNUM
      vec4 nm = jerseyNum(vBP, vBN); cc = mix(cc, nm.rgb, nm.a * pr);
      #endif
      ${o.cut ? 'if (clo > .5 && vBP.y > uCut) discard;' : ''}${o.nk && fu ? 'if (vBP.y < uF[5].z - .006) diffuseColor.rgb = mix(uNk, diffuseColor.rgb, smoothstep(.05, .13, diffuseColor.r - diffuseColor.b) * smoothstep(.12, .24, diffuseColor.r) * .45);' : ''}
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * cc, clo); if (vPit > .002) { vec3 pSk = texture2D(map, uSkin, 3.).rgb; float pA = smoothstep(0., .22, vPit); if (vCl < .25) pA *= 1. - smoothstep(.10, .24, distance(diffuseColor.rgb, pSk)); else pA *= 1. - clo; diffuseColor.rgb = mix(diffuseColor.rgb, pSk * .72, pA); }   // 腋下：陰影裡的膚色。沒有標布料的人物（工作人員、啦啦隊）只染本來就是膚色的地方，衣服保持原色   // 腋下：拉開的那幾片一律是陰影裡的皮膚色，不會把球衣滾邊的白色拖出來
      #ifdef SCALP
      { vec3 sd = (vBP - uScC) / uScR; float sl = length(sd); if (sl > .55 && vBP.y > uScC.y - uScR.y * 1.35) { float sx = (atan(sd.x, sd.z) / 6.2831853 + .5) * 24. - .5, s0 = floor(sx); int sa = int(mod(s0 + 24., 24.)), sb = int(mod(s0 + 25., 24.)); float hl = mix(uScH[sa], uScH[sb], sx - s0); diffuseColor.rgb = mix(diffuseColor.rgb, uScCol, smoothstep(hl + .03, hl + .12, sd.y / sl)); } }   // 頭髮底下的頭皮：髮色（髮束之間不會露出光頭）
      #endif
     ${o.legs ? 'if (vBP.y < uLegY && abs(vBP.x) < .27) diffuseColor.rgb = uLegC * (.55 + .45 * dot(diffuseColor.rgb, vec3(.33)));' : ''}${fu ? FACE_PAINT : ''}`).replace('#include <opaque_fragment>', `#include <opaque_fragment>
      if (uInk > .5) gl_FragColor.a = uInk < 1.5 ? mix(1., .8, clo) : .35;${SH.dbg ? 'gl_FragColor.rgb = mix(gl_FragColor.rgb * .35, vDbg, .85);' : ''}`).replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * (1. - vFw);') + `
      if (vPit > .002) normal = normalize(mix(normal, normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), smoothstep(0., .3, vPit) * ${SH.FN.toFixed(2)}));`).replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(rgh * mix(1. - uSweat * .35, 1., clo), .05, 1.);`); };
  m.defines = { ...(m.defines || {}), ...(o.num ? { HASNUM: 1 } : {}) }; m.customProgramCacheKey = () => 'char' + (o.num ? 1 : 0) + (fu ? 'f' : '') + (o.cut ? 'c' : '') + (o.nk ? 'n' : '') + (o.legs ? 'l' : '') + (m.defines.SCALP ? 's' : ''); return m;
}
// ---------- 骨架（直接寫骨頭矩陣貼圖） ----------
class Skel { constructor() { this.data = new Float32Array(16 * 16 * 4); this.boneTexture = new THREE.DataTexture(this.data, 16, 16, THREE.RGBAFormat, THREE.FloatType); this.boneTexture.needsUpdate = true; this.bones = []; this.boneInverses = []; } update() {} computeBoneTexture() {} dispose() {} }
const I4 = new THREE.Matrix4();
export const FPOSE = {  // 手指姿勢：[拇指1xyz, 拇指2z, 四指根節彎, 四指中節彎, 張開]
  relax: { th: [.05, .10, .10], t2: .15, c1: [.22, .28, .34, .40], c2: [.25, .32, .38, .45], sp: .02 }, open: { th: [0, -.15, 0], t2: 0, c1: [-.02, 0, 0, .02], c2: [.05, .05, .05, .08], sp: .10 },
  ball: { th: [.10, -.30, .15], t2: .15, c1: [.12, .10, .12, .16], c2: [.22, .22, .24, .28], sp: .17 }, fist: { th: [.5, .5, .5], t2: .7, c1: [1.25, 1.3, 1.35, 1.4], c2: [1.5, 1.55, 1.6, 1.6], sp: 0 }, point: { th: [.45, .4, .5], t2: .6, c1: [.02, 1.3, 1.35, 1.4], c2: [.06, 1.55, 1.6, 1.6], sp: 0 }, three: { th: [.5, .5, .5], t2: .7, c1: [1.2, .02, 0, .02], c2: [1.4, .06, .05, .08], sp: .1 }, ok: { th: [.55, .30, .35], t2: .35, c1: [.70, .06, .02, .04], c2: [.95, .10, .08, .10], sp: .12 }, thumb: { th: [-.55, -.55, -.35], t2: -.1, c1: [1.25, 1.3, 1.35, 1.4], c2: [1.5, 1.55, 1.6, 1.6], sp: 0 }, flick: { th: [.1, .1, .1], t2: .2, c1: [.55, .5, .55, .6], c2: [.35, .35, .4, .45], sp: .05 },
  two: { th: [.5, .5, .5], t2: .7, c1: [0, 0, 1.35, 1.4], c2: [.04, .04, 1.6, 1.6], sp: .13 }, four: { th: [.5, .55, .5], t2: .8, c1: [0, 0, 0, .02], c2: [.05, .05, .05, .08], sp: .09 }, horns: { th: [.5, .5, .5], t2: .7, c1: [0, 1.35, 1.35, .02], c2: [.05, 1.55, 1.6, .06], sp: .06 }, phone: { th: [-.45, -.55, -.3], t2: -.05, c1: [1.25, 1.3, 1.35, .05], c2: [1.5, 1.55, 1.6, .08], sp: .10 }, pinch: { th: [.42, .30, .25], t2: .35, c1: [.72, .62, .68, .75], c2: [.62, .55, .6, .65], sp: .02 }, hook: { th: [.15, .12, .15], t2: .3, c1: [.62, .66, .70, .74], c2: [.95, 1.0, 1.0, 1.0], sp: .02 }, beak: { th: [.35, .55, .25], t2: .25, c1: [.55, .55, .58, .62], c2: [.18, .18, .2, .22], sp: 0 }, grip: { th: [.30, .30, .25], t2: .45, c1: [1.12, 1.16, 1.16, 1.12], c2: [1.55, 1.6, 1.6, 1.55], sp: .03 }, clasp: { th: [.1, .2, .1], t2: .3, c1: [.75, .8, .85, .9], c2: [.55, .6, .6, .65], sp: .08 } };
export class Body {
  constructor(c, mat) {
    this.c = c; this.L = new Float32Array(NB * 4); for (let i = 0; i < NB; i++) this.L[i*4+3] = 1; this.root = new Float32Array(3); this.D = new Float32Array(NX * 4); this.P = new Float32Array(NX * 3); this.sk = new Skel(); this.tw = [0, 0];
    this.fp = [new Float32Array(16), new Float32Array(16)]; this.setFingers(0, 'relax', 1); this.setFingers(1, 'relax', 1);
    this.group = new THREE.Group(); this.mat = mat; const mk = g => { const m = new THREE.SkinnedMesh(g, mat); m.bind(this.sk, I4); m.bindMode = 'detached'; m.frustumCulled = false; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); m.matrixAutoUpdate = false; m.castShadow = true; m.receiveShadow = true; m.layers.enable(1); return m; };
    this.m0 = mk(c.geo0); this.m1 = mk(c.geo1); this.m1.visible = false; this.group.add(this.m0, this.m1);
  }
  lod(k) { this.m0.visible = k === 0; this.m1.visible = k === 1; if (this.hair) this.hair.lod(k); }
  setFingers(h, name, t) { const p = FPOSE[name], a = this.fp[h], v = [...p.th, p.t2, ...p.c1, ...p.c2, p.sp]; for (let i = 0; i < 13; i++) a[i] += (v[i] - a[i]) * t; }
  fk(from = 0) { const { L, D, P, root } = this, off = this.c.off; if (from === 0) { D[0] = L[0]; D[1] = L[1]; D[2] = L[2]; D[3] = L[3]; P[0] = root[0]; P[1] = root[1]; P[2] = root[2]; from = 1; }
    for (let k = from; k < NB; k++) { const p = XP[k]; qmul(D, k*4, D, p*4, L, k*4); qrot(T, 0, D, p*4, off[k*3], off[k*3+1], off[k*3+2]); P[k*3] = P[p*3] + T[0]; P[k*3+1] = P[p*3+1] + T[1]; P[k*3+2] = P[p*3+2] + T[2]; } }
  // 肩胛節律（說明見上面 RH）：照上臂的方向補上鎖骨該有的上提、前引；上臂、前臂、手整條跟著肩關節平移，方向不變。在手臂的各種修正（拿球、伸手）之前做，手才會從新的肩膀位置去搆目標
  rhythm(dt, fresh) {
    if (!RH.on) return; const { D, P } = this, c = this.c, off = c.off, Ai = c.Ai, R = this.rh || (this.rh = { a: new Float32Array(6), on: false, e: [0, 0], p: [0, 0] }), uc = B.UpperChest * 4;
    qmul(RT, 0, D, uc, Ai, uc); qrot(RT, 4, RT, 0, 0, 1, 0); qrot(RT, 7, RT, 0, 0, 0, 1); qrot(RT, 10, RT, 0, 1, 0, 0); const ux = RT[4], uy = RT[5], uz = RT[6], fx = RT[7], fy = RT[8], fz = RT[9], lx = RT[10], ly = RT[11], lz = RT[12], k = fresh || !(dt > 0) ? 1 : 1 - Math.exp(-dt * .693 / RH.hl);
    for (let s = 0; s < 2; s++) { const cl = s ? B.RShoulder : B.LShoulder, arm = cl + 1, fo = arm + 1, sx = s ? -1 : 1; let eu, ef, el;
      if (R.on && !fresh) { eu = R.a[s*3]; ef = R.a[s*3+1]; el = R.a[s*3+2]; } else { let x = P[fo*3] - P[arm*3], y = P[fo*3+1] - P[arm*3+1], z = P[fo*3+2] - P[arm*3+2]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; eu = x*ux + y*uy + z*uz; ef = x*fx + y*fy + z*fz; el = (x*lx + y*ly + z*lz) * sx; }
      const ang = Math.acos(clamp(-eu, -1, 1)), E = RH.E * Math.pow(clamp((ang - RH.A0) / (Math.PI - RH.A0), 0, 1), .9), pr = RH.F * clamp(ef, 0, 1) * (1 - .5 * Math.max(0, eu)) + RH.X * clamp(-el, 0, 1) - RH.Bk * clamp(-ef, 0, 1);
      let cx = P[arm*3] - P[cl*3], cy = P[arm*3+1] - P[cl*3+1], cz = P[arm*3+2] - P[cl*3+2]; const L = Math.hypot(cx, cy, cz) || 1; cx /= L; cy /= L; cz /= L; const Ecur = Math.asin(clamp(cx*ux + cy*uy + cz*uz, -1, 1)) - c.cl0[s*2], Pcur = Math.asin(clamp(cx*fx + cy*fy + cz*fz, -1, 1)) - c.cl0[s*2+1];
      // 這一格算不出來（手臂位置還沒準備好）就跳過，不把壞掉的數字留到下一格
      const de = clamp(E - Ecur, 0, .6), dp = pr > 0 ? clamp(pr - Pcur, 0, .4) : clamp(pr - Pcur, -.3, 0); if (!isFinite(de + dp)) { R.on = false; continue; } if (!isFinite(R.e[s] + R.p[s])) R.e[s] = R.p[s] = 0; R.e[s] += (de - R.e[s]) * k; R.p[s] += (dp - R.p[s]) * k; const e = R.e[s], q = R.p[s]; if (Math.abs(e) < .004 && Math.abs(q) < .004) continue;
      let nx = cy*uz - cz*uy, ny = cz*ux - cx*uz, nz = cx*uy - cy*ux; const nl = Math.hypot(nx, ny, nz) || 1; qaxis(RT, 16, nx / nl, ny / nl, nz / nl, e); qaxis(RT, 20, ux, uy, uz, -sx * q); qmul(RT, 24, RT, 20, RT, 16); qmul(D, cl*4, RT, 24, D, cl*4); qnorm(D, cl*4);
      qrot(RT, 28, D, cl*4, off[arm*3], off[arm*3+1], off[arm*3+2]); const dx = P[cl*3] + RT[28] - P[arm*3], dy = P[cl*3+1] + RT[29] - P[arm*3+1], dz = P[cl*3+2] + RT[30] - P[arm*3+2]; for (let b = arm; b <= arm + 2; b++) { P[b*3] += dx; P[b*3+1] += dy; P[b*3+2] += dz; } }
  }
  // 記下這一格手臂最後的方向（含程式做的伸手、拿球），下一格的肩胛節律用它
  rhythmEnd() { if (!RH.on) return; const { D, P } = this, c = this.c, R = this.rh; if (!R) return; const uc = B.UpperChest * 4; qmul(RT, 0, D, uc, c.Ai, uc); qrot(RT, 4, RT, 0, 0, 1, 0); qrot(RT, 7, RT, 0, 0, 0, 1); qrot(RT, 10, RT, 0, 1, 0, 0);
    for (let s = 0; s < 2; s++) { const arm = (s ? B.RShoulder : B.LShoulder) + 1, fo = arm + 1; let x = P[fo*3] - P[arm*3], y = P[fo*3+1] - P[arm*3+1], z = P[fo*3+2] - P[arm*3+2]; const l = Math.hypot(x, y, z); if (!(l > 1e-5) || !isFinite(l + RT[4] + RT[7] + RT[10])) { R.on = false; return; } x /= l; y /= l; z /= l; R.a[s*3] = x*RT[4] + y*RT[5] + z*RT[6]; R.a[s*3+1] = x*RT[7] + y*RT[8] + z*RT[9]; R.a[s*3+2] = (x*RT[10] + y*RT[11] + z*RT[12]) * (s ? -1 : 1); } R.on = true; }
  // 手指、前臂扭轉 → 寫入骨頭矩陣
  skin() {
    const { D, P } = this, off = this.c.off, jp = this.c.jp, Ai = this.c.Ai, M = this.sk.data;
    for (let h = 0; h < 2; h++) { const fo = h ? B.RForeArm : B.LForeArm, ha = h ? B.RHand : B.LHand, tw = 22 + h, sg = h ? -1 : 1, f = this.fp[h];
      // 手腕相對前臂的扭轉，前臂中段轉一半
      qinvmul(T, 0, D, fo*4, D, ha*4); let a = 2 * Math.atan2(T[0], T[3]); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; qaxis(T, 4, 1, 0, 0, a * .55); qmul(D, tw*4, D, fo*4, T, 4);
      qrot(T, 0, D, fo*4, off[tw*3], off[tw*3+1], off[tw*3+2]); P[tw*3] = P[fo*3] + T[0]; P[tw*3+1] = P[fo*3+1] + T[1]; P[tw*3+2] = P[fo*3+2] + T[2];
      for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) { const k = 24 + h * 10 + i * 2 + j, p = j ? k - 1 : ha;
        if (i === 0) { if (!j) qexp(T, 4, f[0], f[1] * sg, -f[2] * sg); else qexp(T, 4, 0, f[3] * .8 * sg, -f[3] * .5 * sg); } else if (!j) qexp(T, 4, 0, (1.5 - i + .7) * f[12] * sg * -1, -f[3 + i] * sg); else qexp(T, 4, 0, 0, -f[7 + i] * sg);
        qmul(D, k*4, D, p*4, T, 4); qrot(T, 0, D, p*4, off[k*3], off[k*3+1], off[k*3+2]); P[k*3] = P[p*3] + T[0]; P[k*3+1] = P[p*3+1] + T[1]; P[k*3+2] = P[p*3+2] + T[2]; } }
    for (let k = 0; k < NX; k++) { qmul(T, 0, D, k*4, Ai, k*4); const x = T[0], y = T[1], z = T[2], w = T[3], x2 = x+x, y2 = y+y, z2 = z+z, xx = x*x2, xy = x*y2, xz = x*z2, yy = y*y2, yz = y*z2, zz = z*z2, wx = w*x2, wy = w*y2, wz = w*z2, o = k * 16, jx = jp[k*3], jy = jp[k*3+1], jz = jp[k*3+2];
      const a = 1-(yy+zz), b = xy+wz, c = xz-wy, d = xy-wz, e = 1-(xx+zz), f = yz+wx, g = xz+wy, h = yz-wx, i = 1-(xx+yy); M[o] = a; M[o+1] = b; M[o+2] = c; M[o+4] = d; M[o+5] = e; M[o+6] = f; M[o+8] = g; M[o+9] = h; M[o+10] = i;
      M[o+12] = P[k*3] - (a*jx + d*jy + g*jz); M[o+13] = P[k*3+1] - (b*jx + e*jy + h*jz); M[o+14] = P[k*3+2] - (c*jx + f*jy + i*jz); M[o+15] = 1; }
    // 肩膀輔助骨：半轉、上臂不扭、上臂半扭（都以肩關節為軸）
    const sh = this.c.sh, tw = this.tw; for (let s = 0; s < 2; s++) { const par = s ? B.RShoulder : B.LShoulder, arm = s ? B.RArm : B.LArm, H = NX + s * 3, jx = jp[arm*3], jy = jp[arm*3+1], jz = jp[arm*3+2];
      qinvmul(T, 0, D, par*4, D, arm*4); let th = swingTwist(T, 0, T8); const pv = tw[s]; while (th - pv > Math.PI) th -= 2 * Math.PI; while (th - pv < -Math.PI) th += 2 * Math.PI; if (th > 4.4 || th < -4.4) th -= Math.sign(th) * 2 * Math.PI; tw[s] = th; const thb = sh[s*5+4];
      for (let q = 0; q < 3; q++) { if (q === 0) { qnlerp(T8, 4, sh, s*5, T8, 0, .5); qaxis(T8, 8, 1, 0, 0, thb); qmul(T8, 12, T8, 4, T8, 8); } else { qaxis(T8, 8, 1, 0, 0, q === 1 ? thb : (thb + th) / 2); qmul(T8, 12, T8, 0, T8, 8); }
        qmul(T, 4, D, par*4, T8, 12); qmul(T, 0, T, 4, Ai, arm*4); const x = T[0], y = T[1], z = T[2], w = T[3], x2 = x+x, y2 = y+y, z2 = z+z, xx = x*x2, xy = x*y2, xz = x*z2, yy = y*y2, yz = y*z2, zz = z*z2, wx = w*x2, wy = w*y2, wz = w*z2, o = (H + q) * 16;
        const a = 1-(yy+zz), b = xy+wz, c = xz-wy, d = xy-wz, e = 1-(xx+zz), f = yz+wx, g = xz+wy, h = yz-wx, i = 1-(xx+yy); M[o] = a; M[o+1] = b; M[o+2] = c; M[o+4] = d; M[o+5] = e; M[o+6] = f; M[o+8] = g; M[o+9] = h; M[o+10] = i;
        M[o+12] = P[arm*3] - (a*jx + d*jy + g*jz); M[o+13] = P[arm*3+1] - (b*jx + e*jy + h*jz); M[o+14] = P[arm*3+2] - (c*jx + f*jy + i*jz); M[o+15] = 1;
        if (q === 0) { // 腋下：跟著半轉，同時往肩關節收（手臂舉起來，腋下是凹進去的窩，不是一片撐開的膜）
          const dt = Math.abs(sh[s*5] * T8[0] + sh[s*5+1] * T8[1] + sh[s*5+2] * T8[2] + sh[s*5+3] * T8[3]), k = 1 + (SH.PS - 1) * smooth(0, SH.PA, 2 * Math.acos(Math.min(1, dt))), u = (NX + 6 + s) * 16;
          M[u] = a*k; M[u+1] = b*k; M[u+2] = c*k; M[u+4] = d*k; M[u+5] = e*k; M[u+6] = f*k; M[u+8] = g*k; M[u+9] = h*k; M[u+10] = i*k; M[u+12] = P[arm*3] - k * (a*jx + d*jy + g*jz); M[u+13] = P[arm*3+1] - k * (b*jx + e*jy + h*jz); M[u+14] = P[arm*3+2] - k * (c*jx + f*jy + i*jz); M[u+15] = 1; } } }
    for (let h = 0; h < 4; h++) { const hg = HINGE[h], up = hg[0], lo = hg[1], o = hg[2] * 16, jx = jp[lo*3], jy = jp[lo*3+1], jz = jp[lo*3+2]; qmul(T8, 0, D, up*4, Ai, up*4); qmul(T8, 4, D, lo*4, Ai, lo*4); qnlerp(T, 0, T8, 0, T8, 4, .5);
      const x = T[0], y = T[1], z = T[2], w = T[3], x2 = x+x, y2 = y+y, z2 = z+z, xx = x*x2, xy = x*y2, xz = x*z2, yy = y*y2, yz = y*z2, zz = z*z2, wx = w*x2, wy = w*y2, wz = w*z2, a = 1-(yy+zz), b = xy+wz, c = xz-wy, d = xy-wz, e = 1-(xx+zz), f = yz+wx, g = xz+wy, hh = yz-wx, i = 1-(xx+yy);
      M[o] = a; M[o+1] = b; M[o+2] = c; M[o+4] = d; M[o+5] = e; M[o+6] = f; M[o+8] = g; M[o+9] = hh; M[o+10] = i; M[o+12] = P[lo*3] - (a*jx + d*jy + g*jz); M[o+13] = P[lo*3+1] - (b*jx + e*jy + hh*jz); M[o+14] = P[lo*3+2] - (c*jx + f*jy + i*jz); M[o+15] = 1; }
    this.sk.boneTexture.needsUpdate = true;
  }
}
// 貼圖處理工具離線用：算出每個頂點「屬於手臂的程度」（0＝身體、1＝手臂；存在 aCl 第 4 個位元組）
export { reskin as _reskin };
