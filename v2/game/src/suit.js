// 轉播台三位的耳機麥克風（衣服在 tailor.js、表情在 face.js）
import * as THREE from 'three';
// 耳機＋麥克風：以頭部關節為原點（公尺，未乘身材比例），一次畫三副
export function makeHeadset() {
  const P = [], N = [], C = [], I = []; const put = (g, c) => { const p = g.attributes.position.array, q = g.attributes.normal.array, b = P.length / 3; P.push(...p); N.push(...q); for (let i = 0; i < p.length / 3; i++) C.push(...c); for (const i of g.index.array) I.push(i + b); };
  const R = .094, band = new THREE.TorusGeometry(R, .0075, 8, 26, Math.PI); band.scale(1, 1.18, 1.9); band.translate(0, .0, 0); put(band, [.05, .05, .055]);
  for (const s of [-1, 1]) { put(new THREE.CylinderGeometry(.037, .040, .026, 20).rotateZ(Math.PI / 2).translate(s * (R + .004), -.008, 0), [.045, .045, .05]); put(new THREE.CylinderGeometry(.026, .026, .006, 18).rotateZ(Math.PI / 2).translate(s * (R + .020), -.008, 0), [.62, .05, .07]); }
  const cv = new THREE.CatmullRomCurve3([[R + .010, -.030, .012], [R - .002, -.075, .055], [.052, -.098, .098], [.022, -.100, .116]].map(v => new THREE.Vector3(...v))); put(new THREE.TubeGeometry(cv, 18, .0032, 6), [.05, .05, .055]); put(new THREE.SphereGeometry(.0135, 12, 10).translate(.016, -.100, .118), [.03, .03, .035]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
