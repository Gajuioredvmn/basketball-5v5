import { personaOf } from './persona.js';
import { PlayerReaction, reactToPlay } from './player-reaction.js';

// ================= 球員（每隊 10 人：5 先發 + 5 替補） =================
// 同一份名單內先保留各種回合共用的欄位，避免球員依照首次觸球、
// 投籃或搶板的先後順序改變物件布局。尚未觸發的狀態仍為 undefined。
class PlayerState {
  constructor(profile) {
    this.numTex = this.fc = this.face = this.reach = this.runLift = this.fallen = this.mv = undefined;
    this.breakT = this.biteT = this.ftSpot = this.queue = this.appr = this.post = this.moveOn = undefined;
    this.facing0 = this.intro = this.amb = this.hidden = this.scripted = this.forceStyle = this.forceMake = undefined;
    this.oop = this.tipYaw = undefined;
    // 運球、投籃和接傳球
    this.act = this.evs = this.sh = this.shotX = this.shotZ = this.shotKind = this.shotGrade = undefined;
    this.timingErr = this.released = this.reachBall = undefined;
    this.preShot = this.outTo = this.dbuf = null; this.catchT = this.recvInKey = this.passYaw = this.passSpd = this.passTo = this.passKind = this.wantLob = this.bounceLane = undefined;
    this.pre = undefined;
    this.moveKind = this.combo = this.jabs = this.lastMove = this.lastMoveT = this.lastClip = this.backT = this.backC = undefined;
    this.triT = this.lookT = undefined;
    this.pumpCD = this.pumpT = this.rimT = this.follow = this.fade = this.reverse = this.floater = undefined;
    this.euro = this.lupick = this.clutched = undefined;
    // 跑位、掩護和碰撞
    this.space = this.guard = this.drive = this.plan = this.sprint = this.acc = this.pvx = undefined;
    this.pvz = this._arr = this._cl = this._ps = this._by = undefined;
    this.vcutT = this.relocT = this.reloc = this.cutSide = this.screenHitT = this.screening = this.lane = undefined;
    this.avT = this.avS = this.hipT = this.hipS = this.brT = this.brA = this.bumpS = undefined;
    this.burstT = this.sqT = this.fmT = this.freeT = this.closeT = this.svCD = undefined;
    // 防守、籃板與表情
    this.stealHand = this.contestOf = this.handsUp = this.tipped = this.prevDistB = this.blT = this.blh = undefined;
    this.blOn = this.blq = this.swAt = this.slowAt = this.d3o = undefined;
    this.swat = this.cutFor = this.fkT = this.fk = this.cutWay = this.rsp = this.openH = this.openS = this.frM = this.frT = this.laneCut = this.outAt = this.outH = this.outV = this.gg = this.wantAt = this.opT = this.vc = this.tgT = this.gotFrom = this.postUp = this.postPick = this.rbT = this.beatBoxT = this.boxedT = this.boxing = this.pk_rb1 = this.pk_rb2 = this.pk_rb3 = undefined;
    this.pk_rb4 = this.pk_rb5 = this.pk_rb6 = this.pk_rb7 = this.pk_gr1 = this.pk_gr2 = undefined;
    this.chat = this.fabric = this.cel = this.celebT = this.dejT = this.emo = this.emq = undefined;
    Object.assign(this, profile);
  }
}
const roster = [[], []], teams = [[], []]; let players = [], ctrl = null;
const newStats = () => ({ pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, pf: 0, tov: 0, sec: 0 });
const FLOAT_SK = { 11: 1.35, 110: 1.28, 3: 1.2, 0: 1.12, 101: 1.12, 121: 1.1, 20: 1.06, 109: 1.05, 230: 1.3, 204: 1.15, 213: 1.2, 217: 1.18, 206: 1.08, 319: 1.2, 301: 1.18, 322: 1.12, 302: 1.1, 477: 1.38, 412: 1.16, 403: 1.24, 433: 1.12, 428: 1.1, 505: 1.15, 507: 1.18, 520: 1.2, 511: 1.16 }; // 拋投的能力（後衛、射手最會）
// 招牌動作（投籃、抓框、慶祝、站姿）借用哪一位的片段；沒寫就用自己的
const SIDOF = { 204: 3, 230: 110, 206: 15, 212: 121, 255: 150, 213: 0, 217: 11, 224: 109, 231: 23, 244: 133,
  302: 105, 322: 11, 316: 109, 332: 125, 345: 34, 301: 101, 319: 102, 327: 7, 335: 20, 352: 42,
  412: 102, 477: 7, 433: 110, 440: 20, 499: 133, 403: 0, 428: 11, 421: 109, 441: 125, 466: 34, 505: 105, 511: 110, 525: 114, 544: 125, 588: 34, 507: 3, 520: 8, 529: 15, 536: 23, 554: 150 };
// 名冊上的一個人。t＝這一場在哪一邊（0 我方、1 對手），club＝哪一隊
function makePlayer(club, i, t) {
  const role = i % 5, bench = i >= 5, [model, name, en, num, arch] = ROSTER[club][i], uid = club * 100 + num, a = { pass: 1, jmp: 1, postA: 1, slash: 0, ...ATTR[role] }, ar = ARCH[arch]; a.arch = ar.name; a.bag = bagOf(arch, uid);
  for (const [k, v] of Object.entries(ar.m)) a[k] = k === 'slash' ? 1 : a[k] * v; if (ar === ARCH.slasher || ar === ARCH.star) a.canDunk = true;
  if (bench) for (const k of ['spd', 'shoot', 'three', 'ft', 'def', 'blk', 'reb', 'handle']) a[k] *= 0.97;
  const H = HEIGHT[model];
  return new PlayerState({ team: t, club, uid, sid: SIDOF[uid], role, idx: bench ? -1 : role, num, name, en, model, ...a, H, scale: H / 1.96, hcm: Math.round(H * 100), A: null, pos: V3(), vel: V3(), facing: 0, jy: 0, action: null, actT: 0, slowT: 0, stealCD: 0, moveCD: 0, openT: 0, noGrabT: 0, holdT: 0, decT: 0, contestT: -1, cutT: rand(3, 8), cutting: 0, landT: 0, keyT: 0, dkeyT: 0,
    dunk: null, drib: false, usedDrib: false, sta: 1, st: newStats(), onCourt: !bench, chair: -1, walkTo: null, style: (num * 7 + club * 3) % 6, lefty: [0, 109, 125, 217, 319, 403, 511, 536].includes(uid), floatSk: FLOAT_SK[uid] || (role >= 4 ? 0.8 : 0.95) });
}
const CLUB_PAIR = (() => { const q = (params.get('clubs') || '').split(',').map(Number), v = params.has('clubs') ? q : store.get('clubs', [0, 1]); return Array.isArray(v) && CLUBS[v[0]] && CLUBS[v[1]] && v[0] !== v[1] ? v : [0, 1]; })();   // 網址 ?clubs=2,0＝我方新竹、對手台北
function fillRoster(t, club) { roster[t].length = 0; for (let i = 0; i < 10; i++) roster[t].push(makePlayer(club, i, t)); }
for (let t = 0; t < 2; t++) fillRoster(t, CLUB_PAIR[t]);
function rebuildLists() { for (let t = 0; t < 2; t++) { teams[t] = [null, null, null, null, null]; for (const p of roster[t]) if (p.onCourt) teams[t][p.idx] = p; } players = [...teams[0], ...teams[1]].filter(Boolean); }
rebuildLists();
const jerseyOf = p => { const c = kitOf(S.colors, p.team);   /* 兩隊球衣太像，客隊換白底球衣 */ return { pri: new THREE.Color(c.color), trim: new THREE.Color(c.trim), num: c.num, edge: c.trim === c.num ? c.dark : c.trim }; };
function attach(p) {
  const c = CH[p.model]; if (!c || p.A) return; const j = jerseyOf(p); p.numTex = numberTexture(null, CLUBS[p.club].city, p.en, p.num, j.num, j.edge);
  const m = charMaterial(c, { pri: 0xffffff, trim: 0xffffff, num: p.numTex, tat: TATF[p.uid] }); m.userData.u.uPri.value.copy(j.pri); m.userData.u.uTrim.value.copy(j.trim); m.envMapIntensity = 1; p.fc = FACEOF[p.uid]; p.face = new Face(m, p.num);
  p.A = new Actor(db, c, m, sets, p.uid % 100 + p.club * 50); p.A.body.group.visible = false; scene.add(p.A.body.group); if (p.lefty) p.A.hand = 0; p.A.ev = (k, a, b) => ballEvent(p, k, a, b); if (HAIRDO[p.uid] && HAIRF[HAIRDO[p.uid].style]) p.hair = new Hair(HAIRF[HAIRDO[p.uid].style], c, p.A.body, HAIRDO[p.uid]); p.reach = c.jp[BN.LArm * 3 + 1] + p.A.aA + p.A.aB + .10 * p.A.k + .06; p.A.an.place(p.pos.x, p.pos.z, p.facing);
  p.face.reaction = p.A.an.reaction = new PlayerReaction(p.uid, p.fc?.[0]);
  p.A.an.persona = personaOf(db, p.uid, ROSTER[p.club].find(r => r[0] === p.model)?.[4], p.H);   // 站姿、跑姿、運球高低、手怎麼擺、愛用哪一種步伐：六十個人都不一樣
  // Set up the starting lineup's buffers during model loading. No module
  // compilation or rest-mesh copy on the first dribble after tip-off.
  if(p.onCourt)p.A.body.cloth?.prepare();
  // 依實際摸高和助跑彈跳判定。後衛須在空檔全速切入才夠得著。
  p.runLift = Math.min(1.055, .945*p.jmp + .084*smooth(2.5,2.14,p.reach));
  p.canDunk = RIM_H+.155-p.reach <= p.runLift;
}
// 這一拍拍得多用力（0～1）：換手類的招式（體前、胯下、背後）和灌籃前助跑的那一兩拍最用力，從慢到快起跑的頭幾拍次之；其他只看球速
const POW = { xover: 1, dbl: 1, cross: 1, behind: 0.9, spin: 0.5, hesi: 0.55, stepback: 0.6 };
function dribPower(p) { let w = 0; const k = p.mv ? p.mv.kind : p.lastMoveT > 0.35 ? p.lastMove : null; if (k) w = POW[k] ?? 0.5; if (p.appr && p.dkpick) w = 1; /* 灌籃前助跑的最後一兩拍 */ else if (p.canDunk && distB(p) < 6.6 && speedOf(p) > 3.6) { const B = toRim(p); if ((p.vel.x * B.x + p.vel.z * B.z) / speedOf(p) > 0.8) w = 1; } /* 會灌籃的人全速殺向籃框：這幾拍就是灌籃前的最後幾拍 */ if ((p.sprint || p.burstT > 0 || speedOf(p) > 3) && S.gameT - (p.slowAt ?? -9) < 1.0) w = Math.max(w, 0.8); return w; }
function ballEvent(p, k, a, b) {
  if (S.phase === 'title') return; const bl = p.A.bl;
  if (k === 'push') { BSH.pw = bl.pw = dribPower(p); BSH.pt = 0; }   // bl.pw：球的軌跡也跟著變（砸得快、彈得快）
  else if (k === 'catch') BSH.pw = bl.pw = 0;
  else if (k === 'bounce') { BSH.pw = Math.max(BSH.pw, dribPower(p)); /* 球在半空中時才按下灌籃：這一拍照樣算用力 */ sfx.dribble((p === ctrl ? 0.8 : 0.42) * (1 + 0.3 * BSH.pw), bl, camera); stage.dust && stage.dust(a); ballSquash(-(bl.vy || 0), BSH.pw, a, b); }
}
function setPos(p, x, z, yaw) { p.pos.set(x, 0, z); p.vel.set(0, 0, 0); if (yaw != null) p.facing = yaw; if (p.A) p.A.an.place(x, z, p.facing); }
// 推開（碰撞、出界修正）：模擬位置和顯示位置一起移，踩地的腳由 IK 吃掉小位移
function shift(p, dx, dz) { p.pos.x += dx; p.pos.z += dz; const a = p.A && p.A.an; if (a) { a.root.x += dx; a.root.z += dz; a.sim.x += dx; a.sim.z += dz; } }

// ================= 遊戲狀態 =================
const S = { play: ['motion', 'motion'], defense: ['man', 'man'], slowmo: 0, shake: 0, phase: 'title', paused: false, quarter: 1, qlen: 180, clock: 180, shotClock: 24, score: [0, 0], poss: 0, attack: [1, -1], arrow: 0, diff: 1, timer: 0, ib: null, next: null, pendingEnd: false, tip: null,
  behindUntil: [0,0],
  teamFouls: [0, 0], lateFouls: [0, 0], timeouts: [7, 7], periodTO: 0, fc: false, bcT: 0, ft: null, pendingFT: null, assist: null, gameT: 0, run: [0, 0], aiTOused: false, autoSub: true, subQueue: [], screen: [null, null], screenCD: [0, 0],
  replay: null, lastReplay: -99, highlight: null, lastScoreSide: 0, goal: null, chargeCD: 0, mode: 'game', clubs: CLUB_PAIR.slice(), colors: store.get('colors', null) || CLUB_PAIR.map(c => CLUBS[c].color),
  stats: [0, 1].map(() => ({ fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, reb: 0, stl: 0, blk: 0, tov: 0, pf: 0 })) };
const DIFF = [{ ai: 0.85, react: 1.4, steal: 0.7 }, { ai: 1.0, react: 1.0, steal: 1.0 }, { ai: 1.12, react: 0.75, steal: 1.25 }];
const D = () => LINK.vs ? DIFF[1] : DIFF[S.diff] || DIFF[1];   // 兩隊都有真人時，難度加成不算
// 現在操作的人是哪一隊。單機永遠是 0；連線時可能是 1（輪到對方的真人時 ctrl 會暫時換成他的球員）
const myTeam = () => ctrl ? ctrl.team : 0;
// 座位：場上每個由真人操作的球員。本機玩家永遠是 ctrl／inp；其他真人（連線進來的）各有一份 {p, inp}。
// 輪到算他的球員時，用 asSeat 把 ctrl／inp 暫時換成他的，算完換回來，原本只認一個玩家的程式就能照用。沒有其他真人時完全不走這裡
const humans = []; let homeCtrl = null;
const seatOf = p => { for (const s of humans) if (s.p === p) return s; return null; };
const isUser = p => !AUTO && (p === ctrl || humans.length > 0 && !!p && (p === homeCtrl || !!seatOf(p)));
function asSeat(s, fn) {
  const keep = { ...inp }, c = ctrl, h = homeCtrl; homeCtrl = h || c; for (const k in inp) if (!(k in s.inp)) s.inp[k] = typeof inp[k] === 'number' ? 0 : typeof inp[k] === 'boolean' ? false : null;
  Object.assign(inp, s.inp); ctrl = s.p; LINK.inSeat = s; try { return fn(); } finally { s.p = ctrl; Object.assign(s.inp, inp); Object.assign(inp, keep); ctrl = c; homeCtrl = h; LINK.inSeat = null; }
}
const asUser = (p, fn) => { const s = humans.length ? seatOf(p) : null; return s ? asSeat(s, fn) : fn(); };
// 球到了 p 手上：同隊的真人誰接手操作他。已經有真人在操作就不動；傳球的是真人就由他跟著球走，不然是離球最近的真人。對方剛拿到球時，守的那隊由最近的真人去顧持球人
function followBall(p, changed, passer) {
  if (!humans.length) { if (p.team === 0) ctrl = p; else if (changed || !ctrl) ctrl = guardOf(p); return; }
  const H = [{ get p() { return ctrl; }, set p(v) { ctrl = v; } }, ...humans], near = (t, q) => H.filter(h => h.p && h.p.team === t).sort((a, b) => hyp(a.p.pos.x - q.pos.x, a.p.pos.z - q.pos.z) - hyp(b.p.pos.x - q.pos.x, b.p.pos.z - q.pos.z))[0];
  if (!H.some(h => h.p === p)) { const h = passer && H.find(k => k.p === passer) || near(p.team, p); if (h) h.p = p; }
  if (changed) { const g = guardOf(p); if (g && !H.some(h => h.p === g)) { const h = near(g.team, p); if (h) h.p = g; } }
}
const basketX = team => S.attack[team] * BASKET_X;
const distB = (p, team = p.team) => hyp(p.pos.x - basketX(team), p.pos.z);
const fwd = p => V3(Math.sin(p.facing), 0, Math.cos(p.facing));
const opp = p => teams[1 - p.team];
const speedOf = p => hyp(p.vel.x, p.vel.z);
const dirTo = (p, x, z) => Math.atan2(x - p.pos.x, z - p.pos.z);
const inFront = (team, x) => x * S.attack[team] > 0.05;
const inKey = (x, z, side) => Math.abs(z) < KEY_HALF && x * side > FT_X && x * side <= HX; // 底線外（出界）不算禁區
const tag = p => `#${p.num} ${POS_NAMES[p.role]}`;
function nearestOpp(p) { let best = null, bd = 1e9; for (const q of opp(p)) { const d = hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z); if (d < bd) { bd = d; best = q; } } return [best, bd]; }
function isThreeSpot(x, z, team) { const bx = basketX(team), s = S.attack[team], cornerX = BASKET_X - Math.sqrt(THREE_R ** 2 - THREE_SIDE ** 2); if (x * s > cornerX) return Math.abs(z) > THREE_SIDE + 0.03; return hyp(x - bx, z) > THREE_R + 0.03; }
const airborne = p => p.jy > 0.06;
// 防守干擾的「等效距離」（算命中率用）：跳起來封阻、伸手干擾的照實際距離算；只是站在旁邊、沒起跳也沒伸手的不算貼身防守——在出手者和籃框之間多算 0.8 m，在側面或背後多算 1.3 m
function contest(p) { let best = null, bd = 1e9; const fx = basketX(p.team) - p.pos.x, fz = -p.pos.z, fl = hyp(fx, fz) || 1; for (const q of opp(p)) { const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, d = hyp(dx, dz); let e = d; if (!(airborne(q) || q.action === 'contest' || q.action === 'block')) e += q.handsUp > 0.12 && d < 1.9 && (dx * fx + dz * fz) / (fl * (d || 1)) > -0.1 ? 0.3 : d < 0.05 || (dx * fx + dz * fz) / (fl * d) > 0.3 ? 0.8 : 1.3; if (e < bd) { bd = e; best = q; } } return [best, bd]; }
const busy = p => !!p.action;
