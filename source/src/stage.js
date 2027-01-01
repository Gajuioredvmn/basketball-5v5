// 球館：楓木地板（線條用數學算、倒影）、籃架、看台觀眾、LED 看板、燈光、大螢幕
import { join } from './join.js';
import * as THREE from 'three';
import { Net } from './net.js'; import { Shade } from './shade.js';
import { HX, HZ, RIM_H, RIM_R, RIM_MID, RIM_TUBE, BASKET_X, BOARD_X, BOARD_BOTTOM, BOARD_W, BOARD_H, THREE_R, THREE_SIDE, KEY_HALF, FT_X, CIRCLE_R, RA_R, BALL_R } from './const.js';
import CROWD from './crowd.json';
import {CrowdResponse, standingPose} from './crowd-response.js';
export const STAGE_FILES = ['st_maple.webp', 'st_crowd.webp'];
const F = n => Number(n).toFixed(4), hyp = Math.hypot, rnd0 = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const canvasTex = (w, h, draw, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.g = g; return t; };
const FONT = '"Arial Black","Helvetica Neue",Impact,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';

// ---------- 地板 ----------
const FXX = 17.6, FZZ = 10.7;
function floorDecals() { // 中圈標誌、底線與邊線外的字；A 色版＝不透明度
  return canvasTex(2048, 2048, (g, W, H) => { g.clearRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle';
    // 中央：港都籃球徽章（自製圖樣）
    g.save(); g.translate(512, 512); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineWidth = 16; g.beginPath(); g.arc(0, 0, 470, 0, 7); g.stroke(); g.lineWidth = 8; g.beginPath(); g.arc(0, 0, 330, 0, 7); g.stroke();
    g.save(); g.beginPath(); g.arc(0, 0, 322, 0, 7); g.clip(); g.fillStyle = 'rgba(255,255,255,.94)'; g.beginPath(); g.moveTo(-340, 150); g.lineTo(-150, -120); g.lineTo(-60, 0); g.lineTo(60, -210); g.lineTo(340, 170); g.lineTo(340, 340); g.lineTo(-340, 340); g.fill(); g.globalCompositeOperation = 'destination-out'; g.lineWidth = 18; g.strokeStyle = '#000'; for (const y of [215, 262]) { g.beginPath(); for (let x = -340; x <= 340; x += 10) g.lineTo(x, y + Math.sin(x / 34 + y) * 13); g.stroke(); } g.restore();
    g.beginPath(); g.arc(150, -205, 62, 0, 7); g.fill(); const T = 'FORMOSA HOOPS · TAIWAN · '; g.font = `900 92px ${FONT}`; const n = T.length; for (let i = 0; i < n; i++) { g.save(); g.rotate(i / n * Math.PI * 2 - Math.PI * .47); g.translate(0, -400); g.fillText(T[i], 0, 0); g.restore(); } g.restore();
    // 邊線外大字
    g.fillStyle = '#fff'; g.font = `900 168px ${FONT}`; g.save(); g.translate(1024, 1152); g.scale(1.25, 1); g.fillText('FORMOSA  BASKETBALL', 0, 8); g.restore();
    g.font = `900 176px ${FONT}`; g.save(); g.translate(512, 1408); g.scale(1.2, 1); g.fillText('HOME COURT', 0, 8, 780); g.restore(); g.save(); g.translate(1536, 1408); g.scale(1.2, 1); g.fillText('DEFENSE', 0, 8, 780); g.restore(); }, false); }
function buildFloor(scene, tex, U) {
  const maple = new THREE.Texture(tex); maple.wrapS = maple.wrapT = THREE.RepeatWrapping; maple.anisotropy = 8; maple.colorSpace = THREE.NoColorSpace; maple.needsUpdate = true; const dec = floorDecals(); dec.generateMipmaps = true;
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .34, metalness: 0, envMapIntensity: 0 }); Object.assign(U, { uMaple: { value: maple }, uDecal: { value: dec }, uKey: { value: new THREE.Color() }, uApron: { value: new THREE.Color() }, uRefl: { value: null }, uMirrorZ: { value: null }, uClip: {value:new THREE.Vector2()}, uReflM: { value: new THREE.Matrix4() }, uReflK: { value: 1 }, uReflPx: { value: new THREE.Vector2(1 / 512, 1 / 256) } });
  const xEnd = BASKET_X - Math.sqrt(THREE_R ** 2 - THREE_SIDE ** 2), hw = .0254;
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec4 vR; uniform mat4 uReflM;').replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz; vR = uReflM * vec4(vW, 1.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW; varying vec4 vR; uniform sampler2D uMaple, uDecal, uRefl, uMirrorZ; uniform vec2 uClip; uniform vec3 uKey, uApron; uniform float uReflK; uniform vec2 uReflPx; float gRough;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ln(float v, float w, float fw){ return smoothstep(w + fw, max(0., w - fw), abs(v)) * min(1., w * 2.2 / fw); }
vec3 wood(vec2 p, vec2 dx, vec2 dy, float px){
  const float SW = .0572; float r = floor(p.y / SW), q = h21(vec2(r, 7.)), L = 1.2 + q * 1.1, x = p.x / L + q * 17., b = floor(x), id = h21(vec2(b, r)), id2 = h21(vec2(r + 3., b * 1.7));
  vec2 uv = vec2(p.x + id * 9.7, p.y - r * SW + floor(id2 * 26.) * SW) / 1.6; vec3 t = textureGrad(uMaple, uv, dx / 1.6, dy / 1.6).rgb - .5; float k = smoothstep(2.4, .7, px / SW * .5 + .4);
  float tone = (id - .5) * .20 * k; vec3 c = vec3(.560, .318, .132) * (1. + tone + t.g * 1.25) + vec3(.026, .010, -.008) * (id2 - .5) * k + t * vec3(.04, .035, .02);
  float gy = abs(fract(p.y / SW + .5) - .5) * SW, gx = abs(fract(x + .5) - .5) * L; float g = max(smoothstep(.0011 + px, .0, gy) * .36, smoothstep(.0011 + px, 0., gx) * .42) * clamp(.0036 / px, 0., 1.); return c * (1. - g); }
float sdSeg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }`)
      .replace('#include <map_fragment>', `
  vec2 P = vW.xz, dx_ = dFdx(P), dy_ = dFdy(P); float px = max(length(dx_), length(dy_)); vec3 col = wood(P, dx_, dy_, min(length(dx_), length(dy_)) + px * .35); vec3 grain = col / vec3(.560, .318, .132);
  vec2 q = abs(P); vec2 bk = q - vec2(${F(BASKET_X)}, 0.); float rb = length(bk), rf = length(q - vec2(${F(FT_X)}, 0.)), rc = length(q);
  float inX = step(q.x, ${F(HX)}), inZ = step(q.y, ${F(HZ)}); float d = 1e3;
  vec2 e = q - vec2(${F(HX + hw)}, ${F(HZ + hw)}); float bd = max(e.x, e.y); d = min(d, max(abs(bd) - ${F(hw)}, 0.) + (max(e.x, e.y) > .2 ? 1. : 0.));      // 邊線、底線
  d = min(d, max(q.x - ${F(hw)}, q.y - ${F(HZ)}));                                                              // 中線
  d = min(d, abs(rc - ${F(CIRCLE_R)}) - ${F(hw)});
  float key = max(max(${F(FT_X)} - q.x, q.x - ${F(HX)}), q.y - ${F(KEY_HALF)}); d = min(d, max(abs(key + ${F(hw)}) - ${F(hw)}, q.x - ${F(HX)}));                 // 禁區
  float ang = atan(q.y, q.x - ${F(FT_X)}), fc = abs(rf - ${F(CIRCLE_R)}) - ${F(hw)}, dl = 0.; if (q.x < ${F(FT_X)}) d = min(d, fc); else { float dv = ang * ${F(CIRCLE_R)} / .787, df = abs(fract(dv) - .5) * .787, f2 = px * .8 + 1e-4; dl = (1. - smoothstep(-f2, f2, fc)) * smoothstep(-f2, f2, df - .197); }    // 罰球圈
  if (q.x < ${F(xEnd)}) d = min(d, abs(rb - ${F(THREE_R - hw)}) - ${F(hw)}); else d = min(d, max(abs(q.y - ${F(THREE_SIDE - hw)}) - ${F(hw)}, q.x - ${F(HX)}));     // 三分線
  if (q.x < ${F(BASKET_X)}) d = min(d, abs(rb - ${F(RA_R + hw)}) - ${F(hw)}); else d = min(d, max(abs(q.y - ${F(RA_R + hw)}) - ${F(hw)}, q.x - ${F(BOARD_X)}));      // 合理衝撞區
  vec2 lm = vec2(${F(HX)} - q.x, q.y - ${F(KEY_HALF)}); d = min(d, max(abs(lm.x - 2.286) - .1525, abs(lm.y - .1015) - .1015)); for (int i = 0; i < 3; i++) { float u = i == 0 ? 3.379 : i == 1 ? 4.293 : 5.207; d = min(d, max(abs(lm.x - u) - ${F(hw)}, abs(lm.y - .076) - .076)); }
  d = min(d, max(abs(q.x - ${F(HX - 8.534)}) - ${F(hw)}, abs(q.y - ${F(HZ)}) - .46));                            // 教練區界線
  float fw = fwidth(d) * .8 + 1e-4, line = max((1. - smoothstep(-fw, fw, d)) * min(1., .05 / fw + .25), dl);
  float kf = fwidth(key) + 1e-4, keyA = 1. - smoothstep(-kf, kf, key), out1 = smoothstep(0., .004 + px, bd + ${F(hw)});
  float cf = fwidth(rc) + 1e-4, cenA = 1. - smoothstep(-cf, cf, rc - ${F(CIRCLE_R)}); float stain = 1. - smoothstep(-.01, .01, max(rb - ${F(THREE_R)}, q.y - ${F(THREE_SIDE)})) ; stain *= step(${F(xEnd - 5)}, q.x);
  col *= mix(1., .93, stain * (1. - out1)); vec3 pk = uKey * (.86 + .14 * grain.g), ap = uApron * (.86 + .14 * grain.g); col = mix(col, pk, keyA * .93); col = mix(col, pk, cenA * .93); col = mix(col, ap, out1 * .95);
  // 標誌與字
  vec2 lg = P / 3.5 + .5; float a = 0.; if (rc < 1.8) a = textureGrad(uDecal, vec2(lg.x, 1. - lg.y) * .5 + vec2(0., .5), dx_ / 7., -dy_ / 7. * vec2(1., 1.)).a * .0; 
  if (rc < 1.75) { vec2 u = vec2(P.x, P.y) / 3.42 + .5; a = textureGrad(uDecal, vec2(u.x * .5, 1. - u.y * .5), vec2(dx_.x, -dx_.y) / 6.84 * .6, vec2(dy_.x, -dy_.y) / 6.84 * .45).a * .92; }
  vec2 sg = vec2(P.x / 11. + .5, (abs(P.y) - ${F(HZ + .32)}) / 1.15); if (sg.x > 0. && sg.x < 1. && sg.y > 0. && sg.y < 1. && P.y > 0.) { vec2 u = vec2(sg.x, .5 - sg.y * .125); a = max(a, textureGrad(uDecal, u, vec2(dx_.x / 11., -dx_.y / 9.2), vec2(dy_.x / 11., -dy_.y / 9.2)).a); }
  float sx = sign(P.x); vec2 bg = vec2(-P.y * sx / 7.2 + .5, (q.x - ${F(HX + .42)}) / 1.5); if (bg.x > 0. && bg.x < 1. && bg.y > 0. && bg.y < 1.) { vec2 u = vec2((bg.x + (sx > 0. ? 0. : 1.)) * .5, .25 + .125 - bg.y * .125); a = max(a, textureGrad(uDecal, u, vec2(-dx_.y * sx / 14.4, -dx_.x * sx / 12.), vec2(-dy_.y * sx / 14.4, -dy_.x * sx / 12.)).a); }
  col = mix(col, vec3(.72), a); col = mix(col, vec3(.74, .735, .72), line); float paint = max(max(keyA, cenA), out1); gRough = mix(.30, .26, paint) + grain.g * .03; diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gRough, .1, 1.);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  // Directional arena lights are effectively point-sized in the BRDF.
  // Compress only their specular peaks, preserving the painted lines,
  // wood grain, player reflections and the colour of the light.
  vec3 glint = reflectedLight.directSpecular;
  float peak = max(max(glint.r, glint.g), glint.b);
  reflectedLight.directSpecular = glint / (1. + 7.5 * peak);`)
      .replace('#include <opaque_fragment>', `if(uReflK>0. && vR.w>0.){
    vec2 uv=vR.xy/vR.w;
    float cosEye=clamp(dot(normalize(vViewPosition),normalize(vNormal)),0.,1.);
    // The mirrored ray passes through the varnish before reaching a player.
    // Convert its excess view depth back to height in metres. Shoe soles
    // retain sharp edges while raised limbs have a broader reflection.
    float raw=texture2D(uMirrorZ,uv).x;
    float z=(uClip.x*uClip.y)/max(.0001,uClip.y-raw*(uClip.y-uClip.x));
    float gap=max(0.,z-vR.w)*cosEye*length(vViewPosition)/vR.w;
    float spread=smoothstep(.012,1.65,gap);
    float polish=1.-smoothstep(.296,.343,gRough);
    float lod=mix(.10,1.65,spread)-.15*polish;
    vec2 blur=uReflPx*mix(vec2(.58,.85),vec2(1.9,4.8),spread)*(1.-.13*polish);
    vec2 along=vec2(0.,blur.y),across=vec2(blur.x,0.);
    vec3 mirror=textureLod(uRefl,uv,lod).rgb*.42;
    mirror+=.18*(textureLod(uRefl,uv+along,lod+.46).rgb+textureLod(uRefl,uv-along,lod+.46).rgb);
    mirror+=.11*(textureLod(uRefl,uv+across,lod+.30).rgb+textureLod(uRefl,uv-across,lod+.30).rgb);
    float edge=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
    float fresnel=.117+.58*pow(1.-cosEye,3.4);
    float sheen=fresnel*(1.+.15*polish)*(1.-.22*spread)*smoothstep(0.,.012,edge);
    // White court paint remains readable even at a glancing angle.
    sheen*=1.-.54*smoothstep(.48,.695,diffuseColor.g);
    outgoingLight=outgoingLight*(1.-.69*sheen)+mirror*sheen*1.27;
  }
#include <opaque_fragment>`); };
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(FXX * 2, FZZ * 2).rotateX(-Math.PI / 2), m); fl.receiveShadow = true; scene.add(fl);
  const dark = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: .85, envMapIntensity: .3 }); for (const [w, d, x, z] of [[90, 14, 0, FZZ + 7], [90, 14, 0, -FZZ - 7], [14, FZZ * 2, FXX + 7, 0], [14, FZZ * 2, -FXX - 7, 0]]) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), dark); o.position.set(x, -.004, z); o.receiveShadow = true; scene.add(o); }
  return fl;
}

// ---------- 看台：圓角矩形的碗狀看台 ----------
const X0 = 19.0, Z0 = 11.6, RC = 4.6, DR = .84, DY = .39, Y0 = .32;
function bowl(off, n) { // 圓角矩形路徑取樣：回傳 [x, z, 法線x, 法線z, 沿路長度]
  const hx = X0 + off, hz = Z0 + off, r = RC + off, sx = hx - r, sz = hz - r, P = [], Ls = [2 * sx, Math.PI / 2 * r, 2 * sz, Math.PI / 2 * r, 2 * sx, Math.PI / 2 * r, 2 * sz, Math.PI / 2 * r], tot = Ls.reduce((a, b) => a + b);
  return { tot, at(l) { l = ((l % tot) + tot) % tot; let i = 0; while (l > Ls[i]) { l -= Ls[i]; i++; } const q = i >> 1, st = [[-sx, -hz], [hx, -sz], [sx, hz], [-hx, sz]][q], dr = [[1, 0], [0, 1], [-1, 0], [0, -1]][q]; if (!(i & 1)) return [st[0] + dr[0] * l, st[1] + dr[1] * l, [0, -1, 0, 1][q], [1, 0, -1, 0][q], i, l / Ls[i]]; const c = [[sx, -sz], [sx, sz], [-sx, sz], [-sx, -sz]][q], a0 = [-Math.PI / 2, 0, Math.PI / 2, Math.PI][q], a = a0 + l / r; return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, -Math.cos(a), -Math.sin(a), i, l / Ls[i]]; } };
}
const aisle = (x, z, seg, t) => seg & 1 ? Math.abs(t - .5) < .055 : seg === 0 || seg === 4 ? [0, 9.2].some(a => Math.abs(Math.abs(x) - a) < .62) : Math.abs(z) < .62;
function buildStands(scene, U, tex, Q) {
  const R = 20, seg = 132, pos = [], col = [], idx = [], add = (p, c) => { pos.push(...p); col.push(...c); return pos.length / 3 - 1; }; // 階梯
  for (let r = 0; r < R; r++) { const a = bowl(r * DR - .52), b = bowl((r + 1) * DR - .52), y = Y0 + r * DY, yb = r ? y - DY : 0; let last = null; for (let i = 0; i <= seg; i++) { const u = i / seg, p = a.at(u * a.tot * .999999), q = b.at(u * b.tot * .999999), c = r ? .055 : .05, v = [add([p[0], yb, p[1]], [c * .6, c * .62, c * .7]), add([p[0], y, p[1]], [c, c, c * 1.1]), add([p[0], y, p[1]], [c * 1.5, c * 1.5, c * 1.6]), add([q[0], y, q[1]], [c * .8, c * .8, c * .9])]; if (last) idx.push(last[0], v[0], v[1], last[0], v[1], last[1], last[2], v[2], v[3], last[2], v[3], last[3]); last = v; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); const steps = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); scene.add(steps);
  // 座位與觀眾
  const rnd = rnd0(11), seats = [], ppl = []; for (let r = 0; r < R; r++) { const b = bowl(r * DR), n = Math.floor(b.tot / .53); for (let i = 0; i < n; i++) { const p = b.at((i + .5) / n * b.tot); if (aisle(p[0], p[1], p[4], p[5])) continue; const y = Y0 + r * DY; seats.push([p[0], y, p[1], p[2], p[3], r]); if (rnd() < (r < 4 ? .985 : .965 - r * .006)) ppl.push([p[0] + (rnd() - .5) * .06, y, p[1], p[2], p[3], r, rnd()]); } }
  seats.sort((a, b) => a[2] - b[2]); U.farSeats = seats.findIndex(q => q[2] > 10.5); const sg = new THREE.PlaneGeometry(.47, .52).translate(0, .62, -.16), sm = new THREE.MeshBasicMaterial({ color: 0xffffff }), SI = new THREE.InstancedMesh(sg, sm, seats.length), o = new THREE.Object3D(), c = new THREE.Color(); U.seats = { mesh: SI, list: seats }; seats.forEach((s, i) => { o.position.set(s[0], s[1], s[2]); o.rotation.set(0, Math.atan2(s[3], s[4]), 0); o.updateMatrix(); SI.setMatrixAt(i, o.matrix); SI.setColorAt(i, c.setScalar(.1)); }); SI.frustumCulled = false; scene.add(SI);
  ppl.sort((a, b) => a[2] - b[2]); U.farPpl = ppl.findIndex(q => q[2] > 10.5); const t = new THREE.Texture(tex); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = false; t.needsUpdate = true; const n = ppl.length, qg = new THREE.InstancedBufferGeometry(); qg.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); qg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2)); qg.setIndex([0, 1, 2, 0, 2, 3]);
  const A = new Float32Array(n * 4), B = new Float32Array(n * 4), Cc = new Float32Array(n * 4), cell = k => [k[0] / 2048, k[1] / 1024, k[2] / 2048, k[3] / 1024], CA = [], CB = []; CROWD.sit.forEach(k => CA.push(cell(k))); CROWD.up.forEach(k => CB.push(cell(k))); const UA = new Float32Array(n * 4), UB = new Float32Array(n * 4); let ia = 0;
  // The light bank is aimed at the hardwood. Let it reach the lower
  // seats but fall away in the upper tiers. Work once per seat, without
  // reducing crowd resolution or changing the team's own uniform.
  const spill = row => .98 - .56*THREE.MathUtils.smoothstep(row,2,18);
  ppl.forEach((p, i) => { const r = p[5]; A.set([p[0], p[1], p[2], Math.atan2(p[3], p[4])], i * 4); const sc = 1.0 + rnd() * .12, flip = rnd() < .5 ? -1 : 1, lt = spill(r) * (r < 1 ? .92 : r < 4 ? .78 : .66 - r * .016) * (.82 + rnd() * .3); ia = (ia + 2 + Math.floor(rnd() * (CA.length - 5))) % CA.length;
    // Keep the original stand generator's sequence for subsequent seats.
    const variant=rnd();
    // More fans of each team sit behind its bench. Keep neutral spectators
    // between them and use the sign of the scale for the original flip.
    const behind=p[2]<0 && Math.abs(p[0])<12;
    const affinity=variant<.26 ? 0 : (variant<(behind ? .84 : .67) ? 1 : -1)*(p[0]<0 ? 1 : -1);
    B.set([p[6],flip*sc,affinity,lt],i*4);
    const ib=(ia===17 && variant<.5) ? 12 : (ia===19 && variant<.5) ? 16 : standingPose[ia];
    UA.set(CA[ia],i*4);
    if(ib>=0)UB.set(CB[ib],i*4);
  });
  qg.setAttribute('aP', new THREE.InstancedBufferAttribute(A, 4)); qg.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4)); qg.setAttribute('aUA', new THREE.InstancedBufferAttribute(UA, 4)); qg.setAttribute('aUB', new THREE.InstancedBufferAttribute(UB, 4)); qg.instanceCount = n;
  U.crowdTint = new THREE.Color(1, .97, .93);
  const cm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, /* 有一半的人左右翻面，只畫正面就會整個不見 */ uniforms: { map: { value: t }, uT: U.uT, uCheer: U.uCheer, uResponse: U.response, uBlur: U.uBlur, uTint: { value: U.crowdTint } }, vertexShader: `
    attribute vec4 aP, aB, aUA, aUB;
    uniform float uT, uCheer;
    uniform vec4 uResponse;
    varying vec2 vU;
    varying float vL;
    void main(){
      float c=cos(aP.w),d=sin(aP.w),ph=aB.x*40.;
      float breath=uResponse.x, pulse=0., slump=0.;
      float cheer=uCheer*(1.-.78*breath);
      // A common reaction starts under the scoring rim. Rows farther back
      // and spectators at the opposite end take longer to notice.
      float offsetX=${F(BASKET_X)}*sign(uResponse.z)-aP.x;
      if(uResponse.w!=0.){
        float delay=.045+.009*abs(offsetX)+.028*aP.y+.115*aB.x;
        float age=uResponse.y-delay;
        float fan=aB.z*sign(1.5-abs(uResponse.z));
        float recoil=smoothstep(0.,.12,age)*(1.-smoothstep(.17,.58,age));
        if(uResponse.w>0.){
          float rise=smoothstep(0.,.24,age);
          float wave=rise*(1.-smoothstep(1.05+.18*aB.x,2.0,age));
          // Delay the ordinary global cheer too, or distant rows would
          // already be standing before the local reaction arrives.
          cheer=max(cheer*(.16+.84*rise),wave*uResponse.w);
          // The opposite section sits back instead of joining the scorer.
          float rival=max(0.,-fan);
          cheer*=1.-.88*rival*(1.-smoothstep(2.6,4.25,uResponse.y));
          slump=rival*recoil;
          pulse=wave*(1.-rival)*(1.-smoothstep(.24,.58,age));
        }else{
          slump=recoil*(.65+.35*fan);
          cheer*=1.-.75*slump;
        }
      }
      float energy=cheer-aB.x*.88-min(.12,aP.y*.013);
      float s=step(.079,energy)*step(.01,aUB.w), ready=smoothstep(-.05,.19,energy);
      vec4 r=mix(aUA,aUB,s);
      float w=mix(${F(128/158)},${F(170/168)},s),h=mix(${F(208/158)},${F(304/168)},s);
      float lift=mix(1.+min(.095,.16*ready),.73+.27*ready,s);
      vec3 q=vec3(position.x*w*aB.y,position.y*h*abs(aB.y)*lift,.02);
      float swing=mix(.018*sin(uT*(.6+aB.x)+ph),.05*sin(uT*3.4+ph),s);
      // Keep feet planted while seated. Turn the upper body toward the
      // shot, take a breath, then either rise or rock back into the seat.
      float follow=clamp((offsetX*c+aP.z*d)*.085,-1.,1.);
      float lean=breath*(1.-s);
      q.x+=position.y*(swing*(1.-.66*lean)+follow*(.072*lean-.047*slump));
      q.z+=position.y*(.105*lean-.084*slump);
      q.y+=position.y*(.058*lean-.089*slump)
          +s*(abs(sin(uT*(6.+aB.x*2.5)+ph))*.105+.074*pulse)-.02;
      vec3 p=vec3(c*q.x+d*q.z,q.y,-d*q.x+c*q.z)+aP.xyz;
      vU=r.xy+uv*r.zw;
      vL=aB.w*(.72+.28*position.y)*(1.+.11*ready+.13*pulse);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 uTint; uniform float uBlur; varying vec2 vU; varying float vL; void main(){ vec4 t = texture2D(map, vU, uBlur); if (t.a < .42) discard; gl_FragColor = vec4(t.rgb * uTint * vL, 1.); #include <tonemapping_fragment>\n #include <colorspace_fragment>\n }`.replace('1.); #include', '1.);\n #include') });
  const crowd = new THREE.Mesh(qg, cm); crowd.frustumCulled = false; scene.add(crowd);
  // 看台後方：包廂燈光、LED 環帶、上層看台
  const top = Y0 + R * DY, ring = (off, y0, y1, mat, off2 = off) => { const a = bowl(off), b = bowl(off2), n2 = 140, p = [], u = [], ix = []; for (let i = 0; i <= n2; i++) { const q = a.at(i / n2 * a.tot * .999999), w = b.at(i / n2 * b.tot * .999999); p.push(q[0], y0, q[1], w[0], y1, w[1]); u.push(i / n2, 0, i / n2, 1); if (i) { const k = i * 2; ix.push(k - 2, k, k + 1, k - 2, k + 1, k - 1); } } const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); gg.setIndex(ix); const m = new THREE.Mesh(gg, mat); m.material.side = THREE.DoubleSide; scene.add(m); return m; }, off = R * DR - .4;
  ring(off, top - .4, top + .9, new THREE.MeshBasicMaterial({ color: 0x0b0d12 }));
  const suites = canvasTex(1024, 128, (g, w, h) => { g.fillStyle = '#07080b'; g.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { const x = i * 64, gr = g.createLinearGradient(0, 14, 0, h); gr.addColorStop(0, i % 5 === 3 ? '#4a3b28' : '#6d5636'); gr.addColorStop(1, '#1b1510'); g.fillStyle = gr; g.fillRect(x + 4, 16, 56, 96); g.fillStyle = 'rgba(255,226,170,.55)'; g.fillRect(x + 10, 18, 44, 4); g.fillStyle = '#0a0a0c'; for (let k = 0; k < 4; k++) { const px = x + 10 + (i * 37 + k * 17) % 44; g.beginPath(); g.arc(px, 76, 4.5, 0, 7); g.fill(); g.fillRect(px - 6, 80, 12, 32); } } }); suites.wrapS = THREE.RepeatWrapping; suites.repeat.set(6, 1); ring(off + 1.6, top + 1.7, top + 4.1, new THREE.MeshBasicMaterial({ map: suites }));
  U.ribbon = canvasTex(4096, 64, () => { }); U.ribbon.wrapS = THREE.RepeatWrapping; U.ribbon.repeat.set(2, 1); ring(off + .3, top + .9, top + 1.75, new THREE.MeshBasicMaterial({ map: U.ribbon, toneMapped: false })); ring(off + .3, top + 4.1, top + 4.5, new THREE.MeshBasicMaterial({ color: 0x0c0e14 }), off + .1);
  const up = canvasTex(1024, 512, (g, w, h) => { g.fillStyle = '#06070a'; g.fillRect(0, 0, w, h); const cs = ['#5a2323', '#22304f', '#5c5c60', '#1c1c20', '#6a5a2a', '#3a2a4a', '#4a4a4e', '#2c4a38'], rr = rnd0(5); for (let y = 0; y < 12; y++) for (let x = 0; x < 64; x++) { if (rr() < .16) continue; const px = x * 16 + 8 + (rr() - .5) * 5, py = y * 42 + 8, l = 1 - y * .045; g.globalAlpha = l * .8; g.fillStyle = cs[(rr() * 8) | 0]; g.beginPath(); g.ellipse(px, py + 21, 6.6, 12, 0, 0, 7); g.fill(); g.fillStyle = '#8a6a52'; g.beginPath(); g.arc(px, py + 5, 4, 0, 7); g.fill(); g.fillStyle = '#15100d'; g.beginPath(); g.arc(px, py + 3.4, 4, Math.PI, 0); g.fill(); } g.globalAlpha = 1; }); up.wrapS = THREE.RepeatWrapping; up.repeat.set(7, 1); up.flipY = true; ring(off + .5, top + 4.5, top + 11, new THREE.MeshBasicMaterial({ map: up, color: 0xb8b8c4 }), off + 10.5); ring(off + 10.5, top + 11, top + 20, new THREE.MeshBasicMaterial({ color: 0x05060a }));
  U.near = v => { SI.count = v ? seats.length : U.farSeats; qg.instanceCount = v ? n : U.farPpl; }; return { crowd, SI };
}

// ---------- 籃架 ----------
const inkTag = (m, ink) => { m.userData.ink = ink; m.onBeforeCompile = s => { s.uniforms.uInk = ink; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uInk;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\n if (uInk > .5) gl_FragColor.a = .7;'); }; m.customProgramCacheKey = () => 'inktag'; };   // 作畫時標記「這是籃框」
function buildHoop(s, U) {
  const g = new THREE.Group(), std = o => new THREE.MeshStandardMaterial(o), pad = U.pad, steel = std({ color: 0x23262d, roughness: .5, metalness: .55 }), white = std({ color: 0xf6f6f6, roughness: .45 }), orange = std({ color: 0xe2450f, roughness: .36, metalness: .35 }), box = (w, h, d, m, x, y, z, par = g) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; o.layers.enable(1); par.add(o); return o; }, by = BOARD_BOTTOM + BOARD_H / 2;
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xdfeaf2, transparent: true, opacity: .13, roughness: .03, metalness: 0, envMapIntensity: 1.6, depthWrite: false, side: THREE.DoubleSide }), gl = new THREE.Mesh(new THREE.BoxGeometry(.012, BOARD_H, BOARD_W), glass); gl.position.set(s * (BOARD_X + .012), by, 0); gl.layers.enable(1); g.add(gl);
  const fx = s * BOARD_X, line = new THREE.MeshBasicMaterial({ color: 0xe9ecef }), bar = (y, z, h, w) => { const o = new THREE.Mesh(new THREE.BoxGeometry(.004, h, w), line); o.position.set(fx, y, z); o.layers.enable(1); g.add(o); }; bar(BOARD_BOTTOM + BOARD_H - .025, 0, .05, BOARD_W); bar(BOARD_BOTTOM + .025, 0, .05, BOARD_W); bar(by, BOARD_W / 2 - .025, BOARD_H, .05); bar(by, -BOARD_W / 2 + .025, BOARD_H, .05); const i0 = RIM_H + .02, i1 = i0 + .457; bar(i1 - .025, 0, .05, .61); bar(i0 + .025, 0, .05, .61); bar((i0 + i1) / 2, .28, .457, .05); bar((i0 + i1) / 2, -.28, .457, .05);
  // 籃板外框（鋁框）、下緣護墊、背後鋼架
  const fr = std({ color: 0xb9bec6, roughness: .3, metalness: .8 }); box(.05, .035, BOARD_W + .05, fr, s * (BOARD_X + .03), BOARD_BOTTOM + BOARD_H + .015, 0); for (const z of [-1, 1]) box(.05, BOARD_H, .03, fr, s * (BOARD_X + .03), by, z * (BOARD_W / 2 + .015)); box(.09, .09, BOARD_W + .07, pad, s * (BOARD_X + .03), BOARD_BOTTOM - .03, 0); for (const z of [-1, 1]) box(.09, .36, .07, pad, s * (BOARD_X + .03), BOARD_BOTTOM + .14, z * (BOARD_W / 2 + .03)); box(.05, .5, .36, steel, s * (BOARD_X + .07), RIM_H + .2, 0); for (const z of [-1, 1]) { const b = box(.035, 1.1, .035, steel, s * (BOARD_X + .09), by, z * .42); b.rotation.x = z * .55; }
  // 倒數歸零的紅色燈條
  const red = new THREE.MeshBasicMaterial({ color: 0x2a0606, toneMapped: false }), rb = (h, w, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(.01, h, w), red); o.position.set(s * (BOARD_X - .001), y, z); g.add(o); }; rb(.028, BOARD_W, BOARD_BOTTOM + BOARD_H - .006, 0);
  rb(BOARD_H, .028, by, BOARD_W / 2 - .007);
  rb(BOARD_H, .028, by, -BOARD_W / 2 + .007);
  rb(.028, BOARD_W, BOARD_BOTTOM + .018, 0);
  // 籃框
  const rim = new THREE.Group(); rim.position.set(s * (BOARD_X - .02), RIM_H, 0); g.add(rim); const rg = new THREE.Mesh(new THREE.TorusGeometry(RIM_MID, RIM_TUBE, 10, 48).rotateX(Math.PI / 2), orange); rg.position.x = -s * (BOARD_X - .02 - BASKET_X); rg.castShadow = true; rg.layers.enable(1); rim.add(rg); box(.15, .02, .17, orange, -s * .075, -.012, 0, rim); box(.02, .17, .22, orange, s * .008, -.07, 0, rim); const br = box(.17, .015, .015, orange, -s * .06, -.06, 0, rim); br.rotation.z = -s * .5; for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, h = new THREE.Mesh(new THREE.TorusGeometry(.011, .0025, 5, 8), orange); h.position.set(rg.position.x + Math.cos(a) * RIM_R, -.013, Math.sin(a) * RIM_R); h.rotation.y = -a; rim.add(h); } rim.traverse(o => { o.layers.enable(5); if (o.material && !o.material.userData.ink) inkTag(o.material, U.ink); });
  // 籃網
  const net = new Net(s, g); inkTag(net.cord.material, U.ink);
  // 24 秒計時器
  const sc = canvasTex(256, 192, () => { }), cx = s * (BOARD_X + .05), cy = BOARD_BOTTOM + BOARD_H + .3; box(.12, .46, .62, steel, cx, cy, 0); const face = new THREE.Mesh(new THREE.PlaneGeometry(.58, .43), new THREE.MeshBasicMaterial({ map: sc, toneMapped: false })); face.position.set(cx - s * .062, cy, 0); face.rotation.y = -s * Math.PI / 2; g.add(face); const fb = face.clone(); fb.position.x = cx + s * .062; fb.rotation.y = s * Math.PI / 2; g.add(fb);
  // 支架：底座、斜臂、護墊
  const bx = HX + 2.55, arm = (x0, y0, x1, y1, w, d, m) => { const l = hyp(x1 - x0, y1 - y0), o = box(l, w, d, m, s * (x0 + x1) / 2, (y0 + y1) / 2, 0); o.rotation.z = Math.atan2(y1 - y0, s * (x1 - x0)); return o; }; box(1.7, .22, 1.35, steel, s * (bx + .9), .2, 0); box(.32, 1.95, 1.25, pad, s * (bx + .12), 1.02, 0); for (const z of [-1, 1]) box(1.35, 1.05, .1, pad, s * (bx + .95), .62, z * .67); box(1.35, .5, 1.1, steel, s * (bx + .98), .55, 0); arm(bx + .55, 1.0, bx + .22, 3.0, .26, .3, steel); arm(bx + .3, 2.92, BOARD_X + .1, 3.42, .2, .24, steel); arm(bx + .3, 2.5, BOARD_X + .1, 3.0, .15, .2, steel); arm(bx + .1, 2.72, BOARD_X + 1.0, 2.94, .12, .32, pad); arm(bx + 1.5, .9, bx + .35, 2.7, .14, .2, steel);
  const dm = canvasTex(256, 384, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `900 92px ${FONT}`; c.fillText('5v5', w / 2, 150); c.font = `900 38px ${FONT}`; c.fillText('FORMOSA', w / 2, 215); c.fillText('HOOPS', w / 2, 262); }), dp = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.5), std({ map: dm, transparent: true, roughness: .6 })); dp.position.set(s * (bx - .045), 1.05, 0); dp.rotation.y = -s * Math.PI / 2; g.add(dp);
  return { g, rim, net, sc, red, s, t: 0, last: '' };
}

// ---------- 場邊：記錄台、椅子、LED、攝影記者 ----------
const ADS = [['港都電信', '#0d3b8f', '#fff'], ['TEA HOUSE 茶屋', '#0f5b3a', '#ffe9b0'], ['山海旅行', '#f2a51d', '#2a1600'], ['NIGHT MARKET 夜市', '#b3122b', '#fff'], ['ISLAND AIR', '#e9eef5', '#16325c'], ['鮮果冰', '#ff6f3c', '#fff'], ['PINE BANK 松銀行', '#111', '#e4c46a'], ['加油！DEFENSE!', '#07080c', '#ffd23a']];
function adStrip(w, h, order, size) { return canvasTex(w, h, g => { const n = order.length, cw = w / n; order.forEach((k, i) => { const [t, bg, fg] = ADS[k]; g.fillStyle = bg; g.fillRect(i * cw, 0, cw + 1, h); g.fillStyle = fg; g.font = `900 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, (i + .5) * cw, h * .54, cw * .88); }); }); }
function buildSides(scene, U, crowdTex) {
  const M = o => new THREE.MeshStandardMaterial(o), dark = M({ color: 0x14161b, roughness: .6 }), add = (geo, m, x, y, z, lay = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; if (lay) o.layers.enable(1); scene.add(o); return o; };
  U.ads = [adStrip(2048, 128, [0, 3, 4, 1], 74), adStrip(2048, 128, [6, 5, 2, 7], 74)]; for (const t of U.ads) { t.wrapS = THREE.RepeatWrapping; } const led = (tx, w, h, x, y, z, ry, rep) => { const t = tx.clone(); t.needsUpdate = true; t.repeat.set(rep, 1); t.wrapS = THREE.RepeatWrapping; const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, color: 0xdddddd, toneMapped: false })); o.position.set(x, y, z); o.rotation.y = ry; o.layers.enable(1); scene.add(o); U.leds.push(t); return o; };
  const tz = -(HZ + 1.95), n0 = scene.children.length; add(new THREE.BoxGeometry(6.9, .76, .04), dark, 0, .38, tz + .29); for (const x of [-3.43, -1.72, 1.72, 3.43]) add(new THREE.BoxGeometry(.04, .76, .58), dark, x, .38, tz); add(new THREE.BoxGeometry(7.0, .04, .72), M({ color: 0x2a2d35, roughness: .4 }), 0, .78, tz);   // 桌子後面是空的，腳放得進去
  led(U.ads[0], 6.86, .66, 0, .39, tz + .315, 0, .84); { // 記錄台的筆電：鍵盤那半放在桌上、螢幕從後緣往外掀開
    const scr = canvasTex(256, 160, g => { g.fillStyle = '#0e1626'; g.fillRect(0, 0, 256, 160); g.fillStyle = '#c23a3a'; g.fillRect(10, 10, 112, 30); g.fillStyle = '#2f5fc0'; g.fillRect(134, 10, 112, 30); g.fillStyle = '#fff'; g.font = `700 20px ${FONT}`; g.textAlign = 'center'; g.fillText('台北', 66, 32); g.fillText('高雄', 190, 32); for (let r = 0; r < 7; r++) for (let c = 0; c < 2; c++) { g.fillStyle = `rgba(255,255,255,${r % 2 ? .16 : .26})`; g.fillRect(10 + c * 124, 48 + r * 15, 112, 11); } });
    const key = canvasTex(256, 170, g => { g.fillStyle = '#23262e'; g.fillRect(0, 0, 256, 170); g.fillStyle = '#0c0e13'; for (let r = 0; r < 5; r++) for (let c = 0; c < 13; c++) g.fillRect(12 + c * 18, 12 + r * 18, 14, 14); g.fillStyle = '#343843'; g.fillRect(86, 112, 84, 48); });
    for (const x of [-2.95, 2.95]) { const z0 = tz + .06, a = .32; add(new THREE.BoxGeometry(.33, .016, .23), dark, x, .808, z0 - .115); const kb = add(new THREE.PlaneGeometry(.32, .22), M({ map: key, roughness: .6 }), x, .8165, z0 - .115); kb.rotation.set(-Math.PI / 2, 0, Math.PI); kb.castShadow = false; const sc = add(new THREE.BoxGeometry(.33, .215, .010), dark, x, .816 + .1075 * Math.cos(a), z0 + .1075 * Math.sin(a)); sc.rotation.x = a; const sp = new THREE.Mesh(new THREE.PlaneGeometry(.312, .196), new THREE.MeshBasicMaterial({ map: scr })); sp.position.z = -.0056; sp.rotation.y = Math.PI; sp.layers.enable(1); sc.add(sp); } }
  const paper = M({ color: 0xf1efe8, roughness: .9 }), cup = M({ color: 0xf6f6f6, roughness: .5 }), red = M({ color: 0xb3122b, roughness: .5 }); for (const [i, x] of [-.98, 0, .98].entries()) { for (let k = 0; k < 2; k++) { const q = add(new THREE.BoxGeometry(.21, .004, .297), paper, x + (k ? .13 : -.09), .803 + k * .003, tz - .1 + k * .02); q.rotation.y = [.12, -.2, .06, -.1, .22, -.05][i * 2 + k]; } add(new THREE.CylinderGeometry(.036, .029, .10, 18), cup, x + (i === 1 ? .36 : -.34), .85, tz + .06); add(new THREE.CylinderGeometry(.0365, .0345, .035, 18), red, x + (i === 1 ? .36 : -.34), .85, tz + .06); }
  U.fg = scene.children.slice(n0); for (const o of U.fg) o.layers.enable(3);   // 轉播台近景時清楚的東西（背景另外做散景）
  for (const s of [-1, 1]) { for (const [z, w] of [[4.1, 4.4], [-4.1, 4.4]]) { const o = led(U.ads[1], w, .62, s * (HX + 2.52), .34, z, -s * Math.PI / 2, w / 8.2); o.rotation.order = 'YXZ'; o.rotation.x = -.12; add(new THREE.BoxGeometry(.3, .62, w), dark, s * (HX + 2.71), .31, z); } }
  // 板凳區椅子
  const cg = [new THREE.BoxGeometry(.46, .06, .44).translate(0, .415, 0), new THREE.BoxGeometry(.44, .44, .05).translate(0, .74, -.21)], pos = [], nor = [], ix = []; let base = 0; for (const g of [...cg, ...[[-.2, .18], [.2, .18], [-.2, -.2], [.2, -.2]].map(([x, z]) => new THREE.BoxGeometry(.03, .42, .03).translate(x, .21, z))]) { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); ix.push(...[...g.index.array].map(i => i + base)); base += g.attributes.position.count; } const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); bg.setIndex(ix);
  U.chairs = [0, 1].map(t => { const m = new THREE.InstancedMesh(bg, M({ color: 0x333333, roughness: .7 }), 8), o = new THREE.Object3D(); for (let i = 0; i < 8; i++) { o.position.set((t ? 1 : -1) * (4.2 + i * .78), 0, -(HZ + 2.25)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.layers.enable(1); scene.add(m); return m; });
  // 飲料桶、毛巾
  for (const s of [-1, 1]) { const c = add(new THREE.CylinderGeometry(.2, .18, .52, 20), M({ color: 0xe8641b, roughness: .5 }), s * 10.55, .72, -(HZ + 2.3)); c.receiveShadow = true; add(new THREE.CylinderGeometry(.21, .21, .06, 20), M({ color: 0xf5f5f5, roughness: .5 }), s * 10.55, 1.0, -(HZ + 2.3)); add(new THREE.BoxGeometry(.6, .46, .5), dark, s * 10.55, .23, -(HZ + 2.3)); }
}

// ---------- 天花板燈具 ----------
function buildRoof(scene, U) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.8, 4.4) }), dark = new THREE.MeshBasicMaterial({ color: 0x090a0d }), n = [], o = new THREE.Object3D(); for (const z of [-13, -9, 9, 13]) for (let x = -20; x <= 20; x += 2.5) n.push([x, z]); for (const x of [-19, 19]) for (let z = -6; z <= 6; z += 2.4) n.push([x, z]);
  const I = new THREE.InstancedMesh(new THREE.BoxGeometry(1.15, .12, .62), m, n.length), J = new THREE.InstancedMesh(new THREE.BoxGeometry(1.35, .4, .8), dark, n.length); n.forEach(([x, z], i) => { o.position.set(x, 19.2, z); o.updateMatrix(); I.setMatrixAt(i, o.matrix); o.position.y = 19.45; o.updateMatrix(); J.setMatrixAt(i, o.matrix); }); I.frustumCulled = J.frustumCulled = false; I.layers.enable(1); scene.add(I, J);
  const tr = new THREE.MeshBasicMaterial({ color: 0x101217 }); for (const z of [-13, -9, 0, 9, 13]) { for (const y of [19.9, 21.1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(56, .14, .14), tr); b.position.set(0, y, z); scene.add(b); } } for (let x = -24; x <= 24; x += 6) { const b = new THREE.Mesh(new THREE.BoxGeometry(.14, .14, 40), tr); b.position.set(x, 21.1, 0); scene.add(b); } const roof = new THREE.Mesh(new THREE.PlaneGeometry(120, 90).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x040508 })); roof.position.y = 25; scene.add(roof);
}
function envMap(renderer) { // 環境反光：上方燈排、下方暖色地板、四周暗
  const s = new THREE.Scene(), B = (w, h, d, c, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); return m; }; s.background = new THREE.Color(.05, .053, .065); B(60, .1, 40, new THREE.Color(.62, .43, .24), 0, -2, 0); for (const z of [-9, -4.5, 4.5, 9]) for (let x = -14; x <= 14; x += 4) B(2.2, .1, 1.2, new THREE.Color(17, 16.4, 15), x, 13, z); B(50, 5, .1, new THREE.Color(.16, .13, .12), 0, 2, -22); B(50, 5, .1, new THREE.Color(.16, .13, .12), 0, 2, 22); B(.1, 5, 40, new THREE.Color(.14, .13, .13), 26, 2, 0); B(.1, 5, 40, new THREE.Color(.14, .13, .13), -26, 2, 0);
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, .02, .1, 100).texture; return t;
}

// ---------- 中央大螢幕 ----------
function buildJumbo(scene) {
  const g = new THREE.Group(); scene.add(g); const W = 6.6, H = 3.7, D = 6.6, B = 9.6, fr = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: .55, metalness: .4 }), body = new THREE.Mesh(new THREE.BoxGeometry(W, H + 1.3, D), fr); body.position.y = B + (H + 1.3) / 2; g.add(body); const rt = new THREE.WebGLRenderTarget(480, 270, { samples: 0 }), cam = new THREE.PerspectiveCamera(34, 16 / 9, .3, 80), mat = new THREE.MeshBasicMaterial({ map: rt.texture, toneMapped: false }), tx = canvasTex(1024, 160, () => { }), rm = new THREE.MeshBasicMaterial({ map: tx, toneMapped: false });
  for (const [x, z, r] of [[0, D / 2 + .02, 0], [0, -D / 2 - .02, Math.PI], [W / 2 + .02, 0, Math.PI / 2], [-W / 2 - .02, 0, -Math.PI / 2]]) { const a = new THREE.Mesh(new THREE.PlaneGeometry(W - .24, H - .2), mat); a.position.set(x, B + 1.05 + H / 2, z); a.rotation.y = r; g.add(a); const b = new THREE.Mesh(new THREE.PlaneGeometry(W - .2, .92), rm); b.position.set(x, B + .54, z); b.rotation.y = r; g.add(b); } for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 10, 6), fr); c.position.set(sx * 2.6, B + H + 1.3 + 5, sz * 2.6); g.add(c); }
  const lo = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, .5, 40, 1, true), new THREE.MeshBasicMaterial({ color: 0x0f1a33 })); lo.position.y = B - .28; g.add(lo); const box = new THREE.Box3(new THREE.Vector3(-W / 2, B - .5, -D / 2), new THREE.Vector3(W / 2, B + H + 1.3, D / 2)), fru = new THREE.Frustum(), mm = new THREE.Matrix4(); let tick = 0, key = '';
  return { g, score(o) { const k = JSON.stringify(o); if (k === key) return; key = k; const c = tx.g; c.fillStyle = '#04060b'; c.fillRect(0, 0, 1024, 160); c.fillStyle = o.colors[0]; c.fillRect(10, 12, 330, 136); c.fillStyle = o.colors[1]; c.fillRect(684, 12, 330, 136); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.font = `900 54px ${FONT}`; c.fillText(o.names[0], 100, 84); c.fillText(o.names[1], 924, 84); c.font = `900 96px ${FONT}`; c.fillText(o.score[0], 254, 88); c.fillText(o.score[1], 770, 88); c.fillStyle = '#ffd23a'; c.font = `900 64px ${FONT}`; c.fillText(o.clock, 512, 58); c.fillStyle = '#9fb0cc'; c.font = `900 38px ${FONT}`; c.fillText(o.q, 512, 120); tx.needsUpdate = true; },
    feed(r, camera, look) { tick++; mm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fru.setFromProjectionMatrix(mm); if (!fru.intersectsBox(box) || tick % 3) return; cam.position.set(look[0], look[1], look[2]); cam.lookAt(look[3], look[4], look[5]); g.visible = false; const p = r.getRenderTarget(), a = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(rt); r.render(scene, cam); r.setRenderTarget(p); r.shadowMap.autoUpdate = a; g.visible = true; } };
}

// Phones draw the mirrored court at half size: it is a whole second pass.
const PHONE=typeof matchMedia==='function' && matchMedia('(pointer: coarse)').matches;
const IOS=typeof navigator==='object' && (/iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform==='MacIntel' && navigator.maxTouchPoints>1) || typeof location==='object' && /[?&]ios\b/.test(location.search);
export function buildStage({ scene, renderer, tex, quality }) {
  const U = { ink: { value: 0 }, uT: { value: 0 }, uCheer: { value: 0 }, response: new CrowdResponse(), uBlur: { value: 0 }, leds: [], pad: new THREE.MeshStandardMaterial({ color: 0x14244d, roughness: .62 }) }, FU = {}; scene.background = new THREE.Color(0x040507);
  const floor = buildFloor(scene, tex['st_maple.webp'], FU); buildStands(scene, U, tex['st_crowd.webp']); buildSides(scene, U, tex['st_crowd.webp']); buildRoof(scene, U); const hoops = [buildHoop(-1, U), buildHoop(1, U)]; hoops.forEach(h => scene.add(h.g)); const jumbo = buildJumbo(scene), env = envMap(renderer);
  // 不會各自動的零件合併，少送幾次給顯示卡（轉播台那組要能單獨切換，另外合）
  const kept = new Set(U.fg); U.fg = join(scene, U.fg); join(scene, scene.children.filter(o => !kept.has(o) && !U.fg.includes(o))); for (const h of hoops) { join(h.rim); join(h.g); }
  // 燈光
  const hemi = new THREE.HemisphereLight(0xfff6ea, 0xa9805a, .46), key = new THREE.DirectionalLight(0xfff3e1, 2.93), back = new THREE.DirectionalLight(0xd6e6ff, 1.61), side = new THREE.DirectionalLight(0xffead8, .39); scene.add(hemi, key, key.target, back, back.target, side, side.target); key.castShadow = true; Object.assign(key.shadow.camera, { left: -13, right: 13, top: 11.5, bottom: -10.5, near: 4, far: 40 }); key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0005; key.shadow.normalBias = .011; key.shadow.radius = 1.82; key.shadow.intensity = .79; back.position.set(-5, 13, -13); side.position.set(-14, 9, 6); scene.environmentIntensity = .48;
  // 腳下接觸陰影
  const bt = canvasTex(128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(.35, 'rgba(0,0,0,.62)'); r.addColorStop(.7, 'rgba(0,0,0,.18)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }, false), NB_ = 120, ba = new Float32Array(NB_), bg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); bg.setAttribute('aA', new THREE.InstancedBufferAttribute(ba, 1).setUsage(THREE.DynamicDrawUsage)); const bm = new THREE.MeshBasicMaterial({ map: bt, transparent: true, depthWrite: false, color: 0x120a04 }); bm.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aA; varying float vA;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = aA;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vA;').replace('#include <opaque_fragment>', 'diffuseColor.a *= vA;\n#include <opaque_fragment>'); }; const blobs = new THREE.InstancedMesh(bg, bm, NB_); blobs.frustumCulled = false; blobs.position.y = .006; blobs.renderOrder = 1; blobs.count = 0; scene.add(blobs); const o = new THREE.Object3D(), shade = new Shade(scene);
  // 倒影用有範圍限制的 RGBA8，避免半浮點亮度在縮小取樣時出現整塊黑白雜訊。
  const rt = new THREE.WebGLRenderTarget(512, 256, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, samples: 0, type: THREE.UnsignedByteType }), mc = new THREE.PerspectiveCamera(), bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), up = new THREE.Vector3(); FU.uRefl.value = rt.texture;
  rt.depthTexture = new THREE.DepthTexture(512,256,THREE.UnsignedIntType);
  FU.uMirrorZ.value = rt.depthTexture;
  mc.layers.set(1); for (const l of [hemi, key, back, side]) { l.layers.enable(1); l.layers.enable(3); l.layers.enable(4); l.layers.enable(5); } let q = quality, easy = false;
  // 陰影與倒影用較低面數的模型
  const sr = renderer.shadowMap.render; renderer.shadowMap.render = function (a, b, c) { if (!this.enabled || !this.autoUpdate && !this.needsUpdate) return; for (const B of S.bodies) B.thin(true); sr.call(this, a, b, c); for (const B of S.bodies) B.thin(false); };
  const drawScore = (h, t) => { if (h.last === t) return; h.last = t; const c = h.sc.g, [a, b, r] = t.split('|'); c.fillStyle = '#050505'; c.fillRect(0, 0, 256, 192); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ff2b18'; c.font = `900 132px ${FONT}`; c.fillText(a, 128, 74, 248); c.fillStyle = '#ffb21a'; c.font = `900 48px ${FONT}`; c.fillText(b, 128, 162); h.sc.needsUpdate = true; h.red.color.set(r==='2'?0xff1a0c:r==='1'?0xffbf19:0x2a0606); };
  // Reuse one LED canvas for the whole arena. A scoring cue changes
  // it once on the confirmed play and once when coverage returns.
  function ribbon(color,words){
    const c=U.ribbon.g;
    c.fillStyle=color; c.fillRect(0,0,4096,64);
    c.fillStyle='rgba(0,0,0,.35)';
    for(let x=0;x<4096;x+=512)c.fillRect(x,0,256,64);
    c.fillStyle='#fff';c.font=`900 44px ${FONT}`;
    c.textAlign='center';c.textBaseline='middle';
    for(let i=0;i<8;i++)c.fillText(words[i%words.length],i*512+256,34,486);
    U.ribbon.needsUpdate=true;
  }
  const chants=['MAKE SOME NOISE','加油！加油！'],regular=['FORMOSA HOOPS','DEFENSE!','全場 5v5','LET’S GO!'];
  let ribT = 0, tc = ['#c62828', '#1d3f91'], cheerTo = 0;
  const S = { ink: U.ink, shade, env, hoops, bodies: [], lights: { hemi, key, back, side }, jumbo,
    setTeams(a, b) { const c = new THREE.Color(a.color), dk = c.clone().lerp(new THREE.Color(0x05060a), .35); FU.uKey.value.copy(c).multiplyScalar(.62); FU.uApron.value.copy(new THREE.Color(a.dark)).lerp(c, .35).multiplyScalar(.75); U.pad.color.copy(dk); tc = [a.ui, b.ui]; U.chairs[0].material.color.set(a.dark).lerp(new THREE.Color(a.color), .4); U.chairs[1].material.color.set(b.dark).lerp(new THREE.Color(b.color), .4); const { mesh, list } = U.seats, k = new THREE.Color();
      const seat=dk.clone().lerp(new THREE.Color(.04,.048,.064),.42);
      list.forEach((s,i)=>mesh.setColorAt(i,k.copy(seat).multiplyScalar(Math.max(.048,.265-s[5]*.013))));
      mesh.instanceColor.needsUpdate = true; ribT = 0; },
    setClock(shot,clock,lamp){
      const display=shot+'|'+clock+'|'+lamp;
      for(const h of hoops)drawScore(h,display);
    },
    scoreRibbon(team,name,play){
      ribbon(tc[team],[name,play]);
      ribT=2.75;
    },
    clearRibbon(){ribT=0;},
    setScore(d) { jumbo.score(d); }, fg: U.fg, dof: 0, blur(v) { S.dof = v; }, cheer(l) { cheerTo = Math.max(cheerTo, l); S.hold = Math.max(S.hold || 0, .9 + l * 1.4); }, net(i, u = 0) { hoops[i].net.kick(u); }, dust() { },
    feed(look) { S.look = look; }, quality(k) { q = k; S.resize(); }, ease(k) { if (easy !== k) { easy = k; S.resize(); } }, resize() { const v = renderer.getDrawingBufferSize(new THREE.Vector2()), k = q === 'high' ? Math.min(PHONE?.5:.69,Math.sqrt(1250000/(v.x*v.y))) : PHONE?.34:.40; rt.setSize(Math.max(64, Math.round(v.x * k)), Math.max(64, Math.round(v.y * k))); FU.uReflPx.value.set(1 / rt.width, 1 / rt.height); FU.uReflK.value = q === 'low' || easy ? 0 : 1; key.castShadow = q !== 'low'; const ms = q === 'high' && !easy ? Math.min(IOS?1536:PHONE?2048:3072,renderer.capabilities.maxTextureSize) : 1024; if (key.shadow.mapSize.x !== ms) { key.shadow.mapSize.set(ms, ms); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; } } },
    update(dt, I) {
      // Bias the existing crowd mipmaps without an extra render pass.
      const fade = I.crowdFade || 0;
      // A low sideline lens sees the players against the moving crowd,
      // rather than against the floor. Shift the focus only in the stands.
      const low=I.tracking ? 1-THREE.MathUtils.smoothstep(S.cam.position.y,3,6.7) : 0;
      U.uBlur.value = S.lineup ? .84 : .46*low + (1.12-.46*low)*fade;
      // Keep the stands below court luminance. A small cool shift
      // separates the warm floor and uniforms without blurring either.
      const stands = S.lineup ? .58 : .63-.07*low;
      U.crowdTint.setRGB(stands*(1-.32*fade-.045*low),stands*(1-.27*fade),stands*(1.025-.21*fade+.032*low));
      U.response.step(I.match,I.ball,dt);
      if(!I.match?.paused){
        U.uT.value+=dt;
        S.hold=(S.hold||0)-dt;
        if(S.hold<0)cheerTo=Math.max(0,cheerTo-dt*.8);
        U.uCheer.value+=(cheerTo-U.uCheer.value)*Math.min(1,dt*(cheerTo>U.uCheer.value?5:1.6));
      }
      for (const t of U.leds) t.offset.x = (t.offset.x + dt * .02) % 1;
      ribT -= dt;
      if(ribT<=0){ribT=9;ribbon(tc[0],cheerTo>.5?chants:regular);}
      U.ribbon.offset.x = (U.ribbon.offset.x + dt * .008) % 1;
      hoops.forEach((h, i) => { const hang = I.hang && (I.basketX(I.hang.team) > 0 ? 1 : 0) === i, f = I.rimFlex[i], k = hang ? .10 + .055 * Math.sin((I.hang.actT || 0) * 9) * Math.exp(-(I.hang.actT || 0) * 2.2) + .05 * Math.max(0, 1 - (I.hang.actT || 0) * 5) : f * Math.sin(f * 40) * .17; h.rk = I.grip && I.grip.rim.x*h.s>0 ? I.grip.tilt||0 : (h.rk || 0) + (k - (h.rk || 0)) * Math.min(1, dt * 34); h.rim.rotation.z = h.s * h.rk; h.net.step(dt, I.ball, h.s * h.rk, I.near); h.net.draw(cordR(h.s)); });
      const fx = I.focus; key.position.set(fx + 9.2, 17, 8.1); key.target.position.set(fx, 0, -.6); back.position.set(fx - 6, 9, -15); back.target.position.set(fx, 1, 0); side.position.set(fx - 14, 8, 7); side.target.position.set(fx, 1, 0);
      let n = 0;
      for (const B of S.bodies) {
        const {P,c}=B, k=c.k;
        if(n>NB_-6)break; // four shoe patches, body, and one reserved for the ball
        for(const a of [48,60]){
          const dx=P[a+3]-P[a],dz=P[a+5]-P[a+2];
          o.rotation.y=Math.atan2(dx,dz);
          // Separate heel and forefoot. A planted toe keeps its shadow
          // as the heel rolls up, and a lifted shoe casts a softer edge.
          for(let j=0;j<2;j++){
            const h=Math.max(0,(P[a+1+j*3]-(j?c.toeY:c.ankleY))/k);
            if(h>.24)continue;
            const u=j ? .98 : .08;
            o.position.set(P[a]+dx*u,0,P[a+2]+dz*u);
            o.scale.set(((j ? .21 : .19)+h*.75)*k,1,((j ? .32 : .29)+h*.7)*k);
            o.updateMatrix();blobs.setMatrixAt(n,o.matrix);
            ba[n++]=.71*(1-h/.24)**2;
          }
        }
        const rise=Math.max(0,P[1]-k);
        o.position.set(P[0],0,P[2]);o.rotation.y=0;
        o.scale.setScalar(1.25*k*(1+rise*.5));o.updateMatrix();
        blobs.setMatrixAt(n,o.matrix);ba[n++]=.17/(1+rise*2.6);
      }
      if(I.ball.pos.y>-1){
        const {x,y,z}=I.ball.pos, gap=Math.max(0,y-BALL_R);
        o.position.set(x,0,z);o.scale.setScalar(.27+.21*gap);o.updateMatrix();
        blobs.setMatrixAt(n,o.matrix);ba[n++]=.64/(1+gap*3.6);
      }
      shade.update(S.bodies); blobs.count = n; blobs.instanceMatrix.needsUpdate = true; bg.attributes.aA.needsUpdate = true;
    },
    render(camera) {
      if (S.dof > 0) { renderDof(camera); return; }
      U.near(camera.position.z < 11.3);
      // 骨架和影子的小貼圖先一次送完再開始畫。夾在繪製中間送的話，手機的顯示卡每送一張就得把整張畫布存出去再讀回來（test/gltrace.py 會數）
      for (const B of S.bodies) if (B.group.visible) renderer.initTexture(B.sk.boneTexture); renderer.initTexture(shade.tex);
      if (S.look) jumbo.feed(renderer, camera, S.look);
      if (FU.uReflK.value > 0) { camera.getWorldPosition(v1); mc.fov = camera.fov; mc.aspect = camera.aspect; mc.near = camera.near; mc.far = 90; FU.uClip.value.set(mc.near,mc.far); mc.updateProjectionMatrix(); v2.set(0, 0, -1).applyQuaternion(camera.quaternion).add(v1); up.set(0, 1, 0).applyQuaternion(camera.quaternion); mc.position.set(v1.x, -v1.y, v1.z); mc.up.set(up.x, -up.y, up.z); mc.lookAt(v2.x, -v2.y, v2.z); mc.updateMatrixWorld(); FU.uReflM.value.copy(bias).multiply(mc.projectionMatrix).multiply(mc.matrixWorldInverse);
        for (const B of S.bodies) B.thin(true); const au = renderer.shadowMap.autoUpdate, en = renderer.shadowMap.enabled; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.render(scene, mc); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = au; for (const B of S.bodies) B.thin(false); }
      renderer.render(scene, camera);
    } };
  // 轉播台鏡頭：背景先畫小張、做圓形散景，再把主播與桌子清楚地畫在上面（像大光圈鏡頭）
  const _sz = new THREE.Vector2(); let D = null; function renderDof(camera) {
    const z = renderer.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(200, Math.round(z.x / 2.6)), h = Math.max(90, Math.round(z.y / 2.6)); if (!D) {
      const o = { type: THREE.HalfFloatType, samples: 0 }, V = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); q.frustumCulled = false; const sc = new THREE.Scene(); sc.add(q);
      D = { a: new THREE.WebGLRenderTarget(w, h, o), b: new THREE.WebGLRenderTarget(w, h, o), q, sc, cam: new THREE.Camera(), blur: new THREE.ShaderMaterial({ uniforms: { t: { value: null }, r: { value: new THREE.Vector2() } }, vertexShader: V, depthTest: false, depthWrite: false, fragmentShader: 'uniform sampler2D t; uniform vec2 r; varying vec2 v; void main(){ vec3 s = vec3(0.); float n = 0.; for (int i = 0; i < 34; i++) { float f = sqrt((float(i) + .5) / 34.), a = float(i) * 2.39996; vec3 c = min(texture2D(t, v + vec2(cos(a), sin(a)) * f * r).rgb, vec3(3.)); float k = 1. + dot(c, vec3(.35)); s += c * k; n += k; } gl_FragColor = vec4(s / n, 1.); }' }), comp: new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: V, depthTest: false, depthWrite: false, fragmentShader: 'uniform sampler2D t; varying vec2 v; void main(){ vec2 q = v - .5; gl_FragColor = vec4(texture2D(t, v).rgb * .86 * (1. - dot(q, q) * .35), 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }' }) }; }
    if (D.a.width !== w || D.a.height !== h) { D.a.setSize(w, h); D.b.setSize(w, h); }
    const hid = (S.fgNow || S.fg).filter(o => o.visible), au = renderer.shadowMap.autoUpdate, ac = renderer.autoClear, bg = scene.background, lm = camera.layers.mask; for (const o of hid) o.visible = false; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(D.a); renderer.render(scene, camera); for (const o of hid) o.visible = true;
    D.q.material = D.blur; D.blur.uniforms.t.value = D.a.texture; D.blur.uniforms.r.value.set(S.dof * .0052 * h / w, S.dof * .0052); renderer.setRenderTarget(D.b); renderer.render(D.sc, D.cam); D.q.material = D.comp; D.comp.uniforms.t.value = D.b.texture; renderer.setRenderTarget(null); renderer.render(D.sc, D.cam);
    scene.background = null; renderer.autoClear = false; renderer.clearDepth(); camera.layers.set(S.fgNow ? 4 : 3); renderer.shadowMap.autoUpdate = au; renderer.render(scene, camera); camera.layers.mask = lm; scene.background = bg; renderer.autoClear = ac;
  }
  // 繩子的粗細：依鏡頭距離算
  function cordR(s) { const c = S.cam; if (!c) return .004; const d = Math.hypot(c.position.x - s * BASKET_X, c.position.y - RIM_H, c.position.z), px = 2 * d * Math.tan(c.fov * Math.PI / 360) / Math.max(200, renderer.getDrawingBufferSize(_sz).y); return Math.max(.004, px * .62); }
  S.resize(); return S;
}
