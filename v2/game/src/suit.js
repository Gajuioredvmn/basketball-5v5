// 轉播台三位的臉部動作與耳機麥克風（衣服在 tailor.js）
import * as THREE from 'three';
import { B, smooth } from './skel.js';
// 臉：微笑（嘴角往上往外、臉頰微抬）與講話時會動的下巴；hide＝被衣服蓋住、不用畫的頂點
export function faceRig(c, o = {}) {
  const P = c.geo0.attributes.position.array, n = P.length / 3, jy = k => c.jp[k * 3 + 1], k = c.H / 1.8, hy = jy(B.Head), my = hy + (o.mouth || .066) * k; let face = null;
  if (o.smile) { face = new Float32Array(P); for (let i = 0; i < n; i++) { const x = P[i*3], y = P[i*3+1], z = P[i*3+2]; if (z < .03 * k || y < hy || y > hy + .15 * k) continue; const sg = x < 0 ? -1 : 1, ax = Math.abs(x), g1 = Math.exp(-(((ax - .025 * k) / (.0115 * k)) ** 2 + ((y - my) / (.0095 * k)) ** 2)), g2 = Math.exp(-(((ax - .038 * k) / (.015 * k)) ** 2 + ((y - my - .02 * k) / (.014 * k)) ** 2)), m1 = Math.exp(-((ax / (.014 * k)) ** 2 + ((y - my + .002 * k) / (.007 * k)) ** 2)); face[i*3] += sg * (.0028 * g1 + .0008 * g2) * k * o.smile; face[i*3+1] += (.0058 * g1 + .0026 * g2 - .0012 * m1) * k * o.smile; face[i*3+2] += (-.0012 * g1 + .0020 * g2) * k * o.smile; } }
  // 下唇與下巴的權重，開口的程度由 uMo.x 控制
  const mo = { value: new THREE.Vector4(0, my, .0165 * k, o.teeth ? 0 : 1) }, jaw = new Float32Array(n); for (let i = 0; i < n; i++) { const x = P[i*3], y = P[i*3+1] - my, z = P[i*3+2]; if (z < .025 * k || y > .004 * k || y < -.06 * k) continue; jaw[i] = Math.exp(-((x / (.036 * k)) ** 2)) * smooth(.003 * k, -.004 * k, y) * (1 - .55 * smooth(-.02 * k, -.055 * k, y)); }
  const aj = new THREE.BufferAttribute(jaw, 1), ap = face && new THREE.BufferAttribute(face, 3);
  return { mouth: mo, k, wear(g, hide) { const a = g.index.array, r = []; for (let f = 0; f < a.length; f += 3) if (hide[a[f]] + hide[a[f+1]] + hide[a[f+2]] < 2) r.push(a[f], a[f+1], a[f+2]); const q = new THREE.BufferGeometry(); for (const x in g.attributes) q.setAttribute(x, g.attributes[x]); q.setAttribute('aJaw', aj); if (ap) q.setAttribute('position', ap); q.setIndex(r); q.boundingSphere = g.boundingSphere; return q; } };
}
// 耳機＋麥克風：以頭部關節為原點（公尺，未乘身材比例），一次畫三副
export function makeHeadset() {
  const P = [], N = [], C = [], I = []; const put = (g, c) => { const p = g.attributes.position.array, q = g.attributes.normal.array, b = P.length / 3; P.push(...p); N.push(...q); for (let i = 0; i < p.length / 3; i++) C.push(...c); for (const i of g.index.array) I.push(i + b); };
  const R = .094, band = new THREE.TorusGeometry(R, .0075, 8, 26, Math.PI); band.scale(1, 1.18, 1.9); band.translate(0, .0, 0); put(band, [.05, .05, .055]);
  for (const s of [-1, 1]) { put(new THREE.CylinderGeometry(.037, .040, .026, 20).rotateZ(Math.PI / 2).translate(s * (R + .004), -.008, 0), [.045, .045, .05]); put(new THREE.CylinderGeometry(.026, .026, .006, 18).rotateZ(Math.PI / 2).translate(s * (R + .020), -.008, 0), [.62, .05, .07]); }
  const cv = new THREE.CatmullRomCurve3([[R + .010, -.030, .012], [R - .002, -.075, .055], [.052, -.098, .098], [.022, -.100, .116]].map(v => new THREE.Vector3(...v))); put(new THREE.TubeGeometry(cv, 18, .0032, 6), [.05, .05, .055]); put(new THREE.SphereGeometry(.0135, 12, 10).translate(.016, -.100, .118), [.03, .03, .035]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}

// 把會動的嘴巴接到人物原本的材質上
export function mouthMat(m, mo, cut) {
  const old = m.onBeforeCompile; m.onBeforeCompile = s => { old(s); s.uniforms.uMo = mo; s.uniforms.uCut = { value: cut }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aJaw; uniform vec4 uMo;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y -= aJaw * uMo.x; transformed.z -= aJaw * uMo.x * .3;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uMo; uniform float uCut;').replace('diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * cc, clo);', `diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * cc, clo);
      if (clo > .5 && vBP.y > uCut) discard;   // 原本的球衣、裁判服上半身不畫（穿的是西裝）
      if (uMo.w > .5 && vBP.z > .03 && uMo.x > .0004) { float ex = vBP.x / uMo.z, ey = (vBP.y - uMo.y) / .0042, e = ex * ex + ey * ey, op = smoothstep(.0008, .0035, uMo.x); vec3 mc = mix(vec3(.10, .025, .025), vec3(.60, .56, .51), smoothstep(-.05, .22, ey) * (1. - smoothstep(.5, .85, abs(ex))) * smoothstep(.0022, .0042, uMo.x)); diffuseColor.rgb = mix(diffuseColor.rgb, mc, (1. - smoothstep(.45, 1., e)) * op); }`); }; const kk = m.customProgramCacheKey; m.customProgramCacheKey = () => kk() + 'mo'; m.needsUpdate = true;
}
