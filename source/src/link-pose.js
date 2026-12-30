// 連線用：把一個人的姿勢壓成一小包（159 位元組），另一支手機照同一套骨架還原。
// 骨頭方向存「最小三個分量」（每根 4 位元組，誤差約 0.16 度），位置只存骨盆，其餘由骨長推出來，手腳不會被拉長。
import {NB,qmul,qrot,XP,smooth} from './skel.js';
export const PERSON = 159, HEAD = 62;
const Q = Math.SQRT1_2, T = new Float32Array(8);
export function packQuat(v, o, a, i) {
  let m = 0, b = 0; for (let k = 0; k < 4; k++) { const x = Math.abs(a[i + k]); if (x > b) { b = x; m = k; } }
  const s = a[i + m] < 0 ? -1 : 1; let r = m, sh = 2;
  for (let k = 0; k < 4; k++) if (k !== m) { const x = Math.max(-1, Math.min(1, a[i + k] * s / Q)); r |= Math.round((x + 1) * 511.5) << sh; sh += 10; }
  v.setUint32(o, r >>> 0, true);
}
export function readQuat(v, o, a, i) {
  const r = v.getUint32(o, true), m = r & 3; let sh = 2, n = 0;
  for (let k = 0; k < 4; k++) if (k !== m) { const x = (((r >>> sh) & 1023) / 511.5 - 1) * Q; a[i + k] = x; n += x * x; sh += 10; }
  a[i + m] = Math.sqrt(Math.max(0, 1 - n));
}
const i8 = x => Math.max(-127, Math.min(127, Math.round(x)));
const i16 = x => Math.max(-32767, Math.min(32767, Math.round(x)));
// x：{id, body, E, kit[5], yaw, vx, vz, jy, act, sta, flags}
export function packPerson(v, o, x) {
  const { D, P, fp } = x.body; v.setUint8(o, x.id); v.setInt16(o + 1, i16(P[0] * 1900), true); v.setInt16(o + 3, i16(P[1] * 8000), true); v.setInt16(o + 5, i16(P[2] * 1900), true); o += 7;
  for (let b = 0; b < NB; b++, o += 4) packQuat(v, o, D, b * 4);
  for (let h = 0; h < 2; h++) for (let i = 0; i < 13; i++) v.setInt8(o++, i8(fp[h][i] * 40));
  for (let e = 0; e < 6; e++) { const E = x.E && x.E[e]; v.setInt8(o++, E ? i8(E.x * 63) : 0); v.setInt8(o++, E ? i8(E.y * 63) : 0); v.setInt8(o++, E ? i8(E.z * 63) : 0); v.setInt8(o++, E ? i8(E.w * 63) : 0); }
  for (let i = 0; i < 5; i++) v.setInt8(o++, i8(x.kit[i] * 4000));
  v.setInt8(o++, i8(x.yaw / Math.PI * 127)); v.setInt8(o++, i8(x.vx * 14)); v.setInt8(o++, i8(x.vz * 14)); v.setUint8(o++, Math.min(255, x.jy * 100)); v.setUint8(o++, x.act); v.setUint8(o++, Math.round(x.sta * 255)); v.setUint8(o++, x.flags); v.setInt8(o++, i8(x.ox * 200)); v.setInt8(o++, i8(x.oz * 200)); return o;
}
export const blankPerson = () => ({ id: -1, root: new Float32Array(3), D: new Float32Array(NB * 4), fp: new Float32Array(26), E: new Float32Array(24), kit: new Float32Array(5), yaw: 0, vx: 0, vz: 0, jy: 0, act: 0, sta: 1, flags: 0, ox: 0, oz: 0 });
export function readPerson(v, o, x) {
  x.id = v.getUint8(o); x.root[0] = v.getInt16(o + 1, true) / 1900; x.root[1] = v.getInt16(o + 3, true) / 8000; x.root[2] = v.getInt16(o + 5, true) / 1900; o += 7;
  for (let b = 0; b < NB; b++, o += 4) readQuat(v, o, x.D, b * 4);
  for (let i = 0; i < 26; i++) x.fp[i] = v.getInt8(o++) / 40; for (let i = 0; i < 24; i++) x.E[i] = v.getInt8(o++) / 63; for (let i = 0; i < 5; i++) x.kit[i] = v.getInt8(o++) / 4000;
  x.yaw = v.getInt8(o++) / 127 * Math.PI; x.vx = v.getInt8(o++) / 14; x.vz = v.getInt8(o++) / 14; x.jy = v.getUint8(o++) / 100; x.act = v.getUint8(o++); x.sta = v.getUint8(o++) / 255; x.flags = v.getUint8(o++); x.ox = v.getInt8(o++) / 200; x.oz = v.getInt8(o++) / 200; return o;
}
// 兩包之間內插，寫進骨架
export function posePerson(body, a, b, u) {
  const { D, P } = body, off = body.c.off;
  for (let i = 0; i < NB * 4; i += 4) {
    const s = a.D[i] * b.D[i] + a.D[i + 1] * b.D[i + 1] + a.D[i + 2] * b.D[i + 2] + a.D[i + 3] * b.D[i + 3] < 0 ? -u : u, w = 1 - u; let n = 0;
    for (let k = 0; k < 4; k++) { const x = a.D[i + k] * w + b.D[i + k] * s; D[i + k] = x; n += x * x; } n = 1 / Math.sqrt(n || 1); for (let k = 0; k < 4; k++) D[i + k] *= n;
  }
  for (let k = 0; k < 3; k++) P[k] = a.root[k] + (b.root[k] - a.root[k]) * u;
  for (let k = 1; k < NB; k++) { const p = XP[k]; qrot(T, 0, D, p * 4, off[k * 3], off[k * 3 + 1], off[k * 3 + 2]); P[k * 3] = P[p * 3] + T[0]; P[k * 3 + 1] = P[p * 3 + 1] + T[1]; P[k * 3 + 2] = P[p * 3 + 2] + T[2]; }
  for (let h = 0; h < 2; h++) for (let i = 0; i < 13; i++) body.fp[h][i] = a.fp[h * 13 + i] + (b.fp[h * 13 + i] - a.fp[h * 13 + i]) * u;
}

// A linear chord between two snapshots either side of a bounce
// misses the floor. Split at the actual contact, keeping the same
// horizontal loss and gravity as ftBall. Interpolate poses as usual.
export function deliveryBall(a,b,u,p,r,g,frame,line){
  if(a.floorT===-128 || b.floorT<=a.floorT)return;
  const lo=a.floorT/300,hi=b.floorT/300,dt=hi-lo,t=lo+u*dt;
  if(lo<0 && (hi>0 || t>0)){
    const f=(Math.min(0,t)+.88*Math.max(0,t)-lo)/(Math.min(0,hi)+.88*Math.max(0,hi)-lo);
    p.x=a.bx+(b.bx-a.bx)*f;
    p.z=a.bz+(b.bz-a.bz)*f;
  }
  // Show ground contact on the nearest display frame, regardless
  // of network phase. Ease out the small time offset on the vertical
  // axis only. Neither the throw nor the catch should shift.
  let yTime=t;
  if(Math.abs(t)<.125 && frame>0 && frame<.042){
    if(!line.hit && t>=-frame*.5 && t<frame){
      line.shift=t;
      line.hit=true;
    }
    line.shift??=t-Math.round(t/frame)*frame;
    yTime-=line.shift*smooth(.125,.025,Math.abs(t));
  }
  // Times are quantized independently of heights. A time of zero
  // may arrive with a residual millimetre or two of elevation.
  if(yTime===0){p.y=r;return}
  if(lo>=0 || hi<0 && yTime<=0){
    const v=(yTime-lo)/dt;
    p.y=Math.max(r,a.by+(b.by-a.by)*v+.5*g*dt*dt*v*(1-v));
    return;
  }
  // One packet of prediction can reach impact before the first
  // rising sample. Use the same .84 restitution as the official.
  const down=(a.by-r)/-lo-g*lo*.5;
  const speed=yTime<=0?-down:hi>0?(b.by-r)/hi+g*hi*.5:.84*down;
  p.y=r+Math.max(0,yTime*(speed-g*yTime*.5));
}
