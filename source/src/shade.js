// 柔邊人影：依每個人當下的姿勢（軀幹、頭、四肢當成膠囊），往場燈的反方向投到地板上；腳邊最黑、離得越遠越糊越淡。
// 球館有很多盞燈，所以每個人有兩道方向不同的影子，跟真的 NBA 地板一樣，人才像真的站在地上。
import * as THREE from 'three';
import { B } from './skel.js';
const J = [[B.Hips, .15], [B.Neck, .12], [B.Head, .105], [B.LUpLeg, .10], [B.LLeg, .078], [B.LFoot, .062], [B.LToe, .055], [B.RUpLeg, .10], [B.RLeg, .078], [B.RFoot, .062], [B.RToe, .055], [B.LArm, .055], [B.LForeArm, .043], [B.LHand, .05], [B.RArm, .055], [B.RForeArm, .043], [B.RHand, .05]], NJ = J.length;
// 線段：[起點, 終點]（J 的序號）
const SEG = [[0, 1], [1, 2], [3, 4], [4, 5], [5, 6], [7, 8], [8, 9], [9, 10], [11, 12], [12, 13], [14, 15], [15, 16]];
export class Shade {
  constructor(scene, max = 26) {
    this.max = max; this.data = new Float32Array(max * NJ * 4); this.tex = new THREE.DataTexture(this.data, NJ, max, THREE.RGBAFormat, THREE.FloatType); this.L = [new THREE.Vector3(-.75, 1, -1.875).normalize(), new THREE.Vector3(.54, 1, .51).normalize()]; this.n = 2; this.k = 1;
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), N = max * 2; this.id = new Float32Array(N * 2); g.setAttribute('aI', new THREE.InstancedBufferAttribute(this.id, 2).setUsage(THREE.DynamicDrawUsage));
    this.U = { uJ: { value: this.tex }, uL: { value: this.L }, uA: { value: new THREE.Vector2(.215, .19) }, uC: { value: new THREE.Color(0x170c05) } };
    const f = SEG.map(([a, b]) => `o *= 1. - cap(p, L, q[${a}], q[${b}]);`).join('\n  ');
    const m = new THREE.ShaderMaterial({ uniforms: this.U, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false,
      vertexShader: 'attribute vec2 aI; varying vec3 vP; flat varying ivec2 vI; void main(){ vec4 w = instanceMatrix * vec4(position, 1.); vP = w.xyz; vI = ivec2(aI + .5); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `precision highp float; precision highp sampler2D; uniform sampler2D uJ; uniform vec3 uL[2], uC; uniform vec2 uA; varying vec3 vP; flat varying ivec2 vI; vec4 q[${NJ}];
float cap(vec3 p, vec3 L, vec4 A, vec4 C){ vec3 ba = C.xyz - A.xyz, pa = p - A.xyz; float bb = dot(ba, ba), bl = dot(ba, L), pl = dot(pa, L), pb = dot(pa, ba), d = bb - bl * bl, s = d > 1e-6 ? clamp((pb - pl * bl) / d, 0., 1.) : 0., t = max(0., bl * s - pl); float dist = length(pa + L * t - ba * s), w = .135 * t + .012; return (1. - smoothstep(-1., 1., (dist - mix(A.w, C.w, s)) / w)) / (1. + t * t * .62 + t * .30); }
void main(){ for (int i = 0; i < ${NJ}; i++) q[i] = texelFetch(uJ, ivec2(i, vI.x), 0); vec3 L = uL[vI.y], p = vec3(vP.x, 0., vP.z); float o = 1.;
  ${f}
  float a = (1. - o) * (vI.y == 0 ? uA.x : uA.y); if (a < .004) discard; gl_FragColor = vec4(uC, a); }` });
    const o = this.mesh = new THREE.InstancedMesh(g, m, N); o.frustumCulled = false; o.position.y = .005; o.renderOrder = 1; o.count = 0; scene.add(o); this.o = new THREE.Object3D();
  }
  // 每格更新：關節位置寫進貼圖、每道影子算出剛好包住的方塊
  update(bodies) {
    const { data, L, o, id, mesh } = this; let c = 0, n = 0;
    for (const b of bodies) {
      if (c >= this.max) break; if (!(b.m0.visible || b.m1.visible) || !b.group.visible) continue; const P = b.P, k = b.c.k, r0 = c * NJ * 4; if (P[1] < .6 * k) { let up = 0; for (const j of [B.LFoot, B.RFoot]) up = Math.max(up, P[j*3+1]); if (up < .3 && P[1] > .3) continue; }   // 坐在椅子上的人不用
      for (let i = 0; i < NJ; i++) { const j = J[i][0] * 3, q = r0 + i * 4; data[q] = P[j]; data[q+1] = P[j+1] + (i === 2 ? .07 * k : 0); data[q+2] = P[j+2]; data[q+3] = J[i][1] * k; }
      for (let h = 0; h < this.n; h++) { const l = L[h], sx = -l.x / l.y, sz = -l.z / l.y, sl = Math.hypot(sx, sz), ux = sx / sl, uz = sz / sl; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
        for (let i = 0; i < NJ; i++) { const q = r0 + i * 4, y = data[q+1], x = data[q] + sx * y, z = data[q+2] + sz * y, rr = data[q+3] + .135 * y * 1.15 + .03, u = x * ux + z * uz, v = -x * uz + z * ux; a0 = Math.min(a0, u - rr); a1 = Math.max(a1, u + rr); b0 = Math.min(b0, v - rr); b1 = Math.max(b1, v + rr); }
        const u = (a0 + a1) / 2, v = (b0 + b1) / 2; o.position.set(u * ux - v * uz, 0, u * uz + v * ux); o.rotation.y = -Math.atan2(uz, ux); o.scale.set(a1 - a0, 1, b1 - b0); o.updateMatrix(); mesh.setMatrixAt(n, o.matrix); id[n*2] = c; id[n*2+1] = h; n++; }
      c++; }
    mesh.count = n; mesh.instanceMatrix.needsUpdate = true; mesh.geometry.attributes.aI.needsUpdate = true; this.tex.needsUpdate = true;
  }
}
