// 臉部表情：依每個人臉上的特徵點（眼睛、眉毛、嘴角、下巴…，faces.json）在著色器裡推動皮膚，再畫上眼皮、口腔、牙齒與皺紋
import * as THREE from 'three';
import FACES from './faces.json';
import { clamp, lerp, damp, qrot, B } from './skel.js';
// uF 固定（每張臉）：0 起算高度,尺寸,本來就露齒的高度,鼻尖z｜1 2 左右眼 中心xy,半寬,傾斜｜3 上下眼瞼高｜4 嘴 中心xy,半寬,嘴角高低｜5 上唇,下唇厚,下巴y,傾斜｜6 7 左右眉 內xy,外xy｜8 鼻翼,鼻尖y,鼻樑y｜9 臉頰xy,下顎角xy｜10 瞳孔
// uE 變動（每個人）：0 左右眼閉合,瞇眼,瞪大｜1 眉頭,眉尾,皺眉,不對稱｜2 下巴張開,−,嘴角上揚,嘴角往外（負＝嘟嘴）｜3 眼神xy,臉頰抬,鼓嘴｜4 上唇抬,下唇拉,歪嘴,皺鼻｜5 合嘴（露齒的臉）,−,−,開關
export const FACE_VERT = `
uniform vec4 uF[11]; uniform vec4 uE[6];
float fg(vec2 d, float r) { return exp(-dot(d, d) / (r * r)); }
vec3 faceMove(vec3 p) {
  if (uE[5].w < .5 || p.y < uF[0].x || p.z < -.02) return p;
  float s = uF[0].y, ff = smoothstep(-.01, .045, p.z), dx = p.x - uF[4].x, u = dx / uF[4].z, ym = uF[4].y + uF[4].w * u * u + uF[5].w * dx, S = clamp((ym - p.y) / (.0076 * s) + .5, 0., 1.), pr = sqrt(max(0., 1. - u * u)), ey = (p.y - ym) / s; vec3 o = vec3(0.);
  float neck = smoothstep(uF[5].z - .055 * s, uF[5].z - .010 * s, p.y), gp = uF[0].z, th = uE[2].x * .27, lw = S * mix(pr, 1., smoothstep(0., .030, -ey)) * neck;
  o.y -= th * max(0., p.z + .005) * lw; o.z -= th * max(0., uF[8].z - p.y) * lw * .55;                      // 下巴繞著耳朵前面張開
  if (gp > .0005) { float bd = gp * max(0., 1. - u * u), yU = uF[4].y + gp + (uF[4].w - gp) * u * u; o.y += uE[5].x * bd * clamp((yU - p.y) / (bd + 1e-5), 0., 1.) * mix(1., .30, smoothstep(0., .045, -ey)) * neck; }   // 本來露齒笑的臉：把嘴合起來
  o.y += (uE[4].x * .0062 * (1. - S) * exp(-ey * ey / .000132) - uE[4].y * .0070 * S * exp(-ey * ey / .000156)) * pr * s;   // 上唇抬、下唇拉
  float out_ = max(0., uE[2].w), pk = max(0., -uE[2].w), gm = exp(-(u * u * .55 + ey * ey / .000225)); o.x -= dx * .50 * pk * gm; o.z += pk * .0100 * s * gm; o.y += (p.y - ym) * .22 * pk * gm;   // 嘟嘴
  for (int i = 0; i < 2; i++) { float g = i == 0 ? 1. : -1.; vec2 c = vec2(uF[4].x + g * uF[4].z, uF[4].y + uF[4].w + g * uF[5].w * uF[4].z); float w = fg(p.xy - c, .0175 * s) * ff, up = uE[2].z + g * uE[4].z; o.x += g * out_ * .0085 * s * w; o.y += up * .0105 * s * w; o.z -= (abs(up) + out_) * .0020 * s * w;
    float ck = uE[3].z + max(0., g * uE[4].z) * .5, wc = fg(p.xy - vec2(g * uF[9].x, uF[9].y), .024 * s) * ff; o += vec3(g * .0015, .0062, .0036) * ck * s * wc;
    float wp = fg(p.xy - vec2(uF[4].x + g * .040 * s, uF[4].y + .004 * s), .021 * s) * ff; o += vec3(g * .0125, 0., .0080) * uE[3].w * s * wp;
    vec4 b = i == 0 ? uF[6] : uF[7]; float t = (p.x - b.x) / (b.z - b.x), tc = clamp(t, 0., 1.), yb = mix(b.y, b.w, tc) + .003 * s * sin(3.14159 * tc), dy = (p.y - yb) / s, wy = exp(-dy * dy / (dy > 0. ? .00058 : .000132)), wx = smoothstep(-.40, .06, t) * (1. - smoothstep(1.02, 1.5, t)) * ff;
    o.y += (mix(uE[1].x, uE[1].y, tc) + g * uE[1].w * (.4 + .6 * tc)) * .0088 * s * wy * wx; float wi = wy * exp(-tc * tc * 5.) * smoothstep(-.55, -.05, t) * ff; o.x -= g * uE[1].z * .0046 * s * wi; o.y -= uE[1].z * .0022 * s * wi; o.z += uE[1].z * .0012 * s * wi;
    vec4 e = i == 0 ? uF[1] : uF[2]; vec2 hh = i == 0 ? uF[3].xy : uF[3].zw; float qx = (p.x - e.x) / e.z, qy = (p.y - e.y - e.w * (p.x - e.x)), wl = exp(-pow(abs(qx) * .8, 4.)), a = (qy - hh.x) / (.0045 * s), d = (qy + hh.y + .001) / (.0050 * s); o.y += (uE[0].w * .0027 * exp(-a * a) + (uE[0].z * .0024 - uE[0].w * .0013) * exp(-d * d)) * wl * s;
    o.y += uE[4].w * .0042 * s * fg(p.xy - vec2(uF[4].x + g * uF[8].x, uF[8].y), .010 * s); }
  return p + o;
}`;
export const FACE_FRAG = `
uniform vec4 uF[11]; uniform vec4 uE[6]; uniform vec3 uLid;`;
// 取樣前：眼神（把眼睛裡的貼圖往看的方向推）
export const FACE_UV = `
  vec2 fUv = vMapUv; float fLid = 0., fLash = 0., fEye = 0.; bool fOn = uE[5].w > .5 && vBP.y > uF[0].x && vBP.z > .02; float fs = uF[0].y;
  { vec2 jx = dFdx(vBP.xy), jy = dFdy(vBP.xy), ux = dFdx(vMapUv), uy = dFdy(vMapUv); float dt = jx.x * jy.y - jx.y * jy.x;
    if (fOn) for (int i = 0; i < 2; i++) { vec4 e = i == 0 ? uF[1] : uF[2]; vec2 hh = i == 0 ? uF[3].xy : uF[3].zw; float u = (vBP.x - e.x) / e.z, y = vBP.y - e.y - e.w * (vBP.x - e.x); if (abs(u) > 1.12 || abs(y) > .014 * fs) continue;
      float c = pow(max(0., 1. - u * u), .55), yu = hh.x * c, yl = -hh.y * c, bl = i == 0 ? uE[0].x : uE[0].y, hp = clamp(uE[3].z * bl, 0., 1.), L = mix(yu + .0007 * fs, mix(yl * .85, yu * .22, hp), bl), Lb = yl + uE[0].z * .42 * (yu - yl);
      float ins = smoothstep(1.06, .98, abs(u)); fEye = max(fEye, ins * step(yl, y) * step(y, yu));
      fLid = max(fLid, ins * smoothstep(.02, .10, bl) * smoothstep(L - .0003 * fs, L + .0003 * fs, y) * (1. - smoothstep(yu + .0010 * fs, yu + .0028 * fs, y))); fLid = max(fLid, ins * smoothstep(.05, .2, uE[0].z) * (1. - smoothstep(Lb - .0004 * fs, Lb + .0004 * fs, y)) * smoothstep(yl - .0022 * fs, yl - .0008 * fs, y)); fLid = max(fLid, ins * smoothstep(.3, .8, bl) * (1. - smoothstep(L - .0002 * fs, L + .0002 * fs, y)) * smoothstep(yl - .0022 * fs, yl - .0008 * fs, y));
      float q = (y - L) / (.00085 * fs * (.5 + .5 * c)); fLash = max(fLash, ins * smoothstep(.02, .12, bl) * exp(-q * q));
      vec2 gz = vec2(uE[3].x * .0040, uE[3].y * .0022) * fs; float w = pow(max(0., 1. - u * u), 1.4) * (1. - smoothstep(.55, 1.25, abs(y) / max(hh.x, hh.y))); vec2 d = -gz * w; if (abs(dt) > 1e-12) { vec2 k = vec2(d.x * jy.y - d.y * jy.x, d.y * jx.x - d.x * jx.y) / dt; fUv += ux * k.x + uy * k.y; } } }
  vec4 sampledDiffuseColor = texture2D(map, fUv); diffuseColor *= sampledDiffuseColor;`;
// 上色後：眼皮、睫毛、口腔、牙齒、舌頭、皺紋
export const FACE_PAINT = `
  if (fOn) { vec3 P = vBP; diffuseColor.rgb = mix(diffuseColor.rgb, uLid, fLid * .94); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018, .011, .010), clamp(fLash, 0., 1.) * .88);
    float dx = P.x - uF[4].x, u = dx / uF[4].z, ym = uF[4].y + uF[4].w * u * u + uF[5].w * dx, sh = 1.;
    if (abs(u) < 1.03 && abs(P.y - ym) < .02 * fs) { float pr = sqrt(max(0., 1. - u * u)), H = (uE[2].x * .27 * .098 + (uE[4].x * .0062 + uE[4].y * .0070) * fs) * pr, S = (ym - P.y) / (.0076 * fs) + .5, m = (S - .5) * (.0076 * fs + H) / max(H, 1e-5);
      if (H > .0005 && abs(m) < .5 && abs(u) < 1.) { float dT = (m + .5) * H, dB = (.5 - m) * H, tw = 1. - smoothstep(.60, .84, abs(u)); vec3 c = vec3(.050, .010, .010) * (1. - .5 * smoothstep(.0, .02, H));
        float tg = smoothstep(.010 * fs, .018 * fs, H) * (1. - smoothstep(.22, .40, dB / H + u * u * .35)); c = mix(c, vec3(.40, .105, .095), tg);
        vec3 tc = vec3(.72, .67, .60) * (1. - .45 * u * u) * (1. - .22 * smoothstep(.40, .50, abs(fract(dx / (.0083 * fs)) - .5))); float lt = (uE[4].y * .0070 + .0012) * fs; c = mix(c, tc * mix(.80, .50, smoothstep(.008, .020, H / fs)) * smoothstep(0., .0022 * fs, dB + .0006), (1. - smoothstep(lt * .86, lt, dB)) * tw * step(.12, uE[4].y));
        if (uF[0].z < .0005) c = mix(c, tc * (.50 + .50 * smoothstep(0., .0032 * fs, dT)), (1. - smoothstep(.0070 * fs, .0079 * fs, dT)) * tw * smoothstep(.0012 * fs, .0026 * fs, H));
        diffuseColor.rgb = mix(diffuseColor.rgb, c, smoothstep(.5, .45, abs(m)) * smoothstep(.0005, .0020, H) * smoothstep(1., .90, abs(u))); } }
    float fu = max(uE[1].z, 0.), up = max(max(uE[1].x, uE[1].y), 0.), sm = max(max(uE[2].z, uE[2].w * .8), max(uE[4].x, uE[4].w) * .9) + uE[2].x * .3;
    for (int i = 0; i < 2; i++) { float g = i == 0 ? 1. : -1.; vec4 b = i == 0 ? uF[6] : uF[7], e = i == 0 ? uF[1] : uF[2]; vec2 hh = i == 0 ? uF[3].xy : uF[3].zw;
      { float d = (P.x - (uF[8].x * 0. + (b.x * .42 + uF[4].x * .58)) - g * (P.y - b.y) * .12) / (.0013 * fs), y = (P.y - b.y) / (.0085 * fs); sh -= fu * .40 * exp(-d * d - y * y); }                      // 眉間直紋
      { vec2 A = vec2(uF[4].x + g * uF[8].x * 1.06, uF[8].y + .002 * fs), C = vec2(uF[4].x + g * (uF[4].z + .0095 * fs), uF[4].y + uF[4].w - .003 * fs), BA = C - A; float t = clamp(dot(P.xy - A, BA) / dot(BA, BA), 0., 1.); vec2 q = P.xy - A - BA * t - vec2(g * .0042 * fs * sin(3.14159 * t), 0.); float d = length(q) / (.0019 * fs); sh -= clamp(sm, 0., 1.) * .30 * exp(-d * d) * smoothstep(0., .15, t) * (1. - smoothstep(.85, 1., t)); }   // 法令紋
      { float x = (P.x - e.x) / e.z, y = P.y - e.y - e.w * (P.x - e.x), d = (y + hh.y * (1.6 - .5 * x * x) + .0022 * fs) / (.0011 * fs); sh -= clamp(uE[0].z + uE[3].z * .6, 0., 1.) * .20 * exp(-d * d) * smoothstep(1.2, .7, abs(x)); } }   // 臥蠶
    if (up > .05) { float x = (P.x - uF[4].x) / (.040 * fs), y0 = uF[10].w + .0135 * fs; for (int k = 0; k < 3; k++) { float d = (P.y - y0 - float(k) * .0088 * fs + x * x * .0040 * fs) / (.0011 * fs); sh -= up * (uF[0].z > .0005 ? .07 : .20) * exp(-d * d) * smoothstep(1.15, .5, abs(x)); } }   // 抬頭紋
    diffuseColor.rgb *= clamp(sh, .45, 1.); }`;
export function faceUniforms(name) {
  const f = FACES[name]; if (!f) return null; const F = []; for (let i = 0; i < 11; i++) F.push(new THREE.Vector4(...f.f.slice(i * 4, i * 4 + 4))); return { uF: { value: F }, uE: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, uLid: { value: new THREE.Color('#' + f.lid) } };
}
// ---------- 表情庫 ----------
// bi 眉頭、bo 眉尾（＋抬 −壓）、fu 皺眉、as 單邊挑眉、lid 眼皮半閉、sq 瞇、wd 瞪大、jw 張嘴、ur 上唇抬、ll 下唇拉、cu 嘴角上揚、co 嘴往外（−嘟）、sm 歪嘴、ck 臉頰抬、pf 鼓嘴、nw 皺鼻、gx gy 眼神、wk 單眼、br 喘氣幅度、tk 講話幅度
export const KEYS = ['bi', 'bo', 'fu', 'as', 'lid', 'sq', 'wd', 'jw', 'ur', 'll', 'cu', 'co', 'sm', 'ck', 'pf', 'nw', 'gx', 'gy', 'wk', 'br', 'tk'];
export const EX = {
  calm: {}, focus: { bi: -.35, bo: -.10, fu: .35, sq: .35 }, aim: { bi: .12, bo: .18, wd: .30, ur: .10, ll: .12, jw: .05 }, aim2: { bi: -.25, fu: .30, sq: .45, ll: -.35, cu: -.10 }, tongue: { bi: -.2, fu: .25, sq: .3, jw: .16, co: .15, sm: .35 },
  fierce: { bi: -.70, bo: .18, fu: .80, sq: .45, nw: .40, cu: -.28, ur: .15 }, grit: { bi: -.65, fu: .80, sq: .55, nw: .60, ur: .75, ll: .85, co: .45, cu: .10, ck: .40 }, strain: { bi: -.60, bo: -.1, fu: .85, sq: .50, lid: .35, nw: .65, ur: .80, ll: .75, co: .50, jw: .18, ck: .50 },
  roar: { bi: -.60, bo: .12, fu: .75, sq: .45, nw: .85, jw: 1, ur: .75, ll: .55, co: .25, ck: .50 }, scream: { bi: .30, bo: .60, wd: .5, jw: 1, ur: .6, ll: .5, co: .15, ck: .3 }, shout: { bi: -.25, bo: .15, fu: .35, jw: .70, ur: .35, ll: .30, co: .10, tk: .5 }, call: { bi: .40, bo: .50, jw: .55, co: -.25, wd: .25, tk: .6 },
  joy: { bi: .25, bo: .38, cu: 1, co: .70, ck: .90, sq: .40, jw: .38, ur: .55, ll: .20 }, laugh: { bo: .30, bi: .15, cu: .95, co: .65, ck: 1, lid: .85, jw: .62, ur: .60, ll: .1, br: .5 }, grin: { bo: .15, cu: .90, co: .70, ck: .80, sq: .40, ur: .60, ll: .35 }, smile: { cu: .70, co: .40, ck: .50, sq: .22, bo: .1 }, soft: { cu: .38, co: .15, ck: .25 },
  smirk: { sm: .80, cu: .22, as: .35, sq: .20, ck: .20 }, proud: { cu: .35, lid: .28, bo: .35, bi: .2, co: .10 }, cool: { lid: .36, sm: .35, bo: .12 }, wink: { wk: 1, cu: .65, sm: .40, ck: .45, co: .3 }, tease: { as: .8, sm: .6, cu: .4, jw: .1, ur: .3, ck: .4 },
  surprise: { bi: .90, bo: 1, wd: 1, jw: .42, co: -.40 }, shock: { bi: 1, bo: .9, wd: 1, jw: .85, co: -.10 }, wow: { bi: .8, bo: 1, wd: .9, jw: .6, co: -.55 }, huh: { as: .9, bi: .3, bo: .2, jw: .12, cu: -.2, sq: .15 },
  disbelief: { bi: .85, bo: .45, wd: .60, jw: .38, cu: -.35, fu: .2 }, protest: { bi: .65, bo: .35, fu: .30, wd: .35, jw: .32, ur: .25, ll: .2, co: .15, tk: .8 }, angry: { bi: -.95, bo: .35, fu: 1, sq: .35, nw: .55, cu: -.55, co: -.10, ll: .25, ur: .2 }, yell: { bi: -.8, bo: .3, fu: .95, sq: .3, nw: .7, jw: .75, ur: .6, ll: .6, co: .2, tk: .7 }, glare: { bi: -.85, bo: .1, fu: .85, sq: .50, cu: -.2 },
  frust: { lid: .95, bi: -.45, fu: .85, ur: .55, ll: .55, co: .45, nw: .45, ck: .35 }, sigh: { lid: .55, bi: .45, bo: -.1, co: -.55, pf: .55, jw: .08 }, sad: { bi: .85, bo: -.40, fu: .40, cu: -.75, lid: .30, gy: -.5 }, worry: { bi: .75, bo: -.12, fu: .45, cu: -.38, ll: .12 }, regret: { lid: .9, bi: .7, bo: -.2, fu: .3, cu: -.5, ur: .1 }, oops: { bi: .5, bo: .1, sq: .4, ur: .5, ll: .7, co: .8, cu: -.15 },
  pain: { lid: .92, bi: -.35, fu: 1, nw: .80, ur: .75, ll: .55, co: .55, jw: .22, ck: .55 }, ouch: { bi: .6, fu: .7, lid: .5, jw: .5, co: .2, ur: .4 }, tired: { lid: .42, bi: .18, bo: -.18, jw: .22, cu: -.18, br: .5 }, pant: { jw: .34, bi: .16, ur: .16, lid: .14, ll: .12, br: 1 }, run: { jw: .12, sq: .12, br: .4 },
  blow: { co: -.95, pf: .40, jw: .10, bi: .2 }, puff: { pf: 1, co: -.45, bi: .25 }, bite: { ur: .35, ll: -.8, bi: .22, cu: -.1 }, press: { ll: -.6, ur: -.6, co: .25, cu: -.12, bi: -.1 }, think: { as: .45, co: -.35, sm: .30, sq: .22, gy: .7, gx: .5 }, whistle: { co: -1, pf: .75, bi: -.3, fu: .35 }, kiss: { co: -1, lid: .6, cu: .1, ck: .2 }, stern: { bi: -.45, fu: .45, cu: -.22, sq: .18 }, nod: { cu: .25, bo: .2, lid: .15, ll: -.3 }, bored: { lid: .5, cu: -.15, bo: .1, sm: .2 }, awe: { bi: .6, bo: .7, wd: .6, jw: .25 }, cry: { lid: .8, bi: 1, bo: -.3, fu: .6, cu: -.4, co: .5, ur: .5, ll: .6, jw: .25 },
};
// 注音嘴型：a o e i u v；大寫＝前面先閉唇（ㄅㄆㄇㄈ）
const VIS = { a: { jw: .52, ur: .18, ll: .22, co: .05 }, o: { jw: .34, co: -.55, ur: .1 }, e: { jw: .24, co: .30, ur: .20, ll: .25 }, i: { jw: .10, co: .50, ur: .25, ll: .38 }, u: { jw: .14, co: -.90 }, v: { jw: .10, co: -1 }, m: { jw: 0, ll: -.35, ur: -.35 } };
const T = new Float32Array(4), N = KEYS.length, IXK = Object.fromEntries(KEYS.map((k, i) => [k, i])), VEC = {}; for (const k in EX) { VEC[k] = new Float32Array(N); for (const q in EX[k]) VEC[k][IXK[q]] = EX[k][q]; }
export class Face {
  constructor(mat, seed = 0) { this.E = mat.userData.u.uE && mat.userData.u.uE.value; this.teeth = this.E ? mat.userData.u.uF.value[0].z > .0005 : false; this.v = new Float32Array(N); this.t = Math.random() * 99; this.base = 'calm'; this.amt = 1; this.ev = null; this.bk = 1 + Math.random() * 3; this.bt = 9; this.sx = this.sy = 0; this.st = 0; this.on = false; this.seed = seed * 1.7 + Math.random() * 9; this.br = Math.random() * 6; this.talk = null; this.ph = 0; this.ex = 1; }
  // 事件表情：維持 sec 秒，之後回到平常；pri 高的蓋掉低的
  play(name, sec = 1, pri = 1, hl = .055) { if (!VEC[name]) return; const e = this.ev; if (e && e.pri > pri && e.t < e.sec) return; this.ev = { name, sec, pri, t: 0, hl }; }
  // talk：{ s 嘴型字串, t 已講幾秒, d 總長, a 音量 0–1 }
  update(dt, body, look, on) {
    const E = this.E; if (!E) return; if (!on) { if (this.on) { E[5].w = 0; this.on = false; } return; } const first = !this.on; this.on = true; E[5].w = 1; this.t += dt; const v = this.v, t = this.t, q = this.seed; let ev = this.ev, tg = VEC[this.base] || VEC.calm, amt = this.amt, hl = .16;
    if (ev) { ev.t += dt; if (ev.t > ev.sec) this.ev = ev = null; else { tg = VEC[ev.name]; amt = 1; hl = ev.hl; } } const k = first ? 1 : 1 - damp(hl, dt); for (let i = 0; i < N; i++) v[i] += (tg[i] * amt * this.ex - v[i]) * k;
    const g = i => v[IXK[i]], nz = (a, b) => Math.sin(t * a + q) * .5 + Math.sin(t * b + q * 2.3) * .5; let jw = g('jw'), ur = g('ur'), ll = g('ll'), co = g('co'), bi = g('bi') + nz(.9, .37) * .07, bo = g('bo') + nz(.7, .43) * .06, cu = g('cu') + nz(.31, .83) * .04, sm = g('sm') + nz(.23, .61) * .05, pf = g('pf');
    const br = g('br'); if (br > .02) { this.br += dt * (4.2 + br * 3.4); const s = Math.sin(this.br); jw += br * (s * .13 + .04); pf += br * Math.max(0, -s) * .10; bi += br * s * .05; }
    const tk = g('tk'); if (tk > .02) { this.ph += dt * 13; jw *= 1 - tk * .55 * (.5 + .5 * Math.sin(this.ph + Math.sin(this.ph * .37) * 2)); co += tk * .22 * Math.sin(this.ph * .53); }
    const K = this.talk; if (K) { const n = K.s.length, f = clamp(K.t / K.d, 0, .9999) * n, i = Math.floor(f), u = f - i, ch = K.s[i] || 'e', M = VIS[ch.toLowerCase()] || VIS.e, nx = VIS[(K.s[i + 1] || 'm').toLowerCase()] || VIS.e, w = u > .72 ? (u - .72) / .28 * .5 : 0, P = ch !== ch.toLowerCase() && u < .24 ? VIS.m : null, a = clamp(K.a * 1.15, 0, 1.15), mk = x => P ? P[x] || 0 : lerp(M[x] || 0, nx[x] || 0, w); jw = Math.max(jw * .35, mk('jw') * (.35 + .85 * a)); ur = ur * .6 + mk('ur') * a; ll = ll * .5 + mk('ll') * a; co = co * .55 + mk('co') * (.35 + .65 * a); bo += (a - .5) * .28; bi += Math.max(0, a - .6) * .25; }
    // 眨眼：每 2–6 秒一次，累的時候更常；眼神：會飄，看到的方向跟頭有差就轉眼球
    this.bk -= dt * (1 + g('lid')); this.bt += dt; if (this.bk < 0) { this.bk = Math.random() < .14 ? .22 : 1.7 + Math.random() * 4.3; this.bt = 0; } const bt = this.bt, bl = bt < .06 ? bt / .06 : bt < .10 ? 1 : bt < .20 ? 1 - (bt - .10) / .10 : 0; this.st -= dt; if (this.st < 0) { this.st = .35 + Math.random() * 1.5; this.sx = (Math.random() - .5) * .55; this.sy = (Math.random() - .5) * .35; }
    let gx = this.sx * .55, gy = this.sy * .5; if (look && body) { const P = body.P, h = B.Head, x = look.x - P[h*3], y = look.y - P[h*3+1] - .09, z = look.z - P[h*3+2], D = body.D, o = h * 4; T[0] = -D[o]; T[1] = -D[o+1]; T[2] = -D[o+2]; T[3] = D[o+3]; const l = Math.hypot(x, y, z) || 1, R = this._r || (this._r = new Float32Array(4)); qrot(R, 0, T, 0, x / l, y / l, z / l); if (R[2] > 0) { gx = clamp(R[0] * 2.1, -1, 1) + this.sx * .25; gy = clamp(R[1] * 2.0, -1, 1) + this.sy * .2; } } const gk = 1 - damp(.022, dt); this.gx = lerp(this.gx || 0, clamp(gx + g('gx'), -1.1, 1.1), gk); this.gy = lerp(this.gy || 0, clamp(gy + g('gy'), -1, 1), gk);
    if (this.teeth) { const op = clamp(jw * 1.7 + Math.max(0, cu) * .62 + Math.max(0, ur) * .55 + Math.max(0, ll) * .3, 0, 1); E[5].x = 1 - op; jw = Math.max(0, jw - .30) * .62; cu = cu < 0 ? cu * .8 : cu * .16; co *= co < 0 ? .75 : .25; ur *= ur > 0 ? .12 : 1; ll *= ll > 0 ? .25 : 1; }   // 原本就笑開的臉：平常合起來，笑或講話才張開
    const lid = clamp(g('lid') + Math.max(0, -this.gy) * .22, 0, 1), cl = Math.max(lid, bl); if (!(jw + ur + ll + co + bi + bo + cu + sm + pf + this.gx + this.gy + cl < 99)) { v.fill(0); this.gx = this.gy = 0; this.talk = null; for (const q of E) q.set(0, 0, 0, 0); return; } E[0].set(cl, Math.max(cl, g('wk')), clamp(g('sq') + nz(.4, .9) * .04, 0, 1), clamp(g('wd') - bl, 0, 1)); E[1].set(bi, bo, clamp(g('fu'), 0, 1.2), g('as')); E[2].set(clamp(jw, 0, 1.1), 0, cu, co); E[3].set(this.gx, this.gy, clamp(g('ck'), 0, 1.1), clamp(pf, 0, 1.1)); E[4].set(ur, ll, sm, g('nw'));
  }
}
