// 球員模型：讀檔、材質（隊色、號碼）、骨架計算
import * as THREE from 'three';
import { MeshoptDecoder as MD } from './meshopt.js';
import { faceUniforms, FACE_VERT, FACE_FRAG, FACE_UV, FACE_PAINT } from './face.js';
import { NB, NX, XP, B, LEG, clamp, qmul, qmulinv, qinvmul, qrot, qnorm, qaxis, qlog, qexp } from './skel.js';
const dv = (n, st, src) => { const t = new Uint8Array(n * st); MD.decodeVertexBuffer(t, n, st, src); return t.buffer; };
export async function loadChar(base, n, get) {
  const pk = await get(`${base}${n}.bin`), h = new Uint32Array(pk, 4, 4); let o = 20; const sl = [...h].map(l => { o += l; return pk.slice(o - l, o); }), bin = sl[0], [tb, tn, tm] = await Promise.all(sl.slice(1).map(b => get.bitmap(new Blob([b], { type: 'image/webp' }))));
  const hl = new DataView(bin).getUint32(0, true), m = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, hl))), sec = k => new Uint8Array(bin, 4 + hl + m.secs[k][0], m.secs[k][1]);
  const at = { position: new THREE.BufferAttribute(new Int16Array(dv(m.n, 8, sec('pos'))), 4), normal: new THREE.BufferAttribute(new Int8Array(dv(m.n, 4, sec('nor'))), 4, true), uv: new THREE.BufferAttribute(new Uint16Array(dv(m.n, 4, sec('uv'))), 2, true), skinIndex: new THREE.BufferAttribute(new Uint8Array(dv(m.n, 4, sec('jnt'))), 4), skinWeight: new THREE.BufferAttribute(new Uint8Array(dv(m.n, 4, sec('wgt'))), 4, true) };
  const pf = new Float32Array(m.n * 3), ps = at.position.array; for (let i = 0; i < m.n; i++) { pf[i*3] = ps[i*4] / 14000; pf[i*3+1] = ps[i*4+1] / 14000; pf[i*3+2] = ps[i*4+2] / 14000; } at.position = new THREE.BufferAttribute(pf, 3);
  const nf = new Int8Array(at.normal.array); at.normal = new THREE.BufferAttribute(nf, 4, true); if (m.cl) { const q = new Uint8Array(m.n * 4); for (let i = 0; i < m.n; i++) q[i*4] = nf[i*4+3] > 60 ? 255 : 128; at.aCl = new THREE.BufferAttribute(q, 4, true); }   // 頂點是不是球衣布料（1＝布料、0.5＝不是、0＝沒標）
  const geo = (k, c) => { const t = new Uint8Array(c * 4); MD.decodeIndexBuffer(t, c, 4, sec(k)); const g = new THREE.BufferGeometry(); for (const a in at) g.setAttribute(a, at[a]); const u = new Uint32Array(t.buffer); g.setIndex(new THREE.BufferAttribute(m.n < 65536 ? new Uint16Array(u) : u, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3); return g; };
  const tex = (img, srgb) => { const t = new THREE.Texture(img); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; t.onUpdate = () => { t.onUpdate = null; if (img.close) img.close(); }; return t; };   // 上傳到顯示卡後就把原圖釋放，省記憶體
  const off = new Float32Array(m.off.flat()), Ai = new Float32Array(NX * 4); m.bind.forEach((q, i) => { Ai[i*4] = -q[0]; Ai[i*4+1] = -q[1]; Ai[i*4+2] = -q[2]; Ai[i*4+3] = q[3]; });
  const leg = Math.hypot(off[B.LLeg*3], off[B.LLeg*3+1], off[B.LLeg*3+2]) + Math.hypot(off[B.LFoot*3], off[B.LFoot*3+1], off[B.LFoot*3+2]);
  // 鞋底高度：腳踝、腳尖關節離地
  const c = { name: n, H: m.H, off, Ai, jp: new Float32Array(m.jp.flat()), geo0: geo('i0', m.t0), geo1: geo('i1', m.t1), base: tex(tb, true), nrm: tex(tn), msk: tex(tm), leg, k: leg / LEG, hem: m.hemY, tris: [m.t0 / 3, m.t1 / 3] };
  c.ankleY = c.jp[B.LFoot*3+1]; c.toeY = c.jp[B.LToe*3+1];
  return c;
}
// ---------- 材質 ----------
const VP = `#include <common>
attribute vec4 aCl; varying float vCl; varying vec3 vBP; varying vec3 vBN; uniform vec3 uSway; uniform vec4 uHem;`;
const FP = `#include <common>
varying float vCl; varying vec3 vBP; varying vec3 vBN; uniform vec3 uPri, uTrim, uNumC; uniform sampler2D uMask, uNum; uniform vec4 uNumR, uJer; uniform float uSweat, uInk;
vec4 jerseyNum(vec3 p, vec3 n){ // 前後號碼：依原始姿勢的位置投影
  float fr = step(0., n.z), H = uJer.x; vec2 c = vec2(0., uJer.y), s = vec2(uJer.z);
  vec2 q = vec2(p.x * mix(-1., 1., fr), p.y - c.y) / s + .5; if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1. || abs(n.z) < .18 * length(n)) return vec4(0.);
  vec2 uv = uNumR.xy + vec2((q.x + (1. - fr)) * .5, 1. - q.y) * uNumR.zw; return texture2D(uNum, uv); }`;
export function charMaterial(c, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map: c.base, normalMap: c.nrm, roughness: 1, metalness: 0 }); m.normalScale.set(.9, .9);
  const u = m.userData.u = { uMask: { value: c.msk }, uPri: { value: new THREE.Color(o.pri ?? 0xffffff) }, uTrim: { value: new THREE.Color(o.trim ?? 0x222222) }, uNumC: { value: new THREE.Color(0xffffff) }, uNum: { value: o.num || null }, uNumR: { value: new THREE.Vector4(...(o.rect || [0, 0, 1, 1])) }, uJer: { value: new THREE.Vector4(c.H, c.jp[B.Neck*3+1] - .27 * c.H / 1.9, .42 * c.H / 1.9, 0) }, uSway: { value: new THREE.Vector3() }, uHem: { value: new THREE.Vector4(c.hem, c.jp[B.Hips*3+1], 0, 0) }, uSweat: { value: 0 }, uInk: { value: 0 } }, fu = faceUniforms(c.name); if (fu) Object.assign(u, fu); if (o.cut) u.uCut = { value: o.cut }; if (o.nk) u.uNk = { value: new THREE.Color(o.nk) }; if (o.legs) { u.uLegY = { value: o.legs[0] }; u.uLegC = { value: new THREE.Color(o.legs[1]) }; }   // legs：[高度, 顏色]＝這個高度以下一律當深色長褲與皮鞋
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', VP + (fu ? FACE_VERT : '')).replace('#include <begin_vertex>', `#include <begin_vertex>\nvBP = position; vBN = normal; vCl = aCl.x;` + (fu ? 'transformed = faceMove(transformed);' : ''));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', FP + (fu ? FACE_FRAG : '') + (o.cut ? '\nuniform float uCut;' : '') + (o.nk ? '\nuniform vec3 uNk;' : '') + (o.legs ? '\nuniform float uLegY; uniform vec3 uLegC;' : '')).replace('#include <map_fragment>', `${fu ? FACE_UV : '#include <map_fragment>'}
      vec4 mk = texture2D(uMask, vMapUv); float clo = smoothstep(.35, .65, mk.r), pr = 1. - smoothstep(.35, .65, mk.b); if (vCl > .988) { diffuseColor.rgb = mix(vec3(max(.62, dot(diffuseColor.rgb, vec3(.33)))), diffuseColor.rgb, clo); clo = 1.; } else if (vCl > .4 && vCl < .512) clo = 0.; // 整片都是布料的地方不受貼圖接縫影響
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(max(.6, dot(diffuseColor.rgb, vec3(.333)))), step(.02, mk.r) * smoothstep(1., .85, mk.r) * clo); vec3 cc = mix(uTrim, uPri, pr); 
      #ifdef HASNUM
      vec4 nm = jerseyNum(vBP, vBN); cc = mix(cc, nm.rgb, nm.a * pr);
      #endif
      ${o.cut ? 'if (clo > .5 && vBP.y > uCut) discard;' : ''}${o.nk && fu ? 'if (vBP.y < uF[5].z - .006) diffuseColor.rgb = mix(uNk, diffuseColor.rgb, smoothstep(.05, .13, diffuseColor.r - diffuseColor.b) * smoothstep(.12, .24, diffuseColor.r) * .45);' : ''}
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * cc, clo);${o.legs ? 'if (vBP.y < uLegY && abs(vBP.x) < .27) diffuseColor.rgb = uLegC * (.55 + .45 * dot(diffuseColor.rgb, vec3(.33)));' : ''}${fu ? FACE_PAINT : ''}`).replace('#include <opaque_fragment>', `#include <opaque_fragment>
      if (uInk > .5) gl_FragColor.a = uInk < 1.5 ? mix(1., .8, clo) : .35;`).replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(mk.g * mix(1. - uSweat * .35, 1., clo), .05, 1.);`); };
  m.defines = { ...(m.defines || {}), ...(o.num ? { HASNUM: 1 } : {}) }; m.customProgramCacheKey = () => 'char' + (o.num ? 1 : 0) + (fu ? 'f' : '') + (o.cut ? 'c' : '') + (o.nk ? 'n' : '') + (o.legs ? 'l' : ''); return m;
}
// ---------- 骨架（直接寫骨頭矩陣貼圖） ----------
class Skel { constructor() { this.data = new Float32Array(16 * 16 * 4); this.boneTexture = new THREE.DataTexture(this.data, 16, 16, THREE.RGBAFormat, THREE.FloatType); this.boneTexture.needsUpdate = true; this.bones = []; this.boneInverses = []; } update() {} computeBoneTexture() {} dispose() {} }
const T = new Float32Array(16), I4 = new THREE.Matrix4();
export const FPOSE = {  // 手指姿勢：[拇指1xyz, 拇指2z, 四指根節彎, 四指中節彎, 張開]
  relax: { th: [.05, .10, .10], t2: .15, c1: [.22, .28, .34, .40], c2: [.25, .32, .38, .45], sp: .02 }, open: { th: [0, -.15, 0], t2: 0, c1: [-.02, 0, 0, .02], c2: [.05, .05, .05, .08], sp: .10 },
  ball: { th: [.10, -.30, .15], t2: .15, c1: [.12, .10, .12, .16], c2: [.22, .22, .24, .28], sp: .17 }, fist: { th: [.5, .5, .5], t2: .7, c1: [1.25, 1.3, 1.35, 1.4], c2: [1.5, 1.55, 1.6, 1.6], sp: 0 }, point: { th: [.45, .4, .5], t2: .6, c1: [.02, 1.3, 1.35, 1.4], c2: [.06, 1.55, 1.6, 1.6], sp: 0 }, three: { th: [.5, .5, .5], t2: .7, c1: [1.2, .02, 0, .02], c2: [1.4, .06, .05, .08], sp: .1 }, ok: { th: [.55, .30, .35], t2: .35, c1: [.70, .06, .02, .04], c2: [.95, .10, .08, .10], sp: .12 }, thumb: { th: [-.55, -.55, -.35], t2: -.1, c1: [1.25, 1.3, 1.35, 1.4], c2: [1.5, 1.55, 1.6, 1.6], sp: 0 }, flick: { th: [.1, .1, .1], t2: .2, c1: [.55, .5, .55, .6], c2: [.35, .35, .4, .45], sp: .05 },
  two: { th: [.5, .5, .5], t2: .7, c1: [0, 0, 1.35, 1.4], c2: [.04, .04, 1.6, 1.6], sp: .13 }, four: { th: [.5, .55, .5], t2: .8, c1: [0, 0, 0, .02], c2: [.05, .05, .05, .08], sp: .09 }, horns: { th: [.5, .5, .5], t2: .7, c1: [0, 1.35, 1.35, .02], c2: [.05, 1.55, 1.6, .06], sp: .06 }, phone: { th: [-.45, -.55, -.3], t2: -.05, c1: [1.25, 1.3, 1.35, .05], c2: [1.5, 1.55, 1.6, .08], sp: .10 }, pinch: { th: [.42, .30, .25], t2: .35, c1: [.72, .62, .68, .75], c2: [.62, .55, .6, .65], sp: .02 }, hook: { th: [.15, .12, .15], t2: .3, c1: [.62, .66, .70, .74], c2: [.95, 1.0, 1.0, 1.0], sp: .02 }, beak: { th: [.35, .55, .25], t2: .25, c1: [.55, .55, .58, .62], c2: [.18, .18, .2, .22], sp: 0 }, grip: { th: [.30, .30, .25], t2: .45, c1: [1.12, 1.16, 1.16, 1.12], c2: [1.55, 1.6, 1.6, 1.55], sp: .03 }, clasp: { th: [.1, .2, .1], t2: .3, c1: [.75, .8, .85, .9], c2: [.55, .6, .6, .65], sp: .08 } };
export class Body {
  constructor(c, mat) {
    this.c = c; this.L = new Float32Array(NB * 4); for (let i = 0; i < NB; i++) this.L[i*4+3] = 1; this.root = new Float32Array(3); this.D = new Float32Array(NX * 4); this.P = new Float32Array(NX * 3); this.sk = new Skel();
    this.fp = [new Float32Array(16), new Float32Array(16)]; this.setFingers(0, 'relax', 1); this.setFingers(1, 'relax', 1);
    this.group = new THREE.Group(); this.mat = mat; const mk = g => { const m = new THREE.SkinnedMesh(g, mat); m.bind(this.sk, I4); m.bindMode = 'detached'; m.frustumCulled = false; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); m.matrixAutoUpdate = false; m.castShadow = true; m.receiveShadow = true; m.layers.enable(1); return m; };
    this.m0 = mk(c.geo0); this.m1 = mk(c.geo1); this.m1.visible = false; this.group.add(this.m0, this.m1);
  }
  lod(k) { this.m0.visible = k === 0; this.m1.visible = k === 1; }
  setFingers(h, name, t) { const p = FPOSE[name], a = this.fp[h], v = [...p.th, p.t2, ...p.c1, ...p.c2, p.sp]; for (let i = 0; i < 13; i++) a[i] += (v[i] - a[i]) * t; }
  fk(from = 0) { const { L, D, P, root } = this, off = this.c.off; if (from === 0) { D[0] = L[0]; D[1] = L[1]; D[2] = L[2]; D[3] = L[3]; P[0] = root[0]; P[1] = root[1]; P[2] = root[2]; from = 1; }
    for (let k = from; k < NB; k++) { const p = XP[k]; qmul(D, k*4, D, p*4, L, k*4); qrot(T, 0, D, p*4, off[k*3], off[k*3+1], off[k*3+2]); P[k*3] = P[p*3] + T[0]; P[k*3+1] = P[p*3+1] + T[1]; P[k*3+2] = P[p*3+2] + T[2]; } }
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
    this.sk.boneTexture.needsUpdate = true;
  }
}
