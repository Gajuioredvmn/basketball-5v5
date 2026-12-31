import {len3} from './skel.js';
import {fitNeck} from './neck.js';
// 球員模型：讀檔、材質（隊色、號碼）、骨架計算
import { resolve,followSeams } from './seams.js';
import { Fabric } from './fabric.js';
import {fitCourtBuffer} from './court-fit.js';
import { courtLevels, closerCourt } from './court-lod.js';
import { slimArms } from './arm-fit.js';
import {FPOSE, fittedPoses, fingerSpread} from './hand-poses.js';
export {FPOSE};
import {fitHands} from './hand-rig.js';
import { extendFlanks } from './skin-contact.js';
import { SKIN_LIGHT, ARM_BUILD } from './skin-light.js';
import { fitCalves } from './calf-fit.js';
import { PORTRAIT } from './portrait.js';
import {COACH_UNIFORMS,COACH_SHAPE,COACH_PAINT} from './coach-portrait.js';
import { fitAthlete } from './proportions.js';
import sleeves from './sleeves.json';
import tones from './skintone.json';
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
function reskin(J, W, P, jp, n, idx, k, cloth, dbg, pit8, kit) {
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
  // UV 接縫的重複頂點共用同一個布料權重，位移後接縫才不會張開。
  if (cloth && pit8 && kit) {
    const mask = new Float32Array(ng), tmp = new Float32Array(ng);
    for (let i = 0; i < n; i++) if (cloth[i*4+3] > 60) mask[g[i]] = 1;
    for (let r = 0; r < 3; r++) {
      for (let v = 0; v < ng; v++) {
        let den = 0, a = 0;
        for (let j = st[v]; j < st[v+1]; j++) { den += ew[j]; a += ew[j] * mask[adj[j]]; }
        tmp[v] = den ? lerp(mask[v], a / den, .7) : mask[v];
      }
      mask.set(tmp);
    }
    for (let i = 0; i < n; i++) pit8[i*4] = Math.round(mask[g[i]] * 255);
  }
  return skinV;
}
// 以肩關節為中心，把貼圖和腋窩補面改用同一條袖口曲線。只在舉手會拉開的下半圈取代原遮罩。
function fitKit(name, P, jp, k, hem, cloth, attr) {
  const curve = sleeves[name], hip = jp[1], n = P.length / 3, drape = new Int8Array(n * 4);
  if (!curve) return drape;
  for (let i = 0; i < n; i++) {
    const fabric = attr[i*4] / 255;
    attr[i*4] = cloth[i*4+3] > 110 ? 255 : cloth[i*4+3] > 20 ? 192 : 128;
    const j = i * 3, x = P[j], y = P[j+1], z = P[j+2], side = x > 0 ? 1 : -1;
    const a = (x > 0 ? B.LArm : B.RArm) * 3, down = (jp[a+1] - y) / k;
    // 範圍外的布料頂點（胸口正中、肩帶上緣、腋下更下面）也要算：它們和範圍內的頂點共用三角形，留著 0 的話內插到一半會被當成皮膚，
    // 球衣上就多一塊淡色的三角形。皮膚頂點維持原樣（0＝皮膚）。
    if ((down > -.05 && down < .30 && Math.abs(x) > .06*k) || attr[i*4] > 128) {
      const dy = y - jp[a+1] + .04*k, dz = z - jp[a+2], u = (Math.atan2(dz, dy)/Math.PI + 1)*24 + 47.5, b = Math.floor(u);
      const r = .001*k * lerp(curve[b%48], curve[(b+1)%48], u-b);
      const sd = Math.hypot(dy, dz) - .8*(x - jp[a])*side - r;
      const skin = smooth(.30, .55, attr[i*4+3] / 255);
      attr[i*4+2] = Math.round(128 + 2540 * clamp(lerp(sd, Math.min(sd, -.015), skin), -.05, .05));
    }
    // 胸腹留鬆量，腰頭、肩帶固定。褲管依各自的大腿軸放寬，內側向跨下收回。
    const h = (y - hip) / k, cuff = (y - hem) / k;
    if (h > .42 || cuff < -.03 || Math.abs(x) > .32*k || !fabric) continue;
    const shirt = fabric * smooth(.005, .075, h) * smooth(.36, .14, h) * smooth(.10, .21, down);
    const pants = fabric * smooth(.005, -.095, h) * smooth(-.025, .028, cuff);
    const leg = (x > 0 ? B.LUpLeg : B.RUpLeg)*3, t = clamp((jp[leg+1]-y)/(jp[leg+1]-jp[leg+4]));
    const dx = x - (h < 0 ? lerp(jp[leg], jp[leg+3], t) : 0), dz = z - (h < 0 ? lerp(jp[leg+2], jp[leg+5], t) : jp[2]);
    const wave = Math.sin(6*Math.atan2(dx,dz) + 3*h), free = smooth(.035, .11, Math.abs(x)/k);
    const extra = k*((.031 + .006*wave)*shirt + (.016 + .010*t + .004*wave)*pants);
    const len = Math.max(.06*k, Math.hypot(dx, dz));
    P[j] += extra * dx / len * (h < 0 ? free : 1);
    P[j+2] += extra * dz / len * .62;
    drape[i*4] = Math.round(127 * shirt);
    drape[i*4+1] = Math.round(127 * pants * free * t);
    drape[i*4+2] = Math.round(2500 * (P[j] - x));
    drape[i*4+3] = Math.round(2500 * (P[j+2] - z));
  }
  return drape;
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
// Each figure carries three 1024 textures, 17 MB once unpacked, and there are
// some thirty figures. The mask (roughness, paint areas) looks the same at half
// size. So does a player's normal map on a phone: his skin and cloth detail is
// drawn by the shader. The crew's normal maps hold their clothes and stay whole.
const PHONE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const texSize = (file, i) => i === 2 || i === 1 && PHONE && /^(pro_|hu50)/.test(file) ? 512 : 0;
let hands;   // 全部球員共用的手部細節圖：R 高低、G 膚色深淺、B 指甲
export async function loadChar(base, n, get) {
  // Local 50 prototype. Keep the player id (faces, stats and animations) stable.
  const legacy = new URLSearchParams(location.search);
  const fitted = sleeves[n] && !legacy.has('legacyRoster') && !(n==='k2' && legacy.has('legacy50'));
  const file = fitted ? (n==='k2' ? 'hu50' : 'pro_'+n) : n;
  const pk = await get(`${base}${file}.bin`), h = new Uint32Array(pk, 4, 4); let o = 20; const sl = [...h].map(l => { o += l; return pk.slice(o - l, o); }), bin = sl[0], [tb, tn, tm] = await Promise.all(sl.slice(1).map((b, i) => get.bitmap(new Blob([b], { type: 'image/webp' }), texSize(file, i))));
  const hl = new DataView(bin).getUint32(0, true), m = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, hl))), sec = k => new Uint8Array(bin, 4 + hl + m.secs[k][0], m.secs[k][1]);
  const at = { position: new THREE.BufferAttribute(new Int16Array(dv(m.n, 8, sec('pos'))), 4), normal: new THREE.BufferAttribute(new Int8Array(dv(m.n, 4, sec('nor'))), 4, true), uv: new THREE.BufferAttribute(new Uint16Array(dv(m.n, 4, sec('uv'))), 2, true), skinIndex: new THREE.BufferAttribute(new Uint8Array(dv(m.n, 4, sec('jnt'))), 4), skinWeight: new THREE.BufferAttribute(new Uint8Array(dv(m.n, 4, sec('wgt'))), 4, true) };
  const pf = new Float32Array(m.n * 3), ps = at.position.array; for (let i = 0; i < m.n; i++) { pf[i*3] = ps[i*4] / 14000; pf[i*3+1] = ps[i*4+1] / 14000; pf[i*3+2] = ps[i*4+2] / 14000; } at.position = new THREE.BufferAttribute(pf, 3);
  const nf = new Int8Array(at.normal.array), q8 = new Uint8Array(m.n * 4); at.normal = new THREE.BufferAttribute(nf, 4, true); if (m.cl) for (let i = 0; i < m.n; i++) { q8[i*4] = nf[i*4+3] > 110 ? 255 : nf[i*4+3] > 20 ? 192 : 128; q8[i*4+2] = Math.max(0, Math.min(255, ps[i*4+3])); } at.aCl = new THREE.BufferAttribute(q8, 4, true);   // 頂點是不是球衣布料（1＝布料、0.75＝邊界穿過這附近，照貼圖畫、0.5＝不是、0＝沒標）
  let replaceHands;
  if(m.atelier){
    q8.set(new Uint8Array(dv(m.n, 4, sec('kit'))));
    if(m.parts)extendFlanks(at,m.H,m.jp);
    at.aDrape = new THREE.BufferAttribute(new Uint8Array(dv(m.n,4,sec('sway'))),4,true);
    at.aPattern=new THREE.BufferAttribute(new Int16Array(dv(m.n,8,sec('ref'))),4);
    fitNeck(m,at);
    replaceHands=fitHands(m,at);
    if(!at.aHand)at.aHand=new THREE.BufferAttribute(new Uint16Array(m.n*4),4,true);   // 沒給的話顯示卡會當成 (0,0,0,1)，整個人被當成手
    if(replaceHands)hands||=get('hand.webp',true).then(b=>{const t=new THREE.Texture(b);t.flipY=false;t.colorSpace=THREE.NoColorSpace;t.anisotropy=4;t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;t.needsUpdate=true;return t});
  }
  const J0 = at.skinIndex.array.slice(), W0 = at.skinWeight.array.slice(), jp0 = new Float32Array(m.jp.flat()); let skinV = -1; const t0_ = performance.now(); if (!m.atelier && SH.on) { const t = new Uint8Array(m.t0 * 4); MD.decodeIndexBuffer(t, m.t0, 4, sec('i0')); skinV = reskin(at.skinIndex.array, at.skinWeight.array, pf, jp0, m.n, new Uint32Array(t.buffer), m.H / 1.9, m.cl ? nf : null, SH.dbg ? (at.aDbg = new THREE.BufferAttribute(new Float32Array(m.n * 3), 3)).array : null, q8, sleeves[n]); if (globalThis.__shlog) globalThis.__shlog.push(n + ' ' + (performance.now() - t0_).toFixed(1) + 'ms'); } if (!m.atelier && m.cl && SH.col !== false) collarSkin(at.skinIndex.array, at.skinWeight.array, pf, jp0, m.n, m.H / 1.9, nf);   // J0、W0：原本的權重（算碰撞外形、裁西裝用）
  if (m.atelier) {
    // Shoulder helpers affect deformation. The collision hull belongs to the parent arm.
    for (let i=0;i<J0.length;i++) {
      if (J0[i]===50 || (J0[i]>=44 && J0[i]<47)) J0[i]=B.LArm;
      if (J0[i]===51 || (J0[i]>=47 && J0[i]<50)) J0[i]=B.RArm;
    }
  } else if (sleeves[n]) at.aDrape = new THREE.BufferAttribute(fitKit(n, pf, jp0, m.H / 1.9, m.hemY, nf, q8), 4, true);
  const geo = (k, c) => { const t = new Uint8Array(c * 4); MD.decodeIndexBuffer(t, c, 4, sec(k)); const g = new THREE.BufferGeometry(); for (const a in at) g.setAttribute(a, at[a]); const raw=new Uint32Array(t.buffer), u=replaceHands?replaceHands(raw):raw; g.setIndex(new THREE.BufferAttribute(m.n < 65536 ? new Uint16Array(u) : u, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3); return g; };
  const tex = (img, srgb) => { const t = new THREE.Texture(img); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; t.onUpdate = () => { t.onUpdate = null; if (img.close) img.close(); }; return t; };   // 上傳到顯示卡後就把原圖釋放，省記憶體
  const off = new Float32Array(m.off.flat()), Ai = new Float32Array(NX * 4); m.bind.forEach((q, i) => { Ai[i*4] = -q[0]; Ai[i*4+1] = -q[1]; Ai[i*4+2] = -q[2]; Ai[i*4+3] = q[3]; });
  // 保留貼圖、臉部定位點和球衣滾邊的原始座標。
  const build = m.atelier ? {hands:!!replaceHands,base:new Float32Array(m.base.flat()), headScale:m.headScale,
    parts:m.parts, fitted:!!m.physique, tint:new THREE.Color().setRGB(...m.tint.map(v=>v/255), THREE.SRGBColorSpace)} : sleeves[n] ? fitAthlete(n, m.H, pf, jp0, off, Ai, J0, W0, at.skinIndex.array) : null;
  if (build && !m.atelier) at.aPattern = new THREE.BufferAttribute(ps,4);
  const leg = Math.hypot(off[B.LLeg*3], off[B.LLeg*3+1], off[B.LLeg*3+2]) + Math.hypot(off[B.LFoot*3], off[B.LFoot*3+1], off[B.LFoot*3+2]);
  // 鞋底高度：腳踝、腳尖關節離地
  const uvA = at.uv.array, c = { build, name: n, H: m.H, off, Ai, J0, W0, skinUV: skinV < 0 ? null : [uvA[skinV*2] / 65535, uvA[skinV*2+1] / 65535], jp: jp0, geo0: geo('i0', m.t0), geo1: geo('i1', m.t1), hand: replaceHands ? await hands : null, base: tex(tb, true), nrm: tex(tn), msk: tex(tm), leg, k: leg / LEG, hem: m.hemY };
  {
    const cut=await courtLevels(n,(m.parts?c.geo0:c.geo1).index.array,at,!m.parts,get);
    const level=u=>{const g=new THREE.BufferGeometry();for(const k in at)g.setAttribute(k,at[k]);g.setIndex(new THREE.BufferAttribute(m.n<65536?new Uint16Array(u):u,1));g.boundingSphere=c.geo1.boundingSphere;return g};
    if(m.parts)c.geo2=level(cut[0]);
    if(m.parts && cut.length===3)c.geoFocus=level(closerCourt(cut[0],cut[1],c.geo0.index.array,at));
    c.geo3=level(cut[cut.length-1]);
  }
  if(m.atelier && m.parts)fitCalves(m,at,c.geo0.index.array);
  if(m.atelier && !globalThis.NOSLIM)slimArms(pf,J0,W0,jp0,m.n);
  c.tris=[c.geo0,c.geo1,c.geo2,c.geo3].filter(Boolean).map(g=>g.index.count/3);
  c.ankleY = c.jp[B.LFoot*3+1]; c.toeY = c.jp[B.LToe*3+1];
  c.cl0 = new Float32Array(4); for (let s = 0; s < 2; s++) { const cl = s ? B.RShoulder : B.LShoulder, x = jp0[(cl+1)*3] - jp0[cl*3], y = jp0[(cl+1)*3+1] - jp0[cl*3+1], z = jp0[(cl+1)*3+2] - jp0[cl*3+2], l = Math.hypot(x, y, z) || 1; c.cl0[s*2] = Math.asin(y / l); c.cl0[s*2+1] = Math.asin(z / l); }   // 原始姿勢時鎖骨的上提角、前引角
  c.sh = new Float32Array(10); for (let s = 0; s < 2; s++) { qmulinv(T, 0, Ai, (s ? B.RShoulder : B.LShoulder) * 4, Ai, (s ? B.RArm : B.LArm) * 4); c.sh[s*5+4] = swingTwist(T, 0, T8); c.sh.set(T8.subarray(0, 4), s * 5); }   // 原始姿勢時上臂相對鎖骨的擺動與扭轉
  return c;
}
// ---------- 材質 ----------
// Rest-space relief shared by the silhouette and the lighting pass.
// Axes match the two sections of the Blender arm. The cuff, inside of
// the sleeve opening and elbow hinge keep their original clearance.
const ARM_RELIEF = `
// Pattern-space elbow (x,z), knee (x,z) for this athlete. The y
// landmarks are constant after height normalization, the widths vary.
uniform vec4 uJoints, uArmBuild;
float armRelief(vec3 ref,float flex,float lift,float shade){
  vec3 p=vec3(abs(ref.x),ref.yz)-vec3(uJoints.x,1.414,uJoints.y);
  float s=dot(p,vec3(.35,-.935,-.05));
  float lateral=p.x-.35*s;
  float front=smoothstep(-.012,.069,p.z+.05*s);
  float outer=smoothstep(-.044,.028,lateral);
  // The biceps belly travels toward the shoulder and shortens as
  // the elbow closes. The long head of triceps takes the opposite load.
  float peak=s+.125+.049*flex;
  float taut=flex*(2.-flex);
  float biceps=exp(-(135.+106.*flex)*peak*peak)*front*front;
  float triceps=exp(-113.*(s+.166)*(s+.166))*(1.-front);
  float shoulder=s+.267-.31*lateral;
  float cap=exp(-161.*shoulder*shoulder)*outer;
  float radius=s-.079;
  float forearm=exp(-232.*radius*radius)*smoothstep(.004,.041,lateral-.19*s);
  float tendon=exp(-750.*(s+.045)*(s+.045))*front;
  float split=exp(-665.*(shoulder-.075)*(shoulder-.075))*outer;
  // Hold the shoulder cap at rest too. The deltoid tapers into the
  // upper arm; leave the hinge, armpit and wrist on the rig.
  // Only add bulk on the exposed lateral surface. The upper limit is
  // below the jersey seam even at full reach, the lower one above the hinge.
  // Lighting falls off more gradually than vertex motion so the seam
  // constraint does not show up as a horizontal shine across the cap.
  float exposed=smoothstep(-.011-.022*shade,.030+.012*shade,lateral)*
    smoothstep(-.294-.065*shade,-.210,s)*
    (1.-smoothstep(-.090,-.036,s));
  float muscle=uArmBuild.x*((.0055+.0045*lift*uArmBuild.w)*cap-.0006*split)
    +uArmBuild.y*(.005+.006*taut*uArmBuild.w)*biceps
    +uArmBuild.z*(.008-.002*flex)*triceps;
  return exposed*min(.013,muscle*(1.-.62*shade))+((.0018+.0069*taut)*biceps+(.0037-.0025*flex)*triceps-.00125*flex*tendon+
    (.0022+.0039*lift)*cap-(.0008+.0011*lift)*split+
    (.0011+.0023*flex)*forearm)*smoothstep(-.395,-.315,s)*
    (1.-smoothstep(.136,.202,s))*smoothstep(-.061,-.008,lateral);
}`;
const VP = `#include <common>
#ifdef ATELIER
${ARM_RELIEF}
attribute vec3 aFabric;
varying vec3 vNeck; attribute vec4 aHand; varying vec4 vHand;
attribute vec3 aContact;
#endif
#ifdef KIT
attribute vec4 aPattern;
#define REST_POS (aPattern.xyz / 14000.)
#else
#define REST_POS position
#endif
uniform float uHeadScale;
attribute vec4 aDrape; attribute vec4 aCl; varying float vCl; varying float vPit; varying float vSd; varying float vArm; varying float vAw; varying float vBend; varying float vLift; uniform vec2 uShoulder; uniform vec4 uJer; varying float vFw; varying vec3 vBP; varying vec3 vBN; uniform vec3 uSway; uniform vec4 uBall; uniform vec4 uHem;` + (SH.dbg ? '\nattribute vec3 aDbg; varying vec3 vDbg;' : '');
const FP = `#include <common>
#ifdef ATELIER
${ARM_RELIEF}
${SKIN_LIGHT}
uniform vec3 uBodyTint;
uniform vec4 uStrain;
uniform sampler2D uHand; varying vec4 vHand;
varying vec3 vNeck;
#endif
varying float vCl; varying float vPit; varying float vSd; varying float vArm; varying float vAw; varying float vBend; varying float vLift; uniform vec2 uShoulder; varying float vFw; varying vec3 vBP; varying vec3 vBN; ${SH.dbg ? 'varying vec3 vDbg;' : ''} uniform vec2 uSkin; uniform vec4 uTone; uniform sampler2D uTat; uniform vec3 uScC, uScR, uScCol; uniform float uScH[24]; uniform vec3 uPri, uTrim, uNumC; uniform sampler2D uMask, uNum; uniform vec4 uNumR, uJer; uniform float uSweat, uSweatTime, uInk; uniform vec2 uBrowDry; uniform vec4 uClothWet;
vec4 jerseyNum(vec3 p, vec3 n){ // 前後號碼：依原始姿勢的位置投影
  float fr = step(0., n.z), H = uJer.x; vec2 c = vec2(0., uJer.y), s = vec2(uJer.z);
  vec2 q = vec2(p.x * mix(-1., 1., fr), p.y - c.y) / s + .5; if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1. || abs(n.z) < .18 * length(n)) return vec4(0.);
  vec2 uv = uNumR.xy + vec2((q.x + (1. - fr)) * .5, 1. - q.y) * uNumR.zw; return texture2D(uNum, uv, -.57); }`;
// The head atlas has its own scale and origin. Apply moisture after the
// portrait's gloss pass so it cannot be overwritten by eye/skin shading.
const FACE_SWEAT = `
  #ifdef ATELIER
  // Distant faces skip expression deformation, but still reflect light.
  if(vCl<.12 && vBP.y>uF[0].x && vBP.z>.02 && uSweat>.005 && uInk<.5) {
    bool left=vBP.x>.5*(uF[1].x+uF[2].x);
    vec4 eye=left?uF[1]:uF[2], brow=left?uF[6]:uF[7];
    float side=left?1.:-1.;
    vec2 uv=(vBP.xy-vec2(uF[4].x,eye.y))/fs;
    float outer=(side*(vBP.x-eye.x)-eye.z)/fs;
    float above=(vBP.y-max(brow.y,brow.w))/fs;
    // Use rounded, sloping wet zones. A horizontal lower edge reads
    // like a white stripe beneath both eyes on the broadcast camera.
    float lateral=min(1.,abs(uv.x)/.058);
    float arch=above+.014*lateral*lateral;
    float forehead=smoothstep(-.002,.021,above)*(1.-smoothstep(.037,.071,arch));
    float temple=smoothstep(.003,.014,outer)*smoothstep(-.062,-.023,uv.y)*
      (1.-smoothstep(.02,.048,above));
    vec2 malar=vec2((abs(uv.x)-uF[9].x/fs)/.025,
      (uv.y+.024-.24*(abs(uv.x)-.034))/.016);
    float cheek=faceFalloff(malar);
    float nose=(1.-smoothstep(.005,.014,abs(uv.x)))*smoothstep(-.043,-.028,uv.y)*
      (1.-smoothstep(.001,.016,uv.y));
    // A broad wet film survives minification. Only subpixel drops are
    // filtered out. Keep the hair, headband, eyes and brows dry.
    float red=diffuseColor.r;
    // Pale skin under white stadium lights loses chroma. Let the
    // brow and temple keep small highlights without lifting the
    // whole face or adding a wet film to white fabric and scalp.
    float fair=smoothstep(.34,.7,red);
    float skin=smoothstep(.041,.133,red)*smoothstep(.16-.05*fair,.37-.09*fair,(red-diffuseColor.b)/max(red,.001));
    float zone=max(max(forehead,temple),max(.83*cheek,.98*nose))*
      smoothstep(.016,.036,vBP.z/fs)*(1.-scalp)*(1.-vJoin)*(1.-max(fEye,fLid))*skin;
    // Wipe contact sweeps across the forehead. Keep the nose, eyes and
    // cheek wet. Each side starts beading again on its own clock.
    float wiped=mix(uBrowDry.x,uBrowDry.y,smoothstep(-.019,.019,uv.x));
    float path=smoothstep(-.003,.012,above)*(1.-smoothstep(.038,.066,above))*
      (1.-smoothstep(.047,.079,abs(uv.x)));
    float wet=zone*film*(1.-.95*wiped*path);
    if(wet>.001) {
      float span=pixelSpan/fs;
      float patchiness=1.-smoothstep(.002,.009,span);
      if(patchiness>0.)surface=patchiness*skinVariation(vBP*(97./fs)+uBodyTint);
      // The cheek takes a much softer lobe than the nose, especially
      // in profile where the malar plane can face the lights directly.
      float malarFilm=cheek*(1.-nose)*(1.-temple);
      sweatFilm=min(1.,wet*(.85+.14*nose+.18*surface-.28*malarFilm));
      if(span<.0062) {
        uv.x+=side*smoothstep(.028,.065,abs(uv.x))*.58*(uF[0].w-vBP.z)/fs;
        vec2 cell=mat2(1.,.37,-.33,1.)*uv/vec2(.0051,.0064);
        cell+=fract(uJer.x*vec2(41.,23.))+vec2(.23,.28)*sin(cell.yx*vec2(1.27,.85));
        vec3 h=fract(floor(cell).xyx*vec3(.1031,.11369,.13787));
        h+=dot(h,h.yzx+19.19);
        vec3 seed=fract((h.xxy+h.yzz)*h.zyx);
        vec2 d=(fract(cell)-.23-.54*seed.xy)/vec2(.175,.195+.04*temple);
        d/=.41+.72*seed.x*seed.x;
        float islands=.5+.5*sin(116.*uv.x+45.*uv.y)*sin(219.*uv.y-36.*uv.x);
        float present=wet*smoothstep(.24,.68,seed.z+.21*islands-.18*cheek)*
          (1.-smoothstep(.00072,.0027,span));
        faceBead=present*(1.-smoothstep(.04,1.,dot(d,d)));
        // A drop grows above the outer brow and runs past the eye towards
        // the cheek. The two temples have different travel times.
        float t=fract(uSweatTime*(left?.178:.149)+(left?.11:.63));
        float travel=smoothstep(.12,.89,t);
        float depth=.045-uv.y;
        float x=outer-.011-.003*sin(80.*depth)+.006*smoothstep(.05,.1,depth)
          +.00051*sin(544.*depth+side)+.00034*sin(922.*depth);
        float dy=depth-.096*travel;
        float run=wet*smoothstep(.38,.88,uSweat)*smoothstep(.0,.14,t)*
          (1.-smoothstep(.75,1.,t))*(1.-smoothstep(.002,.0062,span));
        vec2 bulb=vec2(x/.00142,dy/.00248);
        float tip=1.-smoothstep(.1,1.,dot(bulb,bulb));
        float trail=(1.-smoothstep(.00008,.00084,abs(x)))*
          smoothstep(-.032,-.008,dy)*(1.-smoothstep(-.004,.001,dy));
        faceBead=max(faceBead,run*(tip+.54*trail));
        beadHeight=faceBead+run*(.14*tip+.105*trail);
        relief+=.00036*beadHeight;
      }
      diffuseColor.rgb*=1.-.135*sweatFilm-.135*faceBead;
      mk.g=mix(mk.g,min(mk.g,.505-.073*nose+.068*surface),sweatFilm);
      mk.g=mix(mk.g,min(mk.g,.19),faceBead);
    }
  }
  #endif`;
export function charMaterial(c, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map: c.base, normalMap: c.nrm, roughness: 1, metalness: 0 }); m.normalScale.set(.9, .9);
  m.userData.boothSpeech = c.name === 'ca3';
  const ref = c.build?.base || c.jp;
  // uTone：這個人袖口內側的膚色（src/skintone.json，tools/chars/skintone.mjs 從貼圖算的）。腋下和袖口下半圈補膚色時用它；
  // 沒有資料的角色（工作人員、啦啦隊…）照舊在貼圖上取樣（uSkin：上臂靠手肘的一個頂點，取模糊過的顏色——戴袖套的人會取到袖套的顏色，所以球員不用）。
  const u = m.userData.u = { uHeadScale: { value: c.build?.headScale || 1 }, uBall: { value: new THREE.Vector4(0, -10, 0, 0) }, uShoulder: { value: new THREE.Vector2(ref[B.LArm*3+1], ref[B.RArm*3+1]) }, uMask: { value: c.msk }, uTat: { value: o.tat || null }, uPri: { value: new THREE.Color(o.pri ?? 0xffffff) }, uTrim: { value: new THREE.Color(o.trim ?? 0x222222) }, uNumC: { value: new THREE.Color(0xffffff) }, uNum: { value: o.num || null }, uNumR: { value: new THREE.Vector4(...(o.rect || [0, 0, 1, 1])) }, uJer: { value: new THREE.Vector4(c.H, ref[B.Neck*3+1] - .27 * c.H / 1.9, .42 * c.H / 1.9, 0) }, uSway: { value: new THREE.Vector3() }, uHem: { value: new THREE.Vector4(c.hem, c.jp[B.Hips*3+1], 0, 0) }, uSweat: { value: 0 }, uSweatTime: { value: 0 }, uBrowDry: { value: new THREE.Vector2() }, uClothWet: { value: new THREE.Vector4(0,0,0,0) }, uInk: { value: 0 }, uSkin: { value: new THREE.Vector2(...(c.skinUV || [.5, .5])) }, uTone: { value: tones[c.name] ? new THREE.Vector4(...new THREE.Color().setRGB(tones[c.name][0] / 255, tones[c.name][1] / 255, tones[c.name][2] / 255, THREE.SRGBColorSpace).toArray(), 1) : new THREE.Vector4(0, 0, 0, 0) }, uScC: { value: new THREE.Vector3() }, uScR: { value: new THREE.Vector3(1, 1, 1) }, uScCol: { value: new THREE.Color(0x15100d) }, uScH: { value: new Float32Array(24).fill(2) } }, fu = faceUniforms(c.name); if (fu) Object.assign(u, fu); if (o.cut) u.uCut = { value: o.cut }; if (o.nk) u.uNk = { value: new THREE.Color(o.nk) }; if (o.legs) { u.uLegY = { value: o.legs[0] }; u.uLegC = { value: new THREE.Color(o.legs[1]) }; }   // legs：[高度, 顏色]＝這個高度以下一律當深色長褲與皮鞋
  if(o.coach){
    const {features:v,kit}=o.coach;
    u.uCoachForm={value:new THREE.Vector4(v[0],v[1],v[2],v[3])};
    u.uCoachCut={value:new THREE.Vector4(v[4],+(c.name==='co2'),v[5],v[6])};
    ['uJacket','uShirt','uSuit','uClubPin','uCoachHair','uComplexion'].forEach((key,i)=>{
      u[key]={value:new THREE.Color(kit[i])};
    });
  }
  if (c.build?.parts) {
    u.uBodyTint = {value:c.build.tint};
    const e=3*B.LForeArm, k=3*B.LLeg;
    u.uArmBuild = {value:new THREE.Vector4(...(ARM_BUILD[c.name] || [0,0,0,0]).map((v,i)=>i<3?v*.5:v))};
    u.uJoints = {value:new THREE.Vector4(c.jp[e],c.jp[e+2],c.jp[k],c.jp[k+2]).multiplyScalar(2.14/c.H)};
    u.uHand = {value:c.hand};
    u.uStrain = {value:new THREE.Vector4(0,0,0,0)};
    u.uJer.value.y=1.438*c.H/2.14;
    u.uJer.value.z=.445*c.H/2.14;
    m.side=THREE.DoubleSide;
    // Keep the visible face of a thin knit from shadowing itself.
    m.shadowSide=THREE.BackSide;
  }
  // Depth must see the same cloth offsets, cuff lift and seam corrections
  // as colour. Otherwise the original shorts cast stripes on the bent leg.
  const deform = s => { Object.assign(s.uniforms, u);
    // 臉的打光用「圓順的頭」的法線：貼圖本身已經有五官的明暗，低面數網格上的小凹凸和法線貼圖再打一次光，臉會髒、嘴邊多出一圈紋路。眉毛上面一點到下巴、臉的正面才套用，往耳朵、髮際淡出
    const FSM = fu ? `{ float s_ = uF[0].y; vec3 fc = vec3(uF[4].x, mix(uF[4].y, uF[1].y, .55), uF[0].w - .112 * s_), fd = REST_POS - fc; float fw = smoothstep(uF[5].z - .012 * s_, uF[5].z + .022 * s_, REST_POS.y) * smoothstep(.022 * s_, .062 * s_, fd.z) * (1. - smoothstep(uF[6].y + .045 * s_, uF[6].y + .085 * s_, REST_POS.y)); vFw = fw; objectNormal = normalize(mix(objectNormal, normalize(fd * vec3(1., .82, 1.15)), fw * ${c.build?.parts?".23":/^ca[123]$/.test(c.name)?".44":SH.FS.toFixed(2)})); }` : 'vFw = 0.;';
    s.vertexShader = s.vertexShader.replace('#include <common>', VP + (o.coach?COACH_UNIFORMS:'') + (fu ? FACE_VERT + '\nvarying vec3 vJaw;' : '')).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + FSM).replace('#include <begin_vertex>', `#include <begin_vertex>\nvBP = REST_POS; vBN = normal; vCl = aCl.x; vPit = aCl.y; vSd = aCl.z; vAw = aCl.w;
      vBend = 0.;
      vLift = 0.;
      #ifdef ATELIER
        // Cloth and arms are separate surfaces. Share the varying so the
        // drape normal uses the same signed height as the fabric solver.
        if(aCl.x>.65)vBend=(255.*aDrape.w-128.)/80.;
        // Both UV islands share the same rest-space band below the jaw.
        vec3 ref=position*(2.14/uJer.x);
        // The stitch flag shares a channel with the nail tint. Separate
        // these before interpolation, including the higher cuts under hair.
        vNeck=vec3(ref.yz,0.); vHand=aHand;
        if(ref.y>1.74 && aCl.x<.4){
          vNeck.z=aCl.y;
          vPit=0.;
        }
        #ifndef FITTED_SOCK
        // Ease the covered end of the shin under the top of the sock.
        // Its last skin loop otherwise peeks through on a bent ankle.
        if(aCl.x>.12 && aCl.x<.4 && ref.y<.46)
          transformed.xz-=normal.xz*(uJer.x/2.14)*.005*(1.-smoothstep(.415,.46,ref.y));
        #endif
        // Project the left and right clavicles into the rib cage frame.
        // A shrug fills in the hollow even with the elbow still down.
        if(aCl.x>.12 && aCl.x<.4 && position.y>uJer.x*.66) {
          float sg=sign(position.x);
          vec3 outer=mat3(getBoneMatrix(sg>0.?6.:10.))*vec3(.998*sg,0.,-.065);
          vLift=smoothstep(.025,.43,dot(outer,getBoneMatrix(3.)[1].xyz));
        }
        if(aCl.w>.05 && aCl.x<.4) {
          float upper=position.x>0.?7.:11.;
          // Compare the humerus and radius in the deformed basis. The
          // bind axes differ by about fifteen degrees even at rest.
          float sg=sign(position.x);
          vec3 up=mat3(getBoneMatrix(upper))*vec3(.35*sg,-.935,-.05);
          vec3 fore=mat3(getBoneMatrix(upper+1.))*vec3(.547*sg,-.827,.131);
          // Scapular rotation and humeral elevation contribute
          // separately. Raising a straight arm still loads the deltoid.
          float elevate=smoothstep(-.90,.57,dot(up,getBoneMatrix(3.)[1].xyz));
          vLift=max(vLift,.86*elevate);
          vBend=aCl.w*(1.-smoothstep(-.45,.965,dot(up,fore)));
          transformed+=normal*(uJer.x/2.14)*aCl.w*armRelief(ref,vBend,vLift,0.);
        }
      #endif
      #ifdef KIT
        transformed.xz += uSway.xz * (aDrape.x + aDrape.y * .65);
        transformed.y += uSway.y * aDrape.x;
        float lag = position.x > 0. ? uHem.z : uHem.w;
        transformed.z += lag * aDrape.y;
        transformed.y += abs(lag) * aDrape.y * .55;
        #ifdef ATELIER
          if (aDrape.z>0.) {
            // The rear panel folds up before the calf reaches the cuff.
            float thigh=position.x>0.?14.:18.;
            float alignment=dot(getBoneMatrix(thigh)[1].xyz,getBoneMatrix(thigh+1.)[1].xyz);
            transformed.yz+=vec2(.108,.012)*aDrape.z*(1.-smoothstep(-.19,.8,alignment));
          }
        #endif
      #endif
      // 蒙皮矩陣的 Y 軸轉到接近水平時，上臂內側開始吃到場地反光。
      #ifndef PLAYER_DEPTH
      vArm = aCl.w * (1. - smoothstep(-.25, .75, skinMatrix[1].y)) * step(.4, aCl.x);${SH.dbg ? 'vDbg = aDbg;' : ''}
      #endif
      ` + (o.coach?COACH_SHAPE:'') + (fu ? 'vJaw = faceMove(REST_POS); transformed += (vJaw - REST_POS) * uHeadScale;' : ''));
    if (c.build?.parts) s.vertexShader = s.vertexShader.replace('step(.4, aCl.x)', '1.');
    // The body under a jersey is a real surface, and in a hard twist the skin of
    // the belly or the shoulder can come a few millimetres through the cloth.
    // Sort the trunk 24 mm further from the camera than it is: its own garment
    // then always wins, and nothing moves on screen. The arms keep their depth.
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      #if defined(ATELIER) && !defined(PLAYER_DEPTH)
        if(aCl.x<.65){
          vec4 trunk=vec4(lessThan(skinIndex,vec4(3.5)))+
            vec4(lessThan(abs(skinIndex-6.),vec4(.5)))+vec4(lessThan(abs(skinIndex-10.),vec4(.5)));
          float under=.024*smoothstep(.08,.40,dot(trunk,skinWeight));
          vec4 back=projectionMatrix*vec4(mvPosition.xy,mvPosition.z-under,1.);
          gl_Position.z=back.z/back.w*gl_Position.w;
        }
      #endif`);
    // 掌心和指腹最後幾毫米的形變在蒙皮後處理。只推近球面的手部，並限制最大位移。
    s.vertexShader = s.vertexShader.replace('#include <skinning_vertex>', `#include <skinning_vertex>
      #ifdef ATELIER
        transformed += aFabric;
        // A single continuous offset in the posed chest frame keeps the
        // neck, deltoid and both layers of binding together under load.
        if(position.y>uJer.x*.61 && abs(position.x)<uJer.x*.22){
          mat4 chest=getBoneMatrix(3.);
          float sizeK=uJer.x/2.14;
          vec3 q=((transformed-chest[3].xyz)*mat3(chest))/sizeK;
          float x=abs(q.x);
          if(x>.065 && x<.34 && q.y>1.65 && q.y<1.97){
            float sg=sign(q.x);
            vec3 shoulder=mat3(getBoneMatrix(sg>0.?6.:10.))*vec3(.998*sg,0.,-.065);
            float lift=smoothstep(.025,.43,dot(shoulder,chest[1].xyz));
            // Give the loaded strap a few millimetres over the clavicle.
            // Let the clavicle take up the slack first so a tucked chin clears the collar.
            if(aCl.x>.6) {
              float ease=.011*smoothstep(1.716,1.782,position.y/sizeK)*
                smoothstep(.077,.126,abs(position.x)/sizeK)*smoothstep(.33,.64,lift);
              transformed+=chest[1].xyz*(sizeK*ease);
              q.y+=ease;
            }
            // A hand-raised shoulder can pass below the chin. Exclude
            // cranial vertices even when the head turns into this box.
            float bridge=(1.-smoothstep(1.79,1.843,position.y/sizeK))*smoothstep(.065,.125,x)*(1.-smoothstep(.188,.303,x))*
              smoothstep(1.689+.016*lift,1.768+.018*lift,q.y)*
              (1.-smoothstep(1.878,1.958,q.y))*(1.-smoothstep(.087,.165,abs(q.z+.045)));
            float ridge=1.815+.046*lift-.012*smoothstep(.16,.264,x);
            float delta=.71*(ridge-q.y);
            transformed+=chest[1].xyz*(sizeK*bridge*delta);
          }
        }
      #endif
      #ifdef KIT
        if (abs(position.x) > .42 && uBall.w > 0.) {
          vec3 delta = transformed - uBall.xyz;
          float d = length(delta);
          float push = clamp(uBall.w - d, 0., .018) * smoothstep(.035, .085, d);
          transformed += delta * (push / max(.001, d));
        }
      #endif
      #ifdef ATELIER
        transformed += aContact;
      #endif`);
  };
  if(c.build?.parts){
    const depth=m.playerDepth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
    depth.defines={ATELIER:1,PLAYER_DEPTH:1,...(c.build.fitted?{FITTED_SOCK:1}:{}),...(sleeves[c.name]?{KIT:1}:{})};
    depth.onBeforeCompile=deform;
    depth.customProgramCacheKey=()=>fu?'playerJaw':'player';
    m.addEventListener('dispose',()=>depth.dispose());
  }
  m.onBeforeCompile = s => {
    deform(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', FP + (o.coach?COACH_UNIFORMS:'') + (fu ? FACE_FRAG + PORTRAIT : '') + (o.cut ? '\nuniform float uCut;' : '') + (o.nk ? '\nuniform vec3 uNk;' : '') + (o.legs ? '\nuniform float uLegY; uniform vec3 uLegC;' : '')).replace('#include <map_fragment>', `${fu ? FACE_UV : '#include <map_fragment>'}
      // 遮罩的紅（布料）、藍（滾邊）在領口、袖口附近存的是「離邊緣多遠」的斜坡：0.5 就是邊緣。用 0.5 當門檻、照畫面上一個像素的變化量做抗鋸齒，邊緣在貼圖很粗的地方（腋下）也是平滑的線
      #ifdef ATELIER
      // Meshy atlas only on the grafts. Skin, sock and cloth use typed geometry.
      vec4 mk=texture2D(uMask,vMapUv);
      float aa=max(.038,fwidth(vPit)*.6);
      float clo=step(.65,vCl), pr=1.-smoothstep(.5-aa,.5+aa,vPit);
      // Blend in physical space per fragment. A vertex-only gradient
      // follows the diagonal edges of the low-poly triangles below the jaw.
      float vJoin=max(vNeck.z,smoothstep(1.74,1.835,vNeck.x)*
        (1.-smoothstep(1.862,1.92,vNeck.x+.017*smoothstep(.035,.077,vNeck.y))));
      vec3 footprint = fwidth(vBP);
      vec2 handX=dFdx(vHand.xy),handY=dFdy(vHand.xy);
      float faceNormal=0.,surface=0.,skinDetail=0.,relief=0.,faceBead=0.,beadHeight=0.,sweatFilm=0.,kitWet=0.;
      float film=uInk<.5 ? uSweat*(1.48-.48*uSweat) : 0.;
      float pixelSpan=max(footprint.x,max(footprint.y,footprint.z));
      if(vCl>.12) {
        diffuseColor.rgb = (vCl<.4 ? uBodyTint : vec3(.91))*vSd;
        if(vCl<.4) {
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.98,.74,.63),.22*vPit);
          // Warmth over joints, clavicle ridge, crease beneath the jaw.
          vec3 p=vec3(abs(vBP.x),vBP.y,vBP.z)*(2.14/uJer.x);
          vec3 e=p-vec3(uJoints.x,1.414,uJoints.y);
          float elbow=exp(-170.*dot(e,e));
          float neck=1.-smoothstep(.070,.111,p.x);
          float collar=p.y-1.713-.174*p.x+.011*exp(-567.*(p.x-.146)*(p.x-.146));
          float hollow=exp(-1420.*(collar-.024)*(collar-.024))*smoothstep(-.016,.029,p.z);
          float throat=neck*smoothstep(1.74,1.856,p.y);
          diffuseColor.rgb*=vec3(1.,.973,.956)-vec3(.035,.095,.119)*elbow;
          float front=smoothstep(-.018,.034,p.z);
          float ridge=exp(-7650.*collar*collar)*smoothstep(.012,.055,p.x)*(1.-smoothstep(.175,.228,p.x));
          float groove=p.x-.21-.46*(1.69-p.y);
          float fold=exp(-4110.*groove*groove-174.*(p.y-1.659)*(p.y-1.659));
          float pitEdge=exp(-960.*(p.x-.198)*(p.x-.198)-305.*(p.y-1.597)*(p.y-1.597));
          diffuseColor.rgb*=1.-(.157-.103*vLift)*hollow-.104*throat+
            front*(.092*ridge-.119*fold)-(.058+.043*vLift)*pitEdge;
          // Faint tendon on the neck. Fade before it meets the jaw.
          float cord=p.x-.025-.39*(p.y-1.744);
          diffuseColor.rgb*=1.+.073*front*exp(-4720.*cord*cord-370.*(p.y-1.799)*(p.y-1.799));
          // Pigment varies in bind space. Low-pass the fine texture before
          // the silhouette becomes smaller than one screen pixel.
          float fine=1.-smoothstep(.00045,.0024,pixelSpan);
          // Continuous, body-locked texture avoids glitter on moving wrists.
          vec2 cell=vec2(vBP.x+.61*vBP.z,vBP.y-.39*vBP.z);
          float pore=0.;
          if(fine>0.){
            vec2 seed=cell*vec2(1592.,1861.)+sin(cell.yx*748.)*1.35;
            pore=sin(seed.x)*sin(seed.y)*fine;
          }
          float tissue;
          // Keep pigment, circulation and roughness correlated as the
          // athlete turns. Fade the finer field before the broad one.
          if(vHand.w<.5 && uInk<.5){
            vec3 site=vBP*(2.14/uJer.x)+uBodyTint;
            if(pixelSpan<.028)surface=skinVariation(site*22.)*(1.-smoothstep(.012,.028,pixelSpan));
            if(pixelSpan<.008)skinDetail=skinVariation(site*97.)*(1.-smoothstep(.002,.008,pixelSpan));
            tissue=skinDetail;
          }else tissue=sin(134.*cell.x+49.*cell.y)*sin(126.*cell.y-28.*cell.x);
          float bodyMask=(1.-vJoin)*(1.-vPit);
          relief=bodyMask*(.000033*pore+.00011*tissue);
          if(vAw>.01){
            relief+=1.25*vAw*armRelief(p,vBend,vLift,1.);
            if(vHand.w<.5 && uInk<.5){
              float valley;
              float shape=armPlanes(p,vBend,vLift,valley);
              relief+=vAw*shape;
              // Distinguish the muscle boundaries from a uniform tube.
              // Keep the trough warmer than the exposed plane.
              diffuseColor.rgb*=1.+vAw*(14.*shape-vec3(.084,.129,.153)*valley);
            }
          }
          // The patella sits above the tibial crest. Keep both forms in
          // the pattern frame so they follow a planted or a swinging shin.
          if(p.y<.75){
            float ax=p.x-uJoints.z+.093*(p.y-.618);
            float cap=exp(-472.*ax*ax-476.*(p.y-.59)*(p.y-.59));
            float tendon=exp(-1720.*ax*ax-416.*(p.y-.508)*(p.y-.508));
            float calf=exp(-351.*ax*ax-220.*(p.y-.453)*(p.y-.453));
            float patella=smoothstep(-.026,.034,p.z-uJoints.w);
            float back=1.-smoothstep(-.083,-.019,p.z);
            relief+=(.0043*cap+.0023*tendon)*patella+.0032*calf*back;
            diffuseColor.rgb*=1.+.061*cap*patella-.044*calf;
            if(uInk<.5){
              // The tibial crest narrows downhill and the calf is
              // fuller on its inner side. Keep the edge under the sock soft.
              float crest=ax-.015+.095*(p.y-.52);
              float shin=exp(-1010.*crest*crest-124.*(p.y-.45)*(p.y-.45))*patella;
              float crease=exp(-3050.*(p.y-.556)*(p.y-.556)-242.*ax*ax);
              // The two heads of the calf meet behind the knee. Its
              // inner belly reaches farther down than the outer one.
              float inner=ax+.034-.19*(p.y-.45);
              float innerHead=calf*back*exp(-710.*inner*inner);
              relief+=.0034*shin-.0017*crease+.0042*innerHead;
              diffuseColor.rgb*=1.+.065*shin-.12*crease+.067*innerHead;
            }
          }
          diffuseColor.rgb*=1.+bodyMask*vec3(.012,.021,.025)*tissue;
          // Use the same filtered field for blood tone and breakup
          // of reflected light. Keep the separate hand material intact.
          bool body=vHand.w<.5 && uInk<.5;
          float pigment=body ? surface : sin(p.x*48.+p.y*31.)*sin(p.z*58.-p.y*16.);
          float knee=exp(-110.*(p.y-.587)*(p.y-.587));
          diffuseColor.rgb*=1.+.038*pore+vec3(.016,.026,.031)*pigment;
          diffuseColor.rgb*=1.-vec3(.012,.053,.075)*knee;
          // The elbow fold closes under flexion. Keep its warmth and
          // soft shadow tied to the arm, even under a moving arena light.
          float crease=e.y-.26*e.x-.018*e.z;
          float pit=exp(-2850.*crease*crease-245.*e.x*e.x)*smoothstep(.002,.050,e.z);
          float joint=exp(-235.*dot(e,e));
          diffuseColor.rgb*=1.-vBend*joint*(vec3(.155,.19,.21)*pit+vec3(.003,.019,.023));
          float warmth=body ? elbow+vBend*.4 : sin(38.*p.x+21.*p.z)*sin(9.*p.y-15.*p.x);
          diffuseColor.rgb*=1.+vec3(.027,.020,.014)*warmth;
          // A subtle sheen on the loaded shoulder and forearm.
          float load=vAw*(.45*vBend+.55*vLift);
          mk.g=.786+.036*elbow+.045*pore+.031*pigment-.074*load;
          if(body){
            // Preserve mottling without painted spots on lighter calves.
            diffuseColor.rgb*=1.+bodyMask*(vec3(.019,.042,.060)*surface+vec3(.026,.043,.061)*skinDetail);
            mk.g+=.025*surface+.068*skinDetail+.038*load;
          }
          diffuseColor.rgb*=1.+vAw*vec3(.041,.017,.009)*vBend;
          if(vHand.w>.5){
            // Shared hand sculpt: creases, nails and palm lines, projected
            // from above in the rest pose. Back in the top half, palm below.
            vec2 q=vec2(vHand.x,clamp(vHand.y,.004,.996)*.5),half_=vec2(1.,.5);
            vec3 back=textureGrad(uHand,q,handX*half_,handY*half_).rgb;
            vec3 palm=textureGrad(uHand,q+vec2(0.,.5),handX*half_,handY*half_).rgb;
            float up=smoothstep(.34,.60,vHand.z);
            vec3 h=mix(palm,back,up);
            relief+=(h.r*1.05-.6)*.001*(2.14/uJer.x);
            float shade=h.g*1.2-.6;
            diffuseColor.rgb*=(1.+shade*vec3(.66,.90,1.))*mix(vec3(1.09,1.045,1.03),vec3(1.),up);
            diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.10,1.22,1.30)+vec3(.045,.030,.028),h.b*up);
            mk.g=mix(mk.g,.36,h.b*up);
          }
        } else {
          // A staggered mesh knit and a closer rib on the athletic tape.
          // Fade the weave before the stitches get smaller than a pixel.
          vec2 uv=vec2(vBP.x+.55*vBP.z,vBP.y)/vec2(.004,.0035);
          float f=1.-smoothstep(.00072,.0024,max(footprint.x+.55*footprint.z,footprint.y));
          uv.x+=.5*floor(uv.y);
          float knit=smoothstep(.075,.29,length(fract(uv)-.5));
          float rib=.5+.5*cos(vBP.x*1480.+vBP.z*617.);
          diffuseColor.rgb*=1.-f*mix(.085*rib,.23*(1.-knit),clo*pr);
          mk.g=.85;
          if(vCl>.65){
            // The large ridges use the same pattern and per-side loads as
            // Fabric.lining. Resolve the finer crease in the pixel shader.
            vec3 p=vBP*(2.14/uJer.x);
            float u=abs(p.x);
            bool shirt=p.y>1.13;
            vec2 pair=shirt?uStrain.xy:uStrain.zw;
            float load=p.x>0.?pair.x:pair.y;
            float phase=shirt?54.*(p.y-1.14)-24.*u+9.*p.z:
              48.*(p.y-.69)+20.*(u-.12)-14.*p.z;
            float edge=shirt?smoothstep(1.153,1.22,p.y)*(1.-smoothstep(1.27,1.48,p.y))*smoothstep(.03,.17,u):
              smoothstep(.72,.82,p.y)*(1.-smoothstep(.96,1.11,p.y))*smoothstep(.013,.071,u);
            float ridge=sin(phase)+.32*sin(phase*1.89+.6);
            float micro=sin(phase*2.7-1.2)*(1.-smoothstep(.005,.018,pixelSpan));
            float wave=load*edge*(ridge+.13*micro);
            // Damp cloth gathers in narrower, irregular wrinkles near
            // the waistband, with the same side loads as the cloth solve.
            float pleat=sin(phase*1.41+3.*ridge+1.5*load)*edge;
            relief=.0046*wave+.00088*pleat*(load+.38*(shirt?uClothWet.z:uClothWet.w));
            float drape=vBend*(1.-smoothstep(.012,.028,pixelSpan));
            relief+=.00185*drape;
            diffuseColor.rgb*=1.+.124*wave+.068*drape;
            mk.g-=.046*wave;
            // Rolled binding: a soft ridge and a narrow shadow along
            // the seam. Filter the ribs at game-camera distances.
            float yoke=smoothstep(1.4,1.58,p.y);
            // Match the two ridges from Fabric.yoke in continuous
            // pattern space so the triangles never read as flat facets.
            float spread=smoothstep(.011,.074,u)*(1.-smoothstep(.128,.203,u));
            float ridgeY=smoothstep(1.38,1.615,p.y)*(1.-smoothstep(1.682,1.807,p.y));
            float crease=88.*(u-.34*(p.y-1.56))+(p.x<0.?.6:0.);
            float ripple=(sin(crease)+.375*sin(1.63*crease+.9))*
              spread*ridgeY*(.63+load)*abs(2.*smoothstep(-.04,.061,p.z)-1.);
            relief+=.0042*ripple;
            diffuseColor.rgb*=1.+.095*ripple;
            float seam=(vPit-.5)*.038;
            float tape=1.-pr;
            float rim=exp(-58000.*(seam-.004)*(seam-.004));
            float stitch=exp(-156000.*(seam+.0016)*(seam+.0016));
            float grain=.5+.5*sin(1740.*(p.y+.72*p.x+.45*p.z));
            float nearEdge=yoke*(1.-smoothstep(.004,.018,pixelSpan));
            relief+=nearEdge*(.0016*rim-.0005*stitch);
            diffuseColor.rgb*=1.-yoke*tape*(.105+.15*grain*f)-.24*nearEdge*stitch;
            if(!gl_FrontFacing)diffuseColor.rgb*=.69;
            mk.g+=.055*tape;
          }
        }
      }else{
        diffuseColor.rgb=mix(vec3(.85),diffuseColor.rgb,vSd);
      }
      if(vCl<.4 && vJoin>0.) {
        float jaw=smoothstep(-.048,.043,vNeck.y)*smoothstep(1.78,1.88,vNeck.x);
        vec3 tone=uBodyTint*vec3(.843,.811,.792)*(1.-.18*jaw);
        diffuseColor.rgb=mix(diffuseColor.rgb,tone,vJoin);
        mk.g=mix(mk.g,.815,vJoin);
      }
      // Sweat stays pinned in rest space. Filter the highlights at
      // broadcast distance and keep marks, hair, eyes and trim readable.
      if(uInk<.5 && vCl>.65 && dot(uClothWet,vec4(1.))>.002) {
        // Wicking is attached to the original pattern, independent of skin
        // sheen and camera angle. Preserve printed numbers and binding.
        vec3 dry=vBP*(2.14/uJer.x);
        float ax=abs(dry.x);
        float back=1.-smoothstep(-.055,.022,dry.z);
        float ripple=.008*sin(64.*dry.x+36.*dry.y)+.005*sin(129.*dry.y-41.*dry.x);
        float y=dry.y+ripple;
        vec4 w=uClothWet;
        float width=.035+.084*w.z+.064*smoothstep(1.38,1.68,y)-.033*back;
        float centre=1.-smoothstep(width-.057,width+.021,ax+ripple);
        float chest=w.z*centre*smoothstep(1.57-.37*w.z-.075*back,1.7-.29*w.z,y);
        float collar=w.x*smoothstep(1.58-.105*w.x,1.73,y)*(1.-smoothstep(.05,.17,ax));
        float pits=w.y*smoothstep(.185-.077*w.y,.202,ax+ripple)*smoothstep(1.44-.21*w.y,1.61,y);
        // Shorts absorb from the waistband down the hips. Keep the lower
        // leg, sock and the interior of the shorts clear of the effect.
        float belt=w.w*(1.-smoothstep(.024,.075+.071*w.w,abs(y-1.132)));
        float hip=w.w*smoothstep(.078,.155,ax)*smoothstep(1.06-.194*w.w,1.121,y)
          *(1.-smoothstep(1.13,1.21,y));
        kitWet=pr*max(max(chest,collar),max(pits,max(.71*belt,.54*hip)));
      }else if(film>.005 && vCl>.12 && vCl<.4){
        vec3 dry=vBP*(2.14/uJer.x);
        float ax=abs(dry.x);
        // Fade below the atlas seam before it reaches the jaw. The same
        // band is used on the front and back regardless of head tilt.
        float neck=1.-smoothstep(1.753,1.824,dry.y);
        float shoulder=neck*smoothstep(1.33,1.67,dry.y);
        sweatFilm=film*max(.61*smoothstep(.99,1.26,dry.y)*neck,shoulder);
        if(vHand.w<.5){
          // The lateral shoulder and forearm carry separate highlights.
          // Do not wet the whole upper arm like a polished tube.
          float cap=smoothstep(.165,.248,ax)*(1.-smoothstep(.31,.395,ax));
          float knee=smoothstep(.405,.62,dry.y)*(1.-smoothstep(.65,.745,dry.y));
          sweatFilm=clamp(sweatFilm*(.79+.16*cap+.28*surface)+.29*film*knee,0.,1.);
        }
        float fade=(1.-smoothstep(.0008,.0039,pixelSpan))*sweatFilm;
        if(fade>.001){
          // Sample a volume in rest space. A planar projection stretches
          // into stripes where the arm turns away from the projector.
          vec3 cell=dry*vec3(248.,222.,248.)+fract(uJer.x*vec3(11.,31.,47.));
          vec3 hash=fract(floor(cell)*vec3(.1031,.11369,.13787));
          hash+=dot(hash,hash.yzx+19.19);
          vec3 seed=fract((hash.xxy+hash.yzz)*hash.zyx);
          float size=.148+.186*seed.x*seed.x;
          vec3 off=(fract(cell)-.5-(seed.yzx-.5)*(1.-2.*size))/size;
          float present=fade*(.63+.37*seed.x);
          float bead=present*(1.-smoothstep(.035,1.,dot(off,off)));
          // A thin uneven runnel follows the lateral upper arm.
          float run=0.;
          if(ax>.2 && dry.y>1.39 && dry.y<1.7 && uSweat>.62){
            float side=sign(dry.x);
            float t=fract(uSweatTime*.115+side*.68);
            float dy=dry.y-(1.604-.165*smoothstep(.07,.85,t));
            float drift=.0031*sin(149.*dry.y+side)+.0016*sin(408.*dry.y)+.00061*sin(871.*dry.y);
            float x=dry.z-.026-.18*(dry.y-1.56)+drift;
            float flow=fade*smoothstep(.62,.93,uSweat)*smoothstep(.20,.266,ax)
              *smoothstep(.01,.19,t)*(1.-smoothstep(.78,1.,t));
            float line=smoothstep(-.002,.004,dy)*(1.-smoothstep(.058,.113,dy));
            float bulb=1.-smoothstep(.001,.0034,length(vec2(x,dy*.52)));
            run=flow*max(bulb,.84*line*(1.-smoothstep(.00016,.002,abs(x))));
          }
          beadHeight=max(bead,run);
          relief+=.00032*bead+.00074*run;
          mk.g-=.135*beadHeight;
          diffuseColor.rgb*=1.-.15*beadHeight;
        }
        diffuseColor.rgb*=1.-.185*sweatFilm;
        // The sweat film already adds the large reflection. Keep
        // the underlying skin rough between droplets, especially on
        // the shoulder where both area lights can strike at once.
        float polish=vHand.w>.5 ? .296 : .152+.019*beadHeight;
        mk.g=max(.365,mk.g-polish*sweatFilm);
      }
      #else
      vec4 mk = texture2D(uMask, vMapUv); float fwR = max(fwidth(mk.r) * .75, .012), fwB = max(fwidth(mk.b) * .75, .012), clo = smoothstep(.5 - fwR, .5 + fwR, mk.r), pr = 1. - smoothstep(.5 - fwB, .5 + fwB, mk.b); if (vCl > .988) { diffuseColor.rgb = mix(vec3(max(.62, dot(diffuseColor.rgb, vec3(.33)))), diffuseColor.rgb, clo); clo = 1.; } else if (vCl > .4 && vCl < .512) clo = 0.; // 整片都是布料的地方不受貼圖接縫影響
      float kArm = uJer.x / 1.9, down = (mix(uShoulder.y, uShoulder.x, step(0., vBP.x)) - vBP.y) / kArm;
      float seam = step(.4, vCl) * smoothstep(.075, .115, abs(vBP.x) / kArm) * smoothstep(-.015, .04, down) * (1. - smoothstep(.18, .215, down));
      // 手臂本身（vAw：0＝身體、0.5＝腋窩、1＝手臂）照貼圖畫：這個高度範圍會包到上臂靠手肘那一段，
      // 臂環、袖套是靠遮罩上色的，照袖口曲線一律當成皮膚的話，臂環會褪成白色、袖套上會橫著一段膚色。腋窩和身體側面照舊看曲線。
      seam *= 1. - smoothstep(.55, .9, vAw);
      float rs = (vSd * 255. - 128.) / 254., seamAA = max(.85 * fwidth(rs), .018);
      float fabric = smoothstep(-seamAA, seamAA, rs), edge = .194 * kArm;
      clo = mix(clo, fabric, seam);
      pr = mix(pr, smoothstep(edge - seamAA, edge + seamAA, rs), seam * (1. - smoothstep(.33, .49, rs)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(max(.6, dot(diffuseColor.rgb, vec3(.333)))), (1. - smoothstep(.60, .68, mk.r)) * clo);
      if (seam > .001) {
        vec3 skin = mix(texture2D(map, uSkin, 3.).rgb, uTone.rgb, uTone.a);
        float repair = (1. - smoothstep(.22, .45, abs(rs)));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(skin, vec3(.78), fabric), seam * repair);
      }
      #endif
      vec3 cc = mix(uTrim, uPri, pr);
      #ifdef HASNUM
      vec4 nm = jerseyNum(vBP, vBN);
      // Restore local print contrast lost to mipmapping at game distance.
      float printMask=clamp((nm.a-.5)*1.18+.5,0.,1.);
      cc = mix(cc, nm.rgb, printMask * pr);
      #endif
      ${o.cut ? 'if (clo > .5 && vBP.y > uCut) discard;' : ''}${o.nk && fu ? 'if (vBP.y < uF[5].z - .006) diffuseColor.rgb = mix(uNk, diffuseColor.rgb, smoothstep(.05, .13, diffuseColor.r - diffuseColor.b) * smoothstep(.12, .24, diffuseColor.r) * .45);' : ''}
      #ifdef ATELIER
      // Keep lettering and trim distinct from the absorbent fabric.
      #ifdef HASNUM
      kitWet*=1.-.92*printMask;
      #endif
      diffuseColor.rgb*=1.-kitWet*vec3(.71,.735,.66);
      mk.g-=.136*kitWet;
      #endif
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * cc, clo);
      #ifndef ATELIER
      if (vPit > .002) { vec3 pSk = mix(texture2D(map, uSkin, 3.).rgb, uTone.rgb, uTone.a); float pA = smoothstep(0., .22, vPit); if (vCl < .25) pA *= 1. - smoothstep(.10, .24, distance(diffuseColor.rgb, pSk)); else pA *= 1. - clo; diffuseColor.rgb = mix(diffuseColor.rgb, pSk * mix(.72, .9, vArm), pA); }   // 腋下：陰影裡的膚色。沒有標布料的人物（工作人員、啦啦隊）只染本來就是膚色的地方，衣服保持原色   // 腋下：拉開的那幾片一律是陰影裡的皮膚色，不會把球衣滾邊的白色拖出來
      #endif
      float scalp=0.;
      #ifdef TATTOO
      // 刺青：照原始姿勢繞著手臂的軸貼上去，所以手肘彎、手臂轉都跟著皮膚走。貼圖左半左手、右半右手，直向從肩膀到手腕
      if(vCl<.3 && vHand.w<.5){
        vec3 tp=vBP*(2.14/uJer.x); float ts=tp.x>0.?1.:-1.;
        if(tp.x*ts>.19 && tp.y<1.80){
          vec3 tq=vec3(tp.x*ts,tp.yz), tS=vec3(.2424,1.7238,-.051), tE=vec3(.3582,1.415,-.0677), tW=vec3(.5368,1.1422,-.0236);
          vec3 u1=tE-tS,u2=tW-tE; float k1=dot(tq-tS,u1)/dot(u1,u1),k2=dot(tq-tE,u2)/dot(u2,u2),low=smoothstep(-.02,.02,k1-1.+k2*.7);
          vec3 td=normalize(mix(u1,u2,low)), tr=normalize(cross(vec3(0.,0.,1.),td)), tf=cross(td,tr), tO=tq-mix(tS+u1*k1,tE+u2*k2,low);
          float tt=mix(min(k1,1.02),1.+max(k2,-.02),low), an=atan(dot(tO,tr),dot(tO,tf))/6.2831853+.25;
          vec2 tu=vec2(fract(an),(tt+.24)/2.29), dx=dFdx(tu), dy=dFdy(tu); dx.x-=floor(dx.x+.5); dy.x-=floor(dy.x+.5);
          if(tu.y>.004 && tu.y<.996){
            vec2 hs=vec2(.5,1.); vec4 ink=textureGrad(uTat,vec2(clamp(tu.x,.004,.996)*.5+(ts>0.?0.:.5),tu.y),dx*hs,dy*hs);
            diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.09+vec3(.008,.010,.015),min(1.,ink.a*1.12)*.94);
          }
        }
      }
      #endif
      #ifdef SCALP
      { vec3 sd = (vBP - uScC) / uScR; float sl = length(sd); if (sl > .55 && vBP.y > uScC.y - uScR.y * 1.35) { float sx = (atan(sd.x, sd.z) / 6.2831853 + .5) * 24. - .5, s0 = floor(sx); int sa = int(mod(s0 + 24., 24.)), sb = int(mod(s0 + 25., 24.)); float hl = mix(uScH[sa], uScH[sb], sx - s0); scalp=smoothstep(hl + .03, hl + .12, sd.y / sl); diffuseColor.rgb = mix(diffuseColor.rgb, uScCol, scalp); } }   // 頭髮底下的頭皮：髮色（髮束之間不會露出光頭）
      #endif
     ${o.legs ? 'if (vBP.y < uLegY && abs(vBP.x) < .27) diffuseColor.rgb = uLegC * (.55 + .45 * dot(diffuseColor.rgb, vec3(.33)));' : ''}${o.coach?COACH_PAINT:''}${fu ? FACE_PAINT + FACE_SWEAT : ''}`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.indirectDiffuse *= 1. + .50 * vArm * (1. - clo);
      ${fu ? `#if defined(ATELIER) || defined(PRESENTER)
      if(skinDepth>.001) {
        // Warm light wraps around the shadow side of cheeks and ears.
        // Use current lighting, independent of the athlete's perspiration.
        float edge=1.-clamp(dot(normal,geometryViewDir),0.,1.);
        float shade=1.-smoothstep(.06,.52,dot(reflectedLight.directDiffuse,vec3(.24,.64,.12)));
        float wrap=skinDepth*shade*(.021+.143*edge*edge);
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.37,.215)*wrap;
      }
      #endif` : ''}
      #ifdef ATELIER
      if (vCl<.4 && (vCl>.12 || vJoin>0.)) {
        // Soft fill on the shadow side of the arm. Keep the direct
        // lighting and the Meshy face atlas independent of the fill.
        vec3 luma=vec3(.27,.57,.16);
        float direct=dot(reflectedLight.directDiffuse,luma);
        float shade=1.-smoothstep(.09,.59,direct);
        float fill=vCl>.12?1.:vJoin;
        if(uInk<.5 && vCl>.12 && vHand.w<.5){
          // Measure the incident light, so a darker skin tone under a
          // spotlight does not get the same fill as the underside of an arm.
          float body=(1.-vJoin)*(1.-smoothstep(.04,.5,vHand.w));
          float key=direct/max(.045,dot(diffuseColor.rgb,luma));
          shade=mix(shade,1.-smoothstep(.14,.86,key),body);
          float edge=1.-clamp(dot(normal,geometryViewDir),0.,1.);
          float up=(vec4(normal,0.)*viewMatrix).y;
          // Skin scatters more red than blue into the terminator.
          // Keep a blue-white specular response on actual sweat beads.
          float transition=4.*shade*(1.-shade);
          reflectedLight.indirectDiffuse*=1.-body*(.121+.286*vArm+.076*max(0.,-up));
          // The same broad lamp also lights the top of a shoulder.
          // Roll off its peak before the wet glints are added, using
          // incident radiance so darker players keep the same falloff.
          float highlight=smoothstep(.72,2.16,key);
          reflectedLight.directDiffuse*=1.-.31*body*highlight;
          reflectedLight.directSpecular*=1.-body*(.31+.11*vAw);
          reflectedLight.indirectSpecular*=1.-body*(.37+.10*vAw);
          // A warm light falloff across the terminator softens hard
          // changes of normal without lifting the occluded side to grey.
          reflectedLight.indirectDiffuse+=body*diffuseColor.rgb*transition*vec3(.138,.042,.012);
          reflectedLight.indirectDiffuse+=body*diffuseColor.rgb*shade*
            (vec3(.106,.055,.035)*edge*edge+vec3(.072,.035,.019)*max(0.,-up));
        }
        reflectedLight.indirectDiffuse += fill*diffuseColor.rgb *
          (vArm*vec3(.039,.031,.028)+shade*vec3(.031,.019,.015));
        reflectedLight.directSpecular*=1.-.37*fill;
        reflectedLight.indirectSpecular*=1.-.26*fill;
      }
      // Reflected light from the floor is occluded under the hem and
      // at inward-facing folds. Keep highlights on the outer shoulders.
      if(vCl>.65){
        float down=clamp(-(vec4(normal,0.)*viewMatrix).y,0.,1.);
        float occlusion=1.-.38*down;
        // Grazing bounce from the opposite stands. The fabric is more
        // diffuse than skin, and shadows at inward folds stay coloured.
        vec3 wn=(vec4(normal,0.)*viewMatrix).xyz;
        float facing=max(0.,dot(normal,geometryViewDir));
        float gloss=(1.-smoothstep(.04,.5,facing))*smoothstep(.06,.78,dot(wn,vec3(-.36,.52,-.77)));
        reflectedLight.indirectSpecular+=vec3(.055,.066,.082)*gloss*(1.-.25*max(0.,-vBend));
        reflectedLight.indirectDiffuse*=1.-.115*smoothstep(.0001,.0042,-relief);
        reflectedLight.indirectDiffuse*=occlusion;
        reflectedLight.indirectSpecular*=occlusion;
      }
      if(vCl<.12 && vFw>0.) {
        // Suppress one-pixel Fresnel streaks along the jaw and nostrils.
        float edge=vFw*(1.-smoothstep(.015,.36,abs(dot(normal,geometryViewDir))));
        reflectedLight.indirectSpecular*=1.-.94*edge;
        reflectedLight.directSpecular*=1.-.93*edge;
      }
      if(sweatFilm>.001) {
        // A thin film catches the reflected arena lights. Keep pores and
        // beads attached to the player, while their highlights change as the
        // viewing angle changes. Filter both before they become subpixel.
        vec3 ray=(vec4(reflect(-geometryViewDir,normal),0.)*viewMatrix).xyz;
        float fill=smoothstep(.12,.94,ray.y);
        float bank=max(dot(ray,vec3(.462,.814,.349)),dot(ray,vec3(-.506,.803,-.315)));
        // A second stand of lights reflects off the back of the shoulder.
        float key=max(dot(ray,vec3(-.496,.648,.578)),dot(ray,vec3(.39,.646,-.656)));
        float topLight=max(smoothstep(.883,.999,bank),.86*smoothstep(.881,.998,key));
        float grain=0.;
        float detail=1.-smoothstep(.00072,.00275,pixelSpan);
        if(detail>.001){
          vec3 h=fract(floor(vBP*vec3(1020.,1190.,1260.))*.1031);
          h+=dot(h,h.yzx+33.33);
          grain=detail*(fract((h.x+h.y)*h.z)-.5);
        }
        float flash=topLight*topLight;
        float breakup=1.;
        if(detail>.001){
          vec2 q=vec2(vBP.x+.63*vBP.z,vBP.y-.42*vBP.z);
          float contour=sin(115.*q.x+86.*q.y)*sin(151.*q.y-53.*q.x);
          breakup+=detail*(.187*contour+.125*sin(502.*q.y+2.*contour+q.x*182.));
        }
        float wrap=smoothstep(.12,.93,-ray.z)*smoothstep(.09,.71,ray.y);
        float filmLight=(.04*fill+.082*wrap+.115*topLight+.208*flash*flash)*breakup;
        if(vCl<.12){
          float sideLight=smoothstep(.91,.998,dot(ray,vec3(.734,.47,.487)));
          // Keep the glints on the illuminated planes. A uniform
          // highlight would wash out the eyes and mouth at court scale.
          filmLight+=(.138*sideLight+.026*fill+.045*topLight)*breakup;
          // Keep distinct bright droplets without stacking two full
          // reflections (material specular and the arena light bank).
          filmLight*=(.78+.22*smoothstep(.06,.24,uBodyTint.g))*(1.+.33*surface);
          filmLight/=1.+filmLight*(1.76-.88*smoothstep(.52,.9,uSweat));
          filmLight*=1.+.28*smoothstep(.23,.44,uBodyTint.g)*topLight;
        }
        // The broad sweat film and the stadium lamps can coincide.
        // Compress the film alone and keep individual bead glints sharp.
        if(vCl>.12 && vHand.w<.5){
          // A broad additive lobe can bleach dark skin before any
          // droplets are visible. Scale only that lobe, never the glints.
          float tint=dot(uBodyTint,vec3(.27,.57,.16));
          filmLight*=(.52+.48*smoothstep(.07,.235,tint))*(1.+.26*surface);
          // An uninterrupted lamp reflection across the cylindrical arm
          // reads as a stripe. Soften the broad film on the long bones,
          // with a little more sheen over the loaded deltoid.
          float arm=vAw*(.53-.14*vLift);
          // A fine broken sheen instead of a continuous bright line.
          // Filter the fine term with footprint just like the pigment.
          filmLight/=1.+(4.35+5.1*arm)*filmLight;
          filmLight*=1.-arm*(.22-.43*surface);
          // A backlit rim on the shoulder stays readable when individual
          // droplets fall below a pixel. Let the glancing light break up
          // with the skin and retain a crisp specular core at the lamps.
          float back=(1.-smoothstep(-.088,.038,vBP.z*(2.14/uJer.x)))*
            (1.-smoothstep(-.16,.45,vBN.z));
          filmLight+=back*(.072*wrap+.098*flash*flash)*(.9+.39*surface)*(1.-.36*arm);
          // Carry the broken reflections into the mid shot with the
          // same filtered skin detail. Keep the glints on the lit side,
          // with a little more contrast over light diffuse tones.
          float gain=smoothstep(.19,.432,tint);
          float drops=smoothstep(.073,.48,skinDetail);
          filmLight*=1.+vAw*((.18*surface-.066+.20*gain)*topLight+
                             (.025+.47*gain+(.44+.53*gain)*drops)*fill);
        }
        float spec=vHand.w>.5 ? .021+.158*fill+.57*flash : .033+.183*fill+.62*flash;
        float glint=beadHeight*spec+faceBead*(.105+.19*fill);
        reflectedLight.indirectSpecular+=vec3(1.,.975,.948)*
          (sweatFilm*filmLight+glint)*(1.+grain*.87);
      }
      #endif`).replace('#include <opaque_fragment>', `#include <opaque_fragment>
      if (uInk > .5) gl_FragColor.a = uInk < 1.5 || uInk > 2.5 ? mix(1., .8, clo) : .35;
      ${fu ? 'if (uInk > 2.5 && fOn && clo < .1) gl_FragColor = portrait(gl_FragColor.rgb);' : ''}${SH.dbg ? 'gl_FragColor.rgb = mix(gl_FragColor.rgb * .35, vDbg, .85);' : ''}`).replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', `
        #ifdef ATELIER
          // The studio atlas contains nose and brow normals. Retain a
          // portion while visible, without restoring a halo at the jaw.
          mapN.xy *= normalScale*(1.-vFw*(1.-faceNormal));
        #else
          mapN.xy *= normalScale*(1.-vFw);
        #endif
      `) + `
      ${fu ? `#if defined(ATELIER) || defined(PRESENTER)
      vec2 poreSlope=vec2(dFdx(poreDepth),dFdy(poreDepth));
      #endif` : ''}
      #ifdef ATELIER
      // Project the continuous relief gradient into the deformed surface
      // frame. Derivatives must run before branching at a material edge.
      vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);
      vec2 dh=vec2(dFdx(relief),dFdy(relief))*(uJer.x/2.14);
      // Preserve the smoothed head normal under the droplet gradient.
      if(vCl>.12) normal=normalize(vNormal)*(vCl<.4?1.:faceDirection);
      else normal=normalize(mix(normal,normalize(vNormal),max(vJoin,1.-vSd)));
      if(vCl>.12 || relief!=0.) {
        vec3 tx=cross(py,normal),ty=cross(normal,px);
        float area=dot(px,tx);
        vec3 slope=sign(area)*(tx*dh.x+ty*dh.y)/max(1.e-10,abs(area));
        float vis=1.-smoothstep(.018,.052,pixelSpan);
        float clothRelief=smoothstep(.6,.8,vCl);
        float limit=vCl<.12?.19:.32+.10*clothRelief;
        float bump=min(1.+.24*clothRelief,limit/max(.001,length(slope)));
        ${fu ? 'if(vCl<.12)bump*=1.-max(fEye,fLid);' : ''}
        normal=normalize(normal-slope*vis*bump);
      }
      #else
      if (vPit > .002) normal = normalize(mix(normal, normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), smoothstep(0., .3, vPit) * ${SH.FN.toFixed(2)}));
      #endif
      ${fu ? `#if defined(ATELIER) || defined(PRESENTER)
      if(poreDepth>.0000001){
        vec2 slope=clamp(poreSlope/max(.00022,mm),vec2(-.057),vec2(.057));
        normal=normalize(normal+vec3(slope,0.));
      }
      #endif` : ''}`).replace('#include <roughnessmap_fragment>', `
      #ifdef ATELIER
        float roughnessFactor=clamp(mk.g,.05,1.);
      #else
        float roughnessFactor = clamp(mk.g * mix(1. - uSweat * .235, 1., max(clo, step(.4,vCl))), .05, 1.);
      #endif`); };
  m.defines = { ...(m.defines || {}), ...(c.build?.fitted ? {FITTED_SOCK:1} : {}), ...(c.build?.parts ? { ATELIER:1 } : o.coach || /^ca[123]$/.test(c.name) ? { PRESENTER:1 } : {}), ...(sleeves[c.name] ? { KIT: 1 } : {}), ...(o.num ? { HASNUM: 1 } : {}), ...(o.tat ? { TATTOO: 1 } : {}) }; m.customProgramCacheKey = () => (o.coach?'coach':'char') + (m.defines.KIT ? 'k' : '') + (o.num ? 1 : 0) + (fu ? 'f' : '') + (o.cut ? 'c' : '') + (o.nk ? 'n' : '') + (o.legs ? 'l' : '') + (m.defines.SCALP ? 's' : '') + (o.tat ? 't' : ''); return m;
}
// ---------- 骨架（直接寫骨頭矩陣貼圖） ----------
class Skel { constructor() { this.data = new Float32Array(16 * 16 * 4); this.boneTexture = new THREE.DataTexture(this.data, 16, 16, THREE.RGBAFormat, THREE.FloatType); this.boneTexture.needsUpdate = true; this.bones = []; this.boneInverses = []; } update() {} computeBoneTexture() {} dispose() {} }
const I4 = new THREE.Matrix4();
export class Body {
  constructor(c, mat) {
    this.c = c; this.L = new Float32Array(NB * 4); for (let i = 0; i < NB; i++) this.L[i*4+3] = 1; this.root = new Float32Array(3); this.D = new Float32Array(NX * 4); this.P = new Float32Array(NX * 3); this.sk = new Skel(); this.tw = [0, 0];
    this.fp = [new Float32Array(16), new Float32Array(16)]; this.setFingers(0, 'relax', 1); this.setFingers(1, 'relax', 1);
    this.group = new THREE.Group(); this.mat = mat; const mk = g => { const m = new THREE.SkinnedMesh(g, mat); m.bind(this.sk, I4); m.bindMode = 'detached'; m.frustumCulled = false; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); m.matrixAutoUpdate = false; m.castShadow = true; m.receiveShadow = true; m.layers.enable(1); return m; };
    if(c.build?.parts){
      const cloth=this.cloth=new Fabric(c.geo0.attributes,c.geo0.index.array,c.jp,c.H);
      const attr=this.clothAttr=new THREE.BufferAttribute(new Int16Array(c.geo0.attributes.position.count*3),3,true);
      attr.setUsage(THREE.DynamicDrawUsage);
      this.contactAttr=new THREE.BufferAttribute(new Int16Array(attr.array.length),3,true).setUsage(THREE.DynamicDrawUsage);
      for(const g of [c.geo0,c.geo1,c.geo2,c.geo3,c.geoFocus])g?.setAttribute('aFabric',attr).setAttribute('aContact',this.contactAttr);
      cloth.court((c.geo2||c.geo1).index.array);
      this.clothKit=new Float32Array(5);this.clothBall=new Float32Array(3);
    }
    this.m0 = mk(c.geo0); this.m1 = mk(c.geo1);
    if(mat.playerDepth)this.m0.customDepthMaterial=this.m1.customDepthMaterial=mat.playerDepth;
    this.m1.visible = false; this.group.add(this.m0, this.m1);
    // m2: the match camera (players). m3: shadow map and floor reflection only (thin).
    for(const [k,g] of [['m2',c.geo2],['m3',c.geo3]])if(g){
      const m=this[k]=mk(g);m.customDepthMaterial=this.m0.customDepthMaterial;
      m.visible=false;this.group.add(m);
    }
  }
  // Compact signed offsets in metres, shared by both levels of detail.
  // detail 2: close-up, all vertices and the triangle-exact seam pass.
  // 1: all vertices, no seam pass. 0: broadcast distance, only the vertices
  // of the court model (the seam corrections are below a pixel there).
  updateFabric(dt,ball,upload=true,detail=2,near=null){
    if(!this.cloth)return;
    const coarse=detail===0;
    this.cloth.detail(coarse);
    const {uSway,uHem}=this.mat.userData.u,kit=this.clothKit;
    uSway.value.toArray(kit);kit[3]=uHem.value.z;kit[4]=uHem.value.w;
    const {cloth,clothAttr}=this;
    cloth.step(this.sk.data,kit,ball.toArray(this.clothBall),dt);
    this.mat.userData.u.uStrain.value.fromArray(cloth.strain);
    const start=3*cloth.first, a=clothAttr.array;
    a.set(cloth.packed,start);
    if(detail!==2)fitCourtBuffer(cloth.fit,coarse,this.sk.data,cloth.flexL,cloth.flexR,a,this,near);
    if(upload){this.uploadFabric();if(detail===2)this.resolveSeams(ball)}
    return this.clothOutput??=a.subarray(start);
  }
  resolveSeams(ball){
    if(this.cloth)resolve(this,ball);
  }
  followSeams(ball){
    followSeams(this,ball);
  }
  // Leave the close-up: the corrections of an old pose must not remain.
  clearSeams(){
    if(!this.contact?.active)return;
    this.contact.active=0;this.contact.followed=false;this.contactAttr.array.fill(0);this.contactAttr.needsUpdate=true;
  }
  uploadFabric(){
    const a=this.clothAttr;
    a.clearUpdateRanges();a.addUpdateRange(3*this.cloth.first,3*this.cloth.count);
    a.needsUpdate=true;
  }
  // 0 close-up, 1 half, 2 broadcast camera (crew: same as 1).
  lod(k,focus=false) {
    if (k === 2 && !this.m2) k = 1;
    this.m0.visible = k === 0; this.m1.visible = k === 1;
    if(this.m2){
      this.m2.visible=k===2;
      this.focus=k===2 && focus && !!this.c.geoFocus;
      this.m2.geometry=this.focus?this.c.geoFocus:this.c.geo2;
    }
    if (this.hair) this.hair.lod(k);
  }
  get shown() { return this.m0.visible || this.m1.visible || !!this.m2?.visible; }
  // Swap in the light model while the shadow map or the reflection is drawn.
  thin(on) {
    const light = this.m3 || this.m1;
    if (on) {
      this.kept = this.m0.visible ? this.m0 : this.m1.visible ? this.m1 : this.m2?.visible ? this.m2 : null;
      if (!this.kept) return;
      this.kept.visible = false; light.visible = true;
    } else if (this.kept) { light.visible = false; this.kept.visible = true; this.kept = null; }
  }
  setFingers(h, name, t) { const p = FPOSE[name], a = this.fp[h], v = this.c.build?.hands ? fittedPoses[name] : [...p.th, p.t2, ...p.c1, ...p.c2, p.sp]; for (let i = 0; i < 13; i++) a[i] += (v[i] - a[i]) * t; }
  fk(from = 0) { const { L, D, P, root } = this, off = this.c.off; if (from === 0) { D[0] = L[0]; D[1] = L[1]; D[2] = L[2]; D[3] = L[3]; P[0] = root[0]; P[1] = root[1]; P[2] = root[2]; from = 1; }
    for (let k = from; k < NB; k++) { const p = XP[k]; qmul(D, k*4, D, p*4, L, k*4); qrot(T, 0, D, p*4, off[k*3], off[k*3+1], off[k*3+2]); P[k*3] = P[p*3] + T[0]; P[k*3+1] = P[p*3+1] + T[1]; P[k*3+2] = P[p*3+2] + T[2]; } }
  // 肩胛節律（說明見上面 RH）：照上臂的方向補上鎖骨該有的上提、前引；上臂、前臂、手整條跟著肩關節平移，方向不變。在手臂的各種修正（拿球、伸手）之前做，手才會從新的肩膀位置去搆目標
  rhythm(dt, fresh) {
    if (!RH.on) return; const { D, P } = this, c = this.c, off = c.off, Ai = c.Ai, R = this.rh || (this.rh = { a: new Float32Array(6), on: false, e: [0, 0], p: [0, 0] }), uc = B.UpperChest * 4;
    qmul(RT, 0, D, uc, Ai, uc); qrot(RT, 4, RT, 0, 0, 1, 0); qrot(RT, 7, RT, 0, 0, 0, 1); qrot(RT, 10, RT, 0, 1, 0, 0); const ux = RT[4], uy = RT[5], uz = RT[6], fx = RT[7], fy = RT[8], fz = RT[9], lx = RT[10], ly = RT[11], lz = RT[12], k = fresh || !(dt > 0) ? 1 : 1 - Math.exp(-dt * .693 / RH.hl);
    for (let s = 0; s < 2; s++) { const cl = s ? B.RShoulder : B.LShoulder, arm = cl + 1, fo = arm + 1, sx = s ? -1 : 1; let eu, ef, el;
      if (R.on && !fresh) { eu = R.a[s*3]; ef = R.a[s*3+1]; el = R.a[s*3+2]; } else { let x = P[fo*3] - P[arm*3], y = P[fo*3+1] - P[arm*3+1], z = P[fo*3+2] - P[arm*3+2]; const l = len3(x, y, z) || 1; x /= l; y /= l; z /= l; eu = x*ux + y*uy + z*uz; ef = x*fx + y*fy + z*fz; el = (x*lx + y*ly + z*lz) * sx; }
      const ang = Math.acos(clamp(-eu, -1, 1)), E = RH.E * Math.pow(clamp((ang - RH.A0) / (Math.PI - RH.A0), 0, 1), .9), pr = RH.F * clamp(ef, 0, 1) * (1 - .5 * Math.max(0, eu)) + RH.X * clamp(-el, 0, 1) - RH.Bk * clamp(-ef, 0, 1);
      let cx = P[arm*3] - P[cl*3], cy = P[arm*3+1] - P[cl*3+1], cz = P[arm*3+2] - P[cl*3+2]; const L = len3(cx, cy, cz) || 1; cx /= L; cy /= L; cz /= L; const Ecur = Math.asin(clamp(cx*ux + cy*uy + cz*uz, -1, 1)) - c.cl0[s*2], Pcur = Math.asin(clamp(cx*fx + cy*fy + cz*fz, -1, 1)) - c.cl0[s*2+1];
      // 這一格算不出來（手臂位置還沒準備好）就跳過，不把壞掉的數字留到下一格
      const de = clamp(E - Ecur, 0, .6), dp = pr > 0 ? clamp(pr - Pcur, 0, .4) : clamp(pr - Pcur, -.3, 0); if (!isFinite(de + dp)) { R.on = false; continue; } if (!isFinite(R.e[s] + R.p[s])) R.e[s] = R.p[s] = 0; R.e[s] += (de - R.e[s]) * k; R.p[s] += (dp - R.p[s]) * k; const e = R.e[s], q = R.p[s]; if (Math.abs(e) < .004 && Math.abs(q) < .004) continue;
      let nx = cy*uz - cz*uy, ny = cz*ux - cx*uz, nz = cx*uy - cy*ux; const nl = len3(nx, ny, nz) || 1; qaxis(RT, 16, nx / nl, ny / nl, nz / nl, e); qaxis(RT, 20, ux, uy, uz, -sx * q); qmul(RT, 24, RT, 20, RT, 16); qmul(D, cl*4, RT, 24, D, cl*4); qnorm(D, cl*4);
      qrot(RT, 28, D, cl*4, off[arm*3], off[arm*3+1], off[arm*3+2]); const dx = P[cl*3] + RT[28] - P[arm*3], dy = P[cl*3+1] + RT[29] - P[arm*3+1], dz = P[cl*3+2] + RT[30] - P[arm*3+2]; for (let b = arm; b <= arm + 2; b++) { P[b*3] += dx; P[b*3+1] += dy; P[b*3+2] += dz; } }
  }
  // 記下這一格手臂最後的方向（含程式做的伸手、拿球），下一格的肩胛節律用它
  rhythmEnd() { if (!RH.on) return; const { D, P } = this, c = this.c, R = this.rh; if (!R) return; const uc = B.UpperChest * 4; qmul(RT, 0, D, uc, c.Ai, uc); qrot(RT, 4, RT, 0, 0, 1, 0); qrot(RT, 7, RT, 0, 0, 0, 1); qrot(RT, 10, RT, 0, 1, 0, 0);
    for (let s = 0; s < 2; s++) { const arm = (s ? B.RShoulder : B.LShoulder) + 1, fo = arm + 1; let x = P[fo*3] - P[arm*3], y = P[fo*3+1] - P[arm*3+1], z = P[fo*3+2] - P[arm*3+2]; const l = len3(x, y, z); if (!(l > 1e-5) || !isFinite(l + RT[4] + RT[7] + RT[10])) { R.on = false; return; } x /= l; y /= l; z /= l; R.a[s*3] = x*RT[4] + y*RT[5] + z*RT[6]; R.a[s*3+1] = x*RT[7] + y*RT[8] + z*RT[9]; R.a[s*3+2] = (x*RT[10] + y*RT[11] + z*RT[12]) * (s ? -1 : 1); } R.on = true; }
  // 手指、前臂扭轉 → 寫入骨頭矩陣
  skin() {
    const { D, P } = this, off = this.c.off, jp = this.c.jp, Ai = this.c.Ai, M = this.sk.data;
    for (let h = 0; h < 2; h++) { const fo = h ? B.RForeArm : B.LForeArm, ha = h ? B.RHand : B.LHand, tw = 22 + h, sg = h ? -1 : 1, f = this.fp[h];
      // 手腕相對前臂的扭轉，前臂中段轉一半
      qinvmul(T, 0, D, fo*4, D, ha*4); let a = 2 * Math.atan2(T[0], T[3]); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; qaxis(T, 4, 1, 0, 0, a * .55); qmul(D, tw*4, D, fo*4, T, 4);
      qrot(T, 0, D, fo*4, off[tw*3], off[tw*3+1], off[tw*3+2]); P[tw*3] = P[fo*3] + T[0]; P[tw*3+1] = P[fo*3+1] + T[1]; P[tw*3+2] = P[fo*3+2] + T[2];
      for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) { const k = 24 + h * 10 + i * 2 + j, p = j ? k - 1 : ha;
        if (i === 0) { if (!j) qexp(T, 4, f[0], f[1] * sg, -f[2] * sg); else qexp(T, 4, 0, f[3] * .8 * sg, -f[3] * .5 * sg); } else if (!j) qexp(T, 4, 0, fingerSpread(f,i) * sg, -f[3 + i] * sg); else qexp(T, 4, 0, 0, -f[7 + i] * sg);
        qmul(D, k*4, D, p*4, T, 4);
        // Roll the first metacarpal over the thenar pad during opposition.
        const roll=!i && !j && this.c.build?.hands ? smooth(.36,.78,f[0]) : 0;
        qrot(T, 0, D, p*4, off[k*3], off[k*3+1]-.011*roll, off[k*3+2]+.009*roll); P[k*3] = P[p*3] + T[0]; P[k*3+1] = P[p*3+1] + T[1]; P[k*3+2] = P[p*3+2] + T[2]; } }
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
