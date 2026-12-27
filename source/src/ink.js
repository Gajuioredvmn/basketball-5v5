// 水墨定格：灌進去那一瞬間，把人物畫成潑墨。先把人單獨畫到一張圖，再用程式「重新用毛筆畫一次」：
// 順著身體起伏的乾筆、粗細不一的輪廓線、手腳飛過的筆觸、濺開的墨點、宣紙；只在衣服和球留一點顏色
import * as THREE from 'three';
export const INK = { v: 0 };   // 角色材質用的開關（見 chars.js）
const FS = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const NOISE = `float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + vec2(1.)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + vec2(17.3, 9.1); a *= .5; } return s; }`;
// The portrait pass stores light, ink and face coverage in RGB. Treating
// them as display colours reverses the dark strokes and outlines the mask.
const READ = `bool portraitPixel(vec4 c){ return abs(c.a - .93) < .012; }
float lightAt(vec4 c){ return portraitPixel(c) ? c.r : dot(c.rgb, vec3(.32, .52, .16)); }`;
const FLOW = `uniform sampler2D tA; uniform vec2 px; varying vec2 v; ${READ}
float l(vec2 o){
  vec4 c = texture2D(tA, v + o * px);
  float value = sqrt(clamp(lightAt(c), 0., 1.));
  if (portraitPixel(c)) value = mix(value, 1. - c.g, .42*c.b);
  return c.a < .05 ? .5 : value;
}
void main(){ float a = l(vec2(-1., 1.)), b = l(vec2(0., 1.)), c = l(vec2(1., 1.)), d = l(vec2(-1., 0.)), e = l(vec2(1., 0.)), f = l(vec2(-1., -1.)), g = l(vec2(0., -1.)), h = l(vec2(1., -1.)); vec2 s = vec2(c + 2. * e + h - a - 2. * d - f, a + 2. * b + c - f - 2. * g - h); gl_FragColor = vec4(s.x * s.x, s.y * s.y, s.x * s.y, 1.); }`;
const PAINT = `uniform sampler2D tA, tF, tB; uniform vec2 px, imp, mv; uniform float asp, seed, face, exposure, res; uniform vec3 team, ballc; varying vec2 v; ${NOISE}
vec4 S(vec2 u){ return texture2D(tA, u); }
${READ}
float L(vec4 c){ return pow(clamp(lightAt(c) * exposure, 0., 1.), .46); }
float pigmentDelta(vec4 s, float k){ return portraitPixel(s) ? (k - s.g)*s.b : 0.; }
vec2 flow(vec2 u){ vec3 t = vec3(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) t += texture2D(tF, u + vec2(float(x), float(y)) * px * 7.).xyz; vec2 axis = vec2(t.x - t.y, 2.*t.z); if (dot(axis,axis) < 1e-10) return vec2(0.,1.); float a = .5 * atan(axis.y,axis.x); return vec2(-sin(a), cos(a)); }
void main(){
  vec2 p = v * vec2(asp, 1.), P = p * res; float cnt = 0.;
  // 毛邊：取樣位置抖動，墨會滲出去
  vec2 w = (vec2(vn(P * .045 + seed), vn(P * .045 + seed + 40.)) - .5) * 5. + (vec2(vn(P * .19 + seed), vn(P * .19 - seed)) - .5) * 2.6; vec2 u = v + w * px * mix(.43, .36, face);
  vec4 c = S(u); float id = max(max(S(u + px * vec2(1.6, 0.)).a, S(u - px * vec2(1.6, 0.)).a), max(S(u + px * vec2(0., 1.6)).a, S(u - px * vec2(0., 1.6)).a)); id = max(id, c.a); float a = smoothstep(.12, .3, c.a), sub = step(.5, id), cloth = sub * (1. - step(.5, abs(id - .8) * 10.)), bal = sub * (1. - step(.5, abs(id - .6) * 10.)), hoop = sub * (1. - step(.5, abs(id - .7) * 10.)), gho = a * (1. - sub);
  // 順著身體起伏的筆毛（把雜訊沿著紋理方向拉長）
  vec2 d = flow(u); float br = 0., q = 0.; for (int i = -7; i <= 7; i++) { vec2 o = P + d * float(i) * 2.6; float k = 1. - abs(float(i)) / 8.5; br += k * vn(o * .52 + seed * 3.); q += k; } br = clamp((br / q - .5) * 4.2 + .5, 0., 1.);
  float gr = vn(P * .9 + seed) * .5 + vn(P * .43) * .5, blot = fbm(P * .011 + seed);
  float l = L(c), dk = 1. - l; vec2 e1 = px * 1.5;
  // 在筆鋒的法線兩側取樣。暗面落筆，提筆掠過亮面，筆尖逐漸收窄。
  vec2 across = vec2(-d.y,d.x);
  float pressure = smoothstep(.16,.86, vn(P*.012+seed+21.)*.68 + blot*.32);
  float pr = pressure;
  float radius = mix(.65, 3.1, pressure) * mix(.8,1.15,face);
  vec2 tap = across * px * radius;
  float high = L(S(u+tap)), low = L(S(u-tap));
  float contrast = abs(high-low);
  float valley = max(0., .5*(high+low)-l);
  float edge = smoothstep(.14,.39,contrast + 2.4*valley);
  float dry = smoothstep(.13,.44,br + .35*pressure + .12);
  float line = edge * (.53 + .46*pressure) * dry;
  // 洇墨在暗面連成整塊，僅在轉折處留下筆毫的空隙。
  vec2 e2 = vec2(e1.x,-e1.y);
  vec4 n0=S(u+e1), n1=S(u-e1), n2=S(u+e2), n3=S(u-e2);
  float avg = (L(n0)+L(n1)+L(n2)+L(n3))*.25;
  dk = 1.-mix(l,avg,.53);
  float n = (br-.5)*.18;
  float tone = dk + .115*(blot-.5) + n*.19;
  float mass = .13*smoothstep(.29,.43,tone) + .17*smoothstep(.48,.54,tone)
             + .27*smoothstep(.61,.70,tone) + .40*smoothstep(.735,.79,tone);
  float dryEdge = smoothstep(.06,.22,abs(dk-avg+.5)-.28)*(1.-dry);
  mass *= 1. - .13*dryEdge;
  float mo = 0., mi = 1.; float rw = mix(.7, 5.4, smoothstep(.22, .88, pr)); for (int i = 0; i < 12; i++) { float t = float(i) * .5236; vec2 o = vec2(cos(t), sin(t)); float k = S(u + o * px * rw).a; mo = max(mo, step(.5, k)); mi = min(mi, step(.5, S(u + o * px * mix(.7, 2.7, pr)).a)); } float outl = max(mo * (1. - sub), (1. - mi) * sub * (1. - hoop)) * smoothstep(.0, .30, br + .22);
  float ink = max(mass*(1.-hoop*.52),line*(1.-hoop*.55))*sub;
  ink = max(ink,outl*(.64+.34*dry));
  // 細筆單獨取樣，濃淡隨轉折，讓瞳孔與牙齒保留紙白。
  // Keep the portrait's subpixel eyelids and highlights on texel centres.
  // Reuse the four wash taps for bounded local contrast. Ignore adjacent
  // hair, skin and fabric so they cannot leave a dark fringe on the face.
  vec4 detail = S(v);
  if (portraitPixel(detail)) {
    float k = detail.g;
    float ridge = .25*(pigmentDelta(n0,k) + pigmentDelta(n1,k)
                      + pigmentDelta(n2,k) + pigmentDelta(n3,k));
    k += clamp(.30*ridge,-.065,.065)*smoothstep(.035,.17,abs(ridge));
    float pool = (.07*(gr-.5) + .12*(blot-.5) + .09*(br-.5));
    k += pool*smoothstep(.0,.16,k)*(1.-smoothstep(.60,.96,k));
    ink = mix(ink, clamp(k,0.,1.), detail.b);
  }
  // 被灌的人：只留淡墨影子
  float gl = smoothstep(.35, .8, dk + n * .3) * .22 + .10 + .12 * smoothstep(.3, .7, blot); ink = max(ink, gho * gl * (1. - mo));
  // 往動作反方向拖出去的墨絲
  if (face < .5) {
    float tr = 0.;
    vec2 sd = normalize(mv + 1e-4), sn = vec2(-sd.y, sd.x);
    float hair = vn(vec2(dot(P, sn) * .55, dot(P, sd) * .012 + seed));
    float hz = vn(vec2(dot(P, sn) * .10, seed + 3.));
    for (int i = 1; i <= 16; i++) {
      float t = float(i) / 16.;
      vec4 s = S(v - vec2(sd.x / asp, sd.y) * t * t * length(mv));
      tr = max(tr, step(.5, s.a) * (1. - t) * smoothstep(.30, .95, 1. - L(s)));
    }
    tr *= smoothstep(.52, .74, hair) * smoothstep(.28, .62, hz);
    ink = max(ink, tr * .80 * (1. - sub));
  }
  // 背後的大筆觸、暈染、濺墨；人物旁邊留一圈白，才看得清楚
  vec4 B = texture2D(tB, v + (w * px) * .4); float halo = 0.; for (int i = 0; i < 12; i++) { float t = float(i) * .5236 + .2; vec2 o = vec2(cos(t), sin(t)); halo = max(halo, step(.5, S(u + o * px * mix(5., 15., vn(P * .02 + seed + 9.))).a)); } float bg = (1. - B.r) * mix(1., .10, halo) * (1. - sub) * (1. - gho * .6); float fg = 1. - B.g;
  vec3 paper = vec3(.978, .966, .925) + (vn(P * vec2(.04, 1.1)) - .5) * .016 + (vn(P * vec2(1.3, .06)) - .5) * .014 + (gr - .5) * .03; vec2 z = v - .5; paper *= 1. - dot(z, z) * .075;
  vec3 col = paper; // 顏色：衣服染一層隊色（像水彩，邊緣濃）、球染朱砂
  float wash = clamp(.24 + (blot-.5)*.55 + n*.27, .04, .51); vec3 tc = mix(vec3(1.), team, wash); col *= mix(vec3(1.), tc, cloth * smoothstep(.10, .75, dk + .30)); float cmx = max(c.r, max(c.g, c.b)), sat = (cmx - min(c.r, min(c.g, c.b))) / max(cmx, 1e-3); col *= mix(vec3(1.), mix(vec3(1.), ballc, clamp(.80 + n * .4, 0., 1.)), max(bal, hoop * step(.45, sat)));
  vec3 K = vec3(.055, .052, .060); col = mix(col, col * K * 1.1 + K * .5, bg * .77); col = mix(col, K, ink); col = mix(col, K, fg * .80);
  float dd = length((v - imp) * vec2(asp, 1.)), at = clamp(dd * .62 + (fbm(p * 5. + seed) - .5) * .55 + (vn(P * .2) - .5) * .06, 0., 1.); gl_FragColor = vec4(col, at); }`;
const SHOW = `uniform sampler2D t; uniform float prog, mode, inv, zoom; uniform vec2 ct; varying vec2 v; void main(){ vec2 u = ct + (v - ct) / zoom; vec4 c = texture2D(t, u); float k = mode < .5 ? smoothstep(c.a - .03, c.a + .05, prog * 1.12) : 1. - smoothstep(c.a - .03, c.a + .05, prog * 1.12); float rim = mode < .5 ? 0. : smoothstep(.0, .5, k) * (1. - smoothstep(.5, 1., k)); vec3 o = mix(c.rgb, vec3(.05), rim * .8); o = mix(o, vec3(1.) - o * vec3(.98, 1., 1.02), inv); gl_FragColor = vec4(o, k); }`;
const MARK = { v: 'attribute vec2 uv2_; attribute vec2 ch; varying vec2 u; varying vec2 c; void main(){ u = uv; c = ch; gl_Position = vec4(position.xy, 0., 1.); }', f: 'uniform sampler2D t; varying vec2 u; varying vec2 c; void main(){ float k = (1. - texture2D(t, u).r) * c.y; gl_FragColor = c.x < .5 ? vec4(1. - k, 1., 1., 1.) : vec4(1., 1. - k, 1., 1.); }' };
// 圖集裡每一塊的位置（v 由上往下）
const Y = y => y / 1024, BOX = { ring: [0, 0, .5, .5], wash: [.5, 0, 1, .5], s0: [0, Y(513), 1, Y(607)], s1: [0, Y(609), 1, Y(703)], s2: [0, Y(705), 1, Y(799)], d0: [0, Y(801), .25, 1], d1: [.25, Y(801), .5, 1], d2: [.5, Y(801), .75, 1], d3: [.75, Y(801), 1, 1] };
export class Ink {
  constructor(renderer, scene, img) {
    this.r = renderer; this.scene = scene; const t = this.tex = new THREE.Texture(img); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true;
    const M = (f, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: FS, fragmentShader: f, depthTest: false, depthWrite: false }), V = (x = 0, y = 0) => ({ value: new THREE.Vector2(x, y) }), N = (x = 0) => ({ value: x });
    this.flow = M(FLOW, { tA: N(null), px: V() }); this.paint = M(PAINT, { tA: N(null), tF: N(null), tB: N(null), px: V(), imp: V(), mv: V(), asp: N(1), seed: N(0), face: N(0), exposure: N(1), res: N(1), team: { value: new THREE.Color() }, ballc: { value: new THREE.Color() } }); this.show = M(SHOW, { t: N(null), prog: N(0), mode: N(0), inv: N(0), zoom: N(1), ct: V(.5, .5) }); this.show.transparent = true;
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.q); this.cam = new THREE.Camera();
    const g = this.mg = new THREE.BufferGeometry(), n = this.mx = 1400; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('ch', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(n * 3), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.mm = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { t: { value: t } }, vertexShader: MARK.v.replace('attribute vec2 uv2_; ', ''), fragmentShader: MARK.f, depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendEquation: THREE.AddEquation })); this.mm.frustumCulled = false; this.ms = new THREE.Scene(); this.ms.add(this.mm); this.rt = null; this.cur = 0; this.nv = this.ni = 0;
  }
  size() {
    const z = this.r.getDrawingBufferSize(new THREE.Vector2()), k = Math.min(Math.max(1, Math.min(1.5, 1440/z.x)), 2304/z.x, Math.sqrt(2100000/(z.x*z.y))), w = Math.max(64, Math.round(z.x * k)), h = Math.max(36, Math.round(z.y * k)); if (this.rt && this.rt.w === w && this.rt.h === h) return this.rt; if (this.rt) for (const t of [this.rt.a, this.rt.f, this.rt.b, ...this.rt.c]) t.dispose();
    const L = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }; return this.rt = { w, h, a: new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: w*h > 1400000 ? 2 : 4, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }), f: new THREE.WebGLRenderTarget(w >> 1, h >> 1, { ...L, type: THREE.HalfFloatType }), b: new THREE.WebGLRenderTarget(w, h, L), c: [0, 1].map(() => new THREE.WebGLRenderTarget(w, h, L)) };
  }
  pass(mat, target) { this.q.material = mat; this.r.setRenderTarget(target); this.r.render(this.sc, this.cam); }
  // ---- 筆觸 ----
  clear() { this.nv = this.ni = 0; }
  vert(x, y, u, w, c, k) { const g = this.mg.attributes, i = this.nv++; g.position.array[i*3] = x / this.asp * 2 - 1; g.position.array[i*3+1] = y * 2 - 1; g.position.array[i*3+2] = 0; g.uv.array[i*2] = u; g.uv.array[i*2+1] = w; g.ch.array[i*2] = c; g.ch.array[i*2+1] = k; return i; }
  tri(a, b, c) { const I = this.mg.index.array; I[this.ni++] = a; I[this.ni++] = b; I[this.ni++] = c; }
  // 蓋一塊：中心、寬、高（以畫面高為 1）、轉角、圖案、前景或背景、濃度
  stamp(k, x, y, w, h, rot, c = 0, a = 1, flip = false) { if (this.nv + 4 > this.mx) return; const b = BOX[k], cs = Math.cos(rot), sn = Math.sin(rot), V = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].map(([p, q]) => this.vert(x + cs * p * w - sn * q * h, y + sn * p * w + cs * q * h, b[0] + (b[2] - b[0]) * (flip ? .5 - p : p + .5), b[1] + (b[3] - b[1]) * (q + .5), c, a)); this.tri(V[0], V[1], V[2]); this.tri(V[0], V[2], V[3]); }
  // 沿著路徑畫一筆：P＝[[x,y],…]（新→舊），wd(u) 筆寬
  ribbon(k, P, wd, c = 0, a = 1, u1 = 1) {
    if (P.length < 3) return; const b = BOX[k], n = 34, len = [0]; for (let i = 1; i < P.length; i++) len.push(len[i-1] + Math.hypot(P[i][0] - P[i-1][0], P[i][1] - P[i-1][1])); const T = len[len.length - 1]; if (T < .04 || this.nv + n * 2 + 2 > this.mx) return; const at = s => { let i = 1; while (i < len.length - 1 && len[i] < s) i++; const t = (s - len[i-1]) / Math.max(1e-6, len[i] - len[i-1]), p0 = P[Math.max(0, i - 2)], p1 = P[i-1], p2 = P[i], p3 = P[Math.min(P.length - 1, i + 1)]; return [0, 1].map(j => .5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t * t * t)); };
    let pa = -1, pb = -1; for (let i = 0; i <= n; i++) { const u = i / n, q = at(u * T), e = Math.max(.02, 1.5 / n) * T, q0 = at(Math.max(0, u * T - e)), q1 = at(Math.min(T, u * T + e)); let dx = q1[0] - q0[0], dy = q1[1] - q0[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; const w = wd(u) * .5, x = this.vert(q[0] - dy * w, q[1] + dx * w, b[0] + (b[2] - b[0]) * u * u1, b[3], c, a), y = this.vert(q[0] + dy * w, q[1] - dx * w, b[0] + (b[2] - b[0]) * u * u1, b[1], c, a); if (i) { this.tri(pa, pb, x); this.tri(x, pb, y); } pa = x; pb = y; }
  }
  // ---- 畫一張 ---- o：{ lights, asp, imp:[x,y], mv:[x,y], team, ball, face, seed, exposure, marks(ink) }
  shot(camera, o) {
    const r = this.r, R = this.size(), sc = this.scene, bg = sc.background, ac = r.autoClear, au = r.shadowMap.autoUpdate, lm = camera.layers.mask, cc = r.getClearColor(new THREE.Color()).clone(), ca = r.getClearAlpha(); this.asp = R.w / R.h; this.cur ^= 1; const out = R.c[this.cur];
    sc.background = null; r.shadowMap.autoUpdate = false; r.autoClear = true; r.setClearColor(0x000000, 0); camera.layers.set(5); const back = o.light(true); r.setRenderTarget(R.a); r.render(sc, camera); o.light(false, back); camera.layers.mask = lm;
    this.flow.uniforms.tA.value = R.a.texture; this.flow.uniforms.px.value.set(2.2 / R.w, 2.2 / R.h); this.pass(this.flow, R.f);
    this.clear(); o.marks(this); const g = this.mg; g.setDrawRange(0, this.ni); for (const k of ['position', 'uv', 'ch']) g.attributes[k].needsUpdate = true; g.index.needsUpdate = true; r.setClearColor(0xffffff, 1); r.setRenderTarget(R.b); r.render(this.ms, this.cam);
    const u = this.paint.uniforms; u.tA.value = R.a.texture; u.tF.value = R.f.texture; u.tB.value = R.b.texture; const rs = 540 / (o.fine || 1); u.px.value.set(1 / R.w * R.h / rs, 1 / rs); u.asp.value = this.asp; u.res.value = rs; u.imp.value.set(o.imp[0] / this.asp, o.imp[1]); u.mv.value.set(o.mv[0], o.mv[1]); u.seed.value = o.seed; u.face.value = o.face || 0; u.exposure.value = o.exposure || 1; u.team.value.set(o.team).convertLinearToSRGB(); u.ballc.value.set(o.ball || 0xe2502a).convertLinearToSRGB(); this.pass(this.paint, out);
    r.setRenderTarget(null); r.setClearColor(cc, ca); r.shadowMap.autoUpdate = au; r.autoClear = ac; sc.background = bg; return this.cur;
  }
  // 把畫好的那張蓋到畫面上：mode 0 墨往外潑開、1 墨退掉露出彩色；prog 0→1
  draw(i, prog, mode, zoom = 1, inv = 0, cx = .5, cy = .5) { const u = this.show.uniforms, r = this.r, ac = r.autoClear; u.t.value = this.rt.c[i].texture; u.prog.value = prog; u.mode.value = mode; u.zoom.value = zoom; u.inv.value = inv; u.ct.value.set(cx, cy); r.autoClear = false; this.pass(this.show, null); r.autoClear = ac; }
}
