// 共用骨架與四元數工具（全部用扁平陣列，避免每格產生垃圾）
export const BONES = ['Hips','Spine','Chest','UpperChest','Neck','Head','LShoulder','LArm','LForeArm','LHand','RShoulder','RArm','RForeArm','RHand','LUpLeg','LLeg','LFoot','LToe','RUpLeg','RLeg','RFoot','RToe'];
export const PARENT = [-1,0,1,2,3,4,3,6,7,8,3,10,11,12,0,14,15,16,0,18,19,20];
export const NB = 22, NX = 44, NS = 56;   // NS：蒙皮用的矩陣數＝44 根骨頭＋輔助骨（肩：左 44 半轉、45 上臂不扭、46 上臂半扭，右 47、48、49；腋下 50、51；手肘半彎 52、53；膝蓋半彎 54、55）
export const B = Object.fromEntries(BONES.map((b, i) => [b, i]));
export const FING = ['Thumb','Index','Middle','Ring','Pinky'];
export const XP = PARENT.concat([B.LForeArm, B.RForeArm]);
for (const s of 'LR') for (const f of FING) XP.push(B[s + 'Hand'], XP.length);
export const MIRROR = BONES.map(b => B[b[0] === 'L' && /[A-Z]/.test(b[1]) ? 'R' + b.slice(1) : b[0] === 'R' && /[A-Z]/.test(b[1]) ? 'L' + b.slice(1) : b]);
export const LEG = .783;                                     // 動作資料的標準腿長
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const wrap = a => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };
export const damp = (hl, dt) => Math.pow(.5, dt / hl);         // 半衰期 → 保留比例
// ---- 四元數（xyzw） ----
// Finite court coordinates and unit quaternions fit comfortably in a
// double. Fixed arity avoids the variable-argument scaled norm per joint.
export const len2=(x,y)=>Math.sqrt(x*x+y*y);
export const len3=(x,y,z)=>Math.sqrt(x*x+y*y+z*z);
export const len4=(x,y,z,w)=>Math.sqrt(x*x+y*y+z*z+w*w);
export function qmul(o, i, a, j, b, k) { const ax = a[j], ay = a[j+1], az = a[j+2], aw = a[j+3], bx = b[k], by = b[k+1], bz = b[k+2], bw = b[k+3];
  o[i] = aw*bx + ax*bw + ay*bz - az*by; o[i+1] = aw*by - ax*bz + ay*bw + az*bx; o[i+2] = aw*bz + ax*by - ay*bx + az*bw; o[i+3] = aw*bw - ax*bx - ay*by - az*bz; }
export function qmulinv(o, i, a, j, b, k) { const ax = a[j], ay = a[j+1], az = a[j+2], aw = a[j+3], bx = -b[k], by = -b[k+1], bz = -b[k+2], bw = b[k+3];   // a·b⁻¹
  o[i] = aw*bx + ax*bw + ay*bz - az*by; o[i+1] = aw*by - ax*bz + ay*bw + az*bx; o[i+2] = aw*bz + ax*by - ay*bx + az*bw; o[i+3] = aw*bw - ax*bx - ay*by - az*bz; }
export function qinvmul(o, i, a, j, b, k) { const ax = -a[j], ay = -a[j+1], az = -a[j+2], aw = a[j+3], bx = b[k], by = b[k+1], bz = b[k+2], bw = b[k+3];   // a⁻¹·b
  o[i] = aw*bx + ax*bw + ay*bz - az*by; o[i+1] = aw*by - ax*bz + ay*bw + az*bx; o[i+2] = aw*bz + ax*by - ay*bx + az*bw; o[i+3] = aw*bw - ax*bx - ay*by - az*bz; }
export function qrot(o, i, q, j, x, y, z) { const qx = q[j], qy = q[j+1], qz = q[j+2], qw = q[j+3], tx = 2*(qy*z - qz*y), ty = 2*(qz*x - qx*z), tz = 2*(qx*y - qy*x);
  o[i] = x + qw*tx + qy*tz - qz*ty; o[i+1] = y + qw*ty + qz*tx - qx*tz; o[i+2] = z + qw*tz + qx*ty - qy*tx; }
export function qnorm(q, i) { const l = 1 / len4(q[i], q[i+1], q[i+2], q[i+3]); q[i] *= l; q[i+1] *= l; q[i+2] *= l; q[i+3] *= l; }
export function qnlerp(o, i, a, j, b, k, t) { const s = (a[j]*b[k] + a[j+1]*b[k+1] + a[j+2]*b[k+2] + a[j+3]*b[k+3]) < 0 ? -t : t, u = 1 - t;
  o[i] = a[j]*u + b[k]*s; o[i+1] = a[j+1]*u + b[k+1]*s; o[i+2] = a[j+2]*u + b[k+2]*s; o[i+3] = a[j+3]*u + b[k+3]*s; qnorm(o, i); }
export function qaxis(o, i, x, y, z, a) { const s = Math.sin(a / 2); o[i] = x*s; o[i+1] = y*s; o[i+2] = z*s; o[i+3] = Math.cos(a / 2); }
// 兩方向之間的最短旋轉
export function qbetween(o, i, ax, ay, az, bx, by, bz) { let x = ay*bz - az*by, y = az*bx - ax*bz, z = ax*by - ay*bx, w = len3(ax, ay, az) * len3(bx, by, bz) + ax*bx + ay*by + az*bz; if (w < 1e-7) { x = 0; y = 0; z = 1; w = 0; if (Math.abs(ax) < Math.abs(az)) { x = 1; z = 0; } } const l = 1 / len4(x, y, z, w); o[i] = x*l; o[i+1] = y*l; o[i+2] = z*l; o[i+3] = w*l; }
// 旋轉向量（log）與 exp
export function qlog(o, i, q, j) { let x = q[j], y = q[j+1], z = q[j+2], w = q[j+3]; if (w < 0) { x = -x; y = -y; z = -z; w = -w; } const s = len3(x, y, z), k = s < 1e-8 ? 2 : 2 * Math.atan2(s, w) / s; o[i] = x*k; o[i+1] = y*k; o[i+2] = z*k; }
export function qexp(o, i, x, y, z) { const a = len3(x, y, z), s = a < 1e-8 ? .5 : Math.sin(a / 2) / a; o[i] = x*s; o[i+1] = y*s; o[i+2] = z*s; o[i+3] = Math.cos(a / 2); }
