// 轉播台三位的耳機麥克風（衣服在 tailor.js、表情在 face.js）
import * as THREE from 'three';
import FACES from './faces.json';
import { B, clamp } from './skel.js';
// 量一個人的頭給耳機用（原始姿勢，相對頭部關節）：耳朵、頭頂、嘴巴，以及耳朵那一圈的頭（含頭髮）有多寬
export function headDims(c, hair) {
  const P = c.geo0.attributes.position.array, J = c.J0, W = c.W0, n = P.length / 3, jy = c.jp[B.Head*3+1], jz = c.jp[B.Head*3+2], f = FACES[c.name] && FACES[c.name].f, k = c.H / 1.75; let ex = 0, ez = 0, top = -9; const hd = [];
  for (let i = 0; i < n; i++) { let w = 0; for (let q = 0; q < 4; q++) if (J[i*4+q] === B.Head) w += W[i*4+q]; if (w < 150) continue; hd.push(i); const x = Math.abs(P[i*3]); if (x > ex) { ex = x; ez = P[i*3+2] - jz; } }
  const cy = f ? f[5] - jy - .006 * k : .105 * k, cz = ez + .008 * k, prof = new Float32Array(80), put = (x, y, z) => { if (Math.abs(z - jz - cz) > .024) return; const b = Math.round((y - jy) / .005); if (b >= 0 && b < 80 && Math.abs(x) > prof[b]) prof[b] = Math.abs(x); if (y - jy > top) top = y - jy; };
  for (const i of hd) put(P[i*3], P[i*3+1], P[i*3+2]); let hw = 0;
  if (hair) { const hp = hair.gH.attributes.position.array, sk = hair.gH.attributes.skinIndex.array; for (let i = 0; i < hp.length / 3; i++) { if (sk[i*4] !== B.Head) continue; put(hp[i*3], hp[i*3+1], hp[i*3+2]); if (Math.abs(hp[i*3+1] - jy - cy) < .02 && Math.abs(hp[i*3+2] - jz - cz) < .02) hw = Math.max(hw, Math.abs(hp[i*3])); } }
  return { ex: Math.max(ex, hw - .002), cy, cz, top, prof, k, my: f ? f[17] - jy : .04 * k, mz: f ? f[3] - jz - .017 * k : .105 * k, mw: f ? f[18] : .025 * k };
}
// 耳機＋麥克風：依這個人的頭量身做（頭帶沿著頭頂繞過去、不切進頭和頭髮；耳罩蓋在耳朵上；麥克風在嘴角前）。座標以頭部關節為原點、原始姿勢
export function makeHeadset(d) {
  const P = [], N = [], C = [], I = []; const put = (g, c) => { const p = g.attributes.position.array, q = g.attributes.normal.array, b = P.length / 3; P.push(...p); N.push(...q); for (let i = 0; i < p.length / 3; i++) C.push(...c); for (const i of g.index.array) I.push(i + b); };
  const V = (x, y, z) => new THREE.Vector3(x, y, z), s = clamp(d.ex / .098, .88, 1.16), cx = d.ex - .001, cy = d.cy, cz = d.cz, a = d.ex + .003, b = d.top + .007 - cy, BK = [.030, .030, .034], PAD = [.016, .016, .018], CAP = [.075, .075, .082];
  // 頭帶：超橢圓；哪一段會碰到頭或頭髮就把形狀撐方一點
  const wAt = y => { const q = Math.round(y / .005); return Math.max(d.prof[q - 1] || 0, d.prof[q] || 0, d.prof[q + 1] || 0); }, xAt = (y, n) => a * Math.pow(Math.max(0, 1 - Math.pow(clamp((y - cy) / b, 0, 1), n)), 1 / n); let n = 2.3;
  for (; n < 5; n += .25) { let ok = true; for (let y = cy + .035; y < cy + b - .012; y += .005) if (xAt(y, n) < wAt(y) + .004) { ok = false; break; } if (ok) break; }
  const pts = []; for (let i = 0; i <= 28; i++) { const t = Math.PI * i / 28, co = Math.cos(t), si = Math.sin(t); pts.push(V(a * Math.sign(co) * Math.pow(Math.abs(co), 2 / n), cy + b * Math.pow(si, 2 / n), cz)); }
  const band = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 56, .0040, 6); band.translate(0, 0, -cz).scale(1, 1, 2.3).translate(0, 0, cz); put(band, BK);
  const pad = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.slice(9, 20).map(p => V(p.x * .985, cy + (p.y - cy) * .985, cz))), 20, .0046, 6); pad.translate(0, 0, -cz).scale(1, 1, 2.5).translate(0, 0, cz); put(pad, PAD);   // 頭頂的軟墊
  for (const g of [-1, 1]) { const cyl = (r0, r1, h, x, c) => put(new THREE.CylinderGeometry(r0 * s, r1 * s, h, 22).rotateZ(g * Math.PI / 2).scale(1, 1.13, 1).translate(g * x, cy, cz), c);
    cyl(.031, .033, .014, cx, PAD); cyl(.029, .0315, .012, cx + .013, BK); cyl(.021, .024, .004, cx + .0205, CAP);
    put(new THREE.TorusGeometry(.0225 * s, .0013, 6, 26).rotateY(Math.PI / 2).scale(1, 1.13, 1).translate(g * (cx + .0200), cy, cz), [.50, .055, .075]);                                                     // 一圈紅色飾線
    put(new THREE.BoxGeometry(.006, .034, .012).translate(g * (a + .0015), cy + .036, cz), BK); }                                                                                                              // 頭帶接耳罩的支架
  // 麥克風：從左耳罩下緣彎到嘴角前面
  const my = d.my, mz = d.mz, cv = new THREE.CatmullRomCurve3([V(cx + .016, cy - .024 * s, cz + .010), V(cx + .010, (cy + my) / 2 - .012, cz + (mz - cz) * .40), V(cx * .74, my - .016, cz + (mz - cz) * .80), V(d.mw + .018, my - .015, mz + .004), V(d.mw + .004, my - .013, mz + .018)]);
  put(new THREE.TubeGeometry(cv, 22, .0027, 6), BK); put(new THREE.SphereGeometry(.0105, 12, 10).scale(1, 1, 1.25).translate(d.mw - .002, my - .0125, mz + .023), [.022, .022, .026]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
