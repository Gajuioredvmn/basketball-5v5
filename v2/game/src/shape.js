import {len2} from './skel.js';
// 身體表面有多粗：從每個人的模型量出來（每段骨頭周圍 12 個方向、沿骨頭 7 段），
// 用來判斷球、手有沒有插進身體；插進去就沿表面推出來。也負責手指貼著球或籃框彎曲、手腕角度不超過真人範圍。
import {fingerSpread} from './hand-poses.js';
import { B, clamp, lerp, smooth, qmul, qinvmul, qrot, qexp, qbetween, qnorm } from './skel.js';
const NT = 7, NP = 12, T = new Float32Array(16);
// 段：[骨頭, 下一個關節（決定軸向與長度；null＝用指定向量）, 向量]
const SEGS = [[B.Hips, B.Spine], [B.Spine, B.Chest], [B.Chest, B.UpperChest], [B.UpperChest, B.Neck], [B.Neck, B.Head], [B.Head, null, [0, .2, 0]], [B.LUpLeg, B.LLeg], [B.LLeg, B.LFoot], [B.LFoot, B.LToe], [B.LToe, null, [0, 0, .08]], [B.RUpLeg, B.RLeg], [B.RLeg, B.RFoot], [B.RFoot, B.RToe], [B.RToe, null, [0, 0, .08]], [B.LArm, B.LForeArm], [B.LForeArm, B.LHand], [B.RArm, B.RForeArm], [B.RForeArm, B.RHand]];
export const TORSO_ = [0, 1, 2, 3, 4, 5], LEGS_ = [6, 7, 8, 9, 10, 11, 12, 13];
const irot = (o, q, i, x, y, z) => { const a = -q[i], b = -q[i+1], c = -q[i+2], w = q[i+3], tx = 2 * (b*z - c*y), ty = 2 * (c*x - a*z), tz = 2 * (a*y - b*x); o[0] = x + w*tx + b*tz - c*ty; o[1] = y + w*ty + c*tx - a*tz; o[2] = z + w*tz + a*ty - b*tx; return o; };
// Cache the fitted collision sizes with the bind pose. The court
// and close-up meshes share these measurements. Radii are in metres,
// indexed by the first joint of each segment, with no second scaling.
// Leave the free hem out of the thigh core. Its sweep is accounted
// for separately during the stride (see court-contact).
export function contactRadii(segs,k){
  const r=new Float32Array(20);
  function band(id,first,last,slack,lo,hi){
    const g=segs[id];
    if(!g)return;
    let m=0;
    for(let i=first*NP;i<(last+1)*NP;i++)m=Math.max(m,g.r[i]);
    if(m>0)r[g.b]=clamp(m+slack*k,lo*k,hi*k);
  }
  // Waist, lower and upper ribs, then the two clavicles.
  band(0,0,6,.014,.19,.241);
  band(1,0,6,.015,.18,.228);
  band(2,0,6,.016,.18,.226);
  band(3,4,6,.002,.13,.17);
  band(5,1,5,.008,.126,.165);
  for(const i of [6,10]){
    band(i,2,4,.021,.148,.184);
    band(i+1,2,4,.002,.076,.10);
  }
  for(const i of [14,16]){
    band(i,1,5,.011,.071,.099);
    band(i+1,1,5,.009,.054,.075);
  }
  return r;
}
// Use the actual shirt and both panels of the shorts. Dominant skin
// weights don't coincide with the cut of the pattern near the waistband.
// Work in the bind pose once; the existing bone segments then carry the
// surface through every turn and stride. Soft outer fabric can yield.
export function fitUniform(r,attrs,jp,H,k){
  const mask=attrs.aCl?.array;
  if(!mask||!jp)return r;
  const p=attrs.position.array,h=H/2.14;
  let first=0;
  while(first<mask.length && mask[first]!==192)first+=4;
  let waist=0,ribs=0,chest=0,strap=0,left=0,right=0;
  const wide=[0,0,0],front=[0,0,0],back=[0,0,0];   // 軀幹是扁的：左右、前、後各量一次
  for(let j=first/4*3;j<p.length;j+=3){
    const x=p[j],y=p[j+1],z=p[j+2],v=y/h;
    if(v<.94){
      // Each cuff pivots about its own thigh. The bridge over the fly
      // belongs to the waistband, not either of these moving panels.
      const i=x>0?42:54,t=clamp((jp[i+1]-y)/(jp[i+1]-jp[i+4]));
      const dx=x-jp[i]-t*(jp[i+3]-jp[i]);
      const dz=z-jp[i+2]-t*(jp[i+5]-jp[i+2]);
      const d=dx*dx+dz*dz;
      if(x>0)left=Math.max(left,d);
      else right=Math.max(right,d);
    }else if(v>1.14){
      const i=v<1.33?0:v<1.50?3:v<1.69?6:9;
      const dz=z-jp[i+2],d=x*x+dz*dz;
      if(i<9){const q=i/3;wide[q]=Math.max(wide[q],Math.abs(x));front[q]=Math.max(front[q],dz);back[q]=Math.max(back[q],-dz);}
      if(i===0)waist=Math.max(waist,d);
      else if(i===3)ribs=Math.max(ribs,d);
      else if(i===6)chest=Math.max(chest,d);
      else strap=Math.max(strap,d);
    }
  }
  function panel(j,m,play){
    if(m)r[j]=Math.max(r[j],Math.sqrt(m)+play*k);
  }
  r.dir=wide[0] && wide[1] && wide[2] ? [0,1,2].map(q=>[wide[q]+.022*k,front[q]+.016*k,back[q]+.016*k]) : null;
  panel(0,waist,.024);
  panel(1,ribs,.026);
  panel(2,chest,.025);
  panel(3,strap,-.024);
  panel(14,left,.023);
  panel(18,right,.023);
  return r;
}
// In the shared 2.14 m pattern the raised binding slopes towards
// the outside of the chest. Project both sides of the head onto it
// as the eyes turn. The nape reaches the opposite binding around 46
// degrees, the jaw around 65. Fit once alongside the limb radii.
export function collarClearance(pos,head,H){
  const k=H/2.14;
  if(!(k>0))return {jaw:0,nape:0};
  let clearance=0,rear=0;
  for(const n of head){
    const i=3*n,y=pos[i+1]/k;
    if(y>1.89)continue;
    const x=Math.abs(pos[i])/k,z=pos[i+2]/k;
    if(x>.045 && z<-.07){
      const side=.694*x-.72*(z+.043);
      rear=Math.max(rear,1.8215+.34*side-y);
    }
    if(x>.085 || z<.028)continue;
    const side=.42*x+.906*(z+.043);
    const gap=1.817+.35*side-y;
    if(gap>clearance)clearance=gap;
  }
  // Rotation is shared with the neck. Limit the compensations to
  // roughly eight and three degrees, in opposite directions.
  return {jaw:.14*Math.tanh(clearance/.0056),nape:.052*Math.tanh(rear/.003)};
}

export function buildShape(c, geo) {
  const pos = geo.attributes.position.array, ji = c.J0 || geo.attributes.skinIndex.array, wt = c.W0 || geo.attributes.skinWeight.array, n = geo.attributes.position.count, by = Array.from({ length: 44 }, () => []); for (let i = 0; i < n; i++) { let m = 0, b = 0; for (let j = 0; j < 4; j++) if (wt[i*4+j] > m) { m = wt[i*4+j]; b = ji[i*4+j]; } by[b].push(i); }
  const loc = (b, i, o) => { const x = pos[i*3] - c.jp[b*3], y = pos[i*3+1] - c.jp[b*3+1], z = pos[i*3+2] - c.jp[b*3+2]; qrot(o, 0, c.Ai, b*4, x, y, z); return o; }, v = new Float32Array(3);
  const segs = SEGS.map(([b, ch, vec]) => { const a = vec ? vec.map(q => q * c.k) : [c.off[ch*3], c.off[ch*3+1], c.off[ch*3+2]], L = Math.hypot(...a) || .05, u = a.map(q => q / L), e1 = Math.abs(u[0]) > .8 ? [0, 1, 0] : [1, 0, 0], d = e1[0]*u[0] + e1[1]*u[1] + e1[2]*u[2]; for (let q = 0; q < 3; q++) e1[q] -= u[q] * d; const l1 = Math.hypot(...e1); for (let q = 0; q < 3; q++) e1[q] /= l1; const e2 = [u[1]*e1[2] - u[2]*e1[1], u[2]*e1[0] - u[0]*e1[2], u[0]*e1[1] - u[1]*e1[0]];
    let t0 = 9, t1 = -9; const pts = []; for (const i of by[b]) { loc(b, i, v); const t = (v[0]*u[0] + v[1]*u[1] + v[2]*u[2]) / L, x = v[0]*e1[0] + v[1]*e1[1] + v[2]*e1[2], y = v[0]*e2[0] + v[1]*e2[1] + v[2]*e2[2]; pts.push([t, Math.atan2(y, x), Math.hypot(x, y)]); } if (pts.length < 4) return null; pts.sort((p, q) => p[0] - q[0]); t0 = pts[Math.floor(pts.length * .01)][0]; t1 = pts[Math.floor(pts.length * .99)][0];
    const r = new Float32Array(NT * NP); for (const [t, a2, l] of pts) { const x = clamp((t - t0) / (t1 - t0 || 1)) * (NT - 1), y = (a2 / 6.2832 + 1) % 1 * NP; for (const i of [Math.floor(x), Math.ceil(x)]) for (const j of [Math.floor(y) % NP, (Math.floor(y) + 1) % NP]) { const k = i * NP + j; if (l > r[k]) r[k] = l; } }
    for (let i = 0; i < NT; i++) for (let j = 0; j < NP; j++) if (!r[i*NP+j]) { let m = 0; for (let q = 1; q < NP && !m; q++) m = Math.max(r[i*NP+(j+q)%NP], r[i*NP+(j-q+NP)%NP]); r[i*NP+j] = m || .03; }
    let mx = 0; for (const q of r) mx = Math.max(mx, q); return { b, u, e1, e2, L, t0, t1, r, mx, rr: mx + Math.max(Math.abs(t0), Math.abs(t1)) * L }; });
  // 手掌貼球時，掌心的肉不插進球裡：量出每隻手的厚度
  // 手掌厚度（手骨座標，掌心朝 −Y）、手指長度與指腹厚度
  const hand = [0, 1].map(h => { const hb = h ? B.RHand : B.LHand, sg = h ? -1 : 1, k = c.k, vs = []; for (const i of by[hb]) { loc(hb, i, v); vs.push([v[0], v[1], v[2]]); } let py = -.010 * k; for (let q = 0; q < 14; q++) { const cx = .088 * k * sg, cy = py - .12, cz = .012 * k, ds = vs.map(p => .12 - Math.hypot(p[0] - cx, p[1] - cy, p[2] - cz)).filter(d => d > 0).sort((a, b) => b - a), m = ds.length ? ds[Math.min(ds.length - 1, Math.floor(vs.length * .012))] : 0; if (m < .003) break; py -= Math.max(.0015, m * .8); if (py < -.05 * k) { py = -.05 * k; break; } } const fg = []; for (let i = 0; i < 5; i++) { const kA = 24 + h * 10 + i * 2; let l2 = .03, t1 = .010, t2 = .010; for (const [j, q] of [[0, kA], [1, kA + 1]]) { const xs = [], yy = []; for (const m of by[q]) { loc(q, m, v); xs.push(v[0] * sg); yy.push(-v[1]); } if (xs.length > 5) { xs.sort((p, r) => p - r); yy.sort((p, r) => p - r); const e = xs[Math.floor(xs.length * .95)], th = clamp(yy[Math.floor(yy.length * .85)], .007, .015); if (j) { l2 = clamp(e, .018, .06); t2 = th; } else t1 = th; } } fg.push({ k: kA, l2, t1, t2 }); } // 每隻手各自取掌緣、手背和虎口的支撐點，補足碰撞球之間的空隙。
    const hull = new Set();
    if (vs.length) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let d = -1; d <= 1; d++) {
      if (!a && !b && !d) continue;
      let best = -Infinity, v;
      for (const pt of vs) {
        const dot = a*pt[0] + b*pt[1] + d*pt[2];
        if (dot > best) { best = dot; v = pt; }
      }
      hull.add(v);
    }
    const first = 24 + h*10, surface = by[hb].concat(...by.slice(first, first+10));
    return { py, fg, hull: [...hull], surface, forearm: by[hb-1].concat(by[22+h]) }; });
  // 身體表面的取樣點（軀幹、大腿、上臂根部）：貼身對抗時兩個人用真正的表面互相擋，剛好碰到、不插進去
  const skin=[],cell=new Map();
  for(let i=0;i<n;i++){
    const x=pos[i*3],y=pos[i*3+1]/c.k,z=pos[i*3+2];
    if(y<.26 || y>1.70 || Math.abs(x)>.34*c.k)continue;
    // 腿要繞著自己的軸取點。整個人一起繞的話，兩腿內側和膝蓋都取不到，膝蓋就會插進對方腿裡
    const leg=y<.90?(x>0?1:2):0,cx=leg?(leg===1?1:-1)*.10*c.k:0;
    const a=Math.round(Math.atan2(x-cx,z)/(leg?.62:.35)),h=Math.round(y/.085),key=leg*10000+(a+20)*100+h,d=(x-cx)**2+z*z,o=cell.get(key);
    if(!o || d>o[1])cell.set(key,[i,d]);
  }
  for(const [i] of cell.values()){let t=0;for(let q=0;q<4;q++)t+=wt[i*4+q];skin.push([pos[i*3],pos[i*3+1],pos[i*3+2],...[0,1,2,3].map(q=>ji[i*4+q]*16),...[0,1,2,3].map(q=>wt[i*4+q]/(t||1))]);}
  return { segs, hand, skin, collar: c.build?.parts ? collarClearance(pos,by[B.Head],c.H) : null,
    contact: c.build?.parts ? fitUniform(contactRadii(segs,c.k),geo.attributes,c.jp,c.H,c.k) : null };
}
// 點（半徑 R 的球）插進身體多深：把點往外推，回傳推了多少。idx＝檢查哪幾段；flat＝只往水平推
const q3 = [0, 0, 0], w3 = new Float32Array(3);
export function pushOut(S, body, p, R, idx, flat = false, it = 2) {
  const { P, D } = body; let tot = 0; for (let n = 0; n < it; n++) { let any = false; for (let nSeg=0;nSeg<idx.length;nSeg++) { const G = S.segs[idx[nSeg]]; if (!G) continue; const b = G.b; const dx = p[0] - P[b*3], dy = p[1] - P[b*3+1], dz = p[2] - P[b*3+2], rr = G.rr + R; if (dx*dx + dy*dy + dz*dz > rr * rr) continue; irot(q3, D, b*4, dx, dy, dz);
    const t = (q3[0]*G.u[0] + q3[1]*G.u[1] + q3[2]*G.u[2]) / G.L, tc = clamp(t, G.t0, G.t1), ax = q3[0] - G.u[0]*tc*G.L, ay = q3[1] - G.u[1]*tc*G.L, az = q3[2] - G.u[2]*tc*G.L;
    const bound=G.mx+R, d2=ax*ax+ay*ay+az*az; if(d2>bound*bound)continue;
    const d = Math.sqrt(d2) || 1e-5, x = ax*G.e1[0] + ay*G.e1[1] + az*G.e1[2], y = ax*G.e2[0] + ay*G.e2[1] + az*G.e2[2], u = clamp((tc - G.t0) / (G.t1 - G.t0 || 1)) * (NT - 1), v = (Math.atan2(y, x) / 6.2832 + 1) % 1 * NP, i = Math.min(NT - 2, Math.floor(u)), j = Math.floor(v) % NP, j2 = (j + 1) % NP, f = u - i, g = v - Math.floor(v), r = (G.r[i*NP+j] * (1-g) + G.r[i*NP+j2] * g) * (1-f) + (G.r[(i+1)*NP+j] * (1-g) + G.r[(i+1)*NP+j2] * g) * f, pen = r + R - d;
    if (pen <= 0) continue; qrot(w3, 0, D, b*4, ax / d, ay / d, az / d); let nx = w3[0], ny = w3[1], nz = w3[2]; if (flat) { const h = len2(nx, nz); if (h > .25) { const q = Math.min(1 / h, 1.7); nx *= q; nz *= q; ny = 0; } } p[0] += nx * pen; p[1] += ny * pen; p[2] += nz * pen; tot += pen; any = true; } if (!any) break; } return tot; }
// 點（半徑 R）離身體表面多深（只量、不推）；沒插進去回傳 0 或負值不計
export function depth(S, body, px, py, pz, R, idx) {
  const { P, D } = body; let m = 0; for (let nSeg=0;nSeg<idx.length;nSeg++) { const G = S.segs[idx[nSeg]]; if (!G) continue; const b = G.b, dx = px - P[b*3], dy = py - P[b*3+1], dz = pz - P[b*3+2], rr = G.rr + R; if (dx*dx + dy*dy + dz*dz > rr * rr) continue; irot(q3, D, b*4, dx, dy, dz);
    const t = (q3[0]*G.u[0] + q3[1]*G.u[1] + q3[2]*G.u[2]) / G.L, tc = clamp(t, G.t0, G.t1), ax = q3[0] - G.u[0]*tc*G.L, ay = q3[1] - G.u[1]*tc*G.L, az = q3[2] - G.u[2]*tc*G.L;
    const bound=G.mx+R, d2=ax*ax+ay*ay+az*az; if(d2>bound*bound)continue;
    const d = Math.sqrt(d2);
    const x = ax*G.e1[0] + ay*G.e1[1] + az*G.e1[2], y = ax*G.e2[0] + ay*G.e2[1] + az*G.e2[2], u = clamp((tc - G.t0) / (G.t1 - G.t0 || 1)) * (NT - 1), v = (Math.atan2(y, x) / 6.2832 + 1) % 1 * NP, i = Math.min(NT - 2, Math.floor(u)), j = Math.floor(v) % NP, j2 = (j + 1) % NP, f = u - i, g = v - Math.floor(v), r = (G.r[i*NP+j] * (1-g) + G.r[i*NP+j2] * g) * (1-f) + (G.r[(i+1)*NP+j] * (1-g) + G.r[(i+1)*NP+j2] * g) * f, pen = r + R - d; if (pen > m) m = pen; } return m; }
// 手腕：相對前臂的彎曲（往掌心＋／往手背−）與左右偏，超過真人範圍就收回來
// 手腕角度不超過真人範圍。用「手掌自己的座標」看前臂在哪個方向：沿手背／掌心那個面彎＝背屈（往手背，最多 ext）與掌屈（往掌心，最多 flex），往旁邊歪＝側偏（最多 dev）。
// 以前是用前臂骨頭的座標量，可是前臂骨頭本身不會跟著手掌翻轉（翻轉交給蒙皮的輔助骨），投籃、運球這種手掌轉了 90 度的姿勢，真正的屈伸就被當成側偏、只准 22 度——手腕幾乎是直的，托球不後仰、出手不下壓
export function limitWrist(D, h, ext, flex, dev = .38) {
  const fo = (h ? B.RForeArm : B.LForeArm) * 4, ha = (h ? B.RHand : B.LHand) * 4, sg = h ? -1 : 1; qrot(T, 0, D, fo, sg, 0, 0); irot(T, D, ha, T[0], T[1], T[2]); const cx = T[0], cy = T[1], cz = T[2], x = cx * sg, f = Math.atan2(cy, x), v = Math.asin(clamp(cz, -1, 1)), f2 = clamp(f, -ext, flex), v2 = clamp(v, -dev, dev); if (Math.abs(f - f2) + Math.abs(v - v2) < .004) return 0;
  const cv = Math.cos(v2), nx = Math.cos(f2) * cv * sg, ny = Math.sin(f2) * cv, nz = Math.sin(v2); qbetween(T, 8, nx, ny, nz, cx, cy, cz); T[12] = D[ha]; T[13] = D[ha+1]; T[14] = D[ha+2]; T[15] = D[ha+3]; qmul(D, ha, T, 12, T, 8); qnorm(D, ha); return Math.abs(f - f2) + Math.abs(v - v2); }
// 手指貼著物體彎：dist(x,y,z)＝手骨座標裡某一點離物體表面多遠；每一節彎到指腹剛好碰到為止
const QA = new Float32Array(4), QB = new Float32Array(4), O3 = new Float32Array(3), M3 = new Float32Array(3);
export function conform(S, c, h, f, dist, o = {}) {
  const sg = h ? -1 : 1, H = S.hand[h], off = c.off, lo = o.lo ?? -.32, h1 = o.h1 ?? 1.25, h2 = o.h2 ?? 1.7;
  const nom = o.nom === undefined ? .22 : o.nom; let ox, oy, oz;
  for (let i = 1; i < 5; i++) { const F = H.fg[i], k = F.k * 3, ax = off[k], ay = off[k+1], az = off[k+2], bx = off[k+3], by = off[k+4], bz = off[k+5], sp = fingerSpread(f,i)*sg;
    const P2 = a2 => { qexp(QB, 0, 0, 0, -a2 * sg); T[4] = QA[0]; T[5] = QA[1]; T[6] = QA[2]; T[7] = QA[3]; qmul(T, 0, T, 4, QB, 0); qrot(O3, 0, T, 0, F.l2 * sg, 0, 0); return Math.min(dist(ox + O3[0], oy + O3[1], oz + O3[2]), dist(ox + O3[0] * .5, oy + O3[1] * .5, oz + O3[2] * .5)) - F.t2; };
    const P1 = a => { qexp(QA, 0, 0, sp, -a * sg); qrot(M3, 0, QA, 0, bx, by, bz); ox = ax + M3[0]; oy = ay + M3[1]; oz = az + M3[2]; const d = Math.min(dist(ox, oy, oz), dist(lerp(ax, ox, .55), lerp(ay, oy, .55), lerp(az, oz, .55))) - F.t1; return nom == null ? d : Math.min(d, P2(nom)); };
    let a = lo; const N = o.scan || 7; { let good = lo, bad = null; for (let n = 1; n <= N; n++) { const t = lo + (h1 - lo) * n / N; if (P1(t) < 0) { bad = t; break; } good = t; } if (bad != null) for (let n = 0; n < 5; n++) { const m = (good + bad) / 2; if (P1(m) < 0) bad = m; else good = m; } a = good; } P1(a);
    let good = 0, bad = null; for (let n = 1; n <= N; n++) { const t = h2 * n / N; if (P2(t) < 0) { bad = t; break; } good = t; } if (bad != null) for (let n = 0; n < 5; n++) { const m = (good + bad) / 2; if (P2(m) < 0) bad = m; else good = m; } const q = o.k ?? 1; f[3+i] += (a - f[3+i]) * q; f[7+i] += (good - f[7+i]) * q; }
  // 拇指：從包住到張開，挑第一個不會插進去的
  const F=H.fg[0],k=F.k*3;
  let best=0,bd=-9;
  for(let n=0;n<=5;n++){
    const u=n/5,e0=lerp(.16,-.10,u),e1=lerp(-.22,-.72,u),e2=lerp(.24,-.28,u),e3=lerp(.20,-.05,u);
    qexp(QA,0,e0,e1*sg,-e2*sg);
    qrot(M3,0,QA,0,off[k+3],off[k+4],off[k+5]);
    const jx=off[k]+M3[0],jy=off[k+1]+M3[1],jz=off[k+2]+M3[2];
    qexp(QB,0,0,e3*.8*sg,-e3*.5*sg);
    qmul(T,0,QA,0,QB,0);
    // The new thumb pad lies along the oblique phalanx, at 80% of
    // the joint-to-tip offset. Use the same axis as the surface.
    if(c.build?.hands)qrot(O3,0,T,0,.025*sg,-.0032,.016);
    else qrot(O3,0,T,0,F.l2*sg,0,0);
    const d=Math.min(dist(jx,jy,jz)-F.t1,dist(jx+O3[0],jy+O3[1],jz+O3[2])-F.t2);
    if(d>bd){bd=d;best=u;}
    if(d>=0){best=u;break;}
  }
  f[0] = lerp(.16, -.10, best); f[1] = lerp(-.22, -.72, best); f[2] = lerp(.24, -.28, best); f[3] = lerp(.20, -.05, best);
}

const CORE=[...TORSO_,...LEGS_];
// a 的表面點插進 b 的身體最深多少（公尺）
export function surfaceDepth(a,b){
  const L=a.S?.skin,M=a.body.sk?.data,P=b.body.P;let m=0;
  if(!L || !M || !b.S)return 0;
  for(const v of L){
    let x=0,y=0,z=0;
    for(let q=0;q<4;q++){const w=v[7+q];if(!w)continue;const o=v[3+q];x+=w*(M[o]*v[0]+M[o+4]*v[1]+M[o+8]*v[2]+M[o+12]);y+=w*(M[o+1]*v[0]+M[o+5]*v[1]+M[o+9]*v[2]+M[o+13]);z+=w*(M[o+2]*v[0]+M[o+6]*v[1]+M[o+10]*v[2]+M[o+14]);}
    if((x-P[0])**2+(z-P[2])**2>.42)continue;
    const d=depth(b.S,b.body,x,y,z,0,CORE);if(d>m)m=d;
  }
  return m;
}

