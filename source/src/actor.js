import {len2,len3} from './skel.js';
import {finishPass,rollPassWrist,settleGrip,recoverGuide} from './pass-motion.js';
import {counterSwing} from './finish-motion.js';
import {softenWrist} from './wrist-control.js';
import {yieldArm} from './court-contact.js';
import {balanceGaze} from './neck.js';
import {shapeHand,accentHands} from './expression-motion.js';
import {unfoldElbow,clearKit,sweepSleeveless,clearWaist} from './body-motion.js';
// 球員演出層：持球／運球的球路、手臂 IK、手指、視線，疊在動作核心之上
import { overheadPole, gatherGuide, followPalm } from './arm-motion.js';
import { BOARD_X, RIM_H, RIM_R } from "./const.js";
import { B, clamp, lerp, smooth, wrap, damp, qmul, qinvmul, qmulinv, qrot, qnorm, qnlerp, qbetween, qaxis } from './skel.js';
import { buildShape, pushOut, depth, limitWrist, conform, TORSO_, LEGS_ } from './shape.js'; import { Body } from './chars.js'; import { Animator } from './animator.js';
export const BR = .12; const G = 9.81, T = new Float32Array(16), PO = [[.088, -.022, .012], [-.088, -.022, .012]];
const H1 = new Float32Array(8), H2 = new Float32Array(8), QID = new Float32Array([0, 0, 0, 1]);
const handQuat=H2.subarray(0,4),turnQuat=T.subarray(4,8),swingQuat=T.subarray(8,12);
// 由骨頭方向 d 與本地 Y 軸方向 n 組出旋轉；sg：左手骨頭朝本地 +X、右手朝 −X
function basis(o, i, sg, dx, dy, dz, nx, ny, nz) { const ax = dx * sg, ay = dy * sg, az = dz * sg; let q = ax*nx + ay*ny + az*nz; nx -= ax*q; ny -= ay*q; nz -= az*q; const l = 1 / (len3(nx, ny, nz) || 1); nx *= l; ny *= l; nz *= l; const cx = ay*nz - az*ny, cy = az*nx - ax*nz, cz = ax*ny - ay*nx, t = ax + ny + cz; let x, y, z, w; if (t > 0) { const s = Math.sqrt(t + 1) * 2; w = s / 4; x = (nz - cy) / s; y = (cx - az) / s; z = (ay - nx) / s; } else if (ax > ny && ax > cz) { const s = Math.sqrt(1 + ax - ny - cz) * 2; w = (nz - cy) / s; x = s / 4; y = (nx + ay) / s; z = (cx + az) / s; } else if (ny > cz) { const s = Math.sqrt(1 + ny - ax - cz) * 2; w = (cx - az) / s; x = (nx + ay) / s; y = s / 4; z = (cy + nz) / s; } else { const s = Math.sqrt(1 + cz - ax - ny) * 2; w = (ay - nx) / s; x = (cx + az) / s; y = (cy + nz) / s; z = s / 4; } o[i] = x; o[i+1] = y; o[i+2] = z; o[i+3] = w; }
const handProbes=[[.02,-.008],[.09,-.012],[.165,-.012]];
const BODY_ = [...LEGS_, ...TORSO_], SELF_ = [0, 1, 2, 3, 6, 7, 10, 11], ARM_ = [0, 1, 2, 3, 4, 5, 6, 10], UPA_ = [0, 1, 2], FT_ = [.30, .58, .86], FR_ = [.041, .037, .031], SW_ = [.2, -.2, .4, -.4, .65, -.65, .95, -.95, 1.35, -1.35, 1.8, -1.8], RC_ = [[0, 0, .012, .027], [0, 0, -.012, .027], [.04, -.003, .024, .022], [.04, -.003, -.020, .022], [.08, -.003, .032, .019], [.08, -.003, .004, .019], [.08, -.003, -.026, .019], [.115, 0, .028, .015], [.12, 0, 0, .015], [.11, 0, -.03, .015], [.155, .004, .018, .012], [.155, .004, -.012, .012]], WL = [.98, .87];   // 手腕：往手背最多 56 度、往掌心最多 50 度
const AM_ = { rest: 3.6, ready: 6, low: 7, drib: 7.5, recv: 7, hold: 5, tri: 5, free: 5.5 };   // 各種狀態的加速度上限（公尺／秒平方），真人籃球員大約就這個範圍
// 站直時胸腹前面離肩膀中心多遠（從身體表面的點量，抱胸時手臂才會貼著衣服）
function chestZ(c, kk) { if (c.fz0 != null) return c.fz0; const J = c.jp, A = c.geo0.attributes.position, sy = (J[22] + J[34]) / 2 - .235 * kk, sz = (J[23] + J[35]) / 2, L = []; for (let i = 0; i < A.count; i++) if (Math.abs(A.getX(i)) < .11 * kk && Math.abs(A.getY(i) - sy) < .05 * kk) L.push(A.getZ(i) - sz); L.sort((a, b) => b - a); return c.fz0 = L.length ? L[Math.floor(L.length * .04)] / kk : .12; }
const SET_ = globalThis.__actset || {};   // 測試時可以從外面調的參數
// 手臂線段（上臂 j=0、前臂 j=1）方向的平順，走一步＝1/60 秒：往目標 (x,y,z) 跟過去，加速度與速度有上限，長度不變。
// (a,b,c)＝目前的方向向量、(vx,vy,vz)＝上一步的位移；amount＝平順的比重（灌籃手鎖在框上時是 0）。結果寫進 out
const N3 = new Float64Array(3);
const bentAngles=[0,0,0,.3,-.3,.6,-.6,.95,-.95,1.35,-1.35,1.8,-1.8];
// Only the first three elbow candidates on an already bent arm vary.
const elbowCos=[SW_.map(Math.cos),bentAngles.map(Math.cos)];
const elbowSin=[SW_.map(Math.sin),bentAngles.map(Math.sin)];
// Share the hot surface scan between shoulder rolls and elbow adjustments.
// Stop as soon as one pad rules out this candidate.
function padClearanceSq(points,size,dx,dy,dz,min){
  let r=Infinity;
  for(let i=0;i<size;i+=3){
    const x=points[i]+dx,y=points[i+1]+dy,z=points[i+2]+dz;
    r=Math.min(r,x*x+y*y+z*z);
    if(r<min)break;
  }
  return r;
}
function armDepth(S,body,fitted,kk,elbowR,upperR,sx,sy,sz,WX,WY,WZ,X,Y,Z,limit){
  let m=depth(S,body,X,Y,Z,elbowR,ARM_);
  for(let i=0;i<3 && m<limit;i++){
    const t=FT_[i];
    m=Math.max(m,depth(S,body,X+(WX-X)*t,Y+(WY-Y)*t,Z+(WZ-Z)*t,FR_[i]*kk,ARM_));
  }
  if(fitted && m<limit)m=Math.max(m,depth(S,body,sx+(X-sx)*.47,sy+(Y-sy)*.47,sz+(Z-sz)*.47,.079,UPA_));
  if(m<limit)m=Math.max(m,depth(S,body,sx+(X-sx)*.71,sy+(Y-sy)*.71,sz+(Z-sz)*.71,upperR,UPA_));
  return m;
}

function armStep(j, len, x, y, z, a, b, c, vx, vy, vz, amount, out, follow, free) {
  // Free arms need room to brake before the next pose. Resolve motion
  // along the tangent to the arm's arc; a large radial error must not
  // consume the entire acceleration budget. Contact targets retain their
  // original solver so this never retimes the dribble or release.
  const accel=(1-.29*follow)*(j?.126:.096)*len;
  let ax,ay,az;
  if(free){
    const inv=1/(a*a+b*b+c*c||1),proj=(x*a+y*b+z*c)*inv;
    const tx=x-proj*a,ty=y-proj*b,tz=z-proj*c;
    const tangent=len3(tx,ty,tz),distance=len*Math.atan2(tangent,proj*len);
    const speed=Math.min(distance*(.66-.22*follow),Math.sqrt(1.36*accel*distance));
    const aim=speed/(tangent||1);
    const radial=(vx*a+vy*b+vz*c)*inv;
    vx-=radial*a;vy-=radial*b;vz-=radial*c;
    ax=tx*aim-vx;ay=ty*aim-vy;az=tz*aim-vz;
  }else{
    ax=(x-a)*.72-vx*.76;ay=(y-b)*.72-vy*.76;az=(z-c)*.72-vz*.76;
  }
  const gain=Math.min(1,accel/(len3(ax,ay,az)||1));
  const sx=vx+ax*gain, sy=vy+ay*gain, sz=vz+az*gain;
  const step=Math.min(1,(j?.31:.245)*len/(len3(sx,sy,sz)||1));
  const pu=lerp(x,a+sx*step,amount), pv=lerp(y,b+sy*step,amount), pw=lerp(z,c+sz*step,amount);
  const m=len/(len3(pu,pv,pw)||len);
  out[0]=pu*m; out[1]=pv*m; out[2]=pw*m;
}
// 同一根手指先屈掌指關節，再屈指間關節。指尖越過鐵圈才合攏，
// 完全承重時維持既有的接觸解，鬆手清框後再回到微彎的手形。
const DUNK_CUP=[.12,-.49,.22,.25,.32,.30,.38,.35,.44,.46,.51,.55,.078];
const DUNK_ROLL=[.05,-.37,.12,.15,.25,.20,.25,.14,.38,.34,.35,.30,.03];
const DUNK_CLEAR=[.02,-.5,-.1,0,.08,.08,.08,.08,.12,.12,.12,.12,.03];
const DUNK_RAIL=[.02,-.5,-.1,0,.82,.64,.83,.31,1.18,.95,1.22,.65,.03];
const DUNK_REST=[.1,-.39,.12,.18,.18,.22,.29,.37,.26,.31,.40,.49,.057];
function dunkFingers(fp, roll, t, left, exit, weight, trail) {
  for (let i=0;i<13;i++) {
    const finger = (i-4)&3;
    const delay = i<4 || i===12 ? 0 : .005*finger + (i>=8 ? .009 : 0) + .004*trail;
    const open = smooth(delay, .061+delay, t);
    // 承重從中間兩指向外傳，離框時讓小指先鬆開。
    const load = delay + (finger===0 ? .009 : 0);
    const close = smooth(.08+load, .15+load, t) * smooth(.015+delay, .084+delay, left);
    const cup = lerp(DUNK_CUP[i], DUNK_ROLL[i], smooth(.24, .9, roll-delay*4+trail*.04));
    const rail = lerp(DUNK_CLEAR[i], DUNK_RAIL[i], close);
    const relax = smooth(.049+delay, .163+delay, exit);
    fp[i]=lerp(fp[i],lerp(lerp(cup,rail,open), DUNK_REST[i],relax),weight);
  }
}
export class Actor {
  // Reserve the same slots for both teams and the bench, regardless of
  // which action runs first. Keep the scratch buffers themselves lazy.
  av; near; lkw; hd; hands; fix; fixU; fold; hook; maxWarp; path; rim; seat;
  palmCarry; beforeContact; contactPose; contactOffsets; preStep; dunkPose; unhookAge;
  landingSight; scoreAge; scoreHand; snapT; rimBasis; overheadGuide;
  bm; bsh; csN; fs; fw; fz; hq; hyS; inCarry; pa; pole; poleW; sl;
  _a; _bc; _bf; _bp; _c; _cf3; _cp; _d; _f; _fa; _ff; _fg; _fold12; _fq;
  _g; _ih; _lo; _nq; _p; _pa; _pb; _pp; _pv3; _q; _r; _t0; _t1;
  // 我以前為舊模型加的幾層手臂處理（放手時手掌淡出、換握法沿球面滑、手肘方向限速）：Blender 新球員（body.c.build.parts）已經有 steadyArms 做整隻手臂的平順，
  // 兩層疊在一起手會跟不上球（運球時手掌離球 >6 公分的格從約 1% 變 2～3%），所以新球員不用；舊模型（工作人員、?legacyRoster）照舊。window.NOCS／NOPL：測試時強制關掉
  get noCS() { return !!(window.NOCS || this.body.c.build?.parts); }
  get noPL() { return !!(window.NOPL || this.body.c.build?.parts); }
  constructor(db, char, mat, sets, seed = 0) {
    this.db = db; this.body = new Body(char, mat); this.an = new Animator(db, this.body, sets, seed); this.k = this.an.k; this.sets = sets; this.hand = 1; this.mode = 'free';
    this.bl = { on: false, m: 'none', x: 0, y: 1, z: 0, ox: 0, oy: 0, oz: 0, fly: false, up: false, spin: 0, h: 1 }; this.look = null; this.ly = 0; this.lp = 0; this.reach = [null, null]; this.rw = [0, 0]; this.rp = [new Float32Array(3), new Float32Array(3)]; this.ev = null; this.fp = ['relax', 'relax']; this.holdW = 0; this.last = [new Float32Array(8), new Float32Array(8)]; this.rn = [null, null]; this.ar = new Float32Array(24); this.arOK = false; this.hp = new Float32Array(3); this.time = 0; this.pe = [new Float32Array(12), new Float32Array(12)]; this.ro = [new Float32Array(3), new Float32Array(3)]; this.rq = [new Float32Array([0, 0, 0, 1]), new Float32Array([0, 0, 0, 1])]; this.hdq = [new Float32Array([0, 0, 0, 1]), new Float32Array([0, 0, 0, 1])]; this.rw0 = new Float32Array(14); this.roh = .06; this.hf = [0, 0]; this.sid = '';
    const o = char.off; this.aA = len3(o[B.LForeArm*3], o[B.LForeArm*3+1], o[B.LForeArm*3+2]); this.aB = len3(o[B.LHand*3], o[B.LHand*3+1], o[B.LHand*3+2]); const S = this.S = char.shape || (char.shape = buildShape(char, char.geo0)); this.po = PO.map((p, h) => [p[0] * this.k, S.hand[h].py, p[2] * this.k]); this.tmp = {}; this.bo = [0, 0, 0]; this.cf = [0, 0]; this.wl = null; this.hv = [[0, 0, 0], [0, 0, 0]]; this.gw = [0, 0]; this.gn = [0, 0]; this.dt_ = 0;
  }
  get x() { return this.an.root.x; } get z() { return this.an.root.z; } get yaw() { return this.an.root.yaw; }
  setMode(m) { this.an.goal.am = AM_[m] || 6; const s = m === 'drib' ? (this.hand ? 'dribR' : 'dribL') : m; if (this.an.set !== this.sets[s]) { this.an.set = this.sets[s]; if (!this.an.act) this.an.want = true; } this.mode = m; }
  // ---- 球權 ----
  take(x, y, z, m) {
    // 接傳球時先沿用迎球的掌心方向，約六格內再轉到雙手持球姿勢。
    this.receiveT = m === 'hold' && (this.mode === 'recv' || Math.min(...this.rw) > .4) ? .20 : 0;
    // The new pass already supplies an absolute ball position. Any
    // offset used to clear the torso belongs to the previous possession.
    // Consume the intercept once. A bent, loaded arm needs time to
    // open the second hand before transitioning to the recorded grip.
    this.catchGive=!!(this.receiveT && this.pendingGive);this.pendingGive=false;
    if(this.receiveT){
      this.bo.fill(0);
      // Do not carry the elbow room of a standing hold across a flight.
      if(this.an.receiveDrop<=.045)this.bm=0;
      if(this.po && this.body.c.build?.parts){
        const previous=this.catchHands??=new Float32Array(17);
        const D=this.body.D;
        for(let j=0;j<4;j++){
          previous[9+j]=D[4*B.LHand+j];
          previous[13+j]=D[4*B.RHand+j];
        }
        previous[6]=x;previous[7]=y;previous[8]=z;
        for(let h=0;h<2;h++)this.palm(h,previous,h*3);
      }
    }
    const b = this.bl; b.on = true; b.m = m; b.impact=null; b.rollX=b.rollZ=0; b.ox = b.oy = b.oz = 0; b.x = x; b.y = y; b.z = z; b.fly = false; b.fresh = .001; b.src = ''; b.h = -1; this.hq = 0; if (this.bsh) this.bsh.fill(0); this.gw[0] = Math.max(this.gw[0], this.rw[0]); this.gw[1] = Math.max(this.gw[1], this.rw[1]); this.rw[0] = this.rw[1] = 0; if (!this.noCS && m === 'hold' && this.nearBall(x, y, z) === 2) this.holdW = 0; }   // 接到球：手改成跟著球走，不再停在剛剛伸手的位置。兩隻手本來就在球上（伸手接到的）→ 從手現在的位置握起，再慢慢換成標準的持球姿勢，不會接到的那一格手就跳到另一個位置
  // 球離手：手先留在剛剛握球的位置再慢慢回到動作本身的姿勢（不然會彈一下）。但如果動作本身的手本來就在球上（L[7]＝這一格為了貼球把手掌移了多遠，很小），就不用留——直接照動作走，出手後手臂才會俐落地伸直、手腕才甩得下去
  drop(shot, hl) { this.rhl = hl || .09; if (this.bl.on && !shot && !this.noCS) { for (let h = 0; h < 2; h++) { const L = this.last[h]; if (L[6] > .3 && !this.reach[h]) this.letGo(h, hl ? Math.max(hl, .045) : .06); L[6] = 0; } } else if (this.bl.on) for (let h = 0; h < 2; h++) { const L = this.last[h], w = L[6] * clamp((L[7] - (shot ? .04 : .012)) / .05, 0, 1); if (L[6] > .3 && w > .06 && this.rw[h] < w) { this.rp[h][0] = L[0]; this.rp[h][1] = L[1]; this.rp[h][2] = L[2]; this.rw[h] = w; this.rn[h] = [L[3], L[4], L[5]]; } L[6] = 0; } this.bl.on = false; this.bl.m = 'none'; this.bl.fly = false; }
  palm(h, o, i = 0) { const b = this.body, k = h ? B.RHand : B.LHand, p = this.po[h]; qrot(T, 0, b.D, k*4, p[0], p[1], p[2]); o[i] = b.P[k*3] + T[0]; o[i+1] = b.P[k*3+1] + T[1]; o[i+2] = b.P[k*3+2] + T[2]; return o; }
  inHand(h, o) { const p = this._p || (this._p = new Float32Array(3)); this.palm(h, p); qrot(T, 0, this.body.D, (h ? B.RHand : B.LHand) * 4, 0, -1, 0); let x = T[0] * .55, y = T[1] * .55 - .45, z = T[2] * .55; const l = len3(x, y, z) || 1; o[0] = p[0] + x / l * BR; o[1] = p[1] + y / l * BR; o[2] = p[2] + z / l * BR; return o; }
  // 球還在身上、但某隻手這一格不握了（運球把球拍下去的那隻手、開始運球時的另一隻手）：手本來被球帶離了動作本身的位置，這個差距用零點一秒左右慢慢歸零，手照著動作繼續走，不會一格彈回去
  letGo(h, hl) { const e = this.pe[h], O = this.ro[h], Q = this.rq[h], H = this.hdq[h]; O[0] = e[8]; O[1] = e[9]; O[2] = e[10]; Q[0] = H[0]; Q[1] = H[1]; Q[2] = H[2]; Q[3] = H[3]; this.roh = hl; }
  relFade(dt) { const e = damp(this.roh || .06, dt), P = this.body.P, D = this.body.D, yw = this.an.root.yaw, cs = Math.cos(yw), sn = Math.sin(yw); for (let h = 0; h < 2; h++) { const O = this.ro[h], Q = this.rq[h], turned = Math.abs(Q[3]) < .99995; if (!(O[0] || O[1] || O[2] || turned)) continue; if (this.reach[h] || this.fr_) { O[0] = O[1] = O[2] = 0; Q[0] = Q[1] = Q[2] = 0; Q[3] = 1; continue; }
      const k = h ? B.RHand : B.LHand, w = k * 3, k4 = k * 4, g = 1 - clamp(this.last[h][6]); if (g > .02) { if (O[0] || O[1] || O[2]) this.armIK(h, P[w] + (cs * O[0] + sn * O[2]) * g, P[w+1] + O[1] * g, P[w+2] + (-sn * O[0] + cs * O[2]) * g, 1); if (turned) { qnlerp(T, 0, QID, 0, Q, 0, g); T[4] = D[k4]; T[5] = D[k4+1]; T[6] = D[k4+2]; T[7] = D[k4+3]; qmul(D, k4, T, 0, T, 4); qnorm(D, k4); } }
      O[0] *= e; O[1] *= e; O[2] *= e; if (Math.abs(O[0]) + Math.abs(O[1]) + Math.abs(O[2]) < 2e-3) O[0] = O[1] = O[2] = 0; if (turned) { qnlerp(Q, 0, Q, 0, QID, 0, 1 - e); if (Math.abs(Q[3]) > .9998) { Q[0] = Q[1] = Q[2] = 0; Q[3] = 1; } } } }
  update(dt, finish = false) {
    const an = this.an, b = this.body, bl = this.bl, fresh = an.fresh, hx = b.P[0], hy = b.P[1], hz = b.P[2]; { const Q = this.hq0 ||= new Float32Array(8); for (let i = 0; i < 4; i++) { Q[i] = b.D[B.LHand * 4 + i]; Q[i + 4] = b.D[B.RHand * 4 + i]; } }   /* 上一格兩隻手掌的方向：動作剛開始的那一格也要從這裡慢慢轉過去 */ an.bq = bl.on && bl.m === 'drib' ? bl : null; an.update(dt); b.rhythm(dt, fresh); for (let h = 0; h < 2; h++) if (!this.reach[h] && this.rw[h] > .02) { const p = this.rp[h]; p[0] += b.P[0] - hx; p[1] += (b.P[1] - hy) * .9; p[2] += b.P[2] - hz; } if (this.seat || this.sl > .002) this.leanOn(dt); this.headLook(dt); if (!window.NOJT) this.neckLimit(); if (b.c.build?.parts) {
      this.steadyGaze(dt,fresh);
      // A rail contact has its own two-arm reach, including scapular lift.
      if (this.rim || finish) {
        this.shoulders=null;
        if(this.rim?.two)this.squareFinish(this.rim.square ?? 1);
      } else this.shoulderRhythm(dt,fresh);
    }
    this.fp[0] = this.fp[1] = null; this.gr ??= [0,0]; this.gr[0] = this.gr[1] = 0; this.poleRaw();
    const w6a = this.last[0][6], w6b = this.last[1][6], w7a = this.last[0][7], w7b = this.last[1][7]; this.last[0][6] = this.last[1][6] = 0; this.last[0][7] = this.last[1][7] = 0; if (this.snapT > 0) this.snapT -= dt; this.gn[0] = this.gn[1] = 0; this.dt_ = dt; this.fr_ = fresh; this.hf[0] = this.hf[1] = 0;
    this.receiveT = !fresh && bl.on && (bl.m === 'hold' || bl.m === 'drib') ? Math.max(0, (this.receiveT || 0) - dt) : 0; if (bl.on) { this.inCarry = true; this.carry(dt); this.inCarry = false;
      if (!fresh && !this.noCS) { for (let h = 0; h < 2; h++) { if ((h ? w6b : w6a) > .5 && this.last[h][6] < .05 && !this.hf[h] && !this.reach[h] && this.rw[h] < .3) { this.letGo(h, .06); } } } } { const g = this.gw, n = this.gn; for (let h = 0; h < 2; h++) g[h] = fresh ? n[h] && 1 : Math.max(n[h], g[h] - dt * 9); } if (!this.noCS) this.relFade(dt); this.reachArms(dt);
    if(this.passFinish)finishPass(this,dt);
    if(this.passFinish || (bl.on && bl.m==='path'))recoverGuide(this);
    if(an.ov?.variant)accentHands(this,an.ov);
    if (this.fold || this.fw > .02) this.foldArms(dt); counterSwing(this,dt); this.avoidArms(dt); this.selfClear(dt); if (!this.noPL) this.poleLimit(dt, fresh || !!this.fold || this.fw > .02); this.armClear(dt); if (!window.NOJT) this.armBack();
    // 接球時，先解手掌和球的碰撞再限速，避免最後一次 IK 把手肘甩到另一側。
    if (this.receiveT && !window.NOBC) this.ballClear();
    // On a turn the sleeve sweep can displace a low catch by a ball
    // radius. Follow the displayed hand once the arm clears the kit.
    const lowHold=this.receiveT>0 && bl.on && !bl.fly && bl.m==='hold' && !an.air &&
      !an.act && !this.rim && !finish && !this.fix && an.receiveDrop>.045 && !window.NOBC;
    this.limitArms(dt, fresh);
    if(this.rim)this.rimClear();
    for(let h=0;h<2;h++){
      const W=this.wl||WL;
      limitWrist(b.D,h,W[0],W[1]);
    }
    if(bl.on && !window.NOBC && !lowHold){
      this.ballFollow(dt);
      if(!this.receiveT)this.ballClear();
    }
    for(let h=0;h<2;h++)shapeHand(this,h,dt);
    this.fingers(dt);
    const fake=bl.on && bl.m==='act' && (an.act?.c.n==='pf1' || an.act?.c.n==='pf2');
    if((fake || bl.on && bl.m==='path' || this.passFinish) && b.c.build?.parts && dt>0)
      settleGrip(this,dt,fake);
    this.handRec(); b.rhythmEnd();
    // A free arm is solved in joint space. Bake the display matrices once
    // after the correction. Ball and rim contacts need the earlier pose.
    const deferSkin=!bl.on && !this.rim && !finish && b.c.build?.parts && dt>0;
    if(!deferSkin)b.skin();
    if (bl.on && this.fix && this.rim && this.fixU>.32 && !window.NOBC) this.closeDunkGrip();
    if(!this.rim && !finish)this.steadyArms(dt,null,0,deferSkin);
    if (bl.on && bl.fly && bl.m==='drib' && b.c.build?.parts && !window.NOBC)this.clearDribble();
    if(bl.on && !bl.fly && !this.fix && !this.rim && !window.NOBC){
      const rear=an.act?.rearHand,stroke=an.ov?.stroke || an.act?.stroke;
      if(bl.m==='path' && (rear!=null || stroke)){
        const u=rear!=null ? (an.f-an.act.from)/12 : stroke.u;
        if(rear!=null || stroke.shovel)this.closePass(rear??stroke.hand,smooth(0,.22,u),stroke);
        else if(u>.39)this.closePass(stroke.hand,smooth(.39,.83,u),stroke);
      }
      if(lowHold){
        const x=bl.x,y=bl.y,z=bl.z;
        this.ballFollow(dt);
        this.contactBall();
        // The knees rise faster than the settling pocket on the next
        // few ticks. Check both pads after the leg and sleeve constraints.
        if(dt>0 && b.c.build?.parts)this.clearCatch(bl,dt);
        // Carry the catch correction into the damped pocket. Starting from
        // the pre-contact target again can yank the ball back next frame.
        const weight=smooth(.045,.08,an.receiveDrop)*smooth(0,.08,this.receiveT);
        bl.ox+=(bl.x-x)*weight;bl.oy+=(bl.y-y)*weight;bl.oz+=(bl.z-z)*weight;
      }else if(bl.m!=='path' || an.act?.scoop || rear!=null || stroke){
        const holding=this.receiveT>0 && bl.m==='hold' && !an.air && !an.act && dt>0 && b.c.build?.parts;
        if(holding)this.protectPocket(dt);
        // Re-seat the palms after the arm springs and wrist stops,
        // then test each skinned hand against the same ball centre.
        const ft=an.act?.freeThrow && bl.m==='act' && dt>0 && b.c.build?.parts;
        if(ft){
          const hand=an.act.mir?0:1,left=an.act.ev.rel-an.f;
          this.closePass(hand,1);
          if(left>4)this.closePass(hand^1,smooth(4,6,left));
        }
        this.contactBall();
        // Leave the launch point from contactBall intact. Correcting
        // opposing fingers before that solve could change the bounce
        // and put the ball behind the receiving arms on a turn.
        if(bl.m==='path' && stroke && !stroke.shovel && dt>0 && b.c.build?.parts){
          // The hands can cross the ball earlier while lifting it
          // overhead. A one-hand wind-up only needs the throwing side.
          if(stroke.u>((stroke.high || stroke.one)?.06:.24) && (!stroke.one || stroke.u<.68))
            this.seatPass(bl,dt,'brush',stroke.hand);
        }
        if(fake && dt>0 && b.c.build?.parts){
          this.seatPass(bl,dt,'pump');
          const p=this.contactProbe;
          const left=this.clearLayupHand(0,p,bl,null,dt),right=this.clearLayupHand(1,p,bl,null,dt);
          if(left || right)b.skin();
        }
        if(ft)this.freeThrowContact(an.act,dt);
        if(holding)this.clearCatch(bl,dt);
        if(dt>0 && bl.m==='path' && (rear!=null || stroke?.shovel))this.trackPass(rear??stroke.hand,rear!=null?an.act:null);
      }
    }
    // Where the ball ended up beside the chest, for the next tick.
    if(bl.on){
      const q=this.ballSeen ||= [0,0,0],P=b.P;
      q[0]=bl.x-P[9];q[1]=bl.y-P[10];q[2]=bl.z-P[11];this.ballKnown=!fresh;
    }else this.ballKnown=false;
  }
  // 單手和雙手分開解算。手腕始終從外側接近，手指先過框再內收。
  // 位置、掌向與指節都在同一個會繞籃板鉸鏈轉動的座標系裡。
  finishAtRim(d, exit) {
    const {body,bl}=this, {D,P}=body, held=bl.on && !d.g;
    if (!held && (!d.g || (exit==null && d.releasedGrip))) return;
    const weight=held ? smooth(.075,.48,this.fixU)*(d.lobLoad??1) : 1-smooth(.115,.20,exit||0);
    if (!weight) return;
    const t=d.t, u=exit||0, s=Math.sign(d.rim.x);
    const tilt=s*(d.tilt||0), c=Math.cos(tilt), n=Math.sin(tilt), hinge=s*(BOARD_X-.02);
    const take=smooth(0,.119,t);
    const clear=smooth(0,.106,u), drop=smooth(.043,.187,u);
    const carry=held?smooth(.65,.98,this.fixU):1;
    let dir=Math.atan2(d.dir.z,d.dir.x);
    // A diagonal gather can turn the torso long after take-off. Grip the
    // sides of the ball relative to the chest, then retain that azimuth
    // through release until the fingers reach the two rail contacts.
    if(d.two){
      if(held){
        const M=body.sk.data, i=B.UpperChest*16;
        const facing=Math.atan2(-M[i+10],-M[i+8]);
        d.gripTurn=clamp(wrap(facing-dir),-.89,.89)*smooth(.09,.58,this.fixU);
      }
      dir+=d.gripTurn||0;
    }
    for (let h=0;h<2;h++) {
      if (!d.two && h!==d.hand) continue;
      const sg=h?-1:1, k=h?B.RHand:B.LHand;
      // Elevate the collar bone while the wrist is below the rim; keep
      // the forearm length fixed and make room to roll onto the fingers.
      const trail=+(h!==d.hand);
      const phase=held ? this.fixU : 1;
      const wind=smooth(.055,.38,phase)*(1-smooth(.74,1,phase));
      if (wind) this.liftShoulder(h,(d.two?.49:.83)*wind);
      // 手掌沿球面滾向頂端，再壓向鐵圈。放球那一格保留手腕高度。
      const roll=smooth(.68,.97,phase);
      const rPitch=lerp(.52,.69,carry)-.30*wind+.105*smooth(.28,.71,phase)*(1-carry)+.11*roll;
      const rDrop=(h?.083:.070)-(d.two?.026:0)*wind-(d.two?.021:.049)*roll;
      const a=dir+sg*(d.two?.99:.39), r=lerp(h?.222:.212,.254,carry)-.035*wind+(d.two?.008:0)*(held?smooth(.78,.97,this.fixU):1);
      const ball=held?bl:d.gripBall;
      const sx=ball.x+r*Math.cos(a), sy=ball.y-rDrop, sz=ball.z+r*Math.sin(a);
      // 兩手共用鏡射的掌面和指節，承重時掌根與框管保持相同距離。
      const b=held?a:Math.atan2(d.g[1],d.g[0])+sg*(d.two?.81:.19);
      const rx=Math.cos(b), rz=Math.sin(b);
      const radius=RIM_R+.009+.059+.109*clear;
      const dx=d.rim.x+radius*rx-hinge, dy=-.106+.019*clear-.285*drop;
      // Follow the outside of the ring, including oblique and reverse finishes.
      // A chord between two safe wrist positions can still cut the steel.
      const polar=Math.atan2(sz,sx-d.rim.x);
      const tangent=polar+wrap(b-polar)*take;
      const arc=.055*4*take*(1-take);
      const sweep=lerp(len2(sx-d.rim.x,sz),radius,take)+arc;
      const x=d.rim.x+Math.cos(tangent)*sweep+take*((c-1)*dx-n*dy);
      const y=lerp(sy,RIM_H+n*dx+c*dy,take);
      const z=Math.sin(tangent)*sweep;
      const angle=a+wrap(b-a)*take;
      const angleX=Math.cos(angle), angleZ=Math.sin(angle);
      const pitch=lerp(rPitch,.23,take)-.27*clear, v=Math.sin(pitch), w=Math.cos(pitch);
      const cc=Math.cos(tilt*take), nn=Math.sin(tilt*take);
      basis(H1,0,sg,-cc*v*angleX-nn*w,cc*w-nn*v*angleX,-v*angleZ,
        cc*w*angleX-nn*v,nn*w*angleX+cc*v,w*angleZ);
      qnlerp(D,k*4,D,k*4,H1,0,weight);
      dunkFingers(body.fp[h],phase,t,held ? 0 : d.T-t,u,weight,trail);
      // Keep grip orientation independent of the anatomical elbow plane.
      const guide=this.overheadGuide || (this.overheadGuide=new Float32Array(3));
      this.pole=body.c.build?.parts && overheadPole(body,h,x,y,z,guide) ? guide : [angleX,-.25,angleZ];
      this.poleW=weight; this.rimBasis=weight;
      // Keep some flex during the gather. The driving arm extends just
      // before the guide arm. Once loaded, the rim determines the reach.
      const drive=smooth(.16,.86,phase-.05*trail);
      // 指尖尚在推球時留一點屈肘餘量，跨過框緣才開始回收。
      const shoulderY=P[(k-2)*3+1];
      const slack=clamp((shoulderY+.56-RIM_H)*.08,0,.014);
      const reserve=held ? ((.037+.005*trail)*(1-drive)+.010+slack+.026*smooth(.72,.98,phase))*smooth(.01,.175,phase)
        : (.036+slack)*(1-smooth(.025,.112,t)) + .059*smooth(.009,.12,u);
      this.armIK(h,x,y,z,weight,weight,.995-reserve);
      if(held || take<.995)limitWrist(D,h,1.27,1.27,.56);
      this.pole=null;this.poleW=undefined;this.rimBasis=null;
    }
    body.skin();
    if(held) this.closeDunkGrip();
    if (held && bl.y>RIM_H-.23 || !held && t<.11) this.protectForearms(d,held);
  }
  // The forearm twist bone bulges beyond the elbow/wrist capsule. Measure
  // the skinned surface, then swing the arm from the shoulder. Project the
  // correction onto the ball contact tangent so the fingers can stay put.
  protectForearms(d,held,clearance=.016) {
    const {body,S,bl}=this,{P}=body,M=body.sk.data;
    const {position,skinIndex,skinWeight}=body.c.geo0.attributes;
    const pos=position.array, joints=skinIndex.array, weights=skinWeight.array;
    const rx=d.rim.x, tilt=Math.sign(rx)*(d.tilt||0), c=Math.cos(tilt), n=Math.sin(tilt);
    const hinge=Math.sign(rx)*(BOARD_X-.02), q=this._cp || (this._cp=[0,0,0]);
    // 離球後到手指越過鐵圈前，雙手也有掌根掃過鐵圈的可能。
    const crossing=held ? this.fixU>.7 : d.t<.038;
    const passes=crossing || !d.two ? 12 : 4;
    // Only skin near the tube matters, a few dozen of some thousand vertices.
    // Scan everything once, then keep to that list. Every 12th vertex is a
    // marker: when one has moved half the margin, scan everything again.
    const NEAR=.06, scan=this.railScan ||= [0,1].map(()=>({list:[],n:0,at:[]}));
    scan[0].n=scan[1].n=-1;
    for(let it=0;it<passes;it++){
      let moved=false;
      for(let h=0;h<2;h++){
        if(!d.two && h!==d.hand) continue;
        const k=(h?B.RArm:B.LArm)*3;
        if(P[k+7]<RIM_H-.09) continue;
        let push=0,ax,ay,az;
        const hand=S.hand[h];
        const surface=crossing ?
          (hand.contactHull ||= hand.forearm.concat(hand.surface)) : hand.forearm;
        const J=scan[h], at=J.at;
        let far=J.n<0;
        for(let v=0,o=0;v<surface.length && !far;v+=12,o+=3){
          const i=surface[v],a=pos[i*3],b=pos[i*3+1],e=pos[i*3+2];
          let x=0,y=0,z=0,w=0;
          for(let j=i*4;j<i*4+4;j++){
            const t=weights[j], m=joints[j]*16;
            if(!t)continue;
            x+=t*(M[m]*a+M[m+4]*b+M[m+8]*e+M[m+12]);
            y+=t*(M[m+1]*a+M[m+5]*b+M[m+9]*e+M[m+13]);
            z+=t*(M[m+2]*a+M[m+6]*b+M[m+10]*e+M[m+14]);w+=t;
          }
          far=len3(x/w-at[o],y/w-at[o+1],z/w-at[o+2])>NEAR*.5;
        }
        if(far)J.n=0;
        const total=far?surface.length:J.n;
        for(let v=0;v<total;v++){
          const i=far?surface[v]:J.list[v];
          const a=pos[i*3], b=pos[i*3+1], e=pos[i*3+2];
          let x=0,y=0,z=0,w=0;
          for(let j=i*4;j<i*4+4;j++){
            const t=weights[j], m=joints[j]*16;
            if(!t)continue;
            x+=t*(M[m]*a+M[m+4]*b+M[m+8]*e+M[m+12]);
            y+=t*(M[m+1]*a+M[m+5]*b+M[m+9]*e+M[m+13]);
            z+=t*(M[m+2]*a+M[m+6]*b+M[m+10]*e+M[m+14]);w+=t;
          }
          x/=w;y/=w;z/=w;
          if(far && v%12===0){const o=v/4;at[o]=x;at[o+1]=y;at[o+2]=z;}
          const dy=(y-RIM_H)*c-(x-hinge)*n;
          if(Math.abs(dy)>clearance+NEAR)continue;
          if(far)J.list[J.n++]=i;
          if(Math.abs(dy)>clearance)continue;
          const dx=(x-hinge)*c+(y-RIM_H)*n+hinge-rx;
          const r=len2(dx,z);
          if(r<RIM_R-.085)continue;
          const depth=RIM_R+.009+Math.sqrt(clearance**2-dy*dy)-r;
          if(depth<=push)continue;
          const nx=c*dx/r,ny=n*dx/r,nz=z/r;
          x-=P[k];y-=P[k+1];z-=P[k+2];
          ax=y*nz-z*ny;ay=z*nx-x*nz;az=x*ny-y*nx;push=depth;
        }
        if(push<.0003)continue;
        if(held){
          this.handContact(h,q);
          const x=bl.x-P[k], y=bl.y-P[k+1], z=bl.z-P[k+2];
          const i=y*q[2]-z*q[1],j=z*q[0]-x*q[2],l=x*q[1]-y*q[0];
          const proj=(ax*i+ay*j+az*l)/(i*i+j*j+l*l+.00012);
          ax-=proj*i;ay-=proj*j;az-=proj*l;
        }
        const len=len3(ax,ay,az)||1;
        const gain=Math.min(.043,push/len)/len;
        this.turnArm(h,ax*gain,ay*gain,az*gain); moved=true;
      }
      if(!moved)break;
      body.skin();
      if(held && it+1<passes)this.closeDunkGrip();
    }
  }
  // 手指包住球：每一節彎到指腹剛好碰到球面，不插進去也不懸空
  fingers(dt) {
    const { body, bl, S } = this, c = body.c, D = body.D, P = body.P; for (let h = 0; h < 2; h++) {
      const G = this.hook && this.hook[h], hold = bl.on && this.last[h][6] > .5; this.cf[h] = lerp(hold || G ? 1 : 0, this.cf[h], damp(hold || G ? .02 : .05, dt)); if (!hold && !G || this.cf[h] < .3) continue; const k = h ? B.RHand : B.LHand, o = k * 4;
      if(!G && bl.m==='drib' && this.sid==='d' && !this.receiveT && c.build?.parts && h===(bl.fly?bl.to:bl.h)){
        this.dribbleFingers(h,dt);
        continue;
      }
      if (G) { const L = this._lo || (this._lo = new Float32Array(3)); conform(S, c, h, body.fp[h], (x, y, z) => { qrot(L, 0, D, o, x, y, z); return G(P[k*3] + L[0], P[k*3+1] + L[1], P[k*3+2] + L[2]); }, { lo: -.1, h1: 1.5, h2: 2.0, scan: 20, nom: null, k: 1 - damp(.022, dt) }); continue; }
      const q = this._bc || (this._bc = new Float32Array(3)), ax = -D[o], ay = -D[o+1], az = -D[o+2], aw = D[o+3], x = bl.x - P[k*3], y = bl.y - P[k*3+1], z = bl.z - P[k*3+2], tx = 2 * (ay*z - az*y), ty = 2 * (az*x - ax*z), tz = 2 * (ax*y - ay*x); q[0] = x + aw*tx + ay*tz - az*ty; q[1] = y + aw*ty + az*tx - ax*tz; q[2] = z + aw*tz + ax*ty - ay*tx; if (len3(q[0], q[1], q[2]) > .3) continue;
      conform(S, c, h, body.fp[h], (x, y, z) => len3(x - q[0], y - q[1], z - q[2]) - BR - .003);
      if(this.receiveT>0 && bl.m==='hold' && !bl.fly && !this.an.act && !this.an.air)
        this.receiveFingers(h,dt);
    }
  }
  // A receiving finger may be between the pad and empty air for only a
  // frame. Do not let the static contact solver treat that as a fist.
  // Yield to pressure quickly; take up slack with the outer fingers
  // first, the thumb opposing and the tips closing after the knuckles.
  receiveFingers(h,dt) {
    const old=this.gestureState?.[h]?.old;
    if(!old || !(dt>0))return;
    const f=this.body.fp[h],age=.20-this.receiveT;
    for(let j=0;j<12;j++){
      const tip=j>=8,thumb=j<4,outer=(j&3)/3;
      const lead=thumb?.018:(tip?.014:0)+.013*(1-outer);
      const onset=smooth(lead,lead+.036,age);
      const goal=thumb?f[j]:Math.min(f[j],(tip?.52:.55)+.16*outer+.29*onset);
      const delta=goal-old[j];
      const speed=thumb?11:delta<0?16:(5+8*onset);
      const step=dt*speed,amount=(1-Math.exp(-dt*(thumb?48:delta<0?70:45)))*delta;
      f[j]=old[j]+clamp(amount,-step,step);
    }
  }
  // 球不插進自己的腿、身體：沿表面推出來，推的方向會記住，不會一格左一格右
  clearBall(x, y, z, dt) { const bl = this.bl, o = this.bo, e = dt > 0 ? damp(.06, dt) : 1, p = this._cp || (this._cp = [0, 0, 0]); p[0] = x + o[0] * e; p[1] = Math.max(BR, y); p[2] = z + o[2] * e; pushOut(this.S, this.body, p, BR + .014 + this.bm, BODY_, true, 3); o[0] = p[0] - x; o[2] = p[2] - z; bl.x = p[0]; bl.y = Math.max(BR, p[1]); bl.z = p[2]; }
  // 灌籃：手和前臂從籃框上面越過去，不從鐵管裡面穿過去
  rimClear() { const R = this.rim, { body } = this, P = body.P, D = body.D, kk = this.k; for (let h = 0; h < 2; h++) { const w = h ? B.RHand : B.LHand, e = w - 1, sg = h ? -1 : 1; if (R.w < .02 || P[w*3+1] < R.y - .30 || len2(P[w*3] - R.x, P[w*3+2] - R.z) > .62) continue; let up = 0, ox = 0, oz = 0;
      const test = (x, y, z, r) => { const dx = x + ox - R.x, dz = z + oz - R.z, l = len2(dx, dz) || 1, a = l - R.R, b = y + up - R.y, d = len2(a, b), n = r + .0095 - d; if (n <= 0) return; const c = Math.sqrt(Math.max(0, (r + .0095) ** 2 - a * a)); up += (c - b) * R.w; };
      for (let it = 0; it < 2; it++) { for (const t of [.38, .5, .62, .74, .86, .95]) test(lerp(P[e*3], P[w*3], t), lerp(P[e*3+1], P[w*3+1], t), lerp(P[e*3+2], P[w*3+2], t), lerp(.042, .029, t) * kk); for (const [ex, ey, ez, r] of RC_) { qrot(T, 0, D, w*4, ex * sg * kk, ey * kk, ez * kk); test(P[w*3] + T[0], P[w*3+1] + T[1], P[w*3+2] + T[2], r * kk); } }
      if (up > .001) this.armIK(h, P[w*3], P[w*3+1] + Math.min(up, .17), P[w*3+2], 1); } }
  // 手臂有重量、一時跟不上的時候，球跟著真正的手走，不會手在這裡、球在那裡
  ballFollow(dt) {
    const bl = this.bl, L = this.last, p = this._bf || (this._bf = new Float32Array(3)); const fu = this.fix ? 1 - smooth(0, .4, this.fixU || 0) : 1; if (bl.fly || (bl.src==='d' && bl.m==='drib') || bl.m === 'path' || fu <= 0) { this.hq = 0; return; } this.hq = Math.min(1, (this.hq || 0) + dt); const sh = this.bsh || (this.bsh = [0, 0, 0]);
    // When scooping a low pass on the turn the second arm is often still
    // coming around the hip. Its full grip target isn't a supporting hand.
    const scoop=this.receiveT>0 && bl.m==='hold' && !this.an.air ?
      smooth(.045,.08,this.an.receiveDrop||0)*smooth(0,.08,this.receiveT) : 0;
    let X=0,Y=0,Z=0,W=0;
    for(let h=0;h<2;h++){
      const v=L[h][6];
      if(v<.3)continue;
      this.palm(h,p);
      let x=p[0]-L[h][0],y=p[1]-L[h][1],z=p[2]-L[h][2];
      let w=v*v/(.015+len3(x,y,z));
      if(scoop){
        const u=p[0]-bl.x,v=p[1]-bl.y,t=p[2]-bl.z,d=len3(u,v,t);
        w*=1-scoop*smooth(BR+.05,BR+.168,d);
        // If the body has turned past the original target, the old grip
        // vector can point through the supporting palm. Preserve its
        // tangential travel but stop inward travel at the palm plane.
        if(d>.001 && d<BR+.09){
          const k=scoop*Math.max(0,(x*u+y*v+z*t)/d-Math.max(0,d-BR))/d;
          x-=k*u;y-=k*v;z-=k*t;
        }
      }
      X+=w*x;Y+=w*y;Z+=w*z;W+=w;
    }
    if(!W)return;
    // Do not add a full 60 Hz hand-follow step on every 120 Hz tick
    // while the knees and the contact solver are also raising the ball.
    const l=len3(X,Y,Z)/W,recv=smooth(0,.10,this.receiveT);
    const reach=lerp(.085,Math.min(.085,3.5*dt),Math.max(scoop,smooth(.145,.19,this.receiveT||0)));
    const g=fu*lerp(smooth(.02,.15,this.hq),.72,recv)*Math.min(1,lerp(.15,reach,recv)/(l||1))/W;
    sh[0]=X*g;sh[1]=Math.max(BR,bl.y+Y*g)-bl.y;sh[2]=Z*g;
    bl.x+=sh[0];bl.y+=sh[1];bl.z+=sh[2];
  }
  // 手指彎曲後量實際蒙皮的表面，out 是最近的指掌頂點指向球心的向量。
  handContact(h, out, offsets=null, bl=this.bl) {
    const { body, S } = this, M = body.sk.data;
    const { position, skinIndex, skinWeight } = body.c.geo0.attributes;
    const pos = position.array, joints = skinIndex.array, weights = skinWeight.array;
    let best = Infinity, count=0;
    for (const i of S.hand[h].surface) {
      const a = pos[i*3], b = pos[i*3+1], c = pos[i*3+2];
      let x = 0, y = 0, z = 0, w = 0;
      for (let j = i*4; j < i*4+4; j++) {
        const q = weights[j], m = joints[j]*16;
        if (!q) continue;
        x += q*(M[m]*a + M[m+4]*b + M[m+8]*c + M[m+12]);
        y += q*(M[m+1]*a + M[m+5]*b + M[m+9]*c + M[m+13]);
        z += q*(M[m+2]*a + M[m+6]*b + M[m+10]*c + M[m+14]);
        w += q;
      }
      x = bl.x-x/w; y = bl.y-y/w; z = bl.z-z/w;
      if(offsets){offsets[count++]=x;offsets[count++]=y;offsets[count++]=z}
      const d = x*x+y*y+z*z;
      if (d < best) { best = d; out[0] = x; out[1] = y; out[2] = z; }
    }
    return Math.sqrt(best);
  }
  // 換手時球可能被夾在兩掌之間，移動球心會讓另一隻手陷進去。
  // 先在手臂座標內反向旋轉球心試算，找到容得下球的方向後才轉動整條手臂。
  clearLayupHand(h,p,bl=this.bl,follow=null,trapDt=0,track=null,dir=null) {
    const {body}=this, P=body.P, k=(h?B.RArm:B.LArm)*3;
    const x=bl.x-P[k],y=bl.y-P[k+1],z=bl.z-P[k+2],len=len3(x,y,z);
    const wx=bl.x-P[k+6],wy=bl.y-P[k+7],wz=bl.z-P[k+8];
    if(len<.1 || wx*wx+wy*wy+wz*wz>.36*.36)return false;
    const size=this.S.hand[h].surface.length*3;
    if(!this.contactOffsets || this.contactOffsets.length<size)this.contactOffsets=new Float32Array(size);
    const points=this.contactOffsets;
    const start=this.handContact(h,p,points,bl);
    if(track && start<track[0]){
      track[0]=start;track[1]=h;track[2]=p[0];track[3]=p[1];track[4]=p[2];
    }
    // Clear the fingertip before the ball travels into its next flight
    // sample. Keep a submillimetre allowance for the flat finger facets.
    if(start>=(trapDt ? BR-.009 : BR+.0002))return false;
    // 基底沿手腕往球心的切線。試算時保留骨長、屈肘角及腕關節的相對旋轉。
    const a=x/len,b=y/len,c=z/len,d=a*wx+b*wy+c*wz;
    let u=wx-a*d,v=wy-b*d,w=wz-c*d;
    const n=len3(u,v,w);
    if(n<1e-6)return false;
    u/=n;v/=n;w/=n;
    const i=b*w-c*v,j=c*u-a*w,kz=a*v-b*u;
    // A low catch is already legal at this point. Search only for a
    // small roll. Keep the original intercept radius on the catch frame,
    // allowing 5 mm of give as the receiver folds the ball in.
    let cap=trapDt && bl===this.bl ? BR+.055 : BR+.0499;
    const nx=p[0],ny=p[1],nz=p[2];
    let px,py,pz;
    if(trapDt){
      this.palm(h,p);
      px=bl.x-p[0];py=bl.y-p[1];pz=bl.z-p[2];
      // The guiding fingertips can touch with their palm outside the
      // pocket. Only a secured opposite palm lets that hand withdraw.
      if(px*px+py*py+pz*pz>cap*cap){
        this.palm(h^1,p);
        if((bl.x-p[0])**2+(bl.y-p[1])**2+(bl.z-p[2])**2<=cap*cap)cap=Infinity;
      }
    }
    const gap=(dx,dy,dz,min)=>{
      if(trapDt && (px+dx)**2+(py+dy)**2+(pz+dz)**2>cap*cap)return 0;
      // Reject turns that fail even at the deepest pad before scanning
      // the rest of the skinned surface.
      if((nx+dx)**2+(ny+dy)**2+(nz+dz)**2<min-1e-8)return 0;
      return padClearanceSq(points,size,dx,dy,dz,min);
    };
    const target=(BR+.0007)**2;
    let best=start*start,angle=0,tx=0,ty=0,tz=0;
    const maxAngle=trapDt ? Math.min(.12,6*trapDt) : .40;
    // 接空拋的扣球手只往球的外側讓位。若逐格選最短路徑，指尖會突然從球的一側跳到另一側。
    const side=h?-1:1;
    const angle0=dir?Math.atan2(side*(dir.z*i-dir.x*kz),side*(dir.z*u-dir.x*w)):0;
    search: for(const step of [.015,.03,.05,.07,.092,.12,.15,.18,.22,.26,.30,.335,.37,.40]){
      const t=Math.min(step,maxAngle);
      const cr=Math.cos(t)-1,sr=len*Math.sin(t);
      for(let sector=0;sector<(dir?5:24);sector++){
        const phi=angle0+(sector%2?-1:1)*Math.ceil(sector/2)*Math.PI/12;
        const cs=Math.cos(phi),sn=Math.sin(phi);
        const fx=u*cs+i*sn,fy=v*cs+j*sn,fz=w*cs+kz*sn;
        const dist=gap(x*cr+fx*sr,y*cr+fy*sr,z*cr+fz*sr,best);
        if(dist<=best)continue;
        best=dist;angle=t;tx=fx;ty=fy;tz=fz;
        if(best>=target)break search;
      }
      if(t===maxAngle)break;
    }
    if(best>=target){
      let lo=0;
      for(let it=0;it<6;it++){
        const t=(lo+angle)*.5,cr=Math.cos(t)-1,sr=len*Math.sin(t);
        if(gap(x*cr+tx*sr,y*cr+ty*sr,z*cr+tz*sr,target)>=target)angle=t;
        else lo=t;
      }
    }
    if(!angle)return false;
    const dx=(ty*c-tz*b)*angle,dy=(tz*a-tx*c)*angle,dz=(tx*b-ty*a)*angle;
    this.turnArm(h,dx,dy,dz);
    if(follow){
      const o=h*3;
      follow[o]+=dx;follow[o+1]+=dy;follow[o+2]+=dz;
    }
    return true;
  }
  // The shoulder can rotate the hand around the ball but cannot shorten
  // the shoulder-to-ball radius. Release some of the elbow bend reserved
  // during the reach. Solve both rotations in hand space before skinning.
  cradlePass(h,ball,dt,x,y,z) {
    const P=this.body.P,k=(h?B.RArm:B.LArm)*3;
    const probe=this.contactProbe??=new Float32Array(3);
    const size=this.S.hand[h].surface.length*3;
    if(!this.contactOffsets || this.contactOffsets.length<size)this.contactOffsets=new Float32Array(size);
    const points=this.contactOffsets;
    const start=this.handContact(h,probe,points,ball);
    if(start>=BR-.009)return;
    const nx=probe[0],ny=probe[1],nz=probe[2];
    this.palm(h,probe);
    const px=ball.x-probe[0],py=ball.y-probe[1],pz=ball.z-probe[2],r=len3(px,py,pz);
    const folding=ball===this.bl;
    if(r<.09 || r>BR+(folding ? .055 : .05001))return;
    const a=px/r,b=py/r,c=pz/r;
    // Span the tangent plane of the palm sphere with the direction
    // away from the deepest fingertip and its perpendicular.
    const d=nx*a+ny*b+nz*c;
    let u=nx-a*d,v=ny-b*d,w=nz-c*d;
    const l=len3(u,v,w);
    if(l<1e-6)return;
    u/=l;v/=l;w/=l;
    const i=b*w-c*v,j=c*u-a*w,kz=a*v-b*u;
    const sx=ball.x-P[k],sy=ball.y-P[k+1],sz=ball.z-P[k+2],length=len3(sx,sy,sz);
    const ex=P[k+3]-P[k],ey=P[k+4]-P[k+1],ez=P[k+5]-P[k+2];
    const fx=P[k+6]-P[k+3],fy=P[k+7]-P[k+4],fz=P[k+8]-P[k+5];
    // The bend axis comes from the live upper arm and forearm.
    let ax=ey*fz-ez*fy,ay=ez*fx-ex*fz,az=ex*fy-ey*fx;
    const m=len3(ax,ay,az);
    if(m<1e-6 || length<.2)return;
    ax/=m;ay/=m;az/=m;
    const bend=Math.atan2(m,ex*fx+ey*fy+ez*fz);
    // Let a deeply loaded palm roll onto the fingers. Slow the elbow
    // so a second correction cannot whip the forearm across the ball.
    const load=folding?smooth(.042,.051,BR-start):0;
    const extend=Math.min(.28,(folding?9-4*load:18)*dt,Math.max(0,bend-.18));
    const turn=Math.min(.125,(folding?4+3*load:8)*dt),budget=Math.min(.038,3*dt);
    const guide=this.handContact(h^1,probe,null,ball);
    const room=Math.min(.032,2*dt,guide-BR+.002);
    if(room<=0)return;
    // Test the patch against the same ball centre in hand space. The
    // first contact stays inside 170 mm. After possession allow up to
    // 8 mm more finger support under load, within the same sweep budget.
    const cap=folding ? Math.min(BR+.0548+.008*load,r+(2+2*load)*dt) : BR+.0498,target=BR-.001;
    let best=start,elbow,rx,ry,rz,bx,by,bz;
    for(let t=.04;t<Math.min(.84,dt*(folding?26+6*load:60));t+=.055){
      const cr=cap*Math.cos(t)-r,sr=cap*Math.sin(t);
      for(let sector=-9;sector<=9;sector++){
        const phi=sector*Math.PI/12,cs=sr*Math.cos(phi),sn=sr*Math.sin(phi);
        const dx=a*cr+u*cs+i*sn,dy=b*cr+v*cs+j*sn,dz=c*cr+w*cs+kz*sn;
        if((nx+dx)**2+(ny+dy)**2+(nz+dz)**2<=best*best)continue;
        let gap;
        // Extend the elbow, then turn the shoulder back onto the catch
        // line. Only the radial difference can move the ball. The original
        // sweep budget and the stationary guide hand both bound that move.
        const X=sx-ex+dx,Y=sy-ey+dy,Z=sz-ez+dz,along=X*ax+Y*ay+Z*az;
        for(let f=0;f<=(extend?4:0);f++){
          const angle=-extend*f*.25,co=Math.cos(angle),si=Math.sin(angle);
          const A=ex+X*co+(ay*Z-az*Y)*si+ax*along*(1-co);
          const B1=ey+Y*co+(az*X-ax*Z)*si+ay*along*(1-co);
          const C=ez+Z*co+(ax*Y-ay*X)*si+az*along*(1-co);
          const dist=len3(A,B1,C),diff=dist-length;
          if(Math.abs(diff)>room)continue;
          const tx=B1*sz-C*sy,ty=C*sx-A*sz,tz=A*sy-B1*sx;
          const cross=len3(tx,ty,tz),theta=Math.atan2(cross,A*sx+B1*sy+C*sz);
          if(theta>turn)continue;
          const xx=sx*diff/length,yy=sy*diff/length,zz=sz*diff/length;
          const X1=ball.x+xx,Y1=ball.y+yy,Z1=ball.z+zz;
          if((X1-x)**2+(Y1-y)**2+(Z1-z)**2>budget*budget)continue;
          // Most directions cannot satisfy the guide, sweep and joint
          // constraints. Scan the skinned pads only for a feasible pose.
          // All bends in this sector have the same local contact patch.
          if(gap==null){
            gap=padClearanceSq(points,size,dx,dy,dz,best*best);
            if(gap<=best*best)break;
            gap=Math.min(target,Math.sqrt(gap));
          }
          // Extra daylight earns nothing. Prefer the least arm movement
          // and ball displacement among contacts of the same depth.
          const score=gap-.025*Math.abs(angle)-.04*theta-.12*Math.abs(diff);
          if(score<=best)continue;
          best=score;elbow=angle;
          const scale=theta/(cross||1);
          rx=tx*scale;ry=ty*scale;rz=tz*scale;bx=X1;by=Y1;bz=Z1;
        }
      }
      if(best>BR-.008)break;
    }
    if(elbow==null)return;
    if(elbow)this.turnArm(h,ax*elbow,ay*elbow,az*elbow,1);
    this.turnArm(h,rx,ry,rz);
    ball.x=bx;ball.y=by;ball.z=bz;
    this.body.skin();
  }
  // Resolve a pass against the pad surface, not just the palm centre.
  // Alternate between the nearest pad and the grip radius in hand space.
  // The elbow can flex on a wrist-side impact as well as extend. Keep
  // the ball where the flight solver put it and preserve finger angles.
  seatPass(ball,dt,phase='impact',only=-1) {
    const held=phase==='hold',offer=phase==='offer',brush=phase==='brush';
    // A loaded shooting hand has no incoming impact to absorb. Leave
    // space for the pad surface between vertices while the elbow rises.
    const pump=phase==='pump',line=phase==='freeThrow',giveAtContact=line?.0015:.006;
    const {body}=this,{P,D}=body;
    const p=this.contactProbe??=new Float32Array(3);
    const maxMove=Math.min(held?.072:offer?.113:.098,(held?5.5:this.an.receiveDrop>.045?6:8.5)*dt);
    for(let h=0;h<2;h++){
      if(only>=0 && h!==only)continue;
      const s=h?B.RArm:B.LArm,k=s*3,hand=k+6;
      const wx=P[hand],wy=P[hand+1],wz=P[hand+2];
      if((wx-ball.x)**2+(wy-ball.y)**2+(wz-ball.z)**2>.35*.35)continue;
      const size=this.S.hand[h].surface.length*3;
      if(!this.contactOffsets || this.contactOffsets.length<size)this.contactOffsets=new Float32Array(size);
      const points=this.contactOffsets;
      const start=this.handContact(h,p,points,ball);
      const close=start>BR+.004;
      if(!offer && start>=BR-giveAtContact && (brush || !close))continue;
      // A lead hand can still be opening towards a hard pass. Only
      // try to close a gap that fits the actual movement budget.
      if(start>BR+(offer?maxMove+.003:.07))continue;
      let nx=p[0],ny=p[1],nz=p[2];
      if(close && !pump && this.handContact(h^1,p,null,ball)<=start)continue;
      this.palm(h,p);
      const a=ball.x-p[0],b=ball.y-p[1],c=ball.z-p[2],r=len3(a,b,c);
      // A glancing wrist may yield freely. Only accept a new grip
      // inside the same 170 mm radius as the continuous palm sweep.
      const give=held?smooth(1/30,1/60,dt):0;
      const cap=brush || pump?r+.08:offer?.164:held?Math.max(.174,r+.017*give):r>.17001?r+.022:.1699;
      const limit=brush || pump?cap:offer?.16999:held?Math.max(.1749+.038*give,r):Math.max(.16999,r);
      let x=0,y=0,z=0,d=start;
      for(let it=0;it<8;it++){
        const dot=((a+x)*nx+(b+y)*ny+(c+z)*nz)/(cap*d||1);
        const scale=it && dot>0 ? Math.max(.35,1-dot*dot) : 1;
        const push=(BR+(line?.0003:-.001)-d)/((d||1)*scale);
        x+=nx*push;y+=ny*push;z+=nz*push;
        const m=len3(a+x,b+y,c+z);
        if(m>cap){
          const g=cap/m-1;
          x+=g*(a+x);y+=g*(b+y);z+=g*(c+z);
        }
        if(held && this.catchHands){
          const last=this.catchHands,t=h*3;
          const dx=ball.x-a-x-last[t],dy=ball.y-b-y-last[t+1],dz=ball.z-c-z-last[t+2];
          const length=len3(dx,dy,dz),budget=11.3*dt;
          if(length>budget){
            const f=1-budget/length;
            x+=f*dx;y+=f*dy;z+=f*dz;
          }
        }
        const l=len3(x,y,z);
        if(l>maxMove){x*=maxMove/l;y*=maxMove/l;z*=maxMove/l;break}
        let best=Infinity;
        for(let i=0;i<size;i+=3){
          const u=points[i]+x,v=points[i+1]+y,w=points[i+2]+z;
          const q=u*u+v*v+w*w;
          if(q<best){best=q;nx=u;ny=v;nz=w}
        }
        d=Math.sqrt(best);
        if(d>=BR-.002 && (!offer || d<=BR+.003))break;
      }
      if(len3(x,y,z)<.001)continue;
      const saved=this.trapArm??=new Float32Array(18);
      for(let j=0;j<6;j++)saved[j]=P[k+3+j];
      for(let j=0;j<12;j++)saved[j+6]=D[4*s+j];
      this.armIK(h,wx-x,wy-y,wz-z,1,0,.998);
      const W=this.wl||WL;
      let far=false;
      for(let j=0;j<3;j++){
        limitWrist(D,h,W[0],W[1]);
        this.palm(h,p);
        const u=ball.x-p[0],v=ball.y-p[1],w=ball.z-p[2],dist=len3(u,v,w);
        far=dist>limit;
        if(!far || j===2)break;
        const g=1-(limit-.0005)/dist;
        this.armIK(h,P[hand]+u*g,P[hand+1]+v*g,P[hand+2]+w*g,1,0,.998);
      }
      body.skin();
      let gap=this.handContact(h,p,null,ball)-BR;
      // A bent wrist can rotate the contact normal as the elbow moves.
      // Correct the residual on the actual skin, inside the same budget.
      if((pump || brush) && !far){
        for(let n=0;n<3 && (gap<-.006 || gap>.004);n++){
          const d=BR+gap;
          if(d<.001)break;
          const r=(gap+.001)/d;
          const dx=P[hand]-wx+p[0]*r,dy=P[hand+1]-wy+p[1]*r,dz=P[hand+2]-wz+p[2]*r;
          const frac=Math.min(1,maxMove/(len3(dx,dy,dz)||1));
          this.armIK(h,wx+dx*frac,wy+dy*frac,wz+dz*frac,1,0,.998);
          limitWrist(D,h,W[0],W[1]);
          body.skin();
          gap=this.handContact(h,p,null,ball)-BR;
        }
        this.palm(h,p);
        far=len3(ball.x-p[0],ball.y-p[1],ball.z-p[2])>limit;
      }
      if(far || (offer ? Math.abs(gap)>.012 : Math.abs(gap)>=Math.abs(start-BR) || gap>.004 && !close)){
        for(let j=0;j<6;j++)P[k+3+j]=saved[j];
        for(let j=0;j<12;j++)D[4*s+j]=saved[j+6];
        body.skin();
      }else if(offer){
        this.pendingGive=true;
        return true;
      }
    }
  }
  // A swept palm is only a proxy. Once possession is secured, the
  // nearest pad can still be a few millimetres short of the ball.
  // Rotate the arm toward it without changing the ball or finger pose.
  cupCatch(h,bl,dt,d,u,v,w,limit,maxGap=.04,turn=.048,rate=4) {
    if(!(dt>0 && d>BR+.003 && d<BR+maxGap))return false;
    const P=this.body.P,s=(h?B.RArm:B.LArm)*3;
    const x=bl.x-P[s],y=bl.y-P[s+1],z=bl.z-P[s+2],r=len3(x,y,z);
    const ax=y*w-z*v,ay=z*u-x*w,az=x*v-y*u,lever=len3(ax,ay,az);
    if(r<.2 || lever<.18*r*d)return false;
    // The inverse rotation moves the ball centre through at most the
    // remaining gap, so no other point on this hand can enter the ball.
    const angle=Math.min(turn,dt*rate,(d-BR-.001)/r);
    const q=this.cupProbe??=new Float32Array(3);
    this.palm(h,q);
    const a=bl.x-q[0],b=bl.y-q[1],c=bl.z-q[2];
    const sn=Math.sin(angle)/lever,cs=Math.cos(angle)-1;
    const dx=x*cs-(ay*z-az*y)*sn,dy=y*cs-(az*x-ax*z)*sn,dz=z*cs-(ax*y-ay*x)*sn;
    if((a+dx)**2+(b+dy)**2+(c+dz)**2>limit*limit)return false;
    const scale=angle/lever;
    this.turnArm(h,ax*scale,ay*scale,az*scale);
    return true;
  }
  // After a chest-height trap the support hand can be deeper in the
  // ball than the intercepting palm. Check both against the same centre.
  // Apply the motion budgets only after the pass has been secured.
  clearCatch(ball,dt) {
    const p=this.contactProbe??=new Float32Array(3);
    const near=this.catchPad??=new Float64Array(5);
    near[0]=Infinity;
    // Keep the standing pocket and torso clearance from giving the ball
    // two complete impulses on the same tick. The body still has priority.
    if(ball===this.bl && this.catchHands){
      const a=this.catchHands,x=ball.x-a[6],y=ball.y-a[7],z=ball.z-a[8];
      const load=smooth(.065,.11,this.an.receiveDrop||0)*smooth(.135,.17,this.receiveT);
      const d=len3(x,y,z),step=(9-5.45*load)*dt;
      if(d>step){
        p[0]=a[6]+x*step/d;p[1]=a[7]+y*step/d;p[2]=a[8]+z*step/d;
        pushOut(this.S,this.body,p,BR+.005,BODY_,true,2);
        ball.x=p[0];ball.y=p[1];ball.z=p[2];
      }
    }
    const left=this.clearLayupHand(0,p,ball,null,dt,near);
    const right=this.clearLayupHand(1,p,ball,null,dt,near);
    const held=ball===this.bl;
    if(!held)this.pendingGive=left||right;
    if(left||right||this.cupCatch(near[1],ball,dt,near[0],near[2],near[3],near[4],BR+(held?.055:.05)))
      this.body.skin();
    // At high rates the first 10 ms can contain another pose sample.
    // Keep a slower elbow as the forearm finishes receiving the ball.
    if(held && this.receiveT>.19 && this.an.receiveDrop>.045 && near[0]<BR-.020)
      this.cradlePass(near[1],ball,dt,ball.x,ball.y,ball.z);
    // Bound the combined motion from the wrist, elbow and contact
    // passes. At high refresh the elbow may clear the same pad twice.
    // Follow the pads through the whole catch. The trailing hand joins
    // late as the player rises, sometimes after the first 100 ms.
    if(!held || !(this.receiveT>0))return;
    this.cushionCatch(ball,dt,p,near[0]);
  }
  cushionCatch(ball,dt,p,nearest) {
    const previous=this.catchHands;
    let moved=false;
    if(previous){
      const D=this.body.D,W=this.wl||WL;
      for(let h=0;h<2;h++){
        // Match the actual incoming roll from the last frame before
        // the arm springs and the grip solver can apply it a second time.
        const j=9+4*h,o=4*(h?B.RHand:B.LHand);
        const dot=Math.abs(D[o]*previous[j]+D[o+1]*previous[j+1]+D[o+2]*previous[j+2]+D[o+3]*previous[j+3]);
        const start=dt*4;
        if(dot<Math.cos(start)){
          const angle=Math.acos(dot),width=dt*2.5;
          const step=start+width*(1-Math.exp((start-angle)/width));
          qnlerp(D,o,previous,j,D,o,Math.sin(step)/(Math.sin(step)+Math.sin(angle-step)));
          limitWrist(D,h,W[0],W[1]);
          moved=true;
        }
        this.palm(h,p);
        const i=h*3,x=previous[i]-p[0],y=previous[i+1]-p[1],z=previous[i+2]-p[2];
        const l=len3(x,y,z), speed=8.5*dt;
        if(l<=speed)continue;
        const k=1-speed/l,P=this.body.P,w=(h?B.RHand:B.LHand)*3;
        this.armIK(h,P[w]+x*k,P[w+1]+y*k,P[w+2]+z*k,1,0,.998);
        limitWrist(this.body.D,h,W[0],W[1]);
        moved=true;
      }
      // As the player straightens, a sleeve sweep can spread both
      // arms in opposite directions. Keep one loaded palm rolling with
      // the ball until the other one has taken the weight.
      if(nearest>BR+.014 && this.receiveT<=.10){
        const left=len3(previous[0]-previous[6],previous[1]-previous[7],previous[2]-previous[8]);
        const right=len3(previous[3]-previous[6],previous[4]-previous[7],previous[5]-previous[8]);
        const h=left<right?0:1,i=3*h;
        if(Math.min(left,right)<.175){
          p[0]=ball.x+previous[i]-previous[6];
          p[1]=ball.y+previous[i+1]-previous[7];
          p[2]=ball.z+previous[i+2]-previous[8];
          if(this.easePalm(h,p,.94*dt))moved=true;
        }
      }
      if(moved)this.body.skin();
    }
    if(moved || nearest<.2 && Math.abs(nearest-BR)>.004)
      this.seatPass(ball,dt,'hold');
    if(previous){
      // When the supporting arm is already at its speed limit, finish
      // cushioning on the ball side instead of snapping the hand back.
      if(moved || nearest<BR-.006 || nearest>BR+.006){
        let d0=this.handContact(0,p),d1=this.handContact(1,p);
        let d=d0<d1?this.handContact(0,p):d1;
        // In a low trap the torso can eject the ball across the loaded
        // hand on a single step. Near the centre a contact normal is
        // ambiguous. Recover the last supported side before reseating.
        if(d<BR-.018){
          const h=d0<d1?0:1,i=h*3;
          const prior=len3(previous[i]-previous[6],previous[i+1]-previous[7],previous[i+2]-previous[8]);
          if(prior>.10 && prior<.246){
            const x=ball.x-previous[6],y=ball.y-previous[7],z=ball.z-previous[8];
            const k=Math.min(1,8.5*dt/(len3(x,y,z)||1));
            p[0]=previous[i]+x*k;p[1]=previous[i+1]+y*k;p[2]=previous[i+2]+z*k;
            if(this.easePalm(h,p,.4*dt)){
              this.body.skin();
              this.seatPass(ball,dt,'hold',h);
              d0=this.handContact(0,p);d1=this.handContact(1,p);
              d=d0<d1?this.handContact(0,p):d1;
            }
          }
        }
        // The ball can travel a little faster than the braking elbow.
        // Close the last few millimetres with a small shoulder rotation
        // without pulling the ball back through the player's chest.
        if(d>BR+.006 && d<BR+.035){
          const h=d0<d1?0:1;
          if(this.cupCatch(h,ball,dt,d,p[0],p[1],p[2],.20,.035,.024,2)){
            this.body.skin();
          }else{
            // When the arm points straight at the ball a shoulder
            // rotation has no leverage. Reduce the held ball's step.
            const k=Math.min(1.4*dt,d-BR-.001)/d;
            const x=ball.x-p[0]*k,y=ball.y-p[1]*k,z=ball.z-p[2]*k;
            if(len3(x-previous[6],y-previous[7],z-previous[8])<11*dt &&
               !depth(this.S,this.body,x,y,z,BR,BODY_)){
              ball.x=x;ball.y=y;ball.z=z;
            }
          }
        }
        if(d>0 && d<BR-.006){
          const k=Math.min(3.4*dt,BR-.002-d,Math.max(d0,d1)-BR+.003)/d;
          if(k>0){
            const x=ball.x+p[0]*k,y=ball.y+p[1]*k,z=ball.z+p[2]*k;
            if(len3(x-previous[6],y-previous[7],z-previous[8])<12*dt &&
               !depth(this.S,this.body,x,y,z,BR,BODY_)){
              ball.x=x;ball.y=y;ball.z=z;
            }
          }
          // If the chest blocks the ball from giving, let the loaded
          // shoulder roll out with the arm's unused travel budget.
          if(d<BR-.009){
            const h=d0<d1?0:1,i=3*h;
            this.palm(h,p);
            const travel=len3(previous[i]-p[0],previous[i+1]-p[1],previous[i+2]-p[2]);
            const spare=Math.min(2.8*dt,11.4*dt-travel);
            if(spare>.001 && this.clearLayupHand(h,p,ball,null,spare/6))this.body.skin();
          }
        }
      }
      // The elbow correction above can roll an unloaded guide wrist
      // a second time. Preserve the settled grip and the forearm limits.
      const D=this.body.D;
      for(let h=0;h<2;h++){
        const j=9+4*h,o=4*(h?B.RHand:B.LHand);
        const dot=Math.abs(D[o]*previous[j]+D[o+1]*previous[j+1]+D[o+2]*previous[j+2]+D[o+3]*previous[j+3]);
        if(dot<Math.cos(11*dt)){
          this.palm(h,p);
          if(len3(ball.x-p[0],ball.y-p[1],ball.z-p[2])>.33){
            const angle=Math.acos(dot),w=Math.sin(9*dt),limits=this.wl||WL;
            qnlerp(D,o,previous,j,D,o,w/(w+Math.sin(angle-9*dt)));
            limitWrist(D,h,limits[0],limits[1]);
            this.body.skin();
          }
        }
        this.palm(h,previous,h*3);
      }
      previous[6]=ball.x;previous[7]=ball.y;previous[8]=ball.z;
      for(let j=0;j<4;j++){
        previous[9+j]=D[4*B.LHand+j];
        previous[13+j]=D[4*B.RHand+j];
      }
    }
  }
  // 預留球寬，僅繞肩旋轉，保留片段中的肘、腕和手指姿勢。
  openLob({dir,two,hand},w) {
    for(let h=0;h<2;h++){
      const turn=(h?-1:1)*(two || h===hand ? .125 : .055)*w;
      this.turnArm(h,dir.x*turn,0,dir.z*turn);
    }
    this.body.skin();
  }
  // 球路不變，接觸判定和接住後的短暫換手都量實際指掌表面。
  catchLob(ball,dt,{dir,two,hand},closest) {
    const p=this.contactProbe??=new Float32Array(3);
    const near=this.catchPad??=new Float64Array(5);
    near[0]=Infinity;
    const left=this.clearLayupHand(0,p,ball,null,0,near,two || hand===0 ? dir : null);
    const right=this.clearLayupHand(1,p,ball,null,0,near,two || hand===1 ? dir : null);
    if(left || right){
      this.body.skin();
      return true;
    }
    const held=ball===this.bl;
    if(near[0]>BR+(held ? .065 : closest ? .032 : .023))return false;
    const h=near[1];
    let d=near[0];
    p[0]=near[2];p[1]=near[3];p[2]=near[4];
    for(let i=0;i<(held?6:3) && d>BR+.003;i++){
      if(!this.cupCatch(h,ball,dt,d,p[0],p[1],p[2],Infinity,.065))break;
      this.body.skin();
      d=this.handContact(h,p,null,ball);
    }
    return d<=BR+.008;
  }
  // Limit compression before resolving individual fingers. The wrist
  // may still be turning into position as the second hand joins.
  protectPocket(dt) {
    const b=this.bl,p=this.contactProbe??=new Float32Array(3);
    for(let h=0;h<2;h++){
      this.palm(h,p);
      const x=b.x-p[0],y=b.y-p[1],z=b.z-p[2],d=len3(x,y,z);
      if(d>=BR-.006 || d<.001)continue;
      const k=Math.min(2.7*dt,.075,BR-.002-d)/d;
      this.palm(h^1,p);
      const u=b.x-p[0],v=b.y-p[1],w=b.z-p[2];
      if(u*x+v*y+w*z<0 && len3(u+k*x,v+k*y,w+k*z)<BR)continue;
      b.x+=x*k;b.y+=y*k;b.z+=z*k;
    }
  }
  // Flight starts after the actor update. Clear the new ball position on
  // the very first free frame. Carry the correction into the follow-through
  // and let it decay in time, keeping the wrist and elbow angles intact.
  clearShot(shot,ball,dt) {
    const body=this.body;
    if(!body.c.build?.hands || this.bl.on)return;
    const v=shot.handOffset ||= new Float32Array(6);
    let moved=false;
    const fade=damp(.022,dt);
    for(let h=0;h<2;h++){
      const i=h*3;
      v[i]*=fade;v[i+1]*=fade;v[i+2]*=fade;
      if(len3(v[i],v[i+1],v[i+2])<.0005)continue;
      this.turnArm(h,v[i],v[i+1],v[i+2]);moved=true;
    }
    if(moved)body.skin();
    const p=this._cp ||= [0,0,0];
    const left=this.clearLayupHand(0,p,ball,v);
    const right=this.clearLayupHand(1,p,ball,v);
    if(left || right)body.skin();
  }
  // 扣球時球路已固定。用手臂繞肩膀的微量轉動消除指掌最後的間隙，肘角和手腕角保持不變。
  closeDunkGrip() {
    const {body, rim} = this, P=body.P;
    const n=this._cp || (this._cp=[0,0,0]);
    const limit=.083*smooth(.20,.49,this.fixU)*(this.dunkPose?.lobLoad??1);
    for (let i=0;i<3;i++) {
      let moved=false;
      for (let h=0;h<2;h++) {
        if ((!rim.two && h!==rim.hand) || this.last[h][6]<.5) continue;
        const r=this.handContact(h,n);
        if (!(r>.03 && r<.22) || Math.abs(r-BR)<.0015) continue;
        const k=(h?B.RArm:B.LArm)*3, x=this.bl.x-P[k], y=this.bl.y-P[k+1], z=this.bl.z-P[k+2];
        const ax=(y*n[2]-z*n[1])/r, ay=(z*n[0]-x*n[2])/r, az=(x*n[1]-y*n[0])/r;
        const l=len3(ax,ay,az);
        if (l<.06) continue;
        const t=clamp((r-BR)/l,-limit,limit)/l;
        this.turnArm(h,ax*t,ay*t,az*t);
        moved=true;
      }
      if (!moved) break;
      body.skin();
    }
  }
  // 上籃收球後，球路片段的手和實際解算的手可能相差一段距離。
  // 沿出手側的掌面滾向指尖，讓離手事件從同一個球心接續拋物線。
  // The hands follow the scoop. Resolve misses by bending the arms;
  // never magnetise the ball to whichever fingertip happens to be near.
  supportScoop(act,p){
    const {body,bl}=this,{D,P}=body;
    const t=act.scoopT,finish=act.finishHand;
    for(let h=0;h<2;h++){
      const g=act.scoopGrip[h],w=h?39:27;
      const lead=h===act.scoopHand;
      const support=lead || g.w>.94;
      const j=h?52:36;
      const rx=P[w],ry=P[w+1],rz=P[w+2],offset=g.offset;
      const base=g.base ||= new Float32Array(4);
      for(let i=0;i<4;i++)base[i]=D[j+i];
      if(g.w>.001 || support){
        const sg=h?-1:1,yaw=this.an.root.yaw,s=Math.sin(yaw),c=Math.cos(yaw);
        // A moving palm needs both a normal and a tangent. Preserve the
        // direction of the fingers through the exchange, including when
        // the old hand rotation is opposite the new contact normal.
        const rise=.46+.70*smooth(.55,.93,t);
        const r=BR+.015*this.k;
        const pole=g.pole ||= [0,0,0];
        // During a handoff the far arm reaches across the ribs. Roll
        // its elbow forward with the ball, then let it drop under the
        // wrist as the ball returns to that side of the chest.
        const across=sg*((bl.x-P[w-6])*c-(bl.z-P[w-4])*s)/this.k;
        const wrap=smooth(.08,.34,-across);
        const flare=.88+.25*wrap,forward=-.32+1.01*wrap;
        pole[0]=flare*c*sg+forward*s;
        pole[1]=-.91;
        pole[2]=-flare*s*sg+forward*c;
        this.pole=pole;
        this.rimBasis=1;
        let nx=g.x,ny=g.y,nz=g.z;
        for(let n=0;n<4;n++){
          let x=s-.17*c*sg,y=rise,z=c+.17*s*sg;
          if(n){
            x=x*.82+(P[w]-P[w-3])/this.aB;
            y=y*.82+(P[w+1]-P[w-2])/this.aB;
            z=z*.82+(P[w+2]-P[w-1])/this.aB;
          }
          const proj=x*nx+y*ny+z*nz;
          x-=proj*nx;y-=proj*ny;z-=proj*nz;
          const scale=1/(len3(x,y,z)||1);
          basis(H2,0,sg,x*scale,y*scale,z*scale,nx,ny,nz);
          D.set(handQuat,j);
          if(n){
            limitWrist(D,h,.91,.81);
            qrot(T,0,D,j,0,1,0);
            nx=T[0];ny=T[1];nz=T[2];
          }
          this.palm(h,p);
          const dx=bl.x+r*nx-p[0],dy=bl.y+r*ny-p[1],dz=bl.z+r*nz-p[2];
          this.armIK(h,P[w]+dx,P[w+1]+dy,P[w+2]+dz,1,0);
        }
        if(!lead)qnlerp(D,j,base,0,D,j,g.w);
      }
      // Continue the same shoulder-relative velocity bound AFTER support
      // reaches zero. Otherwise the departing wrist jumps to the clip.
      if(!lead){
        const fx=lerp(rx,P[w],g.w),fy=lerp(ry,P[w+1],g.w),fz=lerp(rz,P[w+2],g.w);
        const ax=P[w-6]+offset[0],ay=P[w-5]+offset[1],az=P[w-4]+offset[2];
        const u=Math.min(1,4.5*this.dt_/(len3(fx-ax,fy-ay,fz-az)+1e-8));
        this.armIK(h,lerp(ax,fx,u),lerp(ay,fy,u),lerp(az,fz,u),1,0);
      }
      this.pole=null;this.rimBasis=null;
      followPalm(D,h,act.palms,this.dt_,false,[.98,.87]);
      limitWrist(D,h,.98,.87);
      // Keep a little air between the ball and the back of the guide
      // hand as the palm turns in. A rolling hand cannot support a ball
      // with its knuckles, even if those are the nearest vertices.
      this.palm(h,p);
      qrot(T,0,D,j,0,-1,0);
      const face=T[0]*(bl.x-p[0])+T[1]*(bl.y-p[1])+T[2]*(bl.z-p[2]);
      const clearance=lead?0:.019*(1-smooth(.01,.09,face));
      const target=BR+.0009+clearance;
      body.skin();
      for(let i=0;i<4;i++){
        const d=this.handContact(h,p);
        // A guide hand may miss the exchange. Never pull it the last
        // few centimetres in a single frame to satisfy the lead grip.
        if(d<.001 || Math.abs(d-target)<.0003 ||
           (!lead && d>target+(support && !clearance?Math.min(.022,1.2*this.dt_):0)))break;
        const f=(d-target)/d;
        this.armIK(h,P[w]+p[0]*f,P[w+1]+p[1]*f,P[w+2]+p[2]*f,1,0);
        limitWrist(D,h,.98,.87);body.skin();
      }
      if(this.clearLayupHand(h,p))body.skin();
    }
    for(let h=0;h<2;h++){
      const i=h?39:27,offset=act.scoopGrip[h].offset;
      for(let j=0;j<3;j++)offset[j]=P[i+j]-P[i-6+j];
      for(let j=0;j<4;j++)act.palms[h*4+j]=D[i/3*4+j];
    }
    if(act.scoopHand!==finish && t>.36 && this.handContact(finish,p)<BR+.006){
      this.palm(finish,p);
      qrot(T,0,D,finish?52:36,0,-1,0);
      if(T[0]*(bl.x-p[0])+T[1]*(bl.y-p[1])+T[2]*(bl.z-p[2])>.07)
        act.scoopHand=finish;
    }
  }
  layupContact(act,p) {
    const {body,bl}=this, P=body.P;
    const distance=k=>len3(bl.x-P[k],bl.y-P[k+1],bl.z-P[k+2]);
    const l=distance(B.LHand*3),r=distance(B.RHand*3);
    if(Math.min(l,r)>.64){act.carrySide=null;return}
    // 換手時依指尖到球面的距離選接觸點。掌根較近的手不一定還碰得到球。
    const transfer=Math.max(l,r)<.40 || Math.abs(l-r)<.12;
    let h=transfer ? +(this.handContact(0,p)>this.handContact(1,p)) : +(r<l);
    // Keep the ball in the hand that has it. The recorded path runs between
    // the palms during the gather, so the nearer one can alternate from tick
    // to tick. Hand over only when both hands are really on the ball.
    if(act.side!=null && h!==act.side && !this.fr_ &&
       Math.abs(this.handContact(0,p)-BR)+Math.abs(this.handContact(1,p)-BR)>.09)h=act.side;
    act.side=h;
    const k=(h?B.RHand:B.LHand)*3;
    if(!transfer && act.carrySide===h && !this.fr_){
      const dx=bl.x-P[k]-act.bx,dy=bl.y-P[k+1]-act.by,dz=bl.z-P[k+2]-act.bz;
      const s=1-Math.min(1,2.6*this.dt_/(len3(dx,dy,dz)||1));
      bl.x-=s*dx; bl.y-=s*dy; bl.z-=s*dz;
    }
    // 先貼主手，另一隻手只在壓入球面時推出，避免兩隻手互相拉扯。
    for(let j=0;j<=(transfer?1:0);j++){
      for(let i=0;i<3;i++){
        const d=this.handContact(h^j,p);
        if(!(d>.001 && d<.65) || Math.abs(d-BR)<.001 || (j && d>BR))break;
        const step=(BR-d)/d;
        bl.x+=p[0]*step; bl.y+=p[1]*step; bl.z+=p[2]*step;
        if(step<0)break;
      }
    }
    p[0]=bl.x;p[1]=bl.y;p[2]=bl.z;
    pushOut(this.S,body,p,BR+.005,BODY_,true,2);
    bl.x=p[0]; bl.y=Math.max(BR,p[1]); bl.z=p[2];
    // Between the last bounce and the gather the ball still has to travel.
    // Let it cross the gap over a few ticks instead of appearing in the palm.
    const seen=this.ballSeen,limit=6.4*this.dt_;
    if(this.ballKnown && !this.fr_){
      const dx=bl.x-P[9]-seen[0],dy=bl.y-P[10]-seen[1],dz=bl.z-P[11]-seen[2],far=len3(dx,dy,dz);
      if(far>limit){
        const q=limit/far-1;
        bl.x+=dx*q;bl.y=Math.max(BR,bl.y+dy*q);bl.z+=dz*q;
      }
    }
    act.bx=bl.x-P[k];act.by=bl.y-P[k+1];act.bz=bl.z-P[k+2];
    act.carrySide=transfer?null:h;
    const left=this.clearLayupHand(0,p),right=this.clearLayupHand(1,p);
    if(left || right)body.skin();
  }
  // The free hand gives way to the ball. It starts to move before the skin
  // touches and carries the offset over to the next frames, so it neither
  // jumps out nor snaps back within a single tick.
  clearFreeHand(h,p){
    const {body,bl}=this,P=body.P,dt=this.dt_;
    const w=(h?B.RHand:B.LHand)*3,o=h*3;
    const v=this.freeOffset ||= new Float32Array(6);
    const reach=()=>len3(P[w]-bl.x,P[w+1]-bl.y,P[w+2]-bl.z)<=.36;
    const shift=(x,y,z)=>{
      this.armIK(h,P[w]+x,P[w+1]+y,P[w+2]+z,1,0);
      limitWrist(body.D,h,WL[0],WL[1]);body.skin();
    };
    const fade=damp(.055,dt);
    v[o]*=fade;v[o+1]*=fade;v[o+2]*=fade;
    if(len3(v[o],v[o+1],v[o+2])>.0004)shift(v[o],v[o+1],v[o+2]);
    else v[o]=v[o+1]=v[o+2]=0;
    if(!reach())return;
    const d=this.handContact(h,p);
    if(d>=BR+.016 || d<.001)return;
    // Slide the free hand outwards with elbow flexion. A shoulder-only
    // rotation here can swing the wrist to the far side of the ball.
    const need=BR+.0007-d;
    const f=-(need>0 ? Math.min(need,1.45*dt) : Math.min((BR+.016-d)*.30,.30*dt))/d;
    const x=f*p[0],y=f*p[1],z=f*p[2];
    v[o]+=x;v[o+1]+=y;v[o+2]+=z;
    shift(x,y,z);
  }
  clearDribble(){
    const p=this._cp ||= [0,0,0];
    for(let h=0;h<2;h++)this.clearFreeHand(h,p);
    // At a sudden change of direction the outgoing hand can overtake
    // the falling ball. Clear the residual overlap with a rigid arm arc,
    // without steering the flight or rolling the fingers into a fist.
    const {body,bl}=this;
    const h=bl.up?bl.to:bl.from;
    if(this.clearLayupHand(h,p))body.skin();
  }
  // Apply the same limit across the airborne / held boundary. Keep
  // the contact offset for a short give on the already intercepted ball.
  brakeTrap(ball,last,dt){
    const p=this.contactProbe??=new Float32Array(3);
    let moved=false;
    for(let h=0;h<2;h++){
      this.palm(h,p);
      const x=p[0],y=p[1],z=p[2];
      const d=len3(x-ball.x,y-ball.y,z-ball.z);
      if(!this.easePalm(h,last[h],11*dt))continue;
      moved=true;
      this.palm(h,p);
      if(d<=.1701 && len3(x-p[0],y-p[1],z-p[2])<5*dt){
        ball.x+=p[0]-x;ball.y+=p[1]-y;ball.z+=p[2]-z;
      }
    }
    if(moved)this.body.skin();
    // A wrist roll can expose a new pad. Slide a short distance
    // around the grip, keeping the same legal radius and checking
    // the other hand and torso before accepting the displacement.
    for(let h=0;h<2;h++){
      const d=this.handContact(h,p,null,ball);
      if(!(d>0) || d>=BR-.008 && d<=BR+.006)continue;
      const nx=p[0]/d,ny=p[1]/d,nz=p[2]/d;
      this.palm(h,p);
      const a=ball.x-p[0],b=ball.y-p[1],c=ball.z-p[2],r=len3(a,b,c);
      if(r>.1701)continue;
      const k=clamp(BR-.001-d,-1.5*dt,3*dt);
      let x=a+nx*k,y=b+ny*k,z=c+nz*k;
      if(d<BR-.018 && r>.15){
        // Near the edge of the grip the normal correction is blocked.
        // Let the ball roll along the tangent instead of clamping it
        // straight back into the same finger.
        const dot=(nx*a+ny*b+nz*c)/r;
        if(dot>.25){
          const t=Math.sqrt(Math.max(0,1-dot*dot));
          const roll=Math.min(.037,5.4*dt,(BR-.002-d)/Math.max(.25,t))/Math.max(.15,t);
          x=a+(nx-dot*a/r)*roll;y=b+(ny-dot*b/r)*roll;z=c+(nz-dot*c/r)*roll;
        }
      }
      const m=Math.min(1,.16995/(len3(x,y,z)||1));
      const q=this.trapPoint??={};
      q.x=p[0]+x*m;q.y=p[1]+y*m;q.z=p[2]+z*m;
      if(Math.abs(this.handContact(h,p,null,q)-BR)<Math.abs(d-BR) &&
         this.handContact(h^1,p,null,q)>=BR-.004 && !depth(this.S,this.body,q.x,q.y,q.z,BR,BODY_)){
        ball.x=q.x;ball.y=q.y;ball.z=q.z;
      }
    }
  }
  // A rear clip crosses its release event between two display samples.
  // Limit the palm relative to the last solved pose on both sides of that
  // event. Move the elbow with the wrist through the follow-through.
  easePalm(hand,prev,cap){
    const p=this._cp??=new Float32Array(3),{P,D}=this.body,W=this.wl||WL;
    this.palm(hand,p);
    const x=p[0]-prev[0],y=p[1]-prev[1],z=p[2]-prev[2],d=len3(x,y,z);
    if(d<=cap)return false;
    const j=(hand?B.RHand:B.LHand)*3,k=1-cap/d;
    this.armIK(hand,P[j]-k*x,P[j+1]-k*y,P[j+2]-k*z,1,0);
    limitWrist(D,hand,W[0],W[1]);
    return true;
  }
  // A turn around the hip or an underhand pass can put the ball outside
  // the original reach after the final torso clearance. Keep the solved
  // ball path and flex the elbow to put the passing pads on its surface.
  trackPass(hand,rear){
    const {body,bl}=this,P=body.P,p=this._cp,W=this.wl||WL;
    const prev=rear?.wrapGrip,dt=this.dt_;
    if(prev && !this.fr_ && dt>0){
      if(this.easePalm(hand,prev,6.8*dt))body.skin();
      // The trailing hip occasionally kicks the planned arc forward.
      // Keep the centre outside the kit while rounding off the corner.
      const x=bl.x-prev[3],y=bl.y-prev[4],z=bl.z-prev[5],d=len3(x,y,z);
      if(d>6.4*dt){
        const k=6.4*dt/d;
        p[0]=prev[3]+k*x;p[1]=prev[4]+k*y;p[2]=prev[5]+k*z;
        pushOut(this.S,body,p,BR+.005,BODY_,true,2);
        bl.x=p[0];bl.y=p[1];bl.z=p[2];
      }
    }
    for(let j=0;j<2;j++){
      const h=hand^j,w=(h?B.RHand:B.LHand)*3;
      if(j && len3(P[w]-bl.x,P[w+1]-bl.y,P[w+2]-bl.z)>.35)continue;
      // Only the lead hand follows the ball. Slide along the pad's
      // tangent while closing, so changing the nearest finger cannot
      // cause a one-tick jump to the opposite side of the ball.
      for(let i=0;i<8;i++){
        const d=this.handContact(h,p),gap=d-BR;
        if(d<.001 || gap>.28 || (j && gap>0))break;
        const nx=p[0]/d,ny=p[1]/d,nz=p[2]/d;
        const k=clamp(gap,-.045,.05);
        let dx=nx*k,dy=ny*k,dz=nz*k;
        if(!j && prev && !this.fr_ && dt>0 && i<6){
          this.palm(h,p);
          const x=p[0]+dx-prev[0],y=p[1]+dy-prev[1],z=p[2]+dz-prev[2];
          const m=len3(x,y,z),cap=6.4*dt;
          if(m>cap){
            const dot=x*nx+y*ny+z*nz,f=1-cap/m;
            dx-=(x-nx*dot)*f;dy-=(y-ny*dot)*f;dz-=(z-nz*dot)*f;
          }
        }
        if(dx*dx+dy*dy+dz*dz<.002*.002)break;
        this.armIK(h,P[w]+dx,P[w+1]+dy,P[w+2]+dz,1,0);
        limitWrist(body.D,h,W[0],W[1]);
        body.skin();
      }
    }
    // Solving a fingertip change may consume the headroom left
    // by the first elbow pass. Slow that final motion and carry the
    // ball by the same few millimetres if the trailing hip is clear.
    if(prev && !this.fr_ && dt>0){
      this.palm(hand,p);
      const x=p[0],y=p[1],z=p[2];
      if(len3(x-prev[0],y-prev[1],z-prev[2])>11.7*dt){
        this.easePalm(hand,prev,11.25*dt);
        body.skin();
        this.palm(hand,p);
        const a=bl.x+p[0]-x,b=bl.y+p[1]-y,c=bl.z+p[2]-z;
        if(!depth(this.S,body,a,b,c,BR,BODY_)){
          bl.x=a;bl.y=b;bl.z=c;
        }
      }
    }
    if(rear){
      const q=rear.wrapGrip??=new Float32Array(6);
      this.palm(hand,q);
      q[3]=bl.x;q[4]=bl.y;q[5]=bl.z;
    }
    // Resume the damped follow-through from the solved wrist. During
    // the windup preserve the elbow's original sweep around the hip.
    const hist=this.motionHistory;
    if(hist && (!rear || this.an.f-rear.from>9)){
      const w=(hand?B.RHand:B.LHand)*3,decay=Math.pow(.5,Math.min(1,60*dt));
      for(let i=0;i<6;i++){
        const j=hand*12+(i<3?i:i+3);
        hist[j]=P[w-3+i]-P[w-6+i];
        hist[j+3]*=decay;
      }
    }
  }
  // In a rear pass the wrist limit can leave a gap around the trailing
  // hip. Close it with the elbow, keeping the planned ball arc and the
  // free hand independent. The ordinary surface test handles compression.
  closePass(hand,weight,stroke){
    const {body,bl}=this,P=body.P,V=this._cp??=[0,0,0];
    let changed=false;
    for(let h=0;h<2;h++){
      if(hand>=0 && hand!==h)continue;
      const w=(h?B.RHand:B.LHand)*3;
      // Keep the palms on opposite rear quadrants through a two-hand
      // push. Distance alone also accepts both hands on top of the ball.
      if(hand===-1 && stroke && !stroke.high){
        const g=stroke.grips[h],o=(h?B.RHand:B.LHand)*4,D=body.D;
        qrot(T,0,D,o,0,-1,0);
        qbetween(T,4,T[0],T[1],T[2],-g.x,-g.y,-g.z);
        qmul(H1,0,T,4,D,o);
        qnlerp(D,o,D,o,H1,0,.84*weight);
        limitWrist(D,h,WL[0],WL[1]);
        this.palm(h,V);
        const x=bl.x+g.x*(BR+.006)-V[0],y=bl.y+g.y*(BR+.006)-V[1],z=bl.z+g.z*(BR+.006)-V[2];
        const reach=weight*Math.min(1,.116/(len3(x,y,z)||1));
        this.armIK(h,P[w]+x*reach,P[w+1]+y*reach,P[w+2]+z*reach,1,0,.995);
        limitWrist(D,h,WL[0],WL[1]);
        changed=true;
      }
      for(let i=0;i<3;i++){
        this.palm(h,V);
        const x=bl.x-V[0],y=bl.y-V[1],z=bl.z-V[2],d=len3(x,y,z);
        if(d<BR+.018 || d>.58)break;
        const k=weight*Math.min(.095,d-BR-.011)/d;
        this.armIK(h,P[w]+x*k,P[w+1]+y*k,P[w+2]+z*k,1,0,.995);
        limitWrist(body.D,h,WL[0],WL[1]);
        changed=true;
      }
    }
    if(changed)body.skin();
  }
  contactBall() {
    const {body,bl,S}=this, P=body.P;
    const p = this._cp || (this._cp = [0, 0, 0]);
    if(this.an.act?.scoopGrip && bl.m==='path')return this.supportScoop(this.an.act,p);
    // Drive the arm to contact on dribbles. A gap to the fingers must
    // never produce an attractive impulse on the basketball.
    if(body.c.build?.parts && bl.src==='d' && bl.m==='drib' && bl.h>=0 && !this.receiveT){
      const h=bl.h,iw=(h?B.RHand:B.LHand)*3;
      const hist=this.motionHistory;
      for(let pass=0;pass<12;pass++){
        const d=this.handContact(h,p),gap=d-BR-.0008;
        if(d<.001 || Math.abs(gap)<.00036 || gap>.62 || (gap>0&&this.last[h][6]<.3))break;
        const f=clamp(gap,-.055,.043)/d;
        this.armIK(h,P[iw]+p[0]*f,P[iw+1]+p[1]*f,P[iw+2]+p[2]*f,1,0,.998);
        limitWrist(body.D,h,WL[0],WL[1]);
        body.skin();
      }
      // The elbow can already be at its flexion stop on the first
      // downstroke from a two-hand hold. Only a compressive contact
      // can move the ball. Never project a positive gap back to the hand.
      for(let pass=0;pass<4;pass++){
        const d=this.handContact(h,p);
        if(d>=BR+.0002 || d<.001)break;
        const w=(BR+.0008-d)/d;
        bl.x+=p[0]*w;bl.y=Math.max(BR,bl.y+p[1]*w);bl.z+=p[2]*w;
      }
      // Use the corrected arm as the initial pose for the next frame.
      // Otherwise the spring replays the whole wrist offset on release.
      if(hist && this.preStep){
        for(let i=0;i<6;i++){
          const j=h*12+(i<3?i:i+3),e=P[iw-3+i]-P[iw-6+i];
          const n=Math.max(.1,60*this.dt_);
          hist[j+3]=clamp((e-this.preStep[j])/n,-.072,.072);
          hist[j]=e;
        }
      }
      for(let j=0;j<2;j++){
        const k=(h?B.RArm:B.LArm)+j;
        qinvmul(this.ar,(h*3+j)*4,body.D,B.UpperChest*4,body.D,k*4);
      }
      this.clearFreeHand(h^1,p);
      return;
    }
    let dx = 0, dy = 0, dz = 0, count = 0;
    // Only a secured low catch may follow the pad as the knees extend.
    // Use the skinned surface already sampled for penetration, after the
    // sleeve and shorts clearances have changed the final hand position.
    const scoop=bl.on && bl.m==='hold' && !bl.fly && this.receiveT>0 &&
      !this.an.air && !this.an.act && this.an.receiveDrop>.045 && this.dt_>0;
    let nearest=Infinity,sx=0,sy=0,sz=0;
    for (let h = 0; h < 2; h++) {
      const k = (h ? B.RHand : B.LHand)*3;
      if (len3(P[k]-bl.x, P[k+1]-bl.y, P[k+2]-bl.z) > .38) continue;
      const r=this.handContact(h,p);
      if(scoop && r<nearest){
        nearest=r;sx=p[0];sy=p[1];sz=p[2];
      }
      if (r>=BR-.002 || !r) continue;
      const [nx,ny,nz]=p, gain=(BR-.002-r)/r;
      dx += nx*gain; dy += ny*gain; dz += nz*gain; count++;
    }
    const gain = Math.min(1/(count || 1), .028/(len3(dx,dy,dz) || 1));
    p[0] = bl.x + dx*gain; p[1] = bl.y + dy*gain; p[2] = bl.z + dz*gain;
    if(scoop && nearest>BR+.001 && nearest<BR+.095){
      // Fade out as the stance rises. Cap correction speed and never
      // reach across empty space, move a free ball or pull through a hand.
      const weight=smooth(.045,.08,this.an.receiveDrop)*smooth(.095,.06,nearest-BR);
      // On the first tick the new two-hand pocket can move away from
      // the intercepting pad faster than it can settle (notably at 120 Hz).
      // Cancel that separating component only, keeping tangential travel.
      const away=this.receiveT>.175 && bl.vx!=null ?
        Math.max(0,(bl.vx*sx+bl.vy*sy+bl.vz*sz)/nearest) : 0;
      const budget=1.52+Math.min(2,away*.45)*smooth(.175,.195,this.receiveT);
      const shift=weight*Math.min(nearest-BR-.001,budget*this.dt_,.051)/nearest;
      p[0]-=sx*shift;p[1]-=sy*shift;p[2]-=sz*shift;
    }
    pushOut(S, body, p, BR + .005, BODY_, true, 2);
    bl.x = p[0]; bl.y = Math.max(BR, p[1]); bl.z = p[2];
    const a=this.an.act;
    if(a?.layup && (a.scoop || a.ev.rel-this.an.f<=16) && this.dt_>0)this.layupContact(a,p);
  }
  // 收球、換手、接球的瞬間手還沒到位時：手掌、手背、手腕貼著球面滑過去，不從球裡面穿過去
  ballPen(h, o) { const { body, bl } = this, P = body.P, D = body.D, kk = this.k, w = h ? B.RHand : B.LHand, w3 = w * 3, sg = h ? -1 : 1; let sx = 0, sy = 0, sz = 0; o[0] = o[1] = o[2] = 0; if (len3(P[w3] - bl.x, P[w3+1] - bl.y, P[w3+2] - bl.z) > .36) return 0;
    for (let it = 0; it < 3; it++) { let m = .003, nx = 0, ny = 0, nz = 0; for (const [ex, ey, ez, r] of RC_) { qrot(T, 0, D, w * 4, ex * sg * kk, ey * kk, ez * kk); const x = P[w3] + T[0] + sx - bl.x, y = P[w3+1] + T[1] + sy - bl.y, z = P[w3+2] + T[2] + sz - bl.z, d = len3(x, y, z) || 1e-4, q = BR + r * kk * .92 - d; if (q > m) { m = q; nx = x / d; ny = y / d; nz = z / d; } }
        for (const v of this.S.hand[h].hull) {
          qrot(T, 0, D, w*4, v[0], v[1], v[2]);
          const x = P[w3]+T[0]+sx-bl.x, y = P[w3+1]+T[1]+sy-bl.y, z = P[w3+2]+T[2]+sz-bl.z;
          const d = len3(x,y,z) || .0001;
          if (BR - d > m) { m = BR - d; nx = x/d; ny = y/d; nz = z/d; }
        }
      if (m <= .003) break; sx += nx * m; sy += ny * m; sz += nz * m; }
    o[0] = sx; o[1] = sy; o[2] = sz; return Math.abs(sx) + Math.abs(sy) + Math.abs(sz); }
  ballClear() { const P = this.body.P, o = this._bp || (this._bp = [0, 0, 0]); for (let h = 0; h < 2; h++) { if (this.ballPen(h, o) > .001) { const w3 = (h ? B.RHand : B.LHand) * 3; this.armIK(h, P[w3] + o[0], P[w3+1] + o[1], P[w3+2] + o[2], 1); } } }
  // 空著的手：不插進自己的身體，也不插進正在飛的球
  selfClear(dt) { if (globalThis.LITE) return; const { body, bl, S } = this, P = body.P, D = body.D; for (let h = 0; h < 2; h++) { const v = this.hv[h], w = h ? B.RHand : B.LHand, hold = this.last[h][6] > .3, sg = h ? -1 : 1, kk = this.k; let sx = 0, sy = 0, sz = 0;
      if (!hold) { for (const [ex, ey] of handProbes) { qrot(T, 0, D, w*4, ex * sg * kk, ey * kk, 0); const p = this._sp || (this._sp = [0, 0, 0]), x = P[w*3] + T[0] + sx, y = P[w*3+1] + T[1] + sy, z = P[w*3+2] + T[2] + sz; p[0] = x; p[1] = y; p[2] = z; pushOut(S, body, p, .020, SELF_, false, 1); if (bl.on) { const dx = p[0] - bl.x, dy = p[1] - bl.y, dz = p[2] - bl.z, d = len3(dx, dy, dz) || 1, pen = BR + .016 - d; if (pen > 0) { p[0] += dx / d * pen; p[1] += dy / d * pen; p[2] += dz / d * pen; } } sx += p[0] - x; sy += p[1] - y; sz += p[2] - z; } }
      const l = len3(sx, sy, sz); if (l > .22) { sx *= .22 / l; sy *= .22 / l; sz *= .22 / l; } const k = 1 - damp(l > .004 ? .018 : .07, dt); v[0] += (sx - v[0]) * k; v[1] += (sy - v[1]) * k; v[2] += (sz - v[2]) * k; const g = this.noCS ? (hold ? 0 : 1) : 1 - clamp(this.last[h][6]); if (g > .02 && Math.abs(v[0]) + Math.abs(v[1]) + Math.abs(v[2]) > .003) this.armIK(h, P[w*3] + v[0] * g, P[w*3+1] + v[1] * g, P[w*3+2] + v[2] * g, 1); } }
  // 坐在椅子上：背碰到椅背就停住，不會躺進椅背裡（整個上半身繞著腰轉回來，頭少轉一點、眼睛仍看前面）
  leanOn(dt) {
    const { P, D } = this.body, Z = this.seat, k = this.k, py = P[4], pz = P[5]; let t = 0; if (Z) { const B_ = [[4, .112], [7, .128], [10, .138], [13, .085]]; for (let i = 0; i < 3; i++) for (const u of [0, .34, .67, 1]) { const [a, r] = B_[i], [b, q] = B_[i + 1], y = lerp(P[a], P[b], u), z = lerp(P[a + 1], P[b + 1], u) - lerp(r, q, u) * k; if (y > Z.y + .02 || y < py + .06 || z >= Z.z) continue; t = Math.max(t, Math.asin(clamp((Z.z - z) / len2(y - py, lerp(P[a + 1], P[b + 1], u) - pz), 0, .9))); } }
    this.sl = lerp(t, this.sl || 0, this.sl == null ? 0 : damp(.10, dt)); if (this.sl < .002) return; const rot = (a, i, q) => { const s = Math.sin(a / 2); T[0] = s; T[1] = T[2] = 0; T[3] = Math.cos(a / 2); if (q) { T[4] = D[i*4]; T[5] = D[i*4+1]; T[6] = D[i*4+2]; T[7] = D[i*4+3]; qmul(D, i*4, T, 0, T, 4); } };
    const c = Math.cos(this.sl), s = Math.sin(this.sl); rot(this.sl * .5, 0, true); for (let i = 1; i < 14; i++) { if (i > 1) { const y = P[i*3+1] - py, z = P[i*3+2] - pz; P[i*3+1] = py + y * c - z * s; P[i*3+2] = pz + y * s + z * c; } rot(this.sl * (i === 5 ? .45 : i === 4 ? .75 : 1), i, true); }
  }
  // 雙手抱胸：後面那隻手收在另一隻手臂底下，前面那隻手搭在另一側上臂上；離胸口多遠照自己的體型量
  foldArms(dt) {
    const F = this.fold; this.fw = lerp(F ? 1 : 0, this.fw || 0, damp(.11, dt)); const w = smooth(.02, .97, this.fw); if (w < .01) return; if (F) this.fs = F.s ? 1 : 0;
    const { body, S } = this, P = body.P, D = body.D, kk = this.k, c4 = B.UpperChest * 4, ox = (P[21] + P[33]) / 2, oy = (P[22] + P[34]) / 2, oz = (P[23] + P[35]) / 2, q = this._fq || (this._fq = [0, 0, 0]), at = (x, y, z) => { qrot(T, 0, D, c4, x * kk, y * kk, z * kk); q[0] = ox + T[0]; q[1] = oy + T[1]; q[2] = oz + T[2]; };
    if (this.fz == null) this.fz = chestZ(body.c, kk);   // 用站直時的身形量
    const front = this.fs ? 0 : 1, FD = this.FD || { fw: [.030, -.160, .044], uw: [.040, -.262, .036], ff: [-.86, .02, -.52], uf: [-.90, .04, -.42], fu: [-.50, .18, .85], uu: [-.20, -.50, .84], fp: [.42, -.78, .45], up: [.30, -.94, .10] };
    for (const h of [1 - front, front]) { const g = h ? -1 : 1, fr = h === front, W = fr ? FD.fw : FD.uw, f = fr ? FD.ff : FD.uf, u = fr ? FD.fu : FD.uu, o4 = (h ? B.RHand : B.LHand) * 4, a = this._fold12 || (this._fold12 = new Float32Array(12));
      qrot(a, 0, D, c4, f[0] * g, f[1], f[2]); qrot(a, 3, D, c4, u[0] * g, u[1], u[2]); qrot(a, 6, D, c4, (fr ? FD.fp : FD.up)[0] * g, (fr ? FD.fp : FD.up)[1], (fr ? FD.fp : FD.up)[2]); { const l = len3(a[0], a[1], a[2]); a[0] /= l; a[1] /= l; a[2] /= l; }
      basis(H2, 0, h ? -1 : 1, a[0], a[1], a[2], a[3], a[4], a[5]); if (!isFinite(H2[0] + H2[1] + H2[2] + H2[3] + a[6] + a[7] + a[8] + this.fz)) { if (typeof window !== 'undefined') { window.__nanFold = (window.__nanFold || 0) + 1; if (!window.__nanFoldIn) window.__nanFoldIn = { a: [...a], fz: this.fz, kk, chest: [D[c4], D[c4+1], D[c4+2], D[c4+3]], o: [ox, oy, oz] }; } continue; } T[12] = D[o4]; T[13] = D[o4+1]; T[14] = D[o4+2]; T[15] = D[o4+3]; qnlerp(D, o4, T, 12, H2, 0, w); at(-g * W[0], W[1], this.fz + W[2]); this.pole = [a[6], a[7], a[8]]; this.armIK(h, q[0], q[1], q[2], w); this.pole = null; if (w > .4) this.fp[h] = fr ? 'relax' : 'open'; }
  }
  // 手肘、前臂、上臂不插進自己的身體和大腿：先把手肘繞著「肩膀到手腕」這條軸轉開（手的位置不動）；空著的手還不夠就整隻手臂往外張一點
  armClear(dt) {
    if (globalThis.LITE) return;   // 測試用：大量電腦對打時不算「手臂不穿進身體」這種只影響畫面的修正
    if (window.NOAC) return; const { body, S } = this, P = body.P, D = body.D, kk = this.k, st = this.ac || (this.ac = [{ a: 0, w: [0, 0, 0] }, { a: 0, w: [0, 0, 0] }]);
    if (this.fold) return; const an = this.an, soft = !!(an.act && an.act.amb) || !!(an.ov && an.ov.w > .3 && an.ov.gs), tol = soft ? .006 : .003, mxT = soft ? .40 : .5;   // 抱胸、扶腰這種本來就貼著身體的姿勢：只修明顯插進去的，不把姿勢拆掉
    // Wider upper arms and separate jersey on the rebuilt player. Account
    // for the deltoid and biceps, including the part near the armhole.
    const fitted=body.c.build?.parts && !soft && !(this.rim && this.fixU>.2);
    const size=body.c.H/2.14;
    const elbowR=fitted ? .055*size : .045*kk, upperR=fitted ? .074*size : .050*kk;
    qrot(T, 0, D, B.UpperChest * 4, 1, 0, 0); const LX = T[0], LY = T[1], LZ = T[2];
    for (let h = 0; h < 2; h++) {
      const g = h ? -1 : 1, s = (h ? B.RArm : B.LArm) * 3, e = s + 3, w = s + 6, Q = st[h], sx = P[s], sy = P[s+1], sz = P[s+2]; let ux = P[w] - sx, uy = P[w+1] - sy, uz = P[w+2] - sz; const l = len3(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
      const ex = P[e] - sx, ey = P[e+1] - sy, ez = P[e+2] - sz, q = ex*ux + ey*uy + ez*uz, bx = ux*q, by = uy*q, bz = uz*q, vx = ex - bx, vy = ey - by, vz = ez - bz, cx = uy*vz - uz*vy, cy = uz*vx - ux*vz, cz = ux*vy - uy*vx, WX = P[w], WY = P[w+1], WZ = P[w+2];
      // Every term in the score is nonnegative. Stop testing an elbow
      // candidate as soon as its lower bound cannot beat the best pose.
      const low=smooth(.02,.16,sy-WY);

      let tgt=0;
      const m0=armDepth(S,body,fitted,kk,elbowR,upperR,sx,sy,sz,WX,WY,WZ,sx+bx+vx,sy+by+vy,sz+bz+vz,Infinity);
      if(m0>tol+.001){
        const cur=Q.a;
        const o0=Math.max(0,.03-((bx+vx)*LX+(by+vy)*LY+(bz+vz)*LZ)*g)*2.2+
          Math.max(0,by+vy+.13*kk)*2.6*low;
        let best=m0*14;
        const angles=cur?bentAngles:SW_,cs=elbowCos[cur?1:0],sn=elbowSin[cur?1:0];
        for(let i=0;i<angles.length;i++){
          const a=cur && i<3 ? (i===0?cur:i===1?cur+.16:cur-.16) : angles[i];
          if(soft && Math.abs(a)>.72)continue;
          const cost=Math.abs(a)*.10,shift=Math.abs(a-cur)*.05;
          if(cost+shift>=best)continue;
          const c=cur && i<3?Math.cos(a):cs[i],n=cur && i<3?Math.sin(a):sn[i];
          const x=vx*c,y=vy*c,z=vz*c,u=cx*n,v=cy*n,w=cz*n;
          const odd=Math.max(0,.03-((bx+x+u)*LX+(by+y+v)*LY+(bz+z+w)*LZ)*g)*2.2+
            Math.max(0,by+y+v+.13*kk)*2.6*low;
          const bias=Math.max(0,odd-o0);
          if(bias+cost+shift>=best)continue;
          const m=armDepth(S,body,fitted,kk,elbowR,upperR,sx,sy,sz,WX,WY,WZ,sx+bx+x+u,sy+by+y+v,sz+bz+z+w,.005+(best-bias-cost-shift)/14+1e-12);
          const score=Math.max(0,m-.005)*14+bias+cost+shift;
          if(score<best){best=score;tgt=a}
        }
      }
      const lim = dt * 11; Q.a += clamp((tgt - Q.a) * (1 - damp(.03, dt)), -lim, lim); if (Math.abs(Q.a) > .004) this.swivel(h, Q.a, ux, uy, uz);
      // The second pass tests the same elbow, forearm and biceps points
      // in the same pose unless the swivel just changed the joints.
      // Retest near the threshold to cover roundoff in the decomposition.
      const clear=Math.abs(Q.a)<=.004 && m0<tol-1e-7;
      // 空著的手：剩下的用整隻手臂往外張解決
      const hold = this.last[h][6] > .3 || this.rw[h] > .4; let ax = 0, ay = 0, az = 0; if (!hold && !clear) for (let it = 0; it < 2; it++) { let bd = tol, rx = 0, ry = 0, rz = 0; for (let i = 0; i < (fitted?6:5); i++) { const up = i >= 4, t = i === 0 ? 0 : i===5 ? .47 : up ? .71 : FT_[i-1], a = up ? s : e, b = up ? e : w, r = i === 0 ? elbowR : i===5 ? .079 : up ? upperR : FR_[i-1]*kk; let x = P[a] + (P[b] - P[a]) * t - sx, y = P[a+1] + (P[b+1] - P[a+1]) * t - sy, z = P[a+2] + (P[b+2] - P[a+2]) * t - sz; if (it) { x += ay*z - az*y; y += az*x - ax*z; z += ax*y - ay*x; }
          const p = this._ap || (this._ap = [0, 0, 0]); p[0] = sx + x; p[1] = sy + y; p[2] = sz + z; if (depth(S, body, p[0], p[1], p[2], r, up ? UPA_ : ARM_) < tol) continue; pushOut(S, body, p, r, up ? UPA_ : ARM_, false, 1); const dx = p[0] - sx - x, dy = p[1] - sy - y, dz = p[2] - sz - z, d = len3(dx, dy, dz), r2 = x*x + y*y + z*z || 1; if (d > bd) { bd = d; rx = (y*dz - z*dy) / r2; ry = (z*dx - x*dz) / r2; rz = (x*dy - y*dx) / r2; } }
        ax += rx; ay += ry; az += rz; if (!rx && !ry && !rz) break; }
      { const m = len3(ax, ay, az), g = m > mxT ? mxT / m : 1, e2 = 1 - damp(m > .01 ? .014 : .08, dt), v = Q.w; v[0] += (ax * g - v[0]) * e2; v[1] += (ay * g - v[1]) * e2; v[2] += (az * g - v[2]) * e2; if (Math.abs(v[0]) + Math.abs(v[1]) + Math.abs(v[2]) > .004) this.turnArm(h, v[0], v[1], v[2]); }
    }
    this.armApart(dt);
  }
  // 左右手臂不互相穿過去：交叉的地方沿著兩隻手臂之間的方向推開（抱胸就是前面那隻往前）
  armApart(dt) {
    if (window.NOAA) return; const { body } = this, P = body.P, D = body.D, kk = this.k, st = this.aa || (this.aa = { l: [0, 0, 0], r: [0, 0, 0], s: 0, tl: [0, 0, 0], tr: [0, 0, 0] }), LE = 24, LW = 27, RE = 36, RW = 39; const { tl, tr } = st; tl[0] = tl[1] = tl[2] = tr[0] = tr[1] = tr[2] = 0;
    qrot(tl, 0, D, B.LHand * 4, .15 * kk, 0, 0); qrot(tr, 0, D, B.RHand * 4, -.15 * kk, 0, 0); let al = 0, bl = 0, cl = 0, ar = 0, br = 0, cr = 0;
    if (len3(P[LW] - P[RW], P[LW+1] - P[RW+1], P[LW+2] - P[RW+2]) < .62) for (let i = 0; i < 4; i++) {
      const lh = i & 1, rh = i >> 1, A = lh ? LW : LE, C = rh ? RW : RE, rr = (lh && rh ? .026 : lh || rh ? .050 : .072) * kk, ux = lh ? tl[0] : P[LW] - P[LE], uy = lh ? tl[1] : P[LW+1] - P[LE+1], uz = lh ? tl[2] : P[LW+2] - P[LE+2], vx = rh ? tr[0] : P[RW] - P[RE], vy = rh ? tr[1] : P[RW+1] - P[RE+1], vz = rh ? tr[2] : P[RW+2] - P[RE+2], wx = P[A] - P[C], wy = P[A+1] - P[C+1], wz = P[A+2] - P[C+2];
      const a = ux*ux + uy*uy + uz*uz, e = vx*vx + vy*vy + vz*vz, f = vx*wx + vy*wy + vz*wz, c = ux*wx + uy*wy + uz*wz, b = ux*vx + uy*vy + uz*vz, dn = a*e - b*b; let s = dn > 1e-9 ? clamp((b*f - c*e) / dn, 0, 1) : 0, t = (b*s + f) / e; if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
      let nx = wx + ux*s - vx*t, ny = wy + uy*s - vy*t, nz = wz + uz*s - vz*t; const d = len3(nx, ny, nz), q = rr - d; if (q < .004) continue;
      // 幾乎貼在一起時方向不穩：用兩隻手臂的共同垂直方向，正負號記住
      let px = uy*vz - uz*vy, py = uz*vx - ux*vz, pz = ux*vy - uy*vx; const pl = len3(px, py, pz) || 1; px /= pl; py /= pl; pz /= pl; const dt0 = nx*px + ny*py + nz*pz; if (!st.s) st.s = dt0 >= 0 ? 1 : -1; const sg = pl > .012 ? st.s : 1; if (pl > .012) { nx = px * sg; ny = py * sg; nz = pz * sg; } else { nx /= d || 1; ny /= d || 1; nz /= d || 1; } const Q = Math.min(.09, pl > .012 ? rr - dt0 * sg : q) * .5; if (Q < .002) continue;
      const hl = this.last[0][6] > .3 ? 0 : this.last[1][6] > .3 ? 2 : 1, hr = 2 - hl;
      { const x = P[A] + ux*s - P[21], y = P[A+1] + uy*s - P[22], z = P[A+2] + uz*s - P[23], r2 = x*x + y*y + z*z || 1, w = Q * hl / r2; al += (y*nz - z*ny) * w; bl += (z*nx - x*nz) * w; cl += (x*ny - y*nx) * w; }
      { const x = P[C] + vx*t - P[33], y = P[C+1] + vy*t - P[34], z = P[C+2] + vz*t - P[35], r2 = x*x + y*y + z*z || 1, w = -Q * hr / r2; ar += (y*nz - z*ny) * w; br += (z*nx - x*nz) * w; cr += (x*ny - y*nx) * w; } }
    else st.s = 0;
    const e1 = 1 - damp(.05, dt);
    for (let h = 0; h < 2; h++) {
      const v = h ? st.r : st.l, x = h ? ar : al, y = h ? br : bl, z = h ? cr : cl;
      const m = len3(x, y, z), g = m > .30 ? .30 / m : 1; v[0] += (x * g - v[0]) * e1; v[1] += (y * g - v[1]) * e1; v[2] += (z * g - v[2]) * e1; if (Math.abs(v[0]) + Math.abs(v[1]) + Math.abs(v[2]) > .003) this.turnArm(h, v[0], v[1], v[2]); }
  }
  swivel(h, a, ux, uy, uz) { const { P, D } = this.body, s = h ? B.RArm : B.LArm, e = s + 1, sn = Math.sin(a / 2); T[0] = ux * sn; T[1] = uy * sn; T[2] = uz * sn; T[3] = Math.cos(a / 2); for (const b of [s, e]) { T[4] = D[b*4]; T[5] = D[b*4+1]; T[6] = D[b*4+2]; T[7] = D[b*4+3]; qmul(D, b*4, T, 0, T, 4); qnorm(D, b*4); } qrot(T, 8, T, 0, P[e*3] - P[s*3], P[e*3+1] - P[s*3+1], P[e*3+2] - P[s*3+2]); P[e*3] = P[s*3] + T[8]; P[e*3+1] = P[s*3+1] + T[9]; P[e*3+2] = P[s*3+2] + T[10]; }
  turnArm(h, x, y, z, joint=0) { const { P, D } = this.body, s = (h ? B.RArm : B.LArm) + joint, a = len3(x, y, z) || 1e-6, sn = Math.sin(a / 2) / a; T[0] = x * sn; T[1] = y * sn; T[2] = z * sn; T[3] = Math.cos(a / 2); for (let i = 0; i < 3-joint; i++) { const b = s + i; if (i) { qrot(T, 8, T, 0, P[b*3] - P[s*3], P[b*3+1] - P[s*3+1], P[b*3+2] - P[s*3+2]); P[b*3] = P[s*3] + T[8]; P[b*3+1] = P[s*3+1] + T[9]; P[b*3+2] = P[s*3+2] + T[10]; } T[4] = D[b*4]; T[5] = D[b*4+1]; T[6] = D[b*4+2]; T[7] = D[b*4+3]; qmul(D, b*4, T, 0, T, 4); qnorm(D, b*4); } }
  carry(dt) {
    { const m = this.bl.m, t = m === 'path' || m === 'drib' ? 0 : this.an.act && m !== 'ov' ? (this.an.act.ev.rel != null || this.an.act.ev.off != null ? 0 : .03) : .07; this.bm = lerp(t, this.bm || 0, damp(.07, dt)); }   // 站著拿球：球離身體遠一點，手肘才有地方放
    const { an, bl, db, k } = this, i = clamp(Math.round(an.f), 0, db.N - 1), c = db.clips[db.cid[i]], q = this._q || (this._q = new Float32Array(3)), px = bl.x, py = bl.y, pz = bl.z;
    let s=db.bs[i];
    const begin=an.act?.handleMove && !an.act.startedHandle;
    // Clear last frame's visual offset. A bounce or a change of clip
    // starts at the displayed ball, including the hand correction.
    const shift=this.bsh;
    if(shift && (shift[0] || shift[1] || shift[2])){
      if(!(bl.m==='drib' && (s===3 || begin))){
        bl.x-=shift[0];bl.y-=shift[1];bl.z-=shift[2];
      }
      shift[0]=shift[1]=shift[2]=0;
    }
    if(begin)an.act.startedHandle=true;
    if(bl.impact)bl.impact.age+=dt;
    if (bl.m === 'path' && this.path) { this.sid = 'p'; const w = this.path(dt, q); if (bl.src !== 'p') { bl.ox = bl.x - q[0]; bl.oy = bl.y - q[1]; bl.oz = bl.z - q[2]; bl.src = 'p'; } bl.fly = false; this.settle(q, dt, .035); const y = an.root.yaw, cs = Math.cos(y), sn = Math.sin(y);
      if(w.grips){
        for(let h=0;h<2;h++){
          const g=w.grips[h];
          if(g.w<.01)continue;
          this.palmTo(h,bl.x+g.x*BR,bl.y+g.y*BR,bl.z+g.z*BR,-g.x,-g.y,-g.z,this.gin(h,g.w,14));
          this.fp[h]='ball';
        }
      }else for (let h = 0; h < 2; h++) { const wt = h ? w.r : w.l; if (wt < .05) continue; const g = h ? -1 : 1, one = (h ? w.l : w.r) < .5; let dx, dy, dz; if (w.dir) { dx = w.dir[0]; dy = w.dir[1]; dz = w.dir[2]; if (!one) { dx += cs * g * .8; dz -= sn * g * .8; } } else { const u = w.up; dx = lerp(cs * g, one ? -sn * .5 : cs * g * .75 - sn * .4, u); dy = lerp(h ? .1 : -.1, one ? -.85 : -.45, u); dz = lerp(-sn * g, one ? -cs * .5 : -sn * g * .75 - cs * .4, u); } const l = len3(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; this.palmTo(h, bl.x + dx * BR, bl.y + dy * BR, bl.z + dz * BR, -dx, -dy, -dz, this.gin(h, wt)); this.fp[h] = 'ball'; }
    } else if (bl.m === 'drib' && (s || bl.fly)) { this.sid = 'd'; if (s && s < 3 && an.mir) s = 3 - s;
      if (!s) s=bl.to+1;
      if(bl.fly && bl.up)this.travel(dt,0,0,0,bl.T,bl.to);
      else if (s < 3 && bl.fly) {
        // If the clip has already reached its catch pose, keep playing the
        // physical bounce. Only the floor is allowed to redirect it.
        const h=s-1, left=bl.arc.left;
        this.inHand(h,q);
        if(an.act?.via)this.viaPos(an.act.via,h,q);
        bl.to=h;
        this.travel(dt,q[0]+(an.vx||0)*left,q[1],q[2]+(an.vz||0)*left,left,h);
      }
      else if (s < 3) this.dribHand(s - 1, dt, q);
      else this.fly(dt, i, c, q);
    } else if ((an.act && c.b != null && bl.m !== 'hold2') || (bl.m === 'ov' && an.ov && an.ov.c.b != null)) { // 動作片段裡錄到的球
      const ov = bl.m === 'ov' && an.ov; this.sid = ov ? ov.c.n : c.n;
      // 指尖可能比動畫頂點早一格接到球。沿用接球點相對手掌的偏移，避免掉回胸前持球。
      const fr = ov ? ov.f : this.dunkPose?.lobAge != null ? Math.max(an.f, an.act.ev.top) : an.f;
      const mr = ov ? ov.mir : an.mir, o = db.ball(fr, mr, this.tmp), y = ov && ov.yaw != null ? an.root.yaw + clamp(wrap(ov.yaw - an.root.yaw), -1.5, 1.5) : an.root.yaw, cs = Math.cos(y), sn = Math.sin(y); if (o.wl + o.wr <= .02) this.holdBall(dt, q); else { let X = 0, Y = 0, Z = 0, W = 0; const pr = this._r || (this._r = new Float32Array(3)), pp = this._pp || (this._pp = new Float32Array(3));
          for (let h = 0; h < 2; h++) { const w = h ? o.wr : o.wl; if (w < .02) continue; db.palmLerp(fr, mr, h, pr); this.palm(h, pp); const dx = (o.x - pr[0]) * k, dy = (o.y - pr[1]) * k, dz = (o.z - pr[2]) * k; X += w * (pp[0] + cs * dx + sn * dz); Y += w * (pp[1] + dy); Z += w * (pp[2] - sn * dx + cs * dz); W += w; } q[0] = X / W; q[1] = Y / W; q[2] = Z / W;
      // A pump stops near the forehead; the guide remains on the ball
      // as the legs rise. Preserve the captured motion into and out of it.
      if(!ov && (c.n==='pf1' || c.n==='pf2') && this.body.c.build?.parts)
        q[1]-=.108*k*smooth(-.11,.273,(q[1]-this.body.P[16])/k);
      if (this.fix && !ov) this.fixGrip(q, dt, o); else { this.mark(q); this.settle(q, dt, .04); this.grip(0, o.wl, dt); this.grip(1, o.wr, dt); } if (o.wl > .3) this.fp[0] = 'ball'; if (o.wr > .3) this.fp[1] = 'ball'; }
    } else this.holdBall(dt, q);
    if (dt > 0) { bl.vx = (bl.x - px) / dt; bl.vy = (bl.y - py) / dt; bl.vz = (bl.z - pz) / dt; }
  }
  // The source motion rolls the chest and shrugs the throwing shoulder.
  // Align the two-handed reach before the palm IK. Preserve all link lengths.
  squareFinish(mix) {
    const {P,D}=this.body, an=this.an, ev=an.act?.ev;
    if (ev?.rel==null) return;
    const t=an.f-ev.rel, w=mix*smooth(-15,-6,t)*smooth(9,2,t);
    if (!w) return;
    const sn=Math.sin(an.root.yaw), cs=Math.cos(an.root.yaw);
    const rotate=(k,ax,ay,az,bx,by,bz,u)=>{
      qbetween(T,0,ax,ay,az,bx,by,bz);
      T[0]*=u; T[1]*=u; T[2]*=u; T[3]=lerp(1,T[3],u); qnorm(T,0);
      qmul(T,4,T,0,D,k*4); D.set(turnQuat,k*4);
    };
    const pivot=(k,child,last=child)=>{
      const s=k*3, j=child*3, x=P[j]-P[s],y=P[j+1]-P[s+1],z=P[j+2]-P[s+2];
      qrot(T,4,T,0,x,y,z);
      for(let i=j;i<=last*3;i+=3) {
        P[i]+=T[4]-x;P[i+1]+=T[5]-y;P[i+2]+=T[6]-z;
      }
    };
    const c=B.UpperChest,n=B.Neck,h=B.Head;
    const correctUp=(k,tilt,gain)=>{
      qmul(T,4,D,4*k,this.body.c.Ai,4*k); qrot(T,8,T,4,0,1,0);
      rotate(k,T[8],T[9],T[10],tilt*sn,1,tilt*cs,w*gain);
    };
    correctUp(c,.10,.88); pivot(c,n,h); pivot(c,B.LShoulder,B.LHand); pivot(c,B.RShoulder,B.RHand);
    rotate(n,P[15]-P[12],P[16]-P[13],P[17]-P[14],-.22*sn,1,-.22*cs,w);
    pivot(n,h); correctUp(h,-.33,.95);
    for (const k of [B.LShoulder,B.RShoulder]) {
      const s=k*3, j=s+3, x=P[j]-P[s], y=P[j+1]-P[s+1], z=P[j+2]-P[s+2];
      const length=len3(x,y,z);
      const lift=.39*length, ahead=.22*length;
      const lateral=(k===B.LShoulder?1:-1)*Math.sqrt(Math.max(.01,x*x+y*y+z*z-lift*lift-ahead*ahead));
      rotate(k,x,y,z,cs*lateral+sn*ahead,lift,-sn*lateral+cs*ahead,w);
      pivot(k,k+1,k+3);
    }
  }
  // 雙手扣籃時，兩側鎖骨各自配合上舉。轉動肩帶，保留鎖骨和手臂原長。
  liftShoulder(h, weight) {
    const {P,D}=this.body, bl=this.bl, k=h?B.RShoulder:B.LShoulder;
    const s=k*3, j=s+3, x=P[j]-P[s], y=P[j+1]-P[s+1], z=P[j+2]-P[s+2];
    const dx=bl.x-P[j], dy=bl.y-P[j+1], dz=bl.z-P[j+2];
    const len=len3(dx,dy,dz), reach=this.aA+this.aB+.087*this.k;
    if (len<=reach || dy<0) return;
    const angle=weight*Math.min(.97,(len-reach)*5.8);
    qbetween(T,0,x,y,z,dx,dy,dz);
    const a=2*Math.acos(clamp(T[3],-1,1));
    if (a<.01) return;
    const half=.5*Math.min(angle,a*.82), sn=Math.sin(half)/Math.sin(a*.5);
    T[0]*=sn; T[1]*=sn; T[2]*=sn; T[3]=Math.cos(half);
    qmul(T,4,T,0,D,k*4);
    for (let i=0;i<4;i++) D[k*4+i]=T[4+i];
    qrot(T,4,T,0,x,y,z);
    for (let i=0;i<3;i++) {
      const delta=P[s+i]+T[4+i]-P[j+i];
      P[j+i]+=delta; P[j+i+3]+=delta; P[j+i+6]+=delta;
    }
  }
  // 灌籃：球的位置被修正到籃框時，手掌跟著球平移（保持原本握球的方向），手臂用 IK 跟上
  fixGrip(q, dt, o) { const a = this._fa || (this._fa = [new Float32Array(3), new Float32Array(3)]), bl = this.bl; for (let h = 0; h < 2; h++) { this.palm(h, a[h]); a[h][0] -= q[0]; a[h][1] -= q[1]; a[h][2] -= q[2]; } this.fix(q, dt);
    if(this.body.c.build?.parts && this.rim?.two && this.an.act?.ev.rel!=null) {
      // Lift the gather before the wind-up so the supporting wrist clears the crown.
      const f=this.an.f-this.an.act.ev.rel, w=smooth(-14,-8,f)*smooth(-1.9,-5,f);
      q[1]+=.125*w;
      const side=this.an.mir?-1:1;
      q[0]+=.082*w*side*Math.cos(this.an.root.yaw);
      q[2]-=.082*w*side*Math.sin(this.an.root.yaw);
    }
    this.mark(q); this.settle(q, dt, .03); for (let h = 0; h < 2; h++) { const w = h ? o.wr : o.wl; if (w < .05) continue; if(this.rim?.two && !this.body.c.build?.parts && this.fixU>0) this.liftShoulder(h,smooth(0,.66,this.fixU)*w);
      const v = a[h], l = len3(v[0], v[1], v[2]) || 1, x = v[0] / l, y = v[1] / l, z = v[2] / l; this.palmTo(h, bl.x + x * BR, bl.y + y * BR, bl.z + z * BR, -x, -y, -z, this.gin(h, w)); } }
  // V：{ r:[離手點], c:[接球點], fr, fc（幀） }，座標＝相對骨盆（左為正、前為正、離地高度），片段沒鏡像時的左右
  viaPos(V, h, q) { const an = this.an, m = an.mir, f = an.f, after = f > (V.fr + V.fc) / 2, w = after ? 1 - smooth(V.fc + 1, V.fc + 7, f) : smooth(V.fr - 7, V.fr - 1, f); if (w <= 0) return; const p = after ? V.c : V.r, k = this.k, y = an.root.yaw, cs = Math.cos(y), sn = Math.sin(y), x = p[0] * (m ? -1 : 1) * k, z = p[2] * k, P = this.body.P; q[0] = lerp(q[0], P[0] + cs * x + sn * z, w); q[1] = lerp(q[1], p[1] * k, w); q[2] = lerp(q[2], P[2] - sn * x + cs * z, w); }
  mark(q) { const bl = this.bl; if (bl.src !== 'g') { bl.ox = bl.x - q[0]; bl.oy = bl.y - q[1]; bl.oz = bl.z - q[2]; bl.src = 'g'; } bl.fly = false; }
  settle(q, dt, hl) { const bl = this.bl, e = damp(Math.max(hl, Math.min(.12, len3(bl.ox, bl.oy, bl.oz) * .15)), dt);   // 差得遠就慢慢收過來（像用手臂帶進來），不會一瞬間吸到手上
    bl.ox *= e; bl.oy *= e; bl.oz *= e; this.clearBall(q[0] + bl.ox, Math.max(BR, q[1] + bl.oy), q[2] + bl.oz, dt); }
  // 雙手持球（沒運球）：停步時用真人持球姿勢，移動時收在胸腹前
  holdBall(dt, q) { this.sid = 'h'; const { an, bl, k, body } = this, set = an.set === this.sets.tri && !an.act, a = this._a || (this._a = new Float32Array(3)), c = this._c || (this._c = new Float32Array(3)); this.palm(0, a); this.palm(1, c); const y = an.root.yaw, sn = Math.sin(y), cs = Math.cos(y), P = body.P, u = B.UpperChest * 3; this.holdW = lerp(set ? 0 : 1, this.holdW, damp(.08, dt)); const hx = P[u] + sn * .34 * k - cs * .02, hy = P[u+1] - (this.hyS = this.fr_ || this.hyS == null ? (an.set === this.sets.hold && !an.act ? .30 : .22) : lerp(an.set === this.sets.hold && !an.act ? .30 : .22, this.hyS, damp(.08, dt))) * k + (this.holdY || 0) * k, hz = P[u+2] + cs * .34 * k + sn * .02, w = lerp(this.holdW,1,smooth(0,.12,this.receiveT||0));
    q[0] = lerp((a[0] + c[0]) / 2, hx, w); q[1] = lerp((a[1] + c[1]) / 2, hy, w); q[2] = lerp((a[2] + c[2]) / 2, hz, w);
    // Cup the catch in front of both knees before settling into the
    // triple-threat pocket. A low recorded grip would otherwise place
    // the wrists behind the shorts as the receiver turns up court.
    if(this.receiveT){
      const room=.085*k*smooth(0,.14,this.receiveT);
      q[0]+=sn*room;q[2]+=cs*room;
    }
    // Place the held ball with the new stance on a court reset. Carrying
    // over the old world offset can pull both arms behind the shoulders.
    if (this.fr_ && body.c.build?.parts) {
      bl.ox=bl.oy=bl.oz=0;
      bl.src='h';
    } else if (bl.src !== 'h') { bl.ox = bl.x - q[0]; bl.oy = bl.y - q[1]; bl.oz = bl.z - q[2]; bl.src = 'h'; } bl.fly = false;
    // Give the supporting hand time to close before the standing
    // pocket pulls a low, single-handed catch across the body.
    const cushion=bl.m==='hold' && an.receiveDrop>.045 ? .026*smooth(1/60,1/120,dt) : 0;
    const give=(this.catchGive ? .078 : cushion)*smooth(.12,.18,this.receiveT);
    this.settle(q, dt, this.receiveT ? .038+give : .055);
    const sx = cs, sz = -sn;   // 角色左邊
    for (let h = 0; h < 2; h++) { const g = h ? -1 : 1, p = h ? c : a; let dx = lerp(p[0] - bl.x, sx * g, w), dy = lerp(p[1] - bl.y, h ? .15 : -.1, w), dz = lerp(p[2] - bl.z, sz * g, w); { const o = w * .16; dx -= sn * o; dy -= .10 * w; dz -= cs * o; } const l = len3(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      const n = this.rn[h], recv = n ? smooth(.07, .20, this.receiveT) : 0;
      if (recv > 0) {
        dx = lerp(dx, -n[0], recv); dy = lerp(dy, -n[1], recv); dz = lerp(dz, -n[2], recv);
        const len = len3(dx, dy, dz) || 1; dx /= len; dy /= len; dz /= len;
      }
      if (w > .05) { this.pole = [sx * g * .62 - sn * .34, -.72, sz * g * .62 - cs * .34]; this.poleW = smooth(.15, .85, w) * (1 - recv); } this.palmTo(h, bl.x + dx * BR, bl.y + dy * BR, bl.z + dz * BR, -dx, -dy, -dz, this.gin(h, 1)); this.pole = null; this.poleW = 1; this.fp[h] = 'ball'; } }   // 兩手在球的左右偏後下方，手肘自然垂在身體兩側
  // 手伸過去握球要一點時間（約 0.11 秒從放開到完全貼住），不是一格就吸到球上
  gin(h, w, r = 9) { const g = this.gw[h]; if (w > g && !this.fr_) w = Math.min(w, g + Math.max(.02, this.dt_ * r)); this.gn[h] = w; return w; }
  // 手掌貼到球面
  // A contact search can pick the fully folded end of a joint's arc
  // when a finger is momentarily clear of the leather. Track the last
  // displayed knuckles rather than closing an entire joint in one tick.
  freeThrowFingers(h,dt,age=-1,shoot=false){
    const f=this.body.fp[h],old=this.gestureState?.[h]?.old;
    if(!old || this.fr_ || !(dt>0))return false;
    if(age>=0){
      // The last two pads to roll off are the index and middle finger.
      // Keep a loose hook at the tips. The guide opens as it falls away.
      const open=smooth(0,shoot?.064:.108,age)*(1-smooth(.217,.408,age));
      const roll=smooth(.042,.163,age);
      const settle=smooth(.13,.316,age);
      f[1]=lerp(f[1],shoot?-.34+.19*roll:-.49+.18*settle,open);
      f[3]=lerp(f[3],.064+.11*roll,open);
      f[12]=lerp(f[12],shoot?.116-.059*roll:.174-.048*settle,open);
      // A high release needs a little more fingertip flexion than a
      // flat release to follow the same downward path in the palm plane.
      let curl=0;
      if(shoot){
        const D=this.body.D,i=(h?B.RHand:B.LHand)*4;
        const up=(h?-2:2)*(D[i]*D[i+1]+D[i+2]*D[i+3]);
        const normal=1-2*(D[i]*D[i]+D[i+2]*D[i+2]);
        curl=clamp((Math.atan2(up,normal)+.25)/2.18,.225,.416);
      }
      for(let d=0;d<4;d++){
        const delay=d===0?.024:d===1?.028:d===2?.014:0;
        const trail=smooth(.02+delay,.108+delay,age);
        const fold=shoot ? .029+.025*d+(curl+.018*d)*trail : .032+.025*d+.12*settle;
        f[4+d]=lerp(f[4+d],fold,open);
        f[8+d]=lerp(f[8+d],.047+fold*(shoot?1.18:.87),open);
      }
    }
    let changed=age>=0;
    for(let i=0;i<13;i++){
      const limit=dt*(i<4?6:i<8?12:i<12?13:1.9);
      const next=i>=4 && i<12 ? Math.min(i<8?.68:.51,f[i]) : f[i];
      const delta=next-old[i];
      if(Math.abs(delta)>limit || next!==f[i]){
        f[i]=old[i]+clamp(delta,-limit,limit);
        changed=true;
      }
    }
    return changed;
  }
  freeThrowTurn(h,dt,rate,w) {
    const D=this.body.D,i=(h?B.RHand:B.LHand)*4,k=h*4,q=this.hq0;
    const dot=Math.abs(q[k]*D[i]+q[k+1]*D[i+1]+q[k+2]*D[i+2]+q[k+3]*D[i+3]);
    if(dot>=Math.cos(rate*dt/2))return false;
    const f=rate*dt/(2*Math.acos(dot));
    qnlerp(D,i,q,k,D,i,w===1 ? f : lerp(1,f,w));
    return true;
  }
  freeThrowContact(act,dt) {
    const h=act.mir?0:1, {body,bl}=this, {P,D}=body;
    const j=(h?B.RHand:B.LHand)*3, p=this._cp;
    // Keep the guide pads open against the outside of the ball.
    const u=body.fp[h^1];
    for(let n=4;n<12;n++)u[n]=Math.min(n<8?.34:.29,u[n]);
    this.freeThrowFingers(0,dt);
    this.freeThrowFingers(1,dt);
    const guide=h^1;
    if(act.ftGuide)this.easePalm(guide,act.ftGuide,6.5*dt);
    if(act.ftShootPad){
      // Follow the last solved elbow during the lift. Leave space for
      // the faster final extension as the ball passes eye height.
      const left=act.ev.rel-this.an.f;
      if(this.freeThrowTurn(h,dt,24,smooth(2,5,left)))limitWrist(D,h,WL[0],WL[1]);
      this.easePalm(h,act.ftShootPad,(5.2+17*smooth(3.5,1.7,left))*dt);
    }
    body.skin();
    this.seatPass(bl,dt,'freeThrow',h);
    // The guide can already be touching the leather. Close the remaining
    // distance to the shooting pad using the elbow, never the ball. The
    // pad can roll to the index finger as the hand extends.
    for(let n=0;n<4;n++){
      const d=this.handContact(h,p);
      if(!(d>BR+.0025 && d<BR+.12))break;
      const k=Math.min(d-BR-.001,3.6*dt,.032)/d;
      this.armIK(h,P[j]+p[0]*k,P[j+1]+p[1]*k,P[j+2]+p[2]*k,1,0,.998);
      limitWrist(D,h,WL[0],WL[1]);
      body.skin();
    }
    const left=this.clearLayupHand(0,p),right=this.clearLayupHand(1,p);
    if(left || right)body.skin();
    // As the shooting hand rolls from the side of the ball to underneath
    // it, solving the elbow can undo the palm limit above. Take the short
    // path around the ball and seat the pads before the guide adjusts.
    if(act.ftShootPad){
      const last=act.ftShootPad;
      this.palm(h,p);
      if(len3(p[0]-last[0],p[1]-last[1],p[2]-last[2])>9*dt){
        this.freeThrowTurn(h,dt,26,1);
        this.easePalm(h,last,7*dt);
        limitWrist(D,h,WL[0],WL[1]);
        body.skin();
        for(let n=0;n<5;n++){
          const d=this.handContact(h,p);
          if(d<.01 || (d>=BR-.001 && d<=BR+.0025))break;
          const a=(d-BR-.001)/d;
          this.armIK(h,P[j]+p[0]*a,P[j+1]+p[1]*a,P[j+2]+p[2]*a,1,0,.998);
          limitWrist(D,h,WL[0],WL[1]);
          body.skin();
        }
        if(this.clearLayupHand(h,p))body.skin();
      }
    }
    // If both hands slid to the tips on the way up, roll the guide
    // back onto its side of the ball. Do not move the launch point.
    this.palm(guide,act.ftSide??=new Float32Array(3));
    if(act.ev.rel-this.an.f>2){
      const q=act.ftSide;
      const x=bl.x-q[0],y=bl.y-q[1],z=bl.z-q[2],d=len3(x,y,z);
      if(d>.171){
        this.palm(h,p);
        if(len3(bl.x-p[0],bl.y-p[1],bl.z-p[2])>.173){
          const r=(BR+.018)/d;
          this.palmTo(guide,bl.x-x*r,bl.y-y*r,bl.z-z*r,x/d,y/d,z/d,1,0.43);
          body.skin();
          if(this.clearLayupHand(guide,p))body.skin();
          this.palm(guide,q);
        }
      }
    }
    // Return the palm to the same contact point after damping its
    // rotation. Let elbow flexion absorb the change, not the ball.
    if(this.freeThrowTurn(guide,dt,28,1)){
      const prev=act.ftSide;
      this.palm(guide,p);
      const j=(guide?B.RHand:B.LHand)*3;
      this.armIK(guide,P[j]+prev[0]-p[0],P[j+1]+prev[1]-p[1],P[j+2]+prev[2]-p[2],1,0,.998);
      limitWrist(D,guide,WL[0],WL[1]);
      body.skin();
      if(this.clearLayupHand(guide,p))body.skin();
      this.palm(guide,prev);
    }
    if(act.ftGuide && this.easePalm(guide,act.ftGuide,7.2*dt)){
      body.skin();
      if(this.clearLayupHand(guide,p))body.skin();
    }
    this.palm(guide,act.ftGuide??=new Float32Array(3));
    this.palm(h,act.ftShootPad??=new Float32Array(3));
    // The last held sample can be just past the clip's release marker.
    // Save the displayed contact, including the final elbow correction.
    if(act.ev.rel-this.an.f<3)this.palm(h,act.releasePad??=new Float32Array(3));
  }
  // At the line the shooting hand rolls under the ball as the knees
  // extend. Keep the guide palm on the opposite side until its own
  // release marker. A radius from the raw wrist can change sign while
  // the elbow folds and send the throwing hand behind the shoulder.
  shotGrip(h, w, act, pump) {
    const {an,bl}=this;
    const yaw=an.root.yaw+(pump?0:act.gripYaw);
    const t=an.f-act.ev.top;
    const u=pump?smooth(-16,-3,t)*smooth(16,1,t):smooth(act.from+2,act.ev.rel-2,an.f);
    const turn=pump?u:smooth((act.ev.load??act.from)-2,act.ev.rel-3,an.f);
    const shoot=h===(act.mir?0:1);
    const side=(h?-1:1)*(shoot ? .83-.65*u : .97);
    const back=shoot ? .31+.30*u : .12;
    const y=shoot ? -.21-.56*turn : -.11+.22*u;
    const sn=Math.sin(yaw),cs=Math.cos(yaw),d=1/len3(side,back,y);
    const dx=(cs*side-sn*back)*d,dy=y*d,dz=(-sn*side-cs*back)*d;
    const r=BR+.005;
    this.palmTo(h,bl.x+dx*r,bl.y+dy*r,bl.z+dz*r,-dx,-dy,-dz,w);
  }
  grip(h, w, dt, r) {
    if (w >= .02) w = this.gin(h, w, r);
    if (w < .05) return;
    const act=this.an.act;
    if(act?.freeThrow)return this.shotGrip(h,w,act,false);
    if(act && (act.c.n==='pf1' || act.c.n==='pf2') && this.body.c.build?.parts)
      return this.shotGrip(h,w,act,true);
    const bl = this.bl, p = this._g || (this._g = new Float32Array(3)); this.palm(h, p); let dx = p[0] - bl.x, dy = p[1] - bl.y, dz = p[2] - bl.z; const l = len3(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; this.palmTo(h, bl.x + dx * BR, bl.y + dy * BR, bl.z + dz * BR, -dx, -dy, -dz, w); }
  // A dribble never calls for a fist. Until the rebound arrives keep
  // the thumb clear and offer the pads. Let the outer fingers take up
  // the curve first; the index and middle finish pushing the ball.
  // contactBall seats the skinned pads after solving the wrist limits.
  dribbleFingers(h,dt){
    const {bl}=this,p=this.body.fp[h],old=this.gestureState[h].old;
    const press=bl.pressure||0;
    const load=bl.fly?0:1;
    const thumb=1-Math.exp(-dt*24);
    p[0]=lerp(old[0],.05+.06*load,thumb);
    p[1]=lerp(old[1],-.48+.095*load+.055*press,thumb);
    p[2]=lerp(old[2],.07+.071*load,thumb);
    p[3]=lerp(old[3],.042+.121*load,thumb);
    p[12]=lerp(old[12],.172-.022*load,thumb);
    for(let i=0;i<4;i++){
      const outer=i>=2?i-1:0;
      const curl=.079-.019*(i===1)+.024*outer+load*(.31+.051*outer-press*(.12-.041*outer));
      const tip=.102-.024*(i===1)+.028*outer+load*(.21+.045*outer-press*(.08-.022*outer));
      const fold=1-Math.exp(-dt*(29+5*outer-3*(i===1)));
      const ease=1-Math.exp(-dt*(21+3*outer-2*(i===1)));
      p[4+i]=lerp(old[4+i],curl,fold);
      p[8+i]=lerp(old[8+i],tip,ease);
    }
  }
  // Receive with the outside of the fingers. The pads roll over the
  // crown as the hand starts the next downstroke, never under the ball.
  dribblePalm(h,x,y,z,w){
    const an=this.an,yaw=an.root.yaw;
    const bl=this.bl,dt=this.dt_,load=bl.fly?0:smooth(2,-3,bl.dy);
    bl.pressure=lerp(bl.pressure||0,load,1-Math.exp(-dt*26));
    const roll=bl.pressure-.44;
    const side=(h?-1:1)*(an.act?.via ? .43 : .22-.14*roll);
    const back=an.act?.via ? .12 : -.16+.20*roll;
    const l=1/len3(1,side,back);
    const dx=l*(Math.cos(yaw)*side+Math.sin(yaw)*back);
    const dz=l*(Math.cos(yaw)*back-Math.sin(yaw)*side);
    const r=BR+.009;
    this.palmTo(h,x+r*dx,y+r*l,z+r*dz,-dx,-l,-dz,w);
  }
  dribHand(h,dt,q,arrived=false){
    const {an,bl}=this,V=an.act?.via;
    this.inHand(h,q);
    if(V)this.viaPos(V,h,q);
    if(bl.fly || bl.h!==h || bl.src!=='d'){
      bl.fly=false;bl.T=0;bl.h=h;bl.src='d';this.hand=h;
      bl.ox=bl.oy=bl.oz=0;
      this.ev?.('catch',h);
      bl.dx=arrived?bl.arc.vx:an.vx||0;
      bl.dz=arrived?bl.arc.vz:an.vz||0;
      bl.dy=arrived?Math.min(4.6,bl.arc.vy):0;
    }
    // Critically damped hand pressure, initialized with the incoming
    // velocity. Integrate in seconds so the cushioning is independent
    // of frame rate and small, noisy wrist rotations cannot steer the ball.
    const rate=V?33:bl.soft>0?37:44,e=Math.exp(-rate*dt);
    const vx=an.vx||0,vz=an.vz||0;
    const ex=bl.x-q[0]+vx*dt,ey=bl.y-q[1],ez=bl.z-q[2]+vz*dt;
    const ux=bl.dx-vx+rate*ex,uy=bl.dy+rate*ey,uz=bl.dz-vz+rate*ez;
    let x=q[0]+e*(ex+dt*ux),y=q[1]+e*(ey+dt*uy),z=q[2]+e*(ez+dt*uz);
    const P=this.body.P,sh=(h?B.RArm:B.LArm)*3;
    const ax=x-P[sh],ay=y-P[sh+1]+.137,az=z-P[sh+2];
    const l=len3(ax,ay,az),reach=this.aA+this.aB+.034;
    if(l>reach && !arrived){
      const m=Math.min(l-reach,dt*2.6)/l;
      x-=ax*m;y-=ay*m;z-=az*m;
    }
    // x/y/z already start at the last projected position. Applying the
    // old torso offset a second time would propel the ball sideways.
    this.bo.fill(0);
    this.clearBall(x,y,z,dt);
    bl.dx=vx+e*(bl.dx-vx-rate*dt*ux);
    bl.dy=e*(bl.dy-rate*dt*uy);
    bl.dz=vz+e*(bl.dz-vz-rate*dt*uz);
    // Palm friction gently brakes the spin during contact. Keep the
    // axis in court coordinates throughout each flight.
    const grip=1-Math.exp(-dt*13);
    bl.rollX=lerp(bl.rollX||0,clamp(bl.dz*1.25,-5,5),grip);
    bl.rollZ=lerp(bl.rollZ||0,clamp(-bl.dx*1.25,-5,5),grip);
    if(bl.soft>0)bl.soft-=dt;
    const w=this.gin(h,1,20);
    if(w>.02)this.dribblePalm(h,bl.x,bl.y,bl.z,w);
    this.fp[h]='ball';
  }
  // 球從現在的高度用力拍到地上、再彈回手的高度，最快要幾秒
  needT(y, y1, up, v = 9.5) { if (up) return Math.max(.02, (y1 - y) / 6.5); const d = Math.max(0, y - BR), td = (Math.sqrt(v * v + 2 * G * d) - v) / G, u = .84 * (v + G * td), r = Math.max(.05, y1 - BR); return td + (u - Math.sqrt(Math.max(1, u * u - 2 * G * r))) / G; }
  // 球離手 → 彈地 → 回到（同一隻或另一隻）手：依物理算彈跳，時間對準真人接球的那一刻。球有自己的時間表，來不及的時候晚一點到，不會一格就跳到地上
  fly(dt, i, c, q) {
    const { an, bl, db, k } = this, v = c.ev[db.be[i]], cf = c.s + v[2], g = (v[3] === 'R' ? 1 : 0) ^ (an.mir ? 1 : 0), j = Math.min(Math.round(cf), c.e - 1), V = an.act && an.act.via, p = db.palmAt(j, an.mir, g, this._pa || (this._pa = new Float32Array(3))); if (V) { p[0] = V.c[0] * (an.mir ? -1 : 1); p[1] = V.c[1] + BR * .95 / k; p[2] = V.c[2]; }
    const t = this.ahead(i, j, p, this._t1 || (this._t1 = [0, 0, 0])); let x1 = t[0], z1 = t[2], y1 = Math.max(BR + .1, t[1] - BR * .95); const Tm0 = (cf - an.f) / 30 / Math.max(.5, an.rate);
    if (!V && Tm0 < .2) { const w = smooth(.2, .06, Tm0), c0 = this.ahead(i, i, db.palmAt(i, an.mir, g, this._pb || (this._pb = new Float32Array(3))), this._t0 || (this._t0 = [0, 0, 0])), h = this.inHand(g, this._ih || (this._ih = new Float32Array(3))); x1 += (h[0] - c0[0]) * w; y1 = Math.max(BR + .1, y1 + (h[1] - (c0[1] - BR * .95)) * w); z1 += (h[2] - c0[2]) * w; }   // 落地前以現在的姿勢修正預估接球點。
    const Tm = Math.max(dt * .5, (cf - an.f) / 30 / Math.max(.5, an.rate)), Tn = Math.max(this.needT(bl.y, y1, bl.fly && bl.up), len2(x1 - bl.x - (an.vx || 0) * Tm, z1 - bl.z - (an.vz || 0) * Tm) / 8);   // 橫向只算球相對於人要移多遠（人在跑，球本來就跟著往前）
    if (!bl.fly) { if (Tm < Tn * .62 && (bl.h < 0 || bl.h === g || bl.src !== 'd')) return this.dribHand(g, dt, q); bl.fly = true; bl.up = false; bl.bo = 0; bl.tb0 = 0; bl.pw = 0; bl.from = bl.h < 0 ? g : bl.h; this.ev && this.ev('push', bl.from); }   // 真人這一拍多快，球就多快；只有切進來時這一拍已經快結束、來不及拍一下，球才先留在手上
    bl.to = g; bl.src = 'f'; this.travel(dt, x1, y1, z1, Math.max(Tm, Tn), g, V ? null : { i, c, cross: bl.from !== g });
  }
  // 片段第 j 格的某個點（相對該格的根）換算成現在的世界位置：從目前這格 i 往後推
  ahead(i, j, p, o) { const { an, db, k } = this, r = an.root, D = db.rootDelta(i, j, an.mir, this._d || (this._d = {})), st = an.st || an.stride, c1 = Math.cos(D.yaw), s1 = Math.sin(D.yaw), lx = D.x * st + c1 * p[0] + s1 * p[2], lz = D.z * st - s1 * p[0] + c1 * p[2], cs = Math.cos(r.yaw), sn = Math.sin(r.yaw); o[0] = r.x + (cs * lx + sn * lz) * k; o[1] = p[1] * k; o[2] = r.z + (-sn * lx + cs * lz) * k; return o; }
  // 落地點離腳太近：往運球手的外側前方（換手時往正前方）挪開，球不會拍在腳上。腳＝現在踩的位置到落地那一刻會在的位置
  clearFeet(x, z, tb, g, o) {
    const { an, db, body, bl } = this, P = body.P, r = an.root, cs = Math.cos(r.yaw), sn = Math.sin(r.yaw), sg = g ? -1 : 1, j = Math.min(Math.round(o.i + tb * 30 * an.rate), o.c.e - 1), F = this._ff || (this._ff = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]), fa = this._cf3 || (this._cf3 = new Float32Array(3)), RAD = (SET_.feet || .31) * this.k, G = this._fg || (this._fg = new Float32Array(8));   // RAD：球心離腳（腳踝到腳尖那條線）至少多遠＝球半徑 12＋半個腳寬 5＋空隙 14 公分。空隙太小的話，從轉播鏡頭看球就像黏在鞋子上
    for (let h = 0; h < 2; h++) { const a = h ? B.RFoot : B.LFoot, e = h ? B.RToe : B.LToe; F[h][0] = (P[a*3] + P[e*3]) / 2; F[h][2] = (P[a*3+2] + P[e*3+2]) / 2; this.ahead(o.i, j, db.footAt(j, an.mir, h, fa), F[2 + h]); G[h*4] = (P[a*3] - P[e*3]) / 2; G[h*4+1] = (P[a*3+2] - P[e*3+2]) / 2; }   // G：腳掌中心到腳踝的半個腳長（腳尖在反方向）
    const gap = (X, Z) => { let d = 9; for (let h = 0; h < 2; h++) for (const e of [-1, 0, 1]) { const ax = F[h][0] + G[h*4] * e, az = F[h][2] + G[h*4+1] * e, dx = F[2+h][0] - F[h][0], dz = F[2+h][2] - F[h][2], l = dx * dx + dz * dz || 1e-9, u = clamp(((X - ax) * dx + (Z - az) * dz) / l, 0, 1); d = Math.min(d, len2(X - ax - dx * u, Z - az - dz * u)); } return d; };   // 腳踝、腳掌中心、腳尖三個點從現在到落地那一刻掃過的路徑，取最近的
    let best = 0, bu = 0, bw = 0; if (gap(x, z) < RAD) { best = 9; for (const [fx, fz, pen] of o.cross ? [[0, 1, 0], [sg * .8, .6, .05], [-sg * .8, .6, .05]] : [[sg * .85, .53, 0], [0, 1, .04], [sg, 0, .04]]) { const ux = cs * fx + sn * fz, uz = -sn * fx + cs * fz; let m = 0; for (let n = 0; n < 14 && m < .7; n++) { const d = gap(x + ux * m, z + uz * m); if (d >= RAD) break; m += Math.max(.02, RAD - d); } if (m + pen < best) { best = m + pen; bu = ux * m; bw = uz * m; } } }
    const dt = this.dt_ || .016, lim = 4 * dt, ox = bl.bx || 0, oz = bl.bz || 0, ex = bu - ox, ez = bw - oz, l = len2(ex, ez), q = bl.bo ? (l > lim ? lim / l : 1) : 1; bl.bx = ox + ex * q; bl.bz = oz + ez * q; bl.bo = 1; o.x = x + bl.bx; o.z = z + bl.bz; return o;
  }
  // Solve the downstroke once at release. The rebound has its own clock:
  // changing motion clips may move the receiving hand, never the flying ball.
  travel(dt, x1, y1, z1, T, g, plan) {
    const {bl,an}=this;
    const arc=bl.arc ||= {};
    const available=bl.tb0?arc.left:Math.max(T,an.act?.stationary ? .196 : .145);
    if(!bl.tb0){
      T=available;
      const y=Math.max(BR+.005,bl.y);
      let lo=.002,hi=T-.015;
      for(let i=0;i<16;i++){
        const t=(lo+hi)*.5,up=T-t;
        const rebound=.84*((y-BR)/t+.5*G*t);
        if(BR+up*(rebound-.5*G*up)>y1)lo=t;
        else hi=t;
      }
      const tb=(lo+hi)*.5;
      let bx=lerp(bl.x,x1,tb/T),bz=lerp(bl.z,z1,tb/T);
      if(plan){
        const v=len2(an.vx||0,an.vz||0),yaw=an.root.yaw;
        const fw=clamp((v-1)*(SET_.dfw??.062),0,.24)*(plan.cross ? .6 : 1);
        const lt=plan.cross?0:((SET_.dlt??.035)+.012*Math.min(v,3))*(bl.from?-1:1);
        bx+=fw*(v>.8?an.vx/v:Math.sin(yaw))+Math.cos(yaw)*lt;
        bz+=fw*(v>.8?an.vz/v:Math.cos(yaw))-Math.sin(yaw)*lt;
        this.clearFeet(bx,bz,tb,g,plan);
        bx=plan.x;bz=plan.z;
      }else if(an.act?.stationary){
        const P=this.body.P,l=B.LFoot*3,r=B.RFoot*3,yaw=an.root.yaw;
        bx=(P[l]+P[r])*.5+Math.sin(yaw)*.082*this.k;
        bz=(P[l+2]+P[r+2])*.5+Math.cos(yaw)*.082*this.k;
      }
      bl.tb0=tb;
      const spin=1.65+(bl.pw||0);
      bl.rollX=(bl.rollX||0)*.7+spin*Math.cos(an.root.yaw);
      bl.rollZ=(bl.rollZ||0)*.7-spin*Math.sin(an.root.yaw);
      Object.assign(arc,{left:T,down:tb,vx:(bx-bl.x)/tb,vz:(bz-bl.z)/tb,
        vy:(BR-y)/tb+.5*G*tb,x:x1,y:y1,z:z1,via:plan===null});
    }
    // Integrate both fractions of an impact frame. A 30 Hz bounce must
    // neither sit on the floor for a frame nor skip the rebound at 240 Hz.
    const advance=t=>{
      bl.x+=arc.vx*t;bl.z+=arc.vz*t;
      bl.y+=(arc.vy-.5*G*t)*t;arc.vy-=G*t;
      arc.left=Math.max(0,arc.left-t);
    };
    // 按了投籃、球還在地上：這一拍打快一點，球早點回到手上（相對身體最快每秒 12 公尺，人往前跑的那一份不加快）
    if(bl.rush>1){
      const pvx=an.vx||0,pvz=an.vz||0;
      const rs=clamp(12/(Math.hypot(arc.vx-pvx,arc.vy,arc.vz-pvz)||1),1,bl.rush),ex=dt*(rs-1);
      bl.x-=pvx*ex;bl.z-=pvz*ex;arc.x-=pvx*ex;arc.z-=pvz*ex;
      dt+=ex;
    }
    let step=Math.min(dt,arc.left);
    if(!bl.up){
      const t=Math.min(step,arc.down);
      advance(t);arc.down-=t;step-=t;
      if(arc.down<=1e-7){
        bl.y=BR;bl.up=true;bl.vy=arc.vy;
        this.ev?.('bounce',bl.x,bl.z);
        const u=arc.left;
        // Only floor contact can redirect a bounce. Use the last prediction
        // here, with a bounded change if the player has just cut or stopped.
        const dx=x1-arc.x,dz=z1-arc.z;
        const a=Math.min(1,(arc.via ? .16 : .87)/(len2(dx,dz)||1));
        arc.x+=dx*a;arc.z+=dz*a;
        // A cut or a stop may invalidate the original step. At impact
        // restrict the return to the reach of the predicted shoulder.
        const sh=(g?B.RArm:B.LArm)*3,P=this.body.P;
        const sx=P[sh]+(an.vx||0)*u,sz=P[sh+2]+(an.vz||0)*u;
        const ax=arc.x-sx,az=arc.z-sz;
        const reach=this.aA+this.aB+(arc.via ? .092 : -.065);
        if(!arc.via)y1=Math.max(y1,P[sh+1]-.565*this.k);
        const dy=clamp(P[sh+1]-y1-.14,0,reach-.09);
        const r=Math.min(1,Math.sqrt(reach*reach-dy*dy)/(len2(ax,az)||1));
        arc.x=sx+ax*r;arc.z=sz+az*r;
        arc.vx=(arc.x-bl.x)/u;arc.vz=(arc.z-bl.z)/u;
        bl.impact={age:step,x:bl.x,z:bl.z};
        const roll=Math.min(1.55,8/Math.max(1,len2(arc.vx,arc.vz)));
        bl.rollX=.64*bl.rollX+roll*arc.vz;
        bl.rollZ=.64*bl.rollZ-roll*arc.vx;
        const impact=-arc.vy;
        arc.vy=clamp((y1-BR)/u+.5*G*u,.75*impact,.95*impact);
        arc.y=BR+u*(arc.vy-.5*G*u);
      }
    }
    if(step>0)advance(step);
    bl.T=arc.left;
    // Keep physical contact with the legs unilateral. A deflection
    // translates the landing target too, so it cannot pull back next tick.
    const p=this._cp ||= [0,0,0];
    p[0]=bl.x;p[1]=bl.y;p[2]=bl.z;
    if(pushOut(this.S,this.body,p,BR+.012,BODY_,true,3)>0){
      const ex=p[0]-bl.x,ez=p[2]-bl.z,m=Math.min(1,.12/(len2(ex,ez)||1));
      bl.x+=ex*m;bl.z+=ez*m;
      if(bl.up){arc.x+=ex*m;arc.z+=ez*m}
    }
    this.bo[0]=this.bo[1]=this.bo[2]=0;
    const lead=arc.via ? .28 : .165;
    if(arc.left<lead && arc.left>1e-6){
      this.fp[g]='open';
      const w=this.gin(g,smooth(lead,.025,arc.left),16);
      // Lead the ball with the palm. Allow room for the pads to settle
      // as the elbow yields instead of grabbing it from the side.
      if(w>.025){
        const vx=an.vx||0,vz=an.vz||0;
        this.dribblePalm(g,arc.x-vx*arc.left,arc.y+.018,arc.z-vz*arc.left,w);
        if(w<.5)this.last[g][6]=0;
      }
    }
    if(arc.left<=1e-6)this.dribHand(g,Math.max(0,dt-available),this._q,true);
  }
  // ---- 手臂 ----
  // 手掌貼到指定位置與朝向。原本姿勢離目標不遠時沿用真人的手腕角度；差很多時改用「手腕打直」的自然方向，避免轉軸忽然翻面
  palmTo(h, x, y, z, nx, ny, nz, w = 1, orient = 1) {
    if (this.inCarry && nx != null && this.pe && !this.noCS) { const e = this.pe[h], yw = this.an.root.yaw, cs = Math.cos(yw), sn = Math.sin(yw);
      if (e[6] >= .4 && !this.fr_) {
        // (1) 上一格手掌朝的方向 → 這一格要朝的方向：差太多（從球的側面換到上面、換成另一種握法）就沿著球面滑過去，一格只轉一小段
        // 灌籃把球往框裡送的那一段不限：那一段手臂要一口氣伸直、手掌翻到球的上面，水墨定格也是等手臂伸直才拍
        if (e[7] > 0 && !(this.fix && this.fixU > 0)) { const fx = cs * e[3] + sn * e[5], fy = e[4], fz = -sn * e[3] + cs * e[5], dot = clamp(fx * nx + fy * ny + fz * nz, -1, 1), lim = (SET_.cs ?? 16) * Math.min(this.dt_, .034); if (dot < Math.cos(lim) && dot > -.97) { const ang = Math.acos(dot), si = Math.sin(ang), s0 = Math.sin(ang - lim) / si, s1 = Math.sin(lim) / si, mx = s0 * fx + s1 * nx, my = s0 * fy + s1 * ny, mz = s0 * fz + s1 * nz, cx = x + nx * BR, cy = y + ny * BR, cz = z + nz * BR; x = cx - mx * BR; y = cy - my * BR; z = cz - mz * BR; nx = mx; ny = my; nz = mz; this.csN = (this.csN || 0) + 1; } } }
      this.hf[h] = 1; }
    const L_ = this.last[h]; if (this.inCarry) { const q0 = this.palm(h, this._pp || (this._pp = new Float32Array(3))); L_[7] = Math.max(L_[7], len3(x - q0[0], y - q0[1], z - q0[2])); L_[0] = x; L_[1] = y; L_[2] = z; L_[3] = nx; L_[4] = ny; L_[5] = nz; L_[6] = w; } const b = this.body, D = b.D, P = b.P, k = h ? B.RHand : B.LHand, o4 = k * 4, p = this.po[h];
    if (orient > 0 && nx != null) {
      qrot(T, 0, D, o4, 0, -1, 0); const dt = clamp(T[0] * nx + T[1] * ny + T[2] * nz, -1, 1), u = smooth(.80, .25, dt), m = clamp(w * orient); T[12] = D[o4]; T[13] = D[o4+1]; T[14] = D[o4+2]; T[15] = D[o4+3];
      if (u < 1) { qbetween(T, 4, T[0], T[1], T[2], nx, ny, nz); qmul(H1, 0, T, 4, T, 12); }
      if (u > 0) { const ie = (h ? B.RForeArm : B.LForeArm) * 3, is = ie - 3; let fx = x - P[ie] * .6 - P[is] * .4, fy = y - P[ie+1] * .6 - P[is+1] * .4, fz = z - P[ie+2] * .6 - P[is+2] * .4; const l = len3(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l; const a = Math.abs(fx * nx + fy * ny + fz * nz), up = smooth(.55, .95, a) * 1.6; fy += up; let q = fx * nx + fy * ny + fz * nz; fx -= nx * q; fy -= ny * q; fz -= nz * q; const e = len3(fx, fy, fz) || 1; basis(H2, 0, h ? -1 : 1, fx / e, fy / e, fz / e, -nx, -ny, -nz); if (u < 1) qnlerp(H1, 0, H1, 0, H2, 0, u); else H1.set(handQuat); }
      qnlerp(D, o4, T, 12, H1, 0, m); }
    const k3 = k * 3, rx = P[k3], ry = P[k3+1], rz = P[k3+2]; qrot(T, 0, D, o4, p[0], p[1], p[2]); this.armIK(h, lerp(rx, x - T[0], w), lerp(ry, y - T[1], w), lerp(rz, z - T[2], w), 1, w);
    // 手腕彎太多就讓手掌換到球的另一個位置去貼。力道不到十成時，每一輪修正的目標都是「原本手腕位置和目標之間同一個比例的那一點」——不能每修一輪就再往目標靠一次（那樣修正輪數一變，手就跳一下）
    const W = this.wl || WL; for (let it = 0; it < 3; it++) { if (!limitWrist(D, h, W[0], W[1])) break; let X = x, Y = y, Z = z; if (this.inCarry && nx != null) { qrot(T, 0, D, o4, 0, -1, 0); X = x + (nx - T[0]) * BR; Y = y + (ny - T[1]) * BR; Z = z + (nz - T[2]) * BR; } qrot(T, 0, D, o4, p[0], p[1], p[2]); this.armIK(h, lerp(rx, X - T[0], w), lerp(ry, Y - T[1], w), lerp(rz, Z - T[2], w), 1, w); } }
  armIK(h, tx, ty, tz, w = 1, pw = w, reach = .995) {
    // Reserve a little elbow bend only when a rising bounce has
    // forced the hands apart. A straight arm makes the sleeve sweep
    // rotate the entire forearm and palm away from a low pass.
    const flex=this.reach[h]?.flex;
    if(flex)reach=Math.min(reach,.995-.057*flex);
    const b = this.body, D = b.D, P = b.P, ia = h ? B.RArm : B.LArm, ie = ia + 1, iw = ia + 2, A = this.aA, C = this.aB, sx = P[ia*3], sy = P[ia*3+1], sz = P[ia*3+2]; if (w < 1) { tx = lerp(P[iw*3], tx, w); ty = lerp(P[iw*3+1], ty, w); tz = lerp(P[iw*3+2], tz, w); }
    const far = this.rimBasis ?? smooth(.16, .42, len3(tx - P[iw*3], ty - P[iw*3+1], tz - P[iw*3+2]) / this.k); let dx = tx - sx, dy = ty - sy, dz = tz - sz; const d0 = len3(dx, dy, dz) || 1e-4, d = clamp(d0, .16, (A + C) * reach); dx /= d0; dy /= d0; dz /= d0; let ox = P[ie*3] - sx, oy = P[ie*3+1] - sy, oz = P[ie*3+2] - sz, q = ox*dx + oy*dy + oz*dz; const e0x = ox, e0y = oy, e0z = oz; ox -= dx*q; oy -= dy*q; oz -= dz*q; let ol = len3(ox, oy, oz);
    // 目標那條線剛好從手肘旁邊過的時候，「手肘離線的方向」會亂跳（目標動幾公分就翻面）。這時改用「整隻手臂原樣轉到新方向」的手肘方向——只要手臂本身有彎，它就穩定
    let tx_ = 0, ty_ = 0, tz_ = 0, tl = 0; const lw = this.pole ? 1 : smooth(0, .35, pw); if (ol < .10 || lw < 1) { let ux = P[iw*3] - sx, uy = P[iw*3+1] - sy, uz = P[iw*3+2] - sz; const ul = len3(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul; q = e0x*ux + e0y*uy + e0z*uz; const px = e0x - ux*q, py = e0y - uy*q, pz = e0z - uz*q; tl = len3(px, py, pz); if (tl > 1e-4 && ux*dx + uy*dy + uz*dz > -.8) { qbetween(T, 0, ux, uy, uz, dx, dy, dz); qrot(T, 4, T, 0, px / tl, py / tl, pz / tl); tx_ = T[4]; ty_ = T[5]; tz_ = T[6]; } else tl = 0; }
    // 手肘方向：離原姿勢近就沿用原本手肘；太直或目標很遠時改用「往下往外」
    const yw = this.an.root.yaw, g = h ? -1 : 1, yc = Math.cos(yw), ys = Math.sin(yw), oo = .38 + .3 * Math.max(0, dy), dn = -.85 * (1 - Math.abs(dy)), ff = dy * .9; let ex = yc * g * oo + ys * ff, ey = dn, ez = -ys * g * oo + yc * ff; q = ex*dx + ey*dy + ez*dz; ex -= dx*q; ey -= dy*q; ez -= dz*q; const el = len3(ex, ey, ez) || 1, mw = Math.max(far, smooth(.10, .03, ol)), tw = smooth(.03, .10, tl), fx_ = lerp(ex / el, tx_, tw), fy_ = lerp(ey / el, ty_, tw), fz_ = lerp(ez / el, tz_, tw), fl_ = len3(fx_, fy_, fz_) || 1, bx_ = lerp(fx_ / fl_, ex / el, far), by_ = lerp(fy_ / fl_, ey / el, far), bz_ = lerp(fz_ / fl_, ez / el, far);   // 手臂有彎→跟著轉過去的方向；手臂本來就直→預設（往下往外）；目標很遠→預設
    ox = lerp(ox / (ol || 1), bx_, mw); oy = lerp(oy / (ol || 1), by_, mw); oz = lerp(oz / (ol || 1), bz_, mw); ol = len3(ox, oy, oz) || 1; ox /= ol; oy /= ol; oz /= ol;
    if (this.pole || flex) {
      // Turn the elbow outward as the arm approaches full extension.
      // At shorter range keep the original plane of the elbow.
      const e=this.pole, pw=e ? (this.poleW ?? 1) : flex*smooth(.83,.965,d0/(A+C));
      const ex=e?e[0]:yc*g*.96-ys*.08, ey=e?e[1]:-.23, ez=e?e[2]:-ys*g*.96-yc*.08;
      q=ex*dx+ey*dy+ez*dz;
      const ax=ex-dx*q, ay=ey-dy*q, az=ez-dz*q, al=len3(ax,ay,az)||1;
      ox=lerp(ox,ax/al,pw); oy=lerp(oy,ay/al,pw); oz=lerp(oz,az/al,pw);
      ol=len3(ox,oy,oz)||1;
      ox/=ol; oy/=ol; oz/=ol;
    }
    if (lw < 1 && tl > 1e-4) { ox = lerp(tx_, ox, lw); oy = lerp(ty_, oy, lw); oz = lerp(tz_, oz, lw); ol = len3(ox, oy, oz) || 1; ox /= ol; oy /= ol; oz /= ol; }
    const x = (A*A - C*C + d*d) / (2*d), hh = Math.sqrt(Math.max(0, A*A - x*x)), kx = dx*x + ox*hh, ky = dy*x + oy*hh, kz = dz*x + oz*hh, fx = dx*d - kx, fy = dy*d - ky, fz = dz*d - kz, a4 = ia * 4, e4 = ie * 4;
    if (far < 1) { qbetween(T, 0, P[ie*3] - sx, P[ie*3+1] - sy, P[ie*3+2] - sz, kx, ky, kz); T[4] = D[a4]; T[5] = D[a4+1]; T[6] = D[a4+2]; T[7] = D[a4+3]; qmul(H1, 0, T, 0, T, 4); const o = b.c.off; T[4] = D[e4]; T[5] = D[e4+1]; T[6] = D[e4+2]; T[7] = D[e4+3]; qmul(T, 8, T, 0, T, 4); qrot(T, 12, T, 8, o[iw*3], o[iw*3+1], o[iw*3+2]); qbetween(T, 0, T[12], T[13], T[14], fx, fy, fz); qmul(H1, 4, T, 0, T, 8); }
    if (far > 0) { let nx = oy*dz - oz*dy, ny = oz*dx - ox*dz, nz = ox*dy - oy*dx; const n = len3(nx, ny, nz) || 1, s = h ? 1 : -1; nx *= s / n; ny *= s / n; nz *= s / n; const ka = 1 / A, kc = 1 / (len3(fx, fy, fz) || 1); basis(H2, 0, h ? -1 : 1, kx * ka, ky * ka, kz * ka, nx, ny, nz); basis(H2, 4, h ? -1 : 1, fx * kc, fy * kc, fz * kc, nx, ny, nz); if (far < 1) { qnlerp(H1, 0, H1, 0, H2, 0, far); qnlerp(H1, 4, H1, 4, H2, 4, far); } else H1.set(H2); }
    if (!isFinite(kx + ky + kz + dx + dy + dz + d + H1[0] + H1[1] + H1[2] + H1[3] + H1[4] + H1[5] + H1[6] + H1[7])) { if (typeof window !== 'undefined') { window.__nanIK = (window.__nanIK || 0) + 1; if (!window.__nanIKin) window.__nanIKin = { h, t: [tx, ty, tz], w, S: [sx, sy, sz], E: [P[ie*3], P[ie*3+1], P[ie*3+2]], W: [P[iw*3], P[iw*3+1], P[iw*3+2]], Da: [D[a4], D[a4+1], D[a4+2], D[a4+3]], De: [D[e4], D[e4+1], D[e4+2], D[e4+3]], pole: this.pole && [...this.pole], A, C, far, k: [kx, ky, kz], f: [fx, fy, fz], o: [ox, oy, oz], H1: [...H1] }; } return; }   // 算不出來（輸入有壞數字或幾何退化）：這一格手臂維持原樣，不把壞掉的數字寫進骨架
    { for (let i = 0; i < 4; i++) { D[a4+i] = H1[i]; D[e4+i] = H1[4+i]; } qnorm(D, a4); qnorm(D, e4); P[ie*3] = sx + kx; P[ie*3+1] = sy + ky; P[ie*3+2] = sz + kz; P[iw*3] = sx + dx*d; P[iw*3+1] = sy + dy*d; P[iw*3+2] = sz + dz*d; }
  }
  // 伸手（接球、抄截、干擾、封阻）：reach[h] = { x, y, z, w, n:[朝向] }
  reachArms(dt) { for (let h = 0; h < 2; h++) { const R = this.reach[h], p = this.rp[h]; if (R) { const n = this.rw[h] < .02 ? 1 : 1 - damp(R.hl || .03, dt); p[0] += (R.x - p[0]) * n; p[1] += (R.y - p[1]) * n; p[2] += (R.z - p[2]) * n; this.rn[h] = R.n || null; } const tw = R ? R.w : 0; this.rw[h] = lerp(tw, this.rw[h], damp(R ? .05 : this.rhl || .09, dt)); if (this.rw[h] > .02) { const n = this.rn[h]; const o = R && R.o || .8; this.pole = R && R.pole || null; const po = this.po[h]; if (R && R.po) this.po[h] = R.po; this.palmTo(h, p[0], p[1], p[2], n ? n[0] : null, n && n[1], n && n[2], this.rw[h], o); this.po[h] = po; this.pole = null; } } }
  // 旁邊有人時，前臂不要插進對方身體：沿著對方軀幹表面推開（拿著球的那隻手不動）
  avoidArms(dt) {
    if(!this.near?.length && !this.av)return;
    for(let h=0;h<2;h++)yieldArm(this,h,dt);
  }
  // 手臂角速度上限：換動作、放球、舉手放手時不會一格就甩過去。沒拿球的手還要慢慢加速、快到位時減速（像真的有重量）；拿著球的手跟著球走，限制放寬
  // Filter the final solved bone directions, including last-pass collision IK.
  // Velocity lives in seconds, lengths come from the current pose. At the
  // rim the exact contact solution takes over before the ball clears the steel.
  // Stabilize the elbow as the ball travels over the shoulder. A swivel
  // about the shoulder-wrist line keeps both endpoints, fingers and grip.
  followElbow(h,dt,amount) {
    const P=this.body.P,s=(h?B.RArm:B.LArm)*3;
    const state=this.elbows || (this.elbows=[null,null]);
    let ox=P[s+3]-P[s],oy=P[s+4]-P[s+1],oz=P[s+5]-P[s+2];
    const prev=state[h];
    if(!prev || this.fr_ || dt>.075){
      state[h]=[ox,oy,oz,0,0,0];return;
    }
    if(amount>.001) {
      let x=P[s+6]-P[s], y=P[s+7]-P[s+1],z=P[s+8]-P[s+2];
      const len=len3(x,y,z)||1;x/=len;y/=len;z/=len;
      const u=x*ox+y*oy+z*oz,a=ox-x*u,b=oy-y*u,c=oz-z*u;
      const i=y*c-z*b,j=z*a-x*c,k=x*b-y*a;
      const f=Math.min(.014,dt*.7);
      const vx=prev[0]+prev[3]*f,vy=prev[1]+prev[4]*f,vz=prev[2]+prev[5]*f;
      const arc=Math.atan2(i*vx+j*vy+k*vz,a*vx+b*vy+c*vz);
      const angle=clamp(arc,-.96,.96)*amount*damp(.029,dt)*smooth(.018,.08,len3(a,b,c));
      this.swivel(h,angle,x,y,z);
      ox=P[s+3]-P[s];oy=P[s+4]-P[s+1];oz=P[s+5]-P[s+2];
    }
    prev[3]=(ox-prev[0])/dt;prev[4]=(oy-prev[1])/dt;prev[5]=(oz-prev[2])/dt;
    prev[0]=ox;prev[1]=oy;prev[2]=oz;
  }
  // 罰球舉球、反手和拉桿換握法時，掌心可能在一格內由朝下翻為朝上。
  // 沿最短弧分段翻掌，保留手腕位置，最後再按當下前臂方向限制屈伸。
  rollShotHands(dt,reset) {
    const act=this.an.act, D=this.body.D;
    const prev=act.palms || (act.palms=new Float32Array(8));
    // The first frame of an act continues from the hands of the frame before it.
    if(!act.palmsReady && !reset && !this.fr_ && this.hq0){prev.set(this.hq0);act.palmsReady=true;}
    let changed=false;
    for(let h=0;h<2;h++){
      const i=(h?B.RHand:B.LHand)*4,j=h*4;
      if(act.freeThrow && !this.bl.on && !this.reach[h]){
        // The ball has cleared the pads. Keep the thrower's pronation
        // and lateral deviation; flex about the palm's local axis. The
        // guide wrist relaxes as its elbow drops, without a second snap.
        const age=(this.an.f-act.ev.rel)/(30*act.spd);
        const shoot=h===(act.mir?0:1);
        if(this.freeThrowFingers(h,dt,age,shoot))changed=true;
        const weight=smooth(.01,shoot?.116:.19,age)*(1-smooth(.28,.51,age));
        if(weight>0){
          const sign=h?-1:1;
          qinvmul(T,0,D,i,D,i-4);
          qrot(T,4,T,0,sign,0,0);
          const flex=Math.atan2(T[5],sign*T[4]);
          // Longer holds settle later. Retain some of the recorded bend
          // so a short, soft release differs from a full extension.
          const hold=smooth(.36,1.29,act.c.j?.fh??.7);
          const settle=smooth(.122,.32+.12*hold,age);
          const target=shoot ? lerp(flex,.798+.065*hold-.157*settle,.77)
                             : lerp(flex,.105,.72);
          qaxis(T,0,0,0,1,-sign*(target-flex)*weight);
          qmul(D,i,D,i,T,0);
          limitWrist(D,h,this.wl?.[0]??WL[0],this.wl?.[1]??WL[1]);
          changed=true;
        }
      }
      if(!reset && act.palmsReady){
        let dot=0;
        for(let k=0;k<4;k++)dot+=prev[j+k]*D[i+k];
        // 四元數夾角為實際轉角的一半。小幅瞄準不延遲。
        const soft=act.freeThrow && !this.bl.on;
        const angle=Math.acos(Math.min(1,Math.abs(dot))), free=(soft?5:7)*dt;
        if(angle>free){
          const zone=(soft?3.3:6)*dt;
          const step=free+zone*(1-Math.exp(-(angle-free)/zone));
          const w=Math.sin(step);
          qnlerp(D,i,prev,j,D,i,w/(w+Math.sin(angle-step)));
          limitWrist(D,h,this.wl?.[0]??WL[0],this.wl?.[1]??WL[1]);
          changed=true;
        }
      }
      if(act.freeThrow && act.releasePad && !this.bl.on && h===(act.mir?0:1) && !this.reach[h]){
        // Carry the solved shooting pad into the wrist roll. Without
        // this bridge the arm falls back to its pre-contact spring as
        // soon as the ball starts flying. Let the elbow extend as the
        // wrist turns, then return to the signature shot's own speed.
        const age=(this.an.f-act.ev.rel)/(30*act.spd);
        if(!reset && age<.15){
          const speed=2.35+2.6*smooth(.064,.15,age);
          if(this.easePalm(h,act.releasePad,speed*dt))changed=true;
          this.palm(h,act.releasePad);
        }else act.releasePad=null;
      }
      for(let k=0;k<4;k++)prev[j+k]=D[i+k];
    }
    act.palmsReady=true;
    return changed;
  }
  steadyArms(dt,dunk,exit=0,deferSkin=false) {
    if (globalThis.LITE) return deferSkin ? this.body.skin() : undefined;
    const {body,bl}=this, {D,P}=body;
    if(!body.c.build?.parts || dt<=0)return;
    const reset=this.fr_ || !this.motionHistory || dt>.08;
    const palms=this.palmHistory || (this.palmHistory=new Float32Array(8));
    const guide=!reset && !dunk && !this.rim && !this.receiveT && !this.fix &&
      !this.fold && !this.seat && !this.an.over && !(this.snapT>0) &&
      (!this.an.act || this.an.act.handleMove);
    const history=this.motionHistory || (this.motionHistory=new Float32Array(24));
    if(bl.on && bl.m==='drib'){
      this.preStep ||= new Float32Array(24);
      this.preStep.set(history);
    }
    const n=clamp(dt*60,.15,2.5);
    // 手臂的平順固定每 1/60 秒算一步，更新率高的螢幕在兩步之間往前推。原本每一格都用 n 換算的公式在 n<1 時彈簧會變硬
    //（每格往目標拉的比例除以 n），120 Hz 以上運球接到球的那一刻手會晃過頭、離開球（手掌離球 >6 公分的格從 1.7% 變 4%）
    const acc=(reset?0:this.armT||0)+n, steps=Math.min(3,Math.floor(acc+1e-4)), frac=clamp(acc-steps,0,.999);
    this.armT=frac;
    const lock=dunk?.grip ? (dunk.g?1-smooth(.043,.145,exit):smooth(.17,.40,this.fixU||0)*(dunk.lobLoad??1)) : 0;
    let changed=false;
    for(let h=0;h<2;h++){
      const s=h?B.RArm:B.LArm;
      // Delay only the free arm during a cut. A pass target, imminent
      // catch, live dribble or rail grip must keep the original timing.
      const free=!dunk && !this.receiveT && !this.fix && !this.reach[h] && !this.an.over &&
        (!this.an.act || this.an.act.handleMove) && !this.fold && !this.seat &&
        this.last[h][6]<.1 && this.rw[h]<.1 && !(bl.on && (bl.fly?bl.to:this.hand)===h);
      const follow=free ? this.an.flow?.swing||0 : 0;
      // During a bounce the target already carries the spring response.
      // Ease out the second arm spring as the hand takes the load.
      const touch=bl.on && bl.m==='drib' && (bl.fly?bl.to:bl.h)===h ?
        smooth(.15,.035,bl.fly?bl.T:0)*smooth(.1,.8,this.last[h][6]):0;
      // The receiving target is already damped. Avoid a second delay
      // while reaching low or giving with the ball after contact.
      const trap=!dunk && !this.fix && !this.rim ?
        (bl.on ? bl.m==='hold'?smooth(0,.115,this.receiveT||0):0 : this.reach[h]?.meet||0) : 0;
      // The pass follow-through is already timed from the solved wrist.
      // A second full spring can fold the elbow as the ball leaves.
      const stroke=this.passFinish;
      const push=stroke?.grips?.[h].start && !this.reach[h] ?
        smooth(0,.054,stroke.age)*(1-smooth(.096,.17,stroke.age)):0;
      const amount=reset ? 0 : !dunk || dunk.two || h===dunk.hand ? 1-lock-.74*touch-.72*trap-.42*push : 1;
      if((amount>.99 || touch>0 || trap>0 || push>0) && !this.fold && !this.seat){
        const held=this.last[h][6]>.3 || this.rw[h]>.4;
        if(gatherGuide(this,h))changed=true;
        if(clearKit(this,h,held))changed=true;
      }
      if(unfoldElbow(body,h))changed=true;
      let dx=0,dy=0,dz=0;
      for(let j=0;j<2;j++){
        const k=s+j,o=k*3,r=(h*2+j)*6;
        const x=P[o+3]-P[o],y=P[o+4]-P[o+1],z=P[o+5]-P[o+2];
        const len=len3(x,y,z)||1;
        let a=history[r],b=history[r+1],c=history[r+2];
        let vx=history[r+3],vy=history[r+4],vz=history[r+5];
        let u=x,v=y,w=z;
        if(reset){a=x;b=y;c=z;vx=vy=vz=0;}
        else {
          // 每 1/60 秒走一步（steps）：跟隨、煞車、加速度與速度上限都是原本 60 Hz 時的數值
          for(let q=0;q<steps;q++){
            let pu=x,pv=y,pw=z;
            if(amount>0){ armStep(j,len,x,y,z,a,b,c,vx,vy,vz,amount,N3,follow,free); pu=N3[0];pv=N3[1];pw=N3[2]; }
            vx=pu-a;vy=pv-b;vz=pw-c;a=pu;b=pv;c=pw;
          }
          if(amount>0){
            // 兩步之間（更新率高於 60 Hz 的螢幕）：先算出「下一步會走到哪」，照已經過了幾分之幾步走過去。
            // 目標突然換位置（球剛回到手上）時這一格就開始反應，不用等到下一個 1/60 秒
            if(frac>0){
              armStep(j,len,x,y,z,a,b,c,vx,vy,vz,amount,N3,follow,free);
              u=lerp(x,a+(N3[0]-a)*frac,amount);
              v=lerp(y,b+(N3[1]-b)*frac,amount);
              w=lerp(z,c+(N3[2]-c)*frac,amount);
            }else{
              u=lerp(x,a,amount);v=lerp(y,b,amount);w=lerp(z,c,amount);
            }
            const m=len/(len3(u,v,w)||len);
            u*=m;v*=m;w*=m;
            if(Math.abs(u-x)+Math.abs(v-y)+Math.abs(w-z)>.00002){
              qbetween(T,0,x/len,y/len,z/len,u/len,v/len,w/len);
              qmul(T,4,T,0,D,k*4);
              for(let i=0;i<4;i++)D[k*4+i]=T[4+i];
              changed=true;
            }
          }
        }
        history[r]=a;history[r+1]=b;history[r+2]=c;
        history[r+3]=vx;history[r+4]=vy;history[r+5]=vz;
        const out=this.armOut || (this.armOut=new Float32Array(12)), e=(h*2+j)*3;
        out[e]=u;out[e+1]=v;out[e+2]=w;
        P[o]+=dx;P[o+1]+=dy;P[o+2]+=dz;
        dx+=u-x;dy+=v-y;dz+=w-z;
      }
      P[s*3+6]+=dx;P[s*3+7]+=dy;P[s*3+8]+=dz;
      if(unfoldElbow(body,h)){
        changed=true;
        for(let j=0;j<2;j++){
          const o=(s+j)*3,r=(h*2+j)*6;
          for(let i=0;i<3;i++){
            const shift=P[o+i+3]-P[o+i]-this.armOut[(h*2+j)*3+i];
            history[r+i+3]+=clamp(shift,-.016,.016)*Math.min(1,n);
            history[r+i]+=shift;
          }
        }
      }
      if(amount>0)limitWrist(D,h,this.wl?.[0]??WL[0],this.wl?.[1]??WL[1]);
    }
    const turn=dunk?.grip && !dunk.g ? smooth(.035,.22,this.fixU)*(1-smooth(.42,.62,this.fixU)) : 0;
    for(let h=0;h<2;h++)this.followElbow(h,dt,turn && (dunk.two || h===dunk.hand)?turn:0);
    for(let h=0;h<2;h++){
      const rimHand=dunk?.grip && (dunk.two||h===dunk.hand) && (dunk.g || this.fixU>.14);
      if(this.fold || this.seat || this.hook?.[h]){
        if(this.palmCarry)this.palmCarry[h][6]=0;
        continue;
      }
      // Match the wind-up to the forearm before seating the pads. Leave
      // the final reach to the contact solve so the ball stays on time.
      if(!reset && bl.on && bl.m==='path' && !this.reach[h]){
        const stroke=this.an.ov?.stroke || this.an.act?.stroke;
        if(stroke && stroke.u<.72){
          const rate=.53+.47*smooth(.33,.72,stroke.u);
          if(followPalm(D,h,palms,dt*rate,true,this.wl||WL))changed=true;
        }
      }
      // Resolve palm roll before sweeping fingers around the jersey.
      if(guide && !this.reach[h] && this.rw[h]<.1){
        if(bl.on && bl.m==='drib' && this.sid==='d' && (bl.fly ? h===bl.from || h===bl.to : h===bl.h)){
          // The palm trails the forearm after an open release, then
          // catches up as the next contact approaches. Preserve wrist
          // limits and keep the ball on its independent ballistic path.
          const arrival=!bl.fly ? 1 : h===bl.to?smooth(.160,.060,bl.T):0;
          const i=(h?B.RHand:B.LHand)*4,j=h*4;
          const w=1-Math.exp(-(32+46*arrival)*dt);
          const dot=Math.abs(D[i]*palms[j]+D[i+1]*palms[j+1]+D[i+2]*palms[j+2]+D[i+3]*palms[j+3]);
          const angle=Math.acos(Math.min(1,dot));
          const step=Math.min(w,(6+3*arrival+2*(bl.fly?arrival:0))*dt/Math.max(.001,angle));
          qnlerp(D,i,palms,j,D,i,step);
          limitWrist(D,h,this.wl?.[0]??WL[0],this.wl?.[1]??WL[1]);
          changed=true;
        }
        const contact=this.last[h][6]>.1 || (bl.on && (bl.fly?bl.to:this.hand)===h);
        if(followPalm(D,h,palms,dt,contact,this.wl||WL))changed=true;
      }
      if(softenWrist(this,h,palms,dt,reset))changed=true;
      if(!reset && this.passFinish && rollPassWrist(this,h)){
        limitWrist(D,h,this.wl?.[0]??WL[0],this.wl?.[1]??WL[1]);
        followPalm(D,h,palms,dt*.74,false,this.wl||WL);
        changed=true;
      }
      if(rimHand)continue;
      // At 90–240 Hz the displayed pose can be partway through a fixed
      // arm step. Feed back only the sweep, preserving the fractional step.
      const start=(h?11:7)*3;
      for(let i=0;i<6;i++)this.armOut[h*6+i]=P[start+i+3]-P[start+i];
      const swept=sweepSleeveless(this,h,this.last[h][6]>.15 || this.rw[h]>.4);
      const escape=dunk?.two && !dunk.g && clearWaist(this,h);
      if(!swept && !escape)continue;
      changed=true;
      // Feed the corrected direction back into the next frame. Storing
      // the unresolved pose causes repeated spring-back on the next step.
      for(let j=0;j<2;j++)for(let i=0;i<3;i++){
        const a=(h*2+j)*6+i,b=((h?11:7)+j)*3+i;
        const shift=P[b+3]-P[b]-this.armOut[(h*2+j)*3+i];
        history[a+3]+=clamp(shift,-.015,.015)*Math.min(1,n);
        history[a]+=shift;
      }
    }
    const finish=this.passFinish,wrap=finish?.clip?.wrapGrip;
    if(wrap && finish.kind==='behind' && finish.age<.10){
      if(this.easePalm(finish.hand,wrap,8.3*dt))changed=true;
      this.palm(finish.hand,wrap);
    }
    if(!(this.an.act?.scoopGrip && bl.on && bl.m==='path') && (this.an.act?.jumpShot || this.an.act?.layup || this.an.act?.freeThrow) && this.rollShotHands(dt,reset))changed=true;
    for(let i=0;i<4;i++){
      palms[i]=D[B.LHand*4+i];
      palms[i+4]=D[B.RHand*4+i];
    }
    if(deferSkin || changed || turn)body.skin();
  }
  limitArms(dt, fresh) {
    const { body, an } = this, D = body.D, P = body.P, R = this.ar, V = this.arV || (this.arV = new Float32Array(6)), W = this.arW || (this.arW = new Float32Array(6).fill(9)), off = body.c.off, c4 = B.UpperChest * 4, ok = this.arOK && !fresh, n = Math.min(1.6, dt * 60), act = !!an.act || !!(an.ov && an.ov.w > .3);
    for (let h = 0; h < 2; h++) { const i0 = h ? B.RArm : B.LArm, near = this.bl.on && len3(P[i0*3+6] - this.bl.x, P[i0*3+7] - this.bl.y, P[i0*3+8] - this.bl.z) < .30, ball = near || this.last[h][6] > .3 || this.snapT > 0; let hit = false;   // snapT：剛出手——手肘伸直、手腕下壓本來就是很快的動作，不能當成「甩太快」去拖慢
      for (let j = 0; j < 3; j++) { const k4 = (i0 + j) * 4, m = h * 3 + j, r = m * 4; qinvmul(T, 0, D, c4, D, k4);
        if (ok) { const d = Math.abs(T[0] * R[r] + T[1] * R[r+1] + T[2] * R[r+2] + T[3] * R[r+3]), a = 2 * Math.acos(Math.min(1, d)); let lim; W[m] += dt; if (this.receiveT > 0) lim = Math.min(.32 + .12 * (1 - smooth(0, .05, this.receiveT)), V[m] + .14) * n;
          else if (ball) lim = (this.fix && this.fixU > 0 ? .5 + a * .5 : .30 + a * .24) * n; else { lim = Math.min(act ? .27 + a * .17 : .20 + a * .09, V[m] * 1.5 + (act ? .13 : .065)) * n; if (a > lim) W[m] = 0; else if (W[m] < .25) lim = a * Math.min(1, (.45 + W[m] * 2.2) * n); }
          // Keep the winding motion of a shot. Slow only the sudden change
          // from one source pose to another. The final reach is solved below.
          if (body.c.build?.parts && !this.rim && !this.hook && j<2) {
            const ceiling = this.receiveT ? .19 : ball ? (j ? .345 : .255) : (j ? .29 : .215);
            lim=Math.min(lim,ceiling*n,(V[m]+(this.receiveT?.060:.090)*n)*n);
          }
          if (a > lim) { qnlerp(T, 0, R, r, T, 0, lim / a); qmul(D, k4, D, c4, T, 0); hit = true; V[m] = lim / n; } else V[m] = a / n; } else { V[m] = .1; W[m] = 9; }
        R[r] = T[0]; R[r+1] = T[1]; R[r+2] = T[2]; R[r+3] = T[3]; }
      if (hit) for (let j = 1; j < 3; j++) { const k = i0 + j; qrot(T, 0, D, (k - 1) * 4, off[k*3], off[k*3+1], off[k*3+2]); P[k*3] = P[k*3-3] + T[0]; P[k*3+1] = P[k*3-2] + T[1]; P[k*3+2] = P[k*3-1] + T[2]; }
      if (hit || this.fold || an.ov || an.act?.amb) this.clearTransition(h, dt);
    }
    this.arOK = true;
  }
  // 角速度限制會讓兩個本來安全的姿勢在中間穿過胸腹。沿肩關節的圓弧補正，
  // 手肘和腕一起轉，並把實際姿勢存回下一格的起點。抓框、接球和持球交給原來的 IK。
  clearTransition(h, dt) {
    if (globalThis.LITE) return;
    if (this.rim || this.fix || this.hook || this.last[h][6] > .2 ||
        this.rw[h] > .15 || this.receiveT || this.snapT > 0 || window.NOAC) return;
    const {body, S, k} = this, {P, D} = body;
    const s = (h ? B.RArm : B.LArm)*3, e = s+3;
    const p = this._ap || (this._ap = [0,0,0]);
    let budget = Math.min(.15, dt*7), changed = false;
    for (let it=0; it<3 && budget>.001; it++) {
      let worst = .006, a, b, c;
      for (let i=0; i<5; i++) {
        const upper = i===4, seg = upper ? UPA_ : ARM_;
        const f = upper ? s : e, t = upper ? .72 : i ? FT_[i-1] : 0;
        const r = k*(upper ? .049 : i ? FR_[i-1] : .044);
        for (let j=0; j<3; j++) p[j] = lerp(P[f+j],P[f+j+3],t);
        const d = depth(S,body,p[0],p[1],p[2],r,seg);
        if (d<=worst) continue;
        const x=p[0]-P[s], y=p[1]-P[s+1], z=p[2]-P[s+2];
        pushOut(S,body,p,r,seg,false,1);
        const dx=p[0]-P[s]-x, dy=p[1]-P[s+1]-y, dz=p[2]-P[s+2]-z;
        const scale=(1-.003/d)/Math.max(.01,x*x+y*y+z*z);
        a=(y*dz-z*dy)*scale; b=(z*dx-x*dz)*scale; c=(x*dy-y*dx)*scale;
        worst=d;
      }
      if (a==null) break;
      const angle=len3(a,b,c);
      if (!(angle>.001)) break;
      const m=Math.min(1,budget/angle);
      this.turnArm(h,a*m,b*m,c*m);
      budget-=angle*m;
      changed=true;
    }
    if (changed) for (let j=0;j<3;j++)
      qinvmul(this.ar,(h*3+j)*4,D,B.UpperChest*4,D,(s/3+j)*4);
  }
  // 每格最後記下：兩隻手掌真正的位置（相對骨盆、身體朝向）、這一格要它朝的方向、這一格有多少力道是被「握球／伸手」帶著走的
  handRec() { const E = this.pe, P = this.body.P, yw = this.an.root.yaw, cs = Math.cos(yw), sn = Math.sin(yw), p = this._cr || (this._cr = new Float32Array(3)); for (let h = 0; h < 2; h++) { const e = E[h], L = this.last[h], R = this.rw[h] > L[6] ? this.rn[h] : null; this.palm(h, p); const dx = p[0] - P[0], dy = p[1] - P[1], dz = p[2] - P[2]; e[0] = cs * dx - sn * dz; e[1] = dy; e[2] = sn * dx + cs * dz; e[6] = Math.max(L[6], this.rw[h]); e[11] = L[6]; { const W = this.rw0, o = h * 7, ox = p[0] - W[o], oz = p[2] - W[o+2]; e[8] = cs * ox - sn * oz; e[9] = p[1] - W[o+1]; e[10] = sn * ox + cs * oz; qmulinv(this.hdq[h], 0, this.body.D, (h ? B.RHand : B.LHand) * 4, W, o + 3); } const nx = R ? R[0] : L[3], ny = R ? R[1] : L[4], nz = R ? R[2] : L[5], l = len3(nx, ny, nz); e[7] = (R || L[6] > 0) && l > .5 ? 1 : 0; if (e[7]) { e[3] = (cs * nx - sn * nz) / l; e[4] = ny / l; e[5] = (sn * nx + cs * nz) / l; } } }
  // 接到球的那一刻兩隻手掌是不是已經在球旁邊
  nearBall(x, y, z) { const p = this._cr || (this._cr = new Float32Array(3)); let n = 0; for (let h = 0; h < 2; h++) { this.palm(h, p); if (Math.abs(len3(p[0] - x, p[1] - y, p[2] - z) - BR) < .09) n++; } return n; }
  // 手肘繞「肩膀→手腕」那條線轉的角度：手掌要貼球、要伸出去時，手肘會被重新擺（換成往下往外、換成抱球的角度…），這個「比原始動作多轉的角度」一格最多只能變一點。
  // 手掌位置完全不動，只是手肘用幾格轉過去，不會一格就甩到另一邊（運球接球、接傳球、放開球的瞬間最容易看到）。抱胸時不管——那個姿勢的手肘是特地擺的，慢慢轉的話手肘會先插進身體
  poleRaw() { const P = this.body.P, R = this.pr0 || (this.pr0 = new Float32Array(18)); for (let h = 0; h < 2; h++) { const i = (h ? B.RArm : B.LArm) * 3, o = h * 9; for (let j = 0; j < 9; j++) R[o + j] = P[i + j]; const W = this.rw0, k4 = (h ? B.RHand : B.LHand) * 4, D = this.body.D; this.palm(h, W, h * 7); for (let j = 0; j < 4; j++) W[h * 7 + 3 + j] = D[k4 + j]; } }
  poleAng(h, V) { const P = this.body.P, R = this.pr0, i = (h ? B.RArm : B.LArm) * 3, o = h * 9, m = .025 * this.k; let ux = R[o+6] - R[o], uy = R[o+7] - R[o+1], uz = R[o+8] - R[o+2]; const ul = len3(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul; let px = R[o+3] - R[o], py = R[o+4] - R[o+1], pz = R[o+5] - R[o+2], q = px*ux + py*uy + pz*uz; px -= ux*q; py -= uy*q; pz -= uz*q; const pl = len3(px, py, pz);
    let vx = P[i+6] - P[i], vy = P[i+7] - P[i+1], vz = P[i+8] - P[i+2]; const vl = len3(vx, vy, vz) || 1; vx /= vl; vy /= vl; vz /= vl; let ex = P[i+3] - P[i], ey = P[i+4] - P[i+1], ez = P[i+5] - P[i+2]; q = ex*vx + ey*vy + ez*vz; ex -= vx*q; ey -= vy*q; ez -= vz*q; const el = len3(ex, ey, ez); V[0] = vx; V[1] = vy; V[2] = vz; V[3] = Math.min(pl, el) / this.k;
    if (pl < m || el < m || ux*vx + uy*vy + uz*vz < -.6) return NaN;   // 手臂是直的（手肘方向沒有意義）或方向差太多：這一格不管
    qbetween(T, 0, ux, uy, uz, vx, vy, vz); qrot(T, 4, T, 0, px / pl, py / pl, pz / pl); const mx = T[4], my = T[5], mz = T[6]; return Math.atan2(vx * (my*ez - mz*ey) + vy * (mz*ex - mx*ez) + vz * (mx*ey - my*ex), mx*ex + my*ey + mz*ez); }
  // 這隻手臂（手肘、前臂三點、上臂靠手肘那一段）現在插進身體多深
  armPen(h) { const { body, S } = this, P = body.P, kk = this.k, s = (h ? B.RArm : B.LArm) * 3, e = s + 3, w = s + 6, X = P[e], Y = P[e+1], Z = P[e+2]; let m = depth(S, body, X, Y, Z, .045 * kk, ARM_); for (let i = 0; i < 3; i++) { const t = FT_[i]; m = Math.max(m, depth(S, body, X + (P[w] - X) * t, Y + (P[w+1] - Y) * t, Z + (P[w+2] - Z) * t, FR_[i] * kk, ARM_)); } return Math.max(m, depth(S, body, P[s] + (X - P[s]) * .71, P[s+1] + (Y - P[s+1]) * .71, P[s+2] + (Z - P[s+2]) * .71, .050 * kk, UPA_)); }   // 量法和 selfClear 裡的 pen 相同（半徑、取樣位置要一起改）
  poleLimit(dt, fresh) {
    const k = this.k, lim0 = (SET_.pv ?? 12) * Math.min(dt, .034), ST = this.pa || (this.pa = new Float32Array(20).fill(NaN)), V = this._pv3 || (this._pv3 = [0, 0, 0, 0]), P = this.body.P, D = this.body.D, c4 = B.UpperChest * 4;
    for (let h = 0; h < 2; h++) { const o = h * 10, i = (h ? B.RArm : B.LArm) * 3; let a = this.poleAng(h, V); const vx = V[0], vy = V[1], vz = V[2]; let ex = P[i+3] - P[i], ey = P[i+4] - P[i+1], ez = P[i+5] - P[i+2]; const q = ex*vx + ey*vy + ez*vz; ex -= vx*q; ey -= vy*q; ez -= vz*q; const el = len3(ex, ey, ez);
      // 兩種量法：(1) 比原始動作多轉了幾度（手跟著原始動作走的時候，原始動作轉多快都不算）(2) 相對胸口，手肘這一格實際繞軸轉了幾度（手舉著不動的時候，原始動作在底下怎麼甩都不算）。兩種都說「這一格轉太多」才是真的甩，修掉比較少的那個量
      T[8] = -D[c4]; T[9] = -D[c4+1]; T[10] = -D[c4+2]; T[11] = D[c4+3]; qrot(T, 12, T, 8, vx, vy, vz); const lvx = T[12], lvy = T[13], lvz = T[14]; let lpx = 0, lpy = 0, lpz = 0; if (el > 1e-5) { qrot(T, 12, T, 8, ex / el, ey / el, ez / el); lpx = T[12]; lpy = T[13]; lpz = T[14]; }
      const cR = a === a ? smooth(.035, .075, V[3]) : 0, cA = smooth(.035, .075, el / k), pcA = ST[o+2]; let c = 0;   // 手臂快伸直時，手肘稍微動一下角度就差很多（甚至從線的這一邊到另一邊＝180 度），這種不算甩：手肘離線越近限制越鬆
      if (!fresh && cA > .02 && pcA > .02 && ST[o+3] * lvx + ST[o+4] * lvy + ST[o+5] * lvz > -.5) { qbetween(T, 0, ST[o+3], ST[o+4], ST[o+5], lvx, lvy, lvz); qrot(T, 4, T, 0, ST[o+6], ST[o+7], ST[o+8]); const mx = T[4], my = T[5], mz = T[6], dA = Math.atan2(lvx * (my*lpz - mz*lpy) + lvy * (mz*lpx - mx*lpz) + lvz * (mx*lpy - my*lpx), mx*lpx + my*lpy + mz*lpz), limA = lim0 / Math.min(cA, pcA);
        if (Math.abs(dA) > limA) { c = (dA > 0 ? limA : -limA) - dA; const cc = Math.min(cR, ST[o+1]); if (cc > .02 && ST[o] === ST[o]) { const e = wrap(a - ST[o]), limR = lim0 / cc, c2 = Math.abs(e) > limR ? (e > 0 ? limR : -limR) - e : 0; if (Math.abs(c2) < Math.abs(c)) c = c2; } } }
      // 慢慢轉的途中如果手臂會插進身體（新舊兩個手肘位置在身體的兩邊），就少限制一點，還是會插就不限制——寧可手肘快一點轉過去，也不要穿過身體
      if (c) { const d0 = Math.max(this.armPen(h), .006) + .004; this.swivel(h, c, vx, vy, vz); if (this.armPen(h) > d0) { this.swivel(h, -c / 2, vx, vy, vz); c /= 2; if (this.armPen(h) > d0) { this.swivel(h, -c, vx, vy, vz); c = 0; } } }
      if (c) { if (a === a) a += c; const cs = Math.cos(c), sn = Math.sin(c), cx = lvy*lpz - lvz*lpy, cy = lvz*lpx - lvx*lpz, cz = lvx*lpy - lvy*lpx; lpx = lpx*cs + cx*sn; lpy = lpy*cs + cy*sn; lpz = lpz*cs + cz*sn; }
      ST[o] = a; ST[o+1] = cR; ST[o+2] = cA; ST[o+3] = lvx; ST[o+4] = lvy; ST[o+5] = lvz; ST[o+6] = lpx; ST[o+7] = lpy; ST[o+8] = lpz; } }
  // Measure clavicle elevation against the moving ribs, not the floor.
  // Read arm elevation and forward reach in the moving ribcage frame.
  // Rotate the clavicle before solving the elbow. A bent forearm alone
  // shouldn't drive a shrug, and reaching out isn't the same as lifting.
  shoulderRhythm(dt,fresh) {
    const {D,P,c}=this.body,ch=B.UpperChest*4;
    const prev=this.shoulders;
    const state=prev || (this.shoulders=new Float64Array(4));
    qmul(T,0,D,ch,c.Ai,ch);
    qrot(T,4,T,0,0,1,0);qrot(T,8,T,0,0,0,1);qrot(T,12,T,0,1,0,0);
    const ux=T[4],uy=T[5],uz=T[6],fx=T[8],fy=T[9],fz=T[10],lx=T[12],ly=T[13],lz=T[14];
    for(let h=0;h<2;h++){
      const j=h?B.RShoulder:B.LShoulder,cl=j*3,s=cl+3,w=s+6,side=h?-1:1;
      const x=P[s]-P[cl],y=P[s+1]-P[cl+1],z=P[s+2]-P[cl+2],len=len3(x,y,z);
      const elev=Math.asin(clamp((x*ux+y*uy+z*uz)/len,-1,1));
      const forward=Math.atan2(x*fx+y*fy+z*fz,side*(x*lx+y*ly+z*lz));
      const ex=P[s+3]-P[s],ey=P[s+4]-P[s+1],ez=P[s+5]-P[s+2];
      const wx=P[w],wy=P[w+1],wz=P[w+2],reach=this.reach[h];
      const follow=reach?clamp(reach.w)*.65:0;
      const dx=wx-P[s]+(follow?(reach.x-wx)*follow:0);
      const dy=wy-P[s+1]+(follow?(reach.y-wy)*follow:0);
      const dz=wz-P[s+2]+(follow?(reach.z-wz)*follow:0);
      const length=this.aA+this.aB;
      const up=(dx*ux+dy*uy+dz*uz)/length;
      const arm=(ex*ux+ey*uy+ez*uz)/this.aA;
      const raise=smooth(-.82,.9,.72*arm+.28*up);
      const extend=clamp(.58*(ex*fx+ey*fy+ez*fz)/this.aA+.42*(dx*fx+dy*fy+dz*fz)/length,-1,1);
      // Keep captured asymmetry. The shoulder blade glides around the
      // chest on a reach and returns a little more slowly on the way down.
      const start=.26+.14*smooth(.15,.96,up);
      const limited=elev>start?start+.20*(1-Math.exp((start-elev)/.20)):elev;
      const lift=limited+clamp((.38*raise-limited)*.38,-.092,.135);
      const glide=forward+clamp((.34*extend-forward)*.34,-.12,.14);
      const i=h*2,reset=fresh||!prev||dt<=0||dt>.08;
      const a=state[i]=reset?lift:lerp(state[i],lift,1-Math.exp(-dt*(lift>state[i]?34:23)));
      const r=state[i+1]=reset?glide:lerp(state[i+1],glide,1-Math.exp(-dt*29));
      const ca=Math.cos(a),u=len*Math.sin(a),f=len*ca*Math.sin(r),l=side*len*ca*Math.cos(r);
      const tx=u*ux+f*fx+l*lx,ty=u*uy+f*fy+l*ly,tz=u*uz+f*fz+l*lz;
      qbetween(T,0,x,y,z,tx,ty,tz);
      qmul(D,4*j,T,0,D,4*j);
      for(let bone=s;bone<=w;bone+=3){
        P[bone]+=tx-x;P[bone+1]+=ty-y;P[bone+2]+=tz-z;
      }
      this.armIK(h,wx,wy,wz,1,0,.999);
    }
  }
  // Let the eyes take the last part of an overhead look. The captured
  // extension, lean and target tracking can otherwise add up to a near
  // vertical face, even when the neck alone passes its local limit.
  easeUpwardLook() {
    const {D,c}=this.body;
    for(let i=0;i<2;i++){
      const j=(i?B.Neck:B.Head)*4;
      qmul(T,0,D,j,c.Ai,j);
      qrot(T,4,T,0,0,0,1);
      const pitch=Math.asin(clamp(T[5],-1,1)),start=i?.23:.46;
      if(pitch<=start)continue;
      const span=i?.23:.32,excess=pitch-start;
      const correction=excess-span*(1-Math.exp(-excess/span));
      // Project the face's right axis to handle a rolled torso as well.
      const horizontal=len2(T[4],T[6]);
      if(horizontal<1e-5)continue;
      qaxis(T,8,T[6]/horizontal,0,-T[4]/horizontal,correction);
      qmul(D,j,T,8,D,j);
    }
  }
  // A cross-body wind-up can bring the deltoid across the eyes. Measure
  // that corridor in the player's head frame. Let the neck lean towards
  // the free side and share the remaining turn with the head before the
  // normal cervical rate limit, leaving both hands and the ball untouched.
  clearRaisedShoulder() {
    const {D,P,c}=this.body,h=B.Head*4,n=B.Neck*4;
    const arm=(this.rim.hand?B.RArm:B.LArm)*3,sg=this.rim.hand?1:-1;
    const m=B.Neck*3,b=B.Head*3;
    qmul(T,0,D,h,c.Ai,h);
    qrot(T,4,D,n,c.off[b],c.off[b+1],c.off[b+2]);
    const x=T[4],y=T[5],z=T[6],len=len3(x,y,z);
    T[8]=-T[0];T[9]=-T[1];T[10]=-T[2];T[11]=T[3];
    qrot(T,12,T,8,P[arm]-P[m]-x,P[arm+1]-P[m+1]-y,P[arm+2]-P[m+2]-z);
    const w=smooth(.167,.05,-sg*T[12])*smooth(.02,.093,T[14])*smooth(-.094,.01,T[13]);
    if(!w || len<1e-5)return;
    qrot(T,4,T,0,.36*sg,.91,-.21);
    qbetween(T,8,x,y,z,T[4],T[5],T[6]);
    qnlerp(T,8,QID,0,T,8,w);
    qmul(D,n,T,8,D,n);
    qrot(T,4,T,0,0,1,0);
    qaxis(T,8,T[4],T[5],T[6],sg*.35*w);
    qmul(D,h,T,8,D,h);
  }
  // Limit isolated spikes in the captured neck and gaze rotations before
  // attaching the head. Express these rotations relative to the upper chest.
  steadyGaze(dt,fresh) {
    const {body}=this,{P,D}=body;
    if(this.landingSight){
      // At high yaw, flexion brings the chin down onto the raised strap.
      // Measure against the actual chest, accounting for different bind axes.
      const {Ai}=body.c;
      qmul(T,0,D,B.UpperChest*4,Ai,B.UpperChest*4);
      qmul(T,4,D,B.Head*4,Ai,B.Head*4);
      qinvmul(T,8,T,0,T,4);
      qrot(T,12,T,8,0,0,1);
      const yaw=Math.atan2(T[12],T[14]);
      const drop=Math.asin(clamp(-T[13],-1,1));
      const lift=Math.max(0,drop-.16)*smooth(.62,1.18,Math.abs(yaw))*this.landingSight;
      if(lift>0){
        qrot(T,4,T,0,Math.cos(yaw),0,-Math.sin(yaw));
        // Share rotation between the upper neck and head, leaving the
        // arms and grip targets alone. The gaze filter below eases release.
        for(const j of [B.Head,B.Neck]){
          const a=-lift*(j===B.Head?.5:.18),s=Math.sin(a);
          T[0]=T[4]*s;T[1]=T[5]*s;T[2]=T[6]*s;T[3]=Math.cos(a);
          qmul(T,8,T,0,D,j*4);
          D.set(swingQuat,j*4);
        }
      }
    }
    this.easeUpwardLook();
    if(this.rim && !this.rim.two)this.clearRaisedShoulder();
    balanceGaze(D);
    const state=this.cervical || (this.cervical=new Float32Array(8));
    const reset=fresh || !this.hasGaze || dt>.08;
    for(let i=0;i<2;i++){
      const index=(i?B.Head:B.Neck)*4,r=4*i;
      qinvmul(T,0,D,B.UpperChest*4,D,index);
      if(!reset){
        const angle=2*Math.acos(Math.min(1,Math.abs(T[0]*state[r]+T[1]*state[r+1]+T[2]*state[r+2]+T[3]*state[r+3])));
        const gain=Math.min(1-damp(i?.021:.026,dt),dt*(i?6.8:5)/Math.max(.001,angle));
        qnlerp(T,0,state,r,T,0,gain);
        qmul(D,index,D,B.UpperChest*4,T,0);
      }
      for(let j=0;j<4;j++)state[r+j]=T[j];
    }
    const o=body.c.off,h=B.Head*3;
    qrot(T,0,D,B.Neck*4,o[h],o[h+1],o[h+2]);
    for(let j=0;j<3;j++)P[h+j]=P[B.Neck*3+j]+T[j];
    this.hasGaze=true;
  }
  neckLimit() {
    const D = this.body.D, P = this.body.P, u = B.UpperChest * 4, h = B.Head * 4, n = B.Neck * 4; qinvmul(T, 0, D, u, D, h); qrot(T, 4, T, 0, 0, 0, 1); const fx = T[4], fy = T[5], fz = T[6], y = Math.atan2(fx, fz), p = Math.asin(clamp(fy, -1, 1)); qrot(T, 4, T, 0, 0, 1, 0); const cy = Math.cos(y), sy = Math.sin(y), ux = cy * T[4] - sy * T[6], cp = Math.cos(p), uy = T[5] * cp - (sy * T[4] + cy * T[6]) * Math.sin(p), r = Math.atan2(ux, uy);
    const y2 = clamp(y, -1.32, 1.32), p2 = clamp(p, -1.0, .95), r2 = clamp(r, -.62, .62); if (Math.abs(y - y2) + Math.abs(p - p2) + Math.abs(r - r2) < .004) return;
    // 由限制後的三個角度重組：先歪、再低頭、再轉
    const q = this._nq || (this._nq = new Float32Array(16)), set = (o, x, yy, z, a) => { const s = Math.sin(a / 2); q[o] = x * s; q[o+1] = yy * s; q[o+2] = z * s; q[o+3] = Math.cos(a / 2); }; set(0, 0, 1, 0, y2); set(4, 1, 0, 0, -p2); qmul(q, 8, q, 0, q, 4); set(4, 0, 0, 1, -r2); qmul(q, 12, q, 8, q, 4); qmul(T, 0, D, u, q, 12); D[h] = T[0]; D[h+1] = T[1]; D[h+2] = T[2]; D[h+3] = T[3]; qnorm(D, h); qnlerp(D, n, D, u, D, h, .5); qnorm(D, n); const o = this.body.c.off, k = B.Head * 3, m = B.Neck * 3; qrot(T, 0, D, n, o[k], o[k+1], o[k+2]); P[k] = P[m] + T[0]; P[k+1] = P[m+1] + T[1]; P[k+2] = P[m+2] + T[2];
  }
  // 上臂往後擺最多到真人的極限（大約 55 度）
  armBack() { const { P, D } = this.body, u = B.UpperChest * 4; for (let h = 0; h < 2; h++) { if (this.last[h][6] > .3) continue; const s = (h ? B.RArm : B.LArm) * 3, e = s + 3, x = P[e] - P[s], y = P[e+1] - P[s+1], z = P[e+2] - P[s+2], l = len3(x, y, z) || 1; qrot(T, 0, D, u, 0, 0, 1); const fx = T[0], fy = T[1], fz = T[2], q = (x * fx + y * fy + z * fz) / l; if (q > -.80) continue; const a = Math.asin(-q) - Math.asin(.80), cx = y * fz - z * fy, cy = z * fx - x * fz, cz = x * fy - y * fx, c = len3(cx, cy, cz); if (c < 1e-4) continue; this.turnArm(h, cx / c * a, cy / c * a, cz / c * a); } }
  headLook(dt) {
    const b = this.body, D = b.D, P = b.P, L = this.look, u = B.UpperChest, hd = B.Head, nk = B.Neck; let ty = 0, tp = 0; if (L) { const dx = L.x - P[hd*3], dy = L.y - P[hd*3+1] - .1, dz = L.z - P[hd*3+2], f = this._f || (this._f = new Float32Array(3)); qrot(f, 0, D, hd*4, 0, 0, 1); const cy = Math.atan2(f[0], f[2]), cp = Math.asin(clamp(f[1], -1, 1)); qrot(f, 0, D, u*4, 0, 0, 1); const by = Math.atan2(f[0], f[2]); let wy = Math.atan2(dx, dz); // Close to the vertical the target azimuth is poorly defined. Fade
      // its influence instead of snapping across the body under the rim.
      const range=len2(dx,dz);
      // When the ball goes directly behind a player, leave the turn to
      // the feet instead of flipping gaze between opposite yaw limits.
      const turn=b.c.build?.parts ? smooth(.09,.57,range/Math.max(.15,Math.abs(dy))) *
        (1-smooth(2.18,3.12,Math.abs(wrap(wy-by)))) : 1;
      const rel = clamp(wrap(wy - by), -1.15, 1.15)*turn; const lw = (L.w ?? .9) * (this.lkw ?? 1); ty = wrap(by + rel - cy) * lw; tp = clamp(Math.atan2(dy, range) - cp, -.5, .55) * lw; }
    const e = damp(.09, dt); this.ly = lerp(clamp(ty, -1.3, 1.3), this.ly, e); this.lp = lerp(tp, this.lp, e); let H = this.hd; { const h = this.hs || (this.hs = [0, 0, 0]), q = damp(.055, dt); for (let i = 0; i < 3; i++) h[i] = lerp(H ? H[i] : 0, h[i], q); H = Math.abs(h[0]) + Math.abs(h[1]) + Math.abs(h[2]) > .004 ? h : null; } if (Math.abs(this.ly) + Math.abs(this.lp) < .01 && !H) return;
    for (const [j, w] of [[nk, .42], [hd, .58]]) { const v_ = j === hd ? 1 : w, a = (this.ly + (H ? H[1] : 0)) * v_, pch = (-this.lp + (H ? H[0] : 0)) * v_; qrot(T, 0, D, hd*4, 1, 0, 0); const ax = T[0], az = T[2], l = len2(ax, az) || 1; T[0] = 0; T[1] = Math.sin(a / 2); T[2] = 0; T[3] = Math.cos(a / 2); const s = Math.sin(pch / 2); T[4] = ax / l * s; T[5] = 0; T[6] = az / l * s; T[7] = Math.cos(pch / 2); qmul(T, 8, T, 0, T, 4); if (H && H[2]) { qrot(T, 0, D, hd*4, 0, 0, 1); const s2 = Math.sin(-H[2] * v_ / 2); T[4] = T[0] * s2; T[5] = T[1] * s2; T[6] = T[2] * s2; T[7] = Math.cos(H[2] * v_ / 2); qmul(T, 0, T, 4, T, 8); T[8] = T[0]; T[9] = T[1]; T[10] = T[2]; T[11] = T[3]; } T[12] = D[j*4]; T[13] = D[j*4+1]; T[14] = D[j*4+2]; T[15] = D[j*4+3]; qmul(D, j*4, T, 8, T, 12); qnorm(D, j*4); if (j === nk) { const o = b.c.off; qrot(T, 0, D, nk*4, o[hd*3], o[hd*3+1], o[hd*3+2]); P[hd*3] = P[nk*3] + T[0]; P[hd*3+1] = P[nk*3+1] + T[1]; P[hd*3+2] = P[nk*3+2] + T[2]; } }
  }
}
