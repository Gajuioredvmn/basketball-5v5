import {len2,len3} from './skel.js';
import {rangeRate} from './shot-form.js';
import {footwork,swingStep,passStep,driveKnee} from './footwork.js';
import {footprint,seatShoe} from './sole.js';
import {duelBase, guardBase, guardStep} from './duel-stance.js';
import {screenBase, screenKnee, screenFoot, shuffleStep, trailHeight, avoidSole} from './screen-stance.js';
import {articulate} from './expression-motion.js';
import {loadStep,aimKnee,chaseYaw} from './chase-step.js';
import {wearPersona,wearShot} from './persona.js';
import {shareLean, shiftWeight, legState, finishLeg, steadySole, clearCuffs, separateSteps, startLanding, gatherBase} from './body-motion.js';
// 角色動作核心：模擬移動 → 動作匹配 → 慣性銜接 → 腳鎖地（IK）
import { NB, B, PARENT, LEG, clamp, lerp, smooth, wrap, damp, qmul, qmulinv, qrot, qnlerp, qnorm, qlog, qexp, qbetween, qaxis } from './skel.js';
import { FEAT } from './mocap.js';
const _A = [0, 0, 0, 0], T = new Float32Array(16), Q = new Float32Array(FEAT), Q1 = new Float32Array(FEAT), V3 = new Float32Array(3), V2 = new Float32Array(2);
export const MM = { yr: 9.5, tail: 12, dwell: .30, k: .60, b: 1.5, op: 1.5, or: 12, land: .15, hold: .20, am: 8, dec: 7, sw: 1, rh: .18, min: .13, sv: .5, hh: .18, pa: 6, fq: 1, ph: .28, pl: .20, clr: .045, bk: .55, aw: 20, bal: 1, wake: .18, hurry: .42, sink: .052, W: [1, 1.2, 1.2, 1.4, 1.4, 0, 0, 0], dbg: typeof location !== 'undefined' && /[?&]manual/.test(location.search) }; if (typeof window !== 'undefined') window.MM = Object.assign(MM, window.MM0 || {});
// 騰空的時間分配：動作捕捉裡很多上籃、灌籃是「人已經往下掉了才出手」（出手在滯空的七八成處，那時只剩最高點五六成的高度），
// 照搬的話要跳得離譜地高、在空中飄很久，手才搆得到。這裡把出手那一格往最高點拉近：出手前的格子播快一點、出手後（收手、準備落地）播慢一點，
// 整段滯空時間與重力都不變。回傳 [出手在片段進度的哪裡, 改成在時間進度的哪裡]；一般出手早於六成二就不調整。灌籃還要留時間往下壓球，提前到最高點剛過。
export const airWarp = (e, dunk = false) => { if (!e || e.rel == null || e.off == null || e.land == null || !(e.land > e.off)) return null; const u = (e.rel - e.off) / (e.land - e.off); const start = dunk ? .54 : .62; return u > start && u < .97 ? [u, start + (u - start) * (dunk ? .14 : .3)] : null; };
export const airPhi = (w, u) => !w ? u : u <= w[0] ? u * w[1] / w[0] : w[1] + (u - w[0]) * (1 - w[1]) / (1 - w[0]);
// 臨界阻尼彈簧：位置趨近目標
export function spring(s, x, v, goal, hl, dt) { const y = 2.7726 / hl / 2, j0 = s[x] - goal, j1 = s[v] + j0 * y, e = Math.exp(-y * dt); s[x] = e * (j0 + j1 * dt) + goal; s[v] = e * (s[v] - j1 * y * dt); }
// A pass across the stance can step left and throw left even when
// the recorded step used the other arm. Reflect just the local shoulder
// chains. The pelvis, spine, feet and their contact times stay together.
function swapThrowingSide(L){
  for(let i=4*B.LShoulder,j=4*B.RShoulder;i<4*(B.LHand+1);i++,j++){
    const x=L[i],sign=(i%4===1 || i%4===2)?-1:1;
    L[i]=L[j]*sign;
    L[j]=x*sign;
  }
}
const PVD = new Float32Array(2);
export class Animator {
  // Optional state used by transitions and action overlays. Allocate
  // scratch arrays on demand without changing the animator's shape.
  swapArms=false;
  brk; cost; dribGo; fall; over; pinFn; poseQ; pushT; pvH; pvObs; pvOn;
  pvS; reaction; startDrib; stay; yo;
  strideLift=0; standTime=0; extension=0; stanceRoll=0;
  _d; _d2; _od; _os; _overlayParent; _pc; _pd; _up; _wd;
  constructor(db, body, sets, seed = 0) {
    this.db = db; this.b = body; this.sets = sets; this.k = body.c.k; this.t = seed * .013; this.root = { x: 0, z: 0, yaw: 0 }; this.vx = 0; this.vz = 0; this.vy = 0; if (MM.dbg) this.dbg = new Float64Array(8);
    this.sim = { x: 0, z: 0, vx: 0, vz: 0, ax: 0, az: 0, yaw: 0, yr: 0 }; this.goal = { vx: 0, vz: 0, yaw: null, tx: null, tz: null, hl: .2, acc: 1 };
    this.set = sets.free; this.f = sets.free.id[0] % db.N; this.mir = false; this.rate = 1; this.stride = 1; this.srch = 0; this.want = false;
    const S = () => ({ L: new Float32Array(NB * 4), h: new Float32Array(3), rx: 0, rz: 0, ry: 0, c0: 0, c1: 0 }); this.a = S(); this.n = S(); this.p0 = S(); this.p1 = S();
    this.ro = new Float32Array(NB * 3); this.rv = new Float32Array(NB * 3); this.ho = new Float32Array(3); this.hv = new Float32Array(3); this.rvo = new Float32Array(4);   // 慣性銜接的偏移量
    this.feet = [0, 1].map(() => ({ lock: false, lx: 0, lz: 0, ly: 0, ox: 0, oy: 0, oz: 0, vx: 0, vy: 0, vz: 0, block: false, px: 0, pz: 0 })); this.drop = 0; this.dropV = 0; this.hl = .1; this.air = 0; this.lift = 0; this.act = null; this.switches = 0; this.airH = 0; this.lift = 0; this.ov = null; this.lock = null;
    const c = body.c, o = c.off; this.rightA=Math.abs(o[B.RLeg*3+1]); this.rightB=Math.abs(o[B.RFoot*3+1]); this.lenA = len3(o[B.LLeg*3], o[B.LLeg*3+1], o[B.LLeg*3+2]); this.lenB = len3(o[B.LFoot*3], o[B.LFoot*3+1], o[B.LFoot*3+2]); this.db.sample(this.f, this.mir, this.a);
  }
  place(x, z, yaw) {
    this.screenLoad=this.ribTurn=0;
    this.squeeze=null;
    this.screenStance=null;
    this.slideStep=this.trailRise=0;
    this.goal.brace=0;
    // The pivot step stores its planted foot in world coordinates. A
    // new placement invalidates that anchor even if we keep possession.
    this.pvOn=false; this.pvH=-1; this.pvS=null;
    this.receiveLow=this.receiveDrop=this.strideLift=this.standTime=this.extension=this.stanceRoll=0; this.stepLayer=null; this.balance?.fill(0); this.load=this.hit=this.contacts=this.landing=this.flow=null; this.imp=this.impV=0; this.bx=this.bz=0; for(const f of this.feet){f.pole=f.track=f.motion=f.sole=null;f.cuffTurn=f.open=f.unwind=f.stepTurn=f.stepYaw=f.swingRate=0;} Object.assign(this.root, { x, z, yaw }); Object.assign(this.sim, { x, z, yaw, vx: 0, vz: 0, ax: 0, az: 0, yr: 0 }); for (const f of this.feet) { f.lock = f.on = f.con = false; f.st = null; f.held = 0; f.ox = f.oy = f.oz = f.vx = f.vy = f.vz = 0; f.px = x; f.pz = z; } /* 腳的位置記憶也要清掉：不清的話移位之後兩條腿會往原來的地方伸過去，好幾步才收回來 */ this.ro.fill(0); this.rv.fill(0); this.ho.fill(0); this.hv.fill(0); this.rvo.fill(0); this.dvx = this.dvz = 0; this.vx = this.vz = 0; this.fresh = true; this.want = true; }
  // ---- 模擬：把目標速度變成平順的移動軌跡 ----
  stepSim(s, dt, pred) { const g = this.goal; let vx = g.vx, vz = g.vz;
    if (g.tx != null) { const dx = g.tx - s.x, dz = g.tz - s.z, d = len2(dx, dz), sp = Math.min(len2(vx, vz), Math.sqrt(2 * (g.brk || 5.5) * Math.max(0, d - .04)), d * 3.2); if (d > .02) { vx = dx / d * sp; vz = dz / d * sp; } else vx = vz = 0; }
    const hl = g.hl, y = 2.7726 / hl / 2, e = Math.exp(-y * dt);
    const x0 = s.vx - vx, x1 = s.ax + x0 * y, z0 = s.vz - vz, z1 = s.az + z0 * y;
    _A[0] = e * (x0 + x1 * dt) + vx;
    _A[2] = e * (s.ax - x1 * y * dt);
    _A[1] = e * (z0 + z1 * dt) + vz;
    _A[3] = e * (s.az - z1 * y * dt);
    const ux = _A[0] - s.vx, uz = _A[1] - s.vz, um = len2(ux, uz), sv = len2(s.vx, s.vz), bk = um > 1e-6 && sv > .3 ? Math.max(0, -(ux * s.vx + uz * s.vz) / (um * sv)) : 0, lim = ((g.am || MM.am)+(g.gather && g.gatherBrake>0 ? 5.6*g.gatherBrake : 0)) * (1 + MM.bk * bk) * dt, q = um > lim ? lim / um : 1; const nvx = s.vx + ux * q, nvz = s.vz + uz * q; s.x += (s.vx + nvx) * .5 * dt; s.z += (s.vz + nvz) * .5 * dt; s.vx = nvx; s.vz = nvz; if (q < 1) { s.ax = ux * q / dt; s.az = uz * q / dt; } else { s.ax = _A[2]; s.az = _A[3]; }   // 真人加減速有極限，不會瞬間起步、瞬間停
    const sp = len2(s.vx, s.vz); let gy = g.yaw; if (gy == null) gy = sp > .5 ? Math.atan2(s.vx, s.vz) : s.yaw; if (len2(g.vx, g.vz) > .5 && g.yaw == null && sp > .25) gy = Math.atan2(s.vx * .6 + g.vx * .4, s.vz * .6 + g.vz * .4);
    const yh = g.yhl || .17, yy = 2.7726 / yh / 2, d0 = wrap(s.yaw - gy), d1 = s.yr + d0 * yy, ey = Math.exp(-yy * dt); s.yaw = gy + ey * (d0 + d1 * dt); s.yr = ey * (s.yr - d1 * yy * dt); }
  query(S) {   // 組出搜尋特徵：目前腳的狀態（取自資料庫目前這格）＋未來軌跡
    const db = this.db, r = this.root, s = { ...this.sim }, k = this.k * this.stride; db.feat(clamp(Math.round(this.f), 0, db.N - 1), this.mir, Q, 0); if (this.poseQ) { Q.set(this.poseQ, 12); }
    if (MM.fq && !this.fresh) { const c = Math.cos(r.yaw), n = Math.sin(r.yaw), kk = this.k; for (let h = 0; h < 2; h++) { const F = this.feet[h]; if (!F.lock || !F.on) continue; this.clipToe(h, V3); const dx = clamp((F.lx - V3[0]) / kk, -.4, .4) * MM.fq, dz = clamp((F.lz - V3[1]) / kk, -.4, .4) * MM.fq; Q[12+h*3] += c * dx - n * dz; Q[14+h*3] += n * dx + c * dz; Q[18+h*3] *= .4; Q[20+h*3] *= .4; } }   // 用「腳現在真正踩在哪」去找下一段，換過去時腳不用再挪
    const cs = Math.cos(r.yaw), sn = Math.sin(r.yaw), ex = s.x - r.x, ez = s.z - r.z; let t = 0;
    for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) this.stepSim(s, .1111, true); const dx = s.x - r.x - ex * .5, dz = s.z - r.z - ez * .5; Q[i*2] = (cs * dx - sn * dz) / k; Q[i*2+1] = (sn * dx + cs * dz) / k; const d = wrap(s.yaw - r.yaw); Q[6+i*2] = Math.sin(d); Q[7+i*2] = Math.cos(d); }
    if (this.startDrib) { Q[27] = .95; Q[28] = -.8; Q[29] = Math.sin(2.5); Q[30] = Math.cos(2.5); this.startDrib = 0; } return db.norm(S, Q);
  }
  // 要不要換到別的動作：現在這段還合適就繼續播（少換＝腳步完整、不會一直抖），明顯更合適或快播完才換
  trySearch(force) { const db=this.db; db.bias=this.persona && !this.recv && !this.goal.meet && this.set!==this.sets.recv && !globalThis.NOPERS && !globalThis.NOBIAS ? this.persona.bias : null; /* 接球的時候腳步要剛好對上球，不照個人偏好挑 */ try { this.pickClip(force); } finally { db.bias=null; } }
  pickClip(force) {
    const db = this.db, S = this.set, N = db.N, me = clamp(Math.round(this.f), 0, N - 1), c = db.clips[db.cid[me]], dry = (S === this.sets.dribL || S === this.sets.dribR) && !(this.bq && this.bq.fly) && (!db.bs[me] || !db.bs[Math.min(me + 2, c.e - 1)]), end = dry || this.f > c.e - 3, mm = this.mir, at = S.pos.get(me + (mm ? N : 0)), age = this.t - (this.swT ?? -9);
    if (this.dribGo && (S === this.sets.dribL || S === this.sets.dribR)) {   // 開始運球：接到球一動就要把球放到地上，不能拿著走。直接換到「手正要把球往下送」的那一格，球在 0.1 秒左右就離手
      this.dribGo = 0; this.query(S); const hd = this.bq ? this.bq.h : -1, pick = (mx, mn) => db.search(S, Q, 1e9, id2 => { const m = id2 >= N, f = id2 % N, b = db.bs[f], k = db.be[f]; if (!b || b >= 3 || k < 0) return true; const c2 = db.clips[db.cid[f]], rem = c2.s + c2.ev[k][0] - f; if (rem < mn || rem > mx || f > c2.e - 8) return true; return hd >= 0 && (m ? 3 - b : b) - 1 !== hd; });
      let [k] = pick(6, 3); if (k < 0) [k] = pick(9, 2); if (k >= 0) { const d = S.id[k]; if (MM.dbg) this.why = ['開始運球', c.n, 0, 0]; this.swT = this.t; this.outT = null; this.jump(d % N, d >= N); return; } }
    if (!this.fresh && !end && age < MM.min) return; this.query(S); let base = 1e9;
    if (at != null) this.outT = null; else if (this.outT == null || this.outS !== S) { this.outT = this.t; this.outS = S; }
    if (!end && !this.fresh) { const young = age < MM.dwell; let own; if (at != null) own = db.cost(S, Q, at); else { db.feat(me, mm, Q1, 0); db.norm(S, Q1); own = 0; for (let d = 0; d < FEAT; d++) { const x = Q1[d] - Q[d]; own += x * x; } } if (db.bias) own += db.bias[db.cid[me]]; base = own * (young ? MM.k * .6 : MM.k) - (young ? MM.b * 2 : MM.b); if (at == null) base += MM.op + (this.t - this.outT) * MM.or; }   // 不在目前這組裡（例如剛停下來、剛轉成防守）：不硬切，等到有順的銜接點再換，越久越想換
    const g = this.goal, still = g.vx * g.vx + g.vz * g.vz < .02 && this.sim.vx * this.sim.vx + this.sim.vz * this.sim.vz < .2, cm = this.sets.calm;   // 要站定時，只挑「接下來也站著」的格子，才不會剛停又被帶著走
    const bq = this.bq && !this.fresh && (S === this.sets.dribL || S === this.sets.dribR) ? this.bq : null, rt = clamp(this.rate, .85, 1.3), myRel = bq && !bq.fly && db.bs[me] > 0 && db.bs[me] < 3 && db.be[me] >= 0 ? c.s + c.ev[db.be[me]][0] - me : -1, clash = bq && ((m, f, lax) => { const b = db.bs[f], c = db.clips[db.cid[f]]; if (b < 3) { const h = (m ? 3 - b : b) - 1; if (!bq.fly && myRel >= 0 && !end) { const k2 = db.be[f]; if (k2 < 0 || c.s + c.ev[k2][0] - f > myRel + 2) return true; } return bq.fly ? bq.T > (lax ? .16 : .09) || h !== bq.to : bq.h >= 0 && h !== bq.h; } const v = c.ev[db.be[f]], rem = (c.s + v[2] - f) / 30 / rt, to = (v[3] === 'R' ? 1 : 0) ^ (m ? 1 : 0), fr = (v[1] === 'R' ? 1 : 0) ^ (m ? 1 : 0); return bq.fly ? to !== bq.to || (lax ? rem < bq.T - .12 : Math.abs(rem - bq.T) > .07) : rem < (lax ? .16 : .22) || bq.h >= 0 && fr !== bq.h; });   // 運球：換過去的那一格，球要在同一隻手上（或同樣在半空中、差不多時間會回到手上），球才不會突然跳
    // 反過來：想走、目前這格接下來卻都站著，而且身體已經落後目標 0.1 公尺以上（等於在原地等）超過 0.18 秒（要快跑時 0.08 秒）：不再等「更合適」的，
    // 直接在會走的格子裡挑一個真的往那個方向去、姿勢又最接近的。不然慢慢走、往斜的方向走時，站著的格子分數一直比較好，人就卡在原地
    const gs = len2(g.vx, g.vz), lagging = !still && !force && MM.wake && gs > .8 && !this.lock && len2(this.sim.x - this.root.x, this.sim.z - this.root.z) > .1 && !(this.pushT > 0) && (cm[me] || this.astray(me, mm, g.vx / gs, g.vz / gs));
    if (!lagging) this.waitT = null; else if (this.waitT == null) this.waitT = this.t; else if (this.t - this.waitT > (gs > 2.2 ? MM.wake * .45 : MM.wake)) {   // 要快跑的時候少等一點
     
      const cy = Math.cos(this.root.yaw), sy = Math.sin(this.root.yaw), ux = g.vx / gs, uz = g.vz / gs, D = this._wd || (this._wd = {}), away = id2 => { const m = id2 >= N, f = m ? id2 - N : id2; if (cm[f]) return true; if (clash && clash(m, f, true)) return true; db.rootDelta(f, Math.min(f + 14, db.clips[db.cid[f]].e - 1), m, D); const d = (cy * D.x + sy * D.z) * ux + (-sy * D.x + cy * D.z) * uz; return d < need || d < aim * len2(D.x, D.z); };
      let need = g.sharp && !clash && gs > 3 && !globalThis.NOUR ? Math.min(.62, .14 * gs) : g.meet && !clash && gs > 1.4 && !globalThis.NOMT ? Math.min(.36, .10 * gs) : .1, aim = g.sharp ? .88 : .7, [w, wc] = db.search(S, Q, 1e9, away); if (w < 0 && need > .1) { need = .1; aim = .7; [w, wc] = db.search(S, Q, 1e9, away); }   /* 要快跑：挑半秒內真的跨得出去的片段，不挑慢慢起步的 */ if (w >= 0) { const d = S.id[w]; if (MM.dbg) this.why = ['該走了', c.n, 0, +wc.toFixed(1)]; this.waitT = null; this.swT = this.t; this.outT = null; this.jump(d % N, d >= N); return; }
    }
    const calmSkip = (end || this.fresh) && !still ? null : id2 => { const m = id2 >= N, f = m ? id2 - N : id2; return still && !cm[f] || !end && !this.fresh && m === mm && Math.abs(f - me) < 9; }; let [k, cost] = db.search(S, Q, base, !clash ? calmSkip : id2 => clash(id2 >= N, id2 % N) || !!calmSkip && calmSkip(id2)); if (clash && k < 0 && end) { [k, cost] = db.search(S, Q, base, id2 => clash(id2 >= N, id2 % N, true) || !!calmSkip && calmSkip(id2)); if (k < 0) [k, cost] = db.search(S, Q, base, calmSkip); }   // 找不到球剛好對得上的：先放寬時間（球可以快一點慢一點），真的沒有才不管球 this.cost = cost;
    // 要站定了卻還在播會走的片段、又找不到更合適的：不等它播完（也不接到另一段會走的），直接換到站著的片段——球對不上手就放寬，真的沒有才不管球。
    // 不然搖桿放開後人還會被動作帶著一直往前走（站著運球時最明顯：一路走到禁區、頂著防守者擠）
    if (k < 0 && still && !cm[me] && (end || age > .3)) { const calmOnly = id2 => !cm[id2 % N]; let r2 = clash ? db.search(S, Q, 1e9, id2 => clash(id2 >= N, id2 % N, true) || calmOnly(id2)) : db.search(S, Q, 1e9, calmOnly); if (r2[0] < 0 && clash) r2 = db.search(S, Q, 1e9, calmOnly); if (r2[0] >= 0) { const d = S.id[r2[0]]; if (MM.dbg) this.why = ['要站定', c.n, 0, +r2[1].toFixed(1)]; this.swT = this.t; this.outT = null; this.jump(d % N, d >= N); return; } }
    if (k < 0 && still && end) { this.f = Math.min(this.f, c.e - 2); const r2 = db.search(S, Q, 1e9); if (r2[0] >= 0) { const d = S.id[r2[0]]; this.swT = this.t; this.jump(d % N, d >= N); } return; }
    if (k >= 0) { const d = S.id[k]; if (MM.dbg) this.why = [this.fresh ? '剛開始' : end ? '片段播完' : at == null ? '換狀態' : '更合適', c.n, +(base).toFixed(1), +cost.toFixed(1)]; this.swT = this.t; this.outT = null; this.jump(d % N, d >= N); } else if (end) this.f = Math.min(this.f, c.e - 2);
  }
  // 目前這段接下來 0.7 秒（22 格）會把人帶到哪：往目標方向走不到 0.25 公尺、或大半是往旁邊走，就算走錯了。原地轉身再跨步出去的片段看得到後半段的跨步，不會被誤判
  astray(f, m, ux, uz) {
    const db = this.db, D = this._wd || (this._wd = {}), cy = Math.cos(this.root.yaw), sy = Math.sin(this.root.yaw); db.rootDelta(f, Math.min(f + 22, db.clips[db.cid[f]].e - 1), m, D);
    const d = (cy * D.x + sy * D.z) * ux + (-sy * D.x + cy * D.z) * uz; return d < (this.goal.meet && !globalThis.NOMT ? Math.max(.25, Math.min(.62, .22 * len2(this.goal.vx, this.goal.vz))) : .25) || d < (this.goal.sharp ? .8 : .5) * len2(D.x, D.z);
  }
  // 運球招式：type＝x 體前換手、l 胯下、b 背後、s 轉身；hand＝目前運球手（0 左 1 右）
  move(type, hand) { const S = this.sets.mv[type][hand]; if (!S || !S.n) return false; const q = this.query(S); this.db.bias = this.persona && !globalThis.NOPERS && !globalThis.NOBIAS ? this.persona.bias : null; const [k] = this.db.search(S, q, 1e9); this.db.bias = null; if (k < 0) return false; const N = this.db.N, d = S.id[k], f = d % N, c = this.db.clips[this.db.cid[f]], v = c.ev.find(e => c.s + e[0] > f && e[1] !== e[3]); this.jump(f, d >= N); this.lock = { to: Math.min(c.s + (v ? v[2] : 20) + 5, c.e - 3), c, spin: type === 's' }; this.srch = .1; return v ? (c.s + v[2] - f) / 30 : .5; }
  // 上半身疊加（跑動中傳球、慶祝、抗議…）：下半身維持原本的跑步
  // 正在播的上半身動作要被別的動作蓋掉：把此刻的樣子收進慣性偏移，接著的動作從這個姿勢順順接過去（不會一格就跳掉）
  absorb() { const O = this.ov, { a, b, ro } = this; this.ov = null; if (!O || O.w < .02 || this.fresh) return; const X = this.extra; for (let k = O.arms ? 6 : 1; k <= O.bones; k++) { if (O.skip && O.skip.includes(k)) continue; const q = k * 4; T[0] = b.L[q]; T[1] = b.L[q+1]; T[2] = b.L[q+2]; T[3] = b.L[q+3]; if (X && k <= 3) { qexp(T, 4, -(X.p || 0) / 3, -(X.y || 0) / 3, -(X.r || 0) / 3); qmul(T, 0, T, 4, T, 0); } qmulinv(T, 4, T, 0, a.L, q); qlog(ro, k * 3, T, 4); } }
  overlay(name, o = {}) { const c = this.db.by[name]; if (!c) return; if (this.ov) this.absorb(); const i = c.i || {}, ev = {}; for (const k in i) ev[k] = c.s + i[k]; this.ov = { c, ev, f: c.s + (o.from || 0), to: o.to != null ? c.s + o.to : c.e - 2, mir: !!o.mir, w: 0, rate: o.rate || 1, inT: o.inT || .1, outT: o.outT || .18, yaw: null, done: new Set(), max: o.max ?? 1, bones: o.bones || 13, loop: o.loop, ...o, name }; this.ov.f = c.s + (o.from || 0); this.ov.to = o.to != null ? c.s + o.to : c.e - 2; return this.ov; }
  stepOverlay(dt) { const O = this.ov; if (!O) return; O.f += dt * 30 * O.rate; for (const k in O.ev) if (!O.done.has(k) && O.f >= O.ev[k]) { O.done.add(k); O.on && O.on(k, O); } if (O.lp) { if (O.hold > 0) { O.hold -= dt; if (O.f >= O.lp[1]) O.f -= O.lp[1] - O.lp[0]; } else if (O.f >= O.lp[0] && O.f < O.lp[1]) O.f = O.lp[1]; } if (O.f >= O.to) { if (O.loop) O.f = O.c.s + (O.from || 1); else { O.f = O.to; O.out = true; } } O.w = clamp(O.w + (O.out ? -dt / O.outT : dt / O.inT) * O.max, 0, O.max); if (O.out && O.w <= 0) { this.ov = null; O.end && O.end(); } }
  // 換到另一格：把目前姿勢與新姿勢的差（含速度差）記成偏移，之後快速衰減
  jump(f, mir, o, swapArms=false) {
    const { db, a, n, p0, p1 } = this, c0 = db.clips[db.cid[clamp(this.f | 0, 0, db.N - 1)]], c1 = db.clips[db.cid[f]], h = 1; this.switches++;
    db.sample(f,mir,a);
    if(swapArms)swapThrowingSide(a.L);
    if(this.fresh){
      // A placement has no outgoing clip to blend or differentiate.
      this.ro.fill(0);this.rv.fill(0);this.ho.fill(0);this.hv.fill(0);
      this.dvx=this.dvz=0;
    }else{
      db.sample(this.f, this.mir, p0); db.sample(Math.min(this.f + h, c0.e - 1), this.mir, p1); db.sample(Math.min(f + h, c1.e - 1), mir, n); const fps = 30 * this.rate;
      // Measure the inertial offset and angular velocity in the same
      // handedness on both sides of the clip boundary.
      if(this.swapArms){swapThrowingSide(p0.L);swapThrowingSide(p1.L);}
      if(swapArms)swapThrowingSide(n.L);
      for (let k = 0; k < NB; k++) { const q = k*4, v = k*3; qexp(T, 0, this.ro[v], this.ro[v+1], this.ro[v+2]); qmul(T, 4, T, 0, p0.L, q); qmulinv(T, 0, T, 4, a.L, q); qlog(this.ro, v, T, 0);
        qmulinv(T, 0, p1.L, q, p0.L, q); qlog(V3, 0, T, 0); for (let i = 0; i < 3; i++) this.rv[v+i] += V3[i] * fps; qmulinv(T, 0, n.L, q, a.L, q); qlog(V3, 0, T, 0); for (let i = 0; i < 3; i++) this.rv[v+i] = clamp(this.rv[v+i] - V3[i] * 30, -12, 12); }
      for (let i = 0; i < 3; i++) { this.hv[i] += (p1.h[i] - p0.h[i]) * fps - (n.h[i] - a.h[i]) * 30; this.ho[i] += p0.h[i] - a.h[i]; }
      this.clipVel(f, mir, this.act || o ? 1 : this.rate * this.stride, V2); this.dvx = this.vx - V2[0]; this.dvz = this.vz - V2[1];   // 身體有慣性：速度差慢慢追上
    }
    this.swapArms=swapArms;
    this.fresh = false; this.f = f; this.mir = mir; if (o) this.rate = 1; this.ref = null;
  }
  // 起步的急迫程度（0～MM.hurry）：身體已經落後該到的位置一截、片段往目標方向的速度又不夠，表示正在原地轉身或還在起步。錄到的轉身是一般人慢慢轉的節奏（約 0.6 秒），
  // 球員要走的時候照比例播快，同樣的腳步大約 0.4 秒完成。i～j＝片段最近幾格，看它往目標方向走多快。運球時球的節拍跟著片段走，不加快
  hurry(i, j, k) {
    const g = this.goal, gs = len2(g.vx, g.vz); if (!MM.hurry || gs < 1.2 || this.lock || this.pvOn || this.pushT > 0 || this.set === this.sets.dribL || this.set === this.sets.dribR) return 0;
    const lag = len2(this.sim.x - this.root.x, this.sim.z - this.root.z); if (lag < .08) return 0;
    const D = this._wd || (this._wd = {}), c = Math.cos(this.root.yaw), n = Math.sin(this.root.yaw); this.db.rootDelta(i, j, this.mir, D);
    const v = ((c * D.x + n * D.z) * g.vx + (-n * D.x + c * D.z) * g.vz) / gs * 30 / Math.max(1, j - i) * k;
    return MM.hurry * smooth(.08, .14, lag) * smooth(.3, 1.6, Math.min(gs, 3.2) - v);
  }
  update(dt) {
    const { db, a, b } = this, k = this.k, g = this.goal, s = this.sim, r = this.root; this.t += dt; if (!this.act) this.stepSim(s, dt);
    if (this.pushT > 0) this.pushT -= dt;
    if (this.pvS && this.pvS.st && (this.act || !this.pvOn || this.pin)) this.pvS.st = null;   // 轉身到一半被打斷（出手、運球、被撞開）：這一步就作廢，不留到之後
    // 搜尋時機：固定間隔、目標突變、片段快播完
    const c = db.clips[db.cid[clamp(this.f | 0, 0, db.N - 1)]]; this.srch -= dt; const gch = this.lg ? len2(g.vx - this.lg[0], g.vz - this.lg[1]) : 9; const lk = this.lock; if (lk && (this.act || this.f >= lk.to || c !== lk.c)) this.lock = null; if (this.lock) { this.srch = .02; this.lg = [g.vx, g.vz]; if (lk.spin) s.yaw = r.yaw; }
    if (!this.act && !this.lock && (this.want || this.fresh || this.srch <= 0 || this.f > c.e - 3 || gch > 1.4 || (this.set === this.sets.dribL || this.set === this.sets.dribR) && !(this.bq && this.bq.fly) && !this.db.bs[Math.min(c.e - 1, Math.round(this.f) + 2)])) { this.trySearch(this.want || this.fresh); this.srch = .1; this.want = false; this.lg = [g.vx, g.vz]; }
    // 播放速度：讓片段速度貼近目標速度（小範圍），不夠的用步幅補
    const c2 = db.clips[db.cid[this.f | 0]], f0 = this.f, fA = Math.min(f0 + 4, c2.e - 1), fB = Math.max(c2.s, fA - 6); const X = db.X, C = db.C, rx = f => X[f*C+69] / 2000, rz = f => X[f*C+70] / 2000, iA = Math.round(fA), iB = Math.round(fB); const cv = len2(rx(iA) - rx(iB), rz(iA) - rz(iB)) * 30 / Math.max(1, iA - iB) * k, tv = len2(s.vx, s.vz);
    if (!this.act) { const bk = this.brk && cv > .8, sy = this.stay && !bk && tv < .3 && cv > .1, ratio = sy ? clamp(tv / cv, .15, 1) : bk ? clamp(tv / cv, .45, 1) : cv > .8 && tv > .8 ? clamp(tv / cv, .72, 1.4) : 1, wr = clamp(Math.sqrt(ratio), .88, 1.15), hu = bk || sy ? 0 : this.hurry(iB, iA, k); this.rate = lerp(wr * (1 + hu), this.rate, damp(hu > .02 ? .07 : MM.rh, dt)); this.stride = lerp(clamp(ratio / wr, sy ? .15 : bk ? .5 : .84, 1.22), this.stride, damp(bk || sy ? .09 : MM.rh, dt)); }   // 拿著球要停下來（不能帶球走）：步子踩小、急煞，兩步內停住
    // 站著運球（搖桿放開）：片段裡慢慢往前挪的小碎步也照比例縮小，腳在原地踩，人不會自己一直往前走（不然放開搖桿後還會被動作帶著走一兩公尺、頂著防守者往籃下擠）
    if (this.act) { this.actStep(dt); if (this.act) this.rate = this.act.r; }
    let f1 = Math.min(this.f + dt * 30 * this.rate, c2.e - 1.001);
    // A long tick can carry the whole upper body past the ball before
    // the fingers open. Sample the last loaded pose exactly once.
    const strike=this.act?.strikeFrame;
    if(f0<strike && f1>strike)f1=strike;
    db.sampleRoot(f0, this.mir, this.p0); db.sample(f1, this.mir, a);
    if(this.swapArms)swapThrowingSide(a.L);
    this.f = f1; const AS = this.act, st = this.st = AS && AS.s0 ? 1 + (AS.s0 - 1) * Math.exp(-AS.t / .18) : AS && AS.scale ? AS.scale : this.stride;
    // Steer the centre of mass on the original run-up, independently
    // of a full turn about the hips. A yaw target alone wraps to zero.
    if(AS?.turnOffset)r.yaw=wrap(r.yaw-AS.turnOffset);
    // 根的位移：片段本身的位移（不滑步的根本）
    const cy = Math.cos(this.p0.ry), sy = Math.sin(this.p0.ry), dx = a.rx - this.p0.rx, dz = a.rz - this.p0.rz, lx = cy * dx - sy * dz, lz = sy * dx + cy * dz, dy = wrap(a.ry - this.p0.ry); const c3 = Math.cos(r.yaw), s3 = Math.sin(r.yaw); let mx = (c3 * lx + s3 * lz) * k * st, mz = (-s3 * lx + c3 * lz) * k * st;
    // A player looking back at the passer plants and pivots to cut.
    // Shorten a turning step going away from the mark while the feet
    // still have their old heading. Keep the actual takeoff untouched.
    if(g.lobPlant && !AS){
      const u=(mx*g.vx+mz*g.vz)/Math.max(.001,dt*len2(g.vx,g.vz));
      const step=1-.82*smooth(-.15,1.65,-u)*smooth(2.55,.5,tv);
      mx*=step;mz*=step;
    }
    const DB = this.dbg; if (DB) { DB[0] = mx; DB[1] = mz; DB[2] = DB[3] = DB[4] = DB[5] = DB[6] = DB[7] = 0; }
    const fromYaw=r.yaw;
    r.yaw = wrap(r.yaw + dy); this.air = 0;
    if (!this.act) { // 跟模擬位置微調：移動時才調，站著不調
      const mv = len2(mx, mz) / Math.max(dt, 1e-4), ex = s.x - r.x - mx, ez = s.z - r.z - mz, q = 1 - damp(MM.ph, dt); let ax = ex * q, az = ez * q; const lim = (.06 + mv * MM.pl) * dt, l = len2(ax, az); if (l > lim) { ax *= lim / l; az *= lim / l; } { const px = this.pvx || 0, pz = this.pvz || 0, ux = ax / Math.max(dt, 1e-4) - px, uz = az / Math.max(dt, 1e-4) - pz, um = len2(ux, uz), ul = MM.pa * dt, uq = um > ul ? ul / um : 1; this.pvx = px + ux * uq; this.pvz = pz + uz * uq; ax = this.pvx * dt; az = this.pvz * dt; } mx += ax; mz += az;
      const pq = this.pvOn && !this.pin ? this.pivot(dt, mv) : null; if (pq) { mx += pq[0]; mz += pq[1]; } else { if (this.pvS) this.pvS.st = null;
      const turn=Math.abs(dy)/Math.max(dt,1e-4);
      // The stride already rotates into most passes. Use the extra
      // correction only as the turn slows with a shoulder still closed.
      const open=g.openLane ? g.openLane*clamp((mv-.19)/.72)*
        clamp((4.6-Math.abs(s.yr))/2.4)*clamp((4.6-turn)/2.4) : 0;
      const ey=wrap(s.yaw-r.yaw),yl=(.35+Math.min(mv,5)*.55+turn*.3+open*1.48+(g.turnRun ? (globalThis.TRY ?? 2.6)*clamp(mv/1.4) : 0))*dt;
      r.yaw=wrap(r.yaw+clamp(ey*(1-damp(.14-.04*open,dt)),-yl,yl));
      if(g.screenFlow && g.brace && g.yaw!=null){
        // Turn on the last braking steps. With a stationary clip's tiny
        // rotation limit a long approach can end with the back to the
        // defender and the second foot still waiting for the turn.
        const w=smooth(.04,.67,g.setFeet);
        const target=clamp(wrap(g.pickAngle-fromYaw)*6.3,-4.92,4.92);
        r.yaw=wrap(fromYaw+lerp(wrap(r.yaw-fromYaw),target*dt,w));
      }
      if(g.openPick && g.yaw!=null){
        // Open the near foot before turning down the lane. Limit the
        // complete yaw step, including the source clip's own rotation.
        const raw=wrap(r.yaw-fromYaw);
        const turn=clamp(wrap(g.yaw-fromYaw)*6.9,-4.9,4.9)*dt;
        r.yaw=wrap(fromYaw+lerp(raw,turn,g.openPick));
      }
      if(this.ov?.stroke)r.yaw=this.ov.stroke.openStride(r.yaw,dt);
    } }
    else if (this.act.air && !this.pin && !this.fall && MM.bal) { const A = this.act, e = A.ev; let q = A.bal; this.pvx = this.pvz = 0;
      // r still belongs to the start of the tick. Measuring time
      // from f1 adds one frame of travel beyond the release target.
      const loaded=f0<strike;
      const step=loaded && f1===strike ? Math.min(dt,(f1-f0)/(30*A.r)) : dt;
      const at=loaded?f0:f1;
      const tk = A.key != null && A.tgt && A.tgt.x != null && A.key > at + .01 ? (A.key - at) / 30 / Math.max(.3, A.r) : 0;
      if (!q) { const D = db.rootDelta(clamp(Math.round(f1), 0, db.N - 1), Math.min(Math.round(e.land), c2.e - 1), this.mir, this._d || (this._d = {})), T = Math.max(.05, A.hold ? (e.land - f1) / 30 / Math.max(.3, A.r) : this.airLeft(A, f1)), c = Math.cos(r.yaw), s2 = Math.sin(r.yaw); q = A.bal = { x: (c * D.x + s2 * D.z) * k * st / T, z: (-s2 * D.x + c * D.z) * k * st / T }; if (tk > .04) { q.x = (A.tgt.x - r.x) / tk; q.z = (A.tgt.z - r.z) / tk; } const l = len2(q.x, q.z), m = Math.max(1.6, Math.min(5, len2(this.vx, this.vz) + (A.leap ?? .9))); if (l > m) { q.x *= m / l; q.z *= m / l; } if (A.drift) { q.x += A.drift.x; q.z += A.drift.z; } this.dvx = this.dvz = 0; }
      if (tk > .05) { const ax = (A.tgt.x - r.x) / tk - q.x, az = (A.tgt.z - r.z) / tk - q.z, l = len2(ax, az), lm = (A.steer ?? 5) * dt, m = l > lm ? lm / l : 1; q.x += ax * m; q.z += az * m; }
      mx = (q.x + (A.push ? A.push.x : 0)) * step; mz = (q.z + (A.push ? A.push.z : 0)) * step; if (A.key != null && A.tgt && A.tgt.yaw != null && f1 < A.key) { const D = db.rootDelta(clamp(Math.round(f1), 0, db.N - 1), Math.min(Math.round(A.key), c2.e - 1), this.mir, this._d || (this._d = {})), rem = Math.max(1, A.key - f1); r.yaw = wrap(r.yaw + clamp((A.chase?chaseYaw(fromYaw,r.yaw,A.tgt.yaw,D.yaw):wrap(A.tgt.yaw - r.yaw - D.yaw)) * clamp((f1 - f0) / rem * A.gain, 0, 1), -MM.yr * dt, MM.yr * dt)); }
      if (A.spin) { const T_ = Math.max(.05, this.airSec(e, e.apex, A.hs, A.spd, A.dunk)), st2 = Math.min(Math.abs(A.spin) * dt / T_, Math.abs(A.spin) - (A.spun || 0)); A.spun = (A.spun || 0) + st2; r.yaw = wrap(r.yaw + Math.sign(A.spin) * st2); } }
    else { this.pvx = this.pvz = 0; const A = this.act; if (A.key != null && f1 < A.key + .01 && A.tgt && f1 >= (A.ws ?? -1)) { // 朝關鍵時刻（出手、起跳、搶到球）的目標位置與方向修正
        const go = A.tk && A.ev.off != null && f1 < A.ev.off - .01, kf = go ? A.ev.off : A.key, tg = go ? A.tk : A.tgt, D = db.rootDelta(clamp(Math.round(f1), 0, db.N - 1), Math.min(Math.round(kf), c2.e - 1), this.mir, this._d || (this._d = {})), rem = Math.max(1, kf - f1), q = clamp((f1 - f0) / rem * A.gain, 0, 1), c = Math.cos(r.yaw), s2 = Math.sin(r.yaw);   // 助跑瞄準起跳點、騰空才瞄準出手點
        if (A.tgt.yaw != null) { const Y = go ? db.rootDelta(clamp(Math.round(f1), 0, db.N - 1), Math.min(Math.round(A.key), c2.e - 1), this.mir, this._d2 || (this._d2 = {})) : D, ey = A.chase?chaseYaw(fromYaw,r.yaw,A.tgt.yaw,Y.yaw):wrap(A.tgt.yaw - r.yaw - Y.yaw); r.yaw = wrap(r.yaw + clamp(ey * (go ? clamp((f1 - f0) / Math.max(1, A.key - f1) * A.gain, 0, 1) : q), -MM.yr * dt, MM.yr * dt)); } if (A.tgt.x != null) { const px = r.x + mx + (c * D.x + s2 * D.z) * k * st, pz = r.z + mz + (-s2 * D.x + c * D.z) * k * st; let ex = (tg.x - px) * q, ez = (tg.z - pz) * q; const l = len2(ex, ez), lim = (A.maxWarp || 2.5) * dt; if (l > lim) { ex *= lim / l; ez *= lim / l; } { const px = A.wx || 0, pz = A.wz || 0, ux = ex / Math.max(dt, 1e-4) - px, uz = ez / Math.max(dt, 1e-4) - pz, um = len2(ux, uz), ul = MM.aw * dt, uq = um > ul ? ul / um : 1; A.wx = px + ux * uq; A.wz = pz + uz * uq; ex = A.wx * dt; ez = A.wz * dt; } mx += ex; mz += ez; } }
      else if (A.wx || A.wz) { const m = len2(A.wx, A.wz), q = Math.max(0, m - MM.aw * dt) / m; A.wx *= q; A.wz *= q; mx += A.wx * dt; mz += A.wz * dt; }
      if (A.push) { mx += A.push.x * dt; mz += A.push.z * dt; } if (A.spin && A.air) { const T_ = Math.max(.05, this.airSec(A.ev, A.ev.apex, A.hs, A.spd, A.dunk)), st2 = Math.min(Math.abs(A.spin) * dt / T_, Math.abs(A.spin) - (A.spun || 0)); A.spun = (A.spun || 0) + st2; r.yaw = wrap(r.yaw + Math.sign(A.spin) * st2); } }
    // 從掛框接回錄製片段時保留水平慣性，落地後交回減速和腳步鎖定。
    if(this.fall && this.act?.air) {
      mx=this.fall.vx*dt; mz=this.fall.vz*dt;
    }
    if (DB) { DB[this.act ? 6 : 2] = mx - DB[0]; DB[this.act ? 7 : 3] = mz - DB[1]; }
    { const m = len2(this.dvx || 0, this.dvz || 0); if (m > 1e-3) { const bk = Math.max(0, -(this.dvx * mx + this.dvz * mz) / (m * Math.max(1e-6, len2(mx, mz)))) + (len2(mx, mz) < .4 * dt ? 1 : 0); const q = Math.max(0, m - (this.act?.plantBrake ?? MM.dec * (this.act ? 1.3 : 1 + MM.bk * Math.min(1, bk))) * dt) / m; this.dvx *= q; this.dvz *= q; mx += this.dvx * dt; mz += this.dvz * dt; if (DB) { DB[4] = this.dvx * dt; DB[5] = this.dvz * dt; } } }
    if (!this.act && this.pvOn && this.pvH >= 0 && !this.pin && !(this.pushT > 0) && this.feet[this.pvH].lock) { const F = this.feet[this.pvH], x0 = r.x, z0 = r.z; r.x += mx; r.z += mz; this.clipToe(this.pvH, V3); r.x = x0; r.z = z0; const ex = F.lx - V3[0], ez = F.lz - V3[1], l = len2(ex, ez), q = l > 1e-5 ? Math.min(l * (1 - damp(.07, dt)), 1.1 * dt) / l : 0; mx += ex * q; mz += ez * q; }
    if(AS?.dunkSpin){
      const {off,rel}=AS.ev;
      const u=clamp((f1-Math.max(AS.from,off-4))/(rel-Math.max(AS.from,off-4)));
      const angle=AS.dunkSpin*2*Math.PI*(u-Math.sin(2*Math.PI*u)*.115);
      AS.turnOffset=u<1 ? angle : 0;
      r.yaw=wrap(r.yaw+AS.turnOffset);
    }
    const plant = this.act;
    // While waiting for the last dribble, the running clip can still
    // be taking a full stride after the control model has braked.
    // Use that same slowing speed for the planted step and subsequent
    // launch. Leave lateral steering and airborne momentum alone.
    if(!plant && g.gather && dt>0){
      const step=len2(mx,mz),cap=(len2(s.vx,s.vz)+.12)*dt;
      if(step>cap){mx*=cap/step;mz*=cap/step}
    }
    if(!plant && (g.edgeX || g.edgeZ) && dt>0){
      // Limit the outward component before solving the planted foot.
      // Preserve running parallel to the line and the turn back in.
      if(mx*g.edgeX>0){
        const cap=g.edgeX*dt;
        mx=cap>0?Math.min(mx,cap):Math.max(mx,cap);
      }
      if(mz*g.edgeZ>0){
        const cap=g.edgeZ*dt;
        mz=cap>0?Math.min(mz,cap):Math.max(mz,cap);
      }
    }
    if(plant?.chase && f0<=plant.ev.off){
      // The last stride carries the runner into the jump. The takeoff
      // event sets a single ballistic velocity, with no airborne retarget.
      const c=plant.chase,w=smooth(plant.from,plant.ev.off,(f0+f1)*.5);
      mx=lerp(c.initialX,c.x,w)*dt;
      mz=lerp(c.initialZ,c.z,w)*dt;
    }else if(plant?.close && !plant.air && f0<=plant.ev.off){
      const c=plant.close,along=mx*c.ux+mz*c.uz,side=mx*c.uz-mz*c.ux;
      // Keep the incoming velocity on the first sample. Integrate
      // the loading step analytically so the stopping distance does
      // not change when a frame straddles the planted foot.
      const t=30*plant.spd*.09;
      const u=clamp(1-(f0-plant.from)/t),v=clamp(1-(f1-plant.from)/t);
      const fwd=(along-c.speed*.045*(u*u-v*v))*c.brake;
      const cross=side*c.side>0?side*c.brake*.85:0;
      mx-=fwd*c.ux+cross*c.uz;
      mz-=fwd*c.uz-cross*c.ux;
    }
    if (plant?.fadeAway && !plant.air) {
      // Plant into the stop before takeoff. After landing, absorb the
      // remaining retreat on the lead foot until the next recovery step.
      const {off,land}=plant.ev;
      if(f0<=off){
        const w=smooth(Math.max(plant.from,off-6),off,f1);
        const back=.46*w*w*dt;
        mx=mx*(1-w)-plant.fadeAway.x*back;
        mz=mz*(1-w)-plant.fadeAway.z*back;
      }else if(f0>=land){
        const w=1-.78*smooth(land,land+3,f1)*(1-smooth(land+5,land+9,f1));
        mx*=w; mz*=w;
      }
    }
    if (plant?.stationary) {
      // Keep the recorded side-to-side sway, remove only the accumulated travel.
      // Work with deltas so a screen or collision can still move the player.
      const prior = 1-smooth(plant.via.fr, plant.to-1, f0);
      const remain = 1-smooth(plant.via.fr, plant.to-1, f1);
      const decay = prior > 1e-5 ? remain/prior : 0;
      const x = plant.driftX*decay + mx*.58*remain;
      const z = plant.driftZ*decay + mz*.58*remain;
      mx = x-plant.driftX; mz = z-plant.driftZ;
      plant.driftX=x; plant.driftZ=z;
    }
    // 收步時，轉身片段裡多跨的橫步跟著實際的煞停速度縮短。
    if(g.setFeet && !AS){
      const load=g.setFeet;
      mx+=(s.vx*dt-mx)*load;
      mz+=(s.vz*dt-mz)*load;
      if(g.pickSet){
        // Both feet have already passed the two-step stop. Leaving a
        // spring velocity here charges the planted body with a phantom
        // approach speed and kicks it sideways as the first foot lifts.
        mx=mz=this.pvx=this.pvz=0;
        s.vx=s.vz=s.ax=s.az=0;
        s.x=r.x; s.z=r.z;
      }
    }
    r.x += mx; r.z += mz; if (dt > 0) { this.vx = mx / dt; this.vz = mz / dt; }
    if (this.act) { s.x = r.x; s.z = r.z; s.yaw = r.yaw; s.vx = lerp(s.vx, this.vx, .3); s.vz = lerp(s.vz, this.vz, .3); s.ax = s.az = s.yr = 0; }
    else if (this.pvOn && (this.pvH >= 0 || this.pvS && this.pvS.st)) { s.x = r.x; s.z = r.z; }
    if (!this.act) { const ex = s.x - r.x, ez = s.z - r.z, l = len2(ex, ez), R = .16; if (l > R) { s.x = r.x + ex / l * R; s.z = r.z + ez / l * R; const o = ((s.vx - this.vx) * ex + (s.vz - this.vz) * ez) / l; if (o > 0) { const q = Math.min(1, dt * 60 * MM.sv * .2) * o; s.vx -= ex / l * q; s.vz -= ez / l * q; } } }   // 身體還沒跟上時，想走的速度也不能一直往前衝
    if(this.act?.pullUp)gatherBase(this);
    this.compose(dt, st); this.legs(dt, st);
    if (this.b.c.build?.parts && !window.NOJT) {
      const chase=this.act?.chase;
      let lift=0;
      for(let h=0;h<2;h++){
        const F=this.feet[h];
        lift=Math.max(lift,finishLeg(this.b,h,F.motion || (F.motion=legState()),dt,F.track,F.releaseKnee,chase?.foot===h?chase.plantWeight:0));
        lift=Math.max(lift,steadySole(this,h,dt));
      }
      clearCuffs(this.b,this.feet,dt);
      separateSteps(this.b,this.feet,dt);
      if(this.feet[0].lock && this.feet[1].lock && !(this.feet[0].held && this.feet[1].held) &&
         !this.pin && !this.pvOn && !this.screenStance && !this.goal.stripe && !this.fall)
        this.landStride();
      // Recheck the sole after both leg rotations. A swinging calf
      // can drive the front of the shoe below the floor.
      const {P,c}=this.b;
      for(const i of [B.LFoot*3,B.RFoot*3]){
        lift=Math.max(lift,c.ankleY-P[i+1],c.toeY-P[i+4]);
      }
      if(!this.pin){
        const floor=lift;
        for(let h=0;h<2;h++)lift=Math.max(lift,seatShoe(this.b,h,this.feet[h],floor,dt));
      }
      if(lift>0 && !this.pin){
        this.b.root[1]+=lift;
        for(let i=1;i<NB*3;i+=3)this.b.P[i]+=lift;
      }
    }
  }
  // 軸心腳轉身：收了球不能再走，只能一隻腳踩死當軸、另一隻腳跨步繞著它轉。身體繞著軸心腳的腳尖畫弧，軸心腳的落點不動（只在原地轉）
  // 回傳這一格根節點要多走的位移；沒有在跨步時回傳 null（交給平常的慢慢轉）
  pivot(dt, mv) { const P = this.pvS || (this.pvS = { st: null, cool: 0 }), r = this.root, g = this.goal, feet = this.feet, k = this.k; P.cool -= dt;
    if (!P.st) { const ey = g.yaw == null ? 0 : wrap(g.yaw - r.yaw); if (Math.abs(ey) < .2 || P.cool > 0 || mv > .5 || !feet[0].lock || !feet[1].lock || feet[0].st || feet[1].st) return null;
      if (!(this.pvH >= 0)) { this.clipToe(0, V3); const l0 = len2(feet[0].lx - V3[0], feet[0].lz - V3[1]); this.clipToe(1, V3); const l1 = len2(feet[1].lx - V3[0], feet[1].lz - V3[1]); this.pvH = Math.abs(l0 - l1) > .12 * k ? (l0 < l1 ? 0 : 1) : ey > 0 ? 0 : 1; }
      const F = feet[1 - this.pvH], V = feet[this.pvH]; if (len2(V.lx - r.x, V.lz - r.z) > .52 * k || this.pushT > 0) return null;
      // 轉過去的位置上有人就少轉一點，還是擋住就先不轉（不會把身體甩進別人身上）
      let d = clamp(ey, -1.4, 1.4); { const O = this.pvObs, ox = r.x - V.lx, oz = r.z - V.lz; let ok = !O || !O.length; for (let it = 0; it < 3 && !ok; it++) { ok = true; for (const u of [1, .55]) { const a2 = d * u, c2 = Math.cos(a2), s2 = Math.sin(a2), ex = V.lx + c2 * ox + s2 * oz, ez = V.lz - s2 * ox + c2 * oz; for (let i = 0; i < O.length; i += 3) if (len2(O[i] - ex, O[i+1] - ez) < O[i+2] && len2(O[i] - ex, O[i+1] - ez) < len2(O[i] - r.x, O[i+1] - r.z) - .02) ok = false; } if (!ok) d *= .5; } if (!ok || Math.abs(d) < .12) { P.cool = .2; return null; } }
      const q = Math.abs(d) / 1.4; P.st = { d, a: 0, t: 0, T: .21 + .17 * q, px: V.lx, pz: V.lz };
      F.lock = false; F.st = { x: F.lx, z: F.lz, t: 0, T: P.st.T * .9, h: (.04 + .04 * q) * k }; }
    const S = P.st; if (this.pushT > 0) { S.blk = (S.blk || 0) + dt; if (S.blk > .3) { P.st = null; P.cool = .3; } PVD[0] = PVD[1] = 0; return PVD; }
    S.t += dt / S.T; const u = Math.min(1, S.t), e = u * u * (3 - 2 * u), da = S.d * e - S.a; S.a = S.d * e; const ox = S.px - r.x, oz = S.pz - r.z, cd = Math.cos(da), sd = Math.sin(da); r.yaw = wrap(r.yaw + da); this.sim.yr = 0; if (u >= 1) { P.st = null; P.cool = .06; }
    PVD[0] = ox - (cd * ox + sd * oz); PVD[1] = oz - (-sd * ox + cd * oz); return PVD; }
  // 某一格跟目前姿勢（腳的位置、速度）的差距：挑切入點用
  poseCost(f, mir) { const S = this.sets.free, q = this._pc || (this._pc = new Float32Array(FEAT)), c = this._pd || (this._pd = new Float32Array(FEAT)); this.db.feat(clamp(Math.round(this.f), 0, this.db.N - 1), this.mir, q, 0); this.db.feat(clamp(Math.round(f), 0, this.db.N - 1), mir, c, 0); let s = 0; for (let d = 12; d < 27; d++) { const e = (c[d] - q[d]) * S.sc[d]; s += e * e; } return s; }
  // 騰空：骨盆高度完全照重力走（拋物線），滯空時間 T 決定跳多高
  hopY(e, f, hs, spd, dunk = false, warp = null) { const X = this.db.X, C = this.db.C, h = g => { const i = Math.floor(g); return lerp(X[i*C+67], X[(i+1)*C+67], g - i) / 4000 * this.k; }, u = clamp((f - e.off) / (e.land - e.off)), ph = airPhi(warp || airWarp(e, dunk), u), T = (e.land - e.off) / 30 / spd, up = .5 * 9.81 * T * T * hs * ph * (1 - ph); this._up = up; return (lerp(h(e.off), h(e.land), u) + up - h(clamp(f, 0, this.db.N - 2))) * MM.bal; }
  hopLift(name, key, hs = 1, spd = 1, dunk = false) { const c = this.db.by[name], i = c.i, f = c.s + (typeof key === 'string' ? i[key] : key); return this.hopY({ off: c.s + i.off, land: c.s + i.land, rel: i.rel != null ? c.s + i.rel : null }, f, hs, spd, dunk); }   // 某一格比片段原本高多少
  hopFor(name, key, up, spd = 1, dunk = false) { const i = this.db.by[name].i, f = typeof key === 'string' ? i[key] : key, u = airPhi(airWarp(i, dunk), clamp((f - i.off) / (i.land - i.off), .12, .88)), T = (i.land - i.off) / 30 / spd; return up / (.5 * 9.81 * T * T * u * (1 - u)); }   // 要在那一格離地 up 公尺，高度倍率要多少
  airLeft(A, f) { const e = A.ev, T = (e.land - e.off) / 30 / A.spd * Math.sqrt(A.hs); return (1 - airPhi(A.rangeForm?.warp || airWarp(e, A.dunk), clamp((f - e.off) / (e.land - e.off)))) * T; }   // 離落地還有幾秒
  airSec(i, f, hs = 1, spd = 1, dunk = false) { if (i.land == null) return (f - i.off) / 30 / spd * Math.sqrt(hs); return airPhi(airWarp(i, dunk), clamp((f - i.off) / (i.land - i.off))) * (i.land - i.off) / 30 / spd * Math.sqrt(hs); }   // 起跳後幾秒到第 f 格
  airPeak(name, spd = 1) { const i = this.db.by[name].i, T = (i.land - i.off) / 30 / spd; return 9.81 * T * T / 8; }
  clipVel(f, mir, q, o) { const { db, k } = this, X = db.X, C = db.C, c = db.clips[db.cid[f]], g = Math.min(f + 2, c.e - 1), n = Math.max(1, g - f), wx = (X[g*C+69] - X[f*C+69]) / 2000 * 30 / n, wz = (X[g*C+70] - X[f*C+70]) / 2000 * 30 / n, w = X[f*C+71] / 10000, cw = Math.cos(w), sw = Math.sin(w), lx = (cw * wx - sw * wz) * (mir ? -1 : 1) * k * q, lz = (sw * wx + cw * wz) * k * q, y = this.root.yaw, cy = Math.cos(y), sy = Math.sin(y); o[0] = cy * lx + sy * lz; o[1] = -sy * lx + cy * lz; return o; }
  // 放開籃框：從吊著的位置接回一般動作（位置差平順消掉）
  unpin() { const p = this.pin; if (!p) return; this.pin = null; const r = this.root, k = this.k, c = Math.cos(r.yaw), s = Math.sin(r.yaw), a = this.a, hx = a.h[0] * k, hz = a.h[2] * k, bx = r.x + c * hx + s * hz, bz = r.z - s * hx + c * hz, dx = p.x - bx, dz = p.z - bz; r.x += dx; r.z += dz; const A = this.act, land = A && A.ev.land; if (land != null && this.f < land) { // 放手後自由落體，片段播到落地幀的時間跟著配合
      const yl = this.db.X[Math.round(land) * this.db.C + 67] / 4000 * k + (this.b.c.ankleY - .145 * k), vy=clamp(p.vy||0,-.85,.65);
      const speed=Math.sqrt(vy*vy+2*9.81*Math.max(.04,p.y-yl));
      const T=(vy+speed)/9.81, scale=Math.min(1,1.9/(len2(p.vx,p.vz)||1));
      this.fall={ y:p.y,vy,vx:(p.vx||0)*scale,vz:(p.vz||0)*scale,t:0,T,r:(land-this.f)/30/T };
      A.landingSpeed=speed;
      return; }
    this.yo = p.y - ((a.h[1] + this.ho[1]) * k + (this.b.c.ankleY - .145 * k) + this.lift - this.drop); }
  // ---- 動作片段 ----
  // o：{ from, to, mir, key, tgt:{x,z,yaw}, gain, hs, rate, on(ev) }
  play(name, o = {}) {
    const db = this.db, c = db.by[name], i = c.i || {}, ev = {}; for (const k in i) ev[k] = c.s + i[k]; const A = { c, name, ev, mir: !!o.mir, key: null, gain: 1.6, hs: 1, r: 1, spd: o.rate || 1, done: new Set(), t: 0, ...o }; A.from = c.s + Math.round(o.from ?? 0); A.to = o.to != null ? c.s + o.to : c.e - 2; if (typeof A.key === 'string') A.key = ev[A.key];
    if (o.match) { const [x, y] = o.match, S = this.sets.free; this.db.feat(clamp(Math.round(this.f), 0, db.N - 1), this.mir, Q, 0); const q = Q.slice(); let b = 1e9; for (let f = c.s + x; f <= c.s + y; f++) { db.feat(f | 0, A.mir, Q, 0); let s = 0; for (let d = 12; d < 27; d++) { const e = (Q[d] - q[d]) * S.sc[d]; s += e * e; } s += (f - c.s - x) * (o.late || .15); if (s < b) { b = s; A.from = f | 0; } } }   // 找最接近目前腳步的切入點
    this.jump(A.from, A.mir, 1, A.swapArms); this.act = A; this.poseQ = null; A.r = A.spd; return A;
  }
  actStep(dt) {
    const A = this.act, e = A.ev, db = this.db; if (A.lp) { if (A.hold2 > 0) { A.hold2 -= dt; if (this.f >= A.lp[1]) this.f -= A.lp[1] - A.lp[0]; } else if (this.f >= A.lp[0] && this.f < A.lp[1]) this.f = A.lp[1]; } const f = this.f; A.t += dt; A.r = A.spd; const air = e.off != null && e.land != null && f > e.off && f < e.land; A.air = air; if (air) { if (A.hs !== 1) A.r = A.spd / Math.sqrt(A.hs); const w = airWarp(e, A.dunk); if (w) A.r *= f < e.rel ? w[0] / w[1] : (1 - w[0]) / (1 - w[1]); } if (A.hold && f >= A.hold.f) A.r = A.spd * A.hold.r; if (A.fast && f < A.fast.to) A.r *= A.fast.r;
    if (this.fall) A.r = this.fall.r;
    else if(A.rangeForm) A.r=rangeRate(A,f,dt);
    else if(A.rush && e.rel!=null && f<e.rel){
      // A hurried gather cannot change the flight time set at toe-off.
      if(!A.jumpShot || e.off==null || e.land==null)A.r*=A.rush;
      else if(f<e.off)A.r=rangeRate(A,f,dt);
    }
    if (air) { this.lift = this.hopY(e, f, A.hs, A.spd, A.dunk, A.rangeForm?.warp); this.airH = this._up; } else { if (A.was) this.touch(A); this.lift *= damp(.03, dt); this.airH = 0; } A.was = air;
    for (const k in e) if (!A.done.has(k) && f >= e[k]) { A.done.add(k); A.on && A.on(k, A); }
    const end=Math.min(A.to-.01,A.c.e-1.6);
    // In a stationary between-the-legs dribble a late bounce can outlast
    // the receiving pose. Stretch only its follow-through, leaving the
    // ball on its physical clock and keeping a queued second tap alive.
    if(A.stationary && this.bq?.fly && f>=A.via.fc && db.bs[Math.round(f)]!==3){
      const remaining=Math.max(0,end-f);
      const catchTime=Math.max(dt,this.bq.T+.02);
      A.r=Math.min(A.r,remaining/(30*catchTime));
      return;
    }
    if(f>=end)this.endAct();
  }
  // 落地：依掉下來的速度把膝蓋彎下去吸收衝擊，再撐起來
  touch(A) { const e = A.ev, db = this.db, X = db.X, C = db.C, h = f => X[f*C+67] / 4000, T = (e.land - e.off) / 30 / A.spd * Math.sqrt(A.hs), v = A.landingSpeed || 4.905 * T, l = Math.round(e.land); let m = h(l); for (let f = l; f < Math.min(l + 9, A.c.e - 1); f++) m = Math.min(m, h(f)); // 片段已有屈膝，只有不足的部分交給阻尼彈簧，避免兩次下沉。
    startLanding(this,v);
    const sink=A.landingSpeed ? .056 : MM.sink;
    const need=sink*v-(h(l)-m)*this.k;
    this.impV=-Math.max(0,need)*23.4; if (A.bal) { this.clipVel(clamp(l, 0, db.N - 3), this.mir, 1, V2); this.dvx = this.vx - V2[0]; this.dvz = this.vz - V2[1]; A.bal = null; } }
  endAct() { const A = this.act; this.act = null; this.lift = 0; this.airH = 0; this.want = true; A && A.end && A.end(A); }
  applyOverlay() { const O = this.ov, L = this.b.L, db = this.db, S = this._os || (this._os = { L: new Float32Array(NB * 4), h: new Float32Array(3) }), D = this._od || (this._od = new Float32Array(16)); db.sample(O.f, O.mir, S); const w = O.w * O.w * (3 - 2 * O.w), yp = this.root.yaw, d1 = O.yaw == null ? 0 : O.d0 == null ? wrap(O.yaw - yp) : O.d0 + wrap(O.yaw - yp - O.d0); O.d0 = O.d0 == null ? d1 : O.d0 + clamp(d1 - O.d0, -.12, .12); const dy = clamp(O.d0, -.95, .95);
    // 脊椎三節：把片段的上身朝向轉到指定方向，由下往上逐節轉過去
    D[0] = S.L[0]; D[1] = S.L[1]; D[2] = S.L[2]; D[3] = S.L[3]; const pv = this._overlayParent ??= new Float32Array(4); pv[0] = L[0]; pv[1] = L[1]; pv[2] = L[2]; pv[3] = L[3];
    if (!O.arms) for (let k = 1; k <= 3; k++) { qmul(D, k*4, D, k*4 - 4, S.L, k*4); const a = (yp + dy * k / 3) / 2; T[0] = 0; T[1] = Math.sin(a); T[2] = 0; T[3] = Math.cos(a); qmul(T, 4, T, 0, D, k*4); T[8] = -pv[0]; T[9] = -pv[1]; T[10] = -pv[2]; T[11] = pv[3]; qmul(T, 0, T, 8, T, 4); pv[0]=T[4]; pv[1]=T[5]; pv[2]=T[6]; pv[3]=T[7]; T[12] = T[0]; T[13] = T[1]; T[14] = T[2]; T[15] = T[3]; qnlerp(L, k*4, L, k*4, T, 12, w); }
    for (let k = O.arms ? 6 : 4; k <= O.bones; k++) if (!(O.skip && O.skip.includes(k))) qnlerp(L, k*4, L, k*4, S.L, k*4, w); }
  compose(dt, st) {   // 姿勢＝片段姿勢＋衰減中的偏移
    const { a, b, ro, rv, ho, hv, k } = this, r = this.root, y = 2.7726 / this.hl / 2, e = Math.exp(-y * dt), L = b.L;
    // Keep float32 writes between the spring and rotation, as in jump().
    // An identity correction needs no trig or quaternion multiply.
    for(let i=0;i<NB;i++){
      const v=i*3,q=i*4;
      for(let m=v;m<v+3;m++){
        const j=rv[m]+ro[m]*y;
        ro[m]=e*(ro[m]+j*dt);
        rv[m]=e*(rv[m]-j*y*dt);
      }
      const x=ro[v],dy=ro[v+1],z=ro[v+2];
      if(x===0 && dy===0 && z===0){
        L[q]=a.L[q];L[q+1]=a.L[q+1];L[q+2]=a.L[q+2];L[q+3]=a.L[q+3];
      }else{
        qexp(T,0,x,dy,z);
        qmul(L,q,T,0,a.L,q);
      }
    }
    const horiz=2.7726/Math.max(this.hl,MM.hh)/2,fade=Math.exp(-horiz*dt);
    for(let i=0;i<3;i++){
      const yy=i===1?y:horiz,ee=i===1?e:fade,j=hv[i]+ho[i]*yy;
      ho[i]=ee*(ho[i]+j*dt);hv[i]=ee*(hv[i]-j*yy*dt);
    }
    T[4] = 0; T[5] = Math.sin(r.yaw / 2); T[6] = 0; T[7] = Math.cos(r.yaw / 2); T[0] = L[0]; T[1] = L[1]; T[2] = L[2]; T[3] = L[3]; qmul(L, 0, T, 4, T, 0); this.stepOverlay(dt); if (this.ov && this.ov.w > .001) this.applyOverlay(); const X = this.extra; if (X) for (let i = 1; i <= 3; i++) { qexp(T, 0, (X.p || 0) / 3, (X.y || 0) / 3, (X.r || 0) / 3); T[4] = L[i*4]; T[5] = L[i*4+1]; T[6] = L[i*4+2]; T[7] = L[i*4+3]; qmul(L, i*4, T, 4, T, 0); } const OV = this.over; if (OV) { OV.w = clamp(OV.w + (OV.out ? -dt / OV.outT : dt / OV.inT)); if (OV.w <= 0 && OV.out) this.over = null; else { const w = OV.w * OV.w * (3 - 2 * OV.w); for (let i = 0; i < NB; i++) if (w > .999) { L[i*4] = OV.L[i*4]; L[i*4+1] = OV.L[i*4+1]; L[i*4+2] = OV.L[i*4+2]; L[i*4+3] = OV.L[i*4+3]; } else qnlerp(L, i*4, L, i*4, OV.L, i*4, w); } }
    articulate(this,dt);
    const c = Math.cos(r.yaw), s = Math.sin(r.yaw), hx = (a.h[0] + ho[0]) * k, hz = (a.h[2] + ho[2]) * k; b.root[0] = r.x + c * hx + s * hz; b.root[2] = r.z - s * hx + c * hz; b.root[1] = (a.h[1] + ho[1]) * k + (b.c.ankleY - .145 * k) + this.lift - this.drop + (this.yo || 0) + (this.hipC || 0) + this.sinkY(dt); if (this.hipY || this.hipC) this.hipC = lerp(this.hipY || 0, this.hipC || 0, this.hipSnap ? 0 : damp(.1, dt)); if (this.yo) { this.yo *= damp(.09, dt); if (Math.abs(this.yo) < .002) this.yo = 0; } const F = this.fall; if (F) { F.t += dt; const y = F.y + F.vy * F.t - 4.905 * F.t * F.t; if (F.t >= F.T || !this.act) { this.yo = F.y + F.vy * F.T - 4.905 * F.T * F.T - (b.root[1] - (this.yo || 0)); b.root[1] += this.yo; this.fall = null; } else b.root[1] = y; } if (this.pin) { b.root[0] = this.pin.x; b.root[1] = this.pin.y; b.root[2] = this.pin.z; } if(b.c.build?.parts){if(this.persona && !globalThis.NOPERS && !globalThis.NOWEAR){wearPersona(this,dt);wearShot(this,dt)};shiftWeight(this,dt);footwork(this,dt);if(!this.pin)shareLean(L);
      if(this.goal.brace || this.screenLoad)screenBase(this,dt);
      if(this.duel)duelBase(this,dt);
      if(this.goal.guard || this.guardW)guardBase(this,dt);
    } b.fk(); if (this.pinFn) { this.pinFn(b); b.fk(); }
  }
  // Exact damped spring response for the portion of a landing the
  // recorded knee bend cannot absorb. Keep the timing across refresh rates.
  sinkY(dt) {
    const y=this.imp||0,v=this.impV||0;
    if(!y && !v)return 0;
    if(this.air || this.airH>0 || this.pin){this.imp=this.impV=0;return 0;}
    const decay=7.15,omega=Math.sqrt(121-decay*decay);
    const e=Math.exp(-decay*dt),s=Math.sin(omega*dt)/omega,c=Math.cos(omega*dt);
    this.imp=e*((c+decay*s)*y+s*v);
    this.impV=e*((c-decay*s)*v-121*s*y);
    if(Math.abs(this.imp)<.001 && Math.abs(this.impV)<.01)this.imp=this.impV=0;
    return this.imp*this.k;
  }
  legs(dt, st) {
    const { b, a, feet, k } = this, P = b.P, D = b.D, r = this.root, off = b.c.off, toeY = b.c.toeY, ground = 0; let need = 0; const sp = len2(this.vx, this.vz), dxs = sp > .3 ? this.vx / sp : 0, dzs = sp > .3 ? this.vz / sp : 0, tg = this._tg || (this._tg = [new Float32Array(3), new Float32Array(3)]);
    // Let a settled player stand over the supporting ankle. Preserve the
    // crouch on defence, when catching, during a cut and through landings.
    const fitted=b.c.build?.parts,mode=this.set,sets=this.sets;
    const upright=mode===sets.rest || mode===sets.free || mode===sets.ready;
    const free=fitted && !this.act && !this.pin && !this.fall && !this.landing &&
      !this.pvOn && !this.hit && !(this.pushT>0) && this.lift<.01;
    const slow=free && upright && sp<.55 && len2(this.goal.vx,this.goal.vz)<.45;
    this.standTime=slow?Math.min(.7,this.standTime+dt):0;
    const rest=smooth(.12,.54,this.standTime);
    const drive=free && (upright || mode===sets.dribL || mode===sets.dribR) ?
      smooth(1.5,upright?3.65:4.7,sp)*smooth(.46,.92,(this.vx*Math.sin(r.yaw)+this.vz*Math.cos(r.yaw))/(sp||1)):0;
    const recover=1-smooth(.04,.48,this.load?.brake||0);
    // Leave more give in a moving leg than in a settled one. The
    // blend also prevents the knee snapping through its pole at toe-off.
    const extension=Math.max(rest,(upright ? .92 : .85)*drive)*recover;
    if(extension!==this.extension){
      this.extension=lerp(extension,this.extension,damp(extension>this.extension ? .056 : .035,dt));
      if(Math.abs(this.extension-extension)<.0001)this.extension=extension;
    }
    const reachScale=.986+.011*this.extension;
    const stance=this.screenStance;
    if(this.act || this.pin || this.landing || this.pvOn || this.fall || !fitted || stance)
      this.slideStep=this.trailRise=0;
    else if(this.goal.shading || this.slideStep){
      this.slideStep=lerp(this.goal.shading||0,this.slideStep,damp(.072,dt));
      if(this.slideStep<.001)this.slideStep=0;
    }
    // 兩腳都踩著、但踩的位置跟片段不一樣時：骨盆跟著移過去，重心留在兩腳中間，不會歪著站
    { let wx = 0, wz = 0; if (!stance && feet[0].lock && feet[1].lock && !(this.act && this.act.air) && !this.pin) { for (let h = 0; h < 2; h++) { this.clipToe(h, V3); const left=this.load?.left ?? .5, w=h?1-left:left; wx += (feet[h].lx - V3[0]) * w; wz += (feet[h].lz - V3[1]) * w; } const l = len2(wx, wz), m = Math.max(0, l - .02 * k), q = l > 1e-4 ? Math.min(m * .85, .10 * k) / l : 0; wx *= q; wz *= q; } const e = damp(.13, dt); this.bx = lerp(wx, this.bx || 0, e); this.bz = lerp(wz, this.bz || 0, e); if (Math.abs(this.bx) + Math.abs(this.bz) > .001) { b.root[0] += this.bx; b.root[2] += this.bz; for (let i = 0; i < NB; i++) { P[i*3] += this.bx; P[i*3+2] += this.bz; } } }
    for (let h = 0; h < 2; h++) { const F = feet[h], kf = h ? B.RFoot : B.LFoot, kt = kf + 1;
      const stop=this.act?.stopFoot===h && this.f<this.act.ev.off &&
        (h?a.c1:a.c0);
      const landing=stop || this.landing?.foot===h && this.landing.hold>0;
      const con = !!stance || landing || ((h ? a.c1 : a.c0) || (this.act && this.act.flat && P[kt*3+1] < .22 * k)) && this.lift < .03 || (this.pvOn && !this.act && !this.pin && h === this.pvH && F.lock && this.lift < .03); let tx = P[kt*3], ty = P[kt*3+1], tz = P[kt*3+2]; if (!con && this.hipC) ty -= this.hipC * smooth(.34 * k, .16 * k, ty - this.hipC);   // 坐高調整只動屁股，靠近地面的腳留在原本的高度
      { const q = (tx - P[0]) * dxs + (tz - P[2]) * dzs, sp0 = this.stP ?? st; if (Math.abs(st - sp0) > .02) { F.ox += dxs * q * (sp0 - st); F.oz += dzs * q * (sp0 - st); } if (st !== 1) { tx += dxs * q * (st - 1); tz += dzs * q * (st - 1); } }   // 步幅縮放（換動作時縮放比例突然不同：差的那段先留著慢慢消掉）
      if(!con && this.stepLayer){
        V3[0]=tx;V3[1]=ty;V3[2]=tz;
        swingStep(this,h,V3);
        tx=V3[0];ty=V3[1];tz=V3[2];
      }
      // 片段本身（不含銜接偏移）的腳尖位置：踩地時的落點目標
      this.clipToe(h, V3); let gx = V3[0], gz = V3[1]; if (st !== 1) { const w = ((gx - P[0]) * dxs + (gz - P[2]) * dzs) * (st - 1); gx += dxs * w; gz += dzs * w; }
      if(stance){
        const mark=stance[h];
        gx=mark.x;gz=mark.z;
      }
      const clear=this.nearFeet && !stance && !this.pvOn && !this.act &&
        !this.landing && !this.fall && !this.pin && this.lift<.015;
      if(clear){
        avoidSole(this,h,gx,gz,V3);
        gx=V3[0];gz=V3[1];
      }
      if(F.st?.catchX!=null){
        if(!this.act && !this.pvOn && !this.pin){gx+=F.st.catchX;gz+=F.st.catchZ;}
        else {delete F.st.catchX;delete F.st.catchZ;}
      }
      if(this.guardW){
        guardStep(this,h,tx,tz,V3);
        tx=V3[0];tz=V3[1];
        guardStep(this,h,gx,gz,V3);
        gx=V3[0];gz=V3[1];
      }
      if(this.slideStep){
        shuffleStep(this,h,tx,tz,V3);
        tx=V3[0];tz=V3[1];
        shuffleStep(this,h,gx,gz,V3);
        gx=V3[0];gz=V3[1];
      }
      // 兩隻腳不踩在同一個地方、擺動腳不從支撐腳裡面穿過去
      let ov = 0; { const q = this.apart(h, gx, gz); ov = q[2]; gx = q[0]; gz = q[1]; }
      // Shape the step before contact. Do not translate a planted
      // leg or the entire shooter to hide an overstep.
      const line=this.goal.stripe,side=Math.sign(line||0);
      if(line)gx=side*Math.min(side*gx,Math.abs(line)-.146*k);
      const gy = ground + toeY; let cx = F.on ? F.px + 0 : tx + F.ox, cz = F.on ? F.pz + 0 : tz + F.oz, lift = 0;   // 目前顯示的位置
      if (con) {
        // Set down the approaching foot where it actually arrived.
        // The recorded toe may already be travelling into the next step.
        if(landing && !F.lock && !F.st){
          const x=cx-F.px,z=cz-F.pz;
          const q=Math.min(.55,.032*k/(len2(x,z)||1));
          F.lock=true;F.held=0;F.lx=F.px+x*q;F.lz=F.pz+z*q;
        }
        const O = feet[1 - h]; if (F.lock) { const l = len2(F.lx - gx, F.lz - gz), pvk = this.pvOn && !this.act && h === this.pvH;   // 軸心腳：不抬（腿真的搆不到才放，見下面）
          if (!pvk && (!landing || l>.385*k) && (l > (stance ? .049 : MM.hold)*k || line && side*F.lx>Math.abs(line)-.112*k && !O.st || F.held > .12 && l > .02 * k && !O.st && this.apart(h, F.lx, F.lz)[2] > .018 * k) && F.held > .05 && (!O.st || l > .36 * k)) { if (this.pvOn && !(this.pvH >= 0) && O.lock) this.pvH = 1 - h;   /* 先抬的那隻是自由腳，另一隻從此就是軸心腳 */ F.lock = false; F.st = { x: F.lx, z: F.lz, t: 0, T: clamp(.13 + l * .34, .15, .26), h: clamp(.030 + l * .17, .04, .095) * k }; } else { cx = F.lx; cz = F.lz; F.held += dt; } }
        else if (!F.st) { const d = len2(gx - cx, gz - cz); if (d < (stance ? .045 : MM.land)*k && (!line || side*cx<=Math.abs(line)-.119*k)) { F.lock = true; F.held = 0; F.lx = cx; F.lz = cz; } else F.st = { x: cx, z: cz, t: 0, T: clamp(.13 + d * .34, .15, .26), h: clamp(.030 + d * .17, .04, .095) * k }; }   // 落點差不多就直接踩住；差太多就真的抬腳跨一步過去，不在地上拖
        // Set down a short recovery step sooner when braking without
        // a support. Leave long strides and contact steps to their arcs.
        if(F.st && F.st.catchX==null && !O.lock && this.load?.pending>.09){
          const near=1-smooth(.12*k,.32*k,len2(gx-cx,gz-cz));
          const amount=(1-Math.exp(-dt*31))*near*smooth(.09,.47,this.load.pending);
          F.st.T=lerp(F.st.T,.105,amount);
          F.st.h=lerp(F.st.h,.024*k,amount);
        }
        if (F.st) { const s = F.st; if (s.gx != null && F.px != null && len2(gx - s.gx, gz - s.gz) > .09 * k) { const d = len2(gx - F.px, gz - F.pz); s.x = F.px; s.z = F.pz; s.t = 0; s.T = clamp(.13 + d * .34, .15, .28); s.h = clamp(.030 + d * .17, .04, .095) * k; } s.gx = gx; s.gz = gz; s.t += dt / s.T; const u = Math.min(1, s.t), e = u * u * (3 - 2 * u); cx = s.x + (gx - s.x) * e; cz = s.z + (gz - s.z) * e; lift = s.h * Math.sin(Math.PI * Math.min(1, u * 1.04)); if (s.t >= 1) { F.st = null; F.lock = true; F.held = 0; F.lx = cx; F.lz = cz; lift = 0; } else F.lift = Math.max(F.lift || 0, lift); if (F.st) { const q = this.apart(h, cx, cz); cx += (q[0] - cx) * .4; cz += (q[1] - cz) * .4; } }
        F.ox = cx - tx; F.oz = cz - tz; F.vx = F.vz = 0; F.on = true;
      } else { if (this.pvOn && !this.act && !(this.pvH >= 0) && F.lock && feet[1 - h].lock) this.pvH = 1 - h; F.lock = false; F.st = null; F.on = false; const y = 2.7726 / .12 / 2, e = Math.exp(-y * dt);
        const jx = F.vx + F.ox * y, jz = F.vz + F.oz * y;
        F.ox = e * (F.ox + jx * dt);
        F.vx = e * (F.vx - jx * y * dt);
        F.oz = e * (F.oz + jz * dt);
        F.vz = e * (F.vz - jz * y * dt);
        cx = tx + F.ox; cz = tz + F.oz; const vs = len2(cx - F.px, cz - F.pz) / Math.max(dt, 1e-4), w = clamp(Math.round(this.f), 0, this.db.N - 1) * 2 + (h ^ (this.mir ? 1 : 0)), ttc = this.db.tc[w] / 30 / Math.max(.5, this.rate), tsl = this.db.tl[w] / 30 / Math.max(.5, this.rate);
        if (ttc > 0 && ttc < .3 && !this.pin && !(this.act && this.act.air)) { const ex = gx - cx, ez = gz - cz, q = Math.min(1, dt / Math.max(dt, ttc)), l = len2(ex, ez) * q, lm = 5 * dt, m = l > lm ? lm / l : 1; cx += ex * q * m; cz += ez * q * m; F.ox = cx - tx; F.oz = cz - tz; }
        if (!this.pin) { const q = this.apart(h, cx, cz), w = Math.min(1, dt * 22); cx += (q[0] - cx) * w; cz += (q[1] - cz) * w; F.ox = cx - tx; F.oz = cz - tz; }   // 快落地時把腳帶到該踩的位置，落地剛好踩實，不用再補一步
        const len = ttc + tsl; lift = Math.min(.022, vs * .012) * k; if (len > .15 && len < 1.2 && !(this.act && this.act.air)) lift = Math.max(lift, MM.clr * k * clamp(.35 + vs * .28) * Math.sin(Math.PI * clamp(tsl / len)) * smooth(.15, .3, len)); }   // 跨步中段腳要真的離地，不貼著地板掃過去
      // The swing may run through a different shoe even when the
      // destination is clear. Recheck the interpolated step, including
      // the instant an approaching foot takes a new support lock.
      if(clear && (!F.lock || !F.held)){
        avoidSole(this,h,cx,cz,V3);
        const w=con?1:smooth(.235,.131,ty/k);
        cx=lerp(cx,V3[0],w);cz=lerp(cz,V3[1],w);
        if(F.lock){F.lx=cx;F.lz=cz;}
      }
      F.lift = lerp(lift, F.lift || 0, damp(landing ? .012 : lift > (F.lift || 0) ? .022 : .035, dt)); const wy = con ? gy + F.lift - ty : Math.max(0, gy + F.lift - ty); { const o0 = F.oy, o1 = lerp(wy, o0, damp(landing ? .012 : con ? .03 : .025, dt)), m = (con ? 3.2 : 5) * dt; F.oy = clamp(o1, o0 - m, o0 + m); } if (ty + F.oy < gy) F.oy = gy - ty;
      // Once the braking foot is down, the running clip must no longer
      // lift the shoe from underneath its stationary contact.
      if(stance && F.lock)F.oy=lerp(F.oy,gy-ty,smooth(.012,.094,F.held));
      tx = cx; ty += F.oy; tz = cz; F.px = tx; F.pz = tz; F.con = con;
      // 腳跟、腳尖不穿地
      const fk = kf * 4;
      if(this.screenLoad)screenFoot(this,h,fk);
      if (con && this.act && this.act.flat) { qrot(T, 0, D, fk, off[kt*3], 0, off[kt*3+2]); const yw = Math.atan2(T[0], T[2]) - Math.atan2(off[kt*3], off[kt*3+2]); D[fk] = D[fk+2] = 0; D[fk+1] = Math.sin(yw / 2); D[fk+3] = Math.cos(yw / 2); for (let i = 0; i < 4; i++) D[kt*4+i] = D[fk+i]; }   // 坐著、腳平放
      for (let it = 0; it < 2; it++) { qrot(T, 0, D, kt*4 - 4, -off[kt*3], -off[kt*3+1], -off[kt*3+2]); const ay = ty + T[1]; qrot(T, 0, D, fk, 0, -b.c.ankleY, -.075 * k); const hy = ay + T[1] - ground; if (hy < 0) { const L_ = len2(b.c.ankleY + off[kt*3+1], .075 * k + off[kt*3+2]), an = Math.asin(clamp(-hy / L_, 0, .7)); T[4] = Math.sin(an / 2); T[5] = T[6] = 0; T[7] = Math.cos(an / 2); T[8] = D[fk]; T[9] = D[fk+1]; T[10] = D[fk+2]; T[11] = D[fk+3]; qmul(D, fk, T, 8, T, 4); } }
      qrot(T, 0, D, fk, off[kt*3], off[kt*3+1], off[kt*3+2]); const t = tg[h]; t[0] = tx - T[0]; t[1] = ty - T[1]; t[2] = tz - T[2];
      const hk = (h ? B.RUpLeg : B.LUpLeg) * 3, dx = t[0] - P[hk], dz = t[2] - P[hk+2], dy = P[hk+1] - t[1], mx = (h && fitted ? this.rightA + this.rightB : this.lenA + this.lenB) * reachScale, hd2 = dx*dx + dz*dz, reach = Math.sqrt(Math.max(.01, mx*mx - hd2)), nd_ = dy - reach;
      // At toe-off the trunk may already be past the supporting leg.
      // Give the heel room to rise instead of pulling the pelvis down
      // a second time to reach a stale mark behind the athlete.
      if(this.landing && con && nd_>0 && (F.held>.034 || F.st)){
        if(this.landing.foot===h)this.landing.hold=0;
        if(nd_>.017*k){F.lock=false;F.held=0;}
        t[1]+=Math.min(nd_,.12*k);
      }else if (con) { if (nd_ > .055 * k && F.lock && !(this.pvOn && !this.act && h === this.pvH && nd_ < .075 * k)) { F.lock = false; F.held = 0; } need = Math.max(need, nd_); } }
    // 腿不夠長就把骨盆放低一點（平順）
    let nd = clamp(need, 0, .07 * k); nd = Math.min(nd, Math.max(0, .075 * k - this.drop), .9 * k * dt + nd * .25); this.drop += nd; if (nd <= 0) this.drop *= damp(.10, dt); if (nd > 0) { b.root[1] -= nd; for (let i = 0; i < NB; i++) P[i*3+1] -= nd; }
    this.supportDt=clamp(dt,.001,.05);
    if(this.act?.runner && fitted && !this.pin)driveKnee(this,tg);
    if(this.b.c.build?.parts){
      this.steerSwing(tg);
      for(let h=0;h<2;h++)this.swingFoot(h,tg[h],dt);
    }
    if(fitted)this.supportHeight(dt,tg,rest*recover,drive*recover);
    if(this.slideStep || this.trailRise)trailHeight(this,tg,dt);
    // Get the hips under a low pass. Foot targets are already in world
    // space, so both knees absorb the load without sliding the soles.
    // Allow a little extra knee flexion to reach the top of a
    // stationary ball. Keep the feet on the same planted targets.
    if(this.receiveLow || this.receiveDrop || this.act?.floorBend){
      const floor=this.act?.floorReach!=null;
      let goal=0;
      if(!this.air && !this.pin && !this.fall){
        if(this.act?.floorBend){
          // A tall centre needs a deeper squat than a guard. Solve
          // the vertical shortfall of the nearer shoulder, leaving
          // wrist room above the ball and preserving both arm lengths.
          const shoulder=Math.min(P[3*B.LArm+1],P[3*B.RArm+1]);
          goal=this.act.floorBend*clamp((shoulder-this.act.floorReach)/k,0,.29);
        }else if(!this.act)goal=.116*(this.receiveLow||0);
      }
      const prev=this.receiveDrop||0;
      let sink=lerp(goal,prev,damp(goal>prev?.045:.086,dt));
      if(this.pin || this.air || this.fall || sink<.0001)sink=0;
      this.receiveDrop=sink;
      const shift=Math.min(k*sink,Math.max(0,P[1]-(floor ? .546 : .765)*k));
      b.root[1]-=shift;
      for(let i=1;i<3*NB;i+=3)P[i]-=shift;
    }
    if(fitted && this.act?.chase)loadStep(this,tg);
    this.stP = st; for (let h = 0; h < 2; h++) this.legIK(h, tg[h]); this.knees(dt); if (!window.NOJT) for (let h = 0; h < 2; h++) this.joints(h);
  }
  supportHeight(dt,tg,rest,drive){
    const {feet,k,b}=this,P=b.P;
    if(!rest && !drive && !this.strideLift && !this.stanceRoll){
      feet[0].releaseKnee=feet[1].releaseKnee=0;
      return;
    }
    // Solve a vertical displacement from each planted leg's own length
    // and horizontal spread. The first leg to extend limits both sides.
    // A trailing leg can finish its push while the recovery knee folds.
    let limit=.124*k,weight=0,left=0,right=0;
    const stride=drive && this.set!==this.sets.dribL && this.set!==this.sets.dribR;
    const scale=drive ? 1/(k*len2(this.vx,this.vz)) : 0;
    for(let h=0;h<2;h++){
      const f=feet[h],t=tg[h],j=(h?B.RUpLeg:B.LUpLeg)*3;
      const x=t[0]-P[j],z=t[2]-P[j+2];
      const along=(x*this.vx+z*this.vz)*scale;
      f.releaseKnee=drive*smooth(.07,.32,Math.abs(along))*
        (1-smooth(.035,.18,(t[1]-b.c.ankleY)/k));
      // A target still approaching its lock may already be in support.
      // Count that phase on a forward run, never a high recovery step.
      if(!(rest||drive) || !f.con || (f.st && !stride))continue;
      const len=h?this.rightA+this.rightB:this.lenA+this.lenB;
      const goal=len*(rest ? (this.set===this.sets.ready ? .988 : .998) : .996);
      const spare=Math.sqrt(Math.max(0,goal*goal-x*x-z*z))-(P[j+1]-t[1]);
      if(h)right=spare;else left=spare;
      limit=Math.min(limit,spare);
      const effort=stride ? (.46+.46*smooth(-.09,.3,-along))*
        (f.st ? 1-smooth(.09,.17,(t[1]-b.c.ankleY)/k) : 1) :
        .24+.59*smooth(.04,.34,-along);
      weight=Math.max(weight,rest,drive*effort);
    }
    // One ankle may sit further back or belong to a longer shin.
    // Share some of the unused reach with the other hip before lifting
    // the pelvis. Leave enough asymmetry for a relaxed weight shift.
    const planted=rest && feet[0].lock && feet[1].lock;
    if(planted || this.stanceRoll){
      const {D,c:{off}}=b;
      const target=planted ? rest*clamp(.64*(left-right)/(off[3*B.LUpLeg]-off[3*B.RUpLeg]),-.079,.079) : 0;
      const roll=this.pin || this.act ? 0 : lerp(target,this.stanceRoll,damp(planted ? .078 : .035,dt));
      this.stanceRoll=Math.abs(roll)>.0001 ? roll : 0;
      if(this.stanceRoll){
        qaxis(T,0,0,0,1,roll);
        qmul(D,0,D,0,T,0);
        // Keep each chain in its world orientation. Only move its base
        // with the pelvis. IK below still aims for the same planted toes.
        let dx,dy,dz;
        for(let i=1;i<NB;i++){
          const j=3*i;
          if(PARENT[i]===0){
            qrot(T,0,D,0,off[j],off[j+1],off[j+2]);
            dx=P[0]+T[0]-P[j];dy=P[1]+T[1]-P[j+1];dz=P[2]+T[2]-P[j+2];
            if(i===B.LUpLeg)left-=dy;
            if(i===B.RUpLeg)right-=dy;
          }
          P[j]+=dx;P[j+1]+=dy;P[j+2]+=dz;
        }
        if(planted)limit=Math.min(left,right);
      }
    }
    const lift=this.strideLift,goal=Math.min(Math.max(0,limit),(rest ? .124 : stride ? .056 : .046)*k)*weight;
    const next=this.pin?0:lerp(goal,lift,damp(goal>lift?(rest ? .084 : .036):.042,dt));
    this.strideLift=next>.0001?next:0;
    if(!this.strideLift)return;
    b.root[1]+=next;
    for(let j=1;j<NB*3;j+=3)P[j]+=next;
    // Don't straighten the unweighted knee in the middle of its swing.
    for(let h=0;h<2;h++)if(!feet[h].con)
      tg[h][1]+=next*smooth(.02,.11,(tg[h][1]-b.c.ankleY)/k);
  }
  // 腳踝、膝蓋不超過真人的活動範圍：勾腳背太多就把腳跟踮起來、側翻太多就讓腳跟著小腿斜；膝蓋骨永遠朝著彎的方向
  joints(h) {
    const { b, k } = this, P = b.P, D = b.D, off = b.c.off, iu = h ? B.RUpLeg : B.LUpLeg, il = iu + 1, ift = iu + 2, kt = ift + 1, s4 = il * 4, f4 = ift * 4, Q = this._jq || (this._jq = new Float32Array(12)), t = this._jt || (this._jt = new Float32Array(3));
    // The takeoff toe is a pivot. The opposite shoe, once clear
    // of the court, rotates about its ankle. Holding that toe fixed
    // in the air folds the knee back through the hanging cuff.
    const chase=this.act?.chase;
    const swing=chase?.foot===1-h ?
      smooth(.027,.12,(P[ift*3+1]-b.c.ankleY)/k)*
      smooth(.018,.11,(P[kt*3+1]-b.c.toeY)/k) : 0;
    for (let it = 0; it < 3; it++) {
      Q[0] = -D[s4]; Q[1] = -D[s4+1]; Q[2] = -D[s4+2]; Q[3] = D[s4+3]; qmul(Q, 4, Q, 0, D, f4); qrot(T, 0, Q, 4, 0, 1, 0); const uy = Math.max(.05, T[1]), p = Math.atan2(T[2], uy), r = Math.atan2(T[0], uy); qrot(T, 0, Q, 4, 0, 0, 1); const y = Math.atan2(T[0], T[2]);
      const ep = p < -.70 ? -.70 - p : p > 1.08 ? 1.08 - p : 0, er = r < -.56 ? -.56 - r : r > .56 ? .56 - r : 0, ey = Math.abs(y) < 2 ? (y < -.62 ? -.62 - y : y > .62 ? .62 - y : 0) : 0; if (Math.abs(ep) + Math.abs(er) + Math.abs(ey) < .01) break;
      const ax = ep * .8, ay = ey * .9, az = -er * .8, a = len3(ax, ay, az) || 1e-6, sn = Math.sin(a / 2) / a; Q[8] = ax * sn; Q[9] = ay * sn; Q[10] = az * sn; Q[11] = Math.cos(a / 2); Q[4] = D[f4]; Q[5] = D[f4+1]; Q[6] = D[f4+2]; Q[7] = D[f4+3]; const tx = P[kt*3], ty = P[kt*3+1], tz = P[kt*3+2]; qmul(D, f4, Q, 4, Q, 8); qnorm(D, f4); qrot(T, 0, D, f4, off[kt*3], off[kt*3+1], off[kt*3+2]);
      if(swing===1){
        for(let j=0;j<3;j++)P[kt*3+j]=P[ift*3+j]+T[j];
      }else{
        t[0]=lerp(tx-T[0],P[ift*3],swing);
        t[1]=lerp(ty-T[1],P[ift*3+1],swing);
        t[2]=lerp(tz-T[2],P[ift*3+2],swing);
        this.legIK(h,t,true);
      }
    }
    // 膝蓋的彎曲軸
    const ux = P[il*3] - P[iu*3], uy = P[il*3+1] - P[iu*3+1], uz = P[il*3+2] - P[iu*3+2], vx = P[ift*3] - P[il*3], vy = P[ift*3+1] - P[il*3+1], vz = P[ift*3+2] - P[il*3+2]; let cx = uy*vz - uz*vy, cy = uz*vx - ux*vz, cz = ux*vy - uy*vx; const cl = len3(cx, cy, cz), sf = cl / (len3(ux, uy, uz) * len3(vx, vy, vz) || 1), w = smooth(.14, .42, sf); if (w < .02) return; cx /= cl; cy /= cl; cz /= cl;
    for (let lower = 0; lower < 2; lower++) {
      const i = lower ? il : iu, g = lower ? .85 : 1;
      const dx = lower ? vx : ux, dy = lower ? vy : uy, dz = lower ? vz : uz;
      const l = len3(dx, dy, dz) || 1, nx = dx / l, ny = dy / l, nz = dz / l; qrot(T, 0, D, i*4, 1, 0, 0); let ax = T[0], ay = T[1], az = T[2]; const q = ax*nx + ay*ny + az*nz; ax -= nx*q; ay -= ny*q; az -= nz*q; const sn = (ay*cz - az*cy) * nx + (az*cx - ax*cz) * ny + (ax*cy - ay*cx) * nz, cs = ax*cx + ay*cy + az*cz; let a = Math.atan2(sn, cs); a *= w * g * (1 - smooth(1.2, 2.7, Math.abs(a))); if (Math.abs(a) < .01) continue; const s = Math.sin(a / 2); T[0] = nx * s; T[1] = ny * s; T[2] = nz * s; T[3] = Math.cos(a / 2); T[4] = D[i*4]; T[5] = D[i*4+1]; T[6] = D[i*4+2]; T[7] = D[i*4+3]; qmul(D, i*4, T, 0, T, 4); qnorm(D, i*4); }
  }
  // 這隻腳要放在 (x, z)：跟另一隻腳左右至少隔一個鞋寬。回傳 [x, z, 原本重疊多少]
  // 站著不動時兩腳不可以左右交叉（左腳跑到右腳右邊）：兩條小腿會交叉成 X 穿過去；交叉了就把這隻腳挪回自己那一側（走動中的交叉步不管）
  apart(h, x, z) {
    const o = this._ap || (this._ap = [0, 0, 0]), O = this.feet[1 - h], k = this.k, D = this.b.D; o[0] = x; o[1] = z; o[2] = 0; if (O.px == null) return o; qrot(T, 0, D, (h ? B.LFoot : B.RFoot) * 4, 0, 0, 1); qrot(T, 4, D, (h ? B.RFoot : B.LFoot) * 4, 0, 0, 1); let fx = T[0] + T[4], fz = T[2] + T[6]; const l = len2(fx, fz); if (l < .3) return o; fx /= l; fz /= l;
    const sg = h ? -1 : 1, still = O.lock && len2(this.vx, this.vz) < .35 && !(this.act && this.act.air), off = this.b.c.off, kt = (B.LFoot + 1) * 3, Lh = len2(off[kt], off[kt + 2]); let d = 0, ov = 0;
    // 腳尖對腳尖、腳跟對腳跟各檢查一次：腳尖朝外張開時（八字站），腳尖隔得夠開，腳跟卻可能疊在一起，兩條小腿下半段就穿過去了
    for (let e = 0; e < 2; e++) { const rx = x - O.px - (e ? (T[4] - T[0]) * Lh : 0), rz = z - O.pz - (e ? (T[6] - T[2]) * Lh : 0), al = Math.abs(rx * fx + rz * fz), far = (e ? .27 : .32) * k; if (al > far) continue; const lat = (rx * fz - rz * fx) * sg, need = (e ? .102 : .108) * k * (1 - smooth(far - .10 * k, far, al)); if (still ? lat >= need : Math.abs(lat) >= need) continue; const to = still || lat > -.055 * k ? need : -need, q = (to - lat) * sg; if (Math.abs(q) > Math.abs(d)) d = q; ov = Math.max(ov, still ? need - lat : need - Math.abs(lat)); }
    // The tip of one shoe can line up with the back of the other.
    // Open that step lengthwise while it is still coming in. Do not
    // move the planted toes when the player turns on the forefoot.
    let lead=0;
    if(O.lock && this.b.c.build?.parts){
      const dx=x-O.px,dz=z-O.pz;
      const along=dx*fx+dz*fz,lat=dx*fz-dz*fx+d;
      const forward=Math.abs(along)/k;
      if(forward>.201 && forward<.422 && Math.abs(lat)<.163*k){
        const room=smooth(.163,.058,Math.abs(lat)/k)*smooth(.201,.307,forward);
        lead=Math.sign(along)*Math.min(.077,.422-forward)*k*room;
      }
    }
    if(!d && !lead)return o;
    o[0]=x+fz*d+fx*lead;
    o[1]=z-fx*d+fz*lead;
    o[2]=Math.max(ov,Math.abs(lead));
    return o;
  }
  // 兩個膝蓋靠太近：各自往外轉一點（腳和屁股都不動）
  knees(dt) {
    const { b, k } = this, P = b.P, D = b.D, a = B.LLeg * 3, c = B.RLeg * 3, dx = P[a] - P[c], dy = P[a+1] - P[c+1], dz = P[a+2] - P[c+2], d = len3(dx, dy, dz), need = (b.c.build?.parts ? .185 : .142) * k; let t = 0; if (d < need && this.lift < .5) t = (need - d) / 2; this.kn = lerp(t, this.kn || 0, damp(t > (this.kn || 0) ? .02 : .07, dt)); if (this.kn < .003) return;
    for (let h = 0; h < 2; h++) { const u = h ? B.RUpLeg : B.LUpLeg, il = u + 1, f = u + 2; let x = P[f*3] - P[u*3], y = P[f*3+1] - P[u*3+1], z = P[f*3+2] - P[u*3+2]; const l = len3(x, y, z) || 1; x /= l; y /= l; z /= l; const kx = P[il*3] - P[u*3], ky = P[il*3+1] - P[u*3+1], kz = P[il*3+2] - P[u*3+2], q = kx*x + ky*y + kz*z, ox = kx - x*q, oy = ky - y*q, oz = kz - z*q, r = len3(ox, oy, oz); if (r < .025) continue;
      const cx = y*oz - z*oy, cy = z*ox - x*oz, cz = x*oy - y*ox, sg = h ? -1 : 1, s = (cx * dx + cy * dy + cz * dz) * sg / (d || 1) / r, an = Math.sign(s || 1) * Math.min(.5, this.kn / r) * smooth(0, .5, Math.abs(s)), sn = Math.sin(an / 2); if (Math.abs(an) < .004) continue; T[0] = x * sn; T[1] = y * sn; T[2] = z * sn; T[3] = Math.cos(an / 2); for (const j of [u, il]) { T[4] = D[j*4]; T[5] = D[j*4+1]; T[6] = D[j*4+2]; T[7] = D[j*4+3]; qmul(D, j*4, T, 0, T, 4); qnorm(D, j*4); } qrot(T, 8, T, 0, kx, ky, kz); P[il*3] = P[u*3] + T[8]; P[il*3+1] = P[u*3+1] + T[9]; P[il*3+2] = P[u*3+2] + T[10]; }
  }
  // Keep the direction of flexion continuous around the hip-ankle axis.
  // Near a straight leg, the pole from the source animation is ill-defined.
  bendPlane(h,dx,dy,dz,ox,oy,oz,refit=false) {
    const F=this.feet[h], prev=F.pole;
    const length=len3(ox,oy,oz)||1;
    ox/=length;oy/=length;oz/=length;
    if(prev){
      const q=prev[0]*dx+prev[1]*dy+prev[2]*dz;
      let a=prev[0]-q*dx,b=prev[1]-q*dy,c=prev[2]-q*dz;
      const scale=len3(a,b,c);
      if(scale>.15){
        a/=scale;b/=scale;c/=scale;
        const i=dy*c-dz*b,j=dz*a-dx*c,l=dx*b-dy*a;
        const error=Math.atan2(i*ox+j*oy+l*oz,a*ox+b*oy+c*oz);
        const dt=refit?0:this.supportDt, v=clamp(error*32,-9,9);
        const limit=dt*255;
        const rate=F.swingRate=clamp(v,(F.swingRate||0)-limit,(F.swingRate||0)+limit);
        const angle=rate*dt, s=Math.sin(angle), t=Math.cos(angle);
        ox=a*t+i*s;oy=b*t+j*s;oz=c*t+l*s;
      }
    }
    const out=prev || (F.pole=new Float32Array(3));
    out[0]=ox;out[1]=oy;out[2]=oz;
    if(!refit && this.act?.chase)aimKnee(this,h,dx,dy,dz,out);
    // On a sideways close-out the chest turns to the ball before
    // the feet. The direction of travel can point through the other
    // thigh. Bound the inward swing in the pelvis frame, not world
    // space. Rotate around the hip-to-ankle line to preserve both
    // the length of the leg and its contact with the floor.
    if(dy<-.22){
      const P=this.b.P,s=h?-1:1;
      const x=P[42]-P[54],z=P[44]-P[56];
      const medial=-s*(out[0]*x+out[2]*z);
      if(medial>.022*this.k){
        const along=x*dx+z*dz;
        const u=x-along*dx,v=-along*dy,w=z-along*dz;
        const span=len3(u,v,w);
        if(span>.058*this.k){
          const inward=medial/span;
          if(inward>.162){
            const i=dy*w-dz*v,j=dz*u-dx*w,l=dx*v-dy*u;
            const front=out[0]*i+out[1]*j+out[2]*l;
            const weight=smooth(-.22,-.56,dy)*smooth(-.29,.024,front/span);
            const give=.162+.097*(1-Math.exp(-10.31*(inward-.162)));
            const a=-s*give/span,b=Math.sqrt(1-give*give)/span;
            const p=lerp(out[0],a*u+b*i,weight),q=lerp(out[1],a*v+b*j,weight);
            const r=lerp(out[2],a*w+b*l,weight),m=1/(len3(p,q,r)||1);
            out[0]=p*m;out[1]=q*m;out[2]=r*m;
          }
        }
      }
    }
    return out;
  }
  // A foot travelling past the body is in swing phase, even if the mocap
  // contact tag belongs to the previous clip. Clear the floor before landing.
  // Give the recovering ankle room to pass the loaded one. The
  // incoming clip may still be in the old heading during a turn.
  // Steer the targets before the tracking filter and leg IK: a late
  // hip rotation alone would drive the instep down into the floor.
  steerSwing(tg){
    const L=this.feet[0],R=this.feet[1];
    if(this.pin)return;
    // The incoming motion can set its contact bit one sample before
    // the shoe actually lands. A turning player would instantly lose
    // all swing clearance and plant across the other shin. Finish
    // steering this last sample, then leave the loaded mark alone.
    const touch=L.lock && R.lock;
    if(touch && (L.held && R.held || this.pvOn || this.screenStance ||
       this.goal.stripe || this.fall || this.landing || this.act && !this.act.handleMove))return;
    const a=tg[0],b=tg[1],{P}=this.b,k=this.k;
    const dx=a[0]-b[0],dz=a[2]-b[2],dy=Math.abs(a[1]-b[1]);
    if(dx*dx+dz*dz>.81*.81*k*k || dy>.315*k)return;
    const hx=P[42]-P[54],hz=P[44]-P[56],span=len2(hx,hz);
    if(span<.08*k)return;
    const x=hx/span,z=hz/span,side=(dx*x+dz*z)/k;
    if(side>.148)return;
    const along=Math.abs(dx*z-dz*x)/k;
    const reach=touch?smooth(.669,.335,along):smooth(.56,.221,along);
    const near=reach*smooth(.315,.121,dy/k);
    const move=near*Math.min(touch?.172:.37,.148-side)*smooth(touch?.074:.148,touch?-.036:.063,side)*k;
    if(!move)return;
    const l=L.lock&&(!touch||L.held)?0:R.lock&&(!touch||R.held)?move:.5*move;
    a[0]+=l*x;a[2]+=l*z;
    b[0]-=(move-l)*x;b[2]-=(move-l)*z;
    if(touch){
      if(l){L.px=L.lx+=l*x;L.pz=L.lz+=l*z}
      if(l<move){R.px=R.lx-=(move-l)*x;R.pz=R.lz-=(move-l)*z}
    }
  }
  // A motion tag can report touchdown before a turning shoe has
  // finished following the new heading. Transfer the load where the
  // forefoot actually arrived, once, before locking its world mark.
  // Do not pull a weight-bearing foot inwards on the following frame.
  landStride(){
    const {feet,k}=this,{P}=this.b;
    const h=feet[0].held?1:0;
    const f=feet[h],other=feet[1-h],o=h?63:51;
    if(f.held)return;
    const pair=!other.held;
    if(!pair && (this.landing || this.act && !this.act.handleMove))return;
    const dx=f.lx-other.lx,dz=f.lz-other.lz;
    if(dx*dx+dz*dz>.81*.81*k*k)return;
    const x=P[o]-f.lx,z=P[o+2]-f.lz,d=len2(x,z);
    const hx=P[42]-P[54],hz=P[44]-P[56];
    const scale=(h?-1:1)/(len2(hx,hz)||1);
    const a=hx*scale,b=hz*scale;
    const along=Math.abs(dx*b-dz*a)/k,side=(dx*a+dz*b)/k;
    // Account for the ball of each shoe either side of the toe
    // joints. Long strides still pass one another freely.
    const left=footprint(this.b.c,0),right=footprint(this.b.c,1);
    const width=(left?.[2]?.[3]||.066)+(right?.[2]?.[3]||.066)+.066;
    if(side>=width+.03 || along>.704)return;
    // If the hips have already turned across the old heading, the
    // knees close before the ankles. Catch the wider footprint there.
    const crossing=smooth(.055,-.124,side)*smooth(.704,.443,along);
    const narrow=smooth(width+.03,width-.04,side)*smooth(.45,.278,along);
    const outward=x*a+z*b;
    const reach=Math.max(.136*narrow,.235*crossing);
    const t=!pair && d>.008*k ? Math.min(.92,reach*k/d)*smooth(.002,.036,outward/k) : 0;
    const room=k*width*smooth(.434,.271,along);
    const gap=Math.max(0,room-side*k-t*outward);
    const open=Math.min(gap,Math.max(0,.151*k-t*d))*smooth(-.19,-.051,side);
    // A two-foot landing shares the space around the original
    // midpoint. Neither foot has taken load yet.
    const half=pair?.5*open:0;
    if(half){
      other.px=other.lx-=a*half;
      other.pz=other.lz-=b*half;
    }
    f.lx+=t*x+a*(open-half);f.lz+=t*z+b*(open-half);
    f.px=f.lx;f.pz=f.lz;
  }
  swingFoot(h,t,dt){
    const F=this.feet[h],{b,k}=this,P=b.P;
    const f=h?B.RFoot:B.LFoot, toe=f+1;
    // A turning pelvis can leave an old swing target behind the
    // opposite thigh. Stop the free leg crossing through that cuff.
    // Correct the goal before velocity filtering and two-bone IK.
    if(!F.lock){
      const i=3*(f-2),j=h?42:54;
      const dx=P[i]-P[j],dz=P[i+2]-P[j+2],span=len2(dx,dz);
      if(span>.09*k){
        const inside=((P[i]-t[0])*dx+(P[i+2]-t[2])*dz)/span;
        const surplus=inside-.315*k;
        if(surplus>0){
          const move=surplus-.085*k*(1-Math.exp(-surplus/(.085*k)));
          t[0]+=move*dx/span;t[2]+=move*dz/span;
        }
      }
    }
    let weight=0;
    if(this.act?.wingStep && this.act.stroke && !this.air && !this.landing){
      qrot(T,0,b.D,f*4,b.c.off[toe*3],b.c.off[toe*3+1],b.c.off[toe*3+2]);
      weight=passStep(this,h,t,T);
    }
    const x=t[0],z=t[2],n=dt*60;
    if(!F.track || dt<=0 || dt>.075){
      F.track=[x,t[1],z,0,0,0,0];return;
    }
    const a=F.track;
    // A damped tracking filter keeps the landing point fixed when the
    // tagged support foot stops. Avoid a distance-triggered snap.
    const retain=Math.exp(-dt*49),lead=retain*.35;
    // At foot strike, brake the incoming horizontal swing faster than
    // the vertical one. The knee can still flex as the heel comes down.
    const strike=F.lock && this.landing && !this.act?.air;
    const drag=strike?Math.exp(-dt*88):retain,carry=strike?drag*.14:lead;
    const tx=lerp(x,a[0],drag)+a[3]*carry*n;
    const tz=lerp(z,a[2],drag)+a[5]*carry*n;
    // During a cut an outgoing contact tag can be metres away from
    // the next one. Ease the swing in world space before applying IK.
    const dx=tx-a[0],dz=tz-a[2],d=len2(dx,dz);
    const top=.205*k*n,zone=.085*k*n;
    const scale=d>top-zone?(top-zone*Math.exp((top-zone-d)/zone))/d:1;
    t[0]=a[0]+dx*scale;t[2]=a[2]+dz*scale;
    a[3]=(t[0]-a[0])/n;a[5]=(t[2]-a[2])/n;
    a[0]=t[0];a[2]=t[2];
    const v=len2(a[3],a[5])/k;
    // Braking a moving foot over its landing mark still has horizontal
    // speed. Shed the old swing clearance instead of lifting it again.
    const plant=strike && this.landing.foot===h && this.landing.hold>0;
    // The tagged take-off foot is already braking. Its horizontal
    // velocity must not start another swing and lift it before load.
    const run=this.act?.runner;
    const stop=this.act?.stopFoot===h;
    const brace=stop?smooth(this.act.from,this.act.ev.off-5,this.f)*
      (1-smooth(this.act.ev.off-.5,this.act.ev.off+2,this.f)):
      run && run.hand!==h ?
      smooth(this.act.from,this.act.ev.off-2.45,this.f)*
      (1-smooth(this.act.ev.off-.5,this.act.ev.off+2,this.f)) : 0;
    const clearance=plant ? 0 : .099*k*smooth(.017,.14,v)*(1-brace);
    a[6]=lerp(clearance,a[6],damp(plant ? .009 : clearance>a[6] ? .011 : .022,dt));
    qrot(T,0,b.D,f*4,b.c.off[toe*3],b.c.off[toe*3+1],b.c.off[toe*3+2]);
    const floor=Math.max(b.c.ankleY,b.c.toeY-T[1]);
    const goal=lerp(Math.max(t[1],floor+a[6]),floor,Math.max(weight,brace));
    t[1]=Math.max(floor,goal-.049*k,lerp(goal,a[1],retain*.8)+a[4]*lead*n);
    if(brace)t[1]=lerp(t[1],goal,brace);
    a[4]=(t[1]-a[1])/n;a[1]=t[1];
  }
  legIK(h, t, refit=false) {
    const { b } = this, P = b.P, D = b.D, iu = h ? B.RUpLeg : B.LUpLeg, il = iu + 1, ift = iu + 2, A = h && b.c.build?.parts ? this.rightA : this.lenA, C = h && b.c.build?.parts ? this.rightB : this.lenB, hx = P[iu*3], hy = P[iu*3+1], hz = P[iu*3+2]; let dx = t[0] - hx, dy = t[1] - hy, dz = t[2] - hz; const d0 = len3(dx, dy, dz) || 1e-6, Lm = A + C, span=b.c.build?.parts ? .063-.057*this.extension : .033, da = Lm * (.998-span), d = d0 < da ? Math.max(.2, d0) : da + Lm * span * (1 - Math.exp(-(d0 - da) / (Lm * span))); dx /= d0; dy /= d0; dz /= d0;
    // 膝蓋朝向：看片段原本「髖→踝」那條線，膝蓋偏向哪邊，再跟著目標方向一起轉（腳被移開很多時膝蓋也不會翻面）；腿快打直時改用大腿正前方
    let ax = P[ift*3] - hx, ay = P[ift*3+1] - hy, az = P[ift*3+2] - hz; const al = len3(ax, ay, az) || 1; ax /= al; ay /= al; az /= al; let ox = P[il*3] - hx, oy = P[il*3+1] - hy, oz = P[il*3+2] - hz, q = ox*ax + oy*ay + oz*az; ox -= ax*q; oy -= ay*q; oz -= az*q; const m0 = len3(ox, oy, oz) || 1e-6, w = smooth(.14, .42, m0 / A) / m0;
    qrot(T, 0, D, iu*4, 0, 0, 1); let zx = T[0], zy = T[1], zz = T[2]; q = zx*ax + zy*ay + zz*az; zx -= ax*q; zy -= ay*q; zz -= az*q; const zl = (1 - w * m0) / (len3(zx, zy, zz) || 1); ox = ox * w + zx * zl; oy = oy * w + zy * zl; oz = oz * w + zz * zl; qbetween(T, 4, ax, ay, az, dx, dy, dz); qrot(T, 0, T, 4, ox, oy, oz); ox = T[0]; oy = T[1]; oz = T[2]; q = ox*dx + oy*dy + oz*dz; ox -= dx*q; oy -= dy*q; oz -= dz*q; const ol = len3(ox, oy, oz) || 1;
    if(b.c.build?.parts) {
      if(this.screenLoad){
        screenKnee(this,h,dx,dy,dz,T,ox,oy,oz);
        ox=T[0];oy=T[1];oz=T[2];
      }
      // A toe roll may correct the ankle three times in this tick.
      // Reproject the current bend for each correction. Advancing
      // the pivot again here would spend up to four frames of turn.
      const pole=this.bendPlane(h,dx,dy,dz,ox,oy,oz,refit && this.act?.chase?.braking);
      ox=pole[0]*ol;oy=pole[1]*ol;oz=pole[2]*ol;
    }
    const x = (A*A - C*C + d*d) / (2*d), hh = Math.sqrt(Math.max(0, A*A - x*x)) / ol, kx = dx*x + ox*hh, ky = dy*x + oy*hh, kz = dz*x + oz*hh; qrot(T, 0, D, iu*4, 0, -1, 0); qbetween(T, 4, T[0], T[1], T[2], kx, ky, kz); T[8] = D[iu*4]; T[9] = D[iu*4+1]; T[10] = D[iu*4+2]; T[11] = D[iu*4+3]; qmul(D, iu*4, T, 4, T, 8); qnorm(D, iu*4);
    qrot(T, 0, D, il*4, 0, -1, 0); qbetween(T, 4, T[0], T[1], T[2], dx*d - kx, dy*d - ky, dz*d - kz); T[8] = D[il*4]; T[9] = D[il*4+1]; T[10] = D[il*4+2]; T[11] = D[il*4+3]; qmul(D, il*4, T, 4, T, 8); qnorm(D, il*4);
    P[il*3] = hx + kx; P[il*3+1] = hy + ky; P[il*3+2] = hz + kz; P[ift*3] = hx + dx*d; P[ift*3+1] = hy + dy*d; P[ift*3+2] = hz + dz*d; const kt = ift + 1, o = b.c.off; qrot(T, 0, D, ift*4, o[kt*3], o[kt*3+1], o[kt*3+2]); P[kt*3] = P[ift*3] + T[0]; P[kt*3+1] = P[ift*3+1] + T[1]; P[kt*3+2] = P[ift*3+2] + T[2];
  }
  clipToe(h, o) { const db = this.db, m = this.mir, i = clamp(Math.round(this.f), 0, db.N - 1), X = db.X, C = db.C, w = i * 21 + ((h ^ (m ? 1 : 0)) ? 12 : 9), rx = X[i*C+69] / 2000, rz = X[i*C+70] / 2000, a = X[i*C+71] / 10000, dx = db.W[w] - rx, dz = db.W[w+2] - rz, c = Math.cos(a), s = Math.sin(a), lx = (c * dx - s * dz) * (m ? -1 : 1) * this.k, lz = (s * dx + c * dz) * this.k, y = this.root.yaw, c2 = Math.cos(y), s2 = Math.sin(y); o[0] = this.root.x + c2 * lx + s2 * lz; o[1] = this.root.z - s2 * lx + c2 * lz; }
}
// 集合：依片段標籤挑可搜尋的幀
export function buildSets(db) {
  const W = MM.W || [1, 1.5, .75, 1, 1, 0, 0, 0], mk = (fn, w, end = 8) => { const l = []; const bad = (c, i) => { const B = c.bad; if (B) for (const [a, b] of B) if (i - c.s >= a && i - c.s <= b) return true; return false; }; for (const m of [false, true]) for (const c of db.clips) for (let i = c.s, z = c.e - Math.max(end, Math.min(MM.tail, Math.round((c.e - c.s) * .3))); i < z; i++) if (fn(c, i, m) && !bad(c, i)) l.push([i, m]); return db.makeSet(l, w); };
  const mv = i => { const c = db.clips[db.cid[i]], a = Math.max(c.s, i - 3), b = Math.min(c.e - 1, i + 3); return len2(db.X[b*db.C+69] - db.X[a*db.C+69], db.X[b*db.C+70] - db.X[a*db.C+70]) / 2000 * 30 / Math.max(1, b - a); };   // 這一格的移動速度
  const calm = new Uint8Array(db.N); for (const c of db.clips) { let run = 0; for (let i = c.e - 1; i >= c.s; i--) { run = mv(i) < .35 ? run + 1 : 0; calm[i] = run >= Math.min(24, Math.max(8, c.e - i - 1)) ? 1 : 0; } }
  const S = { calm, ready: mk((c, i) => c.t === 'R' || (c.t === 'F' && mv(i) > .4), W, 5), recv: mk((c, i) => c.t === 'R' || (c.t === 'F' && mv(i) > 1.2), W, 5), rest: mk((c, i) => c.t === 'W' || (c.t === 'F' && mv(i) > .4), W, 5), free: mk(c => c.t === 'F', W), def: mk(c => c.t === 'G', W, 6), hold: mk(c => c.t === 'H', W), tri: mk(c => c.t === 'T', W, 5) };
  const SA = {}, stopAt = c => { if (SA[c.n] == null) { let i = c.s + 8; while (i < c.e - 6 && mv(i) > .3) i++; SA[c.n] = i; } return SA[c.n]; };   // 急停片段用到快停下來為止，之後交給原地運球
  const D = (hand, m) => (c, i, mir) => { if (c.t !== 'D' || !c.ev) return false; const h = db.bh[i]; if (!h || (mir ? 3 - h : h) !== hand) return false; if (db.xs[i]) return false; if (c.n.startsWith('dStop') ? i > stopAt(c) : c.n !== 'dIdle' && mv(i) < .3 && db.X[i * db.C + 67] / 4000 > .93) return false; /* 站著運球一律用膝蓋彎的站姿 */ const v = c.ev, e = i - c.s; return e <= v[v.length-1][2] + 10; };
  const WD = [1, 1.5, .7, .9, 1, .8, .5, 1.1]; S.dribR = mk(D(2), WD, 5); S.dribL = mk(D(1), WD, 5);
  const WM = [.8, .8, .9, 1, 1.1, .8, .4, .8], M = { x: [[], []], l: [[], []], b: [[], []], s: [[], []] }; for (const c of db.clips) if (c.t === 'D' && c.ev) c.ev.forEach((v, k) => { if (v.length < 5) return; const h = v[1] === 'R' ? 1 : 0, a = Math.max(c.s, c.s + v[0] - 12, k ? c.s + c.ev[k-1][2] : 0); for (let i = Math.ceil(a); i < c.s + v[0] - 1; i++) { M[v[4]][h].push([i, false]); M[v[4]][1 - h].push([i, true]); } });
  S.mv = {}; for (const t in M) S.mv[t] = M[t].map(l => l.length ? db.makeSet(l, WM) : null);
  S.low = mk((c, i) => c.t === 'G' && db.X[i * db.C + 67] / 4000 < .945, W, 6); return S;
}
