import {len2,len3} from './skel.js';
import {finishPass,rollPassWrist,settleGrip,recoverGuide} from './pass-motion.js';
import {counterSwing} from './finish-motion.js';
import {softenWrist} from './wrist-control.js';
import {yieldArm,frontBounce} from './court-contact.js';
import {balanceGaze} from './neck.js';
import {shapeHand,accentHands} from './expression-motion.js';
import {unfoldElbow,clearKit,sweepSleeveless,clearWaist} from './body-motion.js';
// 球員演出層：持球／運球的球路、手臂 IK、手指、視線，疊在動作核心之上
import { relaxArms, pumpFromStride, gatherSwat, balanceSwat, overheadPole, gatherGuide, followPalm, contestTarget } from './arm-motion.js';
import {lowerCall,separateCover} from './screen-stance.js';
import {benchPose,signalWrist,signalSpace,meetHands} from './bench-motion.js';
import {guardHand,guideElbow,openArm,easeRoll,paceArm,shoulderRoom,shareRoll,cushionRoll,balanceHinge} from './joint-limits.js';
import { BASKET_X, BOARD_X, BOARD_BOTTOM, BOARD_W, RIM_H, RIM_R, RIM_MID } from "./const.js";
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
const DUNK_LIMIT=[.98,1.02];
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
  padSamples;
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
  take(x, y, z, m, intercepted=false) {
    this.catchDriveT=0;
    this.pushTrail=false;
    // A previous dribble may have pushed the free arm aside. The
    // offset belongs to that bounce, never to the next possession.
    this.freeOffset?.fill(0);
    // 接傳球時先沿用迎球的掌心方向，約六格內再轉到雙手持球姿勢。
    this.receiveT = m === 'hold' && (intercepted || this.mode === 'recv' || Math.min(...this.rw) > .4) ? .20 : 0;
    // The new pass already supplies an absolute ball position. Any
    // offset used to clear the torso belongs to the previous possession.
    // Consume the intercept once. A bent, loaded arm needs time to
    // open the second hand before transitioning to the recorded grip.
    this.heldCatch=!!(this.receiveT && this.body.c.build?.parts);
    this.laneCatch=intercepted;
    this.catchGive=!!(this.receiveT && this.pendingGive);this.pendingGive=false;
    if(this.receiveT || m==='act' && this.an.act?.collect){
      this.bo.fill(0);
      // An offset around the previous shirt or hip must not move a
      // newly secured ball sideways on the first step of a pickup.
      if(!this.receiveT || this.an.receiveDrop<=.045)this.bm=0;
    }
    if(this.receiveT){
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
  // The palm faces local -Y. A bounce skimming the back of a
  // turning wrist has not been gathered, even inside the grip radius.
  facesPass(h,x,y,z){
    qrot(T,0,this.body.D,4*(h?B.RHand:B.LHand),0,-1,0);
    return x*T[0]+y*T[1]+z*T[2]>0;
  }
  inHand(h, o) { const p = this._p || (this._p = new Float32Array(3)); this.palm(h, p); qrot(T, 0, this.body.D, (h ? B.RHand : B.LHand) * 4, 0, -1, 0); let x = T[0] * .55, y = T[1] * .55 - .45, z = T[2] * .55; const l = len3(x, y, z) || 1; o[0] = p[0] + x / l * BR; o[1] = p[1] + y / l * BR; o[2] = p[2] + z / l * BR; return o; }
  // 球還在身上、但某隻手這一格不握了（運球把球拍下去的那隻手、開始運球時的另一隻手）：手本來被球帶離了動作本身的位置，這個差距用零點一秒左右慢慢歸零，手照著動作繼續走，不會一格彈回去
  letGo(h, hl) { const e = this.pe[h], O = this.ro[h], Q = this.rq[h], H = this.hdq[h]; O[0] = e[8]; O[1] = e[9]; O[2] = e[10]; Q[0] = H[0]; Q[1] = H[1]; Q[2] = H[2]; Q[3] = H[3]; this.roh = hl; }
  relFade(dt) { const e = damp(this.roh || .06, dt), P = this.body.P, D = this.body.D, yw = this.an.root.yaw, cs = Math.cos(yw), sn = Math.sin(yw); for (let h = 0; h < 2; h++) { const O = this.ro[h], Q = this.rq[h], turned = Math.abs(Q[3]) < .99995; if (!(O[0] || O[1] || O[2] || turned)) continue; if (this.reach[h] || this.fr_) { O[0] = O[1] = O[2] = 0; Q[0] = Q[1] = Q[2] = 0; Q[3] = 1; continue; }
      const k = h ? B.RHand : B.LHand, w = k * 3, k4 = k * 4, g = 1 - clamp(this.last[h][6]); if (g > .02) { if (O[0] || O[1] || O[2]) this.armIK(h, P[w] + (cs * O[0] + sn * O[2]) * g, P[w+1] + O[1] * g, P[w+2] + (-sn * O[0] + cs * O[2]) * g, 1); if (turned) { qnlerp(T, 0, QID, 0, Q, 0, g); T[4] = D[k4]; T[5] = D[k4+1]; T[6] = D[k4+2]; T[7] = D[k4+3]; qmul(D, k4, T, 0, T, 4); qnorm(D, k4); } }
      O[0] *= e; O[1] *= e; O[2] *= e; if (Math.abs(O[0]) + Math.abs(O[1]) + Math.abs(O[2]) < 2e-3) O[0] = O[1] = O[2] = 0; if (turned) { qnlerp(Q, 0, Q, 0, QID, 0, 1 - e); if (Math.abs(Q[3]) > .9998) { Q[0] = Q[1] = Q[2] = 0; Q[3] = 1; } } } }
  update(dt, finish = false, fresh = this.an.fresh) {
    const stroke=this.an.ov?.stroke || this.an.act?.stroke;
    const rearMotion=this.an.act?.rearHand!=null ? this.an.act : null;
    const through=this.passFinish || this.bl.on && this.bl.m==='path' && (stroke || rearMotion);
    if(through){
      this.passTail=.18;
      this.passClip=through.clip || rearMotion;
    }else if(this.passTail>0){
      // A rear pass can still be blending out after its directed
      // release ends. Only a new action takes the arms away early.
      const a=this.an;
      const busy=this.bl.on || a.act && a.act!==this.passClip || a.ov && a.ov!==this.passClip;
      this.passTail=busy ? 0 : this.passTail-dt;
      if(this.passTail<=0)this.passClip=null;
    }
    const release=(through || this.passTail>0) && !fresh && !finish && dt>0 && dt<=.065 && this.body.c.build?.parts;
    if(release){
      // Cache the pose actually displayed, including any late adjustment
      // made when the pads were still in contact with the ball.
      const prev=this.passArm??=new Float32Array(20),{P,D}=this.body;
      for(let h=0;h<2;h++){
        const s=h?B.RArm:B.LArm,j=10*h;
        this.palm(h,prev,j);
        for(let i=0;i<3;i++)prev[j+3+i]=P[3*s+3+i]-P[3*s+i];
        qinvmul(prev,j+6,D,4*s+4,D,4*s+8);
        if(through?.pushGrip)
          for(let i=0;i<8;i++)through.pushGrip[6+h*8+i]=D[4*s+i];
      }
    }
    const collected=this.bl.on && this.bl.m==='act' && this.an.act?.collect;
    const returning=collected && this.an.act.boardGrip;
    const lift=this.bl.on && this.bl.m==='act' && (this.an.act?.c.n==='pf1' || this.an.act?.c.n==='pf2');
    const ritual=this.bl.on && this.bl.m==='ritual' && dt>0 && this.body.c.build?.parts;
    if(ritual){
      const prev=this.ritualHands??=new Float32Array(9);
      for(let h=0;h<2;h++)this.palm(h,prev,3*h);
      prev[6]=this.bl.x;prev[7]=this.bl.y;prev[8]=this.bl.z;
    }
    if(lift){
      const prev=this.fakeStart??=new Float32Array(9);
      for(let h=0;h<2;h++)this.palm(h,prev,3*h);
      prev[6]=this.bl.x;prev[7]=this.bl.y;prev[8]=this.bl.z;
    }
    if(collected){
      for(let h=0;h<2;h++)this.palm(h,collected,3*h);
      collected[6]=this.bl.x;collected[7]=this.bl.y;collected[8]=this.bl.z;
    }
    const cradle=this.heldCatch && this.bl.on && this.bl.m==='hold';
    if(collected || cradle || ritual || this.an.act?.ftEntry!=null || this.bl.on && this.bl.m==='path' && (this.an.ov?.stroke || this.an.act?.stroke)?.pads){
      // At high refresh a fixed arm step can still be aiming for the
      // guide hand's next pose. Use the two links actually displayed,
      // before the new clip sample and the last contact solve diverge.
      const prev=this.preStep??=new Float32Array(24),P=this.body.P;
      for(let h=0;h<2;h++){
        const s=(h?B.RArm:B.LArm)*3;
        for(let i=0;i<6;i++)prev[12*h+i+(i<3?0:3)]=P[s+i+3]-P[s+i];
      }
    }
    const an = this.an, b = this.body, bl = this.bl, hx = b.P[0], hy = b.P[1], hz = b.P[2]; { const Q = this.hq0 ||= new Float32Array(8);
      if(b.c.build?.parts || this.coach){
        const prior=this.armStart??=new Float32Array(12);
        for(let i=0;i<6;i++){
          prior[i]=b.P[24+i]-b.P[21+i];
          prior[i+6]=b.P[36+i]-b.P[33+i];
        }
      }
      for (let i = 0; i < 4; i++) { Q[i] = b.D[B.LHand * 4 + i]; Q[i + 4] = b.D[B.RHand * 4 + i]; } }   /* 上一格兩隻手掌的方向：動作剛開始的那一格也要從這裡慢慢轉過去 */ an.bq = bl.on && bl.m === 'drib' ? bl : null; an.update(dt); b.rhythm(dt, fresh); for (let h = 0; h < 2; h++) if (!this.reach[h] && this.rw[h] > .02) { const p = this.rp[h]; p[0] += b.P[0] - hx; p[1] += (b.P[1] - hy) * .9; p[2] += b.P[2] - hz; } if (this.seat || this.sl > .002) this.leanOn(dt); this.headLook(dt); if (!window.NOJT) this.neckLimit(); if (b.c.build?.parts) {
      this.steadyGaze(dt,fresh);
      // A rail contact has its own two-arm reach, including scapular lift.
      if (this.rim || finish) {
        this.shoulders=null;
        if(this.rim?.two)this.squareFinish(this.rim.square ?? 1);
      } else this.shoulderRhythm(dt,fresh);
    }
    this.fp[0] = this.fp[1] = null; this.gr ??= [0,0]; this.gr[0] = this.gr[1] = 0; this.poleRaw();
    // The block ends during the animator step. Carry the two hands
    // and the supported ball into the normal hold on this very tick.
    if(returning && !an.act && bl.on && bl.m==='act'){
      this.take(bl.x,bl.y,bl.z,'hold',true);
      if(this.catchHands){
        this.catchHands.set(collected);
        // take() ran after the block clip retired. Its current wrists
        // already belong to the idle pose. Start the grip from the same
        // displayed tick as the two palms and the caught ball.
        this.catchHands.set(this.hq0,9);
      }
    }
    if(an.act?.chase)balanceSwat(this,an.act);
    const w6a = this.last[0][6], w6b = this.last[1][6], w7a = this.last[0][7], w7b = this.last[1][7]; this.last[0][6] = this.last[1][6] = 0; this.last[0][7] = this.last[1][7] = 0; if (this.snapT > 0) this.snapT -= dt; this.gn[0] = this.gn[1] = 0; this.dt_ = dt; this.fr_ = fresh; this.hf[0] = this.hf[1] = 0;
    this.receiveT = !fresh && bl.on && (bl.m === 'hold' || bl.m === 'drib') ? Math.max(0, (this.receiveT || 0) - dt) : 0; if (bl.on) { this.inCarry = true; this.carry(dt); this.inCarry = false;
      if (!fresh && !this.noCS) { for (let h = 0; h < 2; h++) { if ((h ? w6b : w6a) > .5 && this.last[h][6] < .05 && !this.hf[h] && !this.reach[h] && this.rw[h] < .3) { this.letGo(h, .06); } } } } { const g = this.gw, n = this.gn; for (let h = 0; h < 2; h++) g[h] = fresh ? n[h] && 1 : Math.max(n[h], g[h] - dt * 9); } if (!this.noCS) this.relFade(dt); this.reachArms(dt);
    if(this.passFinish)finishPass(this,dt);
    if(this.passFinish || (bl.on && bl.m==='path'))recoverGuide(this);
    if(an.ov?.variant)accentHands(this,an.ov);
    if (this.fold || this.fw > .02) this.foldArms(dt); counterSwing(this,dt); lowerCall(this); this.avoidArms(dt); this.selfClear(dt); if (!this.noPL) this.poleLimit(dt, fresh || !!this.fold || this.fw > .02); this.armClear(dt); if (!window.NOJT) this.armBack();
    pumpFromStride(this);
    if(!globalThis.NORELAX)relaxArms(this,dt);
    // 接球時，先解手掌和球的碰撞再限速，避免最後一次 IK 把手肘甩到另一側。
    if (this.receiveT && !window.NOBC) this.ballClear();
    // On a turn the sleeve sweep can displace a low catch by a ball
    // radius. Follow the displayed hand once the arm clears the kit.
    const lowHold=this.receiveT>0 && bl.on && !bl.fly && bl.m==='hold' && !an.air &&
      !an.act && !this.rim && !finish && !this.fix && an.receiveDrop>.045 && !window.NOBC;
    this.limitArms(dt, fresh);
    if(this.rim)this.rimClear();
    if(this.coach)benchPose(this);
    for(let h=0;h<2;h++){
      const W=this.wl||WL;
      if(this.coach){
        // A sideline signal has no ball or rim load. Move the arm
        // first and keep the palm in the same plane through the cue.
        const active=dt>0 && !fresh && dt<=.08;
        if(active)paceArm(this,h,dt*.58);
        easeRoll(b,h,active?this.hq0:null,dt);
        signalWrist(this,h,basis);
        if(active && this.limitPalmTurn(h,dt,10.4,1)){
          const w=this.benchPose.clap;
          limitWrist(b.D,h,.147+.19*w,.119+.14*w,.095+.06*w);
        }
      }else limitWrist(b.D,h,W[0],W[1]);
    }
    if(this.coach)signalSpace(this);
    if(bl.on && !window.NOBC && !lowHold){
      if(!this.dunkPose?.load)this.ballFollow(dt);
      if(!this.receiveT)this.ballClear();
    }
    for(let h=0;h<2;h++)shapeHand(this,h,dt);
    this.fingers(dt);
    const fake=bl.on && bl.m==='act' && (an.act?.c.n==='pf1' || an.act?.c.n==='pf2');
    if((fake || bl.on && (bl.m==='path' || an.act?.layup) || this.passFinish) && b.c.build?.parts && dt>0)
      settleGrip(this,dt,fake);
    this.handRec(); b.rhythmEnd();
    // A free arm is solved in joint space. Bake the display matrices once
    // after the correction. Ball and rim contacts need the earlier pose.
    const deferSkin=!bl.on && !this.rim && !finish && b.c.build?.parts && dt>0;
    if(!deferSkin)b.skin();
    if(this.coach)meetHands(this);
    if (bl.on && this.fix && this.rim && this.fixU>.32 && !window.NOBC) this.closeDunkGrip();
    if(!this.rim && !finish)this.steadyArms(dt,null,0,deferSkin);
    if(an.act?.layup && an.act.attack && b.c.build?.parts && dt>0 && !an.act.layGrip){
      // The guide hand can lose its IK target while the shooter is
      // turning. Ease the elbow out of that pose before the ball and
      // rim solves, so their own rotations do not feed into the clip.
      const act=an.act,prev=act.gatherHands;
      if(prev && !fresh){
        let moved=false;
        for(let h=0;h<2;h++){
          const p=this._cp??=[0,0,0],j=h*3;
          // The gather begins before a carrying hand is assigned. Keep
          // the unloaded arm damped through that first half-turn too.
          if(bl.on && (act.side===h || act.side==null &&
             len3(prev[j]-bl.x,prev[j+1]-bl.y,prev[j+2]-bl.z)<.27+9*dt))continue;
          this.palm(h,p);
          const delta=len3(p[0]-prev[j],p[1]-prev[j+1],p[2]-prev[j+2]);
          if(delta>10.4*dt && this.easePalm(h,prev,10.4*dt,j,true))moved=true;
        }
        if(moved)b.skin();
      }
      const q=act.gatherHands??=new Float32Array(6);
      this.palm(0,q);this.palm(1,q,3);
    }
    const roll=an.act?.layRoll;
    if(roll && !bl.on){
      // Let the unloaded arm complete the same sweep. Dropping the
      // entire correction on the release tick snaps the elbow back.
      roll.t+=dt;
      const w=smooth(an.act.closeSide ? .195 : .16,0,roll.t);
      if(w){
        this.turnArm(roll.h,roll.x*w,roll.y*w,roll.z*w);
        b.skin();
      }else an.act.layRoll=null;
    }
    if(!bl.on && an.act?.layGrip && !fresh && dt>0){
      // Continue the displayed pose, after the rim sweep, into the
      // follow-through. A guide hand can be just as far from the
      // original clip as the shooting hand when the ball comes free.
      const grip=an.act.layGrip;
      // Uncurl from the carried pose as the ball leaves the pads.
      // A sudden reach for the source clip can overtake the first
      // few centimetres of a soft scoop and knock the wrist aside.
      const elapsed=an.act.followTime??0;
      const step=dt*lerp(4.1,10.4,smooth(0,.061,elapsed+dt*.5));
      an.act.followTime=elapsed+dt;
      let moved=false;
      for(let j=0;j<6;j+=3){
        if(this.limitPalmTurn(j/3,dt,21,1)){
          limitWrist(b.D,j/3,WL[0],WL[1]);
          moved=true;
        }
        if(this.easePalm(j/3,grip,step,j,true))moved=true;
      }
      if(moved)b.skin();
      this.palm(0,grip);this.palm(1,grip,3);
    }
    if (bl.on && bl.fly && bl.m==='drib' && b.c.build?.parts && !window.NOBC)this.clearDribble();
    if(bl.on && !bl.fly && !this.fix && !this.rim && !window.NOBC){
      const rear=an.act?.rearHand,stroke=an.ov?.stroke || an.act?.stroke;
      if(bl.m==='path' && (rear!=null || stroke)){
        const u=rear!=null ? (an.f-an.act.from)/12 : stroke.u;
        if(rear!=null || stroke.shovel)this.closePass(rear??stroke.hand,smooth(0,.22,u),stroke);
        else if(u>.39)this.closePass(stroke.hand,smooth(.39,.83,u),stroke);
      }
      // The first pump sample inherits both hands from the shot
      // preparation, even when the clip starts with the ball higher.
      if(lift && fake && !fresh && dt>0 && b.c.build?.parts){
        const prev=this.fakeStart;
        const x=bl.x-prev[6],y=bl.y-prev[7],z=bl.z-prev[8],m=len3(x,y,z);
        if(m>6.4*dt){
          const k=6.4*dt/m;
          bl.x=prev[6]+x*k;bl.y=prev[7]+y*k;bl.z=prev[8]+z*k;
        }
        let adjusted=false;
        for(let h=0;h<2;h++){
          if(this.limitPalmTurn(h,dt,18,1)){
            limitWrist(b.D,h,WL[0],WL[1]);
            adjusted=true;
          }
          if(this.easePalm(h,prev,7.4*dt,h*3,true))adjusted=true;
        }
        if(adjusted)b.skin();
      }
      const grip=collected || bl.m==='path' && (stroke?.pads || stroke?.clip.returnGrip);
      if(grip && !this.fr_ && dt>0){
        // Let the guide hand close over a few ticks, both when
        // gathering a loose ball and when passing off the dribble.
        for(let h=0;h<2;h++){
          this.limitPalmTurn(h,dt,19,1);
          this.easePalm(h,grip,7.8*dt,3*h);
          this.followElbow(h,dt,.85);
          this.limitPalmTurn(h,dt,21,1);
          limitWrist(b.D,h,WL[0],WL[1]);
          this.easeCatchArm(h,dt);
        }
        b.skin();
      }
      // Do this before the final ball solve so the leather can still
      // seat on the pads. Keep the wrists in their own forearm frame.
      if(release && (rear!=null || stroke && !stroke.pads) && bl.m==='path'){
        let changed=false;
        for(let h=0;h<2;h++){
          const i=(h?B.RHand:B.LHand)*4;
          if(!this.limitPalmTurn(h,dt,18,1))continue;
          limitWrist(b.D,h,WL[0],WL[1]);
          if(this.palmHistory)for(let j=0;j<4;j++)this.palmHistory[4*h+j]=b.D[i+j];
          changed=true;
        }
        if(changed)b.skin();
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
          if(an.act.ftEntry!=null){
            // The player may interrupt a rehearsal while one wrist
            // is still turning. Keep the elbow and palm moving together.
            for(let h=0;h<2;h++)this.easeCatchArm(h,dt,an.act.ftEntry>0);
          }
          const hand=an.act.mir?0:1,left=an.act.ev.rel-an.f;
          this.closePass(hand,1);
          if(left>3.4){
            // The sleeve sweep can carry a low guide hand onto the far
            // side of the thigh. Return it to its own quadrant instead
            // of chasing the ball from the back of the jersey.
            const guide=hand^1,side=this._cp;
            this.palm(guide,side);
            const d=len3(bl.x-side[0],bl.y-side[1],bl.z-side[2]);
            const w=smooth(3.4,5.6,left);
            if(d>.165){
              this.shotGrip(guide,smooth(.165,.32,d)*w,an.act,false);
              limitWrist(b.D,guide,WL[0],WL[1]);
              b.skin();
            }
            this.closePass(guide,w);
          }
        }
        this.contactBall();
        // Leave the launch point from contactBall intact. Correcting
        // opposing fingers before that solve could change the bounce
        // and put the ball behind the receiving arms on a turn.
        if(bl.m==='path' && stroke && !stroke.shovel && !stroke.clip.wingStep && !stroke.pads && dt>0 && b.c.build?.parts){
          // The hands can cross the ball earlier while lifting it
          // overhead. A one-hand wind-up only needs the throwing side.
          const last=stroke.clip.inboundGrip || stroke.clip.returnGrip || stroke.pushGrip;
          if(last){
            this.seatPass(bl,dt,stroke.pushGrip?'push':'pump',-1,stroke.clip.inboundGrip || stroke.pushGrip);
            if(release && stroke.pushGrip){
              // While loaded, keep both palms on the leather as
              // the elbows unfold. Flex the wrists within their stops.
              for(let h=0;h<2;h++){
                const k=(h?B.RHand:B.LHand)*4;
                const x=b.D[k],y=b.D[k+1],z=b.D[k+2],w=b.D[k+3];
                this.easePush(h,dt,stroke.pushGrip,20);
                b.D[k]=x;b.D[k+1]=y;b.D[k+2]=z;b.D[k+3]=w;
                this.limitPalmTurn(h,dt,18,1);
                limitWrist(b.D,h,WL[0],WL[1]);
              }
              b.skin();
              this.seatPass(bl,dt*.23,'pump');
            }
            // Let a trailing elbow give without steering the ball.
            // During a running push, reserve some of the turn for
            // the ongoing swing instead of using it all for contact.
            const p=this.contactProbe;
            const adjust=stroke.pushGrip ? dt*.63 : dt;
            const left=this.clearLayupHand(0,p,bl,null,adjust),right=this.clearLayupHand(1,p,bl,null,adjust);
            if(left || right)b.skin();
            for(let h=0;h<2;h++)this.palm(h,last,h*3);
          }
          else if(stroke.u>((stroke.high || stroke.one)?.06:.24) && (!stroke.one || stroke.u<.68))
            this.seatPass(bl,dt,'brush',stroke.hand);
        }
        if(fake && dt>0 && b.c.build?.parts){
          this.seatPass(bl,dt,'pump');
          const p=this.contactProbe;
          const left=this.clearLayupHand(0,p,bl,null,dt),right=this.clearLayupHand(1,p,bl,null,dt);
          if(left || right)b.skin();
        }
        if(ft)this.freeThrowContact(an.act,dt);
        if(ritual)this.ritualContact(dt);
        // Landing can retire the block clip inside this update.
        if(holding || collected && an.act?.boardGrip && dt>0){
          if(returning && an.act?.boardGrip && !fresh){
            // When the support changes sides on the way down, the
            // old elbow is still moving round the ball. Limit both
            // links from their displayed angles before the final
            // pad check, including corrections made by contactBall.
            let turn=false;
            for(let h=0;h<2;h++){
              if(paceArm(this,h,dt*1.47)){
                limitWrist(b.D,h,WL[0],WL[1]);
                turn=true;
              }
            }
            if(turn)b.skin();
          }
          this.clearCatch(bl,dt);
        }
        if(dt>0 && bl.m==='path' && stroke?.pickup>=0){
          if(stroke.one && !stroke.switched && stroke.pickup!==stroke.hand && stroke.u>.30){
            // Let the old hand guide the ball until the throwing palm
            // can take pressure on it. A fixed switch time snaps the
            // arriving wrist across the body on a long stride.
            const d=this.handContact(stroke.hand,this._cp);
            stroke.switched=d<BR+Math.min(.022,2*dt) ||
              d<BR+3.6*dt && d+.02<this.handContact(stroke.pickup,this._cp);
          }
          let carrying=stroke.switched ? stroke.hand : stroke.pickup;
          if(stroke.kind==='oop'){
            // The rising ball can roll off the dribbling hand before
            // both arms are up. Let the other elbow drive only once
            // its pads have taken the load. Keep a margin at the seam
            // so the arms cannot trade control on tiny finger changes.
            const p=this._cp,d=this.handContact(carrying,p);
            if(d>BR+.016 && this.handContact(carrying^1,p)<Math.min(d-.012,BR+.04))carrying^=1;
          }
          this.trackPass(carrying,null,stroke.pads);
          stroke.pads[6]=bl.x;stroke.pads[7]=bl.y;stroke.pads[8]=bl.z;
          for(let j=0;j<2;j++){
            this.palm(j,stroke.pads,3*j);
            if(this.palmHistory)for(let k=0;k<4;k++)
              this.palmHistory[j*4+k]=b.D[(j?B.RHand:B.LHand)*4+k];
          }
        }else if(dt>0 && bl.m==='path' && (rear!=null || stroke?.shovel || stroke?.clip.wingStep)){
          this.trackPass(rear??stroke.hand,rear!=null?an.act:stroke.shovel?stroke.clip:null);
        }
      }
    }
    if(bl.on && an.act?.layup && an.act.attack && !an.act.scoop && dt>0 &&
       bl.y<b.P[1]+.88*this.k && b.c.build?.parts){
      const hand=an.act.loadHand ?? an.act.side;
      if(hand!=null && this.liftGuide(hand^1,an.act))b.skin();
    }
    if(bl.on && an.act?.layup && an.act.attack && (an.act.layGrip || an.act.scoopGrip)){
      // A double clutch can switch to a procedural scoop mid-gather.
      // Store the handoff before the rail offsets, which also run
      // after release. Feeding an offset back in doubles the bend.
      const last=an.act.layGrip??=new Float32Array(9);
      this.palm(0,last);this.palm(1,last,3);
      last[6]=bl.x;last[7]=bl.y;last[8]=bl.z;
    }
    if(an.act?.attack && an.act.layup && b.c.build?.parts && an.f>an.act.ev.rel-9)
      this.clearFinish(an.act,dt);
    if(this.heldCatch && (!bl.on || bl.m!=='hold' || an.act || fresh))this.heldCatch=false;
    if(this.pushTrail && (!bl.on || bl.m!=='drib' || !bl.fly || bl.up || fresh))this.pushTrail=false;
    if((this.catchDriveT>0 || this.pushTrail) && bl.on && this.sid==='d' || this.heldCatch && !this.receiveT){
      // Keep only the displayed grip, including the pad solve. During
      // flight the basketball follows its own clock, never this history.
      for(let h=0;h<2;h++){
        this.palm(h,this.catchHands,h*3);
        const i=(h?B.RHand:B.LHand)*4;
        if(this.palmHistory)for(let k=0;k<4;k++)this.palmHistory[h*4+k]=b.D[i+k];
      }
      this.catchHands[6]=bl.x;this.catchHands[7]=bl.y;this.catchHands[8]=bl.z;
      this.catchDriveT=Math.max(0,this.catchDriveT-dt);
    }
    if(release && !this.rim && !this.fix && !an.fall && !an.fresh){
      let moved=false;
      for(let h=0;h<2;h++){
        if(this.reach[h] || this.hook?.[h])continue;
        if(bl.on && !(stroke?.one && h!==stroke.hand && (stroke.grips[h].w<.01 ||
          !stroke.pads && stroke.grips[h].w<.98)))continue;
        this.carryPassArm(h,dt);
        moved=true;
      }
      if(moved)b.skin();
    }
    if(bl.on && bl.m==='path' && stroke && !fresh){
      // Changing from two hands to one can leave the ball inside the
      // palm for a single tick. Set it back on the skin.
      const h=stroke.hand>=0 ? stroke.hand : bl.h>=0 ? bl.h : -1;
      if(h>=0){
        const p=this._cp??=new Float32Array(3),d=this.handContact(h,p);
        if(d>.02 && d<BR-.012){
          const k=(BR-d)/d;
          bl.x+=p[0]*k;bl.y+=p[1]*k;bl.z+=p[2]*k;
        }
      }
    }
    // Where the ball ended up beside the chest, for the next tick.
    if(bl.on){
      const q=this.ballSeen ||= [0,0,0],P=b.P;
      // The gather runs in the original clip space. Feeding the rim
      // clearance back into it makes the hand climb without the ball.
      const source=an.act?.layRoll?.source || bl;
      q[0]=source.x-P[9];q[1]=source.y-P[10];q[2]=source.z-P[11];this.ballKnown=!fresh;
    }else this.ballKnown=false;
  }
  // 單手和雙手分開解算。手腕始終從外側接近，手指先過框再內收。
  // 位置、掌向與指節都在同一個會繞籃板鉸鏈轉動的座標系裡。
  // While the arm is circling the shoulder the generic spring lags
  // behind the ball. Seat the pads on their own side after the spring,
  // sharing the turn between forearm, elbow, and wrist.
  carryIntoRim(d,palms,dt){
    const {body,bl}=this,{D,P}=body;
    const phase=this.fixU,wind=1-smooth(.16,.48,phase);
    if(!wind)return;
    const g=d.load,q=this._cp??=new Float32Array(3);
    const cs=Math.cos(this.an.root.yaw),sn=Math.sin(this.an.root.yaw);
    // Keep room between the leather and the wrist in the backswing.
    // Share the roll with the elbow before the striking hand turns over.
    const high=smooth(-.16,.33,bl.y-(P[22]+P[34])*.5);
    const limits=g.limits??=[.98,1.02];
    limits[1]=1.02-(.20+.205*high)*g.plant*wind;
    for(let h=0;h<2;h++){
      const arm=g.arms[h],{nx,ny,nz,offset}=arm;
      const w=arm.w*wind,sg=h?-1:1,i=h?39:27,j=h?52:36;
      if(w>.001){
        const sky=smooth(-.16,.23,bl.y-P[i-5]);
        const up=sky*1.15-.22,front=1-.86*sky;
        const pole=this.pole=arm.pole??=new Float32Array(3);
        const flare=sg*(.69+.12*sky),slide=lerp(-.25,.79,sky);
        pole[0]=cs*flare+sn*slide;pole[1]=-.9+.73*sky;pole[2]=cs*slide-sn*flare;
        this.rimBasis=1;
        const px=P[i],py=P[i+1],pz=P[i+2];
        for(let n=0;n<3;n++){
          if(n===0){
            const x=sn*front-.18*cs*sg,z=cs*front+.18*sn*sg;
            const m=x*nx+up*ny+z*nz,l=len3(x-m*nx,up-m*ny,z-m*nz)||1;
            basis(H2,0,sg,(x-m*nx)/l,(up-m*ny)/l,(z-m*nz)/l,nx,ny,nz);
            qnlerp(D,j,D,j,H2,0,w);
          }
          followPalm(D,h,palms,dt*.78,true,limits);
          this.palm(h,q);
          qrot(T,0,D,j,0,1,0);
          const m=.135;
          const tx=P[i]+bl.x+T[0]*m-q[0],ty=P[i+1]+bl.y+T[1]*m-q[1],tz=P[i+2]+bl.z+T[2]*m-q[2];
          this.armIK(h,lerp(px,tx,w),lerp(py,ty,w),lerp(pz,tz,w),1,1,.985);
          this.paceElbow(h,offset);
          limitWrist(D,h,.98,limits[1]);
        }
        this.pole=null;this.rimBasis=null;
      }
      if(w<.999 || !arm.seated || h===g.near && g.plant<.78){
        const x=P[i-6]+offset[0],y=P[i-5]+offset[1],z=P[i-4]+offset[2];
        const dx=P[i]-x,dy=P[i+1]-y,dz=P[i+2]-z;
        // As the guide joins an accelerating gather, release its
        // speed limit continuously. One last catch-up tick is visible
        // on a high-refresh display, especially on two-hand swings.
        const speed=arm.seated?6+6*smooth(.09,.4,phase):7.8;
        const room=speed+(d.two?8:4)*smooth(.58,.99,w);
        const ratio=(h===g.near?lerp(3.2,room,smooth(.04,.78,g.plant)):room)*dt/(len3(dx,dy,dz)||1);
        if(ratio<1)this.armIK(h,x+ratio*dx,y+ratio*dy,z+ratio*dz,1,0);
        this.paceElbow(h,offset);
        followPalm(D,h,palms,dt*.8,true,limits);
        limitWrist(D,h,.98,limits[1]);
      }
      // Carry pronation with the arm as the hand leaves the dribble.
      // The pole for the backswing must not set a new forearm roll
      // in one frame with the wrist still planted on the ball.
      if(g.plant<1){
        const m=j-4;
        qbetween(T,0,offset[0]-offset[3],offset[1]-offset[4],offset[2]-offset[5],
          P[i]-P[i-3],P[i+1]-P[i-2],P[i+2]-P[i-1]);
        qmul(T,4,T,0,arm.fore,0);
        const dot=Math.abs(T[4]*D[m]+T[5]*D[m+1]+T[6]*D[m+2]+T[7]*D[m+3]);
        const rate=7.5*dt;
        if(dot<Math.cos(rate)){
          qnlerp(D,m,T,4,D,m,lerp(rate/Math.acos(dot),1,smooth(.52,1,g.plant)));
          // A low lift starts with a flexed wrist. Limit the bend
          // relative to the turning forearm as well as in world space.
          if(h===g.near){
            qinvmul(T,0,arm.fore,0,arm.fore,4);
            qmul(T,4,D,m,T,0);
            const w=Math.abs(T[4]*D[j]+T[5]*D[j+1]+T[6]*D[j+2]+T[7]*D[j+3]);
            if(w<Math.cos(8*dt))
              qnlerp(D,j,T,4,D,j,lerp(8*dt/Math.acos(w),1,smooth(.32,.96,g.plant)));
          }
          this.limitPalmTurn(h,dt,18,1);
          limitWrist(D,h,.98,limits[1]);
        }
      }
    }
    // Skin once for the pair. A hand that has cleared the leather does
    // not need to sample the moving surface again on this tick.
    body.skin();
    for(let pass=0,active=3;pass<6 && active;pass++){
      for(let h=0;h<2;h++){
        if(!(active & (1<<h)))continue;
        const arm=g.arms[h],i=h?39:27,dist=this.handContact(h,q);
        const gap=dist-BR-.0006;
        if(gap<.025 && arm.w>.56)arm.seated=true;
        // At 30 Hz the opening guide can cross the centre of the
        // ball between samples on a reverse. Its nearest-pad normal
        // then points in an arbitrary direction. Use the rotating
        // grip plane to bring the hand back out on its own side.
        if(dist<.018){
          const r=BR+.0006;
          this.armIK(h,P[i]+q[0]+arm.nx*r,P[i+1]+q[1]+arm.ny*r,P[i+2]+q[2]+arm.nz*r,1,0);
          this.paceElbow(h,arm.offset);
          limitWrist(D,h,.98,limits[1]);
          continue;
        }
        if(Math.abs(gap)<.0005 || (gap>0 && (arm.w<.99 || !arm.seated || gap>.15))){
          active&=~(1<<h);continue;
        }
        const k=gap/dist;
        // A shift between fingertips can change the nearest point.
        // Use extra passes only to clear remaining penetration.
        if(pass>=4 && gap>=-.001){active&=~(1<<h);continue}
        if(pass>=3 && gap<-.001){
          // At full extension a fingertip can press into the ball while
          // the pole is still turning. Rotate the entire reach together.
          const x=bl.x-P[i-6],y=bl.y-P[i-5],z=bl.z-P[i-4];
          const ax=y*q[2]-z*q[1],ay=z*q[0]-x*q[2],az=x*q[1]-y*q[0];
          const l=len3(ax,ay,az);
          if(l>.007){
            const a=Math.max(-.045,gap*dist/l)/l;
            this.turnArm(h,ax*a,ay*a,az*a);
            continue;
          }
        }
        this.armIK(h,P[i]+q[0]*k,P[i+1]+q[1]*k,P[i+2]+q[2]*k,1,0);
        this.paceElbow(h,arm.offset);
        limitWrist(D,h,.98,limits[1]);
      }
      if(active)body.skin();
    }
    for(let h=0;h<2;h++){
      const {offset,fore}=g.arms[h],i=h?39:27;
      if(g.plant<1){
        // Surface seating swivels the elbow a second time. Remove the
        // residual twist about the forearm only. This leaves both
        // endpoints, the palm and the fingertip contact undisturbed.
        const j=h?48:32;
        qmulinv(T,0,D,j+4,fore,4);
        qmul(T,4,T,0,fore,0);
        qinvmul(T,8,D,j,T,4);
        const spin=Math.atan2(T[8]*(T[11]<0?-1:1),Math.abs(T[11]));
        if(Math.abs(spin)>6*dt){
          const da=(spin-clamp(spin,-6*dt,6*dt))*(1-smooth(.65,1,g.plant));
          qaxis(T,0,1,0,0,2*da);
          qmul(D,j,D,j,T,0);
        }
        for(let k=0;k<8;k++)fore[k]=D[j+k];
      }
      for(let n=0;n<3;n++){
        offset[n]=P[i+n]-P[i-6+n];
        offset[n+3]=P[i-3+n]-P[i-6+n];
      }
    }
  }
  // The palm hooks a fixed tube while the torso swings below it.
  // Turn the elbow about shoulder -> wrist first. This changes neither
  // bone length nor grip location. Leave the wrist some lateral travel.
  hookElbow(h,w){
    const {D,P}=this.body,hand=h?B.RHand:B.LHand,j=hand*3;
    qrot(T,0,D,hand*4,0,0,1);
    const tx=T[0],ty=T[1],tz=T[2];
    const fx=P[j]-P[j-3],fy=P[j+1]-P[j-2],fz=P[j+2]-P[j-1];
    const v=tx*fx+ty*fy+tz*fz;
    const limit=.29*this.aB;
    if(Math.abs(v)<=limit)return;
    let x=P[j]-P[j-6],y=P[j+1]-P[j-5],z=P[j+2]-P[j-4];
    const l=len3(x,y,z);
    if(l<.05)return;
    x/=l;y/=l;z/=l;
    // Solve projection of the forearm on the palm tangent. Fade
    // through the singularity at a straight elbow instead of flipping.
    const slope=tx*(y*fz-z*fy)+ty*(z*fx-x*fz)+tz*(x*fy-y*fx);
    // With the elbow loaded, the first-order estimate can stop well
    // before the fingers clear the inside of the tube. Rotate on the
    // same cone again, using the exact projected length at each step.
    const axis=(x*tx+y*ty+z*tz)*(x*fx+y*fy+z*fz);
    const target=Math.sign(v)*limit;
    let turn=0;
    for(let j=0;j<3;j++){
      const c=Math.cos(turn),s=Math.sin(turn);
      const gap=axis+(v-axis)*c+slope*s-target;
      const m=slope*c-(v-axis)*s;
      turn=clamp(turn-gap*m/(m*m+.0012),-.84,.84);
    }
    this.swivel(h,w*turn,x,y,z);
  }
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
    const back=d.rev?-1:1;
    if(d.two || d.rev){
      if(held){
        const M=body.sk.data, i=B.UpperChest*16;
        const facing=Math.atan2(-back*M[i+10],-back*M[i+8]);
        const span=d.rev?.37:.89;
        d.gripTurn=clamp(wrap(facing-dir),-span,span)*smooth(.09,.58,this.fixU);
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
      if(d.load){
        const lift=held?smooth(.04,.47,phase):1-smooth(.005,.11,t);
        if(lift)this.liftShoulder(h,(d.two?.78:1)*lift);
      }else if (wind) this.liftShoulder(h,(d.two?.49:.83)*wind);
      // 手掌沿球面滾向頂端，再壓向鐵圈。放球那一格保留手腕高度。
      const roll=smooth(.68,.97,phase);
      const rPitch=lerp(.52,.69,carry)-.30*wind+.105*smooth(.28,.71,phase)*(1-carry)+.11*roll;
      const rDrop=(h?.083:.070)-(d.two?.026:0)*wind-(d.two?.021:.049)*roll-(d.load?.062:0)*roll;
      // A short strike lands above the near edge. Roll around its side
      // so the inside of the forearm stays behind the contact pad.
      const around=d.load && d.mk===false ? .43*roll : 0;
      const a=dir+back*sg*(d.two?.99:.39+around), r=lerp(h?.222:.212,.254,carry)-.035*wind+(d.two?.008:0)*(held?smooth(.78,.97,this.fixU):1);
      const ball=held?bl:d.gripBall;
      const sx=ball.x+r*Math.cos(a), sy=ball.y-rDrop, sz=ball.z+r*Math.sin(a);
      // 兩手共用鏡射的掌面和指節，承重時掌根與框管保持相同距離。
      const b=held?a:Math.atan2(d.g[1],d.g[0])+back*sg*(d.two?.81:.19);
      const rx=Math.cos(b), rz=Math.sin(b);
      const radius=RIM_MID+.059+.109*clear;
      const dx=d.rim.x+radius*rx-hinge, dy=-.106+.019*clear-.285*drop;
      // Follow the outside of the ring, including oblique and reverse finishes.
      // A chord between two safe wrist positions can still cut the steel.
      const polar=Math.atan2(sz,sx-d.rim.x);
      const tangent=polar+wrap(b-polar)*take;
      const arc=.055*4*take*(1-take);
      const sweep=lerp(len2(sx-d.rim.x,sz),radius,take)+arc;
      let x=d.rim.x+Math.cos(tangent)*sweep+take*((c-1)*dx-n*dy);
      let y=lerp(sy,RIM_H+n*dx+c*dy,take);
      let z=Math.sin(tangent)*sweep;
      const angle=a+wrap(b-a)*take;
      const angleX=Math.cos(angle), angleZ=Math.sin(angle);
      const pitch=lerp(rPitch,.23,take)-.27*clear, v=Math.sin(pitch), w=Math.cos(pitch);
      const cc=Math.cos(tilt*take), nn=Math.sin(tilt*take);
      basis(H1,0,sg,-cc*v*angleX-nn*w,cc*w-nn*v*angleX,-v*angleZ,
        cc*w*angleX-nn*v,nn*w*angleX+cc*v,w*angleZ);
      const close=!held && d.load && t<.064 ? 1-smooth(0,.064,t) : 0;
      if(close){
        const arm=d.load.arms[h];
        x=lerp(x,arm.start[0],close);
        y=lerp(y,arm.start[1],close);
        z=lerp(z,arm.start[2],close);
        qnlerp(H1,0,H1,0,arm.q,0,close);
      }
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
      const reserve=held ? ((.037+.005*trail)*(1-drive)+.010+slack+(d.load?-.007:.026)*smooth(.72,.98,phase))*smooth(.01,.175,phase)
        : (.036+slack-.034*close)*(1-smooth(.025,.112,t)) + .059*smooth(.009,.12,u);
      this.armIK(h,x,y,z,weight,weight,.995-reserve);
      if(d.form){
        if(!held && t>.03)this.hookElbow(h,smooth(.03,.155,t)*(1-drop));
        if(this.palmHistory && this.dt_>0 && (held || take<.995 || u>.05))
          followPalm(D,h,this.palmHistory,this.dt_*.78,true,DUNK_LIMIT);
        limitWrist(D,h,1,.99,.38);
      }else if(held || take<.995)limitWrist(D,h,1.27,1.27,.56);
      this.pole=null;this.poleW=undefined;this.rimBasis=null;
      // The tilted ring meets the fingers after the wrist rolls
      // over it. Fit the grip in that final basis, once per tick.
      if(!held && this.hook?.[h] && this.cf[h]>=.3)
        this.curlOnRim(h,this.hook[h],this.dt_);
    }
    body.skin();
    if(held) this.closeDunkGrip();
    if(held && bl.y>RIM_H-.23 || !held && t<.11)this.protectForearms(d,held);
    else if(!held && exit==null)this.protectForearms(d,false,.0109,false,true);
  }
  // The forearm twist bone bulges beyond the elbow/wrist capsule. Measure
  // the skinned surface, then swing the arm from the shoulder. Project the
  // correction onto the ball contact tangent so the fingers can stay put.
  protectForearms(d,held,clearance=.016,unhook=false,hanging=false) {
    const {body,S,bl}=this,{P}=body,M=body.sk.data;
    const {position,skinIndex,skinWeight}=body.c.geo0.attributes;
    const pos=position.array, joints=skinIndex.array, weights=skinWeight.array;
    const rx=d.rim.x, tilt=Math.sign(rx)*(d.tilt||0), c=Math.cos(tilt), n=Math.sin(tilt);
    const hinge=Math.sign(rx)*(BOARD_X-.02), q=this._cp || (this._cp=[0,0,0]);
    // 離球後到手指越過鐵圈前，雙手也有掌根掃過鐵圈的可能。
    const crossing=held ? this.fixU>.59 : hanging || unhook || d.t<.038;
    // On a crowded short gather the grip and forearm can be almost
    // parallel to the contact normal. Allow a few more small turns
    // only while loaded over the tube. Exit on the first clear pose.
    const passes=held && crossing && !d.two ? 18 : crossing || !d.two ? 12 : 4;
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
        if(P[k+7]<RIM_H-(unhook || hanging || held && crossing?.23:.09)) continue;
        let push=0,ax,ay,az;
        const hand=S.hand[h];
        const surface=hanging ? hand.surface : crossing ?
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
          // A hooked fingertip belongs on the *inside* of the rail.
          // Lift a joint that touches its crown. Do not straighten
          // all the fingers by projecting the whole grip to the outside.
          const radial=r-RIM_MID;
          if(hanging && radial*radial+dy*dy>=clearance*clearance)continue;
          const top=hanging && radial<0 && dy>=0;
          const sign=hanging && radial<0 && !top ? -1 : 1;
          const depth=top ? Math.sqrt(clearance*clearance-radial*radial)-dy :
            Math.sqrt(clearance*clearance-dy*dy)-radial*sign;
          if(depth<=push)continue;
          const nx=top?-n:sign*c*dx/r,ny=top?c:sign*n*dx/r,nz=top?0:sign*z/r;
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
  curlOnRim(h,distance,dt){
    const {P,D,c,fp}=this.body,k=h?B.RHand:B.LHand;
    const L=this._lo??=new Float32Array(3);
    conform(this.S,c,h,fp[h],(x,y,z)=>{
      qrot(L,0,D,k*4,x,y,z);
      return distance(P[k*3]+L[0],P[k*3+1]+L[1],P[k*3+2]+L[2])-.002;
    },{lo:-.1,h1:1.5,h2:2,scan:20,nom:null,k:1-damp(.022,dt)});
  }
  // 手指包住球：每一節彎到指腹剛好碰到球面，不插進去也不懸空
  fingers(dt) {
    const { body, bl, S } = this, c = body.c, D = body.D, P = body.P; for (let h = 0; h < 2; h++) {
      const G = this.hook && this.hook[h], hold = bl.on && this.last[h][6] > .5; this.cf[h] = lerp(hold || G ? 1 : 0, this.cf[h], damp(hold || G ? .02 : .05, dt)); if (!hold && !G || this.cf[h] < .3) continue; const k = h ? B.RHand : B.LHand, o = k * 4;
      if(!G && bl.m==='drib' && this.sid==='d' && !this.receiveT && c.build?.parts && h===(bl.fly?bl.to:bl.h)){
        this.dribbleFingers(h,dt);
        continue;
      }
      if(G){
        if(!this.dunkPose?.grip)this.curlOnRim(h,G,dt);
        continue;
      }
      const q = this._bc || (this._bc = new Float32Array(3)), ax = -D[o], ay = -D[o+1], az = -D[o+2], aw = D[o+3], x = bl.x - P[k*3], y = bl.y - P[k*3+1], z = bl.z - P[k*3+2], tx = 2 * (ay*z - az*y), ty = 2 * (az*x - ax*z), tz = 2 * (ax*y - ay*x); q[0] = x + aw*tx + ay*tz - az*ty; q[1] = y + aw*ty + az*tx - ax*tz; q[2] = z + aw*tz + ax*ty - ay*tx; if (len3(q[0], q[1], q[2]) > .3) continue;
      // A finger that reaches past the ball stays open, it never closes into a fist.
      conform(S, c, h, body.fp[h], (x, y, z) => len3(x - q[0], y - q[1], z - q[2]) - BR - .003, {h2:1.4});
      if(this.heldCatch && bl.m==='hold' && !bl.fly && !this.an.act && !this.an.air)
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
  clearBall(x,y,z,dt) {
    const bl=this.bl,o=this.bo,e=dt>0?damp(.06,dt):1;
    const p=this._cp ||= [0,0,0];
    const overKnee=bl.m==='path' && this.an.act?.scoop ||
      this.dunkPose?.load && this.dunkPose.form==='power';
    // On a scoop or a low two-hand gather the knee can rise directly under the ball.
    // Continue over it along the surface normal instead of abruptly
    // switching from a vertical correction to a horizontal one.
    p[0]=x+o[0]*e;p[1]=Math.max(BR,y+(overKnee?o[1]*e:0));p[2]=z+o[2]*e;
    pushOut(this.S,this.body,p,BR+.014+this.bm,BODY_,!overKnee,3);
    o[0]=p[0]-x;o[1]=overKnee?p[1]-y:0;o[2]=p[2]-z;
    bl.x=p[0];bl.y=Math.max(BR,p[1]);bl.z=p[2];
  }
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
    const line=bl.m==='act' && this.an.act?.freeThrow;
    for(let h=0;h<2;h++){
      const v=L[h][6];
      if(v<(line ? .035 : .3))continue;
      this.palm(h,p);
      let x=p[0]-L[h][0],y=p[1]-L[h][1],z=p[2]-L[h][2];
      const off=len3(x,y,z);
      let w=v*v/(.015+off);
      if(line){
        // Contact is rechecked against the displayed pads below.
        // A wrist displaced by the sleeve pass is no longer a valid
        // handle on the ball. Fade the offset before the guide lifts.
        const gain=(1-smooth(.028,.11,off))*smooth(.04,.68,v);
        x*=gain;y*=gain;z*=gain;
      }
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
  padPositions(h,arm=false) {
    const {body,S}=this,sk=body.sk,hand=S.hand[h];
    // A shot can meet the inside of the forearm before it reaches the
    // palm. Only the contesting arm needs the longer contact surface.
    const surface=arm ? (hand.contactHull??=hand.forearm.concat(hand.surface)) : hand.surface;
    const slot=arm?h+2:h;
    // Several constraints probe the same palm at different ball
    // positions. Only transform each vertex once per displayed pose.
    // skin() and replay writes both advance the bone texture version.
    const version=sk.boneTexture?.version;
    const pads=this.padSamples??=[];
    let pad=pads[slot];
    if(!pad || pad.surface!==surface || pad.mesh!==body.c || pad.sk!==sk){
      pad=pads[slot]={surface,mesh:body.c,sk,xyz:new Float64Array(surface.length*3)};
    }
    const xyz=pad.xyz;
    if(version==null || version!==pad.version){
      this.samplePads(surface,xyz);
      pad.version=version;
    }
    return xyz;
  }
  // 手指彎曲後量實際蒙皮的表面，out 是最近的指掌頂點指向球心的向量。
  handContact(h, out, offsets=null, bl=this.bl, arm=false) {
    const xyz=this.padPositions(h,arm);
    let best=Infinity;
    for(let i=0;i<xyz.length;i+=3){
      const x=bl.x-xyz[i],y=bl.y-xyz[i+1],z=bl.z-xyz[i+2];
      if(offsets){offsets[i]=x;offsets[i+1]=y;offsets[i+2]=z}
      const d=x*x+y*y+z*z;
      if(d<best){best=d;out[0]=x;out[1]=y;out[2]=z}
    }
    return Math.sqrt(best);
  }
  samplePads(surface,xyz){
    const body=this.body,M=body.sk.data;
    const { position, skinIndex, skinWeight } = body.c.geo0.attributes;
    const pos = position.array, joints = skinIndex.array, weights = skinWeight.array;
    let count=0;
    for (const i of surface) {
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
      xyz[count++]=x/w;xyz[count++]=y/w;xyz[count++]=z/w;
    }
  }
  // 換手時球可能被夾在兩掌之間，移動球心會讓另一隻手陷進去。
  // 先在手臂座標內反向旋轉球心試算，找到容得下球的方向後才轉動整條手臂。
  clearLayupHand(h,p,bl=this.bl,follow=null,trapDt=0,track=null,dir=null,arm=false,brush=false) {
    const {body}=this, P=body.P, k=(h?B.RArm:B.LArm)*3;
    const x=bl.x-P[k],y=bl.y-P[k+1],z=bl.z-P[k+2],len=len3(x,y,z);
    const wx=bl.x-P[k+6],wy=bl.y-P[k+7],wz=bl.z-P[k+8];
    if(len<.1 || wx*wx+wy*wy+wz*wz>(arm?.55*.55:.36*.36))return false;
    const size=arm?this.padPositions(h,true).length:this.S.hand[h].surface.length*3;
    if(!this.contactOffsets || this.contactOffsets.length<size)this.contactOffsets=new Float32Array(size);
    const points=this.contactOffsets;
    const start=this.handContact(h,p,points,bl,arm);
    if(track && start<track[0]){
      track[0]=start;track[1]=h;track[2]=p[0];track[3]=p[1];track[4]=p[2];
    }
    // Clear the fingertip before the ball travels into its next flight
    // sample. Keep a submillimetre allowance for the flat finger facets.
    // A loaded layup has already been seated along its pad normal.
    // When this normal nearly intersects the shoulder, demanding even
    // a fraction of a millimetre more with a rotation alone can swing
    // the wrist across the ball. Keep an existing tangent contact.
    const shooting=bl===this.bl && this.an.act?.ftEntry!=null;
    if(start>=(trapDt ? BR-(shooting?.004:.009) : BR+.0002))return false;
    if(bl===this.bl && this.an.act?.layup && start>=BR-1e-6)return false;
    // The ball is still loaded on a free throw. Near the top of
    // the lift a tangent pad needs no further shoulder rotation.
    if(shooting && start>=BR-.0012)return false;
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
    // A descending deflection can skim a raised hand before a catch.
    // Let that *unsecured* palm yield past the pocket. Retain the
    // actual grip radius, pad test and arm speed for a subsequent catch.
    let cap=brush ? Infinity : trapDt && bl===this.bl ? BR+.055 : BR+.0499;
    // A caught rebound rolls from the fingertips into the palm. During
    // the first few ticks a straight elbow can hit its stop before the
    // ball changes direction. Let the pads take that load at the same
    // arm speed. The free ball and the intercept radius stay unchanged.
    const board=track && trapDt && bl===this.bl && this.an.act?.boardGrip;
    if(board && board.t>0)cap+=.018*smooth(.085,.028,board.t);
    const nx=p[0],ny=p[1],nz=p[2];
    let px,py,pz;
    if(trapDt){
      this.palm(h,p);
      px=bl.x-p[0];py=bl.y-p[1];pz=bl.z-p[2];
      // The guiding fingertips can touch with their palm outside the
      // pocket. Only a secured opposite palm lets that hand withdraw.
      const offered=this.pendingGive && bl!==this.bl;
      if(offered || px*px+py*py+pz*pz>cap*cap){
        this.palm(h^1,p);
        const limit=offered?.17:cap;
        if((bl.x-p[0])**2+(bl.y-p[1])**2+(bl.z-p[2])**2<=limit*limit)cap=Infinity;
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
    // Close a shallow remaining overlap over the next bend of the
    // elbow. A near-radial shoulder solve must not spin the whole arm
    // to clear the last fraction of a millimetre on a high-rate tick.
    const carry=bl===this.bl && this.an.act?.layup && this.dt_>0;
    // A tucked elbow puts the ball much closer to the shoulder.
    // Match the fingertip travel of a longer lever on deep contact
    // without accelerating the end of an ordinary reach.
    const rate=carry ? 6+clamp(2.2/len,4,8)*smooth(.006,.026,BR-start) : 0;
    const maxAngle=trapDt ? Math.min(brush?.21:.12,6*trapDt) : carry ? Math.min(.40,rate*this.dt_) : .40;
    // 接空拋的扣球手只往球的外側讓位。若逐格選最短路徑，指尖會突然從球的一側跳到另一側。
    const side=h?-1:1;
    const angle0=dir?Math.atan2(side*(dir.z*i-dir.x*kz),side*(dir.z*u-dir.x*w)):0;
    // A glancing lob can reach a finger along the shoulder radius.
    // Before the load, allow the elbow to give up or down through the
    // outer hemisphere instead of swinging the arm across the ball.
    // During the lift, preserve the narrower cradle around the grip.
    const sectors=!dir ? 24 : bl!==this.bl || this.dunkPose?.guiding ? 13 : 5;
    search: for(const step of [.015,.03,.05,.07,.092,.12,.15,.18,.22,.26,.30,.335,.37,.40]){
      const t=Math.min(step,maxAngle);
      const cr=Math.cos(t)-1,sr=len*Math.sin(t);
      for(let sector=0;sector<sectors;sector++){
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
  seatPass(ball,dt,phase='impact',only=-1,prior=null) {
    const held=phase==='hold',roll=phase==='roll',loose=phase==='loose';
    const offer=phase==='offer'||roll||loose,brush=phase==='brush';
    // A loaded shooting hand has no incoming impact to absorb. Leave
    // space for the pad surface between vertices while the elbow rises.
    const push=phase==='push',pump=phase==='pump' || push;
    const line=phase==='freeThrow',giveAtContact=line?.0015:.006;
    const {body}=this,{P,D}=body;
    const p=this.contactProbe??=new Float32Array(3);
    // A brush is still a free ball. Let a low hand yield at its
    // normal rate until the palm actually has a grip to cushion.
    const step=Math.min(held?.072:offer?.113:.098,(roll?3.8:held?5.5:!brush && this.an.receiveDrop>.045?6:8.5)*dt);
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
      let maxMove=step;
      // The low push can open beyond one tick's reach in either
      // direction. Count outward travel already made at the wrist
      // as well as inward travel, never two budgets for a new move.
      const unloading=push && start>0 && start<BR-step;
      if(prior && (unloading || start>BR+step && start<=BR+.07)){
        // The authored pivot starts each tick from the clip. Part
        // of this reach was already visible in the previous palm.
        // Carry only that component along the current contact normal.
        const q=this._cp??=[0,0,0],i=h*3;
        this.palm(h,q);
        const along=((prior[i]-q[0])*p[0]+(prior[i+1]-q[1])*p[1]+(prior[i+2]-q[2])*p[2])/start;
        maxMove+=clamp(unloading?-along:along,0,(unloading?.091:.072)-step);
      }
      if(!offer && start>=BR-giveAtContact && (brush || !close))continue;
      // A lead hand can still be opening towards a hard pass. Only
      // try to close a gap that fits the actual movement budget.
      // Keep both palms on the pump fake even when a single tick
      // of the clip opens them wider than seven centimetres.
      const fake=pump && this.bl.m==='act';
      if(start>BR+(offer?maxMove+.003:fake?Math.max(.07,maxMove):.07))continue;
      let nx=p[0],ny=p[1],nz=p[2];
      if(close && !pump && this.handContact(h^1,p,null,ball)<=start)continue;
      this.palm(h,p);
      const a=ball.x-p[0],b=ball.y-p[1],c=ball.z-p[2],r=len3(a,b,c);
      // A glancing wrist may yield freely. Only accept a new grip
      // inside the same 170 mm radius as the continuous palm sweep.
      const give=held?smooth(1/30,1/60,dt):0;
      // A turning inbounder can drive the guide fingers deep into the
      // leather on the last push. Allow the guide to spend the same
      // bounded elbow travel as the hand solver when opening that grip.
      const giveRoom=pump && this.bl.m==='path' && start<BR-.06 ? Math.max(.08,maxMove) : .08;
      // At full elbow flexion the palm can start *inside* the
      // sphere. A grip measured from there must still allow the
      // fingers to return to the skin, within the same motion limit.
      const giveCap=brush && ball===this.bl && this.an.act?.closeSide ? Math.max(.175,r+giveRoom) : r+giveRoom;
      const cap=brush || pump?giveCap:offer?.164:held?Math.max(.174,r+.017*give):r>.17001?r+.022:.1699;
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
        if(held && this.catchHands || prior && maxMove>step){
          const last=prior || this.catchHands,t=h*3;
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
      if(len3(x,y,z)<.001){
        // A falling ball can arrive exactly in the pocket. A zero
        // correction here means contact, provided BOTH the skin and
        // the palm are already in range. Never let a grazing tip win.
        if(offer && r<=limit && Math.abs(start-BR)<=.002){
          if(!roll)this.pendingGive=true;
          return true;
        }
        continue;
      }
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
      if((pump || brush || loose) && !far){
        // On a low scoop the elbow folds as the wrist turns over.
        // Recheck the rotated pads within the same wrist travel limit.
        const turns=brush && ball===this.bl && this.an.act?.layup ? 7 : 3;
        for(let n=0;n<turns && (gap<-.006 || gap>.004);n++){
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
      if(far || (offer ? Math.abs(gap)>(loose?.008:.012) : Math.abs(gap)>=Math.abs(start-BR) || gap>.004 && !close)){
        for(let j=0;j<6;j++)P[k+3+j]=saved[j];
        for(let j=0;j<12;j++)D[4*s+j]=saved[j+6];
        body.skin();
      }else if(offer){
        // The final wrist stop can leave a visible sliver of daylight.
        // Turn the shoulder through the remaining gap without changing
        // the flight or the legal interception radius.
        if(gap>.004){
          const d=this.handContact(h,p,null,ball);
          if(this.cupCatch(h,ball,dt,d,p[0],p[1],p[2],.16999))body.skin();
        }
        if(!roll)this.pendingGive=true;
        return true;
      }
    }
  }
  // The lead turns towards the line while blending the catch
  // into a carry. Let the elbows give, then ease a pad caught
  // inside the ball after the wrist stop. Keep the other arm
  // supporting the same centre throughout the turn.
  carryReturn(dt){
    const q=this.bl;
    this.seatPass(q,dt,'pump');
    const p=this.contactProbe;
    const left=this.clearLayupHand(0,p,q,null,dt);
    const right=this.clearLayupHand(1,p,q,null,dt);
    if(left || right)this.body.skin();
    for(let h=0;h<2;h++){
      if(this.handContact(h,p,null,q)>=BR-.009)continue;
      this.seatPass(q,dt*.68,'brush',h);
      // Recompute the normal on the skinned hand. On a short step
      // the first correction can expose a second trapped fingertip.
      if(this.handContact(h,p,null,q)<BR-.012)
        this.seatPass(q,dt*.62,'brush',h);
    }
  }
  // A brush does not secure the ball. Slow the wrist from the first
  // touch and preserve the elbow's give across the next clip sample.
  yieldToBall(h,ball,dt,last){
    const p=this.contactProbe??=new Float32Array(3);
    let gap=this.handContact(h,p,null,ball)-BR;
    if(gap>=.012)return;
    if(last && this.easePalm(h,last,(gap<-.012?4:11)*dt,0,true)){
      this.body.skin();
      gap=this.handContact(h,p,null,ball)-BR;
    }
    if(gap<-.012){
      this.seatPass(ball,dt*.8,'brush',h);
      // The last pad correction shares the same travel as the
      // braking elbow. It must not restart the wrist's speed budget.
      if(last && this.easePalm(h,last,11.3*dt,0,true))this.body.skin();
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
    const grip=this.an.act?.boardGrip;
    const hands=grip ? this.an.act.collect : this.catchHands;
    if(ball===this.bl && hands){
      const a=hands,x=ball.x-a[6],y=ball.y-a[7],z=ball.z-a[8];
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
    // As a secured rebound rolls between hands, the next fingertips
    // can meet the leather before their palm reaches the pocket.
    // Reserve a small shoulder turn for that contact instead of
    // accelerating the ball down to the new supporting hand.
    const roll=held && grip && near[0]>BR+.008;
    if(left||right||this.cupCatch(near[1],ball,dt,near[0],near[2],near[3],near[4],
         BR+(roll?.155:held?.055:.05),.04,roll?.024:.048,roll?2.5:4))
      this.body.skin();
    // A tipped ball can load a nearly straight arm before the second
    // hand arrives. At full reach an elbow rotation cannot absorb the
    // last few millimetres. Allow the secured ball to give along the
    // pad normal, within this frame's remaining travel and body space.
    if(held && hands && grip && (near[0]<BR-.004 || near[0]>BR+.008 && near[0]<BR+.05)){
      const h=near[1],d=this.handContact(h,p);
      // During the roll into the chest a fully extended arm can lag
      // behind the ball instead. Only a secured rebound can yield back
      // towards the pad. Check both hands after the wrist adjustment.
      const give=d<BR-.004 ? Math.min(2.45*dt,BR-.002-d) :
        d>BR+.008 && d<BR+.04 ? -Math.min(2.5*dt,d-BR-.003) : 0;
      if(d>0 && give){
        const k=give/d,x=ball.x+p[0]*k,y=ball.y+p[1]*k,z=ball.z+p[2]*k;
        if(len3(x-hands[6],y-hands[7],z-hands[8])<=9*dt &&
           this.handContact(h^1,p)>BR+Math.abs(give) && !depth(this.S,this.body,x,y,z,BR,BODY_)){
          ball.x=x;ball.y=y;ball.z=z;
        }
      }
    }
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
      // The second hand can start a long way outside the pocket.
      // Steering only its palm lets a new elbow plane force a wrist
      // snap when the final angle limit is applied at high refresh.
      // Ease both links until this hand is close enough to support.
      for(let h=0;h<2;h++){
        const j=h*3;
        const gap=len3(previous[j]-previous[6],previous[j+1]-previous[7],previous[j+2]-previous[8]);
        if(!this.armStart || gap<.205 && !this.laneCatch)continue;
        if(paceArm(this,h,dt*(gap<.205?1.27:1))){
          followPalm(D,h,this.hq0,dt*.63,true,W);
          limitWrist(D,h,W[0],W[1]);
          moved=true;
        }
      }
      // As the player straightens, a sleeve sweep can spread both
      // arms in opposite directions. Keep one loaded palm rolling with
      // the ball until the other one has taken the weight.
      if(nearest>BR+.014 && (this.receiveT<=.10 || nearest>BR+.033)){
        const left=len3(previous[0]-previous[6],previous[1]-previous[7],previous[2]-previous[8]);
        const right=len3(previous[3]-previous[6],previous[4]-previous[7],previous[5]-previous[8]);
        const h=left<right?0:1,i=3*h;
        // A defender reaching across the lane often has the ball
        // rolling along the fingers before the palm can close on it.
        if(Math.min(left,right)<(this.laneCatch?.232:.175)){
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
          // The guiding fingertips can already rest on the leather
          // with the heel of that palm still a hand-span away. Carry
          // those fingertips along the ball before the elbow folds.
          if(prior>.10 && prior<BR+.158){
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
        // During the transfer the braking elbow and the carried
        // ball can move in opposite directions for one sample.
        const reach=clamp(.010+16*dt,.070,.115);
        if(d>BR+.008 && d<BR+reach && this.heldCatch){
          // The guide hand can still be out for balance as a high
          // rebound comes down. Keep the loaded elbow with the ball
          // until the other palm can share its weight.
          this.trackPass(d0<d1?0:1,null,previous);
        }else if(d>BR+.006 && d<BR+.035){
          const h=d0<d1?0:1;
          // The support hand can take the load in the same tick that
          // the first palm opens. Spend only the remaining reach on
          // that last roll, otherwise let the ball settle onto the pads.
          const i=h*3,v=this.cupProbe??=new Float32Array(3);
          this.palm(h,v);
          const travel=len3(v[0]-previous[i],v[1]-previous[i+1],v[2]-previous[i+2]);
          const spare=(10.8*dt-travel)/(this.aA+this.aB+.115);
          if(spare>0 && this.cupCatch(h,ball,dt,d,p[0],p[1],p[2],.20,.035,Math.min(.024,spare),2)){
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
      if(this.heldCatch && this.an.receiveDrop>.035)this.rollLowCatch(ball,previous,dt,p);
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
  // A turning wrist can carry the leather onto the very end of the
  // fingers as the knees straighten. Keep the loaded contact in the
  // rotating hand frame while the second palm is still on its way.
  // Only an already held ball can move with the wrist.
  rollLowCatch(ball,last,dt,p){
    // Ease out of the intercept radius over the first 33 ms. At 30 fps
    // there can be a second simulation step before we see the catch.
    // Keep a near grip on that palm; do not rewind to the wrist pose.
    const pocket=lerp(.176,.1698,smooth(.2-1/30,.2-1/60,this.receiveT));
    let near=-1,best=.176;
    for(let h=0;h<2;h++){
      this.palm(h,p);
      const r=len3(p[0]-ball.x,p[1]-ball.y,p[2]-ball.z);
      if(r<=pocket)return;
      if(r<best){near=h;best=r}
    }
    const D=this.body.D,q=this.trapPoint??={};
    for(let h=0;h<2;h++){
      if(near>=0 && h!==near)continue;
      const j=h*3,x=last[6]-last[j],y=last[7]-last[j+1],z=last[8]-last[j+2];
      if(near<0 && x*x+y*y+z*z>.216**2)continue;
      this.palm(h,p);
      const a=p[0],b=p[1],c=p[2];
      if(near>=0){
        // The guide can take over during this step. It must already
        // touch the ball to share the grip, regardless of its old pose.
        const d=this.handContact(h,p,null,ball);
        if(d<BR-.003 || d>BR+.006)continue;
        q.x=ball.x;q.y=ball.y;q.z=ball.z;
      }else{
        qmulinv(T,0,D,4*(h?B.RHand:B.LHand),last,9+4*h);
        qrot(T,4,T,0,x,y,z);
        q.x=a+T[4];q.y=b+T[5];q.z=c+T[6];
      }
      // Follow the wrist only as far as the incoming ball can travel.
      // Constrain the candidate before checking the closing pads. A
      // reject after contact would leave the ball on a fingertip for
      // one frame, followed by a sharp reversal at 144 or 240 Hz.
      for(let n=0;n<6;n++){
        const i=q.x-last[6],j=q.y-last[7],l=q.z-last[8];
        const speed=len3(i,j,l),budget=9.95*dt;
        if(speed>budget){
          const t=budget/speed;
          q.x=last[6]+i*t;q.y=last[7]+j*t;q.z=last[8]+l*t;
        }
        const u=q.x-a,v=q.y-b,w=q.z-c,r=len3(u,v,w)||1;
        // A closing fingertip can occupy the last few millimetres
        // of this arc. Let the ball roll onto its pad instead of
        // abandoning the grip when both projections meet edge on.
        const reach=near>=0?pocket:n<3?.175:.179;
        if(r>reach){
          q.x=a+u*reach/r;q.y=b+v*reach/r;q.z=c+w*reach/r;
        }
        const d=this.handContact(h,p,null,q);
        if(d<.04)break;
        if(d>=BR-.009 && d<=BR+.006){
          if(len3(q.x-last[6],q.y-last[7],q.z-last[8])>10*dt)continue;
          if(
             this.handContact(h^1,p,null,q)>=BR-.006 && !depth(this.S,this.body,q.x,q.y,q.z,BR,BODY_)){
            ball.x=q.x;ball.y=q.y;ball.z=q.z;
            return;
          }
          break;
        }
        const dot=(u*p[0]+v*p[1]+w*p[2])/(r*d);
        const k=(BR-.001-d)/(d*(dot>0 && d<BR?Math.max(.32,1-dot*dot):1));
        q.x+=p[0]*k;q.y+=p[1]*k;q.z+=p[2]*k;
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
    // Before closest approach the ball is still travelling into the
    // hands. Don't reach a whole 23 mm for it on a 4 ms tick.
    if(near[0]>BR+(held ? .065 : closest ? .032 : Math.min(.023,1.8*dt)))return false;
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
  // Height of a descending toss at first contact, against the same
  // skinned finger pads used for catching. The tip uses the right hand.
  tipHeight(ball){
    const xyz=this.padPositions(1);
    let top=-Infinity;
    for(let i=0;i<xyz.length;i+=3){
      const x=ball.x-xyz[i],z=ball.z-xyz[i+2],d=BR*BR-x*x-z*z;
      if(d>0)top=Math.max(top,xyz[i+1]+Math.sqrt(d));
    }
    return top;
  }
  // Let the elbow give beneath the ball. Chasing it with a straight
  // arm after the tap would drive the fingers through the leather.
  followTip(ball,last,dt){
    const body=this.body,P=body.P,k=B.RHand*3;
    let down=0;
    const p=this.contactProbe??=new Float32Array(3);
    for(let i=0;i<5;i++){
      // A finger sweeping out across the equator may be above the
      // ball's lower edge but already clear of the leather. Once the
      // elbow has absorbed the tap, stop at that tangent instead of
      // dragging the finger down through the side of the ball.
      const carry=last-down-2.25*dt;
      if(carry<=.0005 && this.handContact(1,p,null,ball)>=BR-.0005)break;
      const step=Math.min(.32-down,Math.max(this.tipHeight(ball)-ball.y,carry));
      if(step<=.0005)break;
      this.armIK(1,P[k],P[k+1]-step,P[k+2],1,0);
      limitWrist(body.D,1,WL[0],WL[1]);
      body.skin();
      down+=step;
    }
    return down;
  }
  // Flight starts after the actor update. Clear the new ball position on
  // the very first free frame. Carry the correction into the follow-through
  // and let it decay in time, keeping the wrist and elbow angles intact.
  // The ball is already free. Let the throwing elbow give when a
  // cupped hand is still rising behind a soft underhand delivery.
  clearDelivery(ball,dt){
    const f=this.passFinish;
    if(!f || !this.body.c.build?.hands || this.bl.on)return;
    if(f.pushGrip){
      this.seatPass(ball,dt*.7,'brush');
      return;
    }
    if(f.hand<0)return;
    const h=f.hand,pad=f.clip.releaseGrip;
    this.seatPass(ball,dt*.64,'brush',h);
    if(pad)this.palm(h,pad);
  }
  // A defender who has flown past the shooter must lower the arm
  // before the bottom of the glass. Check both hands, including the
  // trailing one on a mirrored block. Leave the feet on their arc.
  clearBlock(act,dt) {
    const c=act.chase,{body}=this,{P,D}=body;
    // A rising shot can cross the reach threshold in a single tick.
    // Ease into the longer follow-through while the arm is still
    // outside the rim. Keep the immediate glass and lip tests below.
    if(c.past)c.leadTime=Math.min(.062,(c.leadTime||0)+dt);
    const missed=c.past?smooth(0,.062,c.leadTime):0;
    if(balanceHinge(this,act))body.skin();
    let changed=false;
    for(let h=0;h<2;h++){
      const j=h?39:27;
      const prev=(h?c.lowerR:c.lowerL)||0;
      const moving=c.swingMask&(1<<h);
      if(!moving && prev<.001 && (P[j+1]<BOARD_BOTTOM-.28 || Math.abs(P[j])<BASKET_X-1 || Math.abs(P[j+2])>1.43)){
        if(h)c.lowerR=0;else c.lowerL=0;
        continue;
      }
      const xyz=this.padPositions(h),v=Math.abs(act.bal?.x??c.x);
      // Lead a fast swat by at least one displayed step. A pad can
      // otherwise travel over the front lip and inside the ring
      // between two individually legal poses at 30 Hz.
      const step=Math.min(.16,(v+1.85)*Math.max(.023,dt));
      const lead=lerp(.46+step,.83,missed);
      const inside=lerp(.276+.56*step,.334,missed);
      let down=0,span=0;
      for(let i=0;i<xyz.length;i+=3){
        const x=Math.abs(xyz[i]),y=xyz[i+1],z=xyz[i+2];
        const dx=xyz[i]-P[j],dy=y-P[j+1],dz=z-P[j+2];
        span=Math.max(span,dx*dx+dy*dy+dz*dz);
        if(y<BOARD_BOTTOM-.055 || Math.abs(z)>1.18)continue;
        const near=smooth(.265+.099*v,.096,BOARD_X-x)*smooth(1.18,.94,Math.abs(z));
        down=Math.max(down,(y-BOARD_BOTTOM+.068)*near);
        const r=len2(x-BASKET_X,z);
        if(r<lead && y>RIM_H-.058)
          down=Math.max(down,(y-RIM_H+.058)*smooth(lead,inside,r));
      }
      // The elbow turning under the glass rolls the fingertips up.
      // Allow for the actual hand span on that swing, even if no
      // fingertip on the incoming pose is inside the ring yet.
      const reach=Math.sqrt(span);
      if(down>.064){
        const x=Math.abs(P[j]+c.fx*down*.21)-BASKET_X,z=P[j+2]+c.fz*down*.21;
        const arc=smooth(.064,.174,down)*smooth(RIM_MID+2*reach,RIM_MID+.6*reach,len2(x,z));
        // Blend into the follow-through. A hard wrist ceiling would
        // flatten the natural arc of the extended hand for several frames.
        const give=arc*.72*clamp(P[j+1]+reach+.017-RIM_H-down,0,.52*reach);
        down+=Math.min(give,Math.max(0,prev+3.2*dt-down));
      }
      // The fingertips rotate upward as the elbow folds. Reserve
      // their actual span before the wrist passes beneath the glass,
      // even if the incoming pose has the fingers pointing sideways.
      const danger=smooth(reach+.23+step,reach+.035,BOARD_X-Math.abs(P[j]))*
        smooth(1.2+reach,.9145+reach,Math.abs(P[j+2]));
      down=Math.max(down,(P[j+1]+reach+.021-BOARD_BOTTOM)*danger);
      // Drop distance varies quadratically as an almost straight arm
      // extends. Retire the offset at a bounded elbow speed too.
      const tail=Math.max(0,Math.sqrt(prev)-3.06*dt);
      down=Math.max(down,prev-3*dt,tail*tail);
      if(h)c.lowerR=down;else c.lowerL=down;
      if(down<.001){
        // On the first clear draw the wrist is back on the original
        // arc, but the elbow may still be returning from its tuck.
        if((moving || prev>=.001) && this.armStart && this.paceElbow(h,this.armStart,6*h,6.7)){
          limitWrist(D,h,WL[0],WL[1]);
          c.swingMask|=1<<h;
          changed=true;
        }else c.swingMask&=~(1<<h);
        continue;
      }
      // The arm can be almost straight above the shoulder here. Its
      // tiny residual elbow bend can point behind the back. As the
      // glass forces the wrist lower, guide the hinge outside the
      // shoulder instead of magnifying that unstable bend.
      const tx=P[j]+c.fx*down*.21,ty=P[j+1]-down,tz=P[j+2]+c.fz*down*.21;
      const height=(P[j+1]-P[j-5])/(this.aA+this.aB);
      // A wrist target can stay within a millimetre of its path
      // while an elbow still has a full turn available. Give the
      // bend plane back progressively before the offset reaches zero.
      const outside=smooth(.52,.87,height)*smooth(0,.087*this.k,down);
      this.armIK(h,tx,ty,tz,1,0,.9996,outside);
      // Turning around the shoulder-to-wrist line leaves the hand
      // where it cleared the glass. Limit that turn from the last
      // visible elbow, also across the +/- pi bend-plane seam.
      if(this.armStart)this.paceElbow(h,this.armStart,6*h,6.7);
      limitWrist(D,h,WL[0],WL[1]);
      changed=true;
    }
    if(changed)body.skin();
  }
  clearShot(shot,ball,dt,arm=-1) {
    const body=this.body;
    if(!body.c.build?.hands || this.bl.on)return;
    const v=shot.handOffset ||= new Float32Array(6);
    let moved=false;
    const yielding=arm!==-1;
    const fade=damp(yielding?.040:.022,dt);
    for(let h=0;h<2;h++){
      const i=h*3;
      v[i]*=fade;v[i+1]*=fade;v[i+2]*=fade;
      if(len3(v[i],v[i+1],v[i+2])<.0005)continue;
      this.turnArm(h,v[i],v[i+1],v[i+2]);moved=true;
    }
    // The original layup still lifts the ball for the next few ticks.
    // Limit the return to that clip from the last displayed elbow and
    // wrist, or the nearest tangent can switch sides in a single frame.
    if(yielding && shot.exitAge>0 && this.hq0){
      const give=smooth(.15,.42,shot.exitAge);
      for(let h=0;h<2;h++){
        // Near the rim the block pose has already tucked its fingers
        // under the iron. Let that motion lead before the defender's
        // momentum carries the previous, higher hand into the ring.
        const P=body.P,k=(h?B.RHand:B.LHand)*3;
        const tuck=arm===2 ? 0 : smooth(1,.36,len3(Math.abs(P[k])-BASKET_X,P[k+1]-RIM_H,P[k+2]));
        // The shooting arm needs time to come off a tip. The balance
        // arm can already be yielding to the passing defender. Don't
        // hold that elbow up after the wrist has cleared the loose ball.
        const free=arm===2 && this.an.act?.layHand===1-h ?
          smooth(.29,.445,len3(P[k]-ball.x,P[k+1]-ball.y,P[k+2]-ball.z)) : 0;
        if(paceArm(this,h,dt*(.42+.68*give+1.56*tuck+.94*free*(1-give))))moved=true;
        // The arm leads the tuck. The palm should roll a little later.
        if(followPalm(body.D,h,this.hq0,dt*(.42+.37*give+.25*tuck+.56*free*(1-give)),true,this.wl||WL))moved=true;
      }
    }
    if(moved)body.skin();
    const p=this._cp ||= [0,0,0];
    // A high scoop can put the fingertips between the rising ball
    // and the rim. Swinging the whole arm away from the leather would
    // drive them back into the tube. Yield at the elbow first.
    const act=this.an.act;
    if(act?.layup && act.railShift && !act.scoopGrip && ball.y>RIM_H-.12){
      const h=act.side,w=h?39:27,P=body.P;
      let drop=(shot.palmDrop||0)*fade;
      if(P[w+1]>RIM_H-.32 && Math.abs(ball.y-P[w+1])<.36){
        const d=this.handContact(h,p,null,ball);
        const pinch=smooth(.015,.048,BR-d)*smooth(-.024,.018,p[1]);
        drop=Math.max(drop,Math.min(1.9*dt,.061,BR-d)*pinch);
      }
      shot.palmDrop=drop;
      if(drop>.0005){
        this.armIK(h,P[w],P[w+1]-drop,P[w+2],1,0);
        limitWrist(body.D,h,WL[0],WL[1]);
        body.skin();
      }
    }
    // A descending ball can press into the raised palm almost along
    // the shoulder axis. Give at the elbow before swinging around it.
    // With a bent elbow this only takes a few millimetres at the wrist.
    if(arm===2 && shot.exitAge>0){
      const {P,D}=body,W=this.wl||WL;
      let bend=false;
      for(let h=0;h<2;h++){
        const j=(h?B.RHand:B.LHand)*3;
        const x=P[j],y=P[j+1],z=P[j+2];
        if((x-ball.x)**2+(y-ball.y)**2+(z-ball.z)**2>.345**2)continue;
        const d=this.handContact(h,p,null,ball);
        if(d>=BR-.001 || d<.012)continue;
        const t=Math.min(BR+.001-d,3.4*dt)/d;
        this.armIK(h,x-t*p[0],y-t*p[1],z-t*p[2],1,0);
        limitWrist(D,h,W[0],W[1]);
        bend=true;
      }
      if(bend)body.skin();
    }
    // The swat carries on after contact. Let the defender's whole
    // forearm follow the tangent as the rebound falls off the wrist.
    const left=this.clearLayupHand(0,p,ball,v,0,null,null,arm===0||arm===2);
    const right=this.clearLayupHand(1,p,ball,v,0,null,null,arm===1||arm===2);
    if(left || right)body.skin();
    if(yielding)shot.exitAge=(shot.exitAge||0)+dt;
  }
  // 扣球時球路已固定。用手臂繞肩膀的微量轉動消除指掌最後的間隙，肘角和手腕角保持不變。
  closeDunkGrip() {
    const {body, rim} = this, P=body.P;
    const n=this._cp || (this._cp=[0,0,0]);
    const limit=.083*smooth(.20,.49,this.fixU)*(this.dunkPose?.lobLoad??1);
    // A windmill can change the supporting finger midway through
    // the turn. Keep resolving the residual only if the pad is still
    // visibly clear of the surface after the first three corrections.
    for (let i=0;i<5;i++) {
      let moved=false;
      for (let h=0;h<2;h++) {
        if ((!rim.two && h!==rim.hand) || this.last[h][6]<.5) continue;
        const r=this.handContact(h,n);
        if (!(r>.03 && r<.22) || Math.abs(r-BR)<(i<3?.0015:.005)) continue;
        const k=(h?B.RArm:B.LArm)*3, x=this.bl.x-P[k], y=this.bl.y-P[k+1], z=this.bl.z-P[k+2];
        const ax=(y*n[2]-z*n[1])/r, ay=(z*n[0]-x*n[2])/r, az=(x*n[1]-y*n[0])/r;
        const l=len3(ax,ay,az);
        if (l<.06) {
          // At the top of a two-hand reverse the contact normal can
          // pass through the shoulder. A swing then does little. Let
          // the elbow spend a little of its reserve along that normal.
          if(!rim.two || r<BR+.005 || r>BR+.024 || !limit)continue;
          const step=Math.min(r-BR-.001,.014,limit*.25)/r;
          this.armIK(h,P[k+6]+n[0]*step,P[k+7]+n[1]*step,P[k+8]+n[2]*step,1,0,.993);
          limitWrist(body.D,h,1,.99,.38);
          moved=true;
          continue;
        }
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
  // A change of grip can put the new elbow pole opposite the old one.
  // The elbow can swivel around the line from shoulder to wrist without
  // changing either bone length or moving the ball. Keep the part of
  // that arc that fits the step still available after extending the arm.
  paceElbow(h,prev,offset=3,pace=5.5){
    const P=this.body.P,s=h?33:21;
    const ex=P[s+3]-P[s],ey=P[s+4]-P[s+1],ez=P[s+5]-P[s+2];
    const vx=prev[offset],vy=prev[offset+1],vz=prev[offset+2],room=pace*this.dt_*this.k;
    if((ex-vx)**2+(ey-vy)**2+(ez-vz)**2<=room*room)return false;
    const ux=P[s+6]-P[s],uy=P[s+7]-P[s+1],uz=P[s+8]-P[s+2];
    const inv=1/(len3(ux,uy,uz)||1),x=ux*inv,y=uy*inv,z=uz*inv;
    const dot=ex*x+ey*y+ez*z,ax=ex-x*dot,ay=ey-y*dot,az=ez-z*dot;
    const before=vx*x+vy*y+vz*z,d=dot-before;
    const a=ax*vx+ay*vy+az*vz,b=(y*az-z*ay)*vx+(z*ax-x*az)*vy+(x*ay-y*ax)*vz;
    const r=Math.hypot(a,b);
    if(r<1e-7)return false;
    const q=(d*d+ax*ax+ay*ay+az*az+vx*vx+vy*vy+vz*vz-before*before-room*room)/(2*r);
    const angle=Math.atan2(b,a),cap=Math.acos(clamp(q,-1,1));
    this.swivel(h,angle-clamp(angle,-cap,cap),x,y,z);
    return true;
  }
  supportScoop(act,p){
    const {body,bl}=this,{D,P}=body;
    const t=act.scoopT,finish=act.finishHand;
    for(let h=0;h<2;h++){
      const g=act.scoopGrip[h],w=h?39:27;
      const lead=h===act.scoopHand;
      if(lead)g.carried=true;
      if(!lead && h===finish){
        // The far palm waits for the ball to enter its reach. Chasing
        // a fully extended ball straightens the elbow across the chest.
        const d=len3(bl.x-P[w-6],bl.y-P[w-5],bl.z-P[w-4]);
        g.w*=1-smooth(.94,1.28,d/(this.aA+this.aB));
      }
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
        const cup=h===finish?smooth(.08,.34,t)*(1-smooth(.60,.805,t)):0;
        const flare=.88+.25*wrap,forward=-.32+1.01*wrap+.2*cup;
        pole[0]=flare*c*sg+forward*s;
        // Bring the receiving elbow around the front of the ribs
        // before the opposite palm lets go. Forcing both elbows down
        // through this dip pins the guide arm against the jersey.
        const cradle=h===finish?smooth(.06,.32,t)*(1-smooth(.60,.805,t)):0;
        pole[1]=-.91+.56*cradle+.36*cup;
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
        // A fully unloaded wrist still follows the same elbow plane.
        // Switching to the clip's pole here can tuck the elbow across
        // the chest while the guide hand is still high.
        if(!this.pole && g.pole){
          this.pole=g.pole;this.rimBasis=1;
        }
        let fx=lerp(rx,P[w],g.w),fy=lerp(ry,P[w+1],g.w),fz=lerp(rz,P[w+2],g.w);
        // Release the old palm only after the new palm has taken
        // the load. Let the free arm trail the crossover, rolling
        // clear of the ribs as the ball dips under the far shoulder.
        if(g.carried && act.scoopTransfer!=null){
          const M=body.sk.data,sg=h?-1:1,k=this.k;
          const ease=smooth(0,.158,t-act.scoopTransfer)*(1-smooth(.52,.78,t))*k;
          const out=ease*sg*.144,lift=ease*.057,front=ease*.033;
          fx+=M[48]*out+M[52]*lift+M[56]*front;
          fy+=M[49]*out+M[53]*lift+M[57]*front;
          fz+=M[50]*out+M[54]*lift+M[58]*front;
        }
        const ax=P[w-6]+offset[0],ay=P[w-5]+offset[1],az=P[w-4]+offset[2];
        const u=Math.min(1,4.5*this.dt_/(len3(fx-ax,fy-ay,fz-az)+1e-8));
        this.armIK(h,lerp(ax,fx,u),lerp(ay,fy,u),lerp(az,fz,u),1,0);
      }
      // Guide with the same elbow plane through the final pad
      // adjustment. Dropping it while the player is tucking the ball
      // can flip the elbow inside the shirt on the next solve.
      if(h===finish){
        this.poleW=.5*smooth(.02,.24,t)*(1-smooth(.59,.83,t));
        this.rimBasis=this.poleW;
      }else this.pole=this.rimBasis=null;
      this.paceElbow(h,offset);
      followPalm(D,h,act.palms,this.dt_,false,[.98,.87]);
      limitWrist(D,h,.98,.87);
      // Retain the loaded side of the ball through the transition
      // from the gather to the scoop, even if a wrist limit changes
      // the normal. Limit the roll relative to the moving ball.
      // A ball moving diagonally through the gather can run into
      // the guide palm as well. Deep inside the ball the nearest
      // finger no longer identifies which side to push back towards.
      // Continue along the previous pad tangent before testing contact.
      const prev=act.layGrip,k=h*3;
      let trapped=false;
      if(!lead && prev && len3(prev[k]-prev[6],prev[k+1]-prev[7],prev[k+2]-prev[8])<.21){
        this.palm(h,p);
        trapped=len3(p[0]-bl.x,p[1]-bl.y,p[2]-bl.z)<.121;
      }
      // The old shooting hand is still cupping the ball at the
      // exchange. Let it roll away as its load fades. Switching to
      // a free palm in one tick can snap the elbow straight.
      const leaving=!lead && g.carried && g.w>0;
      if((lead || trapped || leaving) && prev){
        const q=this.contactProbe??=new Float32Array(3);
        q[0]=bl.x+(prev[k]-prev[6]);
        q[1]=bl.y+(prev[k+1]-prev[7]);
        q[2]=bl.z+(prev[k+2]-prev[8]);
        const release=leaving && !trapped ? 12*(1-g.w) : 0;
        this.easePalm(h,q,(3.3+1.5*smooth(.23,.48,t)+release)*this.dt_,0,true);
        if(this.paceElbow(h,offset))limitWrist(D,h,.98,.87);
      }
      // Keep a little air between the ball and the back of the guide
      // hand as the palm turns in. A rolling hand cannot support a ball
      // with its knuckles, even if those are the nearest vertices.
      this.palm(h,p);
      qrot(T,0,D,j,0,-1,0);
      const face=T[0]*(bl.x-p[0])+T[1]*(bl.y-p[1])+T[2]*(bl.z-p[2]);
      const clearance=lead?0:.019*(1-smooth(.01,.09,face));
      const target=BR+.0009+clearance;
      // Let a square receiving palm close the last centimetre of
      // the exchange before the opposite elbow reaches its stop.
      const exchange=h===finish && !lead && face>.116 && t>.31;
      body.skin();
      for(let i=0;i<4;i++){
        const d=this.handContact(h,p);
        // A guide hand may miss the exchange. Never pull it the last
        // few centimetres in a single frame to satisfy the lead grip.
        // On a diagonal second lift the receiving palm can turn
        // square before it has full weight. Let it close on the
        // leather during the dip, before either elbow straightens.
        const meet=exchange && g.w>.54 && face>.15 && t<.53 && d<target+.043;
        if(d<.001 || Math.abs(d-target)<.0003 ||
           (!lead && !meet && d>target+(support && !clearance?Math.min(.022,(exchange?2.65:1.2)*this.dt_):0)))break;
        const f=(meet && d>target?Math.min((d-target),2.55*this.dt_/(1+i)):d-target)/d;
        this.armIK(h,P[w]+p[0]*f,P[w+1]+p[1]*f,P[w+2]+p[2]*f,1,0);
        this.paceElbow(h,offset);
        limitWrist(D,h,.98,.87);body.skin();
      }
      this.pole=null;this.poleW=undefined;this.rimBasis=null;
      if(this.clearLayupHand(h,p))body.skin();
    }
    for(let h=0;h<2;h++){
      const i=h?39:27,offset=act.scoopGrip[h].offset;
      for(let j=0;j<3;j++){
        offset[j]=P[i+j]-P[i-6+j];
        offset[j+3]=P[i-3+j]-P[i-6+j];
      }
      for(let j=0;j<4;j++)act.palms[h*4+j]=D[i/3*4+j];
    }
    // Test the hand as soon as it has reached the ball. Waiting past
    // full extension can skip the supporting frame on the way down.
    if(act.scoopHand!==finish && t>=.32 && this.handContact(finish,p)<BR+.006){
      this.palm(finish,p);
      qrot(T,0,D,finish?52:36,0,-1,0);
      // Wait for the palm, not just the first trailing fingertip.
      // Removing the guide's reach limit any earlier can snap the
      // wrist to the far side of the ball during the switch.
      const x=bl.x-p[0],y=bl.y-p[1],z=bl.z-p[2];
      const d=len3(x,y,z),face=T[0]*x+T[1]*y+T[2]*z;
      // A hand cupped behind the leather may already support it on
      // the finger pads. Require a square palm for that longer reach.
      if(d<.16 && face>Math.max(.092,d*.64) || d<.18 && face>d*.90 ||
         d<.196 && face>d*.96 && this.handContact(finish,p)<BR+.002){
        act.scoopHand=finish;
        act.scoopTransfer=t;
      }
    }
  }
  // During follow-through an open hand can still sweep through the
  // tube after the ball has cleared it. Test the actual skinned fingers.
  // The guide arm folds down. The shooting arm follows the outside of
  // the rim. Neither constraint can reach back and change the launch.
  clearFinish(act,dt){
    const {body,bl}=this,P=body.P,s=act.attack,bx=BASKET_X*s;
    if(bl.on){
      const r=len2(bl.x-bx,bl.z)||1;
      act.rayX=(bl.x-bx)/r;act.rayZ=bl.z/r;
    }
    let changed=false;
    for(let h=0;h<2;h++){
      const w=(h?B.RHand:B.LHand)*3;
      const x=P[w]-bx,z=P[w+2];
      const guide=h!==act.side;
      // The raw wrist can descend a palm length in a few ticks.
      // Ease the residual clearance out over the whole recovery,
      // especially on a two-foot finish directly under the rim.
      const fadeFrom=!bl.on && !guide && (act.railShift || act.wall) ? 2.18 : 2.52;
      if(P[w+1]<fadeFrom || x*x+z*z>1.7)continue;
      if(bl.on && !guide)continue;
      const p=this._cp??=[0,0,0];
      // Keep the release direction even if the raw palm crosses the
      // cylinder axis on the way down. A new normal there could flip
      // through 180 degrees and take the wrist with it.
      const nx=act.rayX??0,nz=act.rayZ??1;
      const pad=this.padPositions(h);
      let rim=0,board=0,lower=0;
      for(let i=0;i<pad.length;i+=3){
        const y=pad[i+1];
        if(y<BOARD_BOTTOM-.18)continue;
        const dx=pad[i]-bx,dz=pad[i+2];
        if(Math.abs(dz)<BOARD_W*.5+.045){
          // Fold the spare elbow under the glass. Rotating that arm
          // straight toward the court sweeps it through the ball, and
          // can leave the fingers inside the lip on a reverse finish.
          if(guide)lower=Math.max(lower,(y-BOARD_BOTTOM+.115)*smooth(BOARD_X-.155,BOARD_X-.036,pad[i]*s));
          else board=Math.max(board,(pad[i]*s-BOARD_X+.037)*smooth(BOARD_BOTTOM-.10,BOARD_BOTTOM-.04,y));
        }
        if(dx*dx+dz*dz>.44*.44 || y>RIM_H+(guide?.34:.195))continue;
        if(guide){
          lower=Math.max(lower,(y-RIM_H+.123)*smooth(.39,.28,len2(dx,dz))*smooth(.34,.195,y-RIM_H));
        }else{
          const reach=dx*nx+dz*nz;
          const need=RIM_R+.073-reach;
          if(need>0)rim=Math.max(rim,need*smooth(.195,.065,Math.abs(y-RIM_H))*smooth(.44,.30,len2(dx,dz)));
        }
      }
      // Ease the guide off the ball. A binary contact cutoff can
      // switch on a full palm of clearance in a single frame.
      // Once the guide has lost fingertip contact, the elbow can
      // fold fully. A narrow gap at the rim still needs full clearance.
      const free=bl.on ? smooth(BR-.005,BR+.009,this.handContact(h,p)) : 1;
      const key=h?'clearR':'clearL';
      if(lower>0 || act[key]){
        const prev=act[key]||0;
        act[key]=lower=clamp(lower*free,Math.max(0,prev-dt*2.8),prev+dt*5.3);
      }
      if(!guide && (rim || act.railShift)){
        const prev=act.railShift||0;
        act.railShift=rim=clamp(rim,Math.max(0,prev-dt*2.3),Math.min(.365,prev+dt*4.8));
      }
      // As the trailing hand drops past the underside of the
      // backboard, let the shoulder unwind instead of removing a
      // whole forearm's worth of clearance in one update.
      board*=free;
      if(!guide && !bl.on)act.wall=board=Math.max(board,(act.wall||0)-dt*3);
      const fade=smooth(fadeFrom,2.65,P[w+1]);
      const dy=fade*Math.min(.45,lower),dx=fade*(nx*rim-s*board),dz=fade*nz*rim;
      if(Math.abs(dx)+dy+Math.abs(dz)<.0003)continue;
      // Keep the descending wrist below the iron. A large rotation
      // about the shoulder can lift it back through the near lip.
      this.armIK(h,P[w]+dx,P[w+1]-dy,P[w+2]+dz,1,0);
      limitWrist(body.D,h,WL[0],WL[1]);
      changed=true;
    }
    if(changed){
      body.skin();
      // Folding the guide under the glass can bring its fingertips
      // back through the ball. Yield along the new skin normal without
      // pulling the ball away from the shooting hand.
      if(bl.on)this.seatPass(bl,dt,'brush',act.side^1);
    }
    if(!bl.on && act.railShift>.01){
      // The elbow IK can reach its extension stop. Use the residual
      // fingertip clearance to finish the sweep about the shoulder.
      const h=act.side,w=(h?B.RHand:B.LHand)*3;
      if(P[w+1]<2.64)return;
      const nx=act.rayX,nz=act.rayZ,pad=this.padPositions(h);
      let dr=0,wall=.1;
      for(let i=0;i<pad.length;i+=3){
        const y=Math.abs(pad[i+1]-RIM_H);
        if(pad[i+1]>BOARD_BOTTOM-.025 && Math.abs(pad[i+2])<BOARD_W*.5+.04)
          wall=Math.min(wall,BOARD_X-.024-s*pad[i]);
        if(y>.16)continue;
        const x=pad[i]-bx,z=pad[i+2],r=len2(x,z);
        if(r<.335 && x*nx+z*nz>0)
          dr=Math.max(dr,(RIM_R+.042-r)*smooth(.16,.045,y));
      }
      if(dr>.0005 || wall<0){
        const lever=Math.max(.32,P[w+1]-P[w-5]+.08);
        const step=Math.min(.072,dr)/lever;
        // The outward sweep itself can take the pads past the glass.
        // Leave room for that turn, and back out any residual contact.
        this.turnArm(h,nz*step,0,-s*Math.min(s*nx*step,Math.max(-.085,wall)/lever));
        body.skin();
      }
    }
  }
  // Guide the loaded arm around the near lip. The hand and ball turn
  // about the same shoulder, keeping the elbow bend and fingertip contact.
  // Neither the player root nor an airborne ball is moved here.
  openLayup(act,h,left) {
    const {bl,body}=this,P=body.P,s=act.attack;
    if(!s || left>9)return false;
    const x=(bl.x-s*BASKET_X)*s,z=bl.z*s,r=Math.hypot(x,z);
    // Leave space for the hand on the inside of a high release too.
    const high=.084*smooth(2.48,2.97,bl.y);
    // On a fast underhand lift the last three steps can cross the
    // whole ring. Start the roll from the incoming radial speed while
    // the wrist is low, without accelerating the final arm turn.
    const last=act.layGrip;
    const inward=last && this.dt_>0 ? (Math.hypot(last[6]-s*BASKET_X,last[8])-r)/this.dt_ : 0;
    const lead=.14*smooth(2.6,5.4,inward)*smooth(2.12,2.31,bl.y)*smooth(0,1.8,left);
    const room=RIM_R+BR+.048+Math.max(.19*clamp(RIM_H-bl.y,0,1.2),high)+lead;
    const glass=BOARD_X-BASKET_X-BR-.113;
    const prior=act.layRoll;
    // When the last bounce carries the plant under the glass, start
    // turning at chest height. Waiting until the hand is overhead
    // leaves too little arc before the ball reaches the bottom edge.
    const againstGlass=smooth(glass,glass+.12,x)*smooth(1.4,.94,Math.abs(z));
    const weight=Math.max(smooth(7,1,left),smooth(2.30,2.81,bl.y),
      againstGlass*smooth(1.72,2.43,bl.y));
    if(!prior && (!weight || r>=room && (x<glass || Math.abs(z)>1.4)))return false;
    const j=(h?B.RArm:B.LArm)*3;
    const u=bl.x-P[j],v=bl.y-P[j+1],w=bl.z-P[j+2],l=len3(u,v,w);
    if(l<.15)return false;
    let tx=x,tz=z;
    const board=tx>glass && Math.abs(z)<1.4;
    if(r<room || board){
      // Pick a side once, before a lateral sweep crosses the rim axis.
      // A sign flip during the lift would throw the hand across the face.
      const side=act.arcSide??=act.closeSide || Math.sign(Math.abs(z)>.09?z:P[j+2]*s) || (h?1:-1);
      tx=Math.min(tx,glass);
      if(r<room){
        // Turn around the outside of the tube, never across it. In
        // front of the hoop use the closest exit. Blend into the
        // selected side as the shoulder passes under the net.
        const near=smooth(.34,.035,r);
        const hx=x+near*(P[j]*s-BASKET_X),hz=z+near*(P[j+2]*s+side*.10);
        const k=room/(Math.hypot(hx,hz)||1);
        const w=act.closeSide?smooth(-.195,-.04,x):smooth(-.01,.06,x);
        const gap=Math.sqrt(Math.max(0,room*room-tx*tx));
        const px=lerp(hx*k,tx,w),pz=lerp(hz*k,side*gap,w);
        const q=room/(Math.hypot(px,pz)||1);
        tx=Math.min(glass,px*q);tz=pz*q;
      }else if(board && Math.abs(z)<room)tz=side*Math.sqrt(Math.max(0,room*room-tx*tx));
    }
    let dx=u+(tx-x)*s*weight,dz=w+(tz-z)*s*weight;
    const maxReach=Math.sqrt(Math.max(0,l*l-.32*v*v));
    const scale=Math.min(1,maxReach/(Math.hypot(dx,dz)||1));
    dx*=scale;dz*=scale;
    // Start lifting before the ball passes shoulder height. Selecting
    // a different square-root branch there causes a one-frame flip.
    const lift=Math.abs(dx-u)+Math.abs(dz-w)<.0001 && v<0 ? 0 : smooth(-.6,.15,v/l);
    const dy=lerp(v,Math.sqrt(Math.max(0,l*l-dx*dx-dz*dz)),lift);
    const ax=v*dz-w*dy,ay=w*dx-u*dz,az=u*dy-v*dx,n=len3(ax,ay,az);
    if(!prior && n<1e-6)return false;
    const k=n<1e-6?0:Math.min(act.closeSide?1.09:.96,Math.atan2(n,u*dx+v*dy+w*dz))/n;
    // Cap the additional rotation in seconds, independent of refresh
    // rate. Never transfer an arm correction across a two-hand gather.
    const roll=act.layRoll??={source:{}};
    if(roll.h!==h)roll.x=roll.y=roll.z=0;
    const rx=ax*k-roll.x,ry=ay*k-roll.y,rz=az*k-roll.z;
    const mix=Math.min(1,6.2*this.dt_/(len3(rx,ry,rz)||1));
    roll.h=h;roll.t=0;
    roll.x+=rx*mix;roll.y+=ry*mix;roll.z+=rz*mix;
    roll.source.x=bl.x;roll.source.y=bl.y;roll.source.z=bl.z;
    this.turnArm(h,roll.x,roll.y,roll.z);
    qrot(T,8,T,0,u,v,w);
    bl.x=P[j]+T[8];bl.y=P[j+1]+T[9];bl.z=P[j+2]+T[10];
    return true;
  }
  // Keep an unloaded palm on the outside of a rising thigh. A straight
  // path from the bounce to a gather can cut through the hem when the
  // knee rises faster than the near elbow. Roll the whole arm outwards.
  liftGuide(h,act){
    const {body,bl,k}=this,{P,D}=body,j=h?39:27,q=h?54:42;
    if(P[j+1]>P[1]+.48*k)return false;
    const p=this._cp;
    this.palm(h,p);
    const room=len3(bl.x-p[0],bl.y-p[1],bl.z-p[2]);
    // The last two fingertips can still be supporting the gather with
    // the palm outside the pocket. Leave that contact in place. Applying
    // the thigh clearance and wrist spring again can fold them inside.
    if(room<.223 || room<.32*k && this.handContact(h,p)<BR+.012)return false;
    const side=h?-1:1;
    const x=P[42]-P[54],z=P[44]-P[56],r=side/(len2(x,z)||1);
    const nx=x*r,nz=z*r;
    const rx=P[j]-P[j-6],ry=P[j+1]-P[j-5],rz=P[j+2]-P[j-4];
    const height=smooth(.48,.29,(P[j+1]-P[1])/k);
    const load=smooth(.223,.335,room)*height;
    const arm=j===39?13:9;
    let shift=0;
    for(let n=0;n<4;n++){
      qrot(T,0,D,arm*4,side*n*.053*k,0,0);
      const ax=P[j]+T[0]-P[q],ay=P[j+1]+T[1]-P[q+1],az=P[j+2]+T[2]-P[q+2];
      const f=(ax*nz-az*nx)/k;
      const dx=P[q+3]-P[q],dy=P[q+4]-P[q+1],dz=P[q+5]-P[q+2];
      const along=clamp((ax*dx+ay*dy+az*dz)/(dx*dx+dy*dy+dz*dz));
      const up=(ay-along*dy)/k,front=f-along*(dx*nz-dz*nx)/k;
      const near=1-smooth(.15,.31,Math.min(len2(front,up),Math.abs(f)));
      const radial=(ax*nx+az*nz)/k;
      shift=Math.max(shift,(.217-.014*n-radial)*near);
    }
    const d=rx*nx+rz*nz;
    const u=ry*nz,v=rz*nx-rx*nz,w=-ry*nx,len=len3(u,v,w);
    if(len<1e-6 || shift<=.001)return false;
    const angle=Math.asin(clamp((d+shift*k)/len2(len,d),-1,1))-Math.atan2(d,len);
    const turn=load*clamp(angle,0,.77)/len;
    this.turnArm(h,turn*u,turn*v,turn*w);
    // A newly allocated grip is still zero until the first gathering
    // tick finishes. Never use the origin as a previous palm position.
    const prev=act.layGrip?.[7]>0 ? act.layGrip : act.gatherHands;
    if(prev&&!this.fr_){
      this.limitPalmTurn(h,this.dt_,20,1);
      limitWrist(D,h,WL[0],WL[1]);
      this.easePalm(h,prev,8.8*this.dt_,3*h,true);
    }
    return true;
  }
  layupContact(act,p) {
    const {body,bl}=this, P=body.P;
    const prev=act.layGrip,loaded=act.loadHand;
    if(prev && loaded!=null && !act.closeSide && !this.fr_ && !act.scoop &&
       this.handContact(loaded,p)>BR+.06 && this.handContact(loaded^1,p)>BR+.012){
      // A scooping elbow can open faster than the ball crosses the
      // ribs. Keep the last supporting wrist under the gather until
      // the other hand has actually arrived.
      const j=loaded*3,aim=this.contactProbe??=new Float32Array(3);
      const dx=bl.x-prev[6],dy=bl.y-prev[7],dz=bl.z-prev[8];
      const t=Math.min(1,7.5*this.dt_/(len3(dx,dy,dz)||1));
      aim[0]=prev[j]+dx*t;aim[1]=prev[j+1]+dy*t;aim[2]=prev[j+2]+dz*t;
      if(this.easePalm(loaded,aim,1.8*this.dt_,0,true))body.skin();
    }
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
    // At the two-hand gather the nearest fingertip may belong to the
    // guide hand. Follow the clip's release hand BEFORE the palms separate
    // (e.g. a windmill scoop). Never swap on a single-hand carry.
    const leftFrames=act.ev.rel-this.an.f;
    if((transfer || act.receivedLift) && leftFrames<=12 && !act.scoop && act.c.b!=null){
      if(act.layHand==null){
        const grip=this.db.ball(act.ev.rel-1,act.mir,this.tmp);
        act.layHand=grip.wl===grip.wr ? +(!act.c.j?.lh !== !!act.mir) : +(grip.wr>grip.wl);
      }
      const next=act.layHand;
      if(h!==next && (act.receivedLift || act.side===next || this.handContact(next,p)<BR+.046))h=next;
    }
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
        const step=(j?Math.min(.013,BR-d):BR-d)/d;
        bl.x+=p[0]*step; bl.y+=p[1]*step; bl.z+=p[2]*step;
        if(step<0)break;
      }
    }
    p[0]=bl.x;p[1]=bl.y;p[2]=bl.z;
    pushOut(this.S,body,p,BR+.005,BODY_,true,2);
    if(act.closeSide && leftFrames>5.5){
      // A standing finish lifts from the chest. Leave room between
      // each shoulder and the ball for a folded arm and loaded palm
      // before the elbow reaches its flexion stop. Ease out as the
      // arms separate for release.
      const span=BR+.16+.043*this.k,w=smooth(5.5,8,leftFrames);
      for(const j of [B.LArm*3,B.RArm*3]){
        const dx=p[0]-P[j],dy=p[1]-P[j+1],dz=p[2]-P[j+2],d=len3(dx,dy,dz);
        if(d<.01 || d>=span)continue;
        const a=w*(span-d)/d;
        p[0]+=dx*a;p[1]+=dy*a;p[2]+=dz*a;
      }
    }
    bl.x=p[0]; bl.y=Math.max(BR,p[1]); bl.z=p[2];
    // Between the last bounce and the gather the ball still has to travel.
    // Let it cross the gap over a few ticks instead of appearing in the palm.
    // A reverse finish needs a faster sweep than a low gather. Once
    // supported, let the ball accelerate WITH the throwing hand.
    const seen=this.ballSeen,limit=(6.4+4.1*smooth(16,9,leftFrames))*this.dt_;
    if(this.ballKnown && !this.fr_){
      const dx=bl.x-P[9]-seen[0],dy=bl.y-P[10]-seen[1],dz=bl.z-P[11]-seen[2],far=len3(dx,dy,dz);
      const dt=this.dt_,q=Math.min(1,limit/(far||1))/dt;
      const x=dx*q,y=dy*q,z=dz*q;
      // Crossing from two hands to one can otherwise reverse the
      // ball's velocity twice in 12 ms. Filter the change of velocity
      // in the chest frame, before the reach and rim constraints.
      const v=act.carryV??=[x,y,z],a=1-Math.exp(-dt/.009);
      v[0]+=a*(x-v[0]);v[1]+=a*(y-v[1]);v[2]+=a*(z-v[2]);
      bl.x=P[9]+seen[0]+dt*v[0];
      bl.y=Math.max(BR,P[10]+seen[1]+dt*v[1]);
      bl.z=P[11]+seen[2]+dt*v[2];
    }else act.carryV=null;
    act.bx=bl.x-P[k];act.by=bl.y-P[k+1];act.bz=bl.z-P[k+2];
    act.carrySide=transfer?null:h;
    if(this.openLayup(act,h,leftFrames))body.skin();
    else act.layRoll=null;
    if(act.closeSide && bl.y>2.45 && leftFrames<5){
      // Finish the roll over the pads. A centre level with the palm
      // would send a soft scoop back into the fingertips on ascent.
      this.palm(h,p);
      const lift=clamp(p[1]+.122-bl.y,0,.16)*smooth(5,.5,leftFrames)*smooth(2.45,2.91,bl.y);
      if(lift>.0001){
        if(!act.layRoll)act.layRoll={h,x:0,y:0,z:0,t:0,source:{x:bl.x,y:bl.y,z:bl.z}};
        bl.y+=lift;
        for(let i=0;i<3;i++){
          const d=this.handContact(h,p);
          if(d<.001 || Math.abs(d-BR)<.001)break;
          const k=(BR-d)/d;
          bl.x+=p[0]*k;bl.y+=p[1]*k;bl.z+=p[2]*k;
          if(k<0)break;
        }
      }
    }
    // Keep an inside scoop outside the near lip through release. A
    // minute radial roll has to move the loaded hand and ball together
    // or it would amount to teleporting the ball past the fingers.
    if(act.closeSide && bl.y>2.64 && bl.y<3.36 && leftFrames<5){
      const x=bl.x-BASKET_X*act.attack,z=bl.z,r=len2(x,z);
      const target=(RIM_R+BR+.078)*smooth(2.64,2.913,bl.y)*smooth(3.36,3.185,bl.y);
      // The radial direction reverses across the hoop axis. Let the
      // early shoulder turn carry it across, then blend the final roll
      // in over a ball radius instead of snapping at a fixed distance.
      if(r>1e-6 && r<target){
        const i=(h?B.RArm:B.LArm)*3;
        const ux=bl.x-P[i],uy=bl.y-P[i+1],uz=bl.z-P[i+2];
        const nx=x/r,nz=z/r,l=ux*nx+uz*nz;
        if(uy>.19){
          const a=clamp(Math.asin(clamp((l+target-r)/len2(l,uy),-1,1))-Math.atan2(l,uy),0,.20)
                  *smooth(0,.18,r)*smooth(5,4.4,leftFrames);
          if(!act.layRoll)act.layRoll={h,x:0,y:0,z:0,t:0,source:{x:bl.x,y:bl.y,z:bl.z}};
          this.turnArm(h,nz*a,0,-nx*a);
          qrot(T,8,T,0,ux,uy,uz);
          bl.x=P[i]+T[8];bl.y=P[i+1]+T[9];bl.z=P[i+2]+T[10];
          body.skin();
        }
      }
    }
    if(act.closeSide && prev && !this.fr_ && leftFrames<5 && bl.y>2.45){
      // Both the turn round the iron and the roll onto the fingertips
      // add to the clip's lift. Keep that combined step continuous
      // from the last displayed grip, including a late baseline scoop.
      const dx=bl.x-prev[6],dy=bl.y-prev[7],dz=bl.z-prev[8];
      const length=len3(dx,dy,dz),step=13.4*this.dt_;
      if(length>step){
        const lag=(length-step)/length;
        const x=bl.x-dx*lag,y=bl.y-dy*lag,z=bl.z-dz*lag;
        const r=len2(x-BASKET_X*act.attack,z);
        // Only defer a step if the new grip still has room for the
        // wrist on this side of the cylinder and beneath the glass.
        if((r>RIM_MID+BR+.069 || y<RIM_H-.205) &&
           (act.attack*x<BOARD_X-BR-.065 || y<BOARD_BOTTOM-.19)){
          const w=(h?B.RHand:B.LHand)*3;
          this.armIK(h,P[w]-dx*lag,P[w+1]-dy*lag,P[w+2]-dz*lag,1,0);
          limitWrist(body.D,h,WL[0],WL[1]);
          body.skin();
          bl.x=x;bl.y=y;bl.z=z;
        }
      }
    }
    // Preserve the side of the ball that each hand supported. When
    // a closing pad would pass through the centre, the nearest normal
    // by itself sends the whole wrist out on the opposite side.
    // The clip can cross the body before the last bounce has reached
    // that wrist. Keep support on the loaded side until the new fingers
    // can reach the displayed ball.
    if(act.loadHand!=null && h!==act.loadHand && this.handContact(h,p)>BR+.04)h=act.loadHand;
    const grip=act.layGrip,carrying=act.loadHand===h;
    if(grip && !this.fr_){
      let moved=false;
      for(let j=0;j<2;j++){
        const o=3*j,x=grip[o]-grip[6],y=grip[o+1]-grip[7],z=grip[o+2]-grip[8];
        // Turn toward the new grip before solving translation. A single
        // finger folding into the ball can otherwise eject the wrist.
        if(this.limitPalmTurn(j,this.dt_,18,1)){
          limitWrist(body.D,j,WL[0],WL[1]);
          moved=true;
        }
        // Transfer the load continuously from the leather to the
        // free swing. A hard distance switch snaps the guide away.
        this.palm(j,p);
        const raw=j===h ? 0 : len3(p[0]-bl.x,p[1]-bl.y,p[2]-bl.z);
        const free=j===h && carrying ? 0 : smooth(.155,.27,Math.max(raw,len3(x,y,z)));
        const u=x+lerp(bl.x,grip[6],free),v=y+lerp(bl.y,grip[7],free),w=z+lerp(bl.z,grip[8],free);
        const step=len3(p[0]-u,p[1]-v,p[2]-w),budget=(4.2+7.8*free)*this.dt_;
        if(step<=budget)continue;
        const q=this.contactProbe??=new Float32Array(3);
        q[0]=u;q[1]=v;q[2]=w;
        if(this.easePalm(j,q,budget,0,true))moved=true;
      }
      if(moved)body.skin();
    }
    // While approaching the ball the unweighted hand can fold back
    // into the chest as the wrists are smoothed. Keep the forearm on
    // the outside of the jersey until the fingertips take the load.
    if(!act.scoop && !act.closeSide && carrying){
      const guide=h^1,w=guide?39:27;
      const x=P[w]-P[9],y=P[w+1]-P[10],z=P[w+2]-P[11];
      if(x*x+y*y+z*z<(.228*this.k)**2 && this.handContact(guide,p)>BR+.034 &&
          clearKit(this,guide,true))body.skin();
    }
    // A low gather can squeeze the ball between both arms and the
    // ribcage. Fold the elbow for the radial part of the correction.
    // A shoulder-only sweep can flip from one side of the ball to the
    // other when shoulder, wrist and ball line up.
    // Check the displayed wrists again. The unloaded hand can have
    // closed on the ball since the earlier clip-space transfer test.
    // A rolling scoop passes the ribs before the wrist finishes
    // turning underneath. Track that last supported hand through
    // the turn, including the longer step of a 30 Hz animation.
    const lift=act.receivedLift && carrying;
    if(lift || transfer || distance(B.LHand*3)<.36 || distance(B.RHand*3)<.36){
      for(let i=0;i<(lift?4:2);i++){
        let moved=false;
        for(let j=0;j<2;j++){
          const w=(j?B.RHand:B.LHand)*3;
          if(distance(w)>(lift && j===h?.45:.36))continue;
          const d=this.handContact(j,p);
          // Keep a loaded hand on the ball as the shoulder rises.
          // Never pull an unloaded hand across the last few centimetres
          // just because it has crossed a fixed distance threshold.
          const reach=j===h && (carrying || leftFrames<=8) &&
            d>BR+.004 && d<BR+(lift?.185:.105);
          if(d<.001 || d>=BR-1e-6 && !reach)continue;
          const a=clamp(BR+.001-d,-Math.min(.045,2.85*this.dt_),.06)/d;
          this.armIK(j,P[w]-p[0]*a,P[w+1]-p[1]*a,P[w+2]-p[2]*a,1,0);
          limitWrist(body.D,j,WL[0],WL[1]);
          moved=true;
        }
        if(!moved)break;
        body.skin();
      }
    }
    const left=this.clearLayupHand(0,p),right=this.clearLayupHand(1,p);
    if(left || right)body.skin();
    // When both palms close in front of the chest, the shortest
    // clearance can switch sides of the leather. Keep the spare palm
    // on the outside of its previous grip as the shooting arm rises.
    if(act.closeSide && grip && !this.fr_){
      const guide=h^1,k=3*guide;
      this.palm(guide,p);
      const d=len3(p[0]-grip[k],p[1]-grip[k+1],p[2]-grip[k+2]);
      if(d>11.2*this.dt_){
        const aim=this.contactProbe??=new Float32Array(3);
        const w=smooth(.29,.16,len3(grip[k]-grip[6],grip[k+1]-grip[7],grip[k+2]-grip[8]));
        aim[0]=grip[k]+(bl.x-grip[6])*w;
        aim[1]=grip[k+1]+(bl.y-grip[7])*w;
        aim[2]=grip[k+2]+(bl.z-grip[8])*w;
        if(this.easePalm(guide,aim,(10-6.4*w)*this.dt_,0,true))body.skin();
      }
    }
    // If a shoulder roll cannot clear a deep contact at all, a small
    // bend at the elbow can still release the fingertip.
    if((left || act.closeSide) && this.handContact(0,p)<BR-.010)this.seatPass(bl,this.dt_,'brush',0);
    if((right || act.closeSide) && this.handContact(1,p)<BR-.010)this.seatPass(bl,this.dt_,'brush',1);
    // Check the newly bent elbow before the next frame. On a scoop
    // the ball can pass between the guide forearm and the chest, where
    // the old shoulder correction had no useful lever. Keep the lift
    // and the loaded palm intact while the spare fingers give way.
    if((h?left:right) && bl.y<2.58 && this.handContact(h^1,p)<BR-.011 &&
        this.clearLayupHand(h^1,p,bl,null,this.dt_))body.skin();
    if(act.closeSide && leftFrames>7 && carrying && bl.y<2.14){
      // A deep reverse pivot can trap the initial gather between the
      // wrist and the body at full elbow flexion. Roll the ball out
      // along the actual pad normal only with a clear escape route.
      const d=this.handContact(h,p);
      if(d<BR-.014 && d>.015 && this.handContact(h^1,p)>BR+.047){
        this.handContact(h,p);
        const k=Math.min(.05,BR-d)/d;
        const out=this.heldSurface??={};
        out.x=bl.x+k*p[0];out.y=bl.y+k*p[1];out.z=bl.z+k*p[2];
        if(!depth(this.S,body,out.x,out.y,out.z,BR,BODY_) &&
            this.handContact(h^1,p,null,out)>BR-.001 && this.handContact(h,p,null,out)>d+.005){
          bl.x=out.x;bl.y=out.y;bl.z=out.z;
        }
      }
    }
    if(act.closeSide && carrying && leftFrames<8 && (leftFrames>2 && bl.y<2.71 || bl.y>2.45)){
      // Keep the fingers loaded when the ball rolls round the shoulder
      // on a baseline reverse, and while rolling onto the pads.
      // Only rotate a hand already on the ball.
      const d=this.handContact(h,p);
      if(this.cupCatch(h,bl,this.dt_,d,p[0],p[1],p[2],Infinity,.028,.024))body.skin();
    }
    // Begin the transfer as the release hand reaches the gather.
    // Wait for the fingers before handing over the rest of the lift.
    if(!act.closeSide && !act.scoop && act.layHand!=null && leftFrames>3 &&
       h!==act.layHand && this.handContact(h,p)<BR+.012){
      const next=act.layHand;
      if(this.handContact(next,p)<BR+Math.min(.115,3.5*this.dt_)){
        this.seatPass(bl,this.dt_,'pump',next);
        if(Math.abs(this.handContact(next,p)-BR)<.009){
          act.receivedLift=true;
          h=act.side=next;
        }
      }
    }
    // On a long runner the hand carrying the gather can still be
    // under the ball while the release hand comes up its far side.
    // Preserve support around the shoulder without drawing the free
    // hand across the ball or moving its centre after separation.
    if(act.runner && !act.scoop && leftFrames<9 && this.handContact(h^1,p)>BR+.004){
      let d=this.handContact(h,p);
      if(d>BR+.004 && d<BR+.055){
        if(this.cupCatch(h,bl,this.dt_,d,p[0],p[1],p[2],Infinity,.055,.034,2.3)){
          body.skin();
          d=this.handContact(h,p);
        }
        if(d>BR+.005 && d<BR+.041){
          // At full reach a shoulder rotation cannot close the
          // radial part. Only use slack within the held grip.
          const k=Math.min(.026,1.05*this.dt_,d-BR-.002)/d;
          const out=this.heldSurface??={};
          out.x=bl.x-k*p[0];out.y=bl.y-k*p[1];out.z=bl.z-k*p[2];
          if(!depth(this.S,body,out.x,out.y,out.z,BR,BODY_) &&
             this.handContact(h^1,p,null,out)>BR-.001){
            bl.x=out.x;bl.y=out.y;bl.z=out.z;
          }
        }
      }
    }
    act.loadHand=this.handContact(h,p)<BR+(carrying?.055:.009)?h:null;
    act.layGrip??=new Float32Array(9);
  }
  // The free hand gives way to the ball. It starts to move before the skin
  // touches and carries the offset over to the next frames, so it neither
  // jumps out nor snaps back within a single tick.
  clearFreeHand(h,p,held=false){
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
    if(held && need>.005){
      // During a cut the free fingers can cross the ball in just two
      // samples. Flex the elbow along the pad normal first, then retain
      // the actual clearance so the wrist doesn't snap back next tick.
      const a=P[w],b=P[w+1],c=P[w+2];
      for(let n=0;n<3;n++){
        const gap=this.handContact(h,p);
        if(gap>=BR-.0001 || gap<.002)break;
        const k=-Math.min(BR+.0007-gap,2.8*dt)/gap;
        shift(k*p[0],k*p[1],k*p[2]);
      }
      if(this.clearLayupHand(h,p))body.skin();
      const u=v[o]+P[w]-a,t=v[o+1]+P[w+1]-b,r=v[o+2]+P[w+2]-c;
      const k=Math.min(1,.15/(len3(u,t,r)||1));
      v[o]=u*k;v[o+1]=t*k;v[o+2]=r*k;
    }
  }
  brakeBounce(){
    const {body,bl,dt_:dt}=this;
    if(this.fr_ || this.catchDriveT || this.pushTrail || dt<=0 || dt>.08 ||
       bl.m!=='drib' || this.an.act)return;
    let moved=false;
    for(let h=0;h<2;h++){
      const paced=paceArm(this,h,dt*1.35);
      const rotated=cushionRoll(body,h,this.hq0,dt);
      if(this.limitPalmTurn(h,dt,21,1) || paced || rotated){
        limitWrist(body.D,h,WL[0],WL[1]);
        moved=true;
      }
    }
    if(moved)body.skin();
  }
  // On a crossover the shoulder keeps turning after the bounce. The
  // armhole sweep can leave the wrist too high for the next hand. Ease
  // the pads toward the predicted catch in the moving player's frame.
  // The live ball and rebound velocity remain entirely independent.
  meetCross(h,p){
    const {bl,an,body}=this,{arc}=bl,t=arc.left;
    if(t>.122 || bl.from===h || !bl.up || an.act?.cut?.kind!=='xover')return;
    const dest=this.crossTarget??={};
    dest.x=arc.x-t*an.vx;
    dest.y=arc.y;
    dest.z=arc.z-t*an.vz;
    const d=this.handContact(h,p,null,dest);
    const gap=d-BR-.002-Math.min(.04,t*1.15);
    if(gap<.001)return;
    const w=smooth(.122,.004,t)*Math.min(.38,gap)/d;
    const P=body.P,j=h?39:27;
    this.armIK(h,P[j]+p[0]*w,P[j+1]+p[1]*w,P[j+2]+p[2]*w,1,0);
    limitWrist(body.D,h,WL[0],WL[1]);
    body.skin();
  }
  clearDribble(){
    this.brakeBounce();
    const p=this._cp ||= [0,0,0];
    // The first push out of a low catch can hit the wrist limit as
    // the ball leaves. Finish braking the forearm before checking
    // fingertip clearance. The free ball keeps its own velocity.
    if((this.catchDriveT>0 || this.pushTrail) && !this.bl.up && !this.fr_ && this.dt_>0){
      let changed=false;
      for(let h=0;h<2;h++){
        if(this.easePalm(h,this.catchHands,9.8*this.dt_,3*h,true)){
          this.easeCatchArm(h,this.dt_);
          changed=true;
        }
      }
      // The first drop can outlast the pickup timer. Keep easing
      // the display arm only until it meets the running pose. Never
      // extend the contact timer or change the flight to do this.
      this.pushTrail=this.catchDriveT>0 || changed;
      if(changed)this.body.skin();
    }
    if(this.bl.up && this.bl.arc)this.meetCross(this.bl.to,p);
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
  brakeTrap(ball,last,dt,refine=false){
    const p=this.contactProbe??=new Float32Array(3);
    let moved=false;
    for(let h=0;h<2;h++){
      this.palm(h,p);
      const x=p[0],y=p[1],z=p[2];
      const d=len3(x-ball.x,y-ball.y,z-ball.z);
      if(!this.easePalm(h,last[h],11*dt,0,refine))continue;
      moved=true;
      this.palm(h,p);
      if(d<=.1701 && len3(x-p[0],y-p[1],z-p[2])<5*dt){
        ball.x+=p[0]-x;ball.y+=p[1]-y;ball.z+=p[2]-z;
      }
    }
    if(moved)this.body.skin();
    this.rollTrap(ball,dt);
  }
  rollTrap(ball,dt,bounce=false){
    const p=this.contactProbe??=new Float32Array(3);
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
      if(d<BR-(bounce?.008:.018) && r>.15){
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
  easePalm(hand,prev,cap,i=0,refine=false){
    const p=this._cp??=new Float32Array(3),{P,D}=this.body,W=this.wl||WL;
    this.palm(hand,p);
    const x=p[0]-prev[i],y=p[1]-prev[i+1],z=p[2]-prev[i+2],d=len3(x,y,z);
    if(d<=cap)return false;
    const j=(hand?B.RHand:B.LHand)*3,k=1-cap/d;
    const tx=p[0]-k*x,ty=p[1]-k*y,tz=p[2]-k*z;
    this.armIK(hand,P[j]-k*x,P[j+1]-k*y,P[j+2]-k*z,1,0);
    limitWrist(D,hand,W[0],W[1]);
    // A wrist limit can change the palm offset by more than the
    // permitted travel at 120+ Hz. Close that residual at the elbow
    // in the same tick so a reaching guide never falls behind.
    if(refine)for(let n=0;n<3;n++){
      this.palm(hand,p);
      const u=tx-p[0],v=ty-p[1],w=tz-p[2];
      if(u*u+v*v+w*w<.0005*.0005)break;
      this.armIK(hand,P[j]+u,P[j+1]+v,P[j+2]+w,1,0);
      limitWrist(D,hand,W[0],W[1]);
    }
    return true;
  }
  // A turn around the hip or an underhand pass can put the ball outside
  // the original reach after the final torso clearance. Keep the solved
  // ball path and flex the elbow to put the passing pads on its surface.
  trackPass(hand,arc,pads=null){
    const {body,bl}=this,P=body.P,p=this._cp,W=this.wl||WL;
    // A pickup tracks both palms. Around the hip, keep one rolling
    // contact through the turn. The underhand toss has a longer stride
    // and a faster extension than a wrap behind the back.
    const prev=pads || arc?.releaseGrip,dt=this.dt_,o=pads?3*hand:0;
    const shovel=arc?.stroke?.shovel,step=(shovel?9.5:6.4)*dt;
    if(!pads && prev && !this.fr_ && dt>0){
      let moved=false;
      if(arc?.cup){
        const q=this.contactProbe??=new Float32Array(3),d=arc.trail;
        q[0]=bl.x+d[0];q[1]=bl.y+d[1];q[2]=bl.z+d[2];
        moved=this.easePalm(hand,q,lerp(.34,.085,arc.cup),0,true);
      }
      if(this.easePalm(hand,prev,shovel?step:6.8*dt,0,shovel) || moved)body.skin();
      // The trailing hip occasionally kicks the planned arc forward.
      // Keep the centre outside the kit while rounding off the corner.
      const x=bl.x-prev[3],y=bl.y-prev[4],z=bl.z-prev[5],d=len3(x,y,z);
      if(d>step){
        const k=step/d;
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
        // easePalm reuses p even when the hand is already in range.
        // Preserve the surface normal before checking the grip.
        const px=p[0],py=p[1],pz=p[2];
        if(i===0 && j===0 && pads && (gap<-.024 || gap>.235) && dt>0 && !this.fr_){
          // A full pivot can carry the wrist beyond this frame's local
          // solve. Resume from the rolling contact on the preceding tick.
          // When the ball and the passing arm move in opposite
          // directions, the nearest point can flip to the back of the
          // hand. Start from the last supported side, leaving room
          // for the pad to roll around the leather during the step.
          const x=pads[o]-pads[6],y=pads[o+1]-pads[7],z=pads[o+2]-pads[8];
          const hold=len3(x,y,z);
          if(hold>.085 && hold<.24){
            const target=this.contactProbe??=new Float32Array(3);
            target[0]=bl.x+x;target[1]=bl.y+y;target[2]=bl.z+z;
            if(this.easePalm(hand,target,2.5*dt)){
              body.skin();
              continue;
            }
          }
        }
        if(d<.001 || gap>.28 || (j && gap>0))break;
        const nx=px/d,ny=py/d,nz=pz/d;
        const k=clamp(gap,-.045,.05);
        let dx=nx*k,dy=ny*k,dz=nz*k;
        if(!j && prev && !this.fr_ && dt>0 && i<6){
          this.palm(h,p);
          const x=p[0]+dx-prev[o],y=p[1]+dy-prev[o+1],z=p[2]+dz-prev[o+2];
          const m=len3(x,y,z),cap=pads?9.1*dt:step;
          if(m>cap){
            const dot=x*nx+y*ny+z*nz,f=1-cap/m;
            dx-=(x-nx*dot)*f;dy-=(y-ny*dot)*f;dz-=(z-nz*dot)*f;
          }
        }
        if(!j && i<4 && (arc && !shovel && this.an.f-arc.from>8 ||
           pads && pads===this.an.act?.collect && this.an.act.floorReach)){
          // Keep the leather over the heel of the releasing fingers.
          // Roll along the tangent rather than squeezing the ball as
          // the loaded hand rounds the hip behind the back.
          this.palm(h,p);
          const x=bl.x-p[0],y=bl.y-p[1],z=bl.z-p[2],m=len3(x,y,z);
          if(m>.166){
            // A nearly radial finger normal leaves little of the
            // palm correction in the tangent plane. Compensate for
            // that loss only when rolling onto the last finger pads.
            const n=x*nx+y*ny+z*nz;
            const along=1-smooth(.171,.185,m)*Math.min(.48,n*n/(m*m));
            const f=Math.min((m-.166)/along,2.8*dt/Math.sqrt(along))/m;
            dx+=(x-n*nx)*f;dy+=(y-n*ny)*f;dz+=(z-n*nz)*f;
          }
        }
        if(dx*dx+dy*dy+dz*dz<.002*.002)break;
        this.armIK(h,P[w]+dx,P[w+1]+dy,P[w+2]+dz,1,0);
        limitWrist(body.D,h,W[0],W[1]);
        body.skin();
      }
      if(pads && dt>0 && !this.fr_){
        // Closing on a new pad can hit the wrist stop after the first
        // elbow solve. Share that turn with the shoulder. The guide
        // hand is checked against the result on the next iteration.
        const eased=this.easeCatchArm(h,dt);
        if(eased)body.skin();
        if(!j){
          const d=this.handContact(h,p);
          if(d>.001 && Math.abs(d-BR)>.004 && Math.abs(d-BR)<.09){
            // The outside arc of a hook can outrun the rolling wrist
            // during a catch-and-pass. Carry from the last supported
            // centre instead of adding the same grip error every tick.
            const stroke=bl.m==='path' && (this.an.act?.stroke || this.an.ov?.stroke);
            const hook=stroke?.hook && stroke.hand===hand && d>BR;
            // A rising two-handed lob can roll off the dribbling
            // fingertips before the guide closes. Keep a continuous
            // centre relative to the last grip, even at 144/240 Hz.
            const carry=hook || stroke?.kind==='oop' && d>BR+.004;
            const step=(carry ? BR-d : clamp(BR-d,-3.8*dt,3.8*dt))/d;
            let a=bl.x+p[0]*step,b=bl.y+p[1]*step,c=bl.z+p[2]*step;
            if(carry){
              const x=a-pads[6],y=b-pads[7],z=c-pads[8];
              const k=Math.min(1,10.8*dt/(len3(x,y,z)||1));
              a=pads[6]+x*k;b=pads[7]+y*k;c=pads[8]+z*k;
            }
            if(!depth(this.S,body,a,b,c,BR,BODY_)){
              bl.x=a;bl.y=b;bl.z=c;
            }
          }
        }
      }
    }
    // Solving a fingertip change may consume the headroom left
    // by the first elbow pass. Slow that final motion and carry the
    // ball by the same few millimetres if the trailing hip is clear.
    if(prev && !this.fr_ && dt>0){
      this.palm(hand,p);
      const x=p[0],y=p[1],z=p[2];
      if(len3(x-prev[o],y-prev[o+1],z-prev[o+2])>11.7*dt){
        this.easePalm(hand,prev,11.25*dt,o);
        body.skin();
        this.palm(hand,p);
        const a=bl.x+p[0]-x,b=bl.y+p[1]-y,c=bl.z+p[2]-z;
        if(!depth(this.S,body,a,b,c,BR,BODY_)){
          bl.x=a;bl.y=b;bl.z=c;
        }
      }
    }
    // A hip clearance can change the forearm after the stroke has
    // already been damped. Keep the final orientation continuous too.
    if(arc && dt>0 && !this.fr_ && this.limitPalmTurn(hand,dt,20,1)){
      limitWrist(body.D,hand,W[0],W[1]);
      body.skin();
      // While rounding the hip the speed-limited wrist can turn the
      // pads away. Close that new gap from the shoulder, preserving
      // the ball path and the hand's bend relative to the forearm.
      const d=this.handContact(hand,p);
      if(d>BR+.005 && this.cupCatch(hand,bl,dt,d,p[0],p[1],p[2],Infinity,.06,.048,1.8))
        body.skin();
    }
    const heldDistance=arc || pads ? this.handContact(hand,p) : BR;
    if(pads && dt>0 && !this.fr_ && heldDistance>BR+.006 && heldDistance<BR+.055){
      // During a cross-body transfer the wrist may have used up its
      // turn this frame. Let the shoulder finish supporting the ball
      // until the other palm takes over. Never steer the flight here.
      const x=p[0],y=p[1],z=p[2];
      const distance=Math.min(heldDistance,this.handContact(hand^1,p));
      // As the wrist rolls between pads, spend only the remaining
      // palm travel on the last part of the shoulder turn.
      if(distance>BR+.006){
        const rate=2.15+5.6*smooth(.010,.022,distance-BR);
        if(this.cupCatch(hand,bl,dt,heldDistance,x,y,z,Infinity,.055,.04,rate)){
          if(rate>2.15){
            this.easePalm(hand,pads,11.65*dt,o,true);
            this.limitPalmTurn(hand,dt,32,1);
            limitWrist(body.D,hand,W[0],W[1]);
          }
          body.skin();
        }
      }
    }
    if(heldDistance<BR-(arc?.009:.012)){
      // A low catch, full pivot or wrap can squeeze the ball against the body.
      // Roll the loaded shoulder when there is no room to move it.
      if(this.clearLayupHand(hand,p,bl,null,dt))body.skin();
    }
    if(arc){
      const q=arc.releaseGrip??=new Float32Array(6);
      this.palm(hand,q);
      q[3]=bl.x;q[4]=bl.y;q[5]=bl.z;
    }
    // Resume the damped follow-through from the solved wrist. During
    // the windup preserve the elbow's original sweep around the hip.
    const hist=this.motionHistory;
    if(hist && (!arc || shovel || this.an.f-arc.from>9)){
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
  // The elbow can flip at full reach even if the palm stays near
  // the ball. Ease each world-space rotation as a linked chain.
  easePush(h,dt,prev,rate=18){
    const D=this.body.D,s=h?B.RArm:B.LArm;
    for(let joint=0;joint<2;joint++){
      qmulinv(T,0,prev,6+8*h+4*joint,D,4*(s+joint));
      const limit=rate*dt*.5;
      if(Math.abs(T[3])<Math.cos(limit)){
        const half=Math.acos(Math.abs(T[3]));
        const m=2*(half-limit)*(T[3]<0?-1:1)/Math.sin(half);
        this.turnArm(h,T[0]*m,T[1]*m,T[2]*m,joint);
      }
    }
  }
  // Unload along the last push. Limit both the swing of the arm and
  // wrist rotation relative to the forearm. The arm spring alone can
  // conceal a wrist reversal when a runner turns on the release frame.
  carryPassArm(h,dt){
    const prev=this.passArm,{P,D}=this.body,j=h*10,s=h?B.RArm:B.LArm;
    const i=s*4+8,k=s*3;
    this.easePalm(h,prev,8.7*dt,j,true);
    const x=P[k+3]-P[k],y=P[k+4]-P[k+1],z=P[k+5]-P[k+2];
    const u=prev[j+3],v=prev[j+4],w=prev[j+5];
    const a=y*w-z*v,b=z*u-x*w,c=x*v-y*u,d=len3(a,b,c);
    if(d>1e-8){
      const angle=Math.atan2(d,x*u+y*v+z*w);
      if(angle>dt*13){
        const r=(angle-dt*13)/d;
        this.turnArm(h,r*a,r*b,r*c);
      }
    }
    this.easePalm(h,prev,8.7*dt,j,true);
    if(this.passFinish?.pushGrip)this.easePush(h,dt,this.passFinish.pushGrip);
    qmul(T,0,D,i-4,prev,j+6);
    const dot=Math.abs(T[0]*D[i]+T[1]*D[i+1]+T[2]*D[i+2]+T[3]*D[i+3]);
    const follow=this.passFinish;
    const rate=follow?.hook && follow.hand===h ? 10.5 : follow?.kind==='passC' ? 9.8 : 8;
    if(dot<Math.cos(rate*dt))qnlerp(D,i,T,0,D,i,rate*dt/Math.acos(dot));
    this.limitPalmTurn(h,dt,follow?.hook && follow.hand===h ? 21 : 19,1);
    limitWrist(D,h,WL[0],WL[1]);
    // The palm centre is offset from the wrist, so taking twist
    // out of the hand can itself displace the palm at high rates.
    this.easePalm(h,prev,9*dt,j,true);
    if(this.palmHistory)for(let l=0;l<4;l++)this.palmHistory[h*4+l]=D[i+l];
  }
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
        // Point the index fingers around the sides of the ball, then
        // along the target line as the elbows extend. A normal alone
        // leaves a free axis that lets the thumbs flip towards the chin.
        const align=smooth(.28,.93,stroke.u);
        const fx=Math.sin(stroke.angle),fz=Math.cos(stroke.angle);
        const fy=lerp(.86,stroke.bounce?-.21:.27,align);
        const dot=g.x*fx+g.y*fy+g.z*fz;
        qrot(T,0,H1,0,h?-1:1,0,0);
        qbetween(T,4,T[0],T[1],T[2],fx-g.x*dot,fy-g.y*dot,fz-g.z*dot);
        qmul(T,8,T,4,H1,0);
        qnlerp(H1,0,H1,0,T,8,.82*align);
        // Begin pronation on the last push while the pads can still
        // roll around the sides. Starting at release requires a snap
        // to get the thumbs down and palms apart in eighty milliseconds.
        if(stroke.kind==='passC'){
          qaxis(T,8,1,0,0,.83*smooth(.62,.99,stroke.u));
          qmul(H1,0,H1,0,T,8);
        }
        qnlerp(D,o,D,o,H1,0,.84*weight);
        limitWrist(D,h,WL[0]-.31*align,WL[1],.36);
        this.palm(h,V);
        const x=bl.x+g.x*(BR+.006)-V[0],y=bl.y+g.y*(BR+.006)-V[1],z=bl.z+g.z*(BR+.006)-V[2];
        const reach=weight*Math.min(1,.116/(len3(x,y,z)||1));
        this.armIK(h,P[w]+x*reach,P[w+1]+y*reach,P[w+2]+z*reach,1,0,.995);
        if(this.dt_>0 && !this.fr_)this.limitPalmTurn(h,this.dt_,17,1);
        limitWrist(D,h,WL[0]-.31*align,WL[1],.36);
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
    // A direction change can cross a few locomotion frames with no
    // dribble sample between the catch and the next bounce. The hand
    // that caught it must finish the push before leaving the leather.
    if(body.c.build?.parts && bl.m==='drib' && bl.h>=0 && !this.receiveT &&
       (bl.src==='d' || bl.src==='h' && !bl.fly && this.last[bl.h][6]>.3)){
      const h=bl.h,iw=(h?B.RHand:B.LHand)*3;
      // On a change of hand the last sleeve correction can move the
      // palm through the ball. Take the next step from the displayed
      // forearm before projecting the actual pads onto the dribble.
      this.brakeBounce();
      const hist=this.motionHistory;
      // The running clip can start lifting its next bounce while
      // the first catch is still loaded. Roll the heel over the ball
      // with the elbow instead of scooping it from below. Keep the
      // original radius, then seat the pads at that angle.
      if(this.catchDriveT>0 && this.catchDriveT<.123 && this.dt_>0){
        this.palm(h,p);
        const x=p[0]-bl.x,y=p[1]-bl.y,z=p[2]-bl.z,r=x*x+z*z;
        const lift=Math.min(.068-y,2.2*this.dt_)*smooth(.123,.052,this.catchDriveT);
        if(lift>0 && r>.0064 && r+y*y<.24*.24){
          const l=Math.sqrt(Math.max(.5,1-lift*(2*y+lift)/r))-1;
          this.armIK(h,P[iw]+l*x,P[iw+1]+lift,P[iw+2]+l*z,1,0);
          limitWrist(body.D,h,WL[0],WL[1]);
          body.skin();
        }
      }
      let d=this.handContact(h,p);
      for(let pass=0;pass<12;pass++){
        const gap=d-BR-.0008;
        if(d<.001 || Math.abs(gap)<.00036 || gap>.62 || (gap>0&&this.last[h][6]<.3))break;
        // At the top of the first push the arm may still be near
        // extension. Roll in from the shoulder before straightening
        // the elbow. A loaded pad can press the ball down a little
        // instead of snapping the wrist back to release compression.
        let give=0;
        if(this.catchDriveT>0){
          if(!pass && gap>.003 &&
             this.cupCatch(h,bl,this.dt_,d,p[0],p[1],p[2],Infinity,.06,.06,7)){
            body.skin();
            d=this.handContact(h,p);
            continue;
          }
          if(gap<0){
            give=Math.min(.014,2.4*this.dt_);
            if(-gap<=give+.00036)break;
          }
        }
        const f=clamp(gap+give,-.055,.043)/d;
        this.armIK(h,P[iw]+p[0]*f,P[iw+1]+p[1]*f,P[iw+2]+p[2]*f,1,0,.998);
        limitWrist(body.D,h,WL[0],WL[1]);
        body.skin();
        d=this.handContact(h,p);
      }
      // At full extension the elbow can stop a few millimetres short.
      // Sweep the pad into the ball without steering the rebound.
      if(d>BR+.0025 && this.last[h][6]>.3 &&
         this.cupCatch(h,bl,this.dt_,d,p[0],p[1],p[2],Infinity)){
        body.skin();
        d=this.handContact(h,p);
      }
      // The last pad correction can take the wrist back to its stop.
      // Give with the forearm through a catch-to-dribble switch, then
      // recheck the actual pad before applying pressure.
      if(this.catchDriveT>0 && this.dt_>0 && this.easeCatchArm(h,this.dt_)){
        body.skin();
        d=this.handContact(h,p);
        if(d>BR+.004 && this.cupCatch(h,bl,this.dt_,d,p[0],p[1],p[2],Infinity)){
          body.skin();
          d=this.handContact(h,p);
        }
      }
      // The elbow can already be at its flexion stop on the first
      // downstroke from a two-hand hold. Only a compressive contact
      // can move the ball. Never project a positive gap back to the hand.
      for(let pass=0;pass<4;pass++){
        if(pass)d=this.handContact(h,p);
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
      this.clearFreeHand(h^1,p,true);
      return;
    }
    let dx = 0, dy = 0, dz = 0, count = 0;
    // Once the receiver stands up, the raw triple-threat pose can
    // already have the wrists apart for a fake. Keep the loaded hand
    // on the ball until the actual next dribble, shot or pass begins.
    const holding=bl.m==='hold' && this.heldCatch && this.sid==='h' && !this.receiveT && !this.an.act;
    const collect=bl.m==='act' && this.an.act?.collect;
    const pocket=(holding || collect) && this.dt_>0 && (!this.an.air || this.an.act?.boardGrip) &&
      !this.fr_ && !this.seat && !this.fold && body.c.build?.parts;
    if(pocket){
      // Keep the last supported centre through the end of receiveT.
      // The rising triple-threat pose can still be a full palm away.
      const prev=collect || this.catchHands;
      const x=bl.x-prev[6],y=bl.y-prev[7],z=bl.z-prev[8],d=len3(x,y,z);
      const step=(collect?6.4:8.2)*this.dt_;
      if(d>step){
        const k=step/d;
        bl.x=prev[6]+x*k;bl.y=prev[7]+y*k;bl.z=prev[8]+z*k;
      }
    }
    // Only a secured low catch may follow the pad as the knees extend.
    // Use the skinned surface already sampled for penetration, after the
    // sleeve and shorts clearances have changed the final hand position.
    const scoop=bl.on && bl.m==='hold' && !bl.fly && this.receiveT>0 &&
      !this.an.air && !this.an.act && this.an.receiveDrop>.045 && this.dt_>0;
    let nearest=Infinity,pad=-1,sx=0,sy=0,sz=0;
    for (let h = 0; h < 2; h++) {
      const k = (h ? B.RHand : B.LHand)*3;
      // During a low pickup the player can pivot between two 30 Hz
      // samples. The centre belongs to the secured pads even if the
      // clip has already carried both wrists past the broad phase.
      if(!(pocket && collect) && len3(P[k]-bl.x,P[k+1]-bl.y,P[k+2]-bl.z)>.38)continue;
      const r=this.handContact(h,p);
      if((scoop || pocket) && r<nearest){
        pad=h;nearest=r;sx=p[0];sy=p[1];sz=p[2];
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
    if(pocket && pad>=0){
      let roll=false;
      if(collect && this.an.act.floorReach){
        if(nearest>BR+.085){
          const gap=h=>len3(collect[h]-collect[6],collect[h+1]-collect[7],collect[h+2]-collect[8]);
          pad=+(gap(3)<gap(0));
        }
        this.palm(pad,p);
        roll=len3(p[0]-bl.x,p[1]-bl.y,p[2]-bl.z)>.174;
      }
      if(roll || nearest>BR+.003 || nearest<BR-.009 || count>1)
        this.trackPass(pad,null,collect || this.heldCatch && this.catchHands);
      if(roll)this.seatPass(bl,this.dt_,'roll',pad);
    }
    const a=this.an.act;
    if(a?.layup && this.dt_>0)this.layupContact(a,p);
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
  // A block clip has no knowledge of the deflection. Bring the
  // leather down with the actual catching palm, giving the guide
  // time to come across. Follow the torso's flight and absorb the
  // landing at the elbows, not by pulling the ball back to takeoff.
  cradleBoard(g,dt){
    const {bl,an,k}=this,P=this.body.P,cs=Math.cos(an.root.yaw),sn=Math.sin(an.root.yaw);
    this.sid=an.act.c.n;
    const t=g.t+=dt;
    const pull=smooth(.005,.326,t),close=smooth(.024,.195,t),roll=smooth(.021,.267,t);
    bl.src='rebound';bl.fly=false;
    bl.x=P[9]+lerp(g.x,sn*.385*k,pull);
    bl.y=P[10]+lerp(g.y,.013*k,pull);
    bl.z=P[11]+lerp(g.z,cs*.385*k,pull);
    for(let h=0;h<2;h++){
      const s=h?-1:1,guide=h!==g.h;
      const x=s*cs*.132-sn*.041,y=-.029,z=-s*sn*.132-cs*.041;
      const u=guide?x:lerp(g.u,x,roll),v=guide?y:lerp(g.v,y,roll),w=guide?z:lerp(g.w,z,roll);
      const r=len3(u,v,w)||1,f=BR/r;
      const weight=guide?this.gin(h,close,10):1;
      if(weight<.025)continue;
      let tx=bl.x+u*f,ty=bl.y+v*f,tz=bl.z+w*f;
      const old=this.pole,aim=this.poleW;
      if(guide){
        // Follow the catch with an open elbow. When the swat is still
        // a full arm's length away, meet it in front of the sternum.
        // Pulling toward the far hand immediately folds the upper arm
        // into the jersey. The supporting hand keeps its exact target.
        const M=this.body.sk.data;
        const side=s*((tx-P[9])*M[48]+(ty-P[10])*M[49]+(tz-P[11])*M[50]);
        const room=Math.max(0,.147*k-side)*(1-smooth(.151,.31,t));
        tx+=s*room*M[48];ty+=s*room*M[49];tz+=s*room*M[50];
        const pole=this.pole=this.guidePole??=new Float32Array(3);
        for(let i=0;i<3;i++)pole[i]=s*.92*M[48+i]-.62*M[52+i]-.12*M[56+i];
        this.poleW=.89*close*(1-smooth(.245,.42,t));
      }
      this.palmTo(h,tx,ty,tz,-u/r,-v/r,-w/r,weight);
      this.pole=old;this.poleW=aim;
      this.fp[h]='ball';
    }
  }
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
    if(this.catchDriveT && (bl.m!=='drib' || (bl.fly && bl.up) || an.act))this.catchDriveT=0;
    if(bl.m==='act' && an.act?.boardGrip)this.cradleBoard(an.act.boardGrip,dt);
    else if (bl.m === 'path' && this.path) { this.sid = 'p'; const w = this.path(dt, q); if (bl.src !== 'p') { bl.ox = bl.x - q[0]; bl.oy = bl.y - q[1]; bl.oz = bl.z - q[2]; bl.src = 'p'; } bl.fly = false; this.settle(q, dt, .035); const y = an.root.yaw, cs = Math.cos(y), sn = Math.sin(y);
      if(w.grips){
        for(let h=0;h<2;h++){
          const g=w.grips[h];
          if(g.w<.01)continue;
          this.palmTo(h,bl.x+g.x*BR,bl.y+g.y*BR,bl.z+g.z*BR,-g.x,-g.y,-g.z,this.gin(h,g.w,14));
          this.fp[h]='ball';
        }
      }else for (let h = 0; h < 2; h++) { const wt = h ? w.r : w.l; if (wt < .05) continue; const g = h ? -1 : 1, one = (h ? w.l : w.r) < .5; let dx, dy, dz; if (w.dir) { dx = w.dir[0]; dy = w.dir[1]; dz = w.dir[2]; if (!one) { dx += cs * g * .8; dz -= sn * g * .8; } } else { const u = w.up; dx = lerp(cs * g, one ? -sn * .5 : cs * g * .75 - sn * .4, u); dy = lerp(h ? .1 : -.1, one ? -.85 : -.45, u); dz = lerp(-sn * g, one ? -cs * .5 : -sn * g * .75 - cs * .4, u); } const l = len3(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; this.palmTo(h, bl.x + dx * BR, bl.y + dy * BR, bl.z + dz * BR, -dx, -dy, -dz, this.gin(h, wt)); this.fp[h] = 'ball'; }
    } else if (bl.m === 'drib' && (s || bl.fly || bl.src==='d' && bl.h>=0 && !an.act && (this.dryT=(this.dryT||0)+dt)<.2)) { this.sid = 'd'; if(s)this.dryT=0; if (s && s < 3 && an.mir) s = 3 - s;
      // This stretch of the clip has no ball in it. Stay in the dribble
      // with the same hand until the next stride takes over, instead of
      // gathering the ball for a few frames.
      if (!s) s=(bl.fly ? bl.to : bl.h)+1;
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
      else if(s<3 && !an.act && bl.h>=0 && bl.src==='d' && this.catchDriveT>0 &&
              this.catchDriveT<.075 && this.catchHands[bl.h*3+1]-this.catchHands[7]>=.044){
        // A turn may blend to another stride in the middle of loading
        // the first bounce. If it skips the downstroke, use the loaded
        // hand to start a real bounce towards that stride's next palm.
        const h=s-1;
        this.inHand(h,q);
        const T=Math.max(.225,this.needT(bl.y,q[1],false),len2(q[0]-bl.x,q[2]-bl.z)/6.5);
        this.startPush(h);
        bl.to=h;bl.src='f';
        this.travel(dt,q[0]+(an.vx||0)*T,q[1],q[2]+(an.vz||0)*T,T,h,{i,c,cross:h!==bl.from});
      }
      else if (s < 3){
        const j=this.earlyPush(i,c,s-1);
        if(j<0)this.dribHand(s - 1, dt, q);
        else this.fly(dt,j,c,q);
      }
      else this.fly(dt, i, c, q);
    } else if ((an.act && c.b != null && bl.m !== 'hold2') || ((bl.m === 'ov' || bl.m === 'ritual') && an.ov && an.ov.c.b != null)) { // 動作片段裡錄到的球
      const ov = (bl.m === 'ov' || bl.m === 'ritual') && an.ov; this.sid = ov ? ov.c.n : c.n;
      // 指尖可能比動畫頂點早一格接到球。沿用接球點相對手掌的偏移，避免掉回胸前持球。
      const fr = ov ? ov.f : this.dunkPose?.lobAge != null ? Math.max(an.f, an.act.ev.top) : an.f;
      const mr = ov ? ov.mir : an.mir, o = db.ball(fr, mr, this.tmp, !ov && an.act?.freeThrow), y = ov && ov.yaw != null ? an.root.yaw + clamp(wrap(ov.yaw - an.root.yaw), -1.5, 1.5) : an.root.yaw, cs = Math.cos(y), sn = Math.sin(y); if (o.wl + o.wr <= .02) this.holdBall(dt, q); else { let X = 0, Y = 0, Z = 0, W = 0; const pr = this._r || (this._r = new Float32Array(3)), pp = this._pp || (this._pp = new Float32Array(3));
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
    const load=this.dunkPose?.load;
    if(load){
      bl.src='g';bl.fly=false;
      this.clearBall(q[0],q[1],q[2],dt);
      for(let h=0;h<2;h++){
        const {w,nx,ny,nz}=load.arms[h];
        if(w<.001)continue;
        this.palmTo(h,bl.x+nx*BR,bl.y+ny*BR,bl.z+nz*BR,-nx,-ny,-nz,w);
        this.fp[h]='ball';
      }
      return;
    }
    if(this.body.c.build?.parts && this.rim?.two && this.an.act?.ev.rel!=null) {
      // Lift the gather before the wind-up so the supporting wrist clears the crown.
      const f=this.an.f-this.an.act.ev.rel, w=smooth(-14,-8,f)*smooth(-1.9,-5,f);
      q[1]+=.125*w;
      const side=this.an.mir?-1:1;
      q[0]+=.082*w*side*Math.cos(this.an.root.yaw);
      q[2]-=.082*w*side*Math.sin(this.an.root.yaw);
    }
    const x=bl.x,y=bl.y,z=bl.z;
    this.mark(q);this.settle(q,dt,.03);
    if(this.dunkPose?.lobAge!=null && this.fixU<.82 && dt>0){
      // The ball is still supported by the catching arm. The original
      // grip can be far across the body when the other hand takes over.
      // Use one forward swing budget for the wrist and the leather.
      const dx=bl.x-x,dy=bl.y-y,dz=bl.z-z;
      const length=len3(dx,dy,dz),limit=9.45*dt;
      if(length>limit){
        const w=limit/length;
        bl.x=x+w*dx;bl.y=y+w*dy;bl.z=z+w*dz;
      }
    }
    for (let h = 0; h < 2; h++) { const w = h ? o.wr : o.wl; if (w < .05) continue; if(this.rim?.two && !this.body.c.build?.parts && this.fixU>0) this.liftShoulder(h,smooth(0,.66,this.fixU)*w);
      const v = a[h], l = len3(v[0], v[1], v[2]) || 1, x = v[0] / l, y = v[1] / l, z = v[2] / l; this.palmTo(h, bl.x + x * BR, bl.y + y * BR, bl.z + z * BR, -x, -y, -z, this.gin(h, w)); } }
  // V：{ r:[離手點], c:[接球點], fr, fc（幀） }，座標＝相對骨盆（左為正、前為正、離地高度），片段沒鏡像時的左右
  viaPos(V, h, q) { const an = this.an, m = an.mir, f = an.f, after = f > (V.fr + V.fc) / 2, w = after ? 1 - smooth(V.fc + 1, V.fc + 7, f) : smooth(V.fr - 7, V.fr - 1, f); if (w <= 0) return; const p = after ? V.c : V.r, k = this.k, y = an.root.yaw, cs = Math.cos(y), sn = Math.sin(y), x = p[0] * (m ? -1 : 1) * k, z = p[2] * k, P = this.body.P; q[0] = lerp(q[0], P[0] + cs * x + sn * z, w); q[1] = lerp(q[1], p[1] * k, w); q[2] = lerp(q[2], P[2] - sn * x + cs * z, w); }
  mark(q) { const bl = this.bl; if (bl.src !== 'g') { bl.ox = bl.x - q[0]; bl.oy = bl.y - q[1]; bl.oz = bl.z - q[2]; bl.src = 'g'; } bl.fly = false; }
  settle(q, dt, hl) { const bl = this.bl, e = damp(Math.max(hl, Math.min(.12, len3(bl.ox, bl.oy, bl.oz) * .15)), dt);   // 差得遠就慢慢收過來（像用手臂帶進來），不會一瞬間吸到手上
    bl.ox *= e; bl.oy *= e; bl.oz *= e; this.clearBall(q[0] + bl.ox, Math.max(BR, q[1] + bl.oy), q[2] + bl.oz, dt); }
  // 雙手持球（沒運球）：停步時用真人持球姿勢，移動時收在胸腹前
  holdBall(dt, q) { this.sid = 'h'; const { an, bl, k, body } = this, set = an.set === this.sets.tri && !an.act, a = this._a || (this._a = new Float32Array(3)), c = this._c || (this._c = new Float32Array(3)); this.palm(0, a); this.palm(1, c); const y = an.root.yaw, sn = Math.sin(y), cs = Math.cos(y), P = body.P, u = B.UpperChest * 3; // Stay in front of the chest as the running arms open out. Blend
    // into the recorded pocket once both hands are near one ball width.
    // Hold the ball slightly off the ribs. Folding the guide elbow
    // to match the clip exactly takes the palm past its available
    // roll in triple threat, particularly with longer forearms.
    const spread=set ? (this.heldCatch ? smooth(.36,.54,len3(a[0]-c[0],a[1]-c[1],a[2]-c[2])/k) : .32) : 1;
    this.holdW = lerp(spread, this.holdW, damp(.08, dt)); const hx = P[u] + sn * .34 * k - cs * .02, hy = P[u+1] - (this.hyS = this.fr_ || this.hyS == null ? (an.set === this.sets.hold && !an.act ? .30 : .22) : lerp(an.set === this.sets.hold && !an.act ? .30 : .22, this.hyS, damp(.08, dt))) * k + (this.holdY || 0) * k, hz = P[u+2] + cs * .34 * k + sn * .02, w = lerp(this.holdW,1,smooth(0,.12,this.receiveT||0));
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
  gatherFreeThrow(){
    if(!this.body.c.build?.parts || !this.bl.on)return;
    const prev=this.catchHands??=new Float32Array(17);
    this.palm(0,prev);this.palm(1,prev,3);
    prev[6]=this.bl.x;prev[7]=this.bl.y;prev[8]=this.bl.z;
    this.heldCatch=true;
  }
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
  // On a low, off-centre catch the guide wrist can reach its stop
  // while the elbow is still swinging out. Slow the whole chain in
  // that case. Blending the palm alone would violate the same stop.
  easeCatchArm(h,dt,quiet=false){
    const {P,D}=this.body,q=this.hq0,s=h?B.RArm:B.LArm;
    const i=(s+2)*4,j=h*4,prev=this.preStep;
    const dot=Math.abs(q[j]*D[i]+q[j+1]*D[i+1]+q[j+2]*D[i+2]+q[j+3]*D[i+3]);
    // The free-throw routine starts from rest. Roll the whole
    // forearm with that slower turn so a wrist at its anatomical
    // stop cannot undo the angular limit on short steps.
    if(!prev || dot>=Math.cos((quiet?8:14)*dt))return;
    const pull=1-(quiet?5:8)*dt/Math.acos(dot);
    for(let joint=0;joint<2;joint++){
      const o=(s+joint)*3,r=12*h+6*joint;
      const x=P[o+3]-P[o],y=P[o+4]-P[o+1],z=P[o+5]-P[o+2];
      const u=prev[r],v=prev[r+1],w=prev[r+2];
      const a=y*w-z*v,b=z*u-x*w,c=x*v-y*u,d=len3(a,b,c);
      if(d<1e-8)continue;
      const k=pull*Math.atan2(d,x*u+y*v+z*w)/d;
      this.turnArm(h,k*a,k*b,k*c,joint);
    }
    this.limitPalmTurn(h,dt,quiet?13:18,1);
    limitWrist(D,h,WL[0],WL[1]);
    return true;
  }
  limitPalmTurn(h,dt,rate,w) {
    const D=this.body.D,i=(h?B.RHand:B.LHand)*4,k=h*4,q=this.hq0;
    const dot=Math.abs(q[k]*D[i]+q[k+1]*D[i+1]+q[k+2]*D[i+2]+q[k+3]*D[i+3]);
    if(dot>=Math.cos(rate*dt/2))return false;
    const f=rate*dt/(2*Math.acos(dot));
    qnlerp(D,i,q,k,D,i,w===1 ? f : lerp(1,f,w));
    return true;
  }
  // The pre-shot clips turn or raise the ball in two hands. Start
  // from the last visible grip, including the last dribble. Keep the
  // gesture separate from the player's shot and its release time.
  ritualContact(dt){
    const {bl,body,ritualHands:prev}=this;
    // The overlay can end between two clip samples. Carry the last
    // ball centre through that blend at a two-handed lifting pace.
    const x=bl.x-prev[6],y=bl.y-prev[7],z=bl.z-prev[8];
    // After the routine there is no throw yet. Settle back in the
    // pocket more slowly than the active lift, especially as the
    // overlay hands control back to the two-handed hold.
    const rest=!this.an.ov;
    // The clip fades sooner than the fingertips close around the
    // resting ball. Carry the last curl through that change of grip.
    const digitsL=this.freeThrowFingers(0,dt),digitsR=this.freeThrowFingers(1,dt);
    const d=len3(x,y,z),step=(rest?1.95:4.35)*dt;
    if(d>step){
      const t=step/d;
      bl.x=prev[6]+t*x;bl.y=prev[7]+t*y;bl.z=prev[8]+t*z;
    }
    bl.vx=(bl.x-prev[6])/dt;bl.vy=(bl.y-prev[7])/dt;bl.vz=(bl.z-prev[8])/dt;
    let moved=digitsL || digitsR;
    for(let h=0;h<2;h++){
      if(this.easeCatchArm(h,dt,true))moved=true;
      if(this.limitPalmTurn(h,dt,15,1)){
        limitWrist(body.D,h,WL[0],WL[1]);
        moved=true;
      }
      if(this.easePalm(h,prev,(rest?3.2:5)*dt,3*h,true))moved=true;
    }
    if(moved)body.skin();
    const p=this.contactProbe??=new Float32Array(3);
    for(let h=0;h<2;h++){
      // On the way down from a high rehearsal the fingers can get
      // past the centre. Keep the hand on its original side of the
      // leather while the elbow follows the falling ball.
      if(this.handContact(h,p,null,bl)<BR-.032){
        const q=this.ritualSide??=new Float32Array(3),i=3*h;
        q[0]=prev[i]+bl.x-prev[6];
        q[1]=prev[i+1]+bl.y-prev[7];
        q[2]=prev[i+2]+bl.z-prev[8];
        if(this.easePalm(h,q,1.45*dt,0,true))body.skin();
      }
    }
    this.seatPass(bl,dt,'pump',-1,prev);
    for(let h=0;h<2;h++){
      if(this.easePalm(h,prev,7.15*dt,3*h,true))body.skin();
      if(this.handContact(h,p,null,bl)>=BR-.008)continue;
      this.seatPass(bl,dt*(rest?.19:.66),'brush',h);
      // The brush and the original lift share a time step. Budget
      // their combined travel before spending any on a wrist roll.
      if(this.easePalm(h,prev,7.8*dt,3*h,true))body.skin();
      // At full reach a straight push against the pad normal cannot
      // clear the descending ball. Roll the forearm around it using
      // only the travel left after the first adjustment.
      if(this.handContact(h,p,null,bl)<BR-.009){
        this.palm(h,p);
        const i=3*h,used=len3(p[0]-prev[i],p[1]-prev[i+1],p[2]-prev[i+2]);
        const free=8.6*dt-used;
        if(free>0 && this.clearLayupHand(h,p,bl,null,Math.min(dt,free/5)))body.skin();
      }
    }
  }
  // Keep the guide thumb from being cranked around when a wrist
  // reaches its side or flexion stop during the lift. Transfer the
  // feasible part of the correction to the elbow, leaving both the
  // shoulder and the grip anchored.
  liftElbow(h,dt){
    const {P,D}=this.body,j=(h?B.RHand:B.LHand),o=4*j,p=3*j;
    const a=D[o],b=D[o+1],c=D[o+2],d=D[o+3];
    const error=limitWrist(D,h,WL[0],WL[1]);
    if(error<.006)return;
    // Desired * inverse(limited) is the missing turn in world space.
    const i=D[o],k=D[o+1],l=D[o+2],w=D[o+3];
    const x=a*w-d*i-b*l+c*k,y=b*w-d*k-c*i+a*l,z=c*w-d*l-a*k+b*i;
    const u=P[p]-P[p-6],v=P[p+1]-P[p-5],s=P[p+2]-P[p-4];
    const n=len3(u,v,s);
    if(n<.05)return;
    // Project the turn onto the shoulder-wrist axis. Fade the
    // correction near extension where the elbow loses leverage.
    const f=(u*(P[p]-P[p-3])+v*(P[p+1]-P[p-2])+s*(P[p+2]-P[p-1]))/(n*this.aB);
    const speed=Math.min(.16,13*dt);
    const theta=clamp(2*(u*x+v*y+s*z)/(n*Math.max(.13,1.06-f*f)),-speed,speed);
    if(Math.abs(theta)<.001)return;
    this.swivel(h,theta,u/n,v/n,s/n);
    D[o]=a;D[o+1]=b;D[o+2]=c;D[o+3]=d;
    if(limitWrist(D,h,WL[0],WL[1])>error){
      this.swivel(h,-theta,u/n,v/n,s/n);
      D[o]=i;D[o+1]=k;D[o+2]=l;D[o+3]=w;
    }
  }
  freeThrowContact(act,dt) {
    const h=act.mir?0:1, {body,bl}=this, {P,D}=body;
    const j=(h?B.RHand:B.LHand)*3, p=this._cp;
    // The two wrists can exchange support in less than one clip
    // sample. Keep the ball's weight in that handoff. Give the
    // shooting hand full speed as the guide peels away.
    if(act.ftCentre && !this.fr_){
      const q=act.ftCentre;
      const x=bl.x-q[0],y=bl.y-q[1],z=bl.z-q[2],d=len3(x,y,z);
      const max=(5.8+4*smooth(5.5,1,act.ev.rel-this.an.f))*dt;
      if(d>max){
        const w=max/d;
        bl.x=q[0]+w*x;bl.y=q[1]+w*y;bl.z=q[2]+w*z;
      }
    }
    const centre=act.ftCentre??=new Float32Array(3);
    centre[0]=bl.x;centre[1]=bl.y;centre[2]=bl.z;
    // Keep the guide pads open against the outside of the ball.
    const u=body.fp[h^1];
    for(let n=4;n<12;n++)u[n]=Math.min(n<8?.34:.29,u[n]);
    this.freeThrowFingers(0,dt);
    this.freeThrowFingers(1,dt);
    const guide=h^1;
    const enter=smooth(0,.065,act.ftEntry||0);
    if(enter)act.ftEntry=Math.max(0,act.ftEntry-dt);
    if(act.ftGuide)this.easePalm(guide,act.ftGuide,6.5*dt);
    if(act.ftShootPad){
      // Follow the last solved elbow during the lift. Leave space for
      // the faster final extension as the ball passes eye height.
      const left=act.ev.rel-this.an.f;
      if(this.limitPalmTurn(h,dt,24-9*enter,smooth(2,5,left)))limitWrist(D,h,WL[0],WL[1]);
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
    // A ball tight against the shooting shoulder can still sit inside
    // the pad after rolling the whole arm. Take the remaining few
    // millimetres out at the elbow while keeping the launch path fixed.
    if(h?right:left)for(let n=0;n<3;n++){
      const d=this.handContact(h,p);
      if(d>=BR-.001 || d<.01)break;
      const w=Math.max(d-BR-.0004,-.014)/d;
      this.armIK(h,P[j]+p[0]*w,P[j+1]+p[1]*w,P[j+2]+p[2]*w,1,0,.998);
      limitWrist(D,h,WL[0],WL[1]);
      body.skin();
    }
    // As the shooting hand rolls from the side of the ball to underneath
    // it, solving the elbow can undo the palm limit above. Take the short
    // path around the ball and seat the pads before the guide adjusts.
    if(act.ftShootPad){
      const last=act.ftShootPad;
      this.palm(h,p);
      if(len3(p[0]-last[0],p[1]-last[1],p[2]-last[2])>9*dt){
        this.limitPalmTurn(h,dt,26,1);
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
      if(d>.133){
        this.palm(h,p);
        const reach=len3(bl.x-p[0],bl.y-p[1],bl.z-p[2]);
        const w=smooth(.133,.164,d)*smooth(.135,.163,reach)*smooth(2,2.7,act.ev.rel-this.an.f);
        if(w>.01){
          this.shotGrip(guide,w,act,false);
          limitWrist(D,guide,WL[0],WL[1]);
          body.skin();
          if(this.clearLayupHand(guide,p))body.skin();
          this.palm(guide,q);
        }
      }
    }
    // Return the palm to the same contact point after damping its
    // rotation. Let elbow flexion absorb the change, not the ball.
    if(this.limitPalmTurn(guide,dt,28-13*enter,1)){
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
    // The shooting pad may already be seated while the guide thumb
    // peels away during the dip. Keep the second hand on the side of
    // the ball until the actual release, including small 240 Hz steps.
    if(act.ftGuide && act.ev.rel-this.an.f>3.5 && this.handContact(guide,p)>BR+.006){
      this.seatPass(bl,dt,'pump',guide);
      if(this.easePalm(guide,act.ftGuide,9.8*dt,0,true))body.skin();
      // Even a short, unbraked correction can tip the thumb back in.
      if(this.clearLayupHand(guide,p))body.skin();
    }
    if(act.ftEntry!=null){
      // A roll of the index pad can unseat the opposite thumb.
      // Limit the LAST skinned rotation too, holding the contact
      // point in space with elbow flexion rather than moving the ball.
      const last=act.ftSide;
      for(let hand=0;hand<2;hand++){
        this.palm(hand,last);
        if(!this.limitPalmTurn(hand,dt,24-8*enter,1))continue;
        // The elbow can still swivel around a nearly stationary
        // grip. Keep its plane from the last displayed lift before
        // imposing the wrist limits, including the first shot sample.
        this.paceElbow(hand,this.preStep,hand*12,3.7);
        limitWrist(D,hand,WL[0],WL[1]);
        this.easePalm(hand,last,.65*dt,0,true);
        body.skin();
        if(this.handContact(hand,p)<BR-.003)this.seatPass(bl,.32*dt,'freeThrow',hand);
        // Flexion can still roll a thumb during this last adjustment.
        // Ease that rotation around the grip before clearing the tips.
        if(this.limitPalmTurn(hand,dt,26-8*enter,1)){
          this.liftElbow(hand,dt);
          body.skin();
        }
        if(this.clearLayupHand(hand,p,bl,null,.48*dt))body.skin();
      }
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
  // Take the first bounce on the loaded side. A nearby defender may
  // dictate the hand only once both palms can play the ball.
  catchToDribble(h,choose) {
    this.receiveT=0;this.heldCatch=false;
    const last=this.catchHands;
    if(!last || !this.body.c.build?.parts)return h;
    // A cupped palm may be closer to the centre even when only the
    // opposite fingertips have met the pass. Resolve this once per catch.
    if(choose){
      const p=this._cp??=new Float32Array(3);
      const d=this.handContact(h,p);
      if(d>BR+.006 && this.handContact(h^1,p)+.006<d)h^=1;
    }
    for(let side=0;side<2;side++)this.palm(side,last,side*3);
    last[6]=this.bl.x;last[7]=this.bl.y;last[8]=this.bl.z;
    // The catch and the first push can finish after the arm spring.
    // Resume the roll from the displayed hands, not its old target.
    const {P,D}=this.body,hist=this.motionHistory;
    if(hist)for(let side=0;side<2;side++){
      const s=side?B.RArm:B.LArm;
      for(let j=0;j<2;j++)for(let k=0;k<3;k++){
        const t=(side*2+j)*6+k,b=(s+j)*3+k;
        hist[t]=P[b+3]-P[b];
        hist[t+3]=clamp(hist[t+3],-.032,.032);
      }
      if(this.palmHistory)for(let k=0;k<4;k++)this.palmHistory[side*4+k]=D[(s+2)*4+k];
    }
    this.armT=0;
    // A free-hand gesture interrupted by the catch must resume from
    // the displayed guide thumb, never from its pre-catch keyframe.
    const guide=this.gestureState?.[h^1];
    if(guide)guide.name=null;
    this.catchDriveT=.30;
    this.gw[h]=1;
    return h;
  }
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
    let dx=l*(Math.cos(yaw)*side+Math.sin(yaw)*back),dy=l;
    let dz=l*(Math.cos(yaw)*back-Math.sin(yaw)*side);
    if(this.catchDriveT>0 && !bl.fly){
      // A chest catch begins at the side of the ball. Move the pad
      // around the leather with the wrist, before solving the elbow.
      // Going directly to the top forces a second abrupt wrist bend
      // when contact is restored, especially in short display steps.
      const old=this.catchHands,j=h*3;
      const u=old[j]-old[6],v=old[j+1]-old[7],t=old[j+2]-old[8];
      const d=len3(u,v,t);
      if(d>.07 && d<.24){
        const cosine=(u*dx+v*dy+t*dz)/d;
        const step=(16+9*smooth(.30,.22,this.catchDriveT))*dt;
        if(cosine<Math.cos(step)){
          const arc=Math.acos(clamp(cosine,-.998,1));
          const k=Math.sin(arc-step)/(Math.sin(arc)*d),m=Math.sin(step)/Math.sin(arc);
          dx=k*u+m*dx;dy=k*v+m*dy;dz=k*t+m*dz;
          const n=len3(dx,dy,dz)||1;dx/=n;dy/=n;dz/=n;
        }
      }
    }
    const r=BR+.009;
    this.palmTo(h,x+r*dx,y+r*dy,z+r*dz,-dx,-dy,-dz,w);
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
      const swap=V || an.act || bl.from!==h;   // 換手接球：手是橫著過來的，讓的距離短一點
      bl.dy=arrived?Math.min(swap?4.6:5.6,bl.arc.vy):0;
      bl.cu=arrived && !V?swap?.55:0:1;bl.ct=0;
    }
    bl.ct=(bl.ct||0)+dt;
    // 接住往上彈的球：手跟著球往上讓一段，速度慢慢收掉，再往下推。以前球一碰到手就停住，看起來像被手吸住。
    // 真人（比賽影片一格一格量）從碰到球到球不再往上約 0.1 秒、十幾公分
    bl.cu=Math.min(1,(bl.cu??1)+dt/.20);
    // A reposition can be followed by sprint on the very first tick.
    // There is then no old world-space grip from which to interpolate.
    // Start at this hand, just as a stationary hold does on a fresh stance.
    if(this.fr_ && !arrived && !an.act && this.body.c.build?.parts){
      bl.x=q[0];bl.y=q[1];bl.z=q[2];
      bl.dx=an.vx||0;bl.dy=0;bl.dz=an.vz||0;
    }
    // Critically damped hand pressure, initialized with the incoming
    // velocity. Integrate in seconds so the cushioning is independent
    // of frame rate and small, noisy wrist rotations cannot steer the ball.
    // 上下讓得慢、左右照樣收得快（換手時橫著飛過來的球不能把手帶著跑）
    const rate=V?33:bl.soft>0?37:44,e=Math.exp(-rate*dt);
    const ry=V?rate:lerp(SET_.cush??(9+6*smooth(.3,2.5,len2(an.vx||0,an.vz||0))),rate,bl.cu*bl.cu),ey1=Math.exp(-ry*dt);
    const vx=an.vx||0,vz=an.vz||0;
    const ex=bl.x-q[0]+vx*dt,ey=bl.y-q[1],ez=bl.z-q[2]+vz*dt;
    const ux=bl.dx-vx+rate*ex,uy=bl.dy+ry*ey,uz=bl.dz-vz+rate*ez;
    let x=q[0]+e*(ex+dt*ux),y=q[1]+ey1*(ey+dt*uy),z=q[2]+e*(ez+dt*uz);
    const P=this.body.P,sh=(h?B.RArm:B.LArm)*3;
    const ax=x-P[sh],ay=y-P[sh+1]+.137,az=z-P[sh+2];
    const l=len3(ax,ay,az),reach=this.aA+this.aB+.034;
    if(l>reach && !arrived){
      const m=Math.min(l-reach,dt*2.6)/l;
      x-=ax*m;y-=ay*m;z-=az*m;
    }
    if(this.catchDriveT>0){
      const cx=x-bl.x,cy=y-bl.y,cz=z-bl.z;
      const d=len3(cx,cy,cz),max=(5+1.7*smooth(.26,.17,this.catchDriveT))*dt;
      if(d>max){
        x=bl.x+cx*max/d;y=bl.y+cy*max/d;z=bl.z+cz*max/d;
      }
    }
    // x/y/z already start at the last projected position. Applying the
    // old torso offset a second time would propel the ball sideways.
    this.bo.fill(0);
    this.clearBall(x,y,z,dt);
    bl.dx=vx+e*(bl.dx-vx-rate*dt*ux);
    bl.dy=ey1*(bl.dy-ry*dt*uy);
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
  // 手已經在往下推、馬上就要離手：球先走，手再跟著送完。離手到回來約 0.28 秒（真人），以前只有 0.18 秒，球像被彈簧拉著
  earlyPush(i,c,h){
    const {an,bl,db}=this;
    if(an.act || bl.fly || bl.src!=='d' || bl.h!==h || this.catchDriveT>0 || this.fr_ || !(bl.ct>.15) || bl.dy>-.7 || (an.vx||0)**2+(an.vz||0)**2<.6)return -1;
    const lim=(SET_.early??.055)*30*an.rate;
    for(let j=i+1;j<c.e && j-an.f<=lim;j++)if(db.bs[j]===3 && db.be[j]>=0)return j;
    return -1;
  }
  // 球離手 → 彈地 → 回到（同一隻或另一隻）手：依物理算彈跳，時間對準真人接球的那一刻。球有自己的時間表，來不及的時候晚一點到，不會一格就跳到地上
  startPush(g){
    const bl=this.bl;
    bl.fly=true;bl.up=false;bl.bo=0;bl.tb0=0;bl.pw=0;bl.slow=false;
    bl.from=bl.h<0?g:bl.h;
    this.ev?.('push',bl.from);
  }
  fly(dt, i, c, q) {
    const { an, bl, db, k } = this, v = c.ev[db.be[i]], cf = c.s + v[2], g = (v[3] === 'R' ? 1 : 0) ^ (an.mir ? 1 : 0), j = Math.min(Math.round(cf), c.e - 1), V = an.act && an.act.via, p = db.palmAt(j, an.mir, g, this._pa || (this._pa = new Float32Array(3))); if (V) { p[0] = V.c[0] * (an.mir ? -1 : 1); p[1] = V.c[1] + BR * .95 / k; p[2] = V.c[2]; }
    const t = this.ahead(i, j, p, this._t1 || (this._t1 = [0, 0, 0])); let x1 = t[0], z1 = t[2], y1 = Math.max(BR + .1, t[1] - BR * .95); const Tm0 = (cf - an.f) / 30 / Math.max(.5, an.rate);
    if (!V && Tm0 < .2) { const w = smooth(.2, .06, Tm0), c0 = this.ahead(i, i, db.palmAt(i, an.mir, g, this._pb || (this._pb = new Float32Array(3))), this._t0 || (this._t0 = [0, 0, 0])), h = this.inHand(g, this._ih || (this._ih = new Float32Array(3))); x1 += (h[0] - c0[0]) * w; y1 = Math.max(BR + .1, y1 + (h[1] - (c0[1] - BR * .95)) * w); z1 += (h[2] - c0[2]) * w; }   // 落地前以現在的姿勢修正預估接球點。
    const Tm = Math.max(dt * .5, (cf - an.f) / 30 / Math.max(.5, an.rate)), Tn = Math.max(this.needT(bl.y, y1, bl.fly && bl.up), len2(x1 - bl.x - (an.vx || 0) * Tm, z1 - bl.z - (an.vz || 0) * Tm) / 8);   // 橫向只算球相對於人要移多遠（人在跑，球本來就跟著往前）
    if(!bl.fly){
      // A short clip can reach the next catch pose before a real
      // bounce could return. Once a catch has loaded this palm, play
      // that first bounce on the physical clock instead of skipping
      // the downstroke and carrying the ball through another stride.
      const first=this.catchDriveT>0 && bl.src==='d' && bl.h>=0;
      if(first && this.catchDriveT>Math.min(.025,dt)){
        // Leave one update for release. A fixed 25 ms cut-off can
        // discard six usable wrist samples on a 240 Hz display.
        // Finish rolling over the catch before starting the downstroke.
        // Releasing with the palm underneath drives the fingers through
        // a free ball in the very next sample.
        const last=this.catchHands;
        if(last[3*bl.h+1]-last[7]<.044)return this.dribHand(bl.h,dt,q);
      }
      if(!first && Tm<Tn*.62 && (bl.h<0 || bl.h===g || bl.src!=='d'))
        return this.dribHand(g,dt,q);
      this.startPush(g);
    }
    let Tf=Math.max(Tm,Tn);
    if(!V && !bl.tb0 && !an.act){
      // 自然的力道（推球約每秒五公尺）要多久才回到手上；可以比動作晚一點點接到，但不能吃掉下一段在手上的時間
      const nx=c.ev[db.be[i]+1],hold=nx && nx[1]>v[2]?(nx[1]-v[2])/30/Math.max(.5,an.rate):.3;
      Tf=Math.max(Tf,Math.min(this.needT(bl.y,y1,false,SET_.push??5.1),Tm+Math.min(SET_.late??.075,Math.max(0,hold*.3))));
    }
    if(!bl.tb0)bl.slow=Tf>Math.max(Tm,Tn)+.004;
    bl.to = g; bl.src = 'f'; this.travel(dt, x1, y1, z1, Tf, g, V ? null : { i, c, cross: bl.from !== g });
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
        // A runner may already be accelerating out of the motion clip.
        // Send a straight dribble along the outside of that stride. A
        // hand change still crosses in front of the body as recorded.
        if(!plan.cross && !an.act && v>2.2){
          const r=an.root,dx=an.sim.vx,dz=an.sim.vz,speed=len2(dx,dz);
          if(speed>2.2){
            const nx=dx/speed,nz=dz/speed,side=g?-1:1;
            const x=bx-r.x-dx*tb,z=bz-r.z-dz*tb;
            const w=smooth(2.2,4,speed);
            const f=w*Math.max(0,.27*this.k-x*nx-z*nz);
            const l=w*side*Math.max(0,.405*this.k-side*(x*nz-z*nx));
            bx+=f*nx+l*nz;bz+=f*nz-l*nx;
          }
        }
        if(plan.cross && an.act?.cut?.kind==='xover'){
          // Cross in front of the loaded knee. A straight chord between
          // the two hand samples can hit the outside of the lead shin and
          // deflect behind the hip before the ball even reaches the floor.
          const P=this.body.P,nx=Math.sin(yaw),nz=Math.cos(yaw);
          const x=P[0],z=P[2],k=this.body.c.H/2.14;
          let front=.54*k;
          for(let j=45;j<=63;j+=3){
            if(j===54)continue;
            const gap=(P[j]-x)*nx+(P[j+2]-z)*nz;
            front=Math.max(front,gap+((j===45||j===57)?.305:.257)*k);
          }
          const room=Math.max(0,Math.min(.72*k,front)-(bx-x)*nx-(bz-z)*nz);
          bx+=room*nx;bz+=room*nz;
        }
        this.clearFeet(bx,bz,tb,g,plan);
        if(plan.cross && an.act?.cut?.kind==='xover')frontBounce(plan,this,tb,yaw,G);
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
    // 這一拍本來拍得比動作慢一點，結果開始做招：快一點回到手上，手才不用回頭等球
    const rush=bl.slow && an.act?Math.max(bl.rush||1,1.45):bl.rush;
    if(rush>1){
      const pvx=an.vx||0,pvz=an.vz||0;
      const rs=clamp(12/(Math.hypot(arc.vx-pvx,arc.vy,arc.vz-pvz)||1),1,rush),ex=dt*(rs-1);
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
        if(!arc.via && !an.act && bl.from===g){
          const dx=an.sim.vx,dz=an.sim.vz,speed=len2(dx,dz);
          if(speed>2.2){
            const nx=dx/speed,nz=dz/speed,side=g?-1:1;
            const x=arc.x-sx,z=arc.z-sz,w=smooth(2.2,4,speed);
            const f=w*Math.max(0,.09*this.k-x*nx-z*nz);
            const l=w*side*Math.max(0,.14*this.k-side*(x*nz-z*nx));
            arc.x+=f*nx+l*nz;arc.z+=f*nz-l*nx;
            y1=Math.max(y1,P[sh+1]-(.565-.083*w)*this.k);
          }
        }
        const ax=arc.x-sx,az=arc.z-sz;
        const reach=this.aA+this.aB+(arc.via ? .092 : -.065);
        if(!arc.via)y1=Math.max(y1,P[sh+1]-.565*this.k);
        const dy=clamp(P[sh+1]-y1-.14,0,reach-.09);
        const r=Math.min(1,Math.sqrt(reach*reach-dy*dy)/(len2(ax,az)||1));
        arc.x=sx+ax*r;arc.z=sz+az*r;
        if(!arc.via){
          // 轉身時換手，接球點可能落在自己的腰上：手伸不進身體，接到那一刻手腕會跳過去。往外推到腰旁邊再接
          const hx=P[0]+(an.vx||0)*u,hz=P[2]+(an.vz||0)*u,ox=arc.x-hx,oz=arc.z-hz,d=len2(ox,oz)||1,m=.33*this.k;
          if(d<m){arc.x=hx+ox*m/d;arc.z=hz+oz*m/d}
        }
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
  palmTo(h, x, y, z, nx, ny, nz, w = 1, orient = 1, board=0) {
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
      if(board){
        // Hands high for a rebound, fingers up on either side of
        // the ball. Don't send the fingertips through the carom
        // while turning the palms from the running pose.
        basis(H2,0,h?-1:1,0,1,0,-nx,-ny,-nz);
        qnlerp(H1,0,H1,0,H2,0,board);
      }
      qnlerp(D, o4, T, 12, H1, 0, m); }
    const k3 = k * 3, rx = P[k3], ry = P[k3+1], rz = P[k3+2]; qrot(T, 0, D, o4, p[0], p[1], p[2]); this.armIK(h, lerp(rx, x - T[0], w), lerp(ry, y - T[1], w), lerp(rz, z - T[2], w), 1, w);
    // 手腕彎太多就讓手掌換到球的另一個位置去貼。力道不到十成時，每一輪修正的目標都是「原本手腕位置和目標之間同一個比例的那一點」——不能每修一輪就再往目標靠一次（那樣修正輪數一變，手就跳一下）
    const W = this.wl || WL; for (let it = 0; it < 3; it++) { if (!limitWrist(D, h, W[0], W[1])) break; let X = x, Y = y, Z = z; if (this.inCarry && nx != null) { qrot(T, 0, D, o4, 0, -1, 0); X = x + (nx - T[0]) * BR; Y = y + (ny - T[1]) * BR; Z = z + (nz - T[2]) * BR; } qrot(T, 0, D, o4, p[0], p[1], p[2]); this.armIK(h, lerp(rx, X - T[0], w), lerp(ry, Y - T[1], w), lerp(rz, Z - T[2], w), 1, w); } }
  armIK(h, tx, ty, tz, w = 1, pw = w, reach = .995, outside = 0) {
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
    // For a chase below the glass, first transport the original
    // bend above, then guide the elbow around that *same* ray. A
    // separate pole chosen according to the drop in a single step
    // flips back through the torso when the drop fades to zero.
    if(outside){
      const guide=this.guidePole??=new Float32Array(3);
      if(overheadPole(b,h,tx,ty,tz,guide)){
        const side=guide[0]*dx+guide[1]*dy+guide[2]*dz;
        const x=guide[0]-dx*side,y=guide[1]-dy*side,z=guide[2]-dz*side;
        const radius=len3(x,y,z);
        if(radius>.001){
          const u=dy*oz-dz*oy,v=dz*ox-dx*oz,r=dx*oy-dy*ox;
          const spin=outside*Math.atan2(x*u+y*v+z*r,x*ox+y*oy+z*oz);
          const sn=Math.sin(spin),cs=Math.cos(spin);
          ox=cs*ox+sn*u;oy=cs*oy+sn*v;oz=cs*oz+sn*r;
        }
      }
    }
    const x = (A*A - C*C + d*d) / (2*d), hh = Math.sqrt(Math.max(0, A*A - x*x)), kx = dx*x + ox*hh, ky = dy*x + oy*hh, kz = dz*x + oz*hh, fx = dx*d - kx, fy = dy*d - ky, fz = dz*d - kz, a4 = ia * 4, e4 = ie * 4;
    if (far < 1) { qbetween(T, 0, P[ie*3] - sx, P[ie*3+1] - sy, P[ie*3+2] - sz, kx, ky, kz); T[4] = D[a4]; T[5] = D[a4+1]; T[6] = D[a4+2]; T[7] = D[a4+3]; qmul(H1, 0, T, 0, T, 4); const o = b.c.off; T[4] = D[e4]; T[5] = D[e4+1]; T[6] = D[e4+2]; T[7] = D[e4+3]; qmul(T, 8, T, 0, T, 4); qrot(T, 12, T, 8, o[iw*3], o[iw*3+1], o[iw*3+2]); qbetween(T, 0, T[12], T[13], T[14], fx, fy, fz); qmul(H1, 4, T, 0, T, 8); }
    if (far > 0) { let nx = oy*dz - oz*dy, ny = oz*dx - ox*dz, nz = ox*dy - oy*dx; const n = len3(nx, ny, nz) || 1, s = h ? 1 : -1; nx *= s / n; ny *= s / n; nz *= s / n; const ka = 1 / A, kc = 1 / (len3(fx, fy, fz) || 1); basis(H2, 0, h ? -1 : 1, kx * ka, ky * ka, kz * ka, nx, ny, nz); basis(H2, 4, h ? -1 : 1, fx * kc, fy * kc, fz * kc, nx, ny, nz); if (far < 1) { qnlerp(H1, 0, H1, 0, H2, 0, far); qnlerp(H1, 4, H1, 4, H2, 4, far); } else H1.set(H2); }
    if (!isFinite(kx + ky + kz + dx + dy + dz + d + H1[0] + H1[1] + H1[2] + H1[3] + H1[4] + H1[5] + H1[6] + H1[7])) { if (typeof window !== 'undefined') { window.__nanIK = (window.__nanIK || 0) + 1; if (!window.__nanIKin) window.__nanIKin = { h, t: [tx, ty, tz], w, S: [sx, sy, sz], E: [P[ie*3], P[ie*3+1], P[ie*3+2]], W: [P[iw*3], P[iw*3+1], P[iw*3+2]], Da: [D[a4], D[a4+1], D[a4+2], D[a4+3]], De: [D[e4], D[e4+1], D[e4+2], D[e4+3]], pole: this.pole && [...this.pole], A, C, far, k: [kx, ky, kz], f: [fx, fy, fz], o: [ox, oy, oz], H1: [...H1] }; } return; }   // 算不出來（輸入有壞數字或幾何退化）：這一格手臂維持原樣，不把壞掉的數字寫進骨架
    { for (let i = 0; i < 4; i++) { D[a4+i] = H1[i]; D[e4+i] = H1[4+i]; } qnorm(D, a4); qnorm(D, e4); P[ie*3] = sx + kx; P[ie*3+1] = sy + ky; P[ie*3+2] = sz + kz; P[iw*3] = sx + dx*d; P[iw*3+1] = sy + dy*d; P[iw*3+2] = sz + dz*d; }
  }
  // 伸手（接球、抄截、干擾、封阻）：reach[h] = { x, y, z, w, n:[朝向] }
  reachArms(dt) {
    for (let h = 0; h < 2; h++) {
      const R=contestTarget(this,h,this.reach[h],dt),p=this.rp[h];
      if(R){
        const n=R.local || this.rw[h]<.02 ? 1 : 1-damp(R.hl||.03,dt);
        p[0] += (R.x - p[0]) * n; p[1] += (R.y - p[1]) * n; p[2] += (R.z - p[2]) * n; this.rn[h] = R.n || null;
      }
      this.rw[h]=lerp(R ? R.w : 0,this.rw[h],damp(R ? .05 : this.rhl||.09,dt));
      if(this.rw[h]<=.02)continue;
      const n=this.rn[h],po=this.po[h];
      this.pole=R?.pole || null;
      if(R?.po)this.po[h]=R.po;
      this.palmTo(h,p[0],p[1],p[2],n ? n[0] : null,n && n[1],n && n[2],this.rw[h],R?.o||.8,R?.board);
      this.po[h]=po;
      this.pole=null;
    }
  }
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
    const pickup=bl.on && bl.m==='path' && (this.an.ov?.stroke || this.an.act?.stroke);
    // The fake already blends from the loaded stance into the rising
    // ball. A second full delay can roll the fingers through the ball.
    const pump=bl.on && bl.m==='act' && (this.an.act?.c.n==='pf1' || this.an.act?.c.n==='pf2');
    // When a finishing hand has taken the load the gather itself
    // supplies the damping. A second arm spring can lag by a ball's
    // radius and switch the nearest contact to the back of the hand.
    const lay=bl.on && !bl.fly && this.an.act?.layup && this.an.act.attack ?
      smooth(22,18,this.an.act.ev.rel-this.an.f) : 0;
    // Both hands already follow a loaded free throw. Feeding an
    // unseated sleeve correction back into a full arm spring at 144+
    // Hz can leave the guide behind the elbow for the entire lift.
    const line=bl.on&&bl.m==='act'&&this.an.act?.freeThrow ? this.an.act : null;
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
      const w=(s+2)*3;
      const touch=line ? (h===(line.mir?0:1)?1:smooth(1,4,line.ev.rel-this.an.f)) :
        lay ? lay*smooth(.49,.21,len3(bl.x-P[w],bl.y-P[w+1],bl.z-P[w+2])) :
        bl.on && bl.m==='drib' && (bl.fly?bl.to:bl.h)===h ?
        smooth(.15,.035,bl.fly?bl.T:0)*smooth(.1,.8,this.last[h][6]):
        pickup && pickup.pickup>=0 ? pickup.grips[h].w*.88 :
        pump ? smooth(.1,.7,this.last[h][6]) : 0;
      // The receiving target is already damped. Avoid a second delay
      // while reaching low or giving with the ball after contact.
      const trap=!dunk && !this.fix && !this.rim ?
        (bl.on ? bl.m==='hold'?smooth(0,.115,this.receiveT||0):0 : this.reach[h]?.meet||0) : 0;
      // The pass follow-through is already timed from the solved wrist.
      // A second full spring can fold the elbow as the ball leaves.
      const stroke=this.passFinish;
      const push=stroke?.grips?.[h].start && !this.reach[h] ?
        smooth(0,.054,stroke.age)*(1-smooth(.096,.17,stroke.age)):0;
      // A defender tucking an elbow guides the spring, but has no
      // point of contact to pin. Never mix in an unsmoothed IK pole.
      const guarding=guardHand(this,h);
      const r=this.reach[h],cover=r?.cover!=null;
      const reaching=r?.contest || r?.cup!=null;
      const compact=guarding || reaching || r?.stray;
      // The wrist is still travelling up the flank on the last stride.
      // Don't collapse the hinge to fit a two-handed block's wind-up.
      // Release the guide before a tip or a rebound can load the arm.
      const approach=this.an.act?.chase && !bl.on && !this.an.act.boardGrip ?
        smooth(this.an.act.ev.off+1,this.an.act.ev.off-2,this.an.f) : 0;
      const swingMax=151-17*approach;
      const brace=guarding || cover ? 0 : this.reach[h]?.brace||0;
      const amount=reset ? 0 : !dunk || dunk.two || h===dunk.hand ?
        1-lock-.74*touch-.72*trap-.42*push-.46*brace : 1;
      if((amount>.99 || touch>0 || trap>0 || push>0 || brace>0) && !this.fold && !this.seat){
        const held=this.last[h][6]>.3 || this.rw[h]>.4;
        if(gatherGuide(this,h))changed=true;
        if(clearKit(this,h,held))changed=true;
      }
      if(unfoldElbow(body,h,compact?118:cover?120:swingMax))changed=true;
      if((compact || this.offerArm) && guideElbow(this,h))changed=true;
      const bounce=bl.on && bl.m==='drib' && !this.an.act && !this.catchDriveT;
      const lowScoop=!bl.on && !reset && this.an.act?.floorReach!=null;
      if(bounce && shoulderRoom(this,h))changed=true;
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
            if(amount>0){ armStep(j,len,x,y,z,a,b,c,vx,vy,vz,amount,N3,follow,free||guarding); pu=N3[0];pv=N3[1];pw=N3[2]; }
            vx=pu-a;vy=pv-b;vz=pw-c;a=pu;b=pv;c=pw;
          }
          if(amount>0){
            // 兩步之間（更新率高於 60 Hz 的螢幕）：先算出「下一步會走到哪」，照已經過了幾分之幾步走過去。
            // 目標突然換位置（球剛回到手上）時這一格就開始反應，不用等到下一個 1/60 秒
            if(frac>0){
              armStep(j,len,x,y,z,a,b,c,vx,vy,vz,amount,N3,follow,free||guarding);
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
      const guided=openArm(this,h) && !reset;
      // The two links advance independently between fixed steps.
      // Restore a feasible plane before limiting travel from the last
      // displayed pose, including when a defender stops pointing.
      const sharing=(guided && (guarding || cover || this.offerArm || reaching) || bounce && !reset) &&
        shareRoll(this,h,this.hq0,dt,bounce,guarding);
      const outside=(bounce || guarding) && shoulderRoom(this,h);
      const post=guarding && guideElbow(this,h,true);
      const swing=approach && !reset && h===this.an.act.chase.hand && gatherSwat(this,h,approach,dt);
      const paced=!reset && (guided || bounce || lowScoop || swing) && paceArm(this,h,dt*(guarding ? .954 : guided ? 1 : 1.3));
      if(unfoldElbow(body,h,compact?121:cover?124:swingMax) || paced || outside || sharing || post || swing){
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
    // The final elbow filter swivels the forearm without the palm.
    // Hand the wrist to the rim solver when the carry correction ends.
    const turn=dunk?.grip && !dunk.g ? smooth(.035,.22,this.fixU)*(1-smooth(.32,.48,this.fixU)) : 0;
    // Keep the same arm history when a caught ball settles. Removing
    // the catch spring in one tick used to snap both wrists wide apart.
    // Start settling both elbows before the last reach weight expires.
    const holding=bl.m==='hold' && this.heldCatch && this.receiveT<.085 && !this.an.act;
    const firstPush=(this.catchDriveT>0 && this.sid==='d' || holding) && bl.on && !reset;
    if(!firstPush && !pickup?.pads)for(let h=0;h<2;h++)this.followElbow(h,dt,turn && (dunk.two || h===dunk.hand)?turn:0);
    for(let h=0;h<2;h++){
      const rimHand=dunk?.grip && (dunk.two||h===dunk.hand) && (dunk.g || this.fixU>.14);
      if(!reset && dunk?.load && bl.on && !dunk.g && this.fixU<.25 &&
          followPalm(D,h,palms,dt*.81,true,WL))changed=true;
      if(this.fold || this.seat || this.hook?.[h]){
        if(this.palmCarry)this.palmCarry[h][6]=0;
        continue;
      }
      // Match the wind-up to the forearm before seating the pads. Leave
      // the final reach to the contact solve so the ball stays on time.
      if(!reset && bl.on && bl.m==='path' && !this.reach[h]){
        const stroke=this.an.ov?.stroke || this.an.act?.stroke;
        if(stroke && (stroke.u<.72 || stroke.clip.wingStep || stroke.pickup>=0)){
          const rate=.53+(stroke.clip.wingStep || stroke.pickup>=0?.20:.47)*smooth(.33,.72,stroke.u);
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
      if(!reset && openArm(this,h)){
        if(!this.palmCarry?.[h][6])followPalm(D,h,palms,dt*.68,false,this.wl||WL);
        easeRoll(body,h,palms,dt);
        changed=true;
      }
      if(!reset && (this.reach[h]?.stray || this.an.act?.floorReach!=null) && !bl.on){
        followPalm(D,h,this.hq0,dt*.69,true,this.wl||WL);
        changed=true;
      }
      if(!reset && this.passFinish && rollPassWrist(this,h)){
        limitWrist(D,h,this.wl?.[0]??WL[0],this.wl?.[1]??WL[1]);
        followPalm(D,h,palms,dt*.74,false,this.wl||WL);
        changed=true;
      }
      if(rimHand)continue;
      // A reach sliding down a thigh can span opposite sides of the
      // knee on consecutive ticks. Approach from the displayed hand,
      // then keep the clothing sweep as the last constraint.
      const prior=this.an.act?.floorHands;
      if(prior && !bl.on && !reset && this.easePalm(h,prior,9.6*dt,3*h,true))changed=true;
      // At 90–240 Hz the displayed pose can be partway through a fixed
      // arm step. Feed back only the sweep, preserving the fractional step.
      const start=(h?11:7)*3;
      for(let i=0;i<6;i++)this.armOut[h*6+i]=P[start+i+3]-P[start+i];
      const swept=sweepSleeveless(this,h,this.last[h][6]>.15 || this.rw[h]>.4);
      const leaveHip=this.an.act?.chase && !bl.on && this.an.f<this.an.act.ev.off-2;
      const escape=(leaveHip || dunk?.two && !dunk.g) && clearWaist(this,h);
      if(!swept && !escape)continue;
      if(swept && !reset && !escape && openArm(this,h)){
        easeRoll(body,h,this.hq0,dt);
      }
      changed=true;
      // At the line we will reseat this arm on the leather below.
      if(line&&(h===(line.mir?0:1)||line.ev.rel-this.an.f>=2.5))continue;
      // Feed the corrected direction back into the next frame. Storing
      // the unresolved pose causes repeated spring-back on the next step.
      for(let j=0;j<2;j++)for(let i=0;i<3;i++){
        const a=(h*2+j)*6+i,b=((h?11:7)+j)*3+i;
        const shift=P[b+3]-P[b]-this.armOut[(h*2+j)*3+i];
        history[a+3]+=clamp(shift,-.015,.015)*Math.min(1,n);
        history[a]+=shift;
      }
    }
    if(!bl.on && this.reach[0]?.cover!=null && this.reach[1]?.cover!=null){
      const h=this.reach[0].cover?0:1,s=h?33:21;
      for(let i=0;i<6;i++)this.armOut[h*6+i]=P[s+i+3]-P[s+i];
      if(separateCover(this,h)){
        changed=true;
        for(let i=0;i<6;i++){
          const r=12*h+(i<3?i:i+3);
          const d=P[s+i+3]-P[s+i]-this.armOut[h*6+i];
          history[r]+=d;history[r+3]+=clamp(d,-.012,.012)*Math.min(1,n);
        }
      }
    }
    if(firstPush){
      // Unload the guide hand from the same catch. Keep the elbow on
      // its arc as the wrist rolls over the top of the first bounce.
      for(let h=0;h<2;h++){
        this.limitPalmTurn(h,dt,17,1);
        this.easePalm(h,this.catchHands,(bl.fly?8:holding?5.2:6.8)*dt,3*h);
        this.followElbow(h,dt,.85);
        this.limitPalmTurn(h,dt,18,1);
        limitWrist(D,h,WL[0],WL[1]);
        // Carry the two-link guard through the final settling step too.
        // A wrist at its anatomical stop can otherwise snap back on
        // the first tick after receiveT expires.
        this.easeCatchArm(h,dt);
      }
      changed=true;
    }
    if(!reset && this.reach[0]?.returnFrom){
      // At the line either wrist can be coming out of a rest pose.
      // Keep the elbow on a smooth arc while rotating both palms in.
      for(let h=0;h<2;h++){
        const prev=this.reach[h]?.returnFrom;
        if(!prev)continue;
        if(this.limitPalmTurn(h,dt,15,1)){
          limitWrist(D,h,WL[0],WL[1]);changed=true;
        }
        if(this.easePalm(h,prev,5.6*dt,0,true))changed=true;
      }
    }
    const finish=this.passFinish,release=finish?.clip?.releaseGrip;
    if(release && (finish.kind==='behind'||finish.shovel)){
      // Coasting through a soft release leaves the running shoulder
      // ahead of the wrist. Let the elbow finish extending before the
      // clip blends out, so it never has to catch up in a single frame.
      const speed=finish.shovel?lerp(finish.coast,10.15,smooth(.05,.104,finish.age)):8.3;
      if(this.easePalm(finish.hand,release,speed*dt,0,finish.shovel))changed=true;
      this.palm(finish.hand,release);
    }
    if(!(this.an.act?.scoopGrip && bl.on && bl.m==='path') && (this.an.act?.jumpShot || this.an.act?.layup || this.an.act?.freeThrow) && this.rollShotHands(dt,reset))changed=true;
    if(dunk?.load && bl.on && !dunk.g && !reset)this.carryIntoRim(dunk,palms,dt);
    for(let i=0;i<4;i++){
      palms[i]=D[B.LHand*4+i];
      palms[i+4]=D[B.RHand*4+i];
    }
    if(this.an.act?.floorBend && !bl.on){
      const last=this.an.act.floorHands??=new Float32Array(6);
      this.palm(0,last);this.palm(1,last,3);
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
            // The drop is predicted and already smoothed. Gradually
            // allow the same shoulder and elbow speed as on the
            // gather, keeping the wrist and acceleration limits.
            const gather = ball ? 1 : this.reach[h]?.catchUp || 0;
            const ceiling = this.receiveT ? .19 : j ? .29+.055*gather : .215+.04*gather;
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
      // The scapula also needs the current target. Preview it from
      // the current shoulder; the actual reach uses its final position.
      const wx=P[w],wy=P[w+1],wz=P[w+2],intent=this.reach[h];
      const reach=intent?.contest || intent?.anchor!=null ? contestTarget(this,h,intent,0) : intent;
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
      let lift=limited+clamp((.38*raise-limited)*.38,-.092,.135);
      let glide=forward+clamp((.34*extend-forward)*.34,-.12,.14);
      const pursuit=this.an.act?.chase;
      if(pursuit && lift>.205){
        // The captured two-hand block shrugs both clavicles even if
        // only one wrist is going up. Let the other scapula roll
        // forward for balance, leaving space for a head turn.
        // The active shoulder needs room to protract when swinging
        // across the air in front of the shirt.
        const span=h===pursuit.hand ? .186 : .080;
        lift=.205+span*Math.tanh((lift-.205)/span);
      }
      const catchOnWayDown=this.an.act?.boardGrip;
      if(catchOnWayDown){
        // The airborne clip still reaches for a shot above the head.
        // As the ball comes down, let the clavicle follow the new grip
        // and clear the ear instead of holding a shrug until landing.
        const b=this.bl;
        const high=((b.x-P[s])*ux+(b.y-P[s+1])*uy+(b.z-P[s+2])*uz)/length;
        const gather=smooth(.009,.182,catchOnWayDown.t)*(1-smooth(.38,.92,high));
        lift=lerp(lift,.115+.20*smooth(-.32,.48,high),gather);
        glide=lerp(glide,.19,gather);
      }
      const i=h*2,reset=fresh||!prev||dt<=0||dt>.08;
      const a=state[i]=reset?lift:lerp(state[i],lift,1-Math.exp(-dt*(lift>state[i]?34:23)));
      // The braking stride briefly reverses the ribcage during the
      // gather. Let the clavicle finish protracting through that reversal.
      // Elevation still follows the shooting arm and its release timing.
      const rollRate=this.an.act?.pullUp ? 20 : 29;
      const r=state[i+1]=reset?glide:lerp(state[i+1],glide,1-Math.exp(-dt*rollRate));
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
    const act=this.an.act,contest=act?.chase ? act : null;
    // A scoop brings either shoulder up beside the ear, especially after
    // the ball is deflected. Keep tracking it with the eyes while the
    // upper neck shares the change of direction with the trunk.
    const cradle=act?.layup && this.shoulders;
    let highArm=cradle ? smooth(.21,.38,Math.max(cradle[0],cradle[2])) : 0;
    if(this.landingSight || contest){
      // At high yaw, flexion brings the chin down onto the raised strap.
      // Measure against the actual chest, accounting for different bind axes.
      const {Ai}=body.c;
      qmul(T,0,D,B.UpperChest*4,Ai,B.UpperChest*4);
      qmul(T,4,D,B.Head*4,Ai,B.Head*4);
      qinvmul(T,8,T,0,T,4);
      qrot(T,12,T,8,0,0,1);
      const yaw=Math.atan2(T[12],T[14]);
      const drop=Math.asin(clamp(-T[13],-1,1));
      // As the swatting shoulder comes up beside the jaw, follow the
      // ball with the eyes above that shoulder. Restore downward gaze
      // gradually as the arm comes down. The opposite side stays free.
      let lift;
      if(contest){
        const {ev,chase}=contest,f=this.an.f;
        const toward=chase.hand ? -yaw : yaw;
        highArm=smooth(ev.off-5,ev.off+3,f)*(1-smooth(ev.apex+4,ev.land+1,f));
        const over=smooth(.35,.73,toward)*highArm;
        // A big turn with the chin high puts the back of the head
        // against the other shoulder. Keep tracking with the eyes
        // and bring the head down as the rebound reaches the pocket.
        const settle=contest.boardGrip ? smooth(.065,.28,contest.boardGrip.t) : 0;
        const offset=lerp(.091,-.095,settle);
        const above=clamp(drop+.119,-.29,0);
        lift=clamp(drop+offset,0,.41)*smooth(.50,.95,toward)*highArm
          +above*Math.max(over,settle);
      }else lift=Math.max(0,drop-.16)*smooth(.62,1.18,Math.abs(yaw))*this.landingSight;
      if(Math.abs(lift)>.0001){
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
    balanceGaze(D,highArm);
    // Support the head between both shoulders. A turn can bring
    // either the nape or the chin down into the opposite binding.
    // Centre lateral tilt in the chest frame with a small allowance
    // for turning the head upward. Use the existing cervical filter.
    if((contest || cradle) && this.shoulders){
      const collar=this.S?.collar,margin=collar?.jaw||0;
      const load=smooth(.13-.24*margin,.276-.43*margin,Math.max(this.shoulders[0],this.shoulders[2]));
      if(load>0){
        const chest=B.UpperChest*4,head=B.Head*4,{Ai}=body.c;
        qmul(T,0,D,chest,Ai,chest);
        qmul(T,4,D,head,Ai,head);
        qinvmul(T,8,T,0,T,4);
        qrot(T,12,T,8,0,0,1);
        // At eye level a yaw still puts the nape over the far shoulder.
        // Share the turn with at most six degrees of lean. Ease back
        // at high yaw so neither the nape nor jaw bunches the binding.
        const turn=T[12];
        // As the face turns over the binding, roll the jaw clear.
        // Stay neutral looking ahead or with the arms at rest.
        const jaw=margin*smooth(.58,.81,Math.abs(turn));
        const nape=(collar?.nape||0)*smooth(.117,.395,Math.abs(turn));
        const bias=lerp(.014*turn,.106*Math.tanh(2.56*turn),smooth(.912,.647,Math.abs(turn)))
          +Math.sign(turn)*(nape-jaw);
        // As one shoulder follows the swat above the other, counter
        // the shrug by up to four degrees. Moving both shoulders by
        // the same amount must leave the centre of the neck alone.
        const difference=this.shoulders[2]-this.shoulders[0];
        const aim=bias+.067*Math.tanh(13*difference)*smooth(.39,.76,Math.abs(turn));
        qrot(T,12,T,8,0,1,0);
        const bend=load*clamp(Math.atan2(T[12],T[13])-aim,-.29,.29);
        qrot(T,4,T,0,0,0,1);
        for(const j of [B.Neck,B.Head]){
          qaxis(T,0,T[4],T[5],T[6],bend*(j===B.Head?1:.47));
          qmul(D,j*4,T,0,D,j*4);
        }
      }
    }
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
    // Track the cutter through the change of direction. A defender
    // coming out of contact has already turned the ribs the other way.
    const sight=this.an.squeeze?.w || this.an.goal?.openPick || this.an.goal?.brace || 0;
    const e = damp(.09-.037*sight, dt); this.ly = lerp(clamp(ty, -1.3, 1.3), this.ly, e); this.lp = lerp(tp, this.lp, e); let H = this.hd; { const h = this.hs || (this.hs = [0, 0, 0]), q = damp(.055, dt); for (let i = 0; i < 3; i++) h[i] = lerp(H ? H[i] : 0, h[i], q); H = Math.abs(h[0]) + Math.abs(h[1]) + Math.abs(h[2]) > .004 ? h : null; } if (Math.abs(this.ly) + Math.abs(this.lp) < .01 && !H) return;
    for (const [j, w] of [[nk, .42], [hd, .58]]) { const v_ = j === hd ? 1 : w, a = (this.ly + (H ? H[1] : 0)) * v_, pch = (-this.lp + (H ? H[0] : 0)) * v_; qrot(T, 0, D, hd*4, 1, 0, 0); const ax = T[0], az = T[2], l = len2(ax, az) || 1; T[0] = 0; T[1] = Math.sin(a / 2); T[2] = 0; T[3] = Math.cos(a / 2); const s = Math.sin(pch / 2); T[4] = ax / l * s; T[5] = 0; T[6] = az / l * s; T[7] = Math.cos(pch / 2); qmul(T, 8, T, 0, T, 4); if (H && H[2]) { qrot(T, 0, D, hd*4, 0, 0, 1); const s2 = Math.sin(-H[2] * v_ / 2); T[4] = T[0] * s2; T[5] = T[1] * s2; T[6] = T[2] * s2; T[7] = Math.cos(H[2] * v_ / 2); qmul(T, 0, T, 4, T, 8); T[8] = T[0]; T[9] = T[1]; T[10] = T[2]; T[11] = T[3]; } T[12] = D[j*4]; T[13] = D[j*4+1]; T[14] = D[j*4+2]; T[15] = D[j*4+3]; qmul(D, j*4, T, 8, T, 12); qnorm(D, j*4); if (j === nk) { const o = b.c.off; qrot(T, 0, D, nk*4, o[hd*3], o[hd*3+1], o[hd*3+2]); P[hd*3] = P[nk*3] + T[0]; P[hd*3+1] = P[nk*3+1] + T[1]; P[hd*3+2] = P[nk*3+2] + T[2]; } }
  }
}
