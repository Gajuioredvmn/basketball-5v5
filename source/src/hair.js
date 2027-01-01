import {len3} from './skel.js';
// 會飄的頭髮（做法跟排球專案一樣）：髮型檔存「頭皮＋每一束的導引線」，載入時一束一束長出來。
// 垂下來的長髮、馬尾跟著幾節小骨鏈甩：有重量、慢半拍、停下來會甩過去再回來，每一節有彎曲上限，不會折也不會穿進頭、脖子、肩膀、背。
// 貼著頭長的（瀏海、鬢角、髮尾）分成十二束，各自像彈簧跟著頭晃。
import * as THREE from 'three';
import { grow } from './locks.js';
import FACES from './faces.json';
import { B, NS, clamp, smooth } from './skel.js';

export const HB0 = NS;            // 髮鏈骨頭放在蒙皮矩陣的 56..63
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const t1 = V(), t2 = V(), t3 = V(), t4 = V(), t5 = V(), t6 = V(), t7 = V(), t8 = V(), t7m = V(), tF = V(), tF2 = V(), tG = V(), tX = V(), tY = V(), qa = Q(), qb = Q(), qd = Q(), HQ = Q(), IQ = Q(), HP = V(), JP = V();
// 排球專案的頭：橢球中心、半徑（左右、上、下、前、後）
const C0 = [0, 1.628, -.010], R0 = [.108, .1195, .145, .1245, .1255];
const DBG = globalThis.__hp || {};

// 把一點推出一段圓滾滾、略扁的身體（a→b，半徑 R；X＝左右方向，flat＝左右加寬的程度）
function keepOut(p, a, b, R, X, flat) {
  const ax = b.x - a.x, ay = b.y - a.y, az = b.z - a.z, u = clamp(((p.x - a.x) * ax + (p.y - a.y) * ay + (p.z - a.z) * az) / (ax * ax + ay * ay + az * az + 1e-9), 0, 1), cx = a.x + ax * u, cy = a.y + ay * u, cz = a.z + az * u, x = p.x - cx, y = p.y - cy, z = p.z - cz, l = (x * X.x + y * X.y + z * X.z) * flat, qx = x - X.x * l, qy = y - X.y * l, qz = z - X.z * l, d = len3(qx, qy, qz);
  if (d >= R || d < 1e-5) return false; const m = R / d; p.set(cx + x * m, cy + y * m, cz + z * m); return true;
}

// 同上，但軸心先往身體正前方（F）挪 oz（胸背的橢圓中心不在脊椎上）
function keepOutO(p, a, b, R, X, flat, F, oz) { t7.set(a.x + F.x * oz, a.y + F.y * oz, a.z + F.z * oz); t8.set(b.x + F.x * oz, b.y + F.y * oz, b.z + F.z * oz); return keepOut(p, t7, t8, R, X, flat); }

// 量這個人的頭（原始姿勢）：眉毛以上的頭殼配一顆橢球 → 髮型要怎麼縮放、擺在哪
export function fitHead(c, o = {}) {
  const P = c.geo0.attributes.position.array, J = c.J0, W = c.W0, n = P.length / 3, f = FACES[c.name] && FACES[c.name].f; let top = -9; const hd = [];
  for (let i = 0; i < n; i++) { let w = 0; for (let j = 0; j < 4; j++) if (J[i*4+j] === B.Head) w += W[i*4+j]; if (w > 150) { hd.push(i); if (P[i*3+1] > top) top = P[i*3+1]; } }
  const k = c.H / 1.75, brow = f ? f[43] : top - .105 * k, y0 = brow + .012 * k;
  // 最小平方：a x² + b y² + c z² + d y + e z = 1
  const A = new Float64Array(25), g = new Float64Array(5), r = new Float64Array(5); let m = 0;
  for (const i of hd) { const x = P[i*3], y = P[i*3+1] - top, z = P[i*3+2]; if (P[i*3+1] < y0) continue; r[0] = x * x; r[1] = y * y; r[2] = z * z; r[3] = y; r[4] = z; for (let a = 0; a < 5; a++) { g[a] += r[a]; for (let b = 0; b < 5; b++) A[a*5+b] += r[a] * r[b]; } m++; }
  for (let a = 0; a < 5; a++) A[a*5+a] += 1e-9;
  for (let a = 0; a < 5; a++) { let pv = a; for (let b = a + 1; b < 5; b++) if (Math.abs(A[b*5+a]) > Math.abs(A[pv*5+a])) pv = b; if (pv !== a) { for (let q = 0; q < 5; q++) { const t = A[a*5+q]; A[a*5+q] = A[pv*5+q]; A[pv*5+q] = t; } const t = g[a]; g[a] = g[pv]; g[pv] = t; } for (let b = a + 1; b < 5; b++) { const fct = A[b*5+a] / A[a*5+a]; for (let q = a; q < 5; q++) A[b*5+q] -= fct * A[a*5+q]; g[b] -= fct * g[a]; } }
  for (let a = 4; a >= 0; a--) { let s = g[a]; for (let q = a + 1; q < 5; q++) s -= A[a*5+q] * g[q]; g[a] = s / A[a*5+a]; }
  let cy = -g[3] / (2 * g[1]), cz = -g[4] / (2 * g[2]), sc = 1 + g[1] * cy * cy + g[2] * cz * cz, rx = Math.sqrt(sc / g[0]), ry = Math.sqrt(sc / g[1]), rz = Math.sqrt(sc / g[2]);
  if (!(m > 30 && rx > .05 && rx < .13 && ry > .05 && ry < .16 && rz > .06 && rz < .15)) { rx = .078 * k; ry = .098 * k; rz = .098 * k; cy = -ry; cz = -.005; }   // 配不出來就用一般人的頭
  const pad = o.pad ?? .004, s = [(rx + pad) / R0[0] * (o.sx || 1), (ry + pad) / R0[1] * (o.sy || 1), (rz + pad) / ((R0[3] + R0[4]) / 2) * (o.sz || 1)], C = [0, top + cy + (o.dy || 0), cz + (o.dz || 0)];
  return { s, t: [C[0] - s[0] * C0[0], C[1] - s[1] * C0[1], C[2] - s[2] * C0[2]], C, r: [rx, ry, rz], top, brow, k };
}

// 量這個人的上半身（原始姿勢）給頭髮碰撞用：脖子多粗、肩線多厚、胸背的橢圓（前後半徑、左右半徑、中心比脊椎偏前多少）
export function fitBody(c) {
  const P = c.geo0.attributes.position.array, J = c.J0, W = c.W0, n = P.length / 3, jp = c.jp, k = c.H / 1.75, at = b => [jp[b*3], jp[b*3+1], jp[b*3+2]], Nk = at(B.Neck), Hd = at(B.Head), Sp = at(B.Spine), Hp = at(B.Hips), LA = at(B.LArm), RA = at(B.RArm);
  const TOR = new Set([B.Hips, B.Spine, B.Chest, B.UpperChest, B.Neck, B.LShoulder, B.RShoulder]), wOf = (i, set) => { let w = 0, t = 0; for (let q = 0; q < 4; q++) { t += W[i*4+q]; if (set.has ? set.has(J[i*4+q]) : J[i*4+q] === set) w += W[i*4+q]; } return t ? w / t : 0; };
  const seg = (a, b, i) => { const ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2], u = clamp(((P[i*3] - a[0]) * ax + (P[i*3+1] - a[1]) * ay + (P[i*3+2] - a[2]) * az) / (ax * ax + ay * ay + az * az), 0, 1); return [u, P[i*3] - a[0] - ax * u, P[i*3+1] - a[1] - ay * u, P[i*3+2] - a[2] - az * u]; };
  // 脖子：頭關節→脖子關節 這一段，離軸的距離取偏大的值
  const dn = []; for (let i = 0; i < n; i++) { if (P[i*3+1] < Nk[1] - .01 || P[i*3+1] > Hd[1] + .01 || wOf(i, B.Neck) < .4) continue; const [u, x, y, z] = seg(Hd, Nk, i); if (u > .15 && z < .012) dn.push(len3(x, y, z)); } dn.sort((a, b) => a - b);   // 只看脖子的側面和後面（頭髮碰得到的地方），下巴不算
  // 胸背：脖子關節→脊椎關節 分兩段量（上：肩膀那一圈；下：胸口到腰）
  const band = (u0, u1) => { let zb = 0, zf = 0, xs = 0; for (let i = 0; i < n; i++) { if (wOf(i, TOR) < .6) continue; const [u, x, y, z] = seg(Nk, Sp, i); if (u < u0 || u > u1) continue; if (Math.abs(x) < .07 * k) { if (-z > zb) zb = -z; if (z > zf) zf = z; } if (Math.abs(x) > xs) xs = Math.abs(x); } return { zb, zf, xs }; }, up = band(.12, .5), lo = band(.5, 1);
  // 肩線：脖子關節→肩關節，後上方的厚度
  const ds = []; for (let i = 0; i < n; i++) { if (wOf(i, TOR) < .5) continue; for (const A of [LA, RA]) { const [u, x, y, z] = seg(Nk, A, i), d = len3(x, y, z); if (u > .2 && u < .95 && y > -.012 && d < .10 * k) ds.push(d); } } ds.sort((a, b) => a - b);   // 肩線上面那一層（斜方肌、肩頭）
  const q = (a, f, d) => a.length > 20 ? a[Math.floor(a.length * f)] : d, rz = v => (v.zb + v.zf) / 2, f = { k, neck: clamp(q(dn, .85, .052 * k), .040 * k, .070 * k), sh: clamp(q(ds, .85, .055 * k), .035 * k, .075 * k), up: { r: rz(up) || .10 * k, rx: up.xs || .19 * k, oz: (up.zf - up.zb) / 2 }, lo: { r: rz(lo) || .11 * k, rx: lo.xs || .17 * k, oz: (lo.zf - lo.zb) / 2 } };
  f.up.rx = Math.max(f.up.rx, f.up.r * 1.05); f.lo.rx = Math.max(f.lo.rx, f.lo.r * 1.05); return f;
}

const VP = `#include <common>
attribute vec2 aSw; attribute vec3 aTan; attribute vec4 aHx; uniform vec3 uSw[12]; uniform vec3 uHc; uniform vec4 uHr; varying vec4 vHX; varying vec3 vHT; varying vec2 vHuv; varying vec3 vHP;
float hel_(vec3 q){ return length(q / vec3(uHr.x, q.y > 0. ? uHr.y : uHr.z, uHr.w)); }
vec3 tuft(vec3 p){ if (aSw.x < .004) return p; float a_ = (mod(aSw.y + .5, 64.) - .5) * .2; int i = int(a_ + .001); vec3 c = p - uHc, q = c + mix(uSw[i - (i / 12) * 12], uSw[(i + 1) - ((i + 1) / 12) * 12], a_ - float(i)) * aSw.x; float a = hel_(c), b = hel_(q); if (b < a) q *= a / b; return q + uHc; }`;
const FP = `#include <common>
varying vec4 vHX; varying vec3 vHT; varying vec2 vHuv; varying vec3 vHP; uniform vec3 uHc0, uHc1, uHrib; uniform vec3 uHg; uniform vec4 uHcut;
float h1_(float n){ return fract(sin(n * 91.7) * 43758.5); }
float n1_(float x){ float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(h1_(i), h1_(i + 1.), f); }`;

export function hairMaterial(o = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: o.rough ?? .62, metalness: 0, side: THREE.DoubleSide }); m.envMapIntensity = .16;
  const u = m.userData.u = { uSw: { value: Array.from({ length: 12 }, () => V()) }, uHc: { value: V() }, uHr: { value: new THREE.Vector4(.1, .1, .1, .1) }, uHc0: { value: new THREE.Color(o.base ?? 0x1b1411) }, uHc1: { value: new THREE.Color(o.tip ?? 0x2e2019) }, uHrib: { value: new THREE.Color(o.ribbon ?? 0xc8242c) }, uHg: { value: V(o.root ?? .25, o.end ?? 1.05, o.spec ?? 1) }, uHcut: { value: new THREE.Vector4(0, 0, 0, 0) } };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', VP).replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
      #ifdef USE_SKINNING
      vHT = normalize(normalMatrix * (skinMatrix * vec4(aTan, 0.)).xyz);
      #else
      vHT = normalize(normalMatrix * aTan);
      #endif
      vHX = aHx; vHuv = uv; vHP = position;`).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = tuft(transformed);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', FP).replace('#include <color_fragment>', `#include <color_fragment>
      float hPart = floor(vHX.x * 255. + .5); bool isHair = hPart > 6.5 && hPart < 7.5;
      if (isHair && uHcut.x > 0. && vHP.z > uHcut.z && abs(vHP.x) < uHcut.x && vHP.y < uHcut.y + (vHX.y - .5) * uHcut.w - .30 * abs(vHP.x)) discard;   // 瀏海修到眉毛：不蓋住眼睛
      float hCap = step(abs(vHX.w - .0235), .006), hJit = vHX.y, hAl = vHuv.y, hU = vHuv.x * (hCap > .5 ? 170. : 5.) + hJit * 91.;
      float hf1 = n1_(hU * 2.3 + hAl * .9), hf2 = n1_(hU * 7.1 - hAl * 1.3 + 17.), hk1 = 1. - smoothstep(.30, .95, fwidth(hU * 2.3)), hk2 = 1. - smoothstep(.30, .95, fwidth(hU * 7.1)), hFine = .5 + (hf1 - .5) * .70 * hk1 + (hf2 - .5) * .60 * hk2;
      float hG = smoothstep(uHg.x, uHg.y, hAl + (hJit - .5) * .22 + (hFine - .5) * .12), hEdge = (1. - smoothstep(.02, .20, min(vHuv.x, 1. - vHuv.x))) * (1. - hCap), hOcc = vHX.z * (1. - .42 * hEdge) * (.70 + .30 * smoothstep(.0, .16, hAl)) * (1. - .12 * hCap);
      diffuseColor.rgb = isHair ? mix(uHc0, uHc1, hG) * (.94 + .12 * hJit) * (.78 + .44 * hFine) * mix(.30, 1., hOcc) : uHrib;`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      if (isHair) { vec3 hT = normalize(vHT - normal * dot(vHT, normal) + 1e-5), hV = normalize(vViewPosition), hS = vec3(0.);
      #if NUM_DIR_LIGHTS > 0
        for (int i = 0; i < NUM_DIR_LIGHTS; i++) { vec3 hH = normalize(directionalLights[i].direction + hV); float a1 = dot(normalize(hT + normal * (.02 + (hFine - .5) * .55)), hH), a2 = dot(normalize(hT + normal * (-.16 + (hFine - .5) * .80)), hH), up = smoothstep(-.05, .55, dot(normal, hH)); hS += directionalLights[i].color * (pow(max(1. - a1 * a1, 0.), 30.) * .60 + pow(max(1. - a2 * a2, 0.), 10.) * .10) * up; }
      #endif
        reflectedLight.directSpecular = reflectedLight.directSpecular * .20 + hS * uHg.z * .048 * (.35 + .65 * hOcc) * (.65 + .7 * hFine) * (1. - .45 * hCap) * (.6 + 2.4 * mix(uHc0, uHc1, hG)); }`); };
  m.customProgramCacheKey = () => 'hair'; return m;
}

export class Hair {
  // file：髮型檔（JSON）；c：人物模型；body：Body；o：{ fit 調整, base/tip 顏色… }
  constructor(file, c, body, o = {}) {
    const m = grow(file), h = m.h, fit = this.fit = file.h.fit || fitHead(c, o.fit || {}), S = fit.s, T = fit.t, nv = h.nv, sa = (S[0] + S[1] + S[2]) / 3; this.c = c; this.body = body; this.sa = sa;
    const tr = (a, i = 0) => V(S[0] * a[i] + T[0], S[1] * a[i+1] + T[1], S[2] * a[i+2] + T[2]);
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), tan = new Float32Array(nv * 3), sw = new Float32Array(nv * 2), hx = new Uint8Array(nv * 4), ji = new Uint8Array(nv * 4);
    for (let i = 0; i < nv; i++) { for (let q = 0; q < 3; q++) pos[i*3+q] = S[q] * m.p[i*3+q] + T[q]; let x = m.n[i*4] / S[0], y = m.n[i*4+1] / S[1], z = m.n[i*4+2] / S[2], l = len3(x, y, z) || 1; nor[i*3] = x / l; nor[i*3+1] = y / l; nor[i*3+2] = z / l; x = m.t[i*4] * S[0]; y = m.t[i*4+1] * S[1]; z = m.t[i*4+2] * S[2]; l = len3(x, y, z) || 1; tan[i*3] = x / l; tan[i*3+1] = y / l; tan[i*3+2] = z / l;
      sw[i*2] = m.n[i*4+3] / 63.5 * sa; sw[i*2+1] = m.t[i*4+3]; for (let q = 0; q < 4; q++) { hx[i*4+q] = m.x[i*4+q]; const b = m.j[i*4+q]; ji[i*4+q] = b >= 28 ? HB0 + b - 28 : B.Head; } }
    const at = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 3), aTan: new THREE.BufferAttribute(tan, 3), uv: new THREE.BufferAttribute(m.uv, 2, true), aSw: new THREE.BufferAttribute(sw, 2), aHx: new THREE.BufferAttribute(hx, 4, true), skinIndex: new THREE.BufferAttribute(ji, 4), skinWeight: new THREE.BufferAttribute(m.w, 4, true) };
    const mk = ix => { const g = new THREE.BufferGeometry(); for (const k in at) g.setAttribute(k, at[k]); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingSphere = new THREE.Sphere(V(0, 1, 0), 3); return g; }; this.gH = mk(m.ix); this.gL = mk(m.lo); this.gF = file.h.far ? mk(m.far) : this.gL;
    this.mat = hairMaterial(o); const u = this.u = this.mat.userData.u; u.uHc.value.set(fit.C[0], fit.C[1], fit.C[2]); u.uHr.value.set(S[0] * R0[0], S[1] * R0[1], S[1] * R0[2], S[2] * (R0[3] + R0[4]) / 2);
    if (o.trim !== false && FACES[c.name]) u.uHcut.value.set((o.trimW ?? .054) * fit.k, fit.brow + (o.trimY ?? (file.h.fit ? -.010 : .004)) * fit.k, fit.C[2] + .03 * fit.k, .012 * fit.k);
    const mesh = this.mesh = new THREE.SkinnedMesh(this.gH, this.mat); mesh.bind(body.sk, new THREE.Matrix4()); mesh.bindMode = 'detached'; mesh.frustumCulled = false; mesh.boundingSphere = new THREE.Sphere(V(), 1e5); mesh.matrixAutoUpdate = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.layers.enable(1); body.group.add(mesh); body.hair = this;
    // 頭髮蓋住的範圍（每個方位蓋到多低）→ 交給身體的材質，把底下的頭皮塗成髮色
    if (body.mat && body.mat.userData.u && body.mat.userData.u.uScH) { const bu = body.mat.userData.u, hl = new Float32Array(24).fill(2), rx = u.uHr.value.x, ry = u.uHr.value.y, rz = u.uHr.value.w;
      for (let i = 0; i < nv; i++) { if (m.x[i*4] !== 7 || m.x[i*4+3] !== 6) continue; const x = (pos[i*3] - fit.C[0]) / rx, y = (pos[i*3+1] - fit.C[1]) / ry, z = (pos[i*3+2] - fit.C[2]) / rz, l = len3(x, y, z) || 1, a = (Math.atan2(x, z) / 6.2831853 + .5) * 24 - .5, b = ((Math.round(a) % 24) + 24) % 24; if (y / l < hl[b]) hl[b] = y / l; }
      const sm = file.h.hl ? file.h.hl : hl.map((v, i) => Math.max(hl[(i + 23) % 24], v, hl[(i + 1) % 24])); bu.uScH.value.set(sm.map(v => v > 1 ? 2 : v)); { const hs = file.h.fit && c.build ? c.build.headScale || 1 : 1, b5 = c.build && c.build.base, j = B.Head * 3; if (file.h.fit && b5) bu.uScC.value.set(b5[j] + fit.C[0] / hs, c.H - (c.H - fit.C[1]) / hs, b5[j+2] + (fit.C[2] - c.jp[j+2]) / hs); else bu.uScC.value.set(fit.C[0], fit.C[1], fit.C[2]); bu.uScR.value.set(rx / hs, ry / hs, rz / hs); } bu.uScCol.value.set(o.base ?? 0x1b1411).multiplyScalar(.8); body.mat.defines = { ...(body.mat.defines || {}), SCALP: 1 }; body.mat.needsUpdate = true; this.hl = sm; }
    // 骨鏈
    const jb = h.j.map(a => tr(a)), JN = V(c.jp[B.Neck*3], c.jp[B.Neck*3+1], c.jp[B.Neck*3+2]), JH = V(c.jp[0], c.jp[1], c.jp[2]); this.jb = jb; this.chains = [];
    for (const ch of h.ch) { const pts = [...ch.b.map(b => jb[b - 28].clone()), tr(ch.tip)], seg = pts.slice(1), ax = t1.copy(JH).sub(JN);
      this.chains.push({ b: ch.b.map(b => b - 28), lim: ch.lim, kk: ch.kk || 1, b0: V(), base: pts[0].clone(), L: seg.map((p, i) => p.distanceTo(pts[i])), dir: seg.map((p, i) => p.clone().sub(pts[i]).normalize()), p: seg.map(() => V()), v: seg.map(() => V()), init: false, wq: ch.b.map(Q),
        mg: seg.map(() => .012) }); }
    // 每一節髮束有多粗：看截面的短軸（馬尾、辮子是圓的＝半徑；披著的頭髮是一片＝半厚）。碰撞時鏈節要離身體這麼遠，髮束才不會陷進去
    { this.bd = fitBody(c); const acc = this.chains.map(ch => ch.b.map(() => [])), own = {}; this.chains.forEach((ch, ci) => ch.b.forEach((b, q) => { own[b] = [ci, q]; }));
      for (let i = 0; i < nv; i++) { let bb = -1, bw = 0; for (let q = 0; q < 4; q++) { const b = m.j[i*4+q] - 28, w = m.w[i*4+q]; if (b >= 0 && w > bw) { bw = w; bb = b; } } if (bb < 0 || bw < 100 || !own[bb]) continue; const [ci, q] = own[bb], ch = this.chains[ci], a = q ? jb[ch.b[q]] : ch.base, e = q + 1 < ch.b.length ? jb[ch.b[q + 1]] : null; if (!e && !ch.tipP) ch.tipP = tr(h.ch[ci].tip); const en = e || ch.tipP;
        const dx = en.x - a.x, dy = en.y - a.y, dz = en.z - a.z, u = clamp(((pos[i*3] - a.x) * dx + (pos[i*3+1] - a.y) * dy + (pos[i*3+2] - a.z) * dz) / (dx * dx + dy * dy + dz * dz + 1e-9), 0, 1); acc[ci][q].push([pos[i*3] - a.x - dx * u, pos[i*3+1] - a.y - dy * u, pos[i*3+2] - a.z - dz * u]); }
      this.chains.forEach((ch, ci) => { ch.mg = acc[ci].map(a => { if (a.length < 8) return .012; let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0; for (const [x, y, z] of a) { xx += x * x; xy += x * y; xz += x * z; yy += y * y; yz += y * z; zz += z * z; }
          // 截面上變化最大的方向（長軸）用幾次乘冪法求出來，短軸＝扣掉長軸後剩下的
          let vx = 1, vy = .3, vz = .5; for (let it = 0; it < 12; it++) { const nx = xx * vx + xy * vy + xz * vz, ny = xy * vx + yy * vy + yz * vz, nz = xz * vx + yz * vy + zz * vz, l = len3(nx, ny, nz) || 1; vx = nx / l; vy = ny / l; vz = nz / l; }
          const r = a.map(([x, y, z]) => { const t = x * vx + y * vy + z * vz; return len3(x - vx * t, y - vy * t, z - vz * t); }).sort((p, q) => p - q); return clamp(r[Math.floor(r.length * .85)], .004, .034) + .005; }); }); }
    // 貼頭的十二束
    const rr = [u.uHr.value.x ** 2, ((u.uHr.value.y + u.uHr.value.z) / 2) ** 2, u.uHr.value.w ** 2], W12 = [1, 1.09, .93, 1.05, .96, 1.11, 1, 1.07, .92, 1.10, .95, 1.04], L12 = [.50, .58, .85, 1, 1, 1, 1, 1, 1, 1, .85, .58];
    this.tufts = (m.sway || []).map((g, i) => { if (!g) return null; const t = tr(g.t), r = tr(g.r), e = t.clone().sub(r).normalize(), n = V((t.x - fit.C[0]) / rr[0], (t.y - fit.C[1]) / rr[1], (t.z - fit.C[2]) / rr[2]).normalize(); n.addScaledVector(e, -n.dot(e)).normalize(); const L = clamp(g.L, .07, .42), w = Math.sqrt(225 * .10 / L) * W12[i];
      return { i, t, e, n, L, k: w * w, c: 2 * .24 * w, lim: Math.min(.36 * Math.min(L, .24), .072) * L12[i] * sa, low: g.t[1] < 1.485, wt: clamp(g.L / .17, .35, 1.7), x: V(), d: V(), u: V(), w: V(), on: false }; }).filter(Boolean);
    this.tfill = this.tufts.length ? (m.sway || []).map((g, i) => g ? null : [i, this.tufts.map(t => t.i).sort((a, b) => Math.min(Math.abs(a - i), 12 - Math.abs(a - i)) - Math.min(Math.abs(b - i), 12 - Math.abs(b - i)))[0]]).filter(Boolean) : [];
    this.wp = {}; for (const b of [B.Hips, B.Spine, B.Neck, B.LArm, B.RArm, B.LForeArm, B.RForeArm, B.LHand, B.RHand, B.LUpLeg, B.LLeg, B.RUpLeg, B.RLeg]) this.wp[b] = V(); this.hc = V(); this.hr = Math.max(u.uHr.value.x, u.uHr.value.w) * 1.0; this.still(); this.write();
  }
  // 2＝比賽遠鏡頭：髮束減量，影子和地板倒影只畫頭（頭皮已經塗成髮色，差別看不出來），兩隊都接髮片時少二十次繪製
  lod(k) { const g = k > 1 ? this.gF : k ? this.gL : this.gH, m = this.mesh; if (m.geometry === g && m.castShadow === k < 2) return; m.geometry = g; m.castShadow = k < 2; k < 2 ? m.layers.enable(1) : m.layers.disable(1); }
  still() { for (const c of this.chains) c.init = false; for (const t of this.tufts) t.on = false; }
  // 頭的位置與轉動（原始姿勢 → 現在）
  head() { const b = this.body, D = b.D, Ai = this.c.Ai, k = B.Head * 4; qa.set(D[k], D[k+1], D[k+2], D[k+3]); qb.set(Ai[k], Ai[k+1], Ai[k+2], Ai[k+3]); HQ.copy(qa).multiply(qb); IQ.copy(HQ).invert(); HP.set(b.P[B.Head*3], b.P[B.Head*3+1], b.P[B.Head*3+2]); JP.set(this.c.jp[B.Head*3], this.c.jp[B.Head*3+1], this.c.jp[B.Head*3+2]); for (const i in this.wp) this.wp[i].set(b.P[i*3], b.P[i*3+1], b.P[i*3+2]); }
  toW(p, o) { return o.copy(p).sub(JP).applyQuaternion(HQ).add(HP); }
  update(dt) {
    this.head(); const b = this.body, D = b.D, wp = this.wp, k = this.fit.k, st = Math.min(dt, .05), n = st > 1e-5 ? Math.ceil(st / .009) : 0, h = st / Math.max(n, 1);
    const SX = tX.set(1, 0, 0).applyQuaternion(qa.set(D[B.Chest*4], D[B.Chest*4+1], D[B.Chest*4+2], D[B.Chest*4+3])), HX = tY.set(1, 0, 0).applyQuaternion(qa.set(D[0], D[1], D[2], D[3])), hc = this.toW(t3.set(this.fit.C[0], this.fit.C[1], this.fit.C[2]), this.hc), hx = hc.x, hy = hc.y, hz = hc.z, cr = this.hr;
    const bd = this.bd, FW = tF.set(0, 0, 1).applyQuaternion(qa.set(D[B.Chest*4], D[B.Chest*4+1], D[B.Chest*4+2], D[B.Chest*4+3])), FH = tF2.set(0, 0, 1).applyQuaternion(qa.set(D[0], D[1], D[2], D[3])), fU = 1 - bd.up.r / bd.up.rx, fL = 1 - bd.lo.r / bd.lo.rx;
    // 身體的形狀是量出來的：脖子、肩線、胸背（橢圓）、腰臀、大腿、手臂；m＝這一節髮束朝身體那側的厚度
    const body = (p, m) => { if (DBG.noBody) return; keepOut(p, HP, wp[B.Neck], bd.neck + m, SX, 0); keepOut(p, wp[B.Neck], wp[B.LArm], bd.sh + m, SX, 0); keepOut(p, wp[B.Neck], wp[B.RArm], bd.sh + m, SX, 0);
      keepOutO(p, wp[B.Neck], wp[B.Spine], bd.up.r + m, SX, fU, FW, bd.up.oz); keepOutO(p, wp[B.Spine], wp[B.Hips], bd.lo.r + m, HX, fL, FH, bd.lo.oz); keepOut(p, wp[B.LUpLeg], wp[B.LLeg], .095 * k + m, HX, 0); keepOut(p, wp[B.RUpLeg], wp[B.RLeg], .095 * k + m, HX, 0);
      keepOut(p, wp[B.LArm], wp[B.LArm], .066 * k + m, HX, 0); keepOut(p, wp[B.RArm], wp[B.RArm], .066 * k + m, HX, 0); keepOut(p, wp[B.LArm], wp[B.LForeArm], .052 * k + m, HX, 0); keepOut(p, wp[B.RArm], wp[B.RForeArm], .052 * k + m, HX, 0); keepOut(p, wp[B.LForeArm], wp[B.LHand], .038 * k + m, HX, 0); keepOut(p, wp[B.RForeArm], wp[B.RHand], .038 * k + m, HX, 0); };   // 手臂舉起來、甩過去時，頭髮會被手臂撥開，不會穿過去
    const gd = tG.set(0, 9.8, 0).applyQuaternion(HQ), gx = gd.x, gy = gd.y - 9.8, gz = gd.z;
    for (const c of this.chains) {
      const base = this.toW(c.base, t6); let Dx = base.x - c.b0.x, Dy = base.y - c.b0.y, Dz = base.z - c.b0.z; const F = .26; if (Dx * Dx + Dy * Dy + Dz * Dz > .30) c.init = false; for (const v of c.p) if (!(v.x * 0 === 0 && v.y * 0 === 0 && v.z * 0 === 0)) c.init = false;
      if (!c.init) { c.p.forEach((p, q) => { p.copy(c.dir[q]).applyQuaternion(HQ).multiplyScalar(c.L[q]).add(q ? c.p[q - 1] : base); c.v[q].set(0, 0, 0); }); c.init = true; Dx = Dy = Dz = 0; c.b0.copy(base); }
      if (n) { c.b0.copy(base); for (const p of c.p) { p.x += Dx * (1 - F); p.y += Dy * (1 - F); p.z += Dz * (1 - F); } } const bx = Dx * F / Math.max(st, 1e-5), by = Dy * F / Math.max(st, 1e-5), bz = Dz * F / Math.max(st, 1e-5), ax = -bx / F * .42, ay = -by / F * .42, az = -bz / F * .42;   // 頭帶著髮尾走大部分，剩下的慢慢跟；空氣阻力往反方向
      for (let it = 0; it < n; it++) { const lag = 1 - (it + 1) / n, B0 = t5.set(base.x - Dx * F * lag, base.y - Dy * F * lag, base.z - Dz * F * lag); qb.copy(HQ);
        for (let q = 0; q < c.p.length; q++) { const p = c.p[q], v = c.v[q], a = q ? c.p[q - 1] : B0, r = t4.copy(c.dir[q]).applyQuaternion(qb), rest = t1.copy(r).multiplyScalar(c.L[q]).add(a), stiff = (q === 0 ? 150 : q === 1 ? 64 : q === 2 ? 38 : 28) * c.kk, damp = 2 * .34 * Math.sqrt(stiff), uu = q ? c.v[q - 1] : null;
          v.x += ((rest.x - p.x) * stiff + gx - (v.x - (uu ? uu.x : bx)) * damp + (ax - v.x)) * h; v.y += ((rest.y - p.y) * stiff + gy - (v.y - (uu ? uu.y : by)) * damp + (ay - v.y)) * h; v.z += ((rest.z - p.z) * stiff + gz - (v.z - (uu ? uu.z : bz)) * damp + (az - v.z)) * h; const ox = p.x, oy = p.y, oz = p.z; p.addScaledVector(v, h);
          if (q) { const dx = p.x - hx, dy = p.y - hy, dz = p.z - hz, d = len3(dx, dy, dz); if (d < cr && d > 1e-5) { const m = cr / d; p.set(hx + dx * m, hy + dy * m, hz + dz * m); } } body(p, c.mg[q]);
          let dx = p.x - a.x, dy = p.y - a.y, dz = p.z - a.z; const d = len3(dx, dy, dz) || 1; dx /= d; dy /= d; dz /= d; const L = c.L[q], co = dx * r.x + dy * r.y + dz * r.z, lim = c.lim || (q ? .58 : .66), cl = Math.cos(lim);
          if (co < cl) { let ux = dx - r.x * co, uy = dy - r.y * co, uz = dz - r.z * co; const ul = len3(ux, uy, uz) || 1, sl = Math.sin(lim) / ul; dx = r.x * cl + ux * sl; dy = r.y * cl + uy * sl; dz = r.z * cl + uz * sl; }
          p.set(a.x + dx * L, a.y + dy * L, a.z + dz * L); body(p, c.mg[q]); t7m.set((a.x + p.x) / 2, (a.y + p.y) / 2, (a.z + p.z) / 2); const mx = t7m.x, my = t7m.y, mz = t7m.z; body(t7m, c.mg[q]); p.x += (t7m.x - mx) * 2; p.y += (t7m.y - my) * 2; p.z += (t7m.z - mz) * 2;   // 這一節的中段也不能陷進身體（肩膀、背是圓的，兩端在外面中間還是會切進去）
          dx = p.x - a.x; dy = p.y - a.y; dz = p.z - a.z; const mm = 1 / (len3(dx, dy, dz) || 1); dx *= mm; dy *= mm; dz *= mm; p.set(a.x + dx * L, a.y + dy * L, a.z + dz * L); v.set((p.x - ox) / h, (p.y - oy) / h, (p.z - oz) / h); const sp = v.length(); if (sp > 7) v.multiplyScalar(7 / sp); qa.setFromUnitVectors(r, t2.set(dx, dy, dz)); qb.premultiply(qa); } }
      // 每一節的轉動：從原本的方向轉到現在的方向（接在上一節後面）
      for (let q = 0; q < c.b.length; q++) { const a = q ? c.p[q - 1] : base, par = q ? c.wq[q - 1] : HQ, d = t1.copy(c.p[q]).sub(a).normalize(), r = t2.copy(c.dir[q]).applyQuaternion(par); qa.setFromUnitVectors(r, d); c.wq[q].copy(qa).multiply(par); }
    }
    if (n && !DBG.noTuft) this.tuftSway(st, gx, gy, gz, SX); this.write();
  }
  // 瀏海、鬢角、貼著頭的髮尾：每一束是繞著原位的阻尼彈簧。起步慢半拍、停下來甩過去、往下掉時飄起來；頭髮不會變短，被往頭裡推的量改成往外翹
  tuftSway(st, gx, gy, gz, SX) {
    const n = Math.ceil(st / .009), h = st / n, out = this.u.uSw.value, wp = this.wp, k = this.fit.k;
    for (const T of this.tufts) {
      const X = this.toW(T.t, t1), d = T.d, u = T.u; if (!T.on || X.distanceToSquared(T.x) > .30 || !(d.x * 0 === 0 && d.y * 0 === 0 && d.z * 0 === 0)) { T.x.copy(X); T.w.set(0, 0, 0); d.set(0, 0, 0); u.set(0, 0, 0); T.on = true; }
      const W = t2.copy(X).sub(T.x).divideScalar(st), wl = W.length(); if (wl > 12) W.multiplyScalar(12 / wl); u.x -= (W.x - T.w.x) * .17; u.y -= (W.y - T.w.y) * .20; u.z -= (W.z - T.w.z) * .17; T.x.copy(X); T.w.copy(W); const eW = t3.copy(T.e).applyQuaternion(HQ), ge = Math.min(0, gx * eW.x + gy * eW.y + gz * eW.z), fx = (gx - ge * eW.x) * .45 - W.x * .50, fy = (gy - ge * eW.y) * .45 - W.y * .60, fz = (gz - ge * eW.z) * .45 - W.z * .50;
      for (let i = 0; i < n; i++) { u.x += (fx - d.x * T.k - u.x * T.c) * h; u.y += (fy - d.y * T.k - u.y * T.c) * h; u.z += (fz - d.z * T.k - u.z * T.c) * h; d.addScaledVector(u, h); }
      const Dl = t3.copy(d).applyQuaternion(IQ), U = t4.copy(u).applyQuaternion(IQ), al = Dl.dot(T.e), o = out[T.i], nn = Dl.dot(T.n); if (nn < 0) { Dl.addScaledVector(T.n, -nn); const un = U.dot(T.n); if (un < 0) U.addScaledVector(T.n, -un * 1.15); d.copy(Dl).applyQuaternion(HQ); u.copy(U).applyQuaternion(HQ); }
      o.copy(Dl).addScaledVector(T.e, -al); if (al < 0) o.addScaledVector(T.n, -al * .75).addScaledVector(T.e, al * .30); else o.addScaledVector(T.e, Math.min(al * .15, .006)); const l = o.length(), m = T.lim; if (l > 1e-6) o.multiplyScalar(1 / Math.sqrt(1 + (l / m) * (l / m)));
      if (T.low && !DBG.noTuftCol) { // 長的髮尾搭在肩膀、胸口上
        const a = t5.copy(o).multiplyScalar(T.wt).applyQuaternion(HQ).add(T.x), x0 = a.x, y0 = a.y, z0 = a.z; keepOut(a, wp[B.Neck], wp[B.LArm], .062 * k, SX, 0); keepOut(a, wp[B.Neck], wp[B.RArm], .062 * k, SX, 0); keepOut(a, wp[B.Neck], wp[B.Spine], .118 * k, SX, .30); if (a.x !== x0 || a.y !== y0 || a.z !== z0) o.add(t6.set(a.x - x0, a.y - y0, a.z - z0).applyQuaternion(IQ).divideScalar(T.wt)); }
      const dl = d.length(), M = m * 1.9; if (dl > M) { d.multiplyScalar(M / dl); const q = u.dot(d) / (M * M); if (q > 0) u.addScaledVector(d, -q); }
    }
    for (const [i, j] of this.tfill) out[i].copy(out[j]);
  }
  // 重播：身體用錄下來的骨頭擺，頭髮沒有錄。讓整條髮鏈跟著頭走，不然髮尾會留在原地，拖出一條橫跨球場的細線
  rigid() { const M = this.body.sk.data, s = B.Head * 16; for (let i = 0; i < 8; i++) M.copyWithin((HB0 + i) * 16, s, s + 16); }
  // 髮鏈骨頭的矩陣寫進骨頭貼圖（56 起）
  write() {
    const M = this.body.sk.data; for (let i = 0; i < 8; i++) { const o = (HB0 + i) * 16, s = B.Head * 16; for (let q = 0; q < 16; q++) M[o + q] = M[s + q]; }   // 沒用到的先跟頭一樣
    for (const c of this.chains) { if (!c.init) continue; for (let q = 0; q < c.b.length; q++) { const w = c.wq[q], p = q ? c.p[q - 1] : this.toW(c.base, t6), j = this.jb[c.b[q]], x = w.x, y = w.y, z = w.z, ww = w.w, x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = ww * x2, wy = ww * y2, wz = ww * z2, o = (HB0 + c.b[q]) * 16;
        const a = 1 - (yy + zz), b = xy + wz, cc = xz - wy, d = xy - wz, e = 1 - (xx + zz), f = yz + wx, g = xz + wy, hh = yz - wx, ii = 1 - (xx + yy); M[o] = a; M[o+1] = b; M[o+2] = cc; M[o+4] = d; M[o+5] = e; M[o+6] = f; M[o+8] = g; M[o+9] = hh; M[o+10] = ii; M[o+12] = p.x - (a * j.x + d * j.y + g * j.z); M[o+13] = p.y - (b * j.x + e * j.y + hh * j.z); M[o+14] = p.z - (cc * j.x + f * j.y + ii * j.z); M[o+15] = 1; } }
    this.body.sk.boneTexture.needsUpdate = true;
  }
}
